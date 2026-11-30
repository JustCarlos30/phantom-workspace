import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { TitiPage } from './v3-titi';

export default {
  title: 'Sistema v3/Titi',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const Propuesta = {
  render: (args, context) => <TitiPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const actor = () => canvasElement.querySelector('.v3t-dockwrap canvas.v3t-titi');
    await expect(actor()).toHaveAttribute('data-state', 'esperando');
    // Una sesión te necesita: Titi cambia de estado y el dock lleva a ella.
    await userEvent.click(page.getByRole('combobox', { name: 'Te necesita' }));
    await userEvent.click(await page.findByRole('option', { name: 'La sesión de la derecha' }));
    await waitFor(() => expect(actor()).toHaveAttribute('data-state', 'necesita'));
    await userEvent.click(page.getByRole('button', { name: /^Ir a Resolver conflicto de ramas/ }));
    await expect(canvasElement.querySelector('.v3t-panel[data-slot="c"]')).toHaveAttribute('data-located');
    await userEvent.click(page.getByRole('button', { name: 'Permitir' }));
    await waitFor(() => expect(actor()).toHaveAttribute('data-state', 'esperando'));
  },
};
