import React, { useEffect, useRef } from 'react';
import { useCodeEngine } from '../../hooks/code-engine.mjs';
import '../../code-view.css';

const lineNumbers = numbers => Array.isArray(numbers) ? line => { const value = numbers[line - 1]; return value == null ? '' : String(value); } : 'on';

export function CodeDiff(props) {
  const engine = useCodeEngine();
  if (!engine) return <div className="code-diff" data-engine="fallback" data-theme={props.theme || 'dark'}>{props.fallback ?? null}</div>;
  return <MonacoDiff engine={engine} {...props} />;
}
export default CodeDiff;

function MonacoDiff({ engine, path = '', original = '', modified = '', originalLineNumbers, modifiedLineNumbers, sideBySide = true, theme = 'dark', collapseUnchanged = false, ariaLabel = 'Comparación de cambios' }) {
  const host = useRef(null), diffRef = useRef(null);
  useEffect(() => { engine.applyTheme(theme); }, [engine, theme]);
  useEffect(() => {
    const { monaco } = engine;
    const language = engine.languageIdForPath(path);
    const originalModel = monaco.editor.createModel(original, language), modifiedModel = monaco.editor.createModel(modified, language);
    const diff = monaco.editor.createDiffEditor(host.current, {
      automaticLayout: true, readOnly: true, originalEditable: false, renderSideBySide: sideBySide, useInlineViewWhenSpaceIsLimited: true,
      hideUnchangedRegions: { enabled: collapseUnchanged }, ariaLabel, minimap: { enabled: false }, folding: true,
      fontSize: 12, lineHeight: 18, scrollBeyondLastLine: false, renderOverviewRuler: false, fixedOverflowWidgets: true,
    });
    diff.setModel({ original: originalModel, modified: modifiedModel });
    diffRef.current = diff;
    return () => {
      diffRef.current = null;
      diff.dispose();
      originalModel.dispose();
      modifiedModel.dispose();
    };
  }, [engine]);
  useEffect(() => {
    const models = diffRef.current?.getModel();
    if (!models) return;
    const language = engine.languageIdForPath(path);
    for (const [model, text] of [[models.original, original ?? ''], [models.modified, modified ?? '']]) {
      if (model.getValue() !== text) model.setValue(text);
      engine.monaco.editor.setModelLanguage(model, language);
    }
  }, [engine, path, original, modified]);
  useEffect(() => {
    const diff = diffRef.current;
    if (!diff) return;
    diff.updateOptions({ renderSideBySide: sideBySide, hideUnchangedRegions: { enabled: collapseUnchanged }, ariaLabel });
    diff.getOriginalEditor().updateOptions({ lineNumbers: lineNumbers(originalLineNumbers) });
    diff.getModifiedEditor().updateOptions({ lineNumbers: lineNumbers(modifiedLineNumbers) });
  }, [sideBySide, collapseUnchanged, ariaLabel, originalLineNumbers, modifiedLineNumbers]);
  return <div className="code-diff" data-engine="monaco" data-theme={theme} ref={host} />;
}
