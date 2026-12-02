import test from 'node:test';
import assert from 'node:assert/strict';
import {createNativeEngines} from '../dist/engine/lazy-native.js';
test('disabled GPU imports nothing; native fallback imports once and preserves exact results',async()=>{
  let natives=0,gpus=0;const engines=createNativeEngines({loadNative:async()=>{natives++;return {nativeProvider:{predictStructures:()=>[1,2]}};},loadGpu:async()=>{gpus++;throw Error('unused');}});
  engines.setLevel(0,1);assert.equal(natives,0);assert.equal(gpus,0);
  assert.deepEqual(await engines.run('predictStructures',{},{}),[1,2]);await engines.run('predictStructures',{},{});
  assert.equal(natives,1);assert.equal(gpus,0);
});
test('GPU loading never holds CPU queries and disabling during import wins',async()=>{
  let finish;const modes=[],statuses=[],gpu={setLevel(value){modes.push(value);this.onStatus(value?'idle':'off');}};
  const engines=createNativeEngines({loadNative:async()=>({nativeProvider:{predictStructures:()=>[42]}}),loadGpu:()=>new Promise(resolve=>finish=resolve),onStatus:s=>statuses.push(s)});
  engines.setLevel(3,1);assert.deepEqual(await engines.run('predictStructures',{},{}),[42]);engines.setLevel(0,2);
  finish({gpuCompute:gpu});await new Promise(setImmediate);assert.deepEqual(modes,[0]);assert.deepEqual(statuses.at(-1),{revision:2,state:'off'});
});
test('failed native import retries and aborted queries never invoke the engine',async()=>{
  let calls=0,runs=0;const engines=createNativeEngines({loadNative:async()=>{if(!calls++)throw Error('offline');return {nativeProvider:{predictStructures:()=>runs++}};}});
  await assert.rejects(engines.run('predictStructures',{},{}),/offline/);
  const abort=new AbortController();abort.abort();await assert.rejects(engines.run('predictStructures',{}, {signal:abort.signal}),/CANCELLED/);assert.equal(runs,0);
});
