import 'virtual:phantom-styles';
import '../src/stories/catalog.css';
import '../design-system/v3/tokens.css';
import '../design-system/v3/rules.css';
import '../design-system/v3/compare.css';
import { catalogDecorator, beforeStory } from '../src/stories/decorators';
import { compareDecorator } from '../src/stories/v3-compare';

export default {
  tags: ['autodocs'],
  globalTypes: {
    v3view: { description: 'Vista', toolbar: { title: 'Vista', icon: 'mirror', dynamicTitle: true, items: [{ value: 'hoy', title: 'Hoy' }, { value: 'despues', title: 'Después' }, { value: 'lado', title: 'Lado a lado' }, { value: 'apilado', title: 'Apilado' }] } },
    v3dir: { description: 'Dirección', toolbar: { title: 'Dirección', icon: 'paintbrush', dynamicTitle: true, items: [{ value: 'a', title: 'A · Monocromo quieto' }, { value: 'b', title: 'B · Lienzo con atmósfera' }, { value: 'c', title: 'C · Editorial cálido' }] } },
  },
  initialGlobals: { v3view: 'hoy', v3dir: 'a' },
  decorators: [catalogDecorator, compareDecorator],
  beforeEach: beforeStory,
  afterEach: context => { document.documentElement.dataset.catalogRendered = context.id; },
  parameters: {
    layout: 'fullscreen',
    a11y: { test: 'todo' },
    controls: { expanded: true },
    docs: { story: { inline: false, height: '760px' } },
    options: { storySort: { order: ['Sistema v3', 'Catálogo', 'Fundamentos', 'Propuestas', ['Resumen', 'Feel', 'Fundamentos', 'Shell', 'Sesiones', 'Derecha', 'Paneles'], 'Primitivas', 'Identidad', 'Navegación', 'Actividad', 'Conversaciones', 'Herramientas', 'Phantom', 'Git', 'Contenido', 'Ajustes', 'Voz', 'Fondos'] } },
  },
};
