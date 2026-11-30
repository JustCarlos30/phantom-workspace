import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/primitives.css';
import '../../design-system/v3/states.css';
import '../../design-system/v3/sidebar.css';
import '../../design-system/v3/sidebar-page.css';
import { LimitsPage, ProjectsPage, SidebarPage } from './v3-sidebar-page';

export default {
  title: 'Sistema v3/Sidebar',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const AntesDespues = {
  render: (args, context) => <SidebarPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const trigger = canvas.getByRole('combobox', { name: 'Sesiones' });
    await userEvent.click(trigger);
    await userEvent.click(await canvas.findByRole('option', { name: '32 sesiones' }));
    await waitFor(() => expect(trigger).toHaveTextContent('32 sesiones'));
    await waitFor(() => expect(canvasElement.querySelectorAll('.v3sp-before .project-rail .rail-session-row').length).toBeGreaterThan(0));
    await expect(canvasElement.querySelector('.v3sp-after .ds-sb')).not.toBeNull();
  },
};

export const Limites = {
  render: (args, context) => <LimitsPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    // click() sin pointerdown: cada detalle se abre sin cerrar los demás.
    const triggers = [...canvasElement.querySelectorAll('.v3sp-crop--open .usage-trigger')];
    triggers.forEach(button => button.click());
    await waitFor(() => expect(canvasElement.querySelectorAll('.v3sp-crop--open .usage-popover').length).toBe(triggers.length));
  },
};

export const Proyectos = {
  render: (args, context) => <ProjectsPage dir={context.globals.v3dir || 'a'} />,
};
