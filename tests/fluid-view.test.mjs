import test from 'node:test';
import assert from 'node:assert/strict';
import {drawResources,hitResource,fluidChunkAt} from '../dist/resource-view.js';
import {MapView} from '../dist/map.js';
import {resourceMatches} from '../dist/engine/resources.js';

function fixture(filter={},scale=1){
  const deposit={id:'oil',name:'Oil',x:-128,z:0,color:'#123456',amounts:Array.from({length:64},(_,i)=>i)};
  const fills=[],outlines=[];
  const ctx={save(){},restore(){},beginPath(){},moveTo(){},lineTo(){},stroke(){},strokeText(){},fillText(){},
    fillRect(...rect){fills.push({color:this.fillStyle,rect});},strokeRect(...rect){outlines.push({color:this.strokeStyle,rect});}};
  const view={markerMode:'FLUID',resourceFilter:filter,scale,width:256,height:128,
    visibleResources:()=>resourceMatches(deposit,filter)?[deposit]:[],
    bounds:()=>({minX:-128,maxX:128,minZ:0,maxZ:128}),screen:(x,z)=>({x:(x+128)*scale,y:z*scale})};
  return {deposit,view,ctx,fills,outlines};
}

test('fluid POI-only filter draws the field and all chunks and allows selection',()=>{
  const {deposit,view,ctx,fills,outlines}=fixture({id:'oil'});
  drawResources(view,ctx);
  assert.equal(fills.length,66); // Background, field tint, and 64 chunks (including zero yield).
  assert.ok(outlines.some(item=>item.color==='#123456cc'));
  assert.equal(hitResource(view,{x:-120,z:8}),deposit);
  assert.equal(hitResource(view,{x:-8,z:120}),deposit);
  assert.equal(hitResource(view,{x:0,z:8}),null); // Field boundary is exclusive.
});

test('zoomed-out fluid fields stay visible before individual chunks are drawn',()=>{
  const {view,ctx,fills}=fixture({id:'oil'},0.25);
  drawResources(view,ctx);
  assert.deepEqual(fills.map(item=>item.color),['rgba(0,0,0,0.529)','#12345638']);
});

test('explicit yield threshold is shared by fluid coloring and selection',()=>{
  const {deposit,view,ctx,fills}=fixture({minimum:60});
  drawResources(view,ctx);
  assert.equal(fills.length,5); // Background and four qualifying chunks, without field tint.
  assert.equal(hitResource(view,{x:-8,z:40}),null); // 58 L/Op
  assert.equal(hitResource(view,{x:-8,z:72}),deposit); // 60 L/Op
  assert.ok(fills.every(item=>!item.color.includes('NaN')));
});

test('fluid POI mismatch and unattainable yield hide both drawing and selection',()=>{
  for(const filter of [{id:'water'},{minimum:64}]){
    const {view,ctx,fills}=fixture(filter);
    drawResources(view,ctx);
    assert.equal(fills.length,1);
    assert.equal(hitResource(view,{x:-8,z:120}),null);
  }
});

test('fluid picking highlights the clicked 16-block chunk rather than the field origin at every zoom',()=>{
  for(const scale of [0.25,1,2,4]){
    const {deposit,view,ctx,outlines}=fixture({},scale);
    const clicks=[];view.onSelect=(marker,point)=>clicks.push({marker,point});
    const point={x:-17.2,z:31.9};
    MapView.prototype.select.call(view,point);
    assert.equal(view.selected,deposit);
    assert.deepEqual(view.selectedResourcePoint,{x:-24,z:24,size:16,amount:49});
    drawResources(view,ctx);
    assert.deepEqual(outlines.at(-1),{color:'#f4d968',rect:[96*scale,16*scale,16*scale,16*scale]});
    assert.equal(clicks.at(-1).point,point);
    MapView.prototype.select.call(view,{x:0,z:31});
    assert.equal(view.selected,null);assert.equal(view.selectedResourcePoint,null);
    assert.equal(fluidChunkAt(deposit,{x:-128,z:0}).amount,0);
    assert.equal(fluidChunkAt(deposit,{x:-.01,z:127.99}).amount,63);
    assert.equal(fluidChunkAt(deposit,{x:-129,z:0}),null);
  }
});
