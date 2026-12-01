// Sistema v3 · paridad «Hoy» / «Después».
// Mide lo que la capa «Después» (tokens.css + rules.css bajo [data-v3]) aún cambia sobre producción.
// Carga cada story de producción del build estático de Storybook, lee los estilos calculados, activa
// data-v3="a" en <html> sin recargar y vuelve a leer los MISMOS nodos. Lo que difiere es lo que falta
// por llevar a las hojas de src/. Con todo portado no queda ninguna diferencia y rules.css sobra.
//
// Uso (desde la raíz del repo, tras «npm run -s build-storybook»):
//   node design-system/v3/parity.mjs [--dir=storybook-static] [--only=regex] [--jobs=4] [--json=salida.json] [--all]
// Sale con 1 si queda alguna diferencia. --all lista también las desviaciones aceptadas.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const flags = process.argv.slice(2);
const flag = name => flags.find(f => f.startsWith(`--${name}=`))?.slice(name.length + 3);
const dir = path.resolve(flag('dir') || 'storybook-static');
const only = flag('only') ? new RegExp(flag('only'), 'i') : null;
const jobs = Number(flag('jobs')) || 4;
const showAll = flags.includes('--all');
const { chromium } = await import('playwright');

/* Desviaciones decididas: producción NO sigue aquí a la dirección «a» del portal y no cuentan como diferencia.
   Cada par es [hoy, después] en hexadecimal; vale con cualquier alfa. */
const ACCEPTED = [
  ['#909090', '#737373', '--ink-3 queda en #909090 por contraste (4,5:1 sobre --surface-3)'],
  ['#92908a', '#737373', '--idle sigue a la tinta terciaria de producción'],
  ['#c6f135', '#d4d4d4', '«Trabajando» sigue en lima (decisión del 2026-11-30)'],
  ['#e2ff7a', '#d4d4d4', '«Trabajando» sigue en lima: cabeza de la traza'],
  ['#5d7521', '#4a4a4a', '«Trabajando» sigue en lima: insignia'],
];

/* Diferencias que se dan por buenas con su motivo: rule y prop son expresiones regulares sobre la regla y la
   propiedad tal como salen en el informe. Es para desviaciones decididas, no para tapar lo que falta portar. */
const WAIVED = [
  // { rule: /\.ejemplo/, prop: /^border-radius/, why: 'motivo' },
];

