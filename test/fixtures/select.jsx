import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Select } from '../../src/components/Select.jsx';
import '../../src/canvas-ui.css';

const options = Array.from({ length: 6 }, (_, i) => ({ value: `v${i + 1}`, label: `Opción ${i + 1}` }));
const frames = {
  clip: { position: 'absolute', left: 40, top: 40, width: 240, height: 60, overflow: 'hidden' },
  bottom: { position: 'fixed', left: 40, bottom: 0, width: 240 },
  scaled: { position: 'absolute', left: 40, top: 40, width: 480, transform: 'scale(.5)', transformOrigin: '0 0' },
  plain: { position: 'absolute', left: 40, top: 40, width: 240 },
};
window.fixture = { changes: [] };

function Harness({ scenario }) {
  const [value, setValue] = useState('v1');
  return <div className="fx-frame" style={frames[scenario]}>
    <Select aria-label="Desplegable de prueba" value={value} options={options} onChange={next => { window.fixture.changes.push(next); setValue(next); }} />
  </div>;
}

window.mountSelect = scenario => createRoot(document.getElementById('fixture')).render(<Harness scenario={scenario} />);
