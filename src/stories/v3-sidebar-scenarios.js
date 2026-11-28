import { PANEL_ICONS } from '../components/PanelIcons.js';

// Escenarios del Sidebar para el portal Sistema v3. Datos deterministas con la
// forma exacta que consumen SidebarPanels/buildSessionRows, RailUsage/summarize,
// ProjectSwitcher, Spaces y OrchestratorRailEntry. Fechas relativas a Date.now().

const M = 60000, H = 60 * M, D = 24 * H;
const S5 = 'Sesión · 5 h', WK = 'Semanal · todos los modelos', WK_SHORT = 'Semanal';

export const SESSION_SETS = [
  { id: 'vacio', label: 'Vacío', note: 'Proyecto sin sesiones ni paneles: estados vacíos de ambas secciones.' },
  { id: 'tipico', label: 'Típico', note: '5 sesiones en los tres grupos y un navegador colgado de su sesión.' },
  { id: 'te-necesitan', label: 'Te necesitan', note: '4 sesiones piden algo distinto: permiso, confianza, pregunta y decisión.' },
  { id: 'muchas', label: '32 sesiones', note: 'Densidad compacta, «Mostrar más» y una sesión seleccionada fuera de la vista.' },
  { id: 'nombres-largos', label: 'Nombres largos', note: 'Títulos de 80+ caracteres, ramas, títulos repetidos y uno sin título.' },
  { id: 'un-estado', label: 'Un solo estado', note: '8 sesiones trabajando: sin etiquetas de grupo.' },
  { id: 'planes', label: 'Planes', note: 'Fase en curso, plan completo, fase bloqueada y sesión sin plan.' },
  { id: 'desconocido', label: 'Estado desconocido', note: 'Sesiones sin lectura del host: «Estado desconocido».' },
];

export const LIMIT_SETS = [
  { id: 'sin-datos', label: 'Sin datos', note: 'Sin lectura ni error: el bloque de límites no aparece.' },
  { id: 'un-proveedor', label: 'Un proveedor', note: 'Claude Max con sesión de 5 h y semanal holgadas.' },
  { id: 'claude-codex', label: 'Claude y Codex', note: 'Claude en aviso semanal; Codex solo con ventana semanal.' },
  { id: 'cinco', label: 'Cinco proveedores', note: 'Ventanas mezcladas, uno sin sesión, uno sin 5 h y uno con ventana mensual.' },
  { id: 'al-limite', label: 'Al límite', note: 'Claude semanal al 93 %, Codex agotado con reinicio en 2 h 10 min.' },
  { id: 'desactualizado', label: 'Desactualizado', note: 'Última lectura hace 3 h, marcada como vieja con motivo.' },
  { id: 'espera-429', label: 'En espera (429)', note: 'Codex en espera por exceso de consultas, con reintento.' },
  { id: 'error', label: 'Error', note: 'Sin datos y con error: «Límites no disponibles».' },
  { id: 'cargando', label: 'Cargando', note: 'Lectura previa visible mientras se actualiza.' },
];

export const PROJECT_SETS = [
  { id: 'uno', label: 'Un proyecto', note: 'Un único proyecto y solo el espacio Principal.' },
  { id: 'seis', label: 'Seis proyectos', note: 'Proyectos con estados distintos y 3 espacios.' },
  { id: 'veinticinco', label: 'Veinticinco proyectos', note: 'Lista larga con nombres extensos, 4 con pendientes y 7 espacios.' },
];

const TYPE_SPECS = [
  ['terminal', 'Terminal', 'Una sesión con un agente o una terminal', 'space'],
  ['browser', 'Navegador', 'Una página web dentro del proyecto', 'space'],
  ['note', 'Nota', 'Texto libre que se queda en el mapa', 'space'],
  ['zone', 'Zona', 'Un área con nombre para agrupar paneles', 'space'],
  ['mission', 'Misión', 'Agrupa trabajo con un propósito', 'space'],
  ['tasks', 'Trabajo', 'Tareas y cards del proyecto', 'project'],
  ['context', 'Contexto', 'Memoria y documentos del proyecto', 'project'],
  ['git', 'Git', 'Cambios, ramas y worktrees', 'project'],
  ['services', 'Servicios', 'Procesos y puertos', 'project'],
  ['docker', 'Docker', 'Contenedores de esta carpeta', 'project'],
  ['playwright', 'Playwright', 'Automatización y trazas reales', 'automation'],
];
const TYPES = TYPE_SPECS.map(([type, name, description, group]) => [type, name, PANEL_ICONS[type], description, group]);

