import React from 'react';
import { expect, userEvent, within } from 'storybook/test';
import '../../design-system/v3/titi.css';
import { ColorPage } from './v3-color';

export default {
  title: 'Sistema v3/Color',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const Propuesta = {
  render: (args, context) => <ColorPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    const root = canvasElement.querySelector('.v3k');
    await expect(root).toHaveAttribute('data-dose', '2');
    // «Hoy» apaga el acento: el selector queda deshabilitado y la escena vuelve al v3 actual.
    await userEvent.click(page.getByRole('radio', { name: 'Hoy' }));
    await expect(root).toHaveAttribute('data-dose', '0');
    await expect(page.getByRole('combobox', { name: 'Acento del proyecto' })).toBeDisabled();
    await userEvent.click(page.getByRole('radio', { name: 'Identidad' }));
    await expect(root).toHaveAttribute('data-dose', '2');
  },
};
