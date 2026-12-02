import {dimensions} from '../dist/engine/catalog.js';
import {MarkerRegionCache} from '../dist/engine/marker-cache.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {wikiHarness} from './wiki-harness.mjs';
import {WikiWorkBudget} from '../dist/wiki-work-budget.js';
import {createEmbedCatalog,embedControlCatalog} from '../dist/embed-options.js';

test('OOUI names the biome layer and keeps an article-pinned generator out of preferences',async()=>{
  const writes=[];
  const h=await wikiHarness(8,globalThis.crypto,{localStorage:{getItem:()=>null,setItem:(...args)=>writes.push(args)}});
  const item=h.add({worldgen:'rwg2',fixed:'worldgen'});
  h.near(item);h.message(item,{type:'ready'});
  await h.controls(item);
  h.message(item,{type:'catalog',catalog:[{id:0,label:'主世界',layers:['structure','biome'],options:{structure:[],biome:[]}}]});
  h.message(item,{type:'state',state:{...item.current,layer:'biome',overworldGenerator:'rwg2-smooth'}});
  assert.equal(item.layer.options.find(o=>o.data==='biome').label,'生物群系');
  assert.equal(item.generatorField.hidden,true);
  assert.deepEqual(writes,[]);
});

test('filter=true reveals a scoped POI selector and keeps all options after selection and retry',async()=>{
  const h=await wikiHarness(),item=h.add({fixed:'dim,layer,poi',poi:'ae2陨石,村庄',filter:'true'});
  h.near(item);h.message(item,{type:'ready'});
  const init=item.frame.contentWindow.messages.at(-1);
  assert.equal(init.filter,true);assert.equal(init.filterOptions.poi,'ae2陨石,村庄');
  const catalog=createEmbedCatalog([{id:0,key:'overworld',map:true,structures:true}],{});
  const controls=embedControlCatalog(init.options,catalog,init.fixed,init.filter,init.filterOptions);
  h.message(item,{type:'catalog',...controls});
  h.message(item,{type:'state',state:{...item.current,poi:controls.poiScope}});
  await h.controls(item);
  assert.ok(item.poi.$element);assert.equal(item.dim.$element,undefined);
  assert.deepEqual(Array.from(item.poi.options,p=>p.data),['AE2_METEORITE,VILLAGE','AE2_METEORITE','VILLAGE']);
  item.poi.setValue('VILLAGE');item.poi.emit('change');
  assert.equal(item.frame.contentWindow.messages.at(-1).options.poi,'VILLAGE');
  h.message(item,{type:'state',state:{...item.current,poi:'VILLAGE'}});
  h.mw.chunkbaseNH.retry(item);h.message(item,{type:'ready'});
  const retry=item.frame.contentWindow.messages.at(-1);
  assert.equal(retry.options.poi,'VILLAGE');assert.equal(retry.filterOptions.poi,'ae2陨石,村庄');
  h.message(item,{type:'catalog',...embedControlCatalog(retry.options,catalog,retry.fixed,retry.filter,retry.filterOptions)});
  assert.equal(item.poi.getValue(),'VILLAGE');
  item.poi.setValue(item.poi.options[0].data);item.poi.emit('change');
  assert.equal(item.frame.contentWindow.messages.at(-1).options.poi,'AE2_METEORITE,VILLAGE');
});

test('visible iframe starts before OOUI, late controls recover catalog/state and fixed controls stay absent',async()=>{
  const h=await wikiHarness(),item=h.add({fixed:'dim,layer,poi',poi:'AE2_METEORITE'});h.near(item);
  assert.ok(item.frame);assert.equal(item.controls,undefined);
  h.message(item,{type:'ready'});
  assert.equal(item.frame.contentWindow.messages.at(-1).type,'init');
  h.message(item,{type:'catalog',catalog:[{id:0,label:'主世界',layers:['structure'],options:{structure:[]}}]});
  h.message(item,{type:'state',state:{...item.current,seed:'9223372036854775807',x:123},url:'https://map.example/index.html?map=1&seed=9223372036854775807&x=123'});
  await h.controls(item);
  assert.equal(item.seed.getValue(),'9223372036854775807');assert.equal(item.apply.disabled,false);
  assert.equal(item.dim.$element,undefined);assert.equal(item.layer.$element,undefined);assert.equal(item.poi.$element,undefined);
  assert.equal(item.toolbar.childElementCount,1,'only seed remains in the header');
  assert.equal(item.node.querySelector('.chunkbasenh-footer').childElementCount,7,'coordinates, locate, copy, grid, refresh and generator stay available below');
  assert.equal(item.x.getValue(),'123');
  assert.ok(item.fullUrl.includes('9223372036854775807'));
});