// Lo que el host entrega por sesión (activity.sessions → terminalActivity).
const STATES = {
  permiso: { tone: 'warning', needsYou: true, label: 'Pide permiso', screenState: 'awaiting_approval', agent: 'awaiting_approval' },
  confiar: { tone: 'warning', needsYou: true, label: 'Pide confiar en la carpeta', screenState: 'awaiting_approval', screenReason: 'trust', agent: 'awaiting_approval' },
  pregunta: { tone: 'warning', needsYou: true, label: 'Tiene una pregunta', agent: 'awaiting_input' },
  decision: { tone: 'warning', needsYou: true, label: 'Espera tu decisión', agent: 'awaiting_input' },
  turno: { tone: 'warning', needsYou: true, label: 'Terminó · tu turno', screenState: 'awaiting_input', agent: 'awaiting_input' },
  trabajando: { tone: 'working', needsYou: false, label: 'Trabajando', screenState: 'working', agent: 'running' },
  espera: { tone: 'unknown', needsYou: false, label: 'En espera', agent: 'idle' },
  completada: { tone: 'neutral', needsYou: false, label: 'Completada', agent: 'completed' },
  cerrada: { tone: 'unknown', needsYou: false, label: 'Cerrada', status: 'exited', agent: 'idle' },
  bloqueada: { tone: 'neutral', needsYou: false, label: 'Bloqueada', agent: 'blocked' },
  error: { tone: 'unknown', needsYou: false, label: 'Cerrada · código 1', status: 'exited', exitCode: 1, agent: 'failed' },
};

const MODELS = { claude: 'anthropic/claude-opus-5-5', codex: 'openai/gpt-5-codex', opencode: 'opencode/qwen3-coder' };
const phases = (...list) => ({ phases: list.map(([title, status], i) => ({ id: `fase-${i + 1}`, title, status, taskId: status === 'pending' ? null : `task-fase-${i + 1}` })) });

