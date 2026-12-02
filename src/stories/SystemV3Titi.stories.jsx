import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { TitiPage } from './v3-titi';
import { TitiPresencePage } from './v3-titi-presence';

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
    const pick = async (name, option) => {
      await userEvent.click(page.getByRole('combobox', { name }));
      await userEvent.click(await page.findByRole('option', { name: option }));
    };
    // Por defecto una sesión que te necesita no interrumpe a Titi: solo aparece la cuenta en el dock.
    await pick('Te necesita', 'La sesión de la derecha');
    await waitFor(() => expect(canvasElement.querySelector('.v3t-need')).not.toBeNull());
    await expect(actor()).toHaveAttribute('data-state', 'esperando');
    // Variante «Te llama»: Titi cambia de estado.
    await pick('Cuando te necesitan', 'Te llama');
    await waitFor(() => expect(actor()).toHaveAttribute('data-state', 'necesita'));
    await userEvent.click(page.getByRole('button', { name: /^Ir a Resolver conflicto de ramas/ }));
    await expect(canvasElement.querySelector('.v3t-panel[data-slot="c"]')).toHaveAttribute('data-located');
    await userEvent.click(page.getByRole('button', { name: 'Permitir' }));
    await waitFor(() => expect(actor()).toHaveAttribute('data-state', 'esperando'));
  },
};

export const Presencia = {
  render: (args, context) => <TitiPresencePage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    const page = within(canvasElement);
    await expect(canvasElement.querySelector('.v3tp-face canvas.v3t-titi')).not.toBeNull();
    // Un aviso del orquestador sale en el globo sobre Titi y su gesto cambia el estado.
    await userEvent.click(page.getByRole('button', { name: /Te pregunta/ }));
    await waitFor(() => expect(canvasElement.querySelector('.v3tp-bubble')).not.toBeNull());
    await waitFor(() => expect(canvasElement.querySelector('.v3tp-face canvas')).toHaveAttribute('data-state', 'necesita'));
    await userEvent.click(page.getByRole('button', { name: 'Integrar' }));
    await waitFor(() => expect(canvasElement.querySelector('.v3tp-bubble')).toBeNull());
    // Con el chat abierto Titi se muda a la cabecera.
    await userEvent.click(page.getByRole('button', { name: 'Abrir chat' }));
    await expect(canvasElement.querySelector('.v3tp-chat-face canvas')).not.toBeNull();
    await expect(canvasElement.querySelector('.v3tp-face')).toHaveAttribute('data-moved');
  },
};
