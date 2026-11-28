import React from 'react';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/portal.css';
import { V3Page, PortalPage, ReglasPage, PrimitivasPage } from './v3-portal';

export default { title: 'Sistema v3', tags: ['!autodocs'] };
export const Portal = { render: (args, context) => <V3Page context={context}><PortalPage /></V3Page> };
export const Reglas = { render: (args, context) => <ReglasPage context={context} /> };
export const Primitivas = { render: (args, context) => <PrimitivasPage context={context} /> };