// [título, proveedor, estado (null = sin entrada en el mapa), minutos, extra de data]
const SESSION_SPECS = {
  vacio: () => ({ terms: [], panels: [] }),
  tipico: () => ({
    terms: [
      ['Añadir cupones al checkout', 'claude', 'permiso', 2],
      ['Corregir test intermitente de pagos', 'codex', 'trabajando', 1],
      ['Revisar accesibilidad del carrito', 'claude', 'trabajando', 4],
      ['Actualizar React Router a v7', 'opencode', 'completada', 38],
      ['npm run dev', 'terminal', 'espera', 95],
    ],
    panels: [['browser', 'Vista previa · carrito', { owner: 2, url: 'http://127.0.0.1:5173/carrito' }], ['note', 'Criterios de los cupones'], ['git', 'Git']],
    selected: 0,
  }),
  'te-necesitan': () => ({
    terms: [
      ['Borrar caché de staging', 'claude', 'permiso', 1],
      ['Configurar el monorepo', 'codex', 'confiar', 3],
      ['Webhook de reembolsos', 'claude', 'pregunta', 6],
      ['Migración de esquema v14', 'opencode', 'decision', 12],
      ['Paginación en /api/pedidos', 'claude', 'trabajando', 1],
      ['Cache de catálogo en Redis', 'codex', 'trabajando', 2],
      ['Tests e2e del pago con tarjeta', 'claude', 'trabajando', 5],
      ['Documentar la API de cupones', 'claude', 'completada', 27],
      ['Exportar pedidos a CSV', 'codex', 'completada', 64],
      ['Limpiar ramas viejas', 'opencode', 'espera', 130],
      ['psql staging', 'terminal', 'espera', 200],
      ['Revisar alertas de Sentry', 'claude', 'cerrada', 310],
    ],
    panels: [['note', 'Decisiones pendientes'], ['browser', 'Staging · tienda', { url: 'https://staging.tienda.dev' }]],
    selected: 2,
  }),
  muchas: () => {
    const titles = [
      'Migrar pagos a Stripe Billing', 'Revisar permisos del bucket de facturas', 'Corregir test intermitente de checkout', 'Paginación en /api/pedidos',
      'npm run dev', 'Índices en la tabla de sesiones', 'Traducir correos de confirmación', 'Quitar dependencia de moment.js',
      'Webhook de reembolsos', 'Cache de catálogo en Redis', 'Auditoría de accesibilidad del carrito', 'psql staging',
      'Tipos estrictos en el cliente HTTP', 'Métricas de latencia en Grafana', 'Flujo de recuperación de contraseña', 'Límite de intentos en el login',
      'Exportar pedidos a CSV', 'Refactor del store de carrito', 'docker compose logs -f', 'Revisar PR #482 de descuentos',
      'Logs estructurados en el worker', 'Lighthouse de la portada', 'Validación de direcciones con Zod', 'Cola de reintentos de envíos',
      'Documentar la API de cupones', 'vitest --watch', 'Feature flag del nuevo checkout', 'Limpiar ramas viejas',
      'Benchmark del buscador', 'Tests e2e del pago con tarjeta', 'Rotar claves de la API de envíos', 'Revisar alertas de Sentry',
    ];
    const providers = ['claude', 'codex', 'claude', 'opencode', 'terminal', 'claude', 'codex'];
    const special = { 1: 'permiso', 19: 'pregunta', 29: 'confiar', 15: 'bloqueada', 26: 'error' };
    const working = new Set([0, 3, 5, 9, 12, 17, 22, 25, 28]);
    const rest = ['completada', 'espera', 'cerrada'];
    return {
      terms: titles.map((title, i) => [title, providers[i % 7], special[i] || (working.has(i) ? 'trabajando' : rest[i % 3]), (i * 7) % 180 + 1]),
      panels: [
        ['browser', 'Stripe · panel de pruebas', { owner: 0, url: 'https://dashboard.stripe.com/test' }],
        ['browser', 'API · /api/pedidos', { owner: 3, url: 'http://127.0.0.1:4000/api/pedidos' }],
        ['browser', 'Catálogo en local', { owner: 9, url: 'http://127.0.0.1:5173/catalogo' }],
        ['browser', 'Staging · tienda', { url: 'https://staging.tienda.dev' }],
        ['note', 'Notas de la migración'], ['note', 'Checklist de release'],
        ['zone', 'Pagos'], ['zone', 'Infra'],
        ['tasks', 'Trabajo'], ['git', 'Git'], ['services', 'Servicios'],
        ['playwright', 'Trazas e2e'], ['docker', 'Docker'], ['context', 'Contexto'],
      ],
      selected: 27,
    };
  },
  'nombres-largos': () => ({
    terms: [
      ['Refactorizar el módulo de conciliación bancaria para soportar múltiples monedas y redondeos por país', 'claude', 'trabajando', 3],
      ['feature/checkout-v2-integracion-pasarela-adyen-con-3ds2-y-reintentos-idempotentes-por-pedido', 'codex', 'permiso', 1],
      ['Investigar por qué el worker de exportaciones consume 4 GB de memoria al procesar pedidos antiguos', 'opencode', 'espera', 45],
      ['Corregir el cálculo de IVA. Afecta a facturas emitidas desde octubre y a las notas de crédito', 'claude', 'trabajando', 8],
      ['Revisar PR #512', 'claude', 'trabajando', 2],
      ['Revisar PR #512', 'codex', 'completada', 33],
      ['', 'claude', 'completada', 70],
      ['fix/hotfix-2026-11-27-timeout-en-callback-de-envios-cuando-el-transportista-responde-tarde', 'claude', 'bloqueada', 22],
    ],
    panels: [
      ['browser', 'Documentación de Adyen · 3D Secure 2 · flujo nativo con reintentos', { owner: 1, url: 'https://docs.adyen.com/online-payments/3d-secure' }],
      ['note', 'Notas de la reunión con el equipo de pagos sobre la conciliación multimoneda y los redondeos por país'],
    ],
    selected: 1,
  }),
  'un-estado': () => ({
    terms: [
      ['Migrar pagos a Stripe Billing', 'claude', 'trabajando', 1], ['Índices en la tabla de sesiones', 'codex', 'trabajando', 2],
      ['Traducir correos de confirmación', 'opencode', 'trabajando', 3], ['Cache de catálogo en Redis', 'claude', 'trabajando', 4],
      ['vitest --watch', 'terminal', 'trabajando', 5], ['Tipos estrictos en el cliente HTTP', 'codex', 'trabajando', 7],
      ['Cola de reintentos de envíos', 'claude', 'trabajando', 9], ['Benchmark del buscador', 'opencode', 'trabajando', 12],
    ],
    panels: [],
  }),
  planes: () => ({
    terms: [
      ['Migrar autenticación a OAuth 2.1', 'claude', 'trabajando', 2, { plan: phases(['Inventario de clientes', 'done'], ['Adaptar el middleware', 'running'], ['Rotar secretos', 'pending'], ['Probar en staging', 'pending'], ['Retirar el flujo antiguo', 'pending']) }],
      ['Rediseño del panel de pedidos', 'codex', 'completada', 41, { plan: phases(['Auditoría', 'done'], ['Componentes', 'done'], ['Tabla de pedidos', 'done'], ['Pruebas visuales', 'done']) }],
      ['Separar el monolito de envíos', 'claude', 'bloqueada', 18, { plan: phases(['Mapa de dependencias', 'done'], ['Contrato con el servicio de tarifas', 'blocked'], ['Extraer el servicio', 'pending']) }],
      ['Plan de pruebas de carga', 'claude', 'decision', 6, { plan: phases(['Escenarios', 'done'], ['Datos de prueba', 'done'], ['Ejecutar en staging', 'pending'], ['Analizar resultados', 'pending'], ['Informe', 'pending']) }],
      ['Actualizar dependencias', 'opencode', 'espera', 90],
    ],
    panels: [['tasks', 'Trabajo']],
  }),
  desconocido: () => ({
    terms: [
      ['Sesión restaurada tras reinicio', 'claude', null, 0],
      ['Shell de staging', 'terminal', null, 0],
      ['Revisar migraciones', 'codex', null, 0],
      ['Corregir test intermitente de pagos', 'claude', 'trabajando', 2],
      ['Exportar pedidos a CSV', 'opencode', 'espera', 50],
    ],
    panels: [['note', 'Pasos tras el reinicio del host']],
  }),
};

