import React from 'react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import { SesionPage, PantallaPage } from './v3-states';

export default { title: 'Sistema v3/Estados', tags: ['!autodocs'] };
const parameters = { docs: { source: { code: null } } };
const dirOf = context => context.globals.v3dir || 'a';
export const Sesion = { parameters, render: (args, context) => <SesionPage dir={dirOf(context)} /> };
export const Pantalla = { parameters, render: (args, context) => <PantallaPage dir={dirOf(context)} /> };
