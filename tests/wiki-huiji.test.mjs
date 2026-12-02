import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {wikiHarness,Element} from './wiki-harness.mjs';
import {buildHuiji,validateEmbedUrl} from '../tools/build-huiji.mjs';
import {createEmbedCatalog,embedControlCatalog} from '../dist/embed-options.js';

const harness=()=>wikiHarness(8,globalThis.crypto,{huiji:true});

test('OreUI synchronizes catalog, rollback and mode state without duplicate map requests',async()=>{
  const calls=[];
  const h=await wikiHarness(8,globalThis.crypto,{huiji:true,oreUI:{init:node=>calls.push(node)}});
  const item=h.add();ready(h,item);await h.controls(item);
  const ui=item.ui,messages=item.frame.contentWindow.messages;
  const before=calls.length,requests=messages.length;
  ui.seed.value='123456';
  for(let x=1;x<=20;x++)h.message(item,{type:'state',state:{...item.current,x}});
  assert.equal(calls.length,before,'camera movement does not reinitialize controls');
  assert.equal(ui.seed.value,'123456','the library must preserve the unsubmitted seed draft');
  assert.equal(messages.length,requests,'display updates do not dispatch business changes');
  ui.overworldGenerator.value='rwg-alpha';ui.overworldGenerator.emit('change');
  h.message(item,{type:'state',state:{...item.current,seed:'123456',overworldGenerator:'rwg-alpha'}});
  assert.equal(calls.length,before+1);
  assert.equal(messages.filter(m=>m.type==='apply').length,1);
  ui.overworldGenerator.value='rwg2-smooth';ui.overworldGenerator.emit('change');
  h.message(item,{type:'status',error:true,message:'rejected'});
  assert.equal(ui.overworldGenerator.value,'rwg-alpha');
  assert.equal(calls.length,before+2,'a rejected user choice refreshes the displayed library selection');
  assert.equal(messages.filter(m=>m.type==='apply').length,2);
});

test('bottom generator selector keeps coordinates, applies mode, and rolls back rejected changes',async()=>{
  const h=await harness(),item=h.add();h.near(item);h.message(item,{type:'ready'});
  h.message(item,{type:'catalog',catalog:[{id:0,label:'主世界',layers:['structure'],options:{structure:[{id:'VILLAGE',label:'村庄'}]}}]});
  h.message(item,{type:'state',state:{...item.current,x:123,z:-456,zoom:2,overworldGenerator:'rwg2-smooth'}});
  await h.controls(item);
  const ui=item.ui;
  assert.equal(ui.overworldGenerator.value,'rwg2-smooth');
  assert.equal(item.node.querySelector('.chunkbasenh-secondary').querySelector('.chunkbasenh-generator-field'),ui.generatorField);
  ui.overworldGenerator.value='rwg-alpha';ui.overworldGenerator.emit('change');
  const applied=item.frame.contentWindow.messages.at(-1).options;
  assert.equal(applied.overworldGenerator,'rwg-alpha');
  assert.deepEqual([applied.x,applied.z,applied.zoom],[123,-456,2]);
  h.message(item,{type:'status',message:'该维度和图层没有 POI',error:true});
  assert.equal(ui.overworldGenerator.value,'rwg2-smooth');
  h.message(item,{type:'state',state:{...item.current,overworldGenerator:'rwg-alpha'}});
  assert.equal(ui.overworldGenerator.value,'rwg-alpha');
});
test('connected offscreen maps do not report a connection timeout while rendering is paused',async()=>{
  const h=await harness(),connected=h.add(),failed=h.add();
  h.near(connected);h.message(connected,{type:'ready'});
  h.message(connected,{type:'catalog',catalog:{}});h.near(connected,false);
  h.near(failed);h.runTimers();
  assert.doesNotMatch(connected.status.textContent,/超时/);
  assert.match(failed.status.textContent,/超时/);
});
const catalog=createEmbedCatalog([{id:0,key:'overworld',zh:'主世界',map:true,structures:true}],{});
function ready(h,item){h.near(item);h.message(item,{type:'ready'});const c=embedControlCatalog(item.current,catalog,[...item.fixed],item.filter,item.initial);h.message(item,{type:'catalog',...c});h.message(item,{type:'state',state:{...item.current,dim:0,poi:c.poiScope||item.current.poi}});}

