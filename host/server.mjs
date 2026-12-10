import { createSocketOutput } from './socket-output.mjs';
import { resetOwnPriority } from './process-priority.mjs';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
import { Store, assert, object, text, canonicalFolder, validateState, validateSessionDefaults, NODE_TYPES, dataHome, pushAttention } from './store.mjs';
import { applySubagent, validateSubagentOp } from './subagents.mjs';
import { Terminals, terminalApprovals } from './terminals.mjs';
import { createHooksEndpoint } from './hooks-http.mjs';
import { subagentOp, hookStatusPatch, permissionAnswer } from './hook-events.mjs';
import { adaptHookTrace } from './agent-trace-adapters.mjs';
import { Chats, chatMode, validateChat, validateModel, permissionPatch, applyPatch, assertNewChatPolicy, toolDetail } from './chats.mjs';
import { continuationDirectory } from './worktrees.mjs';
import { continuationDraft, continuationSettings, validateSummary } from './continuation.mjs';
import { createContinuationSummarizer } from './continuation-summary.mjs';
import { Merges } from './merges.mjs';
import { releaseTerminalWorktree, sweepTerminalWorktrees } from './worktrees.mjs';
import { Branches } from './branches.mjs';
import { Repo } from './repo.mjs';
import { createLimits } from './limits.mjs';
import { agentContext, validateAgent, isDefaultTerminalTitle, cardPanelTitle, cardTitleOf, autoBindings, applyPlanOp } from './agents.mjs';
import { nextPlanStep, planNote } from './plan-chain.mjs';
import { validatePluginPanel } from '../shared/plugins.mjs';
import { roleEnv } from './merge-guard.mjs';
import { handleReference, forgetNode, mentionBrief } from './references.mjs';
import { MobileAccess } from './mobile.mjs';
import { agentProjects, resolveHandoffProject, validateHandoff, handoffCommand, handoffPosition, createHandoffLimit } from './handoffs.mjs';
import { deliverToOrchestrator } from './orchestrator-route.mjs';
import { submitToPty, promptHolds } from './pty-submit.mjs';
import { validateLaunch, createProcessLimit, processList, validateEnv, createEnvLimit } from './processes.mjs';
import { AndroidGateway } from './android-gateway.mjs';
import { publicSettings, portableSettings } from './public-settings.mjs';
import { stateView } from './state-view.mjs';
import { createMobileProject } from './mobile-project.mjs';
import { setExecutionPolicy, POLICY_HINTS } from './agent-policy.mjs';
import { createProviders } from './providers.mjs';
import { wakeMessage, createWakeLimit, createRunWake, createQuotaFlow } from './run-wake.mjs';
import { decideRoute, createQuotaQueue } from './quota-queue.mjs';
import { createSessionRelay, relaySettings } from './session-relay.mjs';
import { createSleepInhibitor } from './sleep-inhibit.mjs';
import { createTaskRegistry } from './task-registry.mjs';
import { createTaskActivityClient } from './task-activity-client.mjs';
import { createEventDelivery } from './event-delivery.mjs';
import { createGlobalFeed } from './global-feed.mjs';
import { GLOBAL_NODE_ID, GLOBAL_WORKSPACE_ID, globalWorkspace, feedMessage } from './global-agent.mjs';
import { actionKey, executeAction, validateAction } from './global-actions.mjs';
import { createAutopilot, planAuto } from './global-autopilot.mjs';
import { renderNotice, priorRepairsFor } from './event-notice.mjs';
import { createTaskProjection } from '../shared/task-activity.mjs';
import { classifyBlocker, MAX_SELF_REPAIRS } from '../integrations/run-blockers.mjs';
import { createHostEvents, authorize as authorizeEvents, forbidden, EVENTS_METHOD, TRACE_RENDERER_METHODS, traceParams, publicTraceAgent, authorizeTraceRead, sanitizeTraceRecords } from './workspace-events.mjs';
import { createAgentTraceStore, isTraceModel, clipTrace } from './agent-traces.mjs';
import { traceRootId } from './agent-trace-adapters.mjs';
import { createWorkspaceSupervisor } from './workspace-supervisor.mjs';
import { createSupervisorSummarizer } from './supervisor-provider.mjs';
import { startPatch, finishPatch, cardNode } from './run-binding.mjs';
import { createRunWatch, createNoticeLimit, buildRun, stepLine, amendNotice, AMEND_STEP } from './run-watch.mjs';
import { assertClientAllowed, assertClientModel, configurePolicy, executionPolicy } from '../shared/execution-policy.mjs';

// Identity of the project's main conversation: Phantom, the assistant of this
// workspace. It states only what the host knows; it never claims live state.
const CANVAS_CLI=fileURLToPath(new URL('../scripts/canvas.mjs',import.meta.url)),BRANCHES_CLI=fileURLToPath(new URL('../scripts/branches.mjs',import.meta.url));
export function phantomInstructions(w) {
  const panels=(w.nodes||[]).filter(n=>!n.data?.hidden).slice(0,40).map(n=>`- ${n.type}: ${String(n.title).slice(0,80)}${n.data?.worktree?.branch?` (branch ${n.data.worktree.branch})`:''}`);
  return `## Phantom

You are Phantom, the main assistant of the Phantom Workspace project "${w.name}" (folder ${w.canonicalPath}). The user talks to you from the chat docked beside their canvas, by typing or by voice dictation (dictated text may contain transcription errors; interpret it sensibly). Reply in the user's language, concisely.

You work in the project folder itself, not in a worktree. Help the user understand the project, plan work, answer questions and give instructions. Prefer reading and explaining; make changes only when asked. When Phantom tools (MCP server "phantom" or the phantom CLI) are available, use them for cards, decisions, skills and tasks instead of guessing.

Before registering a task or card for a change, resolve and load the card.prepare skill and follow its "Plan y ruteo" section. Decide the plan and declare it in the contract: lane, children only if justified, model/variant proportional to difficulty (fast mechanical work on the economical model), budget.maxTokens, and judge when project policy requires it. If the skill or those fields are unavailable in the installed harness, continue with the contract it admits and say so in the report; never invent fields.

${POLICY_HINTS.parallel}

${POLICY_HINTS.contract}

Do not launch \`phantom do\` or \`phantom run\` from a chat turn's own shell: both die when the turn ends. Register the task with \`phantom create\` (or \`phantom card\`), including its scope and checks, then use \`"\${PHANTOM_AGENT_NODE:-node}" "\${PHANTOM_AGENT_CLI}" run ID [MODEL]\`, which hands it to the host and survives your turn. In a chat, the host sends an automatic notice with the final status when the run ends, so there is no need to poll or wait inside the turn. To reuse tasks, list them with \`phantom list --workspace "$PWD" --scope worktree\` and never show/run/bind a task whose contract.workspace is not the exact cwd. Check its status with \`phantom show ID\` or \`"\${PHANTOM_AGENT_NODE:-node}" "\${PHANTOM_AGENT_CLI}" runs\`; do not relaunch a task already shown as running.

This product's procedures are published as Phantom skills. Before integrating branches, verifying before publishing, preparing a release, organizing the canvas, or doing research, resolve the appropriate skill with the Phantom MCP \`skills_resolve\` tool and follow it: \`branch.integrate\`, \`verify.prepublish\`, \`release.build\`, \`canvas.organize\`, or \`research.collect\`. If the MCP or skill is unavailable, say so and use the CLI help instead. For feedback services and jobs run through Docker compose (previews, long-running services, e2e or migration jobs, full dev environments by profile), resolve the skill actions \`env.service\`, \`env.job\` and \`env.up\` and write them as compose.yaml services with \`x-phantom\`. Each research belongs in its own space created with the canvas CLI \`research\` command, which the user reviews in the Reader panel.

You can organize the user's canvas when they ask (order, group, move, resize, rename, hide panels): run \`"\${PHANTOM_AGENT_NODE:-node}" ${JSON.stringify(CANVAS_CLI)} help\` for usage. Start with \`list\`; prefer \`arrange --by type|branch|status|session|mission --zones\` for "ordénalo"; hiding a panel never stops its session.

You are also this project's integrator: when the user asks to merge, integrate or ship the work of terminals/worktrees, use the branches CLI: \`"\${PHANTOM_AGENT_NODE:-node}" ${JSON.stringify(BRANCHES_CLI)} help\`. The project checkout stays on the integration branch and clean; never implement features in it. Flow: \`status\` (work, ahead/behind, predicted conflicts, live terminals) → \`commit\` a worktree only when its agent is idle/finished (ask if it is still working) → \`integrate\` (merges --no-ff, runs the project checks, undoes the merge if they fail) → for a predicted conflict on a branch with no live terminal, \`update BRANCH --resolve\`, edit the files in that worktree, \`commit BRANCH "msg"\` concludes the merge (\`abort\` backs out); a live terminal resolves its own conflicts → \`publish\` pushes the integration branch (GitHub marks PRs whose commits land as merged) → \`clean\` removes integrated branches without terminals. Never force, never discard work; report what was integrated, what failed and why.
The canvas is also the user's reference board: images, videos and sites they pasted, each with a "why" note, plus comment pins (on videos, at a timestamp). When they ask you to use their references or address their comments, run the same CLI with \`refs [--zone NAME]\` (local file paths: read them to actually see the references), \`comments\`, \`storyboard ZONE\`; after research, collect what you found with \`board "Name" --from refs.json\` or \`add-image\`/\`add-site\`, always with a note saying why. Answer a thread with \`reply N "…"\`; only \`resolve\` it when the user says it is done.
Audiovisual reviews include immutable media SHA-256/file identity, normalized content region (excluding chrome and letterboxing), declared FPS/time/frame (base 0), instant/range/all scope, and optional element, editable source and PNG capture. Read that exact version. A region is not semantic selection; "all" is user intent, not automatic tracking. Delivering context is not editing the source. Import a changed render with \`add-version ID PATH\` to compare; never overwrite originals or transfer comments to the new version. \`review\` records rich context; \`retry N\` explicitly retries only failed delivery without duplicating a thread. Delivery/queue state does not mean the requested change is completed; the user resolves it.
${panels.length?`
Panels open on the canvas when this turn started:
${panels.join('\n')}
`:''}`;
}

