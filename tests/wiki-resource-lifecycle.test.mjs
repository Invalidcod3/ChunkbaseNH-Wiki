import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {wikiHarness} from './wiki-harness.mjs';

const frameSource=await readFile(new URL('../mediawiki/huiji/source-frame.js',import.meta.url),'utf8');
const flush=()=>new Promise(setImmediate);
function frameHarness(fetch){
  const timers=new Set(),integration={};
  vm.runInNewContext(frameSource,{mw:{chunkbaseNHIntegration:integration},fetch,AbortController,location:{origin:'https://wiki.example'},
    setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);}});
  return {integration,timers};
}
test('retry cancels old frame body and cannot overwrite a newer document',async()=>{
  const pending=[];
  const h=frameHarness(async(url,options)=>({ok:true,text:()=>new Promise(resolve=>pending.push({resolve,signal:options.signal}))}));
  const frame={isConnected:true},url=new URL('https://wiki.example/map?seed=0');
  const old=h.integration.loadFrame(frame,url);await flush();
  const fresh=h.integration.loadFrame(frame,url);await flush();
  assert.equal(pending[0].signal.aborted,true);
  pending[1].resolve('new</body>');await fresh;
  pending[0].resolve('old</body>');await old;
  assert.match(frame.srcdoc,/^new/);assert.equal(h.timers.size,0);
});
test('frame timeout covers stalled body after headers and reports a retryable error',async()=>{
  const h=frameHarness(async(url,{signal})=>({ok:true,text:()=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted'))))}));
  const frame={isConnected:true},pending=h.integration.loadFrame(frame,new URL('https://wiki.example/map'));
  await flush();for(const fn of h.timers)fn();
  await assert.rejects(pending,/加载超时/);assert.equal(frame.srcdoc,undefined);assert.equal(h.timers.size,0);
});
test('removing a loading frame aborts without an unhandled load failure',async()=>{
  const h=frameHarness((url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))));
  const frame={isConnected:true},pending=h.integration.loadFrame(frame,new URL('https://wiki.example/map'));
  h.integration.cancelFrame(frame);await pending;assert.equal(frame.srcdoc,undefined);assert.equal(h.timers.size,0);
});
test('resource deadline includes downloading body and cleans up timers on success',async()=>{
  const source=await readFile(new URL('../mediawiki/huiji/source-environment.js',import.meta.url),'utf8');
  const timers=new Set();let stalled=false;
  const context={AbortController,networkFetch:async(url,{signal})=>({ok:true,text:()=>stalled?new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('aborted')))):Promise.resolve('ok')}),
    setTimeout(fn){timers.add(fn);return fn;},clearTimeout(fn){timers.delete(fn);}};
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf('async function readResource'),source.indexOf('const manifest=await')),context);
  assert.equal(await context.readResource('asset','text'),'ok');assert.equal(timers.size,0);
  stalled=true;const pending=context.readResource('asset','text');await flush();for(const fn of timers)fn();
  await assert.rejects(pending,/加载超时/);assert.equal(timers.size,0);
});
test('cold offscreen release clears region history without clearing the displayed viewport',async()=>{
  const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  let closed=0,cleared=0,budgetCleared=0;
  const context={releaseTimer:1,clearTimeout(){},pool:{close(){closed++;}},budget:{clear(){budgetCleared++;}},markerCache:{clear(){cleared++;}},view:{resources:[{id:'oil'}]}};
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf('function releaseEngine()'),source.indexOf('function setVisible(')),context);
  context.releaseEngine();assert.equal(context.pool,null);assert.equal(closed,1);assert.equal(cleared,1);assert.equal(budgetCleared,1);assert.equal(context.view.resources.length,1);
});
test('Wiki removal remains safe after another gadget has already replaced map children',async()=>{
  const h=await wikiHarness(8,globalThis.crypto,{huiji:true}),item=h.add();h.near(item);
  const cancelled=[];h.mw.chunkbaseNHIntegration.cancelFrame=frame=>cancelled.push(frame);
  const frame=item.frame;item.node.replaceChildren();assert.doesNotThrow(()=>h.remove(item));assert.deepEqual(cancelled,[frame]);
});
