// Mapeos puros de un evento de hook de Claude Code a lo que el host ya entiende.
// Los usan el endpoint http de hooks (host/hooks-http.mjs) y la CLI de respaldo (scripts/agent.mjs subagent).
export function subagentOp(payload) {
  if(!payload || typeof payload!=='object' || Array.isArray(payload))return null;
  const {hook_event_name:event,tool_use_id:id}=payload;
  const valid=value=>typeof value==='string'&&value.length>0;
  if(event==='SessionStart'||event==='SessionEnd')return {op:'reset'};
  if(event==='SubagentStop')return valid(payload.agent_id)?{op:'end',agentId:payload.agent_id}:null;
  if(payload.tool_name!=='Agent'||!valid(id))return null;
  if(event==='PreToolUse') {
    const input=payload.tool_input;
    return {op:'start',id,type:typeof input?.subagent_type==='string'?input.subagent_type.slice(0,80):'',description:typeof input?.description==='string'?input.description.replace(/[\s\x00-\x1f\x7f-\x9f]+/g,' ').trim().slice(0,240):'',background:input?.run_in_background===true};
  }
  if(event==='PostToolUse')return payload.tool_response?.status==='async_launched'&&valid(payload.tool_response.agentId)?{op:'background',id,agentId:payload.tool_response.agentId}:{op:'end',id};
  return event==='PostToolUseFailure'?{op:'end',id}:null;
}
export function hookStatusPatch(payload) {
  if(!payload || typeof payload!=='object' || Array.isArray(payload))return null;
  const {hook_event_name:event,tool_name:tool,notification_type:kind}=payload;
  if(event==='StopFailure')return {status:'blocked'};
  if(event==='Notification')return ['permission_prompt','elicitation_dialog','agent_needs_input'].includes(kind)?{status:'blocked'}:kind==='idle_prompt'?{status:'review'}:null;
  if(event==='PreToolUse')return tool==='AskUserQuestion'||tool==='ExitPlanMode'?{status:'blocked'}:null;
  if(event==='Stop')return {status:'review'};
  return ['UserPromptSubmit','PostToolUse','PostToolUseFailure'].includes(event)?{status:'working'}:null;
}
// ADR 0012 §3: «Te necesita» sale del evento, no de la pantalla. Devuelve el estado de turno que el
// evento implica (mismo vocabulario que screenState) o null si no dice nada del turno.
//   working            el agente trabaja
//   awaiting_approval  pide permiso (PermissionRequest o Notification permission_prompt)
//   awaiting_input     es tu turno (Stop, idle_prompt, una pregunta o un plan para aprobar)
export function hookTurnSignal(payload) {
  if(!payload || typeof payload!=='object' || Array.isArray(payload))return null;
  const {hook_event_name:event,tool_name:tool,notification_type:kind}=payload;
  if(event==='PermissionRequest')return 'awaiting_approval';
  if(event==='Notification')return kind==='permission_prompt'?'awaiting_approval':['idle_prompt','elicitation_dialog','agent_needs_input'].includes(kind)?'awaiting_input':null;
  if(event==='PreToolUse'&&(tool==='AskUserQuestion'||tool==='ExitPlanMode'))return 'awaiting_input';
  if(['UserPromptSubmit','PreToolUse','PostToolUse','PostToolUseFailure','SubagentStart'].includes(event))return 'working';
  if(event==='Stop'||event==='StopFailure')return 'awaiting_input';
  return null;
}
// Respuesta de PermissionRequest para una decisión de la app (allow / always / deny); null = sin decisión,
// el diálogo del TUI sigue. «Siempre» solo añade reglas a la sesión de Claude: nunca escribe la
// configuración de Carlos (localSettings/projectSettings/userSettings).
export function permissionAnswer(decision, payload={}) {
  if(decision!=='allow'&&decision!=='always'&&decision!=='deny')return null;
  const output=behavior=>({hookSpecificOutput:{hookEventName:'PermissionRequest',decision:behavior}});
  if(decision==='deny')return output({behavior:'deny',message:'El usuario rechazó este permiso en Phantom Workspace.'});
  if(decision==='allow')return output({behavior:'allow'});
  const rules=(Array.isArray(payload.permission_suggestions)?payload.permission_suggestions:[])
    .filter(item=>item&&typeof item==='object'&&item.type==='addRules'&&item.behavior==='allow'&&Array.isArray(item.rules))
    .map(item=>({type:'addRules',behavior:'allow',destination:'session',rules:item.rules.filter(rule=>rule&&typeof rule.toolName==='string').map(rule=>({toolName:rule.toolName,...(typeof rule.ruleContent==='string'?{ruleContent:rule.ruleContent}:{})}))}))
    .filter(item=>item.rules.length);
  // Sin sugerencia exacta de Claude no se inventa una regla amplia (p. ej. todo Bash): vale como «esta vez».
  return output(rules.length?{behavior:'allow',updatedPermissions:rules}:{behavior:'allow'});
}