// --- reglas de la capa «Después»: selectores de producción sin el prefijo [data-v3]
const css = fs.readFileSync(path.join(here, 'rules.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const splitTop = text => { const out = []; let depth = 0, cur = ''; for (const ch of text) { if (ch === '(' || ch === '[') depth++; else if (ch === ')' || ch === ']') depth--; if (ch === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur); return out.map(s => s.trim()).filter(Boolean); };
const rules = [];
const flat = css.replace(/@media[^{]*\{((?:[^{}]*\{[^{}]*\})*)[^{}]*\}/g, ''); // las de @media no se miden
for (const m of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const raw of splitTop(m[1])) {
  let sel = raw.replace(/^(\[data-v3\])+\s*/, '').trim();
  const pseudo = sel.match(/::(before|after)$/)?.[0] || null;
  if (pseudo) sel = sel.slice(0, -pseudo.length) || '*';
  rules.push({ raw, sel, pseudo, dynamic: /:(hover|focus|focus-visible|focus-within|active)\b|::-webkit/.test(sel) });
}
const tokens = [...new Set([...fs.readFileSync(path.join(here, 'tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(--[\w-]+)\s*:/g)].map(m => m[1]))];

// --- servidor estático
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.map': 'application/json' };
if (!fs.existsSync(path.join(dir, 'index.json'))) { console.error(`No hay build de Storybook en ${dir}: ejecuta «npm run -s build-storybook».`); process.exit(2); }
const server = http.createServer((req, res) => {
  let file = path.join(dir, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(dir)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

// Solo las stories que montan producción: el portal y las propuestas son maquetas.
const SKIP = /^(Sistema v3|Propuestas|Catálogo|Sidebar · comparación)/;
const stories = Object.values(JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8')).entries)
  .filter(e => e.type === 'story' && !SKIP.test(e.title) && (!only || only.test(`${e.title}/${e.name}`) || only.test(e.id)));

// --- lo que corre dentro de la página
const pageLib = accepted => {
  const PROPS = ['display', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'color', 'background-color', 'background-image', 'box-shadow', 'opacity',
    'border-top-left-radius', 'border-top-right-radius', 'border-bottom-left-radius', 'border-bottom-right-radius',
    'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'border-top-style',
    'outline-style', 'outline-color', 'outline-width', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap', 'min-height', 'max-width', 'list-style-type', 'text-decoration-line'];
  const PSEUDO = ['content', 'display', 'width', 'height', 'background-color', 'border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width', 'transform', 'border-top-left-radius', 'opacity', 'color'];
  const INHERITED = new Set(['color', 'font-size', 'font-weight', 'line-height', 'letter-spacing', 'text-transform', 'list-style-type']);
  const COLORISH = /color|shadow|background-image/;
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const pairs = accepted.map(([a, b]) => [hex(a), hex(b)]);
  const lin = v => { const x = Math.max(0, Math.min(1, v)); return Math.round((x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055) * 255); };
  // rgb()/rgba(), color(srgb …) y oklab(…) a [r, g, b, a] en 0-255
  const parse = text => {
    const body = text.slice(text.indexOf('(') + 1, text.lastIndexOf(')'));
    const [main, alpha] = body.split('/').map(s => s.trim());
    const n = main.replace(/^srgb\s+/, '').split(/[\s,]+/).filter(Boolean).map(Number);
    let a = alpha != null ? Number(alpha) : 1;
    if (text.startsWith('oklab')) {
      const [L, A, B] = n, l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3, m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3, s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
      return [lin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), lin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), lin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), a];
    }
    if (text.startsWith('color(')) return [n[0] * 255, n[1] * 255, n[2] * 255, a];
    if (n.length === 4 && alpha == null) a = n[3];
    return [n[0], n[1], n[2], a];
  };
  const COLOR = /(?:rgba?|oklab|color)\((?:[^()]|\([^()]*\))*\)/g;
  const near = (x, y, t = 3.5) => Math.abs(x[0] - y[0]) <= t && Math.abs(x[1] - y[1]) <= t && Math.abs(x[2] - y[2]) <= t;
  // 'same' si son el mismo valor, 'accepted' si la única diferencia es una desviación decidida, 'diff' si no.
  const compareColors = (a, b) => {
    const strip = v => v.replace(/^none,\s*/, '').replace(COLOR, '§');
    if (strip(a) !== strip(b)) return 'diff';
    const ca = (a.match(COLOR) || []).map(parse), cb = (b.match(COLOR) || []).map(parse);
    if (ca.length !== cb.length) return 'diff';
    let result = 'same';
    for (let i = 0; i < ca.length; i++) {
      const x = ca[i], y = cb[i];
      // El hairline de producción (#ffffff12, 7 %) y el del portal (8 %) son el mismo trazo.
      const alphaOk = Math.abs(x[3] - y[3]) <= 0.021;
      if (near(x, y) && alphaOk) continue;
      if (alphaOk && pairs.some(([p, q]) => near(x, p, 1.5) && near(y, q, 1.5))) { result = 'accepted'; continue; }
      return 'diff';
    }
    return result;
  };
  // El hairline de un control puede ser un borde de 1 px (portal) o un anillo interior (producción, que no suma
  // declaraciones border): con el mismo grosor y color son el mismo trazo.
  const edge = rec => {
    const width = parseFloat(rec['border-top-width']) || 0;
    if (width > 0 && rec['border-top-style'] !== 'none') return { width, color: rec['border-top-color'], rest: rec['box-shadow'] };
    const ring = rec['box-shadow'].match(/^((?:rgba?|oklab|color)\((?:[^()]|\([^()]*\))*\)) 0px 0px 0px (\d+(?:\.\d+)?)px inset$/);
    return ring ? { width: parseFloat(ring[2]), color: ring[1], rest: 'none' } : null;
  };
  const EDGE_KEYS = /^(box-shadow|border-top-style|border-(top|right|bottom|left)-(width|color))$/;
  window.__snap = () => {
    const els = window.__els || (window.__els = [...document.body.querySelectorAll('*')].filter(el => !/^(SCRIPT|STYLE|TEMPLATE|LINK|META|NOSCRIPT)$/.test(el.tagName) && !el.closest('#storybook-docs, .sb-preparing-story, .sb-preparing-docs, .sb-errordisplay, .sb-nopreview, .sb-wrapper')));
    return els.map(el => {
      if (!el.isConnected) return null;
      const cs = getComputedStyle(el), rec = {};
      for (const p of PROPS) rec[p] = cs.getPropertyValue(p);
      const box = el.getBoundingClientRect();
      rec['@w'] = Math.round(box.width); rec['@h'] = Math.round(box.height);
      for (const ps of ['::before', '::after']) {
        const pc = getComputedStyle(el, ps), content = pc.getPropertyValue('content');
        if (content && content !== 'none' && content !== 'normal') for (const p of PSEUDO) rec[`${ps} ${p}`] = pc.getPropertyValue(p);
        else rec[`${ps} content`] = 'none';
      }
      return rec;
    });
  };
  const sig = el => {
    if (!el) return '';
    const cls = typeof el.className === 'string' ? el.className : el.className?.baseVal || '';
    return el.tagName.toLowerCase() + cls.trim().split(/\s+/).filter(Boolean).slice(0, 4).map(c => `.${c}`).join('');
  };
  window.__diff = (before, after, rules) => {
    const els = window.__els, idx = new Map(els.map((el, i) => [el, i])), out = [];
    const parentOf = i => idx.get(els[i].parentElement);
    const attribute = (el, pseudo) => {
      const hit = (node, sel) => { try { return node.matches(sel); } catch { return false; } };
      const own = rules.filter(r => !r.dynamic && (pseudo ? r.pseudo === pseudo : !r.pseudo) && hit(el, r.sel));
      if (own.length) return own.map(r => r.raw);
      const loose = rules.filter(r => !r.dynamic && hit(el, r.sel));
      if (loose.length) return loose.map(r => r.raw);
      for (let up = el.parentElement, depth = 0; up && depth < 6; up = up.parentElement, depth++) {
        const anc = rules.filter(r => !r.dynamic && !r.pseudo && hit(up, r.sel));
        if (anc.length) return anc.map(r => `↑ ${r.raw}`);
      }
      return ['(sin regla: token de tokens.css)'];
    };
    before.forEach((b, i) => {
      const a = after[i];
      if (!b || !a) return;
      const el = els[i], p = parentOf(i), pb = p != null ? before[p] : null, pa = p != null ? after[p] : null, changes = [];
      const eb = edge(b), ea = edge(a), sameEdge = eb && ea && eb.width === ea.width && eb.rest === ea.rest && compareColors(eb.color, ea.color) !== 'diff';
      for (const key of Object.keys(b)) {
        if (key === '@w' || key === '@h') continue;
        if (sameEdge && EDGE_KEYS.test(key)) continue;
        const x = b[key], y = a[key] ?? 'none';
        if (x === y) continue;
        let accepted = false;
        if (COLORISH.test(key)) { const verdict = compareColors(x, y); if (verdict === 'same') continue; accepted = verdict === 'accepted'; }
        if (INHERITED.has(key) && pb && pb[key] === x && pa[key] === y) continue;
        const side = key.match(/^border-(top|right|bottom|left)-color$/)?.[1];
        if (side && parseFloat(b[`border-${side}-width`]) === 0 && parseFloat(a[`border-${side}-width`]) === 0) continue;
        if (/^outline-(color|width)$/.test(key) && b['outline-style'] === 'none' && a['outline-style'] === 'none') continue;
        changes.push([key, x, y, accepted]);
      }
      // Ancho y alto de un pseudo-elemento que no cambia nada más: siguen al reflujo, no a la capa.
      for (const ps of ['::before', '::after']) {
        const own = changes.filter(c => c[0].startsWith(`${ps} `));
        if (own.length && own.every(c => /(width|height)$/.test(c[0]) && !/border/.test(c[0]))) for (const c of own) changes.splice(changes.indexOf(c), 1);
      }
      // El tamaño solo cuenta si el propio nodo cambia algo más: un salto suelto es reflujo de texto.
      const real = changes.filter(c => !c[3]);
      if (real.some(c => !/^::(before|after) (width|height)$/.test(c[0])) && (b['@w'] !== a['@w'] || b['@h'] !== a['@h'])) changes.push(['@tamaño', `${b['@w']}×${b['@h']}`, `${a['@w']}×${a['@h']}`, false]);
      if (!changes.length) return;
      const s = `${sig(el)} < ${sig(el.parentElement)}`;
      for (const [key, x, y, accepted] of changes) out.push({ sig: s, prop: key, before: x, after: y, accepted, rules: attribute(el, key.startsWith('::') ? key.slice(0, key.indexOf(' ')) : null) });
    });
    return out;
  };
  window.__tokens = names => { const cs = getComputedStyle(document.documentElement); return Object.fromEntries(names.map(n => [n, cs.getPropertyValue(n).trim().replace(/\s+/g, ' ')])); };
};

const browser = await chromium.launch({ executablePath: chromium.executablePath(), headless: true });
const agg = new Map(), failures = [];
let tokenDiff = null, done = 0;
const queue = [...stories];
const worker = async () => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  for (let story = queue.shift(); story; story = queue.shift()) {
    const page = await context.newPage();
    try {
      const url = `http://127.0.0.1:${port}/iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story`;
      await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => page.goto(url, { waitUntil: 'load', timeout: 45000 }));
      await page.waitForTimeout(900);
      // Sin transiciones ni animaciones: se miden estados finales. Las familias tipográficas no se comparan
      // (el portal solo cambia los respaldos) y un salto de tamaño suelto se toma por reflujo de texto.
      await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; caret-color: transparent !important; }' });
      await page.evaluate(pageLib, ACCEPTED);
      await page.waitForTimeout(120);
      const before = await page.evaluate(() => window.__snap());
      const tokensBefore = tokenDiff ? null : await page.evaluate(names => window.__tokens(names), tokens);
      await page.evaluate(() => { document.documentElement.dataset.v3 = 'a'; });
      await page.waitForTimeout(220);
      const after = await page.evaluate(() => window.__snap());
      if (tokensBefore && !tokenDiff) { const tokensAfter = await page.evaluate(names => window.__tokens(names), tokens); tokenDiff = Object.keys(tokensBefore).filter(k => tokensBefore[k] !== tokensAfter[k]).map(k => ({ token: k, hoy: tokensBefore[k], despues: tokensAfter[k] })); }
      for (const d of await page.evaluate(([b, a, r]) => window.__diff(b, a, r), [before, after, rules])) for (const rule of d.rules) {
        const key = [rule, d.prop, d.before, d.after].join('\u0001');
        const item = agg.get(key) || { rule, prop: d.prop, before: d.before, after: d.after, accepted: d.accepted, count: 0, sigs: new Set(), stories: new Set() };
        item.count++; if (item.sigs.size < 4) item.sigs.add(d.sig); if (item.stories.size < 3) item.stories.add(story.id);
        agg.set(key, item);
      }
    } catch (error) { failures.push(`${story.id}: ${String(error).slice(0, 160)}`); }
    await page.close();
    done++;
  }
  await context.close();
};
await Promise.all(Array.from({ length: jobs }, worker));
await browser.close();
server.close();

const items = [...agg.values()].map(i => ({ ...i, sigs: [...i.sigs], stories: [...i.stories] }));
for (const i of items) { const waiver = WAIVED.find(w => (!w.rule || w.rule.test(i.rule)) && (!w.prop || w.prop.test(i.prop))); if (waiver) { i.accepted = true; i.why = waiver.why; } }
const pending = items.filter(i => !i.accepted), accepted = items.filter(i => i.accepted);
if (flag('json')) fs.writeFileSync(flag('json'), JSON.stringify({ stories: stories.length, failures, tokenDiff, pending, accepted }, null, 1));
const short = v => (v.length > 64 ? `${v.slice(0, 61)}…` : v);
const total = list => list.reduce((n, i) => n + i.count, 0);
const print = list => {
  const byRule = new Map();
  for (const i of list) (byRule.get(i.rule) || byRule.set(i.rule, []).get(i.rule)).push(i);
  for (const [rule, group] of [...byRule.entries()].sort((a, b) => total(b[1]) - total(a[1]))) {
    console.log(`\n■ ${rule}  (${total(group)})`);
    for (const i of group.sort((a, b) => b.count - a.count).slice(0, 8)) console.log(`   ${i.prop}: ${short(i.before)} → ${short(i.after)}  ×${i.count}  [${i.sigs[0]}]  {${i.stories.slice(0, 2).join(', ')}}`);
    if (group.length > 8) console.log(`   … y ${group.length - 8} variantes más`);
  }
};
console.log(`Stories de producción medidas: ${done}/${stories.length}${failures.length ? ` · ${failures.length} no cargaron` : ''}`);
for (const f of failures.slice(0, 8)) console.log(`  NO CARGÓ ${f}`);
console.log(`Tokens de tokens.css que difieren de :root: ${tokenDiff?.length ?? '?'} (informativo: cuentan solo si cambian algo en pantalla)`);
if (showAll) for (const t of tokenDiff || []) console.log(`   ${t.token}: ${short(t.hoy)} → ${short(t.despues)}`);
if (pending.length) { console.log(`\nDIFERENCIAS PENDIENTES: ${total(pending)} en ${new Set(pending.map(i => i.rule)).size} reglas`); print(pending); }
if (showAll && accepted.length) { console.log(`\nDESVIACIONES ACEPTADAS: ${total(accepted)}`); print(accepted); }
const live = new Set(pending.map(i => i.rule.replace(/^↑ /, '')));
const quiet = rules.filter(r => !r.dynamic && !live.has(r.raw));
if (showAll) { console.log(`\nSelectores de rules.css que ya no cambian nada en ninguna story (${quiet.length}; sin cobertura o ya portados):`); console.log(quiet.map(r => `   ${r.raw}`).join('\n')); }
const dynamic = rules.filter(r => r.dynamic);
if (dynamic.length) console.log(`\nSelectores de hover o foco de rules.css, no medibles aquí (${dynamic.length}): ${dynamic.map(r => r.raw).join(' · ')}`);
console.log(`\nPARIDAD: ${pending.length ? `${total(pending)} diferencias pendientes` : `0 diferencias pendientes${failures.length ? ' (con stories sin cargar)' : ''}`} · ${total(accepted)} desviaciones aceptadas`);
process.exit(pending.length || failures.length ? 1 : 0);