const iso = at => new Date(at).toISOString();

function buildSessions(pid, cwd, terms, panels, now) {
  const nodes = [], sessions = {};
  terms.forEach(([title, provider, state, minutes, extra = {}], i) => {
    const id = `${pid}-s${i + 1}`, sessionId = `sess-${pid}-${i + 1}`, s = state ? STATES[state] : null;
    const data = { sessionId, cwd, agent: { status: s?.agent || 'idle' }, ...extra };
    if (provider !== 'terminal') data.chat = { provider, models: { [provider]: MODELS[provider] } };
    nodes.push({ id, type: 'terminal', title, x: (i % 4) * 660, y: Math.floor(i / 4) * 500, width: 620, height: 460, data });
    if (!s) return;
    const { agent, ...entry } = s;
    sessions[id] = { id: sessionId, nodeId: id, title, status: 'running', ...entry, agentState: agent, updatedAt: iso(now - minutes * M) };
  });
  panels.forEach(([type, title, { owner, url } = {}], i) => {
    const data = {};
    if (url) data.url = url;
    if (owner != null) data.agentTerminal = `sess-${pid}-${owner + 1}`;
    if (type === 'note') data.text = title;
    nodes.push({ id: `${pid}-p${i + 1}`, type, title, x: (i % 4) * 520, y: 2200 + Math.floor(i / 4) * 360, width: 480, height: 320, data });
  });
  return { nodes, sessions };
}

