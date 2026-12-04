// Canvas control for agents (and people) from a shell: list, arrange, move,
// resize, rename, hide/show and zone panels of the current project. It talks to
// the running host over its socket with the same RPCs the UI uses, so every
// change is validated by the host and appears live on the canvas.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { invokeAgent } from './agent.mjs';
import { frameAt, validateReview, reviewBrief } from '../shared/video-review.mjs';
import { RESEARCH_STATUS, statusOf, withStatus } from '../shared/research.mjs';

const USAGE = `Uso: canvas.mjs <acción> [opciones]
  list [--all] [--json]                 Paneles del proyecto (id corto, tipo, título, rama, posición)
  arrange [--by type|branch|status|session|mission|none] [--zones] [--gap N] [--dry-run]
                                        Ordena los paneles visibles sin solaparlos; las zonas
                                        propias se mueven con su contenido. --zones dibuja una
                                        zona por grupo (sustituye las zonas automáticas previas).
  move ID X Y | resize ID ANCHO ALTO | rename ID "Título"
  hide ID… | show ID…|--all             Oculta/muestra paneles (no detiene sesiones)
  zone "Nombre" ID… [--color iris|mint|amber|rose|slate]
  unzone ID…                            Borra zonas (los paneles se quedan)
Tablero de referencias (imágenes, videos, sitios) y comentarios:
  add-image RUTA|URL [--note "por qué"] [--source URL] [--title T] [--zone ZONA]
  add-site URL [--note "por qué"] [--title T] [--zone ZONA]
  board "Nombre" --from refs.json [--cols N] [--color C]
                                        Crea una zona con todas las referencias en cuadrícula. refs.json:
                                        [{ "image": RUTA|URL | "url": SITIO, "note", "source", "title" }]
  refs [--zone ZONA] [--space NOMBRE] [--status inbox|liked|discarded] [--json]
                                         Referencias en orden de lectura: archivo local, fuente, nota,
                                         estado de research
                                        ("por qué") y comentarios abiertos. Lee los archivos para verlas.
  storyboard ZONA                       La zona como lista de tomas (Markdown), de izquierda a derecha
  storyboard ZONA --remotion CARPETA [--seconds N] [--fps N] [--size 1920x1080] [--no-captions]
                                        Proyecto Remotion con las tomas en orden; un video empieza en
                                        su primer comentario con minuto. Re-exportar actualiza las tomas.
  comments [--all] [--json]             Hilos de comentarios abiertos (--all incluye resueltos)
  research "Nombre" --from refs.json [--cols N]
                                         Crea o reutiliza "Research · Nombre", su Bandeja y Lector.
  mark ID… inbox|liked|discarded         Cambia el estado de research de referencias.
  comment ID "Texto" [--at X,Y] [--time SEG] [--author NOMBRE]   X,Y en % del panel
  reply N "Texto" [--author NOMBRE] | resolve N                  N: número del hilo
  review ID "Texto" --region X,Y[,ANCHO,ALTO] [--time SEG --fps N]
          [--scope instant|range|all --end SEG] [--element TEXTO] [--editable-source RUTA]
          [--request-id UUID]            Región normalizada 0–1 del contenido; frame base 0
  retry N                               Reintenta solo un handoff fallido, sin crear otro hilo
  add-version ID RUTA                    Importa un render nuevo enlazado, conservando el original
Plugins (los mismos ajustes del Centro de Plugins):
  plugins [--json]                      Plugins del proyecto: activado, configuración y paneles
  plugin PLUGIN [--on|--off] [--set CLAVE=VALOR]… [--json]
                                        Activa/desactiva y configura; muestra su estado actual
  open-plugin PLUGIN [PANEL]            Abre (o vuelve a mostrar) un panel del plugin en el canvas
ID: prefijo del id, del título o de la rama del panel. Opción global: --workspace RUTA`;

export const ZONE_COLORS = ['iris', 'mint', 'amber', 'rose', 'slate'];
const ZONE_PAD = 40, ZONE_HEADER = 24, ROW_WIDTH = 3600, GROUP_GAP = 120, MAX_COLS = 4;

const inside = (n, z) => n.x >= z.x && n.y >= z.y && n.x + n.width <= z.x + z.width && n.y + n.height <= z.y + z.height;
const spaceOf = n => n.data?.spaceId ?? null;

const TYPE_LABELS = { terminal: 'Terminales', browser: 'Navegadores', note: 'Notas', reference: 'Referencias', tasks: 'Tareas', context: 'Contexto', git: 'Git', branches: 'Ramas', services: 'Servicios', docker: 'Docker', mission: 'Misiones', workflows: 'Flujos', playwright: 'Playwright', playground: 'Playground', plugins: 'Plugins', 'phantom-cards': 'Cards', 'phantom-skills': 'Skills', 'skills-catalog': 'Skills', 'command-center': 'Centro de mando', incorporaciones: 'Incorporaciones' };
export function groupKey(node, by, ctx = {}) {
  if (by === 'session') {
    if (node.type === 'terminal') return node.title || node.id;
    const owner = ctx.nodes?.find(n => n.type === 'terminal' && (n.id === node.data?.process?.from?.nodeId || (node.data?.agentTerminal && n.data?.sessionId === node.data.agentTerminal)));
    return owner ? owner.title || owner.id : 'Sin sesión';
  }
  if (by === 'mission') {
    const missions = ctx.missions || [];
    const id = node.type === 'mission' ? node.data?.missionId : null;
    const m = (id && missions.find(m => m.id === id)) || missions.find(m => (m.refs || []).some(r => r.kind === 'node' && r.id === node.id));
    return m ? m.title || m.id : 'Sin misión';
  }
  if (by === 'type') return TYPE_LABELS[node.type] || node.type;
  if (by === 'branch') return node.data?.worktree?.branch || 'Sin rama';
  if (by === 'status') return { working: 'Trabajando', blocked: 'Bloqueado', review: 'En revisión', idle: 'En espera' }[node.data?.agent?.status] || 'Sin estado';
  return '';
}