test('Huiji markup cannot override hosting; blank values stay editable and explicit zero remains fixed',async()=>{
  const h=await harness(),a=h.add({embedUrl:'https://untrusted.example/embed.html'}),b=h.add({seed:'0',dim:'0'});
  assert.equal(a.url,'https://map.example/v/abc123/embed.html');assert.equal(a.fixed.size,0);
  assert.equal(b.current.seed,'0');assert.deepEqual([...b.fixed],['dim','seed']);
  assert.doesNotThrow(()=>BigInt(a.current.seed));
  h.near(a);assert.equal(new URL(a.frame.src).searchParams.get('theme'),'dark');
});
test('invalid template parameters do not start a frame or corrupt later corrected defaults',async()=>{
  const h=await harness(),node=new Element();node.dataset={zoom:'100'};
  assert.equal(h.register(node),undefined);assert.match(node.textContent,/zoom/);assert.equal(node.dataset.seed,undefined);
  node.dataset.zoom='1';const item=h.register(node);assert.ok(item);assert.equal(item.fixed.size,0);
  for(const data of [{seed:'9223372036854775808'},{seed:'1e4'},{filter:'yes'},{x:'30000000'},{dim:'x'}])assert.equal(h.add(data),undefined);
});
test('native scoped controls retain full POI scope, seed drafts, coordinates and retry state',async()=>{
  const h=await harness(),item=h.add({dim:'0',layer:'structure',poi:'AE2_METEORITE,VILLAGE',filter:'true'});
  ready(h,item);await h.controls(item);
  assert.equal(item.ui.dim,undefined);assert.equal(item.ui.layer,undefined);
  assert.deepEqual(item.ui.poi.children.map(n=>n.value),['AE2_METEORITE,VILLAGE','AE2_METEORITE','VILLAGE']);
  item.ui.poi.value='VILLAGE';item.ui.poi.emit('change');assert.equal(item.frame.contentWindow.messages.at(-1).options.poi,'VILLAGE');
  item.ui.seed.value='9223372036854775807';h.message(item,{type:'state',state:{...item.current,x:12}});
  assert.equal(item.ui.seed.value,'9223372036854775807');item.ui.seed.emit('keydown',{key:'Enter'});
  assert.equal(item.frame.contentWindow.messages.at(-1).options.seed,'9223372036854775807');
  item.ui.x.value='-123';item.ui.z.value='456';item.ui.x.emit('keydown',{key:'Enter'});
  assert.equal(item.frame.contentWindow.messages.at(-1).x,-123);
  assert.equal(item.ui.grid.getAttribute('aria-pressed'),'true');
  item.ui.grid.emit('click');assert.equal(item.frame.contentWindow.messages.at(-1).visible,false);
  assert.equal(item.ui.grid.getAttribute('aria-pressed'),'false');
  item.ui.grid.emit('click');assert.equal(item.frame.contentWindow.messages.at(-1).visible,true);
  h.mw.chunkbaseNH.retry(item);h.message(item,{type:'ready'});
  assert.equal(item.frame.contentWindow.messages.at(-1).filterOptions.poi,'AE2_METEORITE,VILLAGE');
});

