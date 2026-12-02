import React, { useId } from 'react';
import '../identity.css';

// Propuesta de iconos · misma API que src/components/ShellIcons.jsx (size,
// variant, active, className) para poder sustituirlo sin tocar a quien lo usa.
//
// Rejilla de 24 px, área viva 3–21, trazo de 1,5 (1 px exacto a 16 px), puntas
// y uniones redondas. Cada glifo se declara por partes y de ahí salen las dos
// variantes, así la sólida es siempre la misma silueta que la de línea:
//   body   formas cerradas      línea: trazo · sólida: relleno
//   detail trazos dentro        línea: trazo · sólida: recorte
//   hole   formas cerradas      línea: trazo · sólida: recorte relleno
//   open   trazos sin cuerpo    línea: 1,5  · sólida: 2,25
// El recorte usa una máscara, nunca un segundo color: la sólida funciona sobre
// cualquier tecla activa.
const ROUND = { strokeLinecap: 'round', strokeLinejoin: 'round' };

function glyph(name, { body = null, detail = null, hole = null, open = null }) {
  function Icon({ size = 20, variant = 'auto', active = false, className = '', strokeWidth: _strokeWidth, ...props }) {
    const mask = `si-${useId().replace(/[^\w-]/g, '')}`;
    return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...props} className={`shell-icon ${className}`} data-icon={name} data-variant={active ? 'solid' : variant}>
      <g className="shell-icon__line" fill="none" stroke="currentColor" strokeWidth="1.5" {...ROUND}>{body}{detail}{hole}{open}</g>
      <g className="shell-icon__solid">
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <g fill="#fff" stroke="#fff" strokeWidth="1.5" {...ROUND}>{body}</g>
          <g fill="none" stroke="#fff" strokeWidth="2.25" {...ROUND}>{open}</g>
          <g fill="none" stroke="#000" strokeWidth="1.75" {...ROUND}>{detail}</g>
          <g fill="#000" stroke="#000" strokeWidth="1" {...ROUND}>{hole}</g>
        </mask>
        <rect width="24" height="24" fill="currentColor" mask={`url(#${mask})`} />
      </g>
    </svg>;
  }
  Icon.displayName = `${name}Icon`;
  return Icon;
}

// Dos contenedores para todo el set: ventana (18 × 16) y cuadro (18 × 18).
const WINDOW = <rect x="3.75" y="4.75" width="16.5" height="14.5" rx="3" />;
const SQUARE = <rect x="3.75" y="3.75" width="16.5" height="16.5" rx="3" />;
const RING = <circle cx="12" cy="12" r="8.25" />;
const node = (cx, cy) => <circle cx={cx} cy={cy} r="2.25" />;