// Pure layout: returns { moves:[{id,x,y}], zones:[{title,x,y,width,height,color,spaceId}], removeZones:[id] }.
// Each space is laid out independently, since spaces are separate views.
export function planArrange(nodes, { by = 'type', zones = false, gap = 48, missions = [] } = {}) {
  const ctx = { nodes, missions };
  const visible = nodes.filter(n => !n.data?.hidden), moves = [], newZones = [], removeZones = [];
  const autoZones = visible.filter(n => n.type === 'zone' && n.data?.auto === 'canvas');
  if (zones) removeZones.push(...autoZones.map(z => z.id));
  const manualZones = visible.filter(n => n.type === 'zone' && !(zones && n.data?.auto === 'canvas'));
  for (const space of [...new Set(visible.map(spaceOf))]) {
    const inSpace = visible.filter(n => spaceOf(n) === space), blocks = [], claimed = new Set();
    // Kept zones travel as rigid blocks with the panels fully inside them.
    for (const z of manualZones.filter(z => spaceOf(z) === space).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const members = inSpace.filter(n => n.type !== 'zone' && !claimed.has(n.id) && inside(n, z));
      members.forEach(n => claimed.add(n.id));
      blocks.push({ width: z.width, height: z.height, place: (x, y) => { moves.push({ id: z.id, x, y }); for (const n of members) moves.push({ id: n.id, x: x + n.x - z.x, y: y + n.y - z.y }); } });
    }
    const loose = inSpace.filter(n => n.type !== 'zone' && !claimed.has(n.id) && !(n.data?.auto === 'canvas'));
    const groups = new Map();
    for (const n of [...loose].sort((a, b) => a.y - b.y || a.x - b.x)) { const key = groupKey(n, by, ctx); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(n); }
    let color = 0;
    for (const [key, members] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
      const cols = Math.min(MAX_COLS, Math.ceil(Math.sqrt(members.length))), rows = [];
      for (let i = 0; i < members.length; i += cols) rows.push(members.slice(i, i + cols));
      const rowHeights = rows.map(r => Math.max(...r.map(n => n.height))), colWidths = Array.from({ length: cols }, (_, c) => Math.max(0, ...rows.map(r => r[c]?.width ?? 0)));
      const innerW = colWidths.reduce((a, b) => a + b, 0) + gap * (cols - 1), innerH = rowHeights.reduce((a, b) => a + b, 0) + gap * (rows.length - 1);
      const framed = zones && key && members.length > 1, padX = framed ? ZONE_PAD : 0, padTop = framed ? ZONE_PAD + ZONE_HEADER : 0, padBottom = framed ? ZONE_PAD : 0;
      const zoneColor = ZONE_COLORS[color++ % ZONE_COLORS.length];
      blocks.push({ width: innerW + padX * 2, height: innerH + padTop + padBottom, place: (x, y) => {
        if (framed) newZones.push({ title: key, x, y, width: innerW + padX * 2, height: innerH + padTop + padBottom, color: zoneColor, spaceId: space });
        let top = y + padTop;
        rows.forEach((row, r) => { let left = x + padX; row.forEach((n, c) => { moves.push({ id: n.id, x: left, y: top }); left += colWidths[c] + gap; }); top += rowHeights[r] + gap; });
      } });
    }
    // Shelf packing: blocks fill rows of ROW_WIDTH, each row as tall as its tallest block.
    // Anchored at the space's current top-left so the camera keeps looking at the panels.
    const anchored = inSpace.filter(n => !removeZones.includes(n.id)), originX = anchored.length ? Math.min(...anchored.map(n => n.x)) : 0, originY = anchored.length ? Math.min(...anchored.map(n => n.y)) : 0;
    let x = originX, y = originY, shelf = 0;
    for (const b of blocks) {
      if (x > originX && x - originX + b.width > ROW_WIDTH) { x = originX; y += shelf + GROUP_GAP; shelf = 0; }
      b.place(Math.round(x), Math.round(y)); x += b.width + GROUP_GAP; shelf = Math.max(shelf, b.height);
    }
  }
  return { moves: moves.map(m => ({ ...m, x: Math.round(m.x), y: Math.round(m.y) })), zones: newZones, removeZones };
}

export function resolve(nodes, ref) {
  const q = String(ref).toLowerCase(), exact = nodes.filter(n => n.id === ref);
  if (exact.length) return exact[0];
  const hits = nodes.filter(n => n.id.startsWith(q) || n.title.toLowerCase().startsWith(q) || (n.data?.worktree?.branch || '').toLowerCase().includes(q));
  if (hits.length === 1) return hits[0];
  throw new Error(hits.length ? `"${ref}" es ambiguo: ${hits.map(n => `${n.id.slice(0, 8)} (${n.title})`).join(', ')}` : `No hay ningún panel que coincida con "${ref}"`);
}

function flags(args) {
  const out = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (['--all', '--json', '--zones', '--dry-run', '--no-captions', '--on', '--off'].includes(a)) out[a.slice(2)] = true;
    else if (a === '--set') { if (i + 1 >= args.length) throw new Error(`Falta el valor de --set\n\n${USAGE}`); (out.set ??= []).push(args[++i]); }
    else if (['--by', '--gap', '--workspace', '--color', '--note', '--source', '--title', '--zone', '--space', '--status', '--from', '--cols', '--at', '--time', '--author', '--remotion', '--seconds', '--fps', '--size', '--region', '--scope', '--end', '--element', '--editable-source', '--request-id'].includes(a)) { if (i + 1 >= args.length) throw new Error(`Falta el valor de ${a}\n\n${USAGE}`); out[a.slice(2)] = args[++i]; }
    else if (a.startsWith('--')) throw new Error(`Opción desconocida: ${a}\n\n${USAGE}`);
    else out._.push(a);
  }
  return out;
}
const num = (value, label) => { const n = Number(value); if (!Number.isFinite(n) || Math.abs(n) > 1e7) throw new Error(`${label} debe ser un número`); return Math.round(n); };

