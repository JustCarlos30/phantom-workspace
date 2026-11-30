import React from 'react';
import { LienzoPage, ComportamientoPage } from './v3-canvas';

export default { title: 'Sistema v3/Lienzo', tags: ['!autodocs'] };
const parameters = { docs: { source: { code: null } } };
const dirOf = context => context.globals.v3dir || 'a';
export const Lienzo = { parameters, render: (args, context) => <LienzoPage dir={dirOf(context)} /> };
export const Comportamiento = { parameters, render: (args, context) => <ComportamientoPage dir={dirOf(context)} /> };
