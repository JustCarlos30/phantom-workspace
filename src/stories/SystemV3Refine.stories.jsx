import React from 'react';
import { expect, waitFor } from 'storybook/test';
import { RefinePage } from './v3-refine';
import { merge, date } from './fixtures';

const queue = { ...merge, enabled: true, base: { branch: 'main', uncommitted: 0 }, checks: { command: 'node --test' },
  queue: [{ id: 'merge-demo', title: 'Catálogo listo para integrar', branch: 'feature/catalogo', status: 'queued', requestedAt: date, fileCount: 2 }, { id: 'conflict-demo', title: 'Revisar conflicto sintético', branch: 'feature/conflicto', status: 'conflict', conflicts: ['src/example.jsx'], requestedAt: date }],
  history: [{ id: 'merged-demo', title: 'Cambio sintético integrado', branch: 'feature/anterior', status: 'merged', mergedAt: date }] };

export default {
  title: 'Sistema v3/Refinamiento',
  tags: ['!autodocs'],
  parameters: { layout: 'fullscreen', docs: { source: { code: null } }, host: { overrides: { 'merge.status': () => queue } } },
};

export const AntesDespues = {
  render: () => <RefinePage />,
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(canvasElement.querySelectorAll('.inc-chip').length).toBeGreaterThan(1));
    await expect(canvasElement.querySelectorAll('.rf-next .shell-icon[data-icon="skill"]').length).toBeGreaterThan(0);
    await expect(canvasElement.querySelectorAll('.project-rail').length).toBe(2);
  },
};