// Reading order: rows top to bottom, each row left to right. A panel joins the
// current row while it starts above that row's lower half.
export function readingOrder(nodes) {
  const rows = [];
  for (const n of [...nodes].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows[rows.length - 1];
    if (row && n.y < row.y + row.height * .6) row.items.push(n); else rows.push({ y: n.y, height: n.height, items: [n] });
  }
  return rows.flatMap(row => row.items.sort((a, b) => a.x - b.x));
}
// Masonry: each reference goes to the shortest column, so mixed ratios pack tightly.
export function planBoard(items, { cols, gap = 32, x = 0, y = 0 } = {}) {
  const count = Math.max(1, Math.min(6, cols || Math.ceil(Math.sqrt(items.length)))), width = Math.max(0, ...items.map(n => n.width)), heights = Array(count).fill(0);
  const moves = items.map(n => { const c = heights.indexOf(Math.min(...heights)), move = { id: n.id, x: Math.round(x + ZONE_PAD + c * (width + gap) + (width - n.width) / 2), y: Math.round(y + ZONE_PAD + ZONE_HEADER + heights[c]) }; heights[c] += n.height + gap; return move; });
  return { moves, zone: { x: Math.round(x), y: Math.round(y), width: Math.round(ZONE_PAD * 2 + count * width + (count - 1) * gap), height: Math.round(ZONE_PAD * 2 + ZONE_HEADER + Math.max(0, Math.max(...heights) - gap)) } };
}
// First free slot inside a zone, scanning rows; null when the zone is full.
export function freeSlot(zone, members, width, height, gap = 24) {
  const left = zone.x + ZONE_PAD, top = zone.y + ZONE_PAD + ZONE_HEADER, right = zone.x + zone.width - ZONE_PAD, bottom = zone.y + zone.height - ZONE_PAD;
  for (let y = top; y + height <= bottom; y += 24) for (let x = left; x + width <= right; x += 24)
    if (!members.some(n => x < n.x + n.width + gap && x + width + gap > n.x && y < n.y + n.height + gap && y + height + gap > n.y)) return { x, y };
  return null;
}
const WEB = /^https?:\/\//i;
const stamp = seconds => { const t = Math.floor(seconds), m = Math.floor(t / 60); return `${m}:${String(t % 60).padStart(2, '0')}`; };
function describeComment(c, capturePath) {
  return { n: c.number, id: c.id.slice(0, 8), resolved: c.resolved, ...(c.review ? { review: c.review } : {}), ...(c.handoff ? { handoff: c.handoff } : {}), ...(c.nodeId ? { at: `${Math.round(c.x * 100)}%,${Math.round(c.y * 100)}%` } : { canvas: `${c.x},${c.y}` }), ...(c.time !== undefined ? { time: stamp(c.time), seconds: c.time } : {}), ...(c.page ? { page: { url: c.page.url, ...(c.page.capture ? { capture: capturePath(c.page.capture) } : {}) } } : {}), messages: c.messages.map(m => ({ author: m.author, text: m.text })) };
}
const commentLine = c => (`#${c.n}${c.resolved ? ' (resuelto)' : ''} ${[c.at, c.time].filter(Boolean).join(' · ')} ${c.messages.map(m => `${m.author}: ${m.text}`).join(' ↳ ')}`).replace(/\s+/g, ' ') + (c.page ? `\nPágina: ${c.page.url}${c.page.capture ? `\nCaptura: ${c.page.capture}` : ''}` : '') + (c.review ? `\n${reviewBrief(c.review)}` : '') + (c.handoff ? `\nHandoff: ${c.handoff.status}${c.handoff.error ? ` · ${c.handoff.error}` : ''}` : '');