test('worldgen overrides reader preference, survives retry and hides the selector outside the overworld',async()=>{
  const saved=[];
  const h=await wikiHarness(8,globalThis.crypto,{huiji:true,localStorage:{getItem:()=> 'rwg-alpha',setItem:(key,value)=>saved.push(value)}});
  for(const [worldgen,mode] of [['rwg2','rwg2-smooth'],['rwg','rwg-alpha']]){
    const item=h.add({worldgen});ready(h,item);await h.controls(item);
    assert.equal(item.current.overworldGenerator,mode);assert.equal(item.ui.generatorField.hidden,true);
    assert.ok(item.fixed.has('worldgen'));assert.equal(item.current.grid,true);
    item.ui.seed.value='42';item.ui.seed.emit('keydown',{key:'Enter'});
    assert.equal(item.frame.contentWindow.messages.at(-1).options.worldgen,worldgen);
    h.mw.chunkbaseNH.retry(item);h.message(item,{type:'ready'});
    assert.equal(item.frame.contentWindow.messages.at(-1).filterOptions.worldgen,worldgen);
  }
  assert.equal(saved.length,0,'fixed article modes do not overwrite the reader preference');
  const item=h.add();ready(h,item);await h.controls(item);
  assert.equal(item.ui.overworldGenerator.value,'rwg-alpha');assert.equal(item.ui.generatorField.hidden,false);
  for(const dim of [-1,1,7]){h.message(item,{type:'state',state:{...item.current,dim}});assert.equal(item.ui.generatorField.hidden,true);}
  h.message(item,{type:'state',state:{...item.current,dim:0}});assert.equal(item.ui.generatorField.hidden,false);
  assert.equal(item.node.querySelector('.chunkbasenh-locate'),null);
  assert.equal(item.node.querySelector('.chunkbasenh-coordinate-label').textContent,'中心坐标');
  assert.equal(h.add({worldgen:'invalid'}),undefined);
});
test('native controls initialize once and rebuild cleanly when the same DOM node returns',async()=>{
  const h=await harness(),item=h.add();ready(h,item);await h.controls(item);
  const toolbar=item.node.querySelector('.chunkbasenh-toolbar'),count=toolbar.childElementCount;
  h.register(item.node);await h.controls(item);assert.equal(toolbar.childElementCount,count);
  h.remove(item);item.node.isConnected=true;const restored=h.register(item.node);ready(h,restored);await h.controls(restored);
  assert.equal(toolbar.childElementCount,count);assert.notEqual(restored.ui,item.ui);
  assert.equal(item.node.children.filter(n=>n.className.split(' ').includes('chunkbasenh-heading')).length,1);
});

test('heading shows dimension and layer with icons on separate rows and retains the final footer link',async()=>{
  const h=await harness(),item=h.add();ready(h,item);await h.controls(item);
  assert.equal(item.ui.context.hidden,false);
  assert.equal(item.ui.context.children.length,2);
  assert.equal(item.ui.dimensionContextName.textContent,'主世界');
  assert.match(item.ui.dimensionContextIcon.src,/dimension-Ow\.png$/);
  h.message(item,{type:'state',state:{...item.current,seed:'-3098799329989443754',dim:0,layer:'structure',poi:'VILLAGE,MINESHAFT',x:-376,z:-872,zoom:2,overworldGenerator:'rwg-alpha'}});
  assert.equal(item.ui.context.hidden,false);assert.equal(item.ui.layerContextName.textContent,'结构');
  assert.match(item.ui.layerContextIcon.className,/chunkbasenh-layer-structure/);
  const footer=item.node.querySelector('.chunkbasenh-footer'),fullMap=footer.querySelector('.chunkbasenh-full-map');
  assert.equal(footer.children.at(-1),fullMap);
  assert.equal(fullMap.querySelector('a').href,'https://chunkbasenh.beyomoes.com/');
  assert.equal(fullMap.querySelector('span').textContent,'如需要更完整的种子地图体验，请前往 ');
  h.message(item,{type:'state',state:{...item.current,poi:'',x:512}});
  assert.equal(item.ui.context.hidden,false);
  assert.equal(footer.children.at(-1),fullMap);
});

