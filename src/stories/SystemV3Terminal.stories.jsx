import React from 'react';
import { EntradaPage, ZoomPage } from './v3-terminal';

export default {
  title: 'Sistema v3/Terminal',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const Entrada = { render: (args, context) => <EntradaPage dir={context.globals.v3dir || 'a'} /> };
export const Zoom = { render: (args, context) => <ZoomPage dir={context.globals.v3dir || 'a'} /> };