export const TerminalIcon = glyph('terminal', { body: WINDOW, detail: <path d="m7.5 9.75 2.75 2.25-2.75 2.25M13 14.5h3.5" /> });
export const ChatIcon = glyph('chat', { body: <path d="M7 4.75h10A3.25 3.25 0 0 1 20.25 8v6A3.25 3.25 0 0 1 17 17.25h-6.5l-3.5 3v-3A3.25 3.25 0 0 1 3.75 14V8A3.25 3.25 0 0 1 7 4.75Z" />, detail: <path d="M8.25 9.5h7.5M8.25 12.75h4.5" /> });
export const CommentIcon = glyph('comment', { body: <path d="M12 3.75a8.25 8.25 0 1 1 0 16.5H3.75V12A8.25 8.25 0 0 1 12 3.75Z" /> });
export const NoteIcon = glyph('note', { body: <path d="M6.75 3.75h6.5l5 5v9.5a2 2 0 0 1-2 2h-9.5a2 2 0 0 1-2-2V5.75a2 2 0 0 1 2-2Z" />, detail: <path d="M13 4.25v4.5h4.75M8.5 13h7M8.5 16.5h4.5" /> });
export const SiteIcon = glyph('site', { body: WINDOW, detail: <path d="M4.25 9.25h15.5M6.9 7h.01M9.4 7h.01" /> });
export const ImageIcon = glyph('image', { body: SQUARE, detail: <path d="m4.25 16 4-4 4 4 2.5-2.5 5 5" />, hole: <circle cx="8.5" cy="8.5" r="1.25" /> });
export const ZoneIcon = glyph('zone', { open: <path d="M7.5 3.5v17M16.5 3.5v17M3.5 7.5h17M3.5 16.5h17" /> });
export const SelectIcon = glyph('select', { body: <path d="m5.25 4.5 13.5 5.25-5.75 2.25-2.25 5.75Z" /> });
export const HandIcon = glyph('hand', {
  body: <path d="M8 13V6.25a1.25 1.25 0 0 1 2.5 0v-1.5a1.25 1.25 0 0 1 2.5 0v1a1.25 1.25 0 0 1 2.5 0v2a1.25 1.25 0 0 1 2.5 0V15a6 6 0 0 1-6 6h-1.1a5 5 0 0 1-3.9-1.9l-3.3-4.2a1.4 1.4 0 0 1 2.1-1.8L8 15.5Z" />,
  detail: <path d="M10.5 6.25V11M13 5.75V11M15.5 7.75v3.75" />,
});
export const MinimapIcon = glyph('minimap', { body: SQUARE, hole: <rect x="12.25" y="12.25" width="5" height="5" rx="1" /> });
export const FitIcon = glyph('fit', {
  body: <rect x="9.25" y="9.25" width="5.5" height="5.5" rx="1.25" />,
  open: <path d="M8.5 3.75H6A2.25 2.25 0 0 0 3.75 6v2.5M15.5 3.75H18A2.25 2.25 0 0 1 20.25 6v2.5M3.75 15.5V18A2.25 2.25 0 0 0 6 20.25h2.5M20.25 15.5V18A2.25 2.25 0 0 1 18 20.25h-2.5" />,
});
export const MinusIcon = glyph('minus', { open: <path d="M5 12h14" /> });
export const PlusIcon = glyph('plus', { open: <path d="M12 5v14M5 12h14" /> });
export const HelpIcon = glyph('help', { body: RING, detail: <path d="M9.75 9.75a2.25 2.25 0 1 1 3.4 1.9c-.7.45-1.15.9-1.15 1.85M12 16.4h.01" /> });
export const ActivityIcon = glyph('activity', { open: <path d="M3.5 12.5h3.75L9.75 6l4.5 12 2.5-5.5h3.75" /> });
export const SessionsIcon = TerminalIcon;
export const ResourcesIcon = glyph('resources', { body: <path d="M3.75 7A2.25 2.25 0 0 1 6 4.75h3.3a2 2 0 0 1 1.5.7l1.4 1.55H18a2.25 2.25 0 0 1 2.25 2.25V17A2.25 2.25 0 0 1 18 19.25H6A2.25 2.25 0 0 1 3.75 17Z" />, detail: <path d="M4.25 10.75h15.5" /> });
export const MapIcon = glyph('map', { body: <path d="m3.75 6.5 5.25-2 6 2 5.25-2v13l-5.25 2-6-2-5.25 2Z" />, detail: <path d="M9 5v12.5M15 6.5V19" /> });
export const PluginsIcon = glyph('plugins', { body: <><rect x="3.75" y="3.75" width="6.75" height="6.75" rx="1.75" /><rect x="3.75" y="13.5" width="6.75" height="6.75" rx="1.75" /><rect x="13.5" y="13.5" width="6.75" height="6.75" rx="1.75" /><path d="m16.9 2.9 4.2 4.2-4.2 4.2-4.2-4.2Z" /></> });
export const CommandsIcon = glyph('commands', { open: <path d="M9 9V6.5A2.5 2.5 0 1 0 6.5 9H9Zm6 0V6.5A2.5 2.5 0 1 1 17.5 9H15Zm-6 6v2.5A2.5 2.5 0 1 1 6.5 15H9Zm6 0v2.5a2.5 2.5 0 1 0 2.5-2.5H15ZM9 9h6v6H9Z" /> });
export const BookIcon = glyph('book', { body: <path d="M12 6.5C10.4 5.2 8 4.6 3.75 4.75v13C8 17.6 10.4 18.2 12 19.5c1.6-1.3 4-1.9 8.25-1.75v-13C16 4.6 13.6 5.2 12 6.5Z" />, detail: <path d="M12 7v12" /> });
export const TasksIcon = glyph('tasks', { open: <path d="m3.75 6.75 1.75 1.75 3-3.25m-4.75 10.5L5.5 17.5l3-3.25M12.5 7h7.75M12.5 16h7.75" /> });
export const FlagIcon = glyph('flag', { body: <path d="M5.25 4.5h12.5L15 8.75 17.75 13H5.25Z" />, open: <path d="M5.25 4v17" /> });
export const BranchIcon = glyph('branch', { body: <>{node(6, 5.75)}{node(6, 18.25)}{node(17.5, 7.25)}</>, open: <path d="M6 8v8m11.5-6.5v.25a3.75 3.75 0 0 1-3.75 3.75H9.5A3.5 3.5 0 0 0 6 16" /> });
// Cola: una rama que entra en la principal, que sigue hacia arriba.
export const MergeIcon = glyph('merge', { body: node(6, 18), open: <path d="M17 20.25V4.5m-3.75 3.5L17 4.25 20.75 8M6 15.75c0-3.5 3.5-5 11-5" /> });
export const ForkIcon = glyph('fork', { body: <>{node(6, 5.75)}{node(18, 5.75)}{node(12, 18.25)}</>, open: <path d="M6 8v1.25a3.25 3.25 0 0 0 3.25 3.25h5.5A3.25 3.25 0 0 0 18 9.25V8m-6 4.5V16" /> });
export const RepoIcon = glyph('repo', { body: <path d="M7.25 3.75h11v16.5h-11a2.5 2.5 0 0 1-2.5-2.5V6.25a2.5 2.5 0 0 1 2.5-2.5Z" />, detail: <path d="M5.25 17a2.5 2.5 0 0 1 2.25-1.75H18M9 7.75h5.5" /> });
export const ServerIcon = glyph('server', { body: <><rect x="3.75" y="4.25" width="16.5" height="6.5" rx="2" /><rect x="3.75" y="13.25" width="16.5" height="6.5" rx="2" /></>, detail: <path d="M7.25 7.5h.01m-.01 9h.01M11 7.5h5.5m-5.5 9h5.5" /> });
export const BoxIcon = glyph('box', { body: <path d="m12 3 7.75 4.25v9.5L12 21l-7.75-4.25v-9.5Z" />, detail: <path d="m4.75 7.75 7.25 4 7.25-4M12 11.75v8.75" /> });
export const WorkflowIcon = glyph('workflow', { body: <><rect x="3.75" y="3.75" width="6" height="6" rx="1.5" /><rect x="14.25" y="14.25" width="6" height="6" rx="1.5" /></>, open: <path d="M9.75 6.75h4.5a3 3 0 0 1 3 3v4.5" /> });
export const PlayIcon = glyph('play', { body: RING, hole: <path d="m10.5 9 4.5 3-4.5 3Z" /> });
export const CodeIcon = glyph('code', { open: <path d="m8.25 7.5-4.5 4.5 4.5 4.5m7.5-9 4.5 4.5-4.5 4.5M13.5 5l-3 14" /> });
export const PanelsIcon = glyph('panels', { body: SQUARE, detail: <path d="M9.25 4.25v15.5m.5-9.75h10" /> });
export const CardsIcon = glyph('cards', { body: <rect x="3.75" y="7.75" width="13.5" height="12.5" rx="2.5" />, detail: <path d="M7.25 12h6.5m-6.5 3.75h4" />, open: <path d="M7 4.25h10.75a2.5 2.5 0 0 1 2.5 2.5V17" /> });
export const SkillIcon = glyph('skill', { body: <path d="M13.25 3.25 5 13.5h6l-.75 7.25L19 10.5h-6.25Z" /> });
export const VideoIcon = glyph('video', { body: <><rect x="3.25" y="6.25" width="12.5" height="11.5" rx="2.75" /><path d="m15.75 10.5 5-2.75v8.5l-5-2.75Z" /></> });
export const RuleIcon = glyph('rule', { body: <path d="M4.75 4.5v14.75H19.5Z" />, hole: <path d="M8.5 12.5V15.5h3Z" /> });
export const RulerIcon = glyph('ruler', { body: <rect x="2.75" y="8.25" width="18.5" height="7.5" rx="2" />, detail: <path d="M6.75 8.75v2.5m3.5-2.5v3.75m3.5-3.75v2.5m3.5-2.5v3.75" /> });
// Compatibilidad con los nombres de ShellIcons.jsx.
export const NetworkIcon = RepoIcon;
export const LayersIcon = CardsIcon;