test('coords sets the initial centre without fixing navigation, and copies use tp-ready coordinates',async()=>{
  const copied=[];
  const h=await wikiHarness(8,globalThis.crypto,{huiji:true,clipboard:{writeText:async text=>copied.push(text)}});
  const item=h.add({coords:' 271, -311 ',x:'1',z:'2'});ready(h,item);await h.controls(item);
  assert.deepEqual([item.current.x,item.current.z].map(Number),[271,-311]);
  assert.equal(item.fixed.has('coords'),false);
  assert.equal(item.ui.x.value,'271');assert.equal(item.ui.z.value,'-311');
  item.node.querySelector('.chunkbasenh-copy').emit('click');await Promise.resolve();
  assert.equal(copied.at(-1),'271 ~ -311');
  item.ui.x.value='-32';item.ui.z.value='48';item.ui.x.emit('keydown',{key:'Enter'});
  assert.deepEqual([item.frame.contentWindow.messages.at(-1).x,item.frame.contentWindow.messages.at(-1).z],[-32,48]);
  h.message(item,{type:'state',state:{...item.current,x:-32,z:48}});
  h.mw.chunkbaseNH.retry(item);h.message(item,{type:'ready'});
  assert.deepEqual([item.frame.contentWindow.messages.at(-1).options.x,item.frame.contentWindow.messages.at(-1).options.z],[-32,48]);
  for(const coords of ['1','1,','1,2,3','1.5,2','1e2,3','30000000,0'])assert.equal(h.add({coords}),undefined,coords);
  assert.deepEqual([h.add({coords:'0，0',x:'1',z:'2'}).current.x,h.add({coords:'',x:'1',z:'2'}).current.z].map(Number),[0,2]);
});

test('generation mode moves to the top when filter, dimension and layer are fixed',async()=>{
  const h=await harness();
  for(const worldgen of ['', 'rwg2']){
    const item=h.add({seed:'0',dim:'0',layer:'structure',poi:'VILLAGE',worldgen});
    ready(h,item);await h.controls(item);
    const toolbar=item.node.querySelector('.chunkbasenh-toolbar');
    assert.equal(toolbar.querySelector('.chunkbasenh-generator-field'),item.ui.generatorField);
    assert.equal(item.ui.secondary.hidden,true);
    assert.equal(toolbar.hidden,!!worldgen,'an entirely hidden top toolbar must not leave an empty row');
    assert.equal(item.node.querySelector('.chunkbasenh-footer').children.at(-1).className,'chunkbasenh-full-map');
    if(!worldgen){
      h.message(item,{type:'state',state:{...item.current,dim:-1}});
      assert.equal(toolbar.hidden,true);
      h.message(item,{type:'state',state:{...item.current,dim:0}});
      assert.equal(toolbar.hidden,false);
    }
  }
  const scoped=h.add({dim:'0',layer:'structure',poi:'VILLAGE',filter:'true'});
  ready(h,scoped);await h.controls(scoped);
  assert.equal(scoped.ui.generatorAtTop,false,'a reader-editable article filter retains the lower mode selector');
});

test('camera reports retain dropdown nodes and do not interrupt a pending selection',async()=>{
  const h=await harness(),item=h.add();ready(h,item);await h.controls(item);
  const layerOptions=[...item.ui.layer.children],poiOptions=[...item.ui.poi.children];
  for(let x=1;x<=50;x++)h.message(item,{type:'state',state:{...item.current,x}});
  assert.ok(item.ui.layer.children.every((node,index)=>node===layerOptions[index]));
  assert.ok(item.ui.poi.children.every((node,index)=>node===poiOptions[index]));
});

test('a stale idle callback cannot mount controls into a replacement map',async()=>{
  const h=await harness(),old=h.add();h.near(old);h.remove(old);
  old.node.isConnected=true;const current=h.register(old.node);ready(h,current);await h.controls(current);
  assert.equal(old.ui,undefined);
  assert.equal(current.node.querySelector('.chunkbasenh-toolbar').children.length,5);
});

