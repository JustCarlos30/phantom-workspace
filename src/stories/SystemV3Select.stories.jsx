import React from 'react';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import '../../design-system/v3/tokens.css';
import '../../design-system/v3/select.css';
import { SelectPage } from './v3-select';

export default { title: 'Sistema v3/Controles', tags: ['!autodocs'] };

export const Desplegable = {
  parameters: { docs: { source: { code: null } } },
  render: (args, context) => <SelectPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    const trigger = within(canvasElement).getByRole('combobox', { name: 'Actualizar Git cada' });
    trigger.focus();
    await userEvent.keyboard('{ArrowDown}');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    await waitFor(() => expect(trigger).toHaveTextContent('30 s'));
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toHaveFocus();
  },
};
