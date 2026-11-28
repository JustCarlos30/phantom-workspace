import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHost } from '../host/server.mjs';
import { opencodeSessions } from '../integrations/opencode.mjs';
import { main as agentCLI } from '../scripts/agent.mjs';
import { autoBindings, validateAgent } from '../host/agents.mjs';

fs.mkdirSync('/tmp/opencode', { recursive: true });

async function fixture(t) {
  const root=fs.mkdtempSync('/tmp/opencode/phantom-agents-'),dataDir=path.join(root,'state');
  const handleIntegration=async(method,p)=>{
    if(method==='phantom.detail'){
      if(p.id==='card-multiline')return {handled:true,result:{id:p.id,kind:'task',status:'blocked',contract:{goal:'Rediseñar los pulses.\n\n1) Campo:\tondas suaves\r\n2) Bordes'}}};
      if(p.id!=='card-owned')throw new Error('Phantom task belongs to another workspace');
      return {handled:true,result:{id:p.id,kind:'card',status:'ready',contract:{goal:'Autenticación'}}};
    }
    if(method==='opencode.sessions')return {handled:true,result:{available:true,items:[{id:'ses_owned'}]}};
    return {handled:false};
  };
  let host=await createHost({dataDir,handleIntegration});
  t.after(async()=>{await host.close();fs.rmSync(root,{recursive:true,force:true});});
  const w=await host.invoke('workspace.open',{path:root});
  const {node,session}=await host.invoke('terminal.create',{workspaceId:w.id,shell:'/bin/sh'});
  const update=patch=>host.invoke('terminal.agent.update',{workspaceId:w.id,nodeId:node.id,patch});
  return {root,w,node,session,update,get host(){return host;},restart:async()=>{await host.close();host=await createHost({dataDir,handleIntegration});}};
}

test('terminal subagent reports store starts and ends and reject invalid operations and stale sessions',async t=>{
  const f=await fixture(t);
  const report=op=>f.host.invoke('terminal.agent.subagent',{sessionId:f.session.id,op});
  const entries=async()=>(await f.host.invoke('state.get')).workspaces[0].nodes.find(node=>node.id===f.node.id).data.subagents;
  assert.deepEqual(await report({op:'start',id:'t',type:'Explore',description:'Files',background:false}),{count:1});
  assert.equal((await entries())[0].id,'t');assert.equal((await entries())[0].type,'Explore');
  await assert.rejects(report({op:'reset',prompt:'secret'}));
  assert.equal((await entries()).length,1);
  assert.deepEqual(await report({op:'end',id:'t'}),{count:0});assert.deepEqual(await entries(),[]);
  await f.restart();await assert.rejects(report({op:'reset'}),/current live/);
});

test('identity validates workspace ownership, survives rename/restart and preserves reports through stale presentation saves',async t=>{
  const f=await fixture(t);
  await f.update({name:'Backend · Auth',cardId:'card-owned'});
  await assert.rejects(f.update({cardId:'foreign'}),/another workspace/);
  await assert.rejects(f.update({status:'completed'}),/Invalid agent status/);
  await assert.rejects(f.update({step:'invalid\nline'}),/single-line/);
  const stale=structuredClone((await f.host.invoke('state.get')).workspaces[0].nodes[0].data);
  await f.host.invoke('terminal.agent.report',{sessionId:f.session.id,patch:{step:'Validando tokens',status:'working'}});
  await f.host.invoke('node.update',{workspaceId:f.w.id,id:f.node.id,patch:{title:'Auth API',data:{...stale,fontSize:18}}});
  let context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});
  assert.equal(context.name,'Auth API');assert.equal(context.step,'Validando tokens');assert.equal(context.source,'agent');assert.equal(context.cardId,'card-owned');
  assert.equal((await f.host.invoke('terminal.list',{workspaceId:f.w.id}))[0].name,'Auth API');
  await f.restart();
  context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});
  assert.equal(context.name,'Auth API');assert.equal(context.cardTitle,'Autenticación');assert.equal(context.step,'Validando tokens');
  await assert.rejects(f.host.invoke('terminal.agent.report',{sessionId:f.session.id,patch:{step:'stale'}}),/current live/);
  await f.update({cardId:''});
  context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});assert.equal(context.step,'');assert.equal(context.status,'idle');
});

test('Claude-only policy: no new OpenCode session binding, but stored identity stays readable and can be cleared',async t=>{
  const f=await fixture(t);
  await assert.rejects(f.update({providerSessionId:'ses_owned'}),/Claude Code/);
  await assert.rejects(f.update({providerSessionId:'ses_foreign'}),/Claude Code/);
  // A historical record (provider opencode + session) still validates, so old state loads and reads.
  const legacy={cardId:'c',providerSessionId:'ses_1',provider:'opencode',step:'x',status:'review',source:'agent',updatedAt:'now'};
  assert.deepEqual(validateAgent(structuredClone(legacy)),legacy);
  const node=f.host.store.getWorkspace(f.w.id).nodes.find(n=>n.id===f.node.id);node.data.agent={...legacy};
  const context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});
  assert.equal(context.provider,'opencode');assert.equal(context.providerSessionId,'ses_1');
  await f.update({providerSessionId:''});
  assert.equal((await f.host.invoke('terminal.agent.context',{sessionId:f.session.id})).providerSessionId,'');
});

