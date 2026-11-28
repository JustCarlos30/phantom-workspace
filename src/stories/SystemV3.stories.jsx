import React from 'react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/portal.css';
import { V3Page, PortalPage, ReglasPage, PrimitivasPage } from './v3-portal';

export default { title: 'Sistema v3', tags: ['!autodocs'] };
const parameters = { docs: { source: { code: null } } };
const dirOf = context => context.globals.v3dir || 'a';
export const Portal = { parameters, render: (args, context) => <V3Page dir={dirOf(context)}><PortalPage /></V3Page> };
export const Reglas = { parameters, render: (args, context) => <ReglasPage dir={dirOf(context)} /> };
export const Primitivas = { parameters, render: (args, context) => <PrimitivasPage dir={dirOf(context)} /> };