// Remotion export: a small project whose composition plays the zone's shots in
// reading order. Media is copied into public/; the template is written once.
const TEMPLATE = new URL('./remotion-template/', import.meta.url);
const MARKER = '.phantom-storyboard';
export function planShots(rows, { seconds = 3, fps = 30 } = {}) {
  return rows.map(r => {
    const firstMark = r.kind === 'video' ? Math.min(...r.comments.filter(c => c.seconds !== undefined).map(c => c.seconds)) : Infinity;
    const ext = r.file ? path.extname(r.file) : '';
    return { title: r.title, kind: r.kind, file: r.file ? `shots/${String(r.n).padStart(2, '0')}${ext}` : null, source: r.file || null, note: r.note || '', frames: Math.max(1, Math.round(seconds * fps)), startFrom: Number.isFinite(firstMark) ? Math.round(firstMark * fps) : 0, url: r.url || null };
  });
}
export function exportRemotion(dir, title, rows, { seconds = 3, fps = 30, width = 1920, height = 1080, captions = true } = {}) {
  const root = path.resolve(dir);
  if (fs.existsSync(root) && fs.readdirSync(root).length && !fs.existsSync(path.join(root, MARKER))) throw new Error(`${root} no está vacía y no es un storyboard exportado por Phantom`);
  const shots = planShots(rows, { seconds, fps }), fresh = !fs.existsSync(path.join(root, MARKER));
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.rmSync(path.join(root, 'public', 'shots'), { recursive: true, force: true });
  fs.mkdirSync(path.join(root, 'public', 'shots'), { recursive: true });
  for (const shot of shots) if (shot.source) fs.copyFileSync(shot.source, path.join(root, 'public', shot.file));
  fs.writeFileSync(path.join(root, 'src', 'shots.json'), `${JSON.stringify({ title, fps, width, height, captions, shots: shots.map(({ source, ...shot }) => shot) }, null, 2)}\n`);
  if (fresh) {
    for (const name of ['index.ts', 'Root.tsx', 'Storyboard.tsx']) fs.copyFileSync(new URL(name, TEMPLATE), path.join(root, 'src', name));
    const slug = title.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'storyboard';
    fs.writeFileSync(path.join(root, 'package.json'), `${JSON.stringify({ name: slug, private: true, scripts: { studio: 'remotion studio src/index.ts', render: 'remotion render src/index.ts Storyboard out/storyboard.mp4' }, dependencies: { '@remotion/cli': '^4.0.0', remotion: '^4.0.0', react: '^19.0.0', 'react-dom': '^19.0.0' }, devDependencies: { typescript: '^5.6.0', '@types/react': '^19.0.0' } }, null, 2)}\n`);
    fs.writeFileSync(path.join(root, 'tsconfig.json'), `${JSON.stringify({ compilerOptions: { target: 'ES2020', module: 'ESNext', moduleResolution: 'Bundler', jsx: 'react-jsx', strict: true, resolveJsonModule: true, esModuleInterop: true, skipLibCheck: true } }, null, 2)}\n`);
    fs.writeFileSync(path.join(root, MARKER), 'Exportado desde Phantom Workspace (canvas.mjs storyboard --remotion).\n');
  }
  return { root, shots: shots.length, seconds: shots.reduce((t, s) => t + s.frames, 0) / fps, fresh };
}

// Plugins match by id or by a prefix of their id or visible name ("bitacora" → video-log).
const fold = text => String(text).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function pick(list, ref, kind) {
  const q = fold(ref), exact = list.filter(item => fold(item.id) === q || fold(item.name) === q);
  const hits = exact.length ? exact : list.filter(item => fold(item.id).startsWith(q) || fold(item.name).startsWith(q));
  if (hits.length === 1) return hits[0];
  throw new Error(hits.length ? `"${ref}" es ambiguo: ${hits.map(item => item.id).join(', ')}` : `No hay ningún ${kind} "${ref}". Disponibles: ${list.map(item => `${item.id} (${item.name})`).join(', ')}`);
}
export const resolvePlugin = (plugins, ref) => pick(plugins, ref, 'plugin');
const resolvePanel = (plugin, ref) => pick(plugin.panels, ref, `panel en ${plugin.name}`);
export function describePlugin(p) {
  return [`${p.id}  ${p.name}  ${p.enabled ? 'activado' : 'desactivado'}`,
    ...Object.entries(p.configuration).map(([key, field]) => `   ${field.label} (${key}): ${p.config?.[key] || '(vacío)'}`),
    `   Paneles: ${p.panels.map(panel => `${panel.id} (${panel.name})`).join(', ') || 'ninguno'}`].join('\n');
}

export function describe(n) {
  return { id: n.id.slice(0, 8), type: n.type, title: n.title, branch: n.data?.worktree?.branch || '', status: n.data?.agent?.status || '', x: n.x, y: n.y, width: n.width, height: n.height, hidden: !!n.data?.hidden, zone: n.type === 'zone' ? (n.data?.auto === 'canvas' ? 'auto' : 'manual') : '' };
}