test('layout controls auto-apply filters, retain grid, validate coordinates and keep fixed fields absent',async()=>{
  const h=await wikiHarness(),item=h.add();h.near(item);h.message(item,{type:'ready'});
  h.message(item,{type:'catalog',catalog:[{id:0,label:'主世界',layers:['structure','fluid'],options:{structure:[],fluid:[{id:'water',label:'水'}]}}]});
  await h.controls(item);
  const messages=item.frame.contentWindow.messages;
  item.grid.setSelected(true);item.grid.emit('change');assert.equal(messages.at(-1).type,'grid');assert.equal(messages.at(-1).visible,true);
  item.layer.setValue('fluid');item.layer.emit('change');assert.equal(messages.at(-1).type,'apply');assert.equal(messages.at(-1).options.layer,'fluid');assert.equal(messages.at(-1).options.grid,true);
  item.poi.setValue('water');item.poi.emit('change');assert.equal(messages.at(-1).options.poi,'water');
  item.reroll.emit('click');assert.notEqual(messages.at(-1).options.seed,'0');assert.doesNotThrow(()=>BigInt(messages.at(-1).options.seed));
  item.x.setValue('123');item.z.setValue('-456');item.x.emit('enter');assert.equal(messages.at(-1).type,'navigate');assert.equal(messages.at(-1).z,-456);
  const count=messages.length;item.x.setValue('');item.x.emit('enter');assert.equal(messages.length,count);assert.match(item.status.textContent,/整数/);
  item.x.setValue('30000000');item.x.emit('enter');assert.equal(messages.length,count);
  const fixed=h.add({fixed:'seed,dim,layer,poi'});h.near(fixed);h.mw.hook('chunkbasenh.mount').fire(fixed);
  assert.equal(fixed.seed.$element,undefined);assert.equal(fixed.toolbar.childElementCount,0);assert.equal(fixed.toolbar.hidden,true);
  assert.equal(fixed.node.querySelector('.chunkbasenh-footer').childElementCount,7,'locate, grid, refresh and generator remain with all parameters fixed');
});

for(const cores of [2,8])test(`work budget is FIFO across three visible maps on ${cores} cores`,async()=>{
  const h=await wikiHarness(cores),items=[h.add(),h.add(),h.add()],cap=cores===2?1:2;
  for(const item of items){h.near(item);h.message(item,{type:'ready'});h.message(item,{type:'work',id:1});}
  const grants=i=>i.frame.contentWindow.messages.filter(m=>m.type==='grant').length;
  assert.equal(items.reduce((n,i)=>n+grants(i),0),cap);
  h.message(items[0],{type:'releaseWork',id:1});
  if(cap===1)h.message(items[1],{type:'releaseWork',id:1});
  assert.equal(grants(items[2]),1,'later maps receive a turn without scrolling earlier maps away');
  assert.ok(items.every(i=>i.active),'display visibility does not consume a compute slot');
});

test('foreign messages cannot change state and leaving viewport releases queued work',async()=>{
  const h=await wikiHarness(2),a=h.add(),b=h.add();for(const i of [a,b]){h.near(i);h.message(i,{type:'ready'});}
  const seed=a.current.seed;h.message(a,{type:'state',state:{seed:'evil'}},'https://evil.example');assert.equal(a.current.seed,seed);
  h.message(a,{type:'work',id:1});h.message(b,{type:'work',id:2});h.near(a,false);
  assert.equal(b.frame.contentWindow.messages.at(-1).type,'grant');
  h.message(a,{type:'work',id:3});assert.equal(a.frame.contentWindow.messages.at(-1).type,'deny');
});

test('removed container can remount without stale controls or old iframe messages',async()=>{
  const h=await wikiHarness(),a=h.add();h.near(a);h.message(a,{type:'ready'});const oldFrame=a.frame;
  h.remove(a);assert.equal(h.mw.chunkbaseNH.instances.size,0);
  a.node.isConnected=true;const b=h.register(a.node);h.near(b);
  assert.notEqual(b,a);assert.notEqual(b.frame,oldFrame);assert.equal(b.node.querySelector('.chunkbasenh-footer').children.length,0);
  const seed=b.current.seed;h.events.message({source:oldFrame.contentWindow,origin:b.origin,data:{channel:'chunkbasenh-v1',type:'state',state:{seed:'old'}}});assert.equal(b.current.seed,seed);
});

test('budget cancellation releases both waiting and granted tasks',async()=>{
  const sent=[],budget=new WikiWorkBudget((type,payload)=>sent.push({type,...payload}));budget.enabled=true;
  const abort=new AbortController(),waiting=budget.acquire(abort.signal);abort.abort();await assert.rejects(waiting,/CANCELLED/);
  assert.deepEqual(sent.map(m=>m.type),['work','releaseWork']);
  const granted=budget.acquire();budget.receive('grant',2);const release=await granted;release();assert.equal(budget.pending.size,0);
  const denied=budget.acquire();budget.receive('deny',3);await assert.rejects(denied,/CANCELLED/);
});

