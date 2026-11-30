import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerCodeEngine } from '../../src/hooks/code-engine.mjs';
import { CodeEditor } from '../../src/components/code/CodeEditor.jsx';
import { CodeDiff } from '../../src/components/code/CodeDiff.jsx';
import * as engine from '../../src/components/code/monaco.mjs';

window.events = [];
window.tokenizeLines = (text, path) => engine.tokenizeLines(text, path);

function EditorFixture({ path, initial, theme: initialTheme = 'dark' }) {
  const [value, setValue] = useState(initial);
  const [theme, setTheme] = useState(initialTheme);
  window.setTheme = setTheme;
  window.setValue = setValue;
  return (
    <div style={{ width: 900, height: 360, display: 'flex' }}>
      <CodeEditor path={path} value={value} theme={theme} ariaLabel="Editor de prueba"
        onChange={next => { window.events.push(['change', next]); setValue(next); }}
        onSave={current => window.events.push(['save', current])}
        onCursor={position => { window.cursor = position; }} />
    </div>
  );
}

function DiffFixture(props) {
  const [sideBySide, setSideBySide] = useState(true);
  window.setSideBySide = setSideBySide;
  return (
    <div style={{ width: 1200, height: 360, display: 'flex' }}>
      <CodeDiff {...props} sideBySide={sideBySide} ariaLabel="Diff de prueba" fallback={<pre className="fixture-fallback">Diff sin motor</pre>} />
    </div>
  );
}

const root = createRoot(document.getElementById('fixture'));
window.mountFixture = ({ engine: withEngine = true, view = 'editor', ...props } = {}) => {
  if (withEngine) registerCodeEngine(async () => engine);
  root.render(view === 'diff' ? <DiffFixture {...props} /> : <EditorFixture {...props} />);
};