function limitsData(id, now) {
  const win = (label, percent, resetMs, seconds) => ({ label, percent, resetsAt: iso(now + resetMs), windowSeconds: seconds });
  const s5 = (percent, resetMs) => win(S5, percent, resetMs, 5 * 3600);
  const wk = (percent, resetMs, label = WK) => win(label, percent, resetMs, 7 * 86400);
  const p = (pid, label, plan, windows, extra = {}) => ({ id: pid, label, available: true, plan, updatedAt: iso(now - M), windows, ...extra });
  const claudeCodex = () => [p('claude', 'Claude', 'Max', [s5(64, H + 40 * M), wk(71, 3 * D + 5 * H)]), p('codex', 'Codex', 'Pro', [wk(38, 5 * D + 2 * H, WK_SHORT)])];
  const sets = {
    'sin-datos': () => ({ data: null, loading: false, error: null }),
    'un-proveedor': () => ({ providers: [p('claude', 'Claude', 'Max', [s5(42, 2 * H + 15 * M), wk(31, 4 * D + 3 * H)])] }),
    'claude-codex': () => ({ providers: claudeCodex() }),
    cinco: () => ({ providers: [
      p('claude', 'Claude', 'Max', [s5(48, 3 * H + 5 * M), wk(66, 2 * D + 6 * H), wk(81, 2 * D + 6 * H, 'Semanal · Opus')]),
      p('codex', 'Codex', 'Pro', [s5(22, 4 * H + 20 * M), wk(45, 6 * D, WK_SHORT)]),
      p('opencode', 'OpenCode', null, [], { available: false, reason: 'Sin sesión iniciada' }),
      p('gemini', 'Gemini', 'Pro', [wk(27, 4 * D + 12 * H, WK_SHORT)]),
      p('copilot', 'Copilot', 'Business', [win('Mensual', 54, 17 * D, 30 * 86400)]),
    ] }),
    'al-limite': () => ({ providers: [
      p('claude', 'Claude', 'Max', [s5(58, 3 * H + 30 * M), wk(93, D + 4 * H)]),
      p('codex', 'Codex', 'Pro', [wk(100, 2 * H + 10 * M, WK_SHORT)], { limitReached: true }),
      p('gemini', 'Gemini', 'Pro', [wk(12, 5 * D, WK_SHORT)]),
    ] }),
    desactualizado: () => ({ providers: [
      p('claude', 'Claude', 'Max', [s5(37, 50 * M), wk(58, 3 * D)], { updatedAt: iso(now - 3 * H), stale: true, staleSince: iso(now - 3 * H), reason: 'La sesión expiró; vuelve a iniciar sesión' }),
      p('codex', 'Codex', 'Pro', [wk(41, 4 * D, WK_SHORT)], { updatedAt: iso(now - 3 * H), stale: true, staleSince: iso(now - 3 * H), reason: 'Sin respuesta del proveedor' }),
    ] }),
    'espera-429': () => ({ providers: [
      p('claude', 'Claude', 'Max', [s5(44, 2 * H), wk(52, 3 * D)]),
      p('codex', 'Codex', 'Pro', [s5(31, H + 20 * M), wk(52, 4 * D, WK_SHORT)], { available: false, status: 'rate_limited', reason: 'Demasiadas consultas (429)', retryAt: iso(now + 4 * M), updatedAt: iso(now - 2 * M) }),
    ] }),
    error: () => ({ data: null, loading: false, error: 'No se pudieron leer los límites' }),
    cargando: () => ({ data: { providers: claudeCodex() }, loading: true, error: null }),
  };
  if (!sets[id]) throw new Error(`Conjunto de límites desconocido: ${id}`);
  const out = sets[id]();
  return 'data' in out ? out : { data: out, loading: false, error: null };
}

const OTHER_NAMES = [
  'facturacion-api', 'app-movil', 'docs-portal', 'infra-terraform', 'motor-busqueda', 'panel-administracion',
  'servicio-notificaciones', 'plataforma-de-pagos-internacionales-con-conciliacion-bancaria', 'design-tokens', 'cli-despliegues',
  'scraper-precios', 'monorepo-frontend-compartido-entre-equipos-de-producto', 'auth-gateway', 'etl-ventas', 'bot-soporte',
  'sdk-javascript', 'landing-campanas', 'analitica-eventos-tiempo-real-kafka-clickhouse', 'worker-imagenes', 'api-inventario',
  'prototipo-realidad-aumentada-para-catalogo-de-muebles', 'tests-carga', 'migraciones-legado-oracle', 'extension-navegador',
];
const OTHER_TITLES = ['Revisar PR de dependencias', 'Corregir build en CI', 'Actualizar esquema OpenAPI', 'Investigar fuga de memoria', 'Ajustar el rate limit', 'Añadir tests de contrato', 'Migrar a Node 24', 'Revisar logs de producción'];
const OTHER_PROVIDERS = ['claude', 'codex', 'opencode', 'claude', 'terminal'];
const NEED_STATES = ['permiso', 'pregunta', 'decision'];
const SPACE_NAMES = ['Interfaz', 'Investigación', 'Revisión de PR', 'Infra', 'Pagos', 'Documentación'];

