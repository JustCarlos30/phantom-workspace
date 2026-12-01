import React from 'react';
import { planSummary } from '../hooks/plan-view.mjs';

// An agent's plan (node.data.plan) in one line for the overview. Near zoom shows the plan strip (TerminalJourney) instead.
export default function PlanPhases({ plan }) {
  const summary = planSummary(plan);
  if (!summary) return null;
  return <div className="plan-phases plan-phases-compact" data-tone={summary.tone}>
    <span className="plan-phases-label">{summary.label}</span>
    <small className="plan-phases-progress" aria-label={`${summary.done} de ${summary.total} fases hechas`}>{summary.done}/{summary.total}</small>
  </div>;
}