test('persisted pagehide suspends and pageshow rebuilds instead of permanently disposing',async()=>{
  let source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  source=source.replace(/^import .*;\r?\n/gm,'').replaceAll('import.meta.url',"'https://map.example/embed.js'");
  const handlers={},calls=[];
  const context={dimensions,structuredClone,MarkerRegionCache,URL,URLSearchParams,location:{search:'?parentOrigin=https://wiki.example'},parent:{postMessage(){}},self:{},
    document:{getElementById:()=>({}),addEventListener(){}},window:{addEventListener:(n,fn)=>handlers[n]=fn},clearTimeout(){},WikiWorkBudget,
    createEmbedLegend:()=>({update(){}}),mapLink:()=>'',readParallelism:()=>2,ComputePool:class{setParallelism(n){calls.push(n);}setPaused(value){calls.push(value?'pause':'resume');}close(){calls.push('close');}}};
  vm.runInNewContext(source+"\nstate={};view={setSuspended(v){calls.push(v?'suspend':'show');}};pool=new ComputePool();globalThis.isDisposed=()=>disposed;",{...context,calls});
  handlers.pagehide({persisted:true});handlers.pageshow({persisted:true});
  assert.deepEqual(calls,['suspend','pause','close',2,'resume','show']);
});

test('embedded controls zoom, navigate, toggle grid and reject untrusted coordinates',async()=>{
  let source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  source=source.replace(/^import .*;\r?\n/gm,'').replaceAll('import.meta.url',"'https://map.example/embed.js'");
  const handlers={},elements=new Map(),calls=[],messages=[],parent={postMessage:data=>messages.push(data)};
  const context={dimensions,structuredClone,MarkerRegionCache,URL,URLSearchParams,Number,location:{search:'?parentOrigin=https://wiki.example'},parent,self:{},WikiWorkBudget,
    document:{getElementById:id=>{if(!elements.has(id))elements.set(id,{});return elements.get(id);},addEventListener(){}},
    window:{addEventListener:(n,fn)=>handlers[n]=fn},createEmbedLegend:()=>({update(){}}),mapLink:()=>'',clearTimeout(){},calls};
  vm.runInNewContext(source+"\ninitialized=true;state={};view={x:0,z:0,level:0,goto(x,z){this.x=x;this.z=z;calls.push(['goto',x,z]);},zoom(n){calls.push(['zoom',n]);}};",context);
  const send=data=>handlers.message({source:parent,origin:'https://wiki.example',data:{channel:'chunkbasenh-v1',...data}});
  elements.get('zoom-in').onclick();elements.get('zoom-out').onclick();elements.get('home').onclick();
  assert.deepEqual(calls.map(c=>Array.from(c)),[['zoom',-1],['zoom',1],['goto',0,0]]);
  send({type:'grid',visible:true});assert.equal(messages.at(-1).state.grid,true);
  send({type:'navigate',x:512,z:-256});assert.equal(messages.at(-1).state.x,512);assert.equal(messages.at(-1).state.grid,true);
  const count=calls.length;send({type:'navigate',x:30000000,z:0});assert.equal(calls.length,count);assert.equal(messages.at(-1).error,true);
  handlers.message({source:parent,origin:'https://evil.example',data:{channel:'chunkbasenh-v1',type:'navigate',x:1,z:1}});assert.equal(calls.length,count);
});

test('random initialization uses 64 bits, preserves explicit zero and keeps seed on retry and resume',async()=>{
  let draws=0;const words=[[0x7fffffff,0xffffffff],[0x80000000,0],[0,42]];
  const h=await wikiHarness(8,{getRandomValues(buffer){buffer.set(words[draws++]);return buffer;}});
  const first=h.add(),second=h.add(),fixed=h.add({seed:'0',fixed:'seed'});
  assert.equal(first.current.seed,'9223372036854775807');assert.equal(second.current.seed,'-9223372036854775808');assert.equal(fixed.current.seed,'0');assert.equal(draws,2);
  h.near(first);h.message(first,{type:'ready'});assert.equal(first.frame.contentWindow.messages.at(-1).options.seed,'9223372036854775807');
  h.near(first,false);h.near(first);h.mw.chunkbaseNH.retry(first);h.message(first,{type:'ready'});
  assert.equal(first.frame.contentWindow.messages.at(-1).options.seed,'9223372036854775807');assert.equal(draws,2);
  assert.equal(h.mw.chunkbaseNH.randomSeed('42'),'43','reroll cannot repeat its previous seed');
});
