import {MarkerRegionCache} from '../dist/engine/marker-cache.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {excludedEmbedKinds} from '../dist/embed-options.js';

test('returning to a completed map preserves results without rescanning; pan, seed changes and interrupted scans still compute',async()=>{
  const source=await readFile(new URL('../dist/embed.js',import.meta.url),'utf8');
  let scans=0,fail=false;const notices=[];
  const context={markerCache:new MarkerRegionCache(),state:{seed:'0',dimension:'overworld',mode:'FLUID',poi:''},view:{markers:[],resources:[]},visible:true,disposed:false,completedViewport:null,
    AbortController,excludedEmbedKinds,invalidate(){context.controller?.abort();},matchesEmbedMarker:()=>true,markerTypeKey(){},kinds:{},request(){},
    collectResourceView:async()=>{scans++;if(fail)throw Error('CANCELLED');return {items:[{id:'oil'}],truncated:false};},
    status:message=>notices.push(message),send(){}};
  vm.createContext(context);vm.runInContext(source.slice(source.indexOf('async function refresh('),source.indexOf('function reportState(')),context);
  const bounds={minX:0,minZ:0,maxX:100,maxZ:100};
  await context.refresh(bounds);const retained=context.view.resources,count=notices.length;
  context.visible=false;await context.refresh(bounds);context.visible=true;await context.refresh({...bounds});
  assert.equal(scans,1);assert.equal(context.view.resources,retained);assert.equal(notices.length,count,'no progress overlay when returning to unchanged results');
  await context.refresh({...bounds,maxX:200});assert.equal(scans,2);
  context.state={...context.state,seed:'1'};await context.refresh({...bounds,maxX:200});assert.equal(scans,3);
  fail=true;await context.refresh(bounds);assert.equal(scans,4);assert.equal(context.completedViewport,null);
  fail=false;await context.refresh(bounds);assert.equal(scans,5,'an interrupted scan resumes instead of reusing incomplete results');
});