// Una función, un glifo: «branches» deja la carpeta, y Skills, Bitácora y las
// dos Convenciones dejan de compartir el libro de Contexto.
export const SHELL_ICONS = { terminal: TerminalIcon, chat: ChatIcon, note: NoteIcon, site: SiteIcon, browser: SiteIcon, image: ImageIcon, reference: ImageIcon, zone: ZoneIcon, select: SelectIcon, hand: HandIcon, comment: CommentIcon, minimap: MinimapIcon, fit: FitIcon, minus: MinusIcon, plus: PlusIcon, help: HelpIcon, activity: ActivityIcon, sessions: SessionsIcon, resources: ResourcesIcon, map: MapIcon, plugins: PluginsIcon, commands: CommandsIcon, book: BookIcon, tasks: TasksIcon, mission: FlagIcon, git: BranchIcon, repo: RepoIcon, incorporaciones: MergeIcon, branches: ForkIcon, services: ServerIcon, docker: BoxIcon, workflows: WorkflowIcon, playwright: PlayIcon, playground: CodeIcon, 'command-center': PanelsIcon, 'phantom-cards': CardsIcon, 'phantom-skills': SkillIcon, 'video-log': VideoIcon, 'convencions-base': RuleIcon, 'convencions-project': RulerIcon };

export const SHELL_LINE_ICONS = Object.fromEntries(Object.entries(SHELL_ICONS).map(([key, Icon]) => [key, props => <Icon {...props} variant="line" />]));
export const SHELL_SOLID_ICONS = Object.fromEntries(Object.entries(SHELL_ICONS).map(([key, Icon]) => [key, props => <Icon {...props} variant="solid" />]));