export function probeSocket(socketPath) { return new Promise(resolve => { const s=net.createConnection(socketPath); const done=value=>{s.destroy();resolve(value);}; s.once('connect',()=>done(true)); s.once('error',()=>done(false)); s.setTimeout(500,()=>done(true)); }); }
async function bounded(promise,milliseconds,label) {
  let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`${label} timed out`)),milliseconds);})]);}finally{clearTimeout(timer);}
}
export async function createHost({dataDir=dataHome(),handleIntegration,shutdownIntegrations,mobileOptions,handoffOptions,processOptions,providerOptions,traceOptions,supervisorOptions,activityOptions,deliveryOptions,continuationOptions,hooksOptions}={}) {
  assert(!process.versions.electron,'Run the host with system Node, never Electron');
  dataDir=path.resolve(dataDir); fs.mkdirSync(dataDir,{recursive:true,mode:0o700}); fs.chmodSync(dataDir,0o700);
  const socketPath=path.join(dataDir,'host.sock'), lockPath=path.join(dataDir,'host.lock');
  // Linux abstract sockets are kernel-arbitrated and disappear on crash. Unlike a
  // stale PID-file takeover there is no unlink race between simultaneous starters.
  const arbitration=net.createServer();
  await new Promise((resolve,reject)=>{arbitration.once('error',()=>reject(new Error('Host already running or starting')));arbitration.listen('\0phantom-workspace-'+createHash('sha256').update(fs.realpathSync(dataDir)).digest('hex'),resolve);});
  try {fs.writeFileSync(lockPath,JSON.stringify({pid:process.pid}),{mode:0o600});}catch(e){arbitration.close();throw e;}
  let store,terminals,chats,merges,branches,repo,server,mobile,android,providers,traces,supervisor,closingPromise,ownsSocket=false;
  const clients=new Set();
  const limits=providerOptions?.limits??createLimits();let unsubscribeLimits;
  // Effective provider policy: read from settings on every use, never cached as a fallback.
  const policy=()=>executionPolicy(store.state.settings);
  const summarizeContinuation=continuationOptions?.summarize??createContinuationSummarizer({settings:()=>store.state.settings});
  const publishPolicy=()=>{try{setExecutionPolicy(policy());}catch{/* Invalid stored settings: execution throws on use; the hint keeps the last valid policy. */}};
  const reserveHandoff=createHandoffLimit(handoffOptions);
  const reserveProcess=createProcessLimit(processOptions);
  const reserveEnv=createEnvLimit(processOptions);
  const outputs = new WeakMap();
  const send=(socket,message)=>outputs.get(socket)?.(message);
  const broadcast=event=>{for(const c of clients)send(c,{event});};
  // The renderer feed also feeds the supervisor's local feed: the same events, no second source.
  const hostEvents=createHostEvents({dataDir,...deliveryOptions?.events,broadcast:event=>{broadcast(event);if(event.type==='workspace.event')feedSupervisor(event.event);}});
  // Best-effort worktree hygiene: never blocks or fails the caller.
  function sweepWorktrees(workspaceId){if(!store||closingPromise)return;let w;try{w=store.getWorkspace(workspaceId);}catch{return;}sweepTerminalWorktrees(store,w).catch(()=>{});}
  async function releaseWorktree(w,node){if(node?.type!=='terminal'||!node.data?.worktree)return undefined;try{const r=await releaseTerminalWorktree(store,w,node.data.worktree);return {status:r.status,reason:r.reason};}catch(error){return {status:'kept',reason:'error'};}}
  function feedSupervisor(event){try{if(supervisor&&!closingPromise)supervisor.ingest({...event,...(event.kind==='card'&&event.entityId?{taskId:event.entityId}:{})});}catch{}}
  // --- Task activity: harness stream (phantom mcp) -> registry -> projection -> bus. One client per project root. ---
  // The stream knows tasks, not nodes: the registry maps taskId -> owner; an unknown task is workspace-audience only.
  const registry=createTaskRegistry({file:path.join(dataDir,'task-registry.json')}),projection=createTaskProjection();
  const activityClients=new Map(),goalTried=new Set();
  const learnGoal=(taskId,workspaceId)=>{
    if(closingPromise||goalTried.has(taskId)||registry.get(taskId)?.goal)return;
    if(goalTried.size>=5000)goalTried.clear();
    goalTried.add(taskId);
    routeIntegration('phantom.detail',{workspaceId,topic:'tasks',id:taskId}).then(a=>{const goal=a?.handled?a.result?.contract?.goal:undefined;if(typeof goal==='string'&&goal&&!closingPromise)registry.remember({taskId,workspaceId:registry.get(taskId)?.workspaceId??workspaceId,goal:goal.slice(0,240)});else goalTried.delete(taskId);}).catch(()=>{goalTried.delete(taskId);});
  };
  const registerTask=entry=>{try{if(registry.remember(entry))learnGoal(entry.taskId,entry.workspaceId);}catch{}};
  const activityHandler=workspaceId=>async ev=>{
    if(closingPromise||typeof ev.taskId!=='string'||!ev.taskId)return;
    const known=registry.get(ev.taskId);
    if(!known||(!known.parentId&&typeof ev.parentTaskId==='string'&&ev.parentTaskId))registry.remember({taskId:ev.taskId,workspaceId:known?.workspaceId??workspaceId,parentId:ev.parentTaskId});
    const entry=registry.resolve(ev.taskId)??{workspaceId};
    const {raw,activity}=projection.apply(ev,entry);
    for(const item of raw){
      if(item.kind==='card'&&item.status==='blocked'&&!item.blocker){try{const b=classifyBlocker(item.reason,{id:item.entityId});item.blocker={category:b.category,autonomy:b.autonomy};}catch{}}
      hostEvents.ingest(item);
    }
    for(const ref of activity)hostEvents.activity(ref);
    if(ev.type==='task.completed'||ev.type==='task.cancelled')registry.close(ev.taskId);
    learnGoal(ev.taskId,entry.workspaceId);
  };
  const launchActivity=activityOptions?.launch??(handleIntegration?null:async w=>(await import('../integrations/phantom.mjs')).phantomMcpLaunch({workspaceId:w.id},{dataDir,workspace:w,getWorkspace:id=>store.getWorkspace(id),state:store.state}));
  // Starts/stops clients to match the unarchived workspaces whose Phantom backend is available. Failures only leave a client absent.
  async function reconcileActivity(){
    if(!launchActivity||!store||closingPromise)return;
    const wanted=new Map();
    for(const w of [...store.state.workspaces]){
      if(w.archived)continue;
      try{const l=await launchActivity(w);if(l?.root&&l.command&&!wanted.has(l.root))wanted.set(l.root,{w,l});}catch{}
      if(closingPromise)return;
    }
    for(const [root,item] of [...activityClients]){if(!wanted.has(root)||wanted.get(root).w.id!==item.workspaceId){try{item.client.stop();}catch{}activityClients.delete(root);}}
    for(const [root,{w,l}] of wanted){
      if(activityClients.has(root))continue;
      try{
        const client=createTaskActivityClient({spawn:activityOptions?.spawn,command:l.command,args:l.args??[],workspace:root,statePath:path.join(dataDir,'task-activity',`${createHash('sha256').update(root).digest('hex').slice(0,32)}.json`),onEvent:activityHandler(w.id),...(activityOptions?.client??{})});
        activityClients.set(root,{workspaceId:w.id,client});client.start();
      }catch{activityClients.delete(root);}
    }
  }
  let activityRun=Promise.resolve(),activityQueued=false;
  const syncActivity=()=>{
    if(activityQueued||closingPromise)return activityRun;
    activityQueued=true;
    activityRun=activityRun.then(()=>{activityQueued=false;return reconcileActivity();}).catch(()=>{});
    return activityRun;
  };
  // Read-only: renderer sees every workspace; an agent session only the ones its grant covers.
  function activityStatus(p){
    const lookup={session:id=>terminals.sessions.find(s=>s.id===id),workspaces:()=>store.state.workspaces};
    let ids;
    if(p.sessionId!==undefined||'principal' in p)ids=authorizeEvents('principal' in p?p.principal:{sessionId:p.sessionId},p,lookup).workspaceIds;
    else{if(p.workspaceId!==undefined){assert(typeof p.workspaceId==='string','Invalid workspace ID');store.getWorkspace(p.workspaceId);}ids=p.workspaceId!==undefined?[p.workspaceId]:store.state.workspaces.map(w=>w.id);}
    const snap=hostEvents.snapshot(),mapping=projection.stats();
    const d=eventDelivery.status(),visible=new Set(ids),subscribers=d.subscribers.filter(s=>visible.has(s.workspaceId)),totals={};
    for(const key of ['queued','inflight','delivered','retried','coalesced','escalated','dropped'])totals[key]=subscribers.reduce((sum,s)=>sum+s[key],0);
    return {delivery:{subscribers,totals},workspaces:ids.map(workspaceId=>{
      const found=[...activityClients.values()].find(item=>item.workspaceId===workspaceId);
      return {workspaceId,client:found?found.client.status():null,mapping,bus:{...snap,entities:snap.entities.filter(e=>e.workspaceId===workspaceId)}};
    })};
  }
  const emit=event=>{
    try{if(store&&!closingPromise)hostEvents.feed(event,sessionId=>terminals?.sessions.find(s=>s.id===sessionId)?.nodeId);}catch{}
    const terminalExit=event.type==='terminal.exit',toolFinish=event.type==='tool.status'&&['failed','completed'].includes(event.status);
    const runId=terminalExit?event.sessionId:event.id;
    if((terminalExit||toolFinish)&&runId&&store) {
      const w=store.state.workspaces.find(w=>w.id===event.workspaceId),eventKey=`${terminalExit?'terminal':'tool'}:${runId}:${terminalExit?'exit':event.status}`;
      if(w&&!w.attention.some(item=>item.eventKey===eventKey)) {
        const now=new Date().toISOString(),source=terminalExit?'terminal':event.result?.source==='phantom'?'phantom':'tool';
        const item={id:randomUUID(),eventKey,title:terminalExit?`Terminal finalizada (código ${event.exitCode??'desconocido'})`:`Proceso ${source==='phantom'?'Phantom':'de herramienta'} ${event.status==='failed'?'fallido':'finalizado'}`,source,ref:runId,...(terminalExit?{sessionId:runId,exitCode:event.exitCode}:{runId,status:event.status}),createdAt:now,observedAt:now};
        store.transaction(()=>{pushAttention(w,item);});
        broadcast({type:'attention.new',workspaceId:w.id,item});markChanged(w.id);
      }
    }
    broadcast(event);
    try{
      const r=event.result;
      if(store&&!closingPromise&&event.type==='tool.status'&&r?.source==='phantom'&&typeof r.taskId==='string'&&typeof r.origin?.nodeId==='string')registerTask({taskId:r.taskId,workspaceId:event.workspaceId??r.workspaceId,ownerNodeId:r.origin.nodeId,via:r.origin.via==='chat'?'chat':'terminal',goal:r.title??r.goal});
      if(store&&!closingPromise&&event.type==='tool.status'&&event.status==='running'&&r?.source==='phantom'&&r.action==='run'&&typeof r.origin?.nodeId==='string')bindRunStart(r,event.workspaceId).catch(()=>{});
      if(store&&!closingPromise&&event.type==='tool.status'&&r?.source==='phantom'&&r.action==='run'&&typeof r.origin?.nodeId==='string'&&typeof r.taskId==='string'){
        const target={id:r.id,taskId:r.taskId,workspaceId:event.workspaceId??r.workspaceId,nodeId:r.origin.nodeId,via:r.origin.via==='chat'?'chat':'terminal',startedAt:r.createdAt};
        if(event.status==='running')runWatch.track(target);
        else if(['completed','failed','stopped'].includes(event.status)){runWatch.untrack(r.id);finishCard(target,r).catch(()=>{});}
      }
      if(store&&!closingPromise&&event.type==='tool.status'&&event.status==='failed'&&r?.source==='phantom'&&r.action==='run'&&typeof r.taskId==='string')quota.accept({id:r.id,taskId:r.taskId,workspaceId:event.workspaceId??r.workspaceId,nodeId:r.origin?.nodeId,via:r.origin?.via==='chat'?'chat':'terminal'},r);
      if(store&&!closingPromise)runWake.accept(event);
    }catch{}
    try{const step=store&&!closingPromise?planTarget(event):null;if(step)planChain(step).catch(()=>{});}catch{}
    try{if(store&&traces&&!closingPromise){traceRun(event);traceExit(event);}}catch{}
    // The owner terminal left: its ephemeral services go with it. During shutdown they stay registered.
    if(terminalExit&&store&&!closingPromise){envRelease(event.workspaceId,event.sessionId,null);try{reconcileDelivery();}catch{}}
  };
  // A chat that launched a Phantom run hears once when it ends; capped per node until the user writes again.
  const wakeLimit=createWakeLimit(4);
  // While the project's activity stream is live the bus delivers these notices; otherwise the legacy ones are the fallback.
  const streaming=workspaceId=>{for(const item of activityClients.values())if(item.workspaceId===workspaceId){try{if(item.client.status().state==='streaming')return true;}catch{}}return false;};
  const foreground=id=>deliveryOptions?.foreground?deliveryOptions.foreground(id):terminals.foreground(id);
  const ptyWrite=(id,data)=>deliveryOptions?.write?deliveryOptions.write(id,data):terminals.write(id,data);
  const wakeNode=target=>{
    const w=store.getWorkspace(target.workspaceId);
    return target.nodeId===Chats.mainId(w)?chats.mainNode(w):w.nodes.find(n=>n.id===target.nodeId&&n.type==='terminal');
  };
  const runWake=createRunWake({
    ready:(target,recipient)=>{
      if(closingPromise||recipient.cancelled)return false;
      if(target.via==='chat')return !chats.running(target.nodeId);
      const s=terminals.get(recipient.sessionId);return s?.status==='running'&&Boolean(foreground(s.id)?.agent);
    },
    prepare:target=>{
      let node;try{node=wakeNode(target);}catch{}
      return {node,chat:JSON.stringify(node?.data.chat),thread:chats.nodes[target.nodeId]?.threads?.[node?.data.chat?.provider],sessionId:node?.data.sessionId};
    },
    deliver:async(target,controller,recipient)=>{
      if(streaming(target.workspaceId))return {};
      let task;try{const answer=await routeIntegration('phantom.detail',{workspaceId:target.workspaceId,topic:'tasks',id:target.taskId});if(answer?.handled)task=answer.result;}catch{}
      if(closingPromise||recipient.cancelled)return {};
      const node=wakeNode(target),main=target.nodeId.startsWith('phantom:');
      if(!node||(!main&&node!==recipient.node)||JSON.stringify(node.data.chat)!==recipient.chat||node.data.sessionId!==recipient.sessionId||chats.nodes[target.nodeId]?.threads?.[node.data.chat?.provider]!==recipient.thread)return {reason:'El destinatario cambió o se cerró'};
      const message=wakeMessage({taskId:target.taskId,controller,task,...(main?{}:{priorSelfRepairs:priorFor(controller,node.data.agent)})});
      if(target.via==='chat'){
        if(!node.data.chat?.provider)return {reason:'El chat ya no tiene agente configurado'};
        if(chats.running(node.id)||chats.turns.size+chats.operations.size>=16||chats.get(node).queue.length)return {retry:true,reason:'El chat sigue ocupado; no se pudo entregar el aviso'};
        if(!wakeLimit.available(node.id))return {reason:'Tope de avisos automáticos alcanzado'};
        await chats.send(store.getWorkspace(target.workspaceId),node,message);
        wakeLimit.allow(node.id);
        return {};
      }
      let session;try{session=terminals.get(node.data.sessionId);}catch{}
      if(!session||session.status!=='running'||session.nodeId!==node.id)return {reason:'El PTY no está disponible; no se puede continuar esta sesión'};
      if(!foreground(session.id)?.agent)return {retry:true,reason:'No hay un agente en primer plano; aviso sin entregar'};
      if(!wakeLimit.available(node.id))return {reason:'Tope de avisos automáticos alcanzado'};
      try{await submitToPty({write:ptyWrite,id:session.id,text:message,sleep:deliveryOptions?.sleep,pending:()=>{try{return promptHolds(terminals.tail(session.id,12).lines,message);}catch{return false;}}});}catch(error){return {retry:true,reason:error.message};}
      wakeLimit.allow(node.id);
      return {};
    },
    blocked:(target,reason)=>{
      if(closingPromise)return;
      let w;try{w=store.getWorkspace(target.workspaceId);}catch{return;}
      const now=new Date().toISOString(),item={id:randomUUID(),eventKey:`wake-blocked:${target.id}`,title:`Continuación bloqueada para ${target.taskId}: ${reason}`,source:'phantom',ref:target.id,runId:target.id,status:'failed',createdAt:now,observedAt:now};
      mutate(w.id,()=>pushAttention(w,item));broadcast({type:'attention.new',workspaceId:w.id,item});
    },
  });
  // Rate limit at the end of a run: reroute or queue it; neither counts as a failure nor spends budget.
  const quotaEvent=event=>{broadcast(event);try{if(store&&!closingPromise)hostEvents.feed(event,()=>undefined);}catch{}};
  const quotaTask=async target=>{try{const a=await routeIntegration('phantom.detail',{workspaceId:target.workspaceId,topic:'tasks',id:target.taskId});return a?.handled?a.result:undefined;}catch{return undefined;}};
  const quota=createQuotaFlow({
    decide:decideRoute,limits,emit:quotaEvent,fetchTask:quotaTask,
    queue:providerOptions?.quotaQueue??createQuotaQueue({file:path.join(dataDir,'quota-queue.json')}),
    inhibitor:providerOptions?.sleepInhibitor??createSleepInhibitor(),
    // Solo motores del harness: Codex atiende chats y encargos, nunca tareas (docs/provider-engines.md).
    enabledEngines:()=>{const p=policy();return [['claude','claude-code'],['opencode','opencode']].filter(([id])=>p?.providers?.[id]?.enabled===true).map(([,engine])=>engine);},
    commitWip:async(target,task)=>{
      const dir=task?.contract?.workspace,w=store.getWorkspace(target.workspaceId),node=w.nodes.find(n=>n.type==='terminal'&&n.data?.worktree?.path===dir);
      if(!node?.data.worktree.branch)return;
      try{await branches.handle('branch.commit',{workspaceId:w.id,branch:node.data.worktree.branch,message:`WIP: ${target.taskId} interrumpido por límite de cuota`});}catch{/* nothing to save */}
    },
    createContract:async(target,task,to)=>{
      const c=task?.contract??{},input={goal:c.goal,scope:c.scope,checks:c.checks,budget:c.budget,lane:'coordinated',model:`${to.client}/${to.model}`};
      const a=await routeIntegration('phantom.create',{workspaceId:target.workspaceId,kind:'card',input});assert(a?.handled,'Phantom no está disponible');return a.result;
    },
    run:async item=>{
      const model=item.client&&item.model?`${item.client}/${item.model}`:undefined;
      const a=await routeIntegration('phantom.control',{workspaceId:item.workspaceId,id:item.taskId,action:'run',...(model?{model}:{}),...(item.nodeId&&!item.nodeId.startsWith('phantom:')?{sessionId:terminals?.sessions.find(s=>s.nodeId===item.nodeId)?.id}:{})});
      assert(a?.handled!==false,'Phantom no está disponible');
    },
  });
  quota.sync();
  // Relevo de sesiones por cuota (host/session-relay.mjs): terminales y chats de Claude pasan a otro proveedor habilitado.
  const relay=createSessionRelay({
    workspaces:()=>store.state.workspaces.filter(w=>!w.archived),policy,settings:()=>store.state.settings,limits,
    inspect:(w,node)=>{
      if(node.data?.chat?.provider)return {thread:chats.nodes[node.id]?.threads?.claude,chatRunning:chats.running(node.id)};
      const session=terminals.sessions.find(s=>s.nodeId===node.id&&s.workspaceId===w.id&&s.status==='running'&&node.data.sessionId===s.id);
      if(!session||!terminals.live.has(session.id))return {};
      const fg=foreground(session.id);
      if(fg?.agent!=='Claude Code')return {session,foreground:fg};
      const screen=terminals.tail(session.id,40);
      return {session,foreground:fg,screenState:screen.screenState,lines:screen.lines};
    },
    foreground,write:ptyWrite,
    configureChat:(w,node,to)=>invoke('chat.configure',{workspaceId:w.id,nodeId:node.id,provider:to}),
    sendChat:providerOptions?.relaySend??((w,node,message)=>invoke('chat.send',{workspaceId:w.id,nodeId:node.id,text:message})),
    save:(w,node,record)=>mutate(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);if(current)current.data={...current.data,relay:record};}),
    notify:(w,title)=>{
      const at=new Date().toISOString(),item={id:randomUUID(),eventKey:`quota-relay:${randomUUID()}`,title:`Relevo de cuota: ${title}`,source:'terminal',ref:w.id,createdAt:at,observedAt:at};
      mutate(w.id,()=>pushAttention(store.getWorkspace(w.id),item));broadcast({type:'attention.new',workspaceId:w.id,item});
    },
    emit:event=>broadcast(event),
    ...providerOptions?.relay,
  });
  // End of a run: a terminal card still bound to that task shows review/blocked, whether it was told by chat or by PTY.
  // applyFinish (finishCard) and the wake notice (deliver) run concurrently with no fixed order, and only applyFinish
  // bumps selfRepairs. Whichever runs first records the pre-run count per run id; both then use that same value.
  const priorRepairs=new Map();
  const priorFor=(controller,agent)=>{
    const key=controller?.id;if(typeof key!=='string')return agent?.selfRepairs??0;
    if(!priorRepairs.has(key)){if(priorRepairs.size>=200)priorRepairs.delete(priorRepairs.keys().next().value);priorRepairs.set(key,agent?.selfRepairs??0);}
    return priorRepairs.get(key);
  };
  const applyFinish=(workspaceId,nodeId,taskId,controller,task)=>{
    if(controller?.action!=='run')return;
    let node;try{node=store.getWorkspace(workspaceId).nodes.find(n=>n.id===nodeId&&n.type==='terminal');}catch{}
    if(!node)return;
    const patch=finishPatch({agent:{...node.data.agent,selfRepairs:priorFor(controller,node.data.agent)},taskId,controller,task});if(!patch)return;
    validateAgent(patch);
    mutate(workspaceId,()=>{const current=store.getWorkspace(workspaceId).nodes.find(n=>n.id===nodeId);if(current?.data.agent?.cardId===taskId)current.data.agent={...current.data.agent,...patch};});
  };
  // Live follow-up: card step/run refreshed from the same events view as phantom.events health; sparse notices to the orchestrator.
  const fetchHealth=async target=>{const a=await routeIntegration('phantom.events',{workspaceId:target.workspaceId,id:target.taskId,view:'health'});if(!a?.handled)throw new Error('Phantom no está disponible');return a.result;};
  const applyLive=(target,{step,run})=>{
    if(target.nodeId.startsWith('phantom:'))return true;
    let node;try{node=store.getWorkspace(target.workspaceId).nodes.find(n=>n.id===target.nodeId&&n.type==='terminal');}catch{return false;}
    if(!node)return false;
    if(node.data.agent?.cardId!==target.taskId)return true;
    const patch={step,run,updatedAt:new Date().toISOString()};validateAgent(patch);
    mutate(target.workspaceId,()=>{const current=store.getWorkspace(target.workspaceId).nodes.find(n=>n.id===target.nodeId);if(current?.data.agent?.cardId===target.taskId)current.data.agent={...current.data.agent,...patch};});
    return true;
  };
  const noticeLimit=createNoticeLimit({max:6});
  const deliverNotice=async(target,kind,message)=>{
    if(closingPromise)return {};
    let node;try{node=wakeNode(target);}catch{}
    if(!node)return {};
    if(target.via==='chat'){
      if(!node.data.chat?.provider||chats.running(node.id)||chats.turns.size+chats.operations.size>=16||chats.get(node).queue.length)return {};
      await chats.send(store.getWorkspace(target.workspaceId),node,message);return {delivered:true};
    }
    let session;try{session=terminals.get(node.data.sessionId);}catch{}
    if(!session||session.status!=='running'||session.nodeId!==node.id||!foreground(session.id)?.agent)return {};
    try{await submitToPty({write:ptyWrite,id:session.id,text:message,sleep:deliveryOptions?.sleep,pending:()=>{try{return promptHolds(terminals.tail(session.id,12).lines,message);}catch{return false;}}});return {delivered:true};}catch{return {};}
  };
  // --- Bus -> agents: the host subscribes on behalf of each live session and delivers text notices through the channel its CLI listens to. ---
  const deliveryTarget=sub=>({workspaceId:sub.workspaceId,nodeId:sub.id});
  // The channel is decided on each delivery: live PTY with a foreground agent, else an idle chat, else not ready.
  const deliveryChannel=(sub,node)=>{
    let session;try{session=node.data.sessionId?terminals.get(node.data.sessionId):undefined;}catch{}
    if(session&&session.status==='running'&&session.nodeId===node.id&&foreground(session.id)?.agent)return 'pty';
    if(node.data.chat?.provider&&!chats.running(node.id)&&chats.turns.size+chats.operations.size<16&&!chats.get(node).queue.length)return 'chat';
    return null;
  };
  // Feed global: lo que solo resuelve el operador, de todos los proyectos. Sin agente ni modelo; el bus también lo cierra.
  const GLOBAL_SUB=GLOBAL_NODE_ID;
  const globalFeed=createGlobalFeed({file:path.join(dataDir,'global-feed.json')});
  // Sesión global: workspace sintético (nunca en el store) con un directorio neutro propio, sin checkout.
  const globalDir=path.join(dataDir,'global-session');fs.mkdirSync(globalDir,{recursive:true,mode:0o700});fs.chmodSync(globalDir,0o700);
  const globalW=globalWorkspace(globalDir);
  // Feed -> agente global: solo lo nuevo, con el chat libre, agrupado y como mucho un aviso automático por minuto.
  // Lo abierto al arrancar ya se anunció (o se ve en el feed): solo se envía lo que llega después; con el agente apagado, nada.
  const GLOBAL_AUTO_MS=60_000,globalAnnounced=new Set(globalFeed.list().items.map(i=>i.id));let globalLastAuto=-Infinity,globalTimer;
  // Piloto automático: hasta GLOBAL_AUTO_MAX intentos por entidad; interruptor durable, encendido salvo un false explícito.
  const GLOBAL_AUTO_MAX=2,autopilotFile=path.join(dataDir,'global-autopilot.json');
  let autopilotOn=true;try{autopilotOn=JSON.parse(fs.readFileSync(autopilotFile,'utf8'))?.enabled!==false;}catch{}
  const setAutopilot=enabled=>{
    const tmp=`${autopilotFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp,JSON.stringify({enabled}),{mode:0o600});fs.renameSync(tmp,autopilotFile);autopilotOn=enabled;
  };
  // Dependencias de las acciones del catálogo, compartidas por global.agent.act y el piloto. Sin token de merge.
  const actionDeps={
    control:(workspaceId,payload)=>routeIntegration('phantom.control',{workspaceId,...payload}),
    mergeRetry:(workspaceId,id)=>merges.handle('merge.retry',{workspaceId,id}),
    tell:async(workspaceId,nodeId,message)=>{
      let node;try{node=wakeNode({workspaceId,nodeId});}catch{}
      assert(node,'La terminal dueña ya no existe');
      const channel=deliveryChannel(null,node);assert(channel,'La terminal dueña no puede recibir el mensaje ahora');
      const answer=await deliverNotice({workspaceId,nodeId,via:channel==='chat'?'chat':'terminal'},'global',channel==='chat'?message:message.replace(/\s*\n\s*/g,' '));
      assert(answer?.delivered,'La terminal dueña no puede recibir el mensaje ahora');
    },
  };
  const autopilot=createAutopilot({feed:globalFeed,max:GLOBAL_AUTO_MAX,isEnabled:()=>autopilotOn&&!closingPromise,
    execute:valid=>closingPromise?{ok:false,summary:'El host se cierra'}:executeAction(valid,actionDeps)});
  // Una acción automática correcta no descarta el ítem: lo cierra el bus cuando la entidad avanza.
  const runAutopilot=()=>{if(closingPromise||!autopilotOn)return;autopilot.run().then(r=>{if(r.length&&!closingPromise)feedChanged();}).catch(()=>{});};
  // Al agente solo le llega lo que el piloto no resuelve: sin plan, agotado, fallido o con el piloto apagado.
  const needsCarlos=i=>!autopilotOn||i.auto?.exhausted===true||i.auto?.ok===false||!planAuto(i,{attempts:globalFeed.attemptsOf(i),max:GLOBAL_AUTO_MAX});
  const pumpGlobal=()=>{
    if(closingPromise||!chats)return;
    const fresh=globalFeed.list().items.filter(i=>!globalAnnounced.has(i.id)&&needsCarlos(i));if(!fresh.length)return;
    const node=chats.mainNode(globalW);if(!node.data.chat?.provider){for(const i of fresh)globalAnnounced.add(i.id);return;}
    const later=ms=>{clearTimeout(globalTimer);globalTimer=setTimeout(pumpGlobal,ms);globalTimer.unref?.();};
    if(chats.running(node.id)||chats.turns.size+chats.operations.size>=16||chats.get(node).queue.length){later(2000);return;}
    const wait=globalLastAuto+GLOBAL_AUTO_MS-Date.now();if(wait>0){later(wait);return;}
    const names=new Map(store.state.workspaces.map(w=>[w.id,w.name]));
    try{chats.send(globalW,node,feedMessage(fresh,names));}catch{return;}
    globalLastAuto=Date.now();for(const i of fresh)globalAnnounced.add(i.id);
    while(globalAnnounced.size>2000)globalAnnounced.delete(globalAnnounced.values().next().value);
  };
  const feedChanged=()=>{broadcast({type:'global.feed.changed'});try{pumpGlobal();}catch{}};
  hostEvents.subscribe({},ev=>{if(!closingPromise&&globalFeed.observe(ev))feedChanged();});
  const deliveryReady=sub=>{
    if(closingPromise)return false;
    if(sub.role==='global')return true;
    const node=wakeNode(deliveryTarget(sub));
    return Boolean(node)&&deliveryChannel(sub,node)!==null;
  };
  const eventDelivery=createEventDelivery({
    file:path.join(dataDir,'event-delivery.json'),
    // Card status events without alert are covered by the legacy notice unless the activity stream is live.
    subscribe:(filter,listener)=>hostEvents.subscribe(filter,ev=>{if(ev?.kind==='card'&&!ev.alert&&!streaming(ev.workspaceId))return;if(ev?.kind==='card'&&ev.alert==='stalled'&&runWatch.tracks(ev.entityId))return;listener(ev);}),
    // El conteo es el del nodo al renderizar: el desfase solo puede darse cuando la tarjeta no tiene run registrado.
    render:({sub,events})=>sub.role==='global'?'':renderNotice({sub,events,lookup:id=>registry.get(id),priorSelfRepairs:taskId=>{
      let agent;try{agent=wakeNode(deliveryTarget(sub))?.data?.agent;}catch{}
      return priorRepairsFor(agent,taskId);
    }}),
    ready:async sub=>{try{return deliveryReady(sub);}catch{return false;}},
    deliver:async({sub,events,message})=>{
      if(closingPromise)return {retry:true,reason:'El host se cierra'};
      if(sub.role==='global'){if(globalFeed.add(events)){feedChanged();runAutopilot();}return {delivered:true};}
      let node;try{node=wakeNode(deliveryTarget(sub));}catch{}
      if(!node)return {gone:true};
      let channel=null;try{channel=deliveryChannel(sub,node);}catch{}
      if(!channel)return {retry:true,reason:'El destinatario no puede recibir ahora'};
      if(channel==='chat'){await(deliveryOptions?.chatSend?deliveryOptions.chatSend(sub,message):chats.send(store.getWorkspace(sub.workspaceId),node,message));return {delivered:true};}
      try{await submitToPty({write:ptyWrite,id:node.data.sessionId,text:message,sleep:deliveryOptions?.sleep,pending:()=>{try{return promptHolds(terminals.tail(node.data.sessionId,12).lines,message);}catch{return false;}}});return {delivered:true};}catch(error){return {retry:true,reason:error.message};}
    },
    ...deliveryOptions?.delivery,
  });
  const deliverySubs=new Map();
  // Desired subscribers derived from state: reconciled after any change instead of tracking each lifecycle event.
  function reconcileDelivery(){
    if(!store||!terminals||closingPromise)return;
    const want=new Map();
    want.set(GLOBAL_SUB,{id:GLOBAL_SUB,role:'global',filter:{workspaceIds:store.state.workspaces.filter(v=>!v.archived&&!v.hidden).map(v=>v.id),audiences:['workspace']}});
    const liveNode=(w,n)=>{const s=n.type==='terminal'&&n.data?.sessionId&&terminals.sessions.find(s=>s.id===n.data.sessionId);return Boolean(s&&s.status==='running'&&s.nodeId===n.id&&s.workspaceId===w.id);};
    for(const w of store.state.workspaces){
      if(w.archived)continue;
      let assistantId;try{if(chats.mainNode(w).data.chat?.provider)assistantId=Chats.mainId(w);}catch{}
      const live=w.nodes.filter(n=>liveNode(w,n)),orchestrator=live.find(n=>n.data.role==='orchestrator');
      if(assistantId)want.set(assistantId,{id:assistantId,role:'assistant',workspaceId:w.id,parentId:GLOBAL_SUB,filter:{workspaceIds:[w.id],ownerNodeIds:[assistantId],audiences:['workspace','owner']}});
      const members=w.nodes.filter(n=>n.type==='terminal'&&(live.includes(n)||n.data?.chat?.provider));
      for(const n of members){
        if(n===orchestrator){
          const workspaceIds=store.state.workspaces.filter(v=>v.id===w.id||(v.integration?.enabled&&!v.hidden&&!v.archived)).map(v=>v.id);
          want.set(n.id,{id:n.id,role:'orchestrator',workspaceId:w.id,parentId:assistantId??GLOBAL_SUB,filter:{workspaceIds,ownerNodeIds:[n.id],audiences:['workspace','owner']}});
        }else{
          const parentId=assistantId??orchestrator?.id??GLOBAL_SUB;
          want.set(n.id,{id:n.id,role:'worker',workspaceId:w.id,parentId,filter:{workspaceIds:[w.id],ownerNodeIds:[n.id],audiences:['owner','workspace']}});
        }
      }
    }
    for(const id of [...deliverySubs.keys()])if(!want.has(id)){eventDelivery.removeSubscriber(id);deliverySubs.delete(id);}
    for(const [id,sub] of want){
      const signature=JSON.stringify(sub);
      if(deliverySubs.get(id)===signature&&eventDelivery.has(id))continue;
      if(eventDelivery.addSubscriber(sub))deliverySubs.set(id,signature);
    }
  }
  const lastEventByTask=new Map();
  const runWatch=createRunWatch({fetchHealth,fetchTask:async target=>{const a=await routeIntegration('phantom.detail',{workspaceId:target.workspaceId,topic:'tasks',id:target.taskId});return a?.handled?a.result:undefined;},apply:applyLive,notify:(target,kind,message)=>streaming(target.workspaceId)&&(kind==='repair'||kind==='blocked')?{}:deliverNotice(target,kind,message),limit:noticeLimit,onTick:()=>runWake.flush(),onHealth:(target,{run})=>{
    const at=Date.parse(run.lastEventAt),prev=lastEventByTask.get(target.taskId);
    if(Number.isFinite(at)){lastEventByTask.set(target.taskId,at);if(prev!==undefined&&at>prev)hostEvents.activity({workspaceId:target.workspaceId,kind:'card',entityId:target.taskId});}
  },...deliveryOptions?.watch});
  runWatch.start();
  // The run ended: the card always gets its final state, whatever happens to the notice or its recipient.
  const finishCard=async(target,controller)=>{
    if(closingPromise)return;
    try{const run=buildRun({health:await fetchHealth(target),taskId:target.taskId,startedAt:target.startedAt});applyLive(target,{step:stepLine(run),run});}catch{}
    let task;try{const answer=await routeIntegration('phantom.detail',{workspaceId:target.workspaceId,topic:'tasks',id:target.taskId});if(answer?.handled)task=answer.result;}catch{}
    if(closingPromise)return;
    applyFinish(target.workspaceId,target.nodeId,target.taskId,controller,task);
  };
  // A terminal that launches a run gets the task bound and "working" on its card; the same mutation path as terminal.agent.update.
  const bindRunStart=async(r,workspaceId)=>{
    const answer=await routeIntegration('phantom.detail',{workspaceId,topic:'tasks',id:r.taskId});
    if(!answer?.handled||!['task','card'].includes(answer.result?.kind))return;
    const patch=startPatch({taskId:r.taskId,contract:answer.result.contract});validateAgent(patch);
    mutate(workspaceId,()=>{const current=cardNode(store.getWorkspace(workspaceId).nodes,r.origin);if(!current)return;
      if(patch.cardId!==current.data.agent?.cardId&&isDefaultTerminalTitle(current.title)){const named=cardPanelTitle(patch.cardTitle);if(named)current.title=named;}
      current.data.agent={...current.data.agent,...patch};});
    registerTask({taskId:r.taskId,workspaceId,ownerNodeId:r.origin.nodeId,via:r.origin.via==='chat'?'chat':'terminal',goal:patch.cardTitle});
  };
  // A finished Phantom run backing a terminal plan's running phase closes it and, with chain, launches the next registered one.
  const planSeen=new Set();
  const planTarget=event=>{
    if(event?.type!=='tool.status'||!['completed','failed'].includes(event.status))return null;
    const r=event.result;if(r?.source!=='phantom'||!r.id||typeof r.taskId!=='string'||planSeen.has(r.id))return null;
    const workspaceId=event.workspaceId??r.workspaceId,w=store.state.workspaces.find(w=>w.id===workspaceId);
    const node=w?.nodes.find(n=>n.type==='terminal'&&n.data.plan?.phases.some(p=>p.status==='running'&&p.taskId===r.taskId));
    if(!node)return null;
    planSeen.add(r.id);return {workspaceId,nodeId:node.id,taskId:r.taskId,controller:r};
  };
  const planChain=async({workspaceId,nodeId,taskId,controller})=>{
    const save=fn=>mutate(workspaceId,()=>{const n=store.getWorkspace(workspaceId).nodes.find(n=>n.id===nodeId);if(!n?.data.plan)return null;const plan=fn(n.data.plan);if(plan)n.data.plan=plan;return n;});
    const block=(id,message)=>{try{save(plan=>{const phase=plan.phases.find(p=>p.taskId===id&&p.status==='running');return phase?applyPlanOp(plan,{type:'block',key:phase.key,note:planNote(message)}):null;});}catch{}};
    let launch=null,node;
    try{
      const answer=await routeIntegration('phantom.detail',{workspaceId,topic:'tasks',id:taskId});assert(answer?.handled,'Phantom no está disponible');
      node=save(plan=>{const step=nextPlanStep(plan,{taskId,taskStatus:answer.result?.status,controllerStatus:controller?.status});launch=step.launch;return step.plan;});
    }catch(error){block(taskId,error.message);return;}
    if(!launch||closingPromise)return;
    try{const answer=await routeIntegration('phantom.control',{workspaceId,id:launch,action:'run',sessionId:node.data.sessionId});assert(answer?.handled!==false,'Phantom no está disponible');}
    catch(error){block(launch,error.message);}
  };
  // Environment owners are registered in the workspace state; releases are serialized so racing triggers do not repeat work.
  let envChain=Promise.resolve();
  const envRelease=(workspaceId,sessionId,nodeId)=>envChain=envChain.then(async()=>{
    let w;try{w=store.getWorkspace(workspaceId);}catch{return;}
    if(!(w.envOwners||[]).some(e=>(sessionId&&e.ownerSessionId===sessionId)||(nodeId&&e.ownerNodeId===nodeId)))return;
    try{const answer=await routeIntegration('env.release',{workspaceId,sessionId,nodeId});if(answer?.handled){const result=answer.result;for(const group of result?.removedEnvironments??[{services:result?.removed}])closeEnvBrowsers(workspaceId,group.services,group.environmentId);}}catch{}
  });
  const closeEnvBrowsers=(workspaceId,names,environmentId)=>{
    if(!names?.length)return;
    const gone=n=>n.type==='browser'&&names.includes(n.data?.envService)&&(n.data?.envEnvironmentId??null)===(environmentId??null);
    if(store.getWorkspace(workspaceId).nodes.some(gone))mutate(workspaceId,()=>{const w=store.getWorkspace(workspaceId);for(const n of w.nodes.filter(gone))forgetNode(w,n,dataDir);w.nodes=w.nodes.filter(n=>!gone(n));});
  };
  async function envBrowser(w,sender,service) {
    const existing=store.getWorkspace(w.id).nodes.find(n=>n.type==='browser'&&n.data?.agentTerminal===sender.id&&n.data?.envService===service.name&&(n.data?.envEnvironmentId??null)===(service.environmentId??null));
    if(existing){if(existing.data.url!==service.url)await invoke('node.update',{workspaceId:w.id,id:existing.id,patch:{data:{...existing.data,url:service.url}}});return existing.id;}
    const node=await invoke('node.create',{workspaceId:w.id,type:'browser',title:`Entorno: ${service.name}`,...handoffPosition(store.getWorkspace(w.id)),data:{url:service.url,agentTerminal:sender.id,envService:service.name,...(service.environmentId?{envEnvironmentId:service.environmentId}:{})}});
    return node.id;
  }
  // The project's Phantom conversation integrates for the user: to the Git guard it is the orchestrator.
  const mainEnv=w=>({...roleEnv({stateDir:dataDir,workspace:w,node:{data:{role:'orchestrator'}},branch:null}),PHANTOM_WORKSPACE_ID:w.id});
  // Coalesce state.changed: one event per workspace (plus one global) per tick.
  const dirtyWorkspaces=new Set();let dirtyGlobal=false,dirtyTimer;
  const markChanged=workspaceId=>{
    if(workspaceId)dirtyWorkspaces.add(workspaceId);else dirtyGlobal=true;
    dirtyTimer??=setImmediate(()=>{dirtyTimer=undefined;const ids=[...dirtyWorkspaces],global=dirtyGlobal;dirtyWorkspaces.clear();dirtyGlobal=false;for(const workspaceId of ids)broadcast({type:'state.changed',workspaceId});if(global)broadcast({type:'state.changed'});syncActivity();try{reconcileDelivery();}catch{}});
  };
  // ADR 0012 §5: lo que llega de hooks se difunde por ventana (250 ms), no un state.changed por evento.
  const quietWorkspaces=new Set();let quietTimer;
  const markChangedSoon=workspaceId=>{
    quietWorkspaces.add(workspaceId??null);
    quietTimer??=setTimeout(()=>{quietTimer=undefined;const ids=[...quietWorkspaces];quietWorkspaces.clear();if(!closingPromise)for(const id of ids)markChanged(id??undefined);},hooksOptions?.broadcastWindowMs??250);
    quietTimer.unref?.();
  };
  const persist=workspaceId=>{store.persist();markChanged(workspaceId);};
  const mutate=(workspaceId,fn)=>{ const value=store.transaction(fn); markChanged(workspaceId); return value; };
  const mutateQuiet=(workspaceId,fn)=>{ const value=store.transaction(fn); markChangedSoon(workspaceId); return value; };
  let integration=handleIntegration,integrationLoad,shutdownIntegration=shutdownIntegrations;
  const inFlightIntegrations=new Set(), terminalTransfers=new Map(), nativeStarts=new Map();
  const routeIntegration=async(method,payload,envCwd,uncached=false)=>{
    const nativeStart=method==='phantom.control'&&payload.action==='run', workspaceId=payload.workspaceId;
    if(nativeStart){
      assert(![...terminalTransfers.values()].some(transfer=>transfer.workspaceId===workspaceId),'Espera a que termine la continuación en terminal antes de lanzar una tarea');
      nativeStarts.set(workspaceId,(nativeStarts.get(workspaceId)??0)+1);
    }
    const request=(async()=>{
      if(!integration) {const module=await (integrationLoad??=import('../integrations/index.mjs'));integration=module.handleIntegration;shutdownIntegration??=module.shutdownIntegrations;}
      assert(!closingPromise,'Host is shutting down');
      return integration(method,payload,{dataDir,workspace:payload.workspaceId?store.getWorkspace(payload.workspaceId):undefined,getWorkspace:id=>store.getWorkspace(id),state:store.state,persist:()=>persist(payload.workspaceId),emit,chatRunning:nodeId=>chats?.turns.has(nodeId),sessions:terminals.sessions.map(s=>terminals.descriptor(s)),...(envCwd!==undefined?{envCwd}:{}),...(uncached?{phantomReadCacheMs:0}:{})});
    })();inFlightIntegrations.add(request);try{return await request;}finally{
      inFlightIntegrations.delete(request);
      if(nativeStart){const count=nativeStarts.get(workspaceId)-1;if(count)nativeStarts.set(workspaceId,count);else nativeStarts.delete(workspaceId);}
    }
  };

  async function terminalContinuation(method,p,w,node) {
    const prepare=method!=='chat.terminal.continue', summarizing=method==='chat.terminal.summarize';
    assert(Object.keys(p).every(key=>['workspaceId','nodeId',...(prepare?[]:['summary'])].includes(key)),'Campo desconocido de continuidad');
    const summary=prepare?undefined:validateSummary(p.summary), workspaceId=w.id, nodeId=node.id;
    const thread=chats.nodes[nodeId]?.threads?.[node.data.chat?.provider];
    const archived=node.data.terminalContinuation;
    const source={workspaceId,nodeId,cwd:archived?.source.cwd??null,branch:archived?.source.branch??null};
    const draft=prepare?archived?.summary??continuationDraft(thread?.messages):summary;
    assert(!(summarizing&&archived),'Esta conversación ya se continuó en una terminal');
    if(archived) return prepare?{summary:draft,source,blocked:'Esta conversación ya se continuó en una terminal'}:
      {workspaceId,nodeId:archived.nodeId,sessionId:archived.sessionId,continuationId:archived.id};
    const existing=terminalTransfers.get(nodeId);
    if(existing&&!prepare) return existing.promise;
    const worktree=node.data.worktree, canonicalPath=w.canonicalPath, providerSettings=JSON.stringify(node.data.chat), cardId=node.data.agent?.cardId;
    const liveSessions=()=>terminals.sessions.filter(s=>s.status==='running'&&(s.nodeId===nodeId||worktree?.path===s.cwd));
    const check=()=>{
      assert(!closingPromise,'Host is shutting down');
      assert(!node.data.main&&node.data.role!=='orchestrator','No se admite continuar la conversación principal u orquestadora en una terminal de trabajo');
      const current=store.getWorkspace(workspaceId);
      assert(current===w&&w.canonicalPath===canonicalPath&&w.nodes.includes(node)&&node.data.worktree===worktree&&JSON.stringify(node.data.chat)===providerSettings&&node.data.agent?.cardId===cardId&&!node.data.terminalContinuation,'El chat cambió; vuelve a preparar la continuidad');
      if(prepare) chats.assertWritable(node);
      chats.assertTerminalIdle(node);
      assert(!terminals.creating.has(nodeId)&&!terminals.closingNodes.has(nodeId)&&!terminals.setupJobs.has(nodeId),'La terminal de origen todavía está cambiando o preparando dependencias');
      assert(liveSessions().every(s=>s.nodeId===nodeId&&terminals.idleContinuationShell(s)), 'Detén la terminal activa de este worktree antes de continuar');
      assert(!worktree||![...chats.turns.values()].some(turn=>turn.cwd===worktree.path),'Hay otro chat activo en el mismo worktree');
      assert(!nativeStarts.has(workspaceId)&&!w.phantomControllers?.some(run=>run.status==='running'&&(run.origin?.nodeId===nodeId||(cardId&&run.taskId===cardId))), 'Hay una ejecución de Phantom activa');
      const mode=chatMode(node,node.data.cwd);
      return continuationSettings(node,thread,mode,store.state.settings,policy());
    };
    const active=status=>['running','queued','starting','stopping'].includes(status);
    const verifyRuns=async()=>{
      const answer=await routeIntegration('phantom.list',{workspaceId,topic:'tasks'},undefined,true);
      const agent=check();
      const catalog=answer?.result;
      assert(!answer?.handled||catalog?.available||/^Phantom unavailable: Phantom CLI not found\./.test(catalog?.reason??''),'No se pudo comprobar si hay ejecuciones de Phantom activas');
      const tasks=(catalog?.items??[]).filter(task=>task.location?.path===source.cwd);
      assert(catalog?.available||!w.phantomControllers?.some(run=>active(run.status)), 'No se pudo comprobar el worktree de una ejecución activa de Phantom');
      assert(!tasks.some(task=>active(task.status??task.raw?.status))&&!w.phantomControllers?.some(run=>active(run.status)&&tasks.some(task=>task.id===run.taskId)), 'Hay una ejecución de Phantom activa en este worktree');
      return {agent,tasks};
    };
    const run=async()=>{
      check();
      const directory=await continuationDirectory(store,w,node);
      Object.assign(source,{cwd:directory.cwd,branch:directory.worktree.branch});
      check();
      const {agent,tasks}=await verifyRuns();
      if(prepare) {
        await continuationDirectory(store,w,node);
        check();
        const messages=chats.nodes[nodeId]?.threads?.[node.data.chat.provider]?.messages;
        if(summarizing) {
          const result=await summarizeContinuation({messages,cardId,cwd:source.cwd});
          check();
          return {summary:result.summary,model:result.model};
        }
        return {summary:continuationDraft(messages),source};
      }
      const compatibleBinding=tasks=>cardId&&tasks.find(task=>task.id===cardId&&['task','card'].includes(task.kind)&&['draft','ready','blocked','completed','cancelled'].includes(task.status));
      let binding=compatibleBinding(tasks);
      const continuation={id:randomUUID(),from:{...source,title:node.title,provider:agent.provider,providerSessionId:thread?.sessionId??null,...(cardId?{cardId}:{})},summary,createdAt:new Date().toISOString(),agent};
      const target={id:randomUUID(),type:'terminal',title:`Continuación: ${node.title}`.slice(0,512),...handoffPosition(w),width:640,height:640,groupId:null,data:{...directory,continuation,
        ...(node.data.spaceId?{spaceId:node.data.spaceId}:{})}};
      chats.save();
      const session=await terminals.create(w,target,{cols:120,rows:32},{
        check:()=>assert(JSON.stringify(check())===JSON.stringify(agent),'La configuración del agente cambió; vuelve a preparar la continuidad'),
        retire:()=>terminals.retireContinuationShell(liveSessions()[0]),
        verifyRuns:async()=>{const {tasks}=await verifyRuns();binding=binding&&compatibleBinding(tasks);},
        commit:session=>mutate(workspaceId,()=>{
          target.data={...target.data,sessionId:session.id,launchState:'ready',launchError:'',...(binding?{agent:{cardId,cardTitle:node.data.agent?.cardTitle??'',status:'idle'}}:{})};
          const {worktree:oldWorktree,...data}=node.data;
          if(cardId){const {cardId:oldCardId,cardTitle,...agent}=data.agent;data.agent=agent;}
          node.data={...data,terminalContinuation:{id:continuation.id,status:'done',nodeId:target.id,sessionId:session.id,summary,source,mode:agent.mode}};
          w.nodes.push(target);
        }),
      });
      if(binding) registerTask({taskId:cardId,workspaceId,ownerNodeId:target.id,via:'terminal',goal:target.data.agent.cardTitle});
      runWake.cancel(nodeId,'La conversación continuó en una terminal');
      chats.terminalArchived(w,node);
      return {workspaceId,nodeId:target.id,sessionId:session.id,continuationId:continuation.id};
    };
    if(summarizing) return run();
    if(prepare) {
      try{return await run();}catch(error){return {summary:draft,source,blocked:error.message};}
    }
    chats.terminalPending.add(nodeId);
    const promise=run().finally(()=>{chats.terminalPending.delete(nodeId);terminalTransfers.delete(nodeId);});
    terminalTransfers.set(nodeId,{workspaceId,promise});
    return promise;
  }
  // --- Agent observability: durable traces (host/agent-traces.mjs) and the workspace supervisor ---------------------
  // Ownership is explicit data. A Phantom run is attributed to the node its verified origin names; a chat root is
  // the deterministic root of that node and provider; PTY sub-agents arrive only through their live session.
  const RUN_STATUS={running:'running',completed:'done',failed:'error',stopped:'stopped'};
  const traceNode=(w,nodeId)=>nodeId===Chats.mainId(w)?chats.mainNode(w):w.nodes.find(n=>n.id===nodeId&&n.type==='terminal');
  function traceRun(event){
    const r=event?.result;
    if(event?.type!=='tool.status'||r?.source!=='phantom'||r.action!=='run'||!RUN_STATUS[event.status])return;
    if(typeof r.id!=='string'||typeof r.taskId!=='string'||typeof r.origin?.nodeId!=='string')return;
    const workspaceId=event.workspaceId??r.workspaceId,w=store.state.workspaces.find(w=>w.id===workspaceId);
    let node;try{node=w&&traceNode(w,r.origin.nodeId);}catch{}
    if(!node)return; // an owner the host cannot verify is not recorded
    const id=`run:${r.id}`,nodeId=r.origin.nodeId,existing=traces.list({workspaceId,nodeId}).items;
    const known=existing.find(agent=>agent.id===id);
    const parent={};
    if(!known){
      const parentRun=typeof r.parentTaskId==='string'?existing.find(agent=>agent.provider==='phantom'&&agent.taskId===r.parentTaskId):null;
      const provider=r.origin.via==='chat'?node.data?.chat?.provider:null;
      if(parentRun)parent.parentId=parentRun.id;
      else if(['claude','codex','opencode'].includes(provider))parent.parentId=traceRootId({nodeId,provider});
      else parent.parent={available:false,reason:'Sin evidencia explícita de qué sesión del origen lanzó esta ejecución'};
    }
    const title=clipTrace(r.title??r.goal??'',120).text.replace(/\s+/g,' ').trim()||`Encargo ${r.taskId.slice(-8)}`;
    traces.record({workspaceId,nodeId,id,...parent,provider:'phantom',name:title,
      ...(isTraceModel(r.requestedModel)?{model:r.requestedModel,modelSource:'requested'}:{}),
      status:RUN_STATUS[event.status],taskId:r.taskId,runId:r.id,
      event:{id:`${id}:${event.status}`,kind:'run',status:RUN_STATUS[event.status],text:`Ejecución ${{running:'en curso',completed:'terminada',failed:'fallida',stopped:'detenida'}[event.status]}`}});
    scheduleSnapshot(workspaceId);
  }
  // A PTY that ends closes the agents it hosted; what they achieved is not invented, only that the session ended.
  function traceExit(event){
    if(event?.type!=='terminal.exit'||typeof event.sessionId!=='string')return;
    const session=terminals.sessions.find(s=>s.id===event.sessionId);if(!session)return;
    const {workspaceId,nodeId}=session;
    for(const agent of traces.list({workspaceId,nodeId}).items){
      if(agent.provider==='phantom'||['done','error','stopped','cancelled','interrupted'].includes(agent.status))continue;
      traces.record({workspaceId,nodeId,id:agent.id,status:'stopped',event:{id:`exit:${event.sessionId}`,kind:'session.end',status:'stopped',text:`La terminal terminó${Number.isInteger(event.exitCode)?` (código ${event.exitCode})`:''}`}});
    }
  }
  const traceLookup=workspaceId=>{
    const map=new Map();
    for(const agent of traces.list({workspaceId}).items){map.set(agent.id,agent);if(agent.providerAgentId)map.set(agent.providerAgentId,agent);}
    return id=>map.get(id)??null;
  };
  const traceReads=new Map();
  function traceReadLimit(sessionId){
    const now=Date.now(),recent=(traceReads.get(sessionId)??[]).filter(t=>now-t<1000);
    assert(recent.length<20,'Demasiadas consultas de trazas; espera un momento');
    recent.push(now);traceReads.set(sessionId,recent);
    if(traceReads.size>500)for(const [key,value] of traceReads)if(!value.some(t=>now-t<1000))traceReads.delete(key);
  }
  const sessionLookup={session:id=>terminals.sessions.find(s=>s.id===id),workspaces:()=>store.state.workspaces};
  // Sub-agentes vivos de una terminal (hook o CLI). Solo hay mutate si la lista cambia de verdad.
  function agentSubagent(p,{quiet=false}={}){
    const session=terminals.get(p.sessionId),w=store.getWorkspace(session.workspaceId),node=w.nodes.find(n=>n.id===session.nodeId);
    assert(node?.type==='terminal','Terminal node not found');
    assert(session.status==='running' && node.data.sessionId===session.id,'Report requires the current live terminal session');
    const op=validateSubagentOp(p.op),list=applySubagent(node.data.subagents,op);
    if(JSON.stringify(list)!==JSON.stringify(node.data.subagents))(quiet?mutateQuiet:mutate)(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);current.data.subagents=applySubagent(current.data.subagents,op);});
    return {count:list.length};
  }
  // Estado declarado de una terminal. ADR 0012 §5: un informe que no cambia nada no clona, no persiste ni difunde.
  function agentReport(p,{quiet=false}={}){
    const session=terminals.get(p.sessionId),w=store.getWorkspace(session.workspaceId),node=w.nodes.find(n=>n.id===session.nodeId);
    assert(node?.type==='terminal','Terminal node not found');
    assert(session.status==='running' && node.data.sessionId===session.id,'Report requires the current live terminal session');
    object(p.patch);for(const key of Object.keys(p.patch)) assert(['step','status'].includes(key),'Reports may only update step and status');
    const patch=structuredClone(p.patch);validateAgent(patch);
    const same=agent=>agent?.source==='agent'&&Object.keys(patch).every(k=>agent[k]===patch[k]);
    const agent=same(node.data.agent)?node.data.agent:(quiet?mutateQuiet:mutate)(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);if(same(current.data.agent))return current.data.agent;current.data.agent={...current.data.agent,...patch,source:'agent',updatedAt:new Date().toISOString()};return current.data.agent;});
    try{hostEvents.report({workspaceId:w.id,nodeId:node.id,agent});}catch{}
    return {w,session,agent};
  }
  // --- Hooks http de Claude Code (ADR 0012 §2-4): mismo trabajo que `agent.mjs subagent`, sin proceso ni socket. ---
  const hookFailures=(payload,failed)=>{
    if(!failed.length||!path.isAbsolute(process.env.PHANTOM_AGENT_HOOK_LOG??''))return;
    try{fs.appendFileSync(process.env.PHANTOM_AGENT_HOOK_LOG,failed.map(item=>JSON.stringify({at:new Date().toISOString(),hook:payload?.hook_event_name,via:'http',...item})).join('\n')+'\n',{mode:0o600});}catch{}
  };
  function hookObserve(sessionId,payload){
    if(closingPromise)return;
    const failed=[],attempt=(method,fn)=>{try{fn();}catch(error){failed.push({method,error:String(error?.message??error).slice(0,300)});}};
    const op=subagentOp(payload),records=adaptHookTrace(payload,{provider:'claude'}),patch=hookStatusPatch(payload);
    if(op)attempt('terminal.agent.subagent',()=>agentSubagent({sessionId,op},{quiet:true}));
    if(records.length)attempt('terminal.agent.trace',()=>traceIngest({sessionId,records}));
    if(patch)attempt('terminal.agent.report',()=>agentReport({sessionId,patch},{quiet:true}));
    attempt('terminal.hook',()=>terminals.hookEvent(sessionId,payload));
    hookFailures(payload,failed);
  }
  async function hookDecide(sessionId,payload,{signal}={}){
    hookObserve(sessionId,payload);
    const session=terminals.sessions.find(s=>s.id===sessionId);
    if(!session||closingPromise)return null;
    const {hold,timeoutSec}=terminalApprovals(store.state.settings);
    return terminals.requestPermission(sessionId,payload,{detail:toolDetail(payload.tool_input,session.cwd),hold,timeoutMs:hooksOptions?.permissionTimeoutMs??timeoutSec*1000,signal});
  }
  const hooks=createHooksEndpoint({observe:hookObserve,decide:hookDecide});
  // Hooks of an agent running in a live PTY: the host imposes workspace and node from that session.
  function traceIngest(p){
    for(const key of Object.keys(p))assert(['sessionId','records'].includes(key),`Clave de traza desconocida: ${key}`);
    const session=terminals.get(p.sessionId),w=store.getWorkspace(session.workspaceId),node=w.nodes.find(n=>n.id===session.nodeId);
    assert(node?.type==='terminal'&&session.status==='running'&&node.data.sessionId===session.id,'Las trazas requieren la sesión viva actual del panel');
    const cardId=node.data.agent?.cardId;
    const records=sanitizeTraceRecords(p.records,{workspaceId:w.id,nodeId:node.id,taskId:typeof cardId==='string'&&cardId?cardId:undefined,resolveAgent:traceLookup(w.id)});
    const rejected=[];let recorded=0,duplicates=0;
    records.forEach((record,index)=>{try{const result=traces.record(record);if(result.duplicate)duplicates++;else recorded++;}catch(error){rejected.push({index,reason:String(error.message).slice(0,200)});}});
    assert(rejected.length<records.length,rejected[0]?.reason);
    return {recorded,duplicates,rejected};
  }
  // Read-only view for an agent: its own node (worker) or its workspace (orchestrator). Another project is never visible.
  function traceAgentRead(p){
    const q=traceParams('terminal.agent.traces',p);
    traceReadLimit(q.sessionId);
    const grant=authorizeTraceRead(q.sessionId,sessionLookup);
    if(q.id===undefined){const list=traces.list({workspaceId:grant.workspaceId,...(grant.nodeId?{nodeId:grant.nodeId}:{})});return {...list,items:list.items.map(publicTraceAgent)};}
    const detail=traces.detail({workspaceId:grant.workspaceId,id:q.id,cursor:q.cursor,limit:q.limit});
    if(detail.agent&&grant.nodeId&&detail.agent.nodeId!==grant.nodeId)return {agent:null,events:[],cursor:q.cursor??null,hasMore:false,availability:{available:false,reason:'Agente no encontrado'}};
    return {...detail,agent:detail.agent?publicTraceAgent(detail.agent):null};
  }
  // Supervisor snapshot: real agents, integration queue and declared task dependencies of that project; unknown stays unavailable.
  const snapshots=new Map(),snapshotTimers=new Map();
  const FULL_TASK=/^(?:task|card)_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  async function buildSnapshot(workspaceId){
    const w=store.getWorkspace(workspaceId),snapshot={};
    try{
      snapshot.agents={available:true,items:traces.list({workspaceId}).items.map(a=>({id:a.id,...(a.parentId?{parentId:a.parentId}:{}),...(a.taskId?{taskId:a.taskId}:{}),...(a.runId?{runId:a.runId}:{}),name:a.name??undefined,
        status:{running:'working'}[a.status]??a.status,provider:a.provider??undefined,model:a.model??undefined,currentActivity:a.currentActivity?.text||a.currentActivity?.tool||undefined,lastActivityAt:a.lastActivityAt}))};
    }catch(error){snapshot.agents={available:false,reason:'Las trazas no están disponibles'};}
    try{
      const status=await bounded(merges.status(w),8000,'Merge status');
      if(!status.available)snapshot.merges={available:false,reason:status.reason||'La cola de integración no está disponible'};
      else if(!status.enabled)snapshot.merges={available:false,reason:'Incorporaciones está desactivado en este proyecto'};
      else snapshot.merges={available:true,items:status.queue.map(item=>({id:item.id,status:item.status,title:item.summary||undefined,queuedAt:item.requestedAt,
        // Ready only with host evidence: a queued request whose submitted commit is inspectable, current and already contains the base.
        ready:item.status==='queued'&&item.inspection?.available===true&&item.stale===false&&item.behind===0}))};
    }catch(error){snapshot.merges={available:false,reason:'No se pudo leer la cola de integración'};}
    try{
      const answer=await bounded(routeIntegration('phantom.list',{workspaceId,topic:'tasks'}),5000,'Phantom tasks');
      if(!answer?.handled||!answer.result?.available||!Array.isArray(answer.result.items))snapshot.dependencies={available:false,reason:answer?.result?.reason||'Phantom no informó las tareas'};
      else{
        // Task dependencies only (declared in a task's contract); software dependencies are not inferred here.
        const items=[];
        for(const item of answer.result.items){const raw=item?.raw??item,from=raw?.id??item?.id,deps=raw?.contract?.dependencies;if(!FULL_TASK.test(from??'')||!Array.isArray(deps))continue;for(const to of deps)if(typeof to==='string'&&FULL_TASK.test(to))items.push({id:`task:${from}:${to}`,source:'declared',from,to});}
        snapshot.dependencies={available:true,reason:'Solo dependencias de tareas declaradas en el contrato; las de software no se infieren',items};
      }
    }catch(error){snapshot.dependencies={available:false,reason:'No se pudieron leer las tareas de Phantom'};}
    return snapshot;
  }
  async function ensureSnapshot(workspaceId,force=false){
    if(!supervisor||closingPromise)return;
    let entry=snapshots.get(workspaceId);if(!entry){entry={at:0,sig:null,inflight:null};snapshots.set(workspaceId,entry);}
    if(entry.inflight)return entry.inflight;
    if(!force&&Date.now()-entry.at<10000)return;
    entry.inflight=(async()=>{
      try{const snapshot=await buildSnapshot(workspaceId);if(closingPromise)return;entry.at=Date.now();const sig=JSON.stringify(snapshot);if(sig!==entry.sig){entry.sig=sig;supervisor.updateSnapshot(workspaceId,snapshot);}}
      catch{/* An unreadable workspace keeps its previous snapshot. */}
      finally{entry.inflight=null;}
    })();
    return entry.inflight;
  }
  // Disabled supervisors cost nothing: the snapshot is only rebuilt for projects that enabled it.
  function scheduleSnapshot(workspaceId){
    if(!supervisor||closingPromise||snapshotTimers.has(workspaceId))return;
    const timer=setTimeout(()=>{snapshotTimers.delete(workspaceId);try{if(supervisor.read({workspaceId}).config.enabled)ensureSnapshot(workspaceId,true);}catch{}},1500);
    timer.unref?.();snapshotTimers.set(workspaceId,timer);
  }
  async function traceRenderer(method,p){
    const q=traceParams(method,p);
    store.getWorkspace(q.workspaceId);
    if(method==='agent.traces.list'){const list=traces.list(q);return {...list,items:list.items.map(publicTraceAgent)};}
    if(method==='agent.traces.detail'){const detail=traces.detail(q);return {...detail,agent:detail.agent?publicTraceAgent(detail.agent):null};}
    if(method==='supervisor.read'){if(supervisor.read(q).config.enabled)await ensureSnapshot(q.workspaceId);return supervisor.read(q);}
    if(method==='supervisor.configure'){const result=supervisor.configure(q);if(result.config.enabled)ensureSnapshot(q.workspaceId,true).catch(()=>{});return result;}
    await ensureSnapshot(q.workspaceId,true);
    return supervisor.refresh(q);
  }
  async function invoke(method,p={}) {
    assert(!closingPromise,'Host is shutting down');
    text(method,'method',128); object(p);
    if(TRACE_RENDERER_METHODS.includes(method)) return traceRenderer(method,p);
    if(method==='terminal.agent.trace') return traceIngest(p);
    if(method==='terminal.agent.traces') return traceAgentRead(p);
    if(method==='workspace.events.status') return activityStatus(p);
    // Feed global: solo el renderer. Parámetros exactos; cualquier sesión o principal de agente se rechaza.
    if(method==='global.feed'||method==='global.feed.dismiss'||method==='global.autopilot.set'){
      const keys=Object.keys(p);
      if('sessionId' in p||'principal' in p)throw forbidden();
      if(method==='global.feed'){assert(keys.length===0,'global.feed no admite parámetros');return {...globalFeed.list(),autopilot:{enabled:autopilotOn,max:GLOBAL_AUTO_MAX}};}
      if(method==='global.autopilot.set'){
        assert(keys.length===1&&typeof p.enabled==='boolean','Parámetros no válidos');
        setAutopilot(p.enabled);feedChanged();runAutopilot();
        return {enabled:autopilotOn};
      }
      assert(keys.length===1&&typeof p.id==='string'&&p.id.length>0&&p.id.length<=400,'Parámetros no válidos');
      const dismissed=globalFeed.dismiss(p.id);if(dismissed)feedChanged();
      return {dismissed};
    }
    if(method===EVENTS_METHOD) return hostEvents.query(p,{session:id=>terminals.sessions.find(s=>s.id===id),workspaces:()=>store.state.workspaces});
    if(method==='mobile.status') return mobile.status();
    if(method==='mobile.start') return mobile.start(p);
    if(method==='mobile.stop') return mobile.stop();
    if(method==='mobile.pairing') return mobile.pairing();
    if(method==='mobile.revoke') return mobile.revoke(p);
    if(method==='mobile.approve') return mobile.approve(p);
    if(method==='mobile.reject') return mobile.reject(p);
    if(method==='mobile.audit') return mobile.auditLog();
    if(method==='android.status') return android.status();
    if(method==='android.configure') return android.configure(p);
    if(method==='android.start') return android.start(p);
    if(method==='android.link') return android.link(p);
    if(method==='android.stop') return android.stop();
    if(method==='android.pairing') return android.pairing();
    if(method==='android.bootstrap') return android.bootstrap();
    if(method==='android.approve') return android.approve(p);
    if(method==='android.revoke') return android.revoke(p);
    if(method==='system.info') return {platform:process.platform,node:process.version,pid:process.pid,dataDir};
    // Read-only and unauthenticated on this local socket: the external gateway must impose nodeIds from its grants.
    if(method==='workspace.mobile.snapshot') return createMobileProject({store,terminals,chats}).snapshot(p);
    if(method==='state.get') return stateView(store.state,{workspaceId:p?.workspaceId});
    if(method==='settings.update') {
      object(p.patch);
      // Provider policy keys are validated as a whole; providers.configure is the dedicated path.
      // A non-object `providers` is a legacy settings shape, not the policy; execution still refuses it explicitly.
      const policyPatch=v=>v&&typeof v==='object'&&!Array.isArray(v);
      if(policyPatch(p.patch.providers)||p.patch.executionDefaults!==undefined) executionPolicy({...store.state.settings,...p.patch});
      if(p.patch.quotaRelay!==undefined) relaySettings(p.patch);
      const result=mutate(null,()=>{Object.assign(store.state.settings,p.patch);return publicSettings(store.state.settings);});
      publishPolicy();providers.invalidate();if(p.patch.quotaRelay!==undefined)relay.observe().catch(()=>{});return result;
    }
    if(method==='providers.list') return providers.list({force:p.force===true});
    if(method==='providers.models') return providers.models(p.provider,{force:p.force===true});
    if(method==='providers.configure') {
      const next=configurePolicy(store.state.settings,p);
      mutate(null,()=>{store.state.settings.providers=next.providers;store.state.settings.executionDefaults=next.executionDefaults;});
      publishPolicy();
      return {policy:policy()};
    }
    if(method==='workspace.open') return mutate(null,()=>store.open(p.path));
    if(method==='workspace.select') return mutate(p.id,()=>{return store.activate(store.getWorkspace(p.id));});
    if(method==='plugin.get') { const {getPluginDescriptor,pluginSettings}=await import('../src/plugins/registry.js');assert(getPluginDescriptor(p.id),'Plugin desconocido');return pluginSettings(store.getWorkspace(p.workspaceId),p.id); }
    if(method==='plugin.update') {
      const {validatePluginSettings}=await import('../src/plugins/registry.js');const settings=validatePluginSettings(p.id,p.settings);
      return mutate(p.workspaceId,()=>{const w=store.getWorkspace(p.workspaceId);w.plugins={...w.plugins,[p.id]:{...w.plugins?.[p.id],...settings,config:w.plugins?.[p.id]?.config??{}}};w.updatedAt=new Date().toISOString();return settings;});
    }
    if(method==='workspace.update') return mutate(p.id,()=>{const w=store.getWorkspace(p.id);object(p.patch);for(const key of Object.keys(p.patch)) assert(['name','camera','spaces','sessionDefaults'].includes(key),'Unsupported workspace patch');const patch={...p.patch};if(Object.hasOwn(patch,'sessionDefaults')&&patch.sessionDefaults!==null)patch.sessionDefaults={...validateSessionDefaults(patch.sessionDefaults)};Object.assign(w,patch,{updatedAt:new Date().toISOString()});if(w.sessionDefaults===null)delete w.sessionDefaults;return w;});
    if(method==='workspace.relocate') return mutate(p.id,()=>{const w=store.getWorkspace(p.id),canonical=canonicalFolder(p.path);assert(!store.state.workspaces.some(v=>v.id!==w.id && v.canonicalPath===canonical),'Folder belongs to another workspace');Object.assign(w,{path:canonical,canonicalPath:canonical,updatedAt:new Date().toISOString()});return w;});
     if(method==='node.create') return mutate(p.workspaceId,()=>{
        const w=store.getWorkspace(p.workspaceId); assert(NODE_TYPES.includes(p.type),'Invalid node type'); const node={id:randomUUID(),type:p.type,title:p.title??p.type,x:p.x??0,y:p.y??0,width:p.width??(p.type==='browser'?800:640),height:p.height??(p.type==='terminal'?640:p.type==='browser'?520:400),groupId:null,data:p.data??{}};validatePluginPanel(node.type,node.data);if(node.data.chat!==undefined){assert(node.type==='terminal','Only terminal cards chat');validateChat(node.data.chat);assertNewChatPolicy(node.data.chat,policy());}
        if(node.type==='terminal')for(const key of ['continuation','terminalContinuation'])assert(!Object.hasOwn(node.data,key),`Campo de terminal reservado al host: ${key}`);
       if(node.type==='terminal'&&node.data.chat?.provider&&w.sessionDefaults&&!Object.hasOwn(node.data.chat,'permissionMode')&&!Object.hasOwn(node.data.chat,'autoApprove'))node.data={...node.data,chat:{...node.data.chat,...permissionPatch(w.sessionDefaults)}};
       // One orchestrator session per project.
       if(node.data.role!==undefined){assert(node.type==='terminal'&&node.data.role==='orchestrator','Invalid terminal role');assert(w.integration?.enabled,'Activa Incorporaciones en este proyecto antes de abrir la sesión orquestadora');assert(!w.nodes.some(n=>n.data?.role==='orchestrator'),'Este proyecto ya tiene una sesión orquestadora');}
       w.nodes.push(node);return node;
    });
      if(method==='node.update') return mutate(p.workspaceId,()=>{const w=store.getWorkspace(p.workspaceId),n=w.nodes.find(n=>n.id===p.id);assert(n,'Node not found');object(p.patch);for(const key of Object.keys(p.patch)) assert(['title','x','y','width','height','groupId','data'].includes(key),'Unsupported node patch');const patch={...p.patch};if(n.type==='reference'&&patch.data){for(const key of ['file','hash','kind','mime','previousVersion']) assert(patch.data[key]===undefined||patch.data[key]===n.data[key],'La identidad de la referencia es inmutable; importa una nueva versión');patch.data={...patch.data};for(const key of ['file','hash','kind','mime','previousVersion']) if(n.data[key]!==undefined)patch.data[key]=n.data[key];}if(n.type==='terminal'&&patch.data){object(patch.data);patch.data={...patch.data};for(const key of ['agent','handoff','relay','process','chat','role','plan','worktree','cwd','worktreeReason','continuation','terminalContinuation',...(n.data.continuation?['sessionId']:[])]){delete patch.data[key];if(Object.hasOwn(n.data,key))patch.data[key]=n.data[key];}}if(patch.data!==undefined){object(patch.data);patch.data={...patch.data};validatePluginPanel(n.type,patch.data);}Object.assign(n,patch);return n;});
      if(method==='node.remove') {
        const w=store.getWorkspace(p.workspaceId),node=w.nodes.find(n=>n.id===p.id);assert(node,'Node not found');
        assert(!terminalTransfers.has(node.id)&&!node.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');
        assert(!terminals.sessions.some(s=>s.nodeId===node.id&&s.workspaceId===w.id&&s.status==='running'),'Terminal is running: hide this panel (data.hidden) or stop its session before removing it');
        const out=mutate(w.id,()=>{forgetNode(w,node,dataDir);w.nodes=w.nodes.filter(n=>n.id!==node.id);return {ok:true};});
        chats.removeNode(node.id);await envRelease(w.id,null,node.id);
        const worktree=await releaseWorktree(w,node);return worktree?{...out,worktree}:out;
      }
    if(method.startsWith('reference.')||method.startsWith('comment.')) return handleReference(method,p,{store,mutate,dataDir,brief:(w,comment)=>mentionBrief(w,comment,dataDir,CANVAS_CLI),mention:(w,comment,brief)=>chats.send(w,chats.mainNode(w),brief)});
    if(method==='terminal.create') {
      const w=store.getWorkspace(p.workspaceId); let node=p.nodeId?w.nodes.find(n=>n.id===p.nodeId):null; if(p.nodeId) assert(node?.type==='terminal','Terminal node not found');
       if(!node) node=await invoke('node.create',{workspaceId:w.id,type:'terminal'});
       assert(!terminalTransfers.has(node.id)&&!node.data.terminalContinuation,'La conversación de origen no puede abrir otra terminal en el worktree de continuidad');
      mutate(w.id,()=>{node.data={...node.data,launchState:'creating',launchError:''};});
      let session;
      try { session=await terminals.create(w,node,p); }
      catch(error) { if(w.nodes.includes(node)) mutate(w.id,()=>{node.data={...node.data,launchState:'failed',launchError:error.message};}); throw error; }
      node=mutate(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);current.data={...current.data,sessionId:session.id,launchState:'ready',launchError:''};return current;});reconcileDelivery(); return {session,node};
    }
     if(method==='terminal.list') {store.getWorkspace(p.workspaceId);return terminals.sessions.filter(s=>s.workspaceId===p.workspaceId).map(s=>terminals.descriptor(s));}
    if(['terminal.agent.launch','terminal.agent.processes','terminal.agent.process.output','terminal.agent.process.stop'].includes(method)) {
      const sender=terminals.get(p.sessionId),w=store.getWorkspace(sender.workspaceId),from=w.nodes.find(n=>n.id===sender.nodeId);
      assert(from?.type==='terminal','No se encuentra el panel emisor del proceso');
      if(method==='terminal.agent.launch') {
        assert(sender.status==='running'&&from.data.sessionId===sender.id,'El lanzamiento requiere la sesión viva actual del panel');
        const fields=validateLaunch(p,from),createdAt=reserveProcess(sender.id),process={id:randomUUID(),...fields,cwd:sender.cwd,from:{nodeId:from.id,title:from.title},createdAt};
        const node=await invoke('node.create',{workspaceId:w.id,type:'terminal',title:`Proceso: ${fields.title}`,...handoffPosition(w),data:{process}});
        const {session}=await invoke('terminal.create',{workspaceId:w.id,nodeId:node.id,cols:120,rows:32});
        terminals.write(session.id,fields.command+'\r');
        return {processId:process.id,nodeId:node.id,sessionId:session.id,...fields,cwd:process.cwd};
      }
      const keys=method==='terminal.agent.processes'?['sessionId']:method==='terminal.agent.process.output'?['sessionId','id','lines']:['sessionId','id',...(method==='terminal.agent.process.stop'?['force']:[])];
      for(const key of Object.keys(p))assert(keys.includes(key),`Clave de proceso desconocida: ${key}`);
      assert(p.force===undefined||typeof p.force==='boolean','force debe ser booleano');
      if(method==='terminal.agent.processes')return processList(w.nodes,terminals.sessions,from.id);
      text(p.id,'identificador del proceso',512);
      const node=w.nodes.find(n=>n.type==='terminal'&&n.data.process?.id===p.id);
      assert(node,'Proceso inexistente en este workspace');
      assert(node.data.sessionId&&terminals.sessions.some(s=>s.id===node.data.sessionId&&s.nodeId===node.id&&s.workspaceId===w.id),'El proceso no tiene una sesión disponible');
      if(method==='terminal.agent.process.stop') {
        assert(from.id===node.data.process.from?.nodeId||(p.force===true&&from.data.role==='orchestrator'),'Solo la terminal que lanzó el proceso puede detenerlo');
        return terminals.stop(node.data.sessionId);
      }
      const lines=p.lines===undefined?80:p.lines;
      assert(Number.isInteger(lines)&&lines>=1&&lines<=400,'Las líneas deben ser un entero entre 1 y 400');
      return terminals.tail(node.data.sessionId,lines,400);
    }
    if(['terminal.agent.env.list','terminal.agent.env.up','terminal.agent.env.run','terminal.agent.env.down'].includes(method)) {
      const action=method.slice('terminal.agent.env.'.length),sender=terminals.get(p.sessionId),w=store.getWorkspace(sender.workspaceId),from=w.nodes.find(n=>n.id===sender.nodeId);
      assert(from?.type==='terminal','No se encuentra el panel emisor del entorno');
      assert(typeof sender.cwd==='string'&&path.isAbsolute(sender.cwd),'La sesión no tiene un directorio de entorno válido');
      const fields=validateEnv(action,p),ask=async(name,extra)=>{const answer=await routeIntegration(name,{workspaceId:w.id,...extra},sender.cwd);assert(answer?.handled,'El entorno no está disponible');return answer.result;};
      if(action==='list'){const result=await ask('env.list');return {...result,services:result.services.map(s=>({...s,mine:s.owner?.ownerSessionId===sender.id}))};}
      assert(sender.status==='running'&&from.data.sessionId===sender.id,'El entorno requiere la sesión viva actual del panel');
      reserveEnv(sender.id);
      const result=await ask(`env.${action}`,{owner:{sessionId:sender.id,nodeId:from.id},actor:'agent',...fields});
      if(action==='up'){result.browsers=[];for(const s of result.services)if(s.url)result.browsers.push({service:s.name,nodeId:await envBrowser(w,sender,s)});}
      if(action==='down')closeEnvBrowsers(w.id,result.down,result.environmentId);
      return result;
    }
    // UI: observe the environment and bring a service down (any lifecycle) from the Entorno panel.
    if(method==='env.list'||method==='env.down') {
      for(const key of Object.keys(p))assert(['workspaceId',...(method==='env.down'?['service','environmentId']:[])].includes(key),`Clave de entorno desconocida: ${key}`);
      store.getWorkspace(p.workspaceId);
      const answer=await routeIntegration(method,{workspaceId:p.workspaceId,...(method==='env.down'?{service:p.service,actor:'ui',...(p.environmentId!==undefined?{environmentId:p.environmentId}:{})}:{})});assert(answer?.handled,'El entorno no está disponible');
      if(method==='env.down')closeEnvBrowsers(p.workspaceId,answer.result.down,answer.result.environmentId);
      return answer.result;
    }
    assert(!method.startsWith('env.'),`Unknown method: ${method}`);
    if(method==='terminal.agent.projects') {
      const session=terminals.get(p.sessionId);
      return agentProjects(store.state.workspaces,session.workspaceId);
    }
    if(method==='terminal.agent.handoff') {
      const sender=terminals.get(p.sessionId),source=store.getWorkspace(sender.workspaceId),fromNode=source.nodes.find(n=>n.id===sender.nodeId);
      assert(fromNode?.type==='terminal','No se encuentra el panel emisor del encargo');
      assert(sender.status==='running'&&fromNode.data.sessionId===sender.id,'El encargo requiere la sesión viva actual del panel');
      const rules=policy(),fields=validateHandoff(p,fromNode,terminals.foreground(sender.id)?.agent,rules),target=resolveHandoffProject(store.state.workspaces,p.project,source.id);
      const createdAt=reserveHandoff(sender.id),handoff={id:randomUUID(),from:{workspaceId:source.id,workspaceName:source.name,nodeId:fromNode.id,title:fromNode.title},...fields,createdAt};
      const node=await invoke('node.create',{workspaceId:target.id,type:'terminal',title:`Encargo: ${fields.title}`,...handoffPosition(target),data:{handoff}});
      const {session}=await invoke('terminal.create',{workspaceId:target.id,nodeId:node.id,cols:120,rows:32});
      const command=handoffCommand(fields.agent,rules);
      if(command)terminals.write(session.id,command);
      const item={id:randomUUID(),eventKey:`handoff:${handoff.id}`,title:`Encargo recibido: ${fields.title}`,source:'terminal',ref:session.id,sessionId:session.id,workspaceId:target.id,createdAt,observedAt:createdAt};
      mutate(target.id,()=>{const w=store.getWorkspace(target.id);pushAttention(w,item);});
      emit({type:'attention.new',workspaceId:target.id,item});
      return {handoffId:handoff.id,workspaceId:target.id,workspaceName:target.name,nodeId:node.id,sessionId:session.id,title:fields.title,agent:fields.agent,launched:!!command};
    }
    // Browser bridge: is this chat card's capability backed by a live turn? Desktop-only, not renderer IPC.
    if(method==='chat.browser.active') {store.getWorkspace(p.workspaceId);return chats.browserActive(p);}
    if(method==='terminal.agent.subagent') return agentSubagent(p);
    if(method==='terminal.agent.context') {
      const session=terminals.get(p.sessionId),w=store.getWorkspace(session.workspaceId),node=w.nodes.find(n=>n.id===session.nodeId);
      assert(node?.type==='terminal','Terminal node not found');
      return agentContext(w,node,session);
    }
    if(method==='terminal.agent.report') {
      const {w,session}=agentReport(p);
      return agentContext(w,store.getWorkspace(w.id).nodes.find(n=>n.id===session.nodeId),session);
    }
    if(method==='terminal.permission.answer') {
      for(const key of Object.keys(p))assert(['sessionId','requestId','decision'].includes(key),`Clave desconocida: ${key}`);
      text(p.sessionId,'session ID',128);text(p.requestId,'request ID',128);
      return terminals.answerPermission(p.sessionId,p.requestId,p.decision,permissionAnswer);
    }
    if(method==='terminal.agent.plan') {
      for(const key of Object.keys(p))assert(['sessionId','op'].includes(key),`Clave de plan desconocida: ${key}`);
      const session=terminals.get(p.sessionId),w=store.getWorkspace(session.workspaceId),node=w.nodes.find(n=>n.id===session.nodeId);
      assert(node?.type==='terminal','Terminal node not found');
      assert(!terminalTransfers.has(node.id)&&!node.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');
      assert(node.data.sessionId===session.id,'El plan requiere la sesión actual del panel');
      object(p.op);const op=structuredClone(p.op);
      applyPlanOp(node.data.plan,op);
      if(['start','task'].includes(op.type)&&op.taskId!==undefined){const result=await routeIntegration('phantom.detail',{workspaceId:w.id,topic:'tasks',id:op.taskId});assert(result.handled&&['task','card'].includes(result.result?.kind),'Expected a Phantom task or card');}
      return mutate(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);assert(current?.data.sessionId===session.id,'El plan requiere la sesión actual del panel');assert(!terminalTransfers.has(node.id)&&!current.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');const plan=applyPlanOp(current.data.plan,op);if(plan)current.data.plan=plan;else delete current.data.plan;return plan;});
    }
    if(method==='terminal.agent.update') {
      const w=store.getWorkspace(p.workspaceId),node=w.nodes.find(n=>n.id===p.nodeId);
      assert(node?.type==='terminal','Terminal node not found');object(p.patch);
      assert(!terminalTransfers.has(node.id)&&!node.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');
      for(const key of Object.keys(p.patch)) assert(['name','cardId','providerSessionId','step','status'].includes(key),'Unsupported identity field');
      const patch=structuredClone(p.patch),validated={};
      if(patch.name!==undefined){text(patch.name,'agent name',512);assert(patch.name.trim()&&!/[\x00-\x1f\x7f]/.test(patch.name),'Invalid agent name');}
      for(const key of ['step','status']) if(patch[key]!==undefined)validated[key]=patch[key];
      validateAgent(validated);
      if(patch.cardId!==undefined) {
        text(patch.cardId,'card ID',512);
        if(patch.cardId){const result=await routeIntegration('phantom.detail',{workspaceId:w.id,topic:'tasks',id:patch.cardId});assert(result.handled&&['task','card'].includes(result.result?.kind),'Expected a Phantom task or card');validated.cardId=patch.cardId;validated.cardTitle=cardTitleOf(result.result.contract.goal);}
        else {validated.cardId='';validated.cardTitle='';}
      }
      if(patch.providerSessionId!==undefined) {
        text(patch.providerSessionId,'provider session',512);
        // Binding a new OpenCode session requires OpenCode enabled; an existing one stays readable and can be cleared.
        if(patch.providerSessionId) {
          assertClientAllowed('opencode',policy(),'Vincular sesiones: el agente');
          const result=await routeIntegration('opencode.sessions',{workspaceId:w.id});
          assert(result.handled&&result.result?.available,`No se pudo comprobar la sesión OpenCode: ${result.result?.reason??'catálogo no disponible'}`);
          assert(result.result.items.some(item=>item.id===patch.providerSessionId),'La sesión OpenCode no pertenece a este workspace');
          validated.providerSessionId=patch.providerSessionId;validated.provider='opencode';
        }
        else {validated.providerSessionId='';}
      }
      // Re-resolve after asynchronous catalogs; other clients may have edited/closed the node.
      const updated=mutate(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===p.nodeId);assert(current?.type==='terminal','Terminal node not found');assert(!terminalTransfers.has(node.id)&&!current.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');const changedCard=validated.cardId!==undefined&&validated.cardId!==current.data.agent?.cardId;if(patch.name!==undefined)current.title=patch.name.trim();else if(changedCard&&isDefaultTerminalTitle(current.title)){const named=cardPanelTitle(validated.cardTitle||'');if(named)current.title=named;}current.data.agent={...current.data.agent,...(changedCard?{step:'',status:'idle'}:{}),...validated,...(patch.step!==undefined||patch.status!==undefined||changedCard?{source:'manual',updatedAt:new Date().toISOString()}: {})};return current;});
      if(validated.cardId)registerTask({taskId:validated.cardId,workspaceId:w.id,ownerNodeId:node.id,via:'terminal',goal:validated.cardTitle});
      return updated;
    }
    if(method==='orchestrator.send') return deliverToOrchestrator({store,terminals,chats,invoke},p);
    if(method==='terminal.setup.retry') return terminals.retrySetup(p.sessionId);
    if(method==='terminal.attach') return terminals.attach(p.sessionId,p.fromSeq);
    if(method==='terminal.tail') return terminals.tail(p.sessionId,p.lines);
    if(method==='terminal.write') {
      // Host-originated notices call terminals.write directly, so this RPC is user input: it restarts the notice cap.
      try{const s=terminals.get(p.sessionId);wakeLimit.reset(s.nodeId);noticeLimit.reset(s.nodeId);runWake.reset(s.nodeId);eventDelivery.resetLimit(s.nodeId);}catch{}
      return terminals.write(p.sessionId,p.data);
    }
    if(method==='terminal.trust') return terminals.trust(p.sessionId);
    if(method==='terminal.resize') return terminals.resize(p.sessionId,p.cols,p.rows);
    if(method==='terminal.stop') {runWake.cancel(terminals.get(p.sessionId).nodeId);return terminals.stop(p.sessionId);}
    if(method==='terminal.close') {
      const w=store.getWorkspace(p.workspaceId),node=w.nodes.find(n=>n.id===p.nodeId);
      assert(node?.type==='terminal','Terminal node not found');
      assert(!terminalTransfers.has(node.id)&&!node.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');
      runWake.cancel(node.id,'La terminal se cerró');
       await terminals.closeNode(node.id);
       const closed=mutate(w.id,()=>{const current=store.getWorkspace(w.id);assert(current.nodes.includes(node),'Terminal node not found');assert(!terminalTransfers.has(node.id)&&!node.data.terminalContinuation,'La conversación de origen se conserva como historial de continuidad');forgetNode(current,node,dataDir);current.nodes=current.nodes.filter(n=>n.id!==node.id);return {ok:true};});
       chats.removeNode(node.id);await envRelease(w.id,null,node.id);
      const worktree=await releaseWorktree(w,node);return worktree?{...closed,worktree}:closed;
    }
    // Chat cards: a terminal node whose data.chat.provider selects an agent CLI
    // driven headlessly. data.chat changes only through chat.configure.
    // The approval gate of a running turn proves itself with that turn's token.
    // Plan quotas of the signed-in agent CLIs: percentages only, never tokens.
    if(method==='limits.read') return limits.read({force:p.force===true});
    // Relevo de sesiones por cuota: lectura del estado y relevo manual en bloque; el automático depende de settings.quotaRelay.
    if(method==='relay.status'||method==='relay.run') {
      for(const key of Object.keys(p))assert(['workspaceId',...(method==='relay.run'?['nodeIds','to']:[])].includes(key),`Clave de relevo desconocida: ${key}`);
      if(p.workspaceId!==undefined)store.getWorkspace(p.workspaceId);
      if(method==='relay.status')return relay.status({workspaceId:p.workspaceId});
      if(p.nodeIds!==undefined)assert(Array.isArray(p.nodeIds)&&p.nodeIds.length>=1&&p.nodeIds.length<=200&&p.nodeIds.every(id=>typeof id==='string'&&id.length<=128),'nodeIds debe ser una lista de 1 a 200 identificadores');
      return relay.run({workspaceId:p.workspaceId,nodeIds:p.nodeIds,to:p.to});
    }
    if(method==='chat.permission.request') return chats.requestPermission(p);
    // Agente de la sesión global: solo con el token de un turno global vivo; el ítem sale del feed, nunca de la entrada.
    if(method==='global.agent.feed'||method==='global.agent.detail'||method==='global.agent.act'){
      const keys={'global.agent.feed':['token'],'global.agent.detail':['token','itemId'],'global.agent.act':['token','action','itemId','text']}[method];
      assert(Object.keys(p).every(key=>keys.includes(key)),'Parámetros no válidos');
      chats.globalTurn(p.token);
      const items=globalFeed.list().items;
      if(method==='global.agent.feed')return {items};
      if(method==='global.agent.detail'){
        const item=items.find(i=>i.id===p.itemId);assert(item,'El ítem no está abierto en el feed global.');
        let detail=null,error;
        try{detail=item.kind==='card'?await routeIntegration('phantom.detail',{workspaceId:item.workspaceId,topic:'tasks',id:item.entityId}).then(a=>a?.handled?a.result:null):await merges.handle('merge.status',{workspaceId:item.workspaceId,requestId:item.entityId});}
        catch(e){error=String(e?.message??e).slice(0,300);}
        const json=JSON.stringify(detail??null);
        return {item,detail:json.length>16000?`${json.slice(0,16000)}…`:detail,...(error?{error}:{})};
      }
      const input={action:p.action,itemId:p.itemId,...(p.text!==undefined?{text:p.text}:{})};
      const valid=validateAction(input,items);
      assert(chats.approvals.consume(p.token,actionKey(input)),'sin aprobación: Carlos no aprobó esta acción; no se ejecutó nada');
      const result=await executeAction(valid,actionDeps);
      if(result.ok&&globalFeed.dismiss(valid.item.id))feedChanged();
      return result;
    }
    // Sesión global: los RPC de chat con { workspaceId: 'global', nodeId: 'phantom:global' } y ningún otro nodo.
    if(['chat.get','chat.configure','chat.send','chat.stop','chat.clear','chat.permission.answer','chat.question.answer'].includes(method)&&p.workspaceId===GLOBAL_WORKSPACE_ID){
      assert(p.nodeId===GLOBAL_NODE_ID,'Chat card not found');
      const node=chats.mainNode(globalW);
      if(method==='chat.get')return chats.get(node);
      if(method==='chat.send')return chats.send(globalW,node,p.text);
      if(method==='chat.configure'){const result=chats.configureMain(globalW,{provider:p.provider,model:p.model,reasoning:p.reasoning});try{pumpGlobal();}catch{}return result;}
      if(method==='chat.stop')return chats.stop(node.id);
      if(method==='chat.clear')return chats.clear(globalW,node);
      if(method==='chat.permission.answer')return chats.answerPermission(node,p.requestId,p.decision);
      return chats.answerQuestion(node,p.requestId,p.answers===undefined?null:p.answers);
    }
    if(['chat.get','chat.configure','chat.send','chat.stop','chat.clear','chat.compaction.capabilities','chat.compact','chat.continue','chat.terminal.prepare','chat.terminal.summarize','chat.terminal.continue','chat.queue.remove','chat.queue.send','chat.models','chat.permission.answer','chat.question.answer'].includes(method)) {
      const w=store.getWorkspace(p.workspaceId),main=p.nodeId===Chats.mainId(w),node=main?chats.mainNode(w):w.nodes.find(n=>n.id===p.nodeId);
      assert(node?.type==='terminal','Chat card not found');
      if(method==='chat.terminal.prepare'||method==='chat.terminal.summarize'||method==='chat.terminal.continue')return terminalContinuation(method,p,w,node);
      if(method==='chat.configure')chats.assertWritable(node);
      if(['chat.compaction.capabilities','chat.compact','chat.continue'].includes(method)) {
        const keys=method==='chat.continue'?['workspaceId','nodeId','summary']:['workspaceId','nodeId'];
        assert(Object.keys(p).every(key=>keys.includes(key)),'Unknown context operation field');
        if(method==='chat.continue') return chats.continueSession(w,node,p.summary);
        return chats.compaction(w,node,method==='chat.compact'?'compact':'capabilities');
      }
      // The project's Phantom conversation keeps its settings in the chat store.
      if(main&&method==='chat.configure') {const result=chats.configureMain(w,{provider:p.provider,autoApprove:p.autoApprove,permissionMode:p.permissionMode,model:p.model,reasoning:p.reasoning});if(p.provider!==undefined&&p.provider!==node.data.chat.provider)runWake.cancel(node.id,'El proveedor del chat cambió');reconcileDelivery();return result;}
      if(method==='chat.get') return chats.get(node);
      if(method==='chat.send'){wakeLimit.reset(node.id);noticeLimit.reset(node.id);runWake.reset(node.id);eventDelivery.resetLimit(node.id);return chats.send(w,node,p.text);}
      if(method==='chat.stop') {runWake.cancel(node.id);return chats.stop(node.id);}
      if(method==='chat.clear') {const result=chats.clear(w,node);runWake.cancel(node.id,'La conversación se reinició');return result;}
      if(method==='chat.queue.remove') return chats.removeQueued(w,node,p.id);
      if(method==='chat.queue.send') return chats.sendQueued(w,node,p.id);
      if(method==='chat.models') return chats.models(w,node);
      if(method==='chat.permission.answer') return chats.answerPermission(node,p.requestId,p.decision);
      if(method==='chat.question.answer') return chats.answerQuestion(node,p.requestId,p.answers===undefined?null:p.answers);
      // permissionMode ('ask'|'auto'|'full') wins over the older boolean autoApprove.
      const patch=permissionPatch({autoApprove:p.autoApprove,permissionMode:p.permissionMode});if(p.provider!==undefined)patch.provider=p.provider;validateChat(patch);
      const rules=policy();
      if(patch.provider!==(node.data.chat?.provider??null))assertNewChatPolicy(patch,rules);
      assert(patch.provider===undefined||patch.provider===(node.data.chat?.provider??null)||!chats.running(node.id),'Detén la respuesta antes de cambiar de agente');
      // model: the choice for the provider in effect after this call; null returns to the CLI's default.
      if(p.model!==undefined&&p.model!==null){validateModel(p.model);const provider=patch.provider===undefined?node.data.chat?.provider:patch.provider;if(provider)assertClientModel(provider,p.model,rules,'chat');}
      assert((p.model===undefined&&p.reasoning===undefined)||!chats.running(node.id),'Detén la respuesta antes de cambiar modelo o effort/variant');
      if(patch.provider!==undefined&&patch.provider!==node.data.chat?.provider)runWake.cancel(node.id,'El proveedor del chat cambió');
      return mutate(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);assert(current,'Chat card not found');const chat=applyPatch(current.data.chat,patch);for(const [field,key] of [['model','models'],['reasoning','reasoning']])if(p[field]!==undefined){assert(chat.provider,'Elige un agente primero');const values={...chat[key]};if(p[field]===null)delete values[chat.provider];else values[chat.provider]=p[field];chat[key]=values;}validateChat(chat);current.data={...current.data,chat};return current;});
    }
    if(method.startsWith('merge.')) return merges.handle(method,p);
    if(method.startsWith('branch.')) return branches.handle(method,p);
    if(method==='repo.file.write') { merges.polling.invalidate(); merges.polling.invalidateDetached(); try { return await repo.handle(method,p); } finally { merges.polling.invalidate(); merges.polling.invalidateDetached(); } }
    if(method.startsWith('repo.')) return repo.handle(method,p);
    if(method==='storage.export') { const data=structuredClone(store.state); // Runtime settings may contain credentials: export only portable presentation settings.
      data.settings=portableSettings(data.settings);
       if(p.includeHistory) {await terminals.flush();data.terminalHistory=terminals.sessions.map(s=>({...terminals.descriptor(s),seq:s.snapshotSeq??s.seq,status:s.status==='running'?'lost':s.status,pid:null,snapshot:s.snapshot}));}return data; }
    if(method==='storage.import') {
      assert(!terminalTransfers.size,'Espera a que termine la continuación antes de importar');
      let input=p.data;if(typeof input==='string'){assert(Buffer.byteLength(input)<=16*1024*1024,'Import too large');input=JSON.parse(input);}
      // Old UI snapshots did not carry plugin preferences; absence is not a reset.
      const incoming=structuredClone(object(input));
      for(const workspace of incoming.workspaces??[]) if(workspace.plugins===undefined) {const current=store.state.workspaces.find(w=>w.id===workspace.id&&w.canonicalPath===workspace.canonicalPath);if(current?.plugins)workspace.plugins=structuredClone(current.plugins);}
      const next=validateState(incoming);assert(!terminals.live.size,'Stop active terminals before importing');
      // Journal imported histories with the state atomically. Startup completes the transfer after a crash.
      next.terminalHistory=(next.terminalHistory??[]).map(s=>({...s,pid:null,status:s.status==='running'?'lost':s.status}));
      mutate(null,()=>{store.state=next;});terminals.sessions=next.terminalHistory;terminals.save();delete store.state.terminalHistory;store.persist();
      return invoke('state.get');
    }
    if(method==='attention.list') return structuredClone(store.getWorkspace(p.workspaceId).attention);
    const match=/^(task|mission|workflow|context|attention)\.(create|update|remove|save|pin|unpin|ack)$/.exec(method);
    if(match) return mutate(p.workspaceId,()=>{
      const [,kind,action]=match,w=store.getWorkspace(p.workspaceId),key={task:'tasks',mission:'missions',workflow:'workflows',context:'contextRefs',attention:'attention'}[kind],items=w[key];
      assert({task:['create','update','remove'],mission:['create','update','remove'],workflow:['save','remove'],context:['pin','unpin'],attention:['create','ack']}[kind].includes(action),'Unknown operation');
      if(['remove','unpin'].includes(action)) {assert(items.some(v=>v.id===p.id),'Item not found');w[key]=items.filter(v=>v.id!==p.id);return {ok:true};}
      if(action==='ack') {const item=items.find(v=>v.id===p.id);assert(item,'Attention not found');item.acknowledgedAt=new Date().toISOString();return item;}
      if(action==='update' || (action==='save' && p.id)) {const item=items.find(v=>v.id===p.id);assert(item,'Item not found');const patch=object(p.patch??Object.fromEntries(Object.entries(p).filter(([k])=>!['workspaceId','id'].includes(k))));assert(!('id' in patch),'Cannot change identity');Object.assign(item,patch);return item;}
      const {workspaceId,id,...fields}=p; const defaults={task:{kind:'draft',description:'',status:'todo',refs:[]},mission:{notes:'',nextAction:'',refs:[]},workflow:{description:'',steps:[],version:1},context:{kind:'file'},attention:{source:'local'}}[kind];text(fields.title,'title',512);
      const item={...defaults,...fields,id:randomUUID(),createdAt:new Date().toISOString()};if(kind==='attention') pushAttention(w,item); else items.push(item);if(kind==='attention') queueMicrotask(()=>emit({type:'attention.new',workspaceId:w.id,item}));return item;
    });
    if(method==='host.shutdown') {setTimeout(()=>close().catch(error=>console.error(error.message)),30);return {ok:true};}
    const answer=await routeIntegration(method,p);assert(answer?.handled,`Unknown method: ${method}`);
    if(method==='phantom.control'&&p.action==='amend'&&answer.result?.action==='amend'){
      try{
        const w=store.getWorkspace(p.workspaceId),node=w.nodes.find(n=>n.type==='terminal'&&n.data.agent?.cardId===p.id);
        if(node){
          const delivered=await deliverNotice({workspaceId:w.id,nodeId:node.id,via:'terminal'},'amend',amendNotice(p.id,answer.result));
          if(!delivered?.delivered)mutate(w.id,()=>{const current=store.getWorkspace(w.id).nodes.find(n=>n.id===node.id);if(current?.data.agent?.cardId===p.id)current.data.agent={...current.data.agent,step:AMEND_STEP,updatedAt:new Date().toISOString()};});
        }
      }catch{}
    }
    // The full task catalog (no query filter) is what proves a unique match.
    if(method==='phantom.list'&&p.topic==='tasks'&&!p.query&&answer.result?.available&&Array.isArray(answer.result.items)) autoBind(p.workspaceId,answer.result.items);
    return answer.result;
  }
  function autoBind(workspaceId,tasks) {
    let w;try{w=store.getWorkspace(workspaceId);}catch{return;}
    const bindings=autoBindings(w.nodes,tasks,canonicalFolder);
    if(!bindings.length)return;
    mutate(w.id,()=>{
      const current=store.getWorkspace(w.id);
      for(const {nodeId,cardId,cardTitle} of bindings){
        // Re-check: the node may have been linked, unlinked or closed meanwhile.
        const node=current.nodes.find(n=>n.id===nodeId);if(node?.type!=='terminal'||node.data.agent?.cardId!==undefined)continue;
        if(isDefaultTerminalTitle(node.title)){const named=cardPanelTitle(cardTitle);if(named)node.title=named;}
        // Keep any progress the agent already reported; only the link is new.
        node.data.agent={...node.data.agent,cardId,cardTitle};
      }
    });
  }
  function close() {
    if(closingPromise)return closingPromise;
    runWatch.stop();runWake.close();quota.close();relay.close();
    for(const item of activityClients.values()){try{item.client.stop();}catch{}}activityClients.clear();
    eventDelivery.close();hostEvents.close();unsubscribeLimits?.();limits.stop?.();clearTimeout(quietTimer);hooks.close().catch(()=>{});
    // Cancels any summary in flight (its Claude Code process included) and every pending timer.
    for(const timer of snapshotTimers.values())clearTimeout(timer);snapshotTimers.clear();traceReads.clear();
    try{supervisor?.close();}catch{}
    closingPromise=(async()=>{
      try {
        try { await Promise.all([mobile?.stop(),android?.stop()]); } finally {
          // Let short RPCs finish, then stop integration-owned work; never import
          // production adapters solely to close a host using injected fixtures.
          await bounded(Promise.allSettled([...inFlightIntegrations]),500,'Integration drain').catch(()=>{});
          try {if(shutdownIntegration)await bounded(Promise.resolve().then(()=>shutdownIntegration()),5000,'Integration shutdown');}
          finally {try {await chats?.close();await terminals?.close();} finally {traces?.close();store?.close();}}
          await bounded(Promise.allSettled([...inFlightIntegrations]),500,'Final integration drain').catch(()=>{});
          store?.flush();
        }
      }finally {
        for(const c of clients)c.destroy();
        if(server?.listening)await new Promise(resolve=>server.close(resolve));
        if(ownsSocket && fs.existsSync(socketPath))fs.unlinkSync(socketPath);if(fs.existsSync(lockPath))fs.unlinkSync(lockPath);
        await new Promise(resolve=>arbitration.close(resolve));
      }
    })();return closingPromise;
  }
  try {
    assert(!await probeSocket(socketPath),'Host already running'); if(fs.existsSync(socketPath)) fs.unlinkSync(socketPath);
    store=new Store(dataDir);
    // Persistent under dataDir. The supervisor stays disabled per project until the operator enables it; its default
    // summarizer runs Claude Code only under the execution policy, and tests inject their own.
    unsubscribeLimits=limits.subscribe?.(data=>{broadcast({type:'limits.changed',data});if(!closingPromise)relay.observe(data).catch(()=>{});});
    traces=createAgentTraceStore({dataDir,now:traceOptions?.now,limits:traceOptions?.limits,onChange:({workspaceId})=>{broadcast({type:'agent.traces.changed',workspaceId});limits.poke?.()?.catch?.(()=>{});scheduleSnapshot(workspaceId);}});
    supervisor=createWorkspaceSupervisor({dataDir,...supervisorOptions,
      summarize:supervisorOptions?.summarize??createSupervisorSummarizer({settings:()=>store.state.settings,workspaceOf:id=>store.state.workspaces.find(w=>w.id===id)}),
      onChange:({workspaceId})=>broadcast({type:'supervisor.changed',workspaceId})});
    terminals=new Terminals(store,emit);merges=new Merges({store,terminals,mutate,emit,onTransition:({workspaceId,id,status,branch,ownerNodeId,reason})=>{if(closingPromise)return;hostEvents.ingest({workspaceId,kind:'integration',entityId:id,status:status==='withdrawn'?'rejected':status,title:branch,branch,ownerNodeId,reason:reason??(status==='withdrawn'?'Solicitud retirada':undefined)});if(status==='integrated')sweepWorktrees(workspaceId);}});merges.resume();for(const w of store.state.workspaces)sweepWorktrees(w.id);branches=new Branches({store,terminals,mutate,merges});repo=new Repo({store});terminals.integrationBase=w=>merges.baseName(w);chats=new Chats(store,emit,(w,node)=>node.data.main?{env:{...merges.agentContext(w,node).env,...mainEnv(w)},instructions:phantomInstructions(w)}:merges.agentContext(w,node),{onTrace:record=>traces.record(record),globalItems:()=>globalFeed.list().items});
    providers=createProviders({...providerOptions,limits,settings:()=>store.state.settings,cwd:()=>{try{return store.getWorkspace(store.state.activeWorkspaceId).canonicalPath;}catch{return dataDir;}}});publishPolicy();limits.start?.();
    mobile=new MobileAccess({...mobileOptions,dataDir,store,terminals,chats});
    android=new AndroidGateway({hostDataDir:dataDir,listWorkspaces:()=>store.state.workspaces});
    server=net.createServer(socket=>{
      if(clients.size>=32){socket.destroy();return;}clients.add(socket);outputs.set(socket,createSocketOutput(socket));socket.setEncoding('utf8');let buffer='',pending=0,pendingBytes=0;
      const queues={control:[],normal:[]},active={control:0,normal:0};
       const priority=new Set(['terminal.attach','terminal.setup.retry','terminal.write','terminal.stop','terminal.close','terminal.resize','chat.get','chat.configure','chat.send','chat.stop','chat.clear','chat.terminal.prepare','chat.terminal.summarize','chat.terminal.continue','chat.queue.remove','chat.queue.send','chat.permission.answer','chat.question.answer','state.get','system.info','host.shutdown']);
      function dispatch(lane) {
        while(!socket.destroyed&&active[lane]<8&&queues[lane].length) {
          const {request,bytes}=queues[lane].shift();active[lane]++;
          // invoke performs synchronous store mutations before yielding. Async
          // integrations occupy only normal slots, never terminal/control slots.
          Promise.resolve().then(()=>invoke(request.method,request.payload??{})).then(result=>send(socket,{id:request.id,result}),error=>send(socket,{id:request.id,error:{message:error.message,code:error.code}})).finally(()=>{active[lane]--;pending--;pendingBytes-=bytes;dispatch(lane);});
        }
      }
      socket.on('error',()=>{});socket.on('close',()=>{clients.delete(socket);queues.control.length=0;queues.normal.length=0;buffer='';});
      socket.on('data',chunk=>{buffer+=chunk;if(Buffer.byteLength(buffer)>32*1024*1024){socket.destroy();return;}let index;while((index=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,index);buffer=buffer.slice(index+1);const bytes=Buffer.byteLength(line);pendingBytes+=bytes;if(++pending>256 || pendingBytes>32*1024*1024){socket.destroy();return;}
        let request;try {request=JSON.parse(line);assert(typeof request.id==='string'||Number.isSafeInteger(request.id),'Invalid request ID');const lane=priority.has(request.method)?'control':'normal';queues[lane].push({request,bytes});dispatch(lane);}catch(error){pending--;pendingBytes-=bytes;send(socket,{id:request?.id??null,error:{message:error.message}});}
      }});
      send(socket,{event:{type:'connection',status:'connected'}});
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(socketPath,()=>{ownsSocket=true;fs.chmodSync(socketPath,0o600);resolve();});});
    // Sin listener de hooks (desactivado o fallo), las terminales no reciben PHANTOM_HOOKS_URL y el shim usa los hooks command.
    if(hooksOptions?.enabled!==false&&store.state.settings.hooksHttp!==false){
      const port=Number.isInteger(hooksOptions?.port)?hooksOptions.port:Number.isInteger(store.state.settings.hooksPort)&&store.state.settings.hooksPort>=1024&&store.state.settings.hooksPort<=65535?store.state.settings.hooksPort:0;
      try{await hooks.listen(port);terminals.hooks=hooks;}catch(error){emit({type:'host.error',message:`Hooks http no disponibles: ${error.message}`});}
    }
    reconcileDelivery();syncActivity();runAutopilot();
    return {invoke,eventDelivery,close,store,terminals,chats,merges,traces,supervisor,server,socketPath,emit,syncActivity,hooks};
  } catch(e) {await close();throw e;}
}
export const startHost=createHost;
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const index=process.argv.indexOf('--data');
  resetOwnPriority();
  try { const host=await createHost({dataDir:index>=0?process.argv[index+1]:dataHome()}); console.log(JSON.stringify({ready:true,socketPath:host.socketPath,pid:process.pid}));for(const signal of ['SIGTERM','SIGINT']) process.once(signal,()=>host.close().then(()=>process.exit(0))); }
  catch(e) {console.error(e.message);process.exitCode=1;}
}