test('with OpenCode enabled a session of this workspace binds; a foreign one never does',async t=>{
  const f=await fixture(t);
  await f.host.invoke('providers.configure',{providers:{opencode:{enabled:true}}});
  await assert.rejects(f.update({providerSessionId:'ses_foreign'}),/no pertenece a este workspace/);
  await f.update({providerSessionId:'ses_owned'});
  let context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});
  assert.equal(context.providerSessionId,'ses_owned');assert.equal(context.provider,'opencode');
  await f.host.invoke('providers.configure',{providers:{opencode:{enabled:false}}});
  await assert.rejects(f.update({providerSessionId:'ses_owned'}),/Habilita OpenCode/);
  await f.update({providerSessionId:''});
  context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});assert.equal(context.providerSessionId,'');
});

test('linking a card names a default-titled terminal but never overrides a manual name',async t=>{
  const f=await fixture(t);
  const title=async()=>(await f.host.invoke('state.get')).workspaces[0].nodes.find(n=>n.id===f.node.id).title;
  await f.host.invoke('node.update',{workspaceId:f.w.id,id:f.node.id,patch:{title:'Terminal'}});
  await f.update({cardId:'card-owned'});
  assert.equal(await title(),'Autenticación');
  await f.update({cardId:''});
  assert.equal(await title(),'Autenticación');
  await f.host.invoke('node.update',{workspaceId:f.w.id,id:f.node.id,patch:{title:'Mi agente'}});
  await f.update({cardId:'card-owned'});
  assert.equal(await title(),'Mi agente');
  await f.update({cardId:'',name:'Terminal'});await f.update({cardId:'card-owned',name:'Explícito'});
  assert.equal(await title(),'Explícito');
});

test('binding a task with a multi-line goal stores a single-line card title',async t=>{
  const f=await fixture(t);
  const node=await f.update({cardId:'card-multiline'});
  assert.equal(node.data.agent.cardId,'card-multiline');
  assert.equal(node.data.agent.cardTitle,'Rediseñar los pulses. 1) Campo: ondas suaves 2) Bordes');
  assert.equal(node.title,'Rediseñar los pulses. 1) Campo: ondas suaves 2) Bordes');
  const [binding]=autoBindings([{id:'n',type:'terminal',data:{worktree:{path:'/wt'}}}],[{id:'t',kind:'task',status:'ready',location:{path:'/wt'},raw:{contract:{goal:`a\nb\t${'x'.repeat(600)}`}}}]);
  assert.ok(!/[\x00-\x1f\x7f]/.test(binding.cardTitle)&&binding.cardTitle.length<=512&&binding.cardTitle.startsWith('a b x'));
});

test('agent CLI and PTY injection report into the current terminal without mutating native card status',async t=>{
  const f=await fixture(t);await f.update({cardId:'card-owned'});
  await agentCLI(['report','Ejecutando checks','review'],{PHANTOM_TERMINAL_SESSION_ID:f.session.id,PHANTOM_WORKSPACE_SOCKET:f.host.socketPath});
  let context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});assert.equal(context.status,'review');assert.equal(context.source,'agent');
  await assert.rejects(f.host.invoke('terminal.agent.report',{sessionId:f.session.id,patch:{cardId:'foreign'}}),/only update/);
  await f.host.invoke('terminal.write',{sessionId:f.session.id,data:'"$PHANTOM_AGENT_NODE" "$PHANTOM_AGENT_CLI" report "Paso desde PTY" working\n'});
  const end=Date.now()+5000;
  while(Date.now()<end){context=await f.host.invoke('terminal.agent.context',{sessionId:f.session.id});if(context.step==='Paso desde PTY')break;await new Promise(r=>setTimeout(r,30));}
  assert.equal(context.step,'Paso desde PTY');assert.equal(context.status,'working');
  assert.equal((await f.host.invoke('phantom.detail',{workspaceId:f.w.id,topic:'tasks',id:'card-owned'})).status,'ready');
  await f.host.invoke('terminal.stop',{sessionId:f.session.id});
  while(f.host.terminals.get(f.session.id).status==='running')await new Promise(r=>setTimeout(r,30));
  const next=await f.host.invoke('terminal.create',{workspaceId:f.w.id,nodeId:f.node.id,shell:'/bin/sh'});
  await assert.rejects(f.host.invoke('terminal.agent.report',{sessionId:f.session.id,patch:{step:'old generation'}}),/current live/);
  assert.notEqual(next.session.id,f.session.id);assert.equal(next.node.data.agent.cardId,'card-owned');
});