// [necesitan, trabajando, en reposo] por proyecto (sin contar el activo).
const PROJECT_SPECS = {
  uno: () => ({ mixes: [], spaces: 0 }),
  seis: () => ({ mixes: [[2, 1, 1], [0, 3, 0], [0, 0, 2], [0, 0, 0], [1, 2, 3]], spaces: 2 }),
  veinticinco: () => ({
    mixes: OTHER_NAMES.map((_, i) => {
      const needs = i === 7 ? 3 : [0, 4, 15].includes(i) ? 1 : 0;
      if (!needs && i % 6 === 3) return [0, 0, 0];
      return [needs, [0, 2, 1, 0, 3][i % 5], [1, 0, 2, 3, 1][i % 5]];
    }),
    spaces: 6,
  }),
};

const project = (slug, i, nodes, extra = {}) => ({
  id: `proj-${slug}`, name: slug, path: `/home/dev/code/${slug}`, canonicalPath: `/home/dev/code/${slug}`,
  camera: { x: 0, y: 0, zoom: 1 }, nodes, tasks: [], missions: [], workflows: [], contextRefs: [], services: [], attention: [], spaces: [],
  usage: { count: 40 - i, lastAccessAt: iso(Date.now() - (i + 1) * 3 * H) }, ...extra,
});

function otherProject(slug, i, [needs, working, rest], now) {
  const states = [...Array.from({ length: needs }, (_, k) => NEED_STATES[(i + k) % 3]), ...Array(working).fill('trabajando'), ...Array.from({ length: rest }, (_, k) => (k % 2 ? 'completada' : 'espera'))];
  const terms = states.map((state, k) => [OTHER_TITLES[(i + k) % OTHER_TITLES.length], OTHER_PROVIDERS[(i + k) % OTHER_PROVIDERS.length], state, (i * 11 + k * 17) % 240 + 1]);
  const { nodes, sessions } = buildSessions(`p${i + 1}`, `/home/dev/code/${slug}`, terms, [], now);
  return { project: project(slug, i + 1, nodes), nodes, sessions };
}

const CONNECTION = {
  connected: { status: 'connected', label: 'Conectado' },
  reconnecting: { status: 'reconnecting', label: 'Reconectando…' },
  disconnected: { status: 'disconnected', label: 'Sin conexión con el host' },
};

export function buildScenario({ sessions = 'tipico', limits = 'claude-codex', projects = 'seis', connection = 'connected' } = {}) {
  const now = Date.now();
  const sessionSpec = SESSION_SPECS[sessions], projectSpec = PROJECT_SPECS[projects];
  if (!sessionSpec) throw new Error(`Conjunto de sesiones desconocido: ${sessions}`);
  if (!projectSpec) throw new Error(`Conjunto de proyectos desconocido: ${projects}`);
  if (!CONNECTION[connection]) throw new Error(`Conexión desconocida: ${connection}`);

  const slug = 'checkout-web', cwd = `/home/dev/code/${slug}`;
  const { terms, panels, selected: selectedIndex } = sessionSpec();
  const built = buildSessions('act', cwd, terms, panels, now);
  const { mixes, spaces: spaceCount } = projectSpec();
  const spaceList = SPACE_NAMES.slice(0, spaceCount).map((name, k) => ({ id: `space-${k + 1}`, name }));
  // Paneles de los otros espacios: cuentan en el selector de espacios, no en la vista activa.
  const spaceNodes = spaceList.flatMap((space, k) => Array.from({ length: (k % 3) + 1 }, (_, j) => ({
    id: `act-${space.id}-n${j + 1}`, type: 'note', title: `${space.name} · nota ${j + 1}`, x: 4000 + j * 520, y: k * 360, width: 480, height: 320, data: { spaceId: space.id, text: space.name },
  })));
  const workspace = project(slug, 0, [...built.nodes, ...spaceNodes], { spaces: spaceList, usage: { count: 99, lastAccessAt: iso(now - 5 * M) } });
  const otherProjects = mixes.map((mix, i) => otherProject(OTHER_NAMES[i], i, mix, now));
  const needsOf = map => Object.values(map).filter(s => s.needsYou).length;

  return {
    workspaces: [workspace, ...otherProjects.map(o => o.project)],
    workspace,
    spaces: { spaces: spaceList, active: null },
    nodes: built.nodes,
    sessions: built.sessions,
    limits: limitsData(limits, now),
    connection: { ...CONNECTION[connection] },
    hubPending: needsOf(built.sessions) + otherProjects.reduce((sum, o) => sum + needsOf(o.sessions), 0),
    selected: selectedIndex != null ? [`act-s${selectedIndex + 1}`] : [],
    focused: null,
    types: TYPES,
    otherProjects,
  };
}
