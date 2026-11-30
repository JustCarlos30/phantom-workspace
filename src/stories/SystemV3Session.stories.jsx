import React from 'react';
import { EntradaPage, EstadosPage, LimitesPage, ZoomPage } from './v3-session';

export default {
  title: 'Sistema v3/Sesión',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const Entrada = { render: (args, context) => <EntradaPage dir={context.globals.v3dir || 'a'} /> };
export const Zoom = { render: (args, context) => <ZoomPage dir={context.globals.v3dir || 'a'} /> };
export const Estados = { render: (args, context) => <EstadosPage dir={context.globals.v3dir || 'a'} /> };
export const Limites = { render: (args, context) => <LimitesPage dir={context.globals.v3dir || 'a'} /> };