test('Enter followed by blur or a button does not send duplicate compute requests',async()=>{
  const h=await harness(),item=h.add();ready(h,item);await h.controls(item);
  const messages=item.frame.contentWindow.messages;
  item.ui.seed.value='123';item.ui.seed.emit('keydown',{key:'Enter'});item.ui.seed.emit('blur');
  assert.equal(messages.filter(m=>m.type==='apply').length,1);
  item.ui.x.value='456';item.ui.x.emit('keydown',{key:'Enter'});item.ui.x.emit('blur');
  assert.equal(messages.filter(m=>m.type==='navigate').length,1);
  h.message(item,{type:'state',state:{...item.current,seed:'123',x:456,grid:false}});
  item.ui.seed.emit('blur');item.ui.x.emit('blur');
  assert.equal(messages.filter(m=>m.type==='apply').length,1);
  assert.equal(messages.filter(m=>m.type==='navigate').length,1);
  h.message(item,{type:'state',state:{...item.current,x:789}});
  item.ui.x.value='456';item.ui.x.emit('keydown',{key:'Enter'});
  assert.equal(messages.filter(m=>m.type==='navigate').length,2,'the same destination still works after dragging away');
  h.message(item,{type:'status',error:true,message:'temporary failure'});
  item.ui.x.emit('keydown',{key:'Enter'});
  assert.equal(messages.filter(m=>m.type==='navigate').length,3,'failed requests remain retryable');
});
test('deployment package pins HTTPS release, maps only new pages, and produces a classic script',async()=>{
  for(const value of ['http://public.example/v/abc/embed.html','https://x/embed.html','https://u:p@x/v/abc/embed.html','https://x/v/abc/embed.html?q=1'])assert.throws(()=>validateEmbedUrl(value));
  const out=await mkdtemp(path.join(os.tmpdir(),'chunkbasenh-huiji-'));
  const manifest=await buildHuiji('https://map.example/v/abc123/embed.html',{out});assert.equal(manifest.localOnly,false);
  const script=await readFile(path.join(out,'Gadget-ChunkbaseNH.js'),'utf8');new vm.Script(script);
  const css=await readFile(path.join(out,'Gadget-ChunkbaseNH.css'),'utf8');
  assert.ok(css.includes('data:image/svg+xml;base64,'));
  assert.doesNotMatch(css,/__CHUNKBASENH_/);
  assert.doesNotMatch(script,/\?\.|=>|\b(?:const|let)\s|\bimport\s/);
  const definition=JSON.parse(await readFile(path.join(out,'Gadget_definition-ChunkbaseNH.json'),'utf8'));
  assert.equal(definition.settings.default,false);assert.ok(definition.module.dependencies.includes('ext.gadget.AsyncRequester'));
  assert.ok(definition.module.dependencies.includes('ext.gadget.OreUI'));
  assert.doesNotMatch(script,/function syncSelectControl|Copyright 2026 Katorly Lab/,'OreUI stays an external library');
  assert.doesNotMatch(await readFile(path.join(out,'Template-ChunkbaseNH.wikitext'),'utf8'),/#chunkbasenh:|<iframe|<script/);
});

test('unsupported browsers show a useful fallback before initializing any maps',async()=>{
  const out=await mkdtemp(path.join(os.tmpdir(),'chunkbasenh-huiji-compat-'));
  await buildHuiji('https://map.example/v/abc123/embed.html',{out});
  const script=await readFile(path.join(out,'Gadget-ChunkbaseNH.js'),'utf8');
  const required=['BigInt','structuredClone','IntersectionObserver','ResizeObserver','MutationObserver','Worker','AbortController','Map','Set','Promise','URL','URLSearchParams','crypto','replaceChildren'];
  for(const missing of required){
    const nodes=[new Element()],hooks=[],readyCallbacks=[];
    const selection={find(){return this;},addBack(){return this;},each(fn){nodes.forEach(node=>fn.call(node));}};
    const context={document:{},Element:function(){},mw:{hook:()=>({add:fn=>hooks.push(fn)})},$:value=>typeof value==='function'?readyCallbacks.push(value):selection};
    for(const name of required)context[name]=function(){throw Error('must not initialize runtime');};
    context.crypto={getRandomValues(){}};context.Element.prototype.replaceChildren=function(){};
    if(missing==='replaceChildren')delete context.Element.prototype.replaceChildren;
    else context[missing]=undefined;
    context.window=context;
    vm.runInNewContext(script,context);
    assert.equal(context.mw.chunkbaseNH,undefined,missing);
    readyCallbacks.forEach(fn=>fn());
    assert.match(nodes[0].textContent,/请更新浏览器/,missing);
    nodes.push(new Element());hooks.forEach(fn=>fn(selection));
    assert.match(nodes[1].textContent,/请更新浏览器/,missing+' dynamic content');
  }
});