test('OpenCode catalog scopes canonical folders/worktrees and handles missing runtime',async t=>{
  const root=fs.mkdtempSync('/tmp/opencode/phantom-catalog-');t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const tree=path.join(root,'tree');fs.mkdirSync(tree);
  const context={workspace:{id:'w',path:root},state:{settings:{}},execFile:async(file,args)=>{
    if(file==='git')return {stdout:`worktree ${root}\0\0worktree ${tree}\0\0`};
    assert.deepEqual(args,['session','list','--format','json','--max-count','1000']);
    return {stdout:JSON.stringify([{id:'ses_owned',title:'Main',directory:root},{id:'ses_tree',directory:tree},{id:'ses_foreign',directory:'/tmp'},{id:'--unsafe',directory:root}])};
  }};
  assert.deepEqual((await opencodeSessions({},context)).items.map(s=>s.id),['ses_owned','ses_tree']);
  context.execFile=async()=>{throw new Error('ENOENT');};
  const unavailable=await opencodeSessions({},context);assert.equal(unavailable.available,false);assert.deepEqual(unavailable.items,[]);
});

test('agent validation: selfRepairs es un entero 0..99',()=>{
  for(const ok of [0,2,99])assert.doesNotThrow(()=>validateAgent({selfRepairs:ok}));
  for(const bad of [-1,100,1.5,'1',null])assert.throws(()=>validateAgent({selfRepairs:bad}),/selfRepairs/);
});

test('agent validation accepts claude-code and opencode providers only',()=>{
  for(const provider of ['claude-code','opencode'])assert.equal(validateAgent({provider}).provider,provider);
  for(const provider of ['codex','','Claude-Code'])assert.throws(()=>validateAgent({provider}),/Unsupported agent provider/);
});

test('a never-linked terminal adopts the single open Phantom task on its own worktree',async t=>{
  const root=fs.realpathSync(fs.mkdtempSync('/tmp/opencode/phantom-autobind-')),dataDir=path.join(root,'state');
  const tree=name=>{const dir=path.join(root,name);fs.mkdirSync(dir);return dir;};
  const solo=tree('solo'),twice=tree('twice'),closed=tree('closed'),named=tree('named'),unlinked=tree('unlinked');
  const task=(id,home,goal,status='ready',kind='card')=>({id,kind,status,title:goal,location:{path:home},raw:{id,kind,status,contract:{goal,workspace:home}}});
  let items=[task('t-solo',solo,'Iconos del canvas'),task('t-a',twice,'Uno'),task('t-b',twice,'Dos','blocked','task'),task('t-done',closed,'Hecha','completed'),task('t-named',named,'Otra'),task('t-unlinked',unlinked,'Desvinculada')];
  const handleIntegration=async method=>method==='phantom.list'?{handled:true,result:{available:true,items}}:{handled:false};
  const host=await createHost({dataDir,handleIntegration});
  t.after(async()=>{await host.close();fs.rmSync(root,{recursive:true,force:true});});
  const w=await host.invoke('workspace.open',{path:root});
  const terminal=(home,title='Terminal',extra={})=>host.invoke('node.create',{workspaceId:w.id,type:'terminal',title,data:{worktree:{path:home,branch:'b',source:root,createdAt:new Date().toISOString()},...extra}});
  const ids={solo:(await terminal(solo)).id,twice:(await terminal(twice)).id,closed:(await terminal(closed)).id,named:(await terminal(named,'Mi agente',{agent:{step:'Leyendo',status:'working',source:'agent'}})).id,unlinked:(await terminal(unlinked,'Terminal',{agent:{cardId:'',cardTitle:''}})).id};
  const node=async key=>(await host.invoke('state.get')).workspaces[0].nodes.find(n=>n.id===ids[key]);
  await host.invoke('phantom.list',{workspaceId:w.id,topic:'tasks',query:'Iconos'});
  assert.equal((await node('solo')).data.agent,undefined,'a filtered catalog cannot prove uniqueness');
  await host.invoke('phantom.list',{workspaceId:w.id,topic:'tasks'});
  assert.equal((await node('solo')).title,'Iconos del canvas');assert.equal((await node('solo')).data.agent.cardId,'t-solo');
  assert.equal((await node('twice')).data.agent,undefined,'ambiguous worktree binds nothing');
  assert.equal((await node('closed')).data.agent,undefined,'closed tasks are not adopted');
  const keep=await node('named');assert.equal(keep.title,'Mi agente');assert.equal(keep.data.agent.cardId,'t-named');assert.equal(keep.data.agent.step,'Leyendo');assert.equal(keep.data.agent.status,'working');
  assert.equal((await node('unlinked')).data.agent.cardId,'','an explicit unlink is respected');
  items=[task('t-other',solo,'Nueva tarea')];await host.invoke('phantom.list',{workspaceId:w.id,topic:'tasks'});
  assert.equal((await node('solo')).data.agent.cardId,'t-solo','an existing link is never replaced');
});