export async function main(args = process.argv.slice(2), env = process.env, call = (method, payload) => invokeAgent(method, payload, env.PHANTOM_WORKSPACE_SOCKET || (env.PHANTOM_WORKSPACE_HOME && path.join(env.PHANTOM_WORKSPACE_HOME, 'host.sock')))) {
  const [action, ...rest] = args, opt = flags(rest), ids = opt._;
  if (!action || action === 'help' || action === '--help') return USAGE;
  const state = await call('state.get', {}), folder = path.resolve(opt.workspace || process.cwd());
  const w = state.workspaces.find(w => folder === w.canonicalPath || folder.startsWith(w.canonicalPath + path.sep)) ?? state.workspaces.find(w => w.id === state.activeWorkspaceId);
  if (!w) throw new Error('No encontré el proyecto en Phantom Workspace. Usa --workspace RUTA.');
  const nodes = w.nodes, update = (id, patch) => call('node.update', { workspaceId: w.id, id, patch });
  const need = (count, exact = true) => { if (exact ? ids.length !== count : ids.length < count) throw new Error(USAGE); };
  const comments = (w.comments || []).map((c, index) => ({ ...c, number: index + 1 }));
  let dataDir;
  const capturePath = async file => {
    dataDir ??= (await call('system.info', {})).dataDir;
    return path.join(dataDir, 'references', w.id, file);
  };
  const zoneNamed = name => resolve(nodes.filter(n => n.type === 'zone'), name);
  const thread = ref => { const c = comments.find(c => String(c.number) === String(ref).replace(/^#/, '') || c.id.startsWith(ref)); if (!c) throw new Error(`No hay ningún comentario ${ref}`); return c; };
  // One reference from a local file, an image URL or a site. Created first (the
  // host sizes it from the media), then moved to its place.
  const addReference = async ({ image, url, note, source, title, tags, spaceId }) => {
    const common = { workspaceId: w.id, ...(note ? { note } : {}), ...(title ? { title } : {}) };
    if (image && !WEB.test(image)) return call('reference.add', { ...common, path: path.resolve(image), ...(source ? { source } : {}), ...(tags ? { tags } : {}), ...(spaceId ? { spaceId } : {}) });
    if (!image && !url) throw new Error('Cada referencia necesita "image" (ruta o URL) o "url" (sitio)');
    return call('reference.link', { ...common, url: image || url, ...(image ? { strict: true } : {}), ...(tags ? { tags } : {}), ...(spaceId ? { spaceId } : {}) });
  };
  const intoZone = async (node, name) => {
    const zone = zoneNamed(name), members = nodes.filter(n => n.type !== 'zone' && n.id !== node.id && !n.data?.hidden && spaceOf(n) === spaceOf(zone) && inside(n, zone));
    let slot = freeSlot(zone, members, node.width, node.height);
    if (!slot) { const bottom = Math.max(zone.y + ZONE_HEADER, ...members.map(n => n.y + n.height)); slot = { x: zone.x + ZONE_PAD, y: bottom + 24 }; await update(zone.id, { width: Math.max(zone.width, node.width + ZONE_PAD * 2), height: slot.y + node.height + ZONE_PAD - zone.y }); zone.height = slot.y + node.height + ZONE_PAD - zone.y; }
    await update(node.id, { x: slot.x, y: slot.y, ...(spaceOf(zone) ? { data: { ...node.data, spaceId: spaceOf(zone) } } : {}) });
    Object.assign(node, slot); nodes.push(node);
  };
  const beside = () => { const shown = nodes.filter(n => !n.data?.hidden && !spaceOf(n)); return shown.length ? { x: Math.max(...shown.map(n => n.x + n.width)) + GROUP_GAP, y: Math.min(...shown.map(n => n.y)) } : { x: 0, y: 0 }; };
  const references = async (zoneName, spaceName, status) => {
    const zone = zoneName ? zoneNamed(zoneName) : null, listed = await call('reference.list', { workspaceId: w.id });
    const space = spaceName ? (w.spaces || []).find(s => s.name === spaceName) : null;
    if (spaceName && !space) throw new Error(`No hay ningún espacio llamado "${spaceName}"`);
    if (status !== undefined && !RESEARCH_STATUS.includes(status)) throw new Error('--status debe ser inbox, liked o discarded');
    const picked = readingOrder(listed.filter(n => !n.data?.hidden && (!zone || inside(n, zone)) && (!space || spaceOf(n) === space.id) && (status === undefined || statusOf(n) === status)));
    return Promise.all(picked.map(async (n, index) => ({ n: index + 1, id: n.id.slice(0, 8), title: n.title, kind: n.data.kind, ...(n.path ? { file: n.path } : {}), ...(n.data.url ? { url: n.data.url } : {}), ...(n.data.source ? { source: n.data.source } : {}), ...(n.data.note ? { note: n.data.note } : {}), ...(n.data.description ? { description: n.data.description } : {}), status: statusOf(n), comments: await Promise.all(comments.filter(c => c.nodeId === n.id && !c.resolved).map(async c => describeComment(c, capturePath))) })));
  };
  if (action === 'add-image' || action === 'add-site') {
    need(1); const node = await addReference({ [action === 'add-image' ? 'image' : 'url']: ids[0], note: opt.note, source: opt.source, title: opt.title });
    if (opt.zone) await intoZone(node, opt.zone); else await update(node.id, beside());
    return `Añadida la referencia "${node.title}" (${node.id.slice(0, 8)})${opt.zone ? ` en la zona ${opt.zone}` : ''}.`;
  }
  if (action === 'board') {
    need(1); if (!opt.from) throw new Error('board necesita --from refs.json');
    let items; try { items = JSON.parse(fs.readFileSync(path.resolve(opt.from), 'utf8')); } catch (error) { throw new Error(`No pude leer ${opt.from}: ${error.message}`); }
    if (!Array.isArray(items) || !items.length || items.length > 200) throw new Error('refs.json debe ser una lista de 1 a 200 referencias');
    const color = opt.color || 'iris'; if (!ZONE_COLORS.includes(color)) throw new Error(`--color: ${ZONE_COLORS.join(', ')}`);
    const made = [], failed = [];
    for (const item of items) { try { made.push(await addReference(item || {})); } catch (error) { failed.push(`${item?.image || item?.url || '?'}: ${error.message}`); } }
    if (!made.length) throw new Error(`No se pudo añadir ninguna referencia:\n${failed.join('\n')}`);
    const plan = planBoard(made, { cols: opt.cols === undefined ? undefined : num(opt.cols, '--cols'), ...beside() });
    for (const m of plan.moves) await update(m.id, { x: m.x, y: m.y });
    await call('node.create', { workspaceId: w.id, type: 'zone', title: ids[0], ...plan.zone, data: { color } });
    return `Tablero "${ids[0]}" creado con ${made.length} referencias.${failed.length ? `\nNo se pudieron añadir ${failed.length}:\n${failed.join('\n')}` : ''}`;
  }
  if (action === 'research') {
    need(1); if (!opt.from) throw new Error('research necesita --from refs.json');
    let items; try { items = JSON.parse(fs.readFileSync(path.resolve(opt.from), 'utf8')); } catch (error) { throw new Error(`No pude leer ${opt.from}: ${error.message}`); }
    if (!Array.isArray(items) || !items.length || items.length > 200) throw new Error('refs.json debe ser una lista de 1 a 200 referencias');
    for (const item of items) {
      if (!item || typeof item !== 'object' || (!item.url && !item.image)) throw new Error('Cada fuente necesita "url" o "image"');
      if (typeof item.note !== 'string' || !item.note.trim()) throw new Error('cada fuente necesita su porqué');
    }
    const title = `Research · ${ids[0]}`;
    let space = (w.spaces || []).find(s => s.name === title);
    if (!space) {
      space = { id: randomUUID(), name: title, camera: { x: 0, y: 0, zoom: 1 } };
      await call('workspace.update', { id: w.id, patch: { spaces: [...(w.spaces || []), space] } });
      w.spaces = [...(w.spaces || []), space];
    }
    const listed = await call('reference.list', { workspaceId: w.id });
    const seen = new Set(listed.filter(n => spaceOf(n) === space.id && n.data.url).map(n => n.data.url));
    const made = []; let skipped = 0;
    for (const item of items) {
      const url = item.url || (WEB.test(item.image) ? item.image : null);
      if (url && seen.has(url)) { skipped++; continue; }
      if (url) seen.add(url);
      made.push(await addReference({ ...item, tags: withStatus(item.tags || [], 'inbox'), spaceId: space.id }));
    }
    let inbox = nodes.find(n => n.type === 'zone' && n.title === 'Bandeja' && spaceOf(n) === space.id);
    const inSpace = [...listed.filter(n => spaceOf(n) === space.id), ...made];
    if (!inbox && inSpace.length) {
      const plan = planBoard(inSpace, { cols: opt.cols === undefined ? undefined : num(opt.cols, '--cols') });
      for (const move of plan.moves) await update(move.id, { x: move.x, y: move.y });
      inbox = await call('node.create', { workspaceId: w.id, type: 'zone', title: 'Bandeja', ...plan.zone, data: { color: 'iris', spaceId: space.id } });
    }
    const first = made[0]?.data?.url || listed.find(n => spaceOf(n) === space.id && n.data.url)?.data.url;
    if (first && !nodes.some(n => n.type === 'browser' && n.title === `Lector · ${ids[0]}` && spaceOf(n) === space.id)) await call('node.create', { workspaceId: w.id, type: 'browser', title: `Lector · ${ids[0]}`, x: (inbox?.x || 0) + (inbox?.width || 0) + GROUP_GAP, y: inbox?.y || 0, data: { url: first, reader: true, spaceId: space.id } });
    return `${title}: entraron ${made.length} fuentes; se omitieron ${skipped} duplicadas.`;
  }
  if (action === 'mark') {
    need(2, false); const status = ids.at(-1);
    if (!RESEARCH_STATUS.includes(status)) throw new Error('Estado debe ser inbox, liked o discarded');
    const picked = ids.slice(0, -1).map(id => resolve(nodes.filter(n => n.type === 'reference'), id));
    for (const n of picked) await update(n.id, { data: { ...n.data, tags: withStatus(n.data.tags || [], status) } });
    return `Marcadas ${picked.length} referencias como ${status}.`;
  }
  if (action === 'refs') {
    const rows = await references(opt.zone, opt.space, opt.status); if (opt.json) return rows;
    return rows.length ? rows.map(r => [`${r.n}. [${r.kind}] ${r.title}  (${r.id})`, `   research: ${r.status || 'sin estado'}`, r.file && `   archivo: ${r.file}`, r.url && `   sitio: ${r.url}`, r.source && `   fuente: ${r.source}`, r.note && `   por qué: ${r.note}`, ...r.comments.map(c => `   comentario ${commentLine(c)}`)].filter(Boolean).join('\n')).join('\n') : 'No hay referencias.';
  }
  if (action === 'storyboard') {
    need(1); const rows = await references(ids[0]);
    if (opt.remotion) {
      if (!rows.length) throw new Error('La zona no tiene referencias');
      const size = (opt.size || '1920x1080').split('x').map(Number);
      if (size.length !== 2 || size.some(v => !Number.isInteger(v) || v < 16 || v > 7680)) throw new Error('--size ANCHOxALTO, por ejemplo 1080x1920');
      const seconds = opt.seconds === undefined ? 3 : Number(opt.seconds), fps = opt.fps === undefined ? 30 : Number(opt.fps);
      if (!(seconds > 0 && seconds <= 600) || !Number.isInteger(fps) || fps < 1 || fps > 120) throw new Error('--seconds entre 0 y 600, --fps entero entre 1 y 120');
      const made = exportRemotion(opt.remotion, zoneNamed(ids[0]).title, rows, { seconds, fps, width: size[0], height: size[1], captions: !opt['no-captions'] });
      return `${made.fresh ? 'Proyecto Remotion creado' : 'Tomas actualizadas'} en ${made.root}: ${made.shots} tomas, ${made.seconds.toFixed(1)} s.\n${made.fresh ? `cd ${JSON.stringify(made.root)} && npm install && npm run studio   # o npm run render` : 'Recarga el Studio para ver los cambios.'}`;
    }
    return [`# Storyboard: ${zoneNamed(ids[0]).title}`, '', ...rows.flatMap(r => [`## Toma ${r.n} — ${r.title}`, r.note && `${r.note}`, '', r.file && `- Referencia (${r.kind}): ${r.file}`, r.url && `- Sitio: ${r.url}`, r.source && `- Fuente: ${r.source}`, ...r.comments.map(c => `- Nota ${commentLine(c)}`), ''].filter(line => line !== undefined && line !== false))].join('\n');
  }
  if (action === 'comments') {
    const rows = await Promise.all(comments.filter(c => opt.all || !c.resolved).map(async c => ({ ...describeComment(c, capturePath), panel: c.nodeId ? nodes.find(n => n.id === c.nodeId)?.title || '' : 'canvas' })));
    return opt.json ? rows : rows.length ? rows.map(c => `[${c.panel}] ${commentLine(c)}`).join('\n') : 'No hay comentarios abiertos.';
  }
  if (action === 'add-version') {
    need(2); const n = resolve(nodes.filter(n => n.type === 'reference'), ids[0]);
    const made = await call('reference.add', { workspaceId: w.id, path: path.resolve(ids[1]), previousVersion: n.id, x: n.x + n.width + 40, y: n.y, width: n.width, height: n.height, ...(n.data.spaceId ? { spaceId: n.data.spaceId } : {}) });
    return `Nueva versión ${made.id} enlazada a ${n.id}. Original conservado.`;
  }
  if (action === 'review') {
    need(2); const n = resolve(nodes.filter(n => n.type === 'reference'), ids[0]);
    const identity = await call('reference.identity', { workspaceId: w.id, id: n.id });
    const a = String(opt.region || '').split(',').map(Number);
    if (![2, 4].includes(a.length)) throw new Error('--region X,Y o X,Y,ANCHO,ALTO en fracciones 0–1 del contenido');
    const region = { type: a.length === 4 ? 'rect' : 'point', x: a[0], y: a[1], ...(a.length === 4 ? { width: a[2], height: a[3] } : {}) };
    const review = { schema: 1, ...identity, region, scope: opt.scope || (identity.kind === 'video' ? 'instant' : 'all'), ...(identity.kind === 'video' ? { time: Number(opt.time), fps: Number(opt.fps), frame: frameAt(Number(opt.time), Number(opt.fps)), captureLimit: 'CLI: sin captura de frame; se entrega archivo y tiempo.' } : {}), ...(opt.end !== undefined ? { end: Number(opt.end) } : {}), ...(opt.element ? { element: opt.element } : {}), ...(opt['editable-source'] ? { editableSource: opt['editable-source'] } : {}) };
    validateReview(review);
    const made = await call('comment.add', { workspaceId: w.id, nodeId: n.id, x: region.x, y: region.y, review, text: ids[1], author: opt.author || 'Agente', ...(opt['request-id'] ? { requestId: opt['request-id'] } : {}) });
    return opt.json ? made : `Revisión guardada (${made.id}) · ${made.handoff?.status || 'sin envío al agente'}.`;
  }
  if (action === 'retry') { need(1); const c = thread(ids[0]); const made = await call('comment.retry', { workspaceId: w.id, id: c.id }); return opt.json ? made : `Handoff #${c.number}: ${made.handoff.status}`; }
  if (action === 'comment') {
    need(2); const n = resolve(nodes.filter(n => n.type !== 'zone'), ids[0]), at = (opt.at || '50,50').split(',').map(v => Number(String(v).replace('%', '')) / 100);
    if (at.length !== 2 || at.some(v => !Number.isFinite(v) || v < 0 || v > 1)) throw new Error('--at X,Y en porcentajes de 0 a 100');
    const made = await call('comment.add', { workspaceId: w.id, nodeId: n.id, x: at[0], y: at[1], text: ids[1], author: opt.author || 'Agente', ...(opt.time !== undefined ? { time: Number(opt.time) } : {}) });
    return `Comentario añadido en ${n.title} (${made.id.slice(0, 8)}).`;
  }
  if (action === 'reply') { need(2); const c = thread(ids[0]); await call('comment.reply', { workspaceId: w.id, id: c.id, text: ids[1], author: opt.author || 'Agente' }); return `Respuesta añadida al comentario #${c.number}.`; }
  if (action === 'resolve') { need(1); const c = thread(ids[0]); await call('comment.update', { workspaceId: w.id, id: c.id, patch: { resolved: true } }); return `Comentario #${c.number} resuelto.`; }
  if (action === 'plugins' || action === 'plugin' || action === 'open-plugin') {
    const { items } = await call('plugins.list', { workspaceId: w.id });
    if (action === 'plugins') return opt.json ? items : items.map(describePlugin).join('\n\n');
    need(1, false); let plugin = resolvePlugin(items, ids[0]);
    if (action === 'open-plugin') {
      if (ids.length > 2) throw new Error(USAGE);
      if (!plugin.enabled) throw new Error(`${plugin.name} está desactivado. Actívalo con: plugin ${plugin.id} --on`);
      const panel = ids[1] ? resolvePanel(plugin, ids[1]) : plugin.panels[0];
      if (!panel) throw new Error(`${plugin.name} no tiene paneles`);
      // Same rule as the app: one generic panel per plugin panel type.
      const existing = nodes.find(n => n.type === panel.nodeType && !n.data?.cardId && !n.data?.ref);
      if (existing) {
        if (existing.data?.hidden) { await update(existing.id, { data: { ...existing.data, hidden: false } }); return `Mostrado de nuevo el panel ${existing.title} (${existing.id.slice(0, 8)}).`; }
        return `El panel ${existing.title} ya está en el canvas (${existing.id.slice(0, 8)}).`;
      }
      const made = await call('node.create', { workspaceId: w.id, type: panel.nodeType, title: panel.name, width: 640, height: 400, ...beside(), data: { pluginId: plugin.id, panelId: panel.id } });
      return `Abierto el panel ${panel.name} (${made.id.slice(0, 8)}).`;
    }
    if (ids.length !== 1) throw new Error(USAGE);
    if (opt.on && opt.off) throw new Error('Usa --on o --off, no ambos');
    const config = {};
    for (const pair of opt.set || []) {
      const at = pair.indexOf('='), key = at > 0 ? pair.slice(0, at).trim() : '';
      if (!key) throw new Error(`--set espera CLAVE=VALOR (recibí "${pair}")`);
      if (!Object.hasOwn(plugin.configuration, key)) throw new Error(`${plugin.name} no tiene la opción "${key}". Opciones: ${Object.keys(plugin.configuration).join(', ')}`);
      const value = pair.slice(at + 1).trim();
      config[key] = value && key !== 'model' && !path.isAbsolute(value) ? path.resolve(value) : value;
    }
    const patch = { ...(opt.on || opt.off ? { enabled: !!opt.on } : {}), ...(Object.keys(config).length ? { config } : {}) };
    if (Object.keys(patch).length) plugin = await call('plugins.update', { workspaceId: w.id, id: plugin.id, patch });
    let status = null;
    if (plugin.enabled) { try { status = await call('plugins.status', { workspaceId: w.id, id: plugin.id }); } catch (error) { status = { available: false, reason: error.message }; } }
    if (opt.json) return { ...plugin, status };
    const summary = status ? (status.available === false ? `Estado: no disponible · ${status.reason || status.state || 'sin detalle'}` : `Estado: ${status.state || 'disponible'}${Array.isArray(status.insights) ? ` · ${status.insights.length} aprendizajes` : ''}`) : '';
    const next = plugin.enabled && !nodes.some(n => plugin.panels.some(p => p.nodeType === n.type)) ? `Abre su panel con: open-plugin ${plugin.id}` : '';
    return [Object.keys(patch).length ? `Guardado ${plugin.name}.` : '', describePlugin(plugin), summary, next].filter(Boolean).join('\n');
  }
  if (action === 'list') { const rows = nodes.filter(n => opt.all || !n.data?.hidden).map(describe); return opt.json ? rows : rows.length ? rows.map(r => `${r.id}  ${r.type.padEnd(14)} ${r.title.slice(0, 40).padEnd(40)} ${String(r.x).padStart(6)},${String(r.y).padEnd(6)} ${r.width}x${r.height}${r.branch ? `  [${r.branch}]` : ''}${r.status ? `  ${r.status}` : ''}${r.hidden ? '  (oculto)' : ''}${r.zone ? `  (zona ${r.zone})` : ''}`).join('\n') : 'No hay paneles visibles.'; }
  if (action === 'arrange') {
    const by = opt.by || 'type'; if (!['type', 'branch', 'status', 'session', 'mission', 'none'].includes(by)) throw new Error('--by debe ser type, branch, status, session, mission o none');
    const plan = planArrange(nodes, { by, missions: w.missions || [], zones: !!opt.zones, gap: opt.gap === undefined ? 48 : num(opt.gap, '--gap') });
    if (opt['dry-run']) return plan;
    for (const id of plan.removeZones) await call('node.remove', { workspaceId: w.id, id });
    const byId = new Map(nodes.map(n => [n.id, n]));
    for (const m of plan.moves) { const n = byId.get(m.id); if (n.x !== m.x || n.y !== m.y) await update(m.id, { x: m.x, y: m.y }); }
    for (const z of plan.zones) await call('node.create', { workspaceId: w.id, type: 'zone', title: z.title, x: z.x, y: z.y, width: z.width, height: z.height, data: { color: z.color, auto: 'canvas', ...(z.spaceId ? { spaceId: z.spaceId } : {}) } });
    return `Ordenados ${plan.moves.length} paneles${plan.zones.length ? ` en ${plan.zones.length} zonas` : ''}${plan.removeZones.length ? ` (quitadas ${plan.removeZones.length} zonas automáticas anteriores)` : ''}.`;
  }
  if (action === 'move') { need(3); const n = resolve(nodes, ids[0]); await update(n.id, { x: num(ids[1], 'X'), y: num(ids[2], 'Y') }); return `Movido ${n.title}.`; }
  if (action === 'resize') { need(3); const n = resolve(nodes, ids[0]), width = num(ids[1], 'ANCHO'), height = num(ids[2], 'ALTO'); if (width < 240 || height < 160) throw new Error('Tamaño mínimo 240x160'); await update(n.id, { width, height }); return `Redimensionado ${n.title}.`; }
  if (action === 'rename') { need(2); const n = resolve(nodes, ids[0]), title = ids[1].trim(); if (!title || title.length > 512) throw new Error('Título inválido'); if (n.type === 'terminal') await call('terminal.agent.update', { workspaceId: w.id, nodeId: n.id, patch: { name: title } }); else await update(n.id, { title }); return `Renombrado a ${title}.`; }
  if (action === 'hide' || action === 'show') {
    const targets = action === 'show' && opt.all ? nodes.filter(n => n.data?.hidden) : (need(1, false), ids.map(id => resolve(nodes, id)));
    for (const n of targets) await update(n.id, { data: { ...n.data, hidden: action === 'hide' } });
    return `${action === 'hide' ? 'Ocultados' : 'Mostrados'} ${targets.length} paneles.`;
  }
  if (action === 'zone') {
    need(2, false); const color = opt.color || 'iris'; if (!ZONE_COLORS.includes(color)) throw new Error(`--color: ${ZONE_COLORS.join(', ')}`);
    const picked = ids.slice(1).map(id => resolve(nodes.filter(n => n.type !== 'zone'), id)), spaces = new Set(picked.map(spaceOf));
    if (spaces.size > 1) throw new Error('Los paneles están en espacios distintos');
    const left = Math.min(...picked.map(n => n.x)) - ZONE_PAD, top = Math.min(...picked.map(n => n.y)) - ZONE_PAD - ZONE_HEADER;
    const right = Math.max(...picked.map(n => n.x + n.width)) + ZONE_PAD, bottom = Math.max(...picked.map(n => n.y + n.height)) + ZONE_PAD, spaceId = [...spaces][0];
    await call('node.create', { workspaceId: w.id, type: 'zone', title: ids[0], x: left, y: top, width: right - left, height: bottom - top, data: { color, ...(spaceId ? { spaceId } : {}) } });
    return `Zona "${ids[0]}" creada con ${picked.length} paneles.`;
  }
  if (action === 'unzone') { need(1, false); const targets = ids.map(id => resolve(nodes.filter(n => n.type === 'zone'), id)); for (const z of targets) await call('node.remove', { workspaceId: w.id, id: z.id }); return `Quitadas ${targets.length} zonas.`; }
  throw new Error(USAGE);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main().then(value => console.log(typeof value === 'string' ? value : JSON.stringify(value, null, 2)), error => { console.error(error.message); process.exitCode = 1; });
