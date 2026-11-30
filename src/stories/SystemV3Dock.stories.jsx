import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { DockCasesPage, DockPage } from './v3-dock';

export default {
  title: 'Sistema v3/Barras del lienzo',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const AntesDespues = {
  render: (args, context) => <DockPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('.v3dk-today .create-dock .activity-notch')).not.toBeNull();
    await expect(canvasElement.querySelector('.v3dk-today .canvas-navigation')).not.toBeNull();
    const after = within(canvasElement.querySelector('.v3dk-after'));
    await expect(after.getByRole('button', { name: /Nueva sesión/ })).toBeEnabled();
    const more = after.getByRole('button', { name: 'Más' });
    await userEvent.click(more);
    // El menú entra con opacidad: se espera a que sea visible y a que reciba el foco.
    await waitFor(() => expect(after.getByRole('menuitem', { name: 'Todas las herramientas' })).toBeVisible());
    await waitFor(() => expect(after.getByRole('menuitem', { name: 'Contexto' })).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(after.queryByRole('menu')).toBeNull());
    await userEvent.click(after.getByRole('radio', { name: 'Mover el mapa' }));
    await expect(after.getByRole('radio', { name: 'Mover el mapa' })).toBeChecked();
  },
};

export const Casos = {
  render: (args, context) => <DockCasesPage dir={context.globals.v3dir || 'a'} />,
};
