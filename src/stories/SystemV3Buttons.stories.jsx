import React from 'react';
import { expect, waitFor } from 'storybook/test';
import { ButtonsPage } from './v3-buttons';

export default {
  title: 'Sistema v3/Botones',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } } },
};

export const AntesDespues = {
  render: (args, context) => <ButtonsPage dir={context.globals.v3dir || 'a'} />,
  play: async ({ canvasElement }) => {
    // Las medidas se leen del navegador: la fila v3 debe dar 32 px de alto.
    await waitFor(() => expect(canvasElement.querySelector('.v3bt-v3 .v3bt-n')).toHaveTextContent('32'));
    await expect(canvasElement.querySelectorAll('.v3bt-table tbody:first-of-type tr').length).toBe(8);
  },
};
