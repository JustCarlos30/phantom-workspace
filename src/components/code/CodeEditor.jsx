import React, { useEffect, useRef } from 'react';
import { useCodeEngine } from '../../hooks/code-engine.mjs';
import { positionAt } from '../../hooks/code-preview.mjs';
import '../../code-view.css';

export function CodeEditor(props) {
  const engine = useCodeEngine();
  return engine ? <MonacoEditor engine={engine} {...props} /> : <FallbackEditor {...props} />;
}
export default CodeEditor;

function MonacoEditor({ engine, path = '', value = '', onChange, readOnly = false, theme = 'dark', onSave, onCursor, ariaLabel = 'Editor de código', wordWrap = false, minimap = true }) {
  const host = useRef(null), editorRef = useRef(null), applying = useRef(false), handlers = useRef({});
  handlers.current = { onChange, onSave, onCursor };
  useEffect(() => { engine.applyTheme(theme); }, [engine, theme]);
  useEffect(() => {
    const { monaco } = engine;
    const model = monaco.editor.createModel(value, engine.languageIdForPath(path));
    const editor = monaco.editor.create(host.current, {
      model, automaticLayout: true, readOnly, ariaLabel, wordWrap: wordWrap ? 'on' : 'off', minimap: { enabled: minimap },
      folding: true, fontSize: 12, lineHeight: 18, scrollBeyondLastLine: false, fixedOverflowWidgets: true,
    });
    const subscriptions = [
      model.onDidChangeContent(() => { if (!applying.current) handlers.current.onChange?.(model.getValue()); }),
      editor.onDidChangeCursorPosition(event => handlers.current.onCursor?.({ line: event.position.lineNumber, column: event.position.column })),
    ];
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => handlers.current.onSave?.(model.getValue()));
    editorRef.current = editor;
    return () => {
      editorRef.current = null;
      subscriptions.forEach(subscription => subscription.dispose());
      editor.dispose();
      model.dispose();
    };
  }, [engine]);
  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (model) engine.monaco.editor.setModelLanguage(model, engine.languageIdForPath(path));
  }, [engine, path]);
  useEffect(() => {
    const editor = editorRef.current, model = editor?.getModel(), next = value ?? '';
    if (!model || model.getValue() === next) return;
    const selections = editor.getSelections();
    applying.current = true;
    try { model.pushEditOperations(selections || [], [{ range: model.getFullModelRange(), text: next }], () => selections); }
    finally { applying.current = false; }
    if (selections) editor.setSelections(selections);
  }, [value]);
  useEffect(() => {
    editorRef.current?.updateOptions({ readOnly, ariaLabel, wordWrap: wordWrap ? 'on' : 'off', minimap: { enabled: minimap } });
  }, [readOnly, ariaLabel, wordWrap, minimap]);
  return <div className="code-editor" data-engine="monaco" data-theme={theme} ref={host} />;
}

function FallbackEditor({ value = '', onChange, readOnly = false, theme = 'dark', onSave, onCursor, ariaLabel = 'Editor de código', wordWrap = false }) {
  const report = element => onCursor?.(positionAt(element.value, element.selectionStart));
  return (
    <div className="code-editor" data-engine="fallback" data-theme={theme}>
      <textarea
        className="code-editor-text" aria-label={ariaLabel} value={value ?? ''} readOnly={readOnly} spellCheck={false} wrap={wordWrap ? 'soft' : 'off'}
        onChange={event => { onChange?.(event.target.value); report(event.target); }}
        onSelect={event => report(event.currentTarget)}
        onKeyDown={event => {
          if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') { event.preventDefault(); onSave?.(event.currentTarget.value); }
        }}
      />
    </div>
  );
}
