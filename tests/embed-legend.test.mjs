import test from 'node:test';
import assert from 'node:assert/strict';
import {createEmbedLegend} from '../dist/embed-legend.js';
import {Element} from './wiki-harness.mjs';
import {createEmbedCatalog} from '../dist/embed-options.js';
import {enrichFluidColors} from '../tools/huiji-source-graph.mjs';

test('fluid legend borders use the exact prediction palette and retain fluid textures',()=>{
  const registry={packs:[{dimensions:[{id:0,key:'overworld',zh:'主世界',resources:true,resourceModes:['FLUID'],resourceOptions:{FLUID:[{id:'gas_natural_gas',name:'Natural Gas'},{id:'oil',name:'Oil'}]}}]}]};
  const profile={dimensions:[{id:0,fluids:[{display:{id:'gas_natural_gas',color:'#00ffff'}},{display:{id:'oil',color:'#404040'}}]}]};
  enrichFluidColors(registry,profile);
  const catalog=createEmbedCatalog(registry.packs[0].dimensions,{});
  const root=new Element(),list=new Element();root.querySelector=()=>list;
  const previous=globalThis.document;globalThis.document={createElement:tag=>Object.assign(new Element(tag),{style:{}})};
  try{
    createEmbedLegend(root,()=>null).update({dim:0,dimension:'overworld',layer:'fluid',mode:'FLUID',poi:''},catalog);
    assert.equal(root.open,true);
    assert.deepEqual(list.children.map(row=>row.children[0].style.borderColor),['#00ffff','#404040']);
    assert.ok(list.children.every(row=>row.children[0].tag==='img'&&row.children[0].src.endsWith('.png')));
  }finally{globalThis.document=previous;}
});

test('legend defaults follow the number of visible kinds while camera reports retain manual choices',()=>{
  const root=new Element(),list=new Element();
  root.querySelector=()=>list;
  const catalog=[{id:0,options:{structure:['VILLAGE','MINESHAFT','STRONGHOLD','AE2_METEORITE'].map(id=>({id,label:id}))}}];
  const previous=globalThis.document;
  globalThis.document={createElement:tag=>Object.assign(new Element(tag),{style:{}})};
  try{
    const legend=createEmbedLegend(root,name=>`/assets/${name}.png`);
    const state={dim:0,layer:'structure',poi:'',overworldGenerator:'rwg2-smooth'};
    legend.update(state,catalog);
    assert.equal(root.open,false,'four kinds start collapsed');
    assert.equal(list.childElementCount,0);
    root.open=true;root.emit('toggle');
    legend.update({...state,x:256,z:-128,zoom:2},catalog);
    assert.equal(root.open,true,'panning and zooming do not close a manually opened legend');
    assert.equal(list.childElementCount,4);
    for(const poi of ['VILLAGE','VILLAGE,MINESHAFT','VILLAGE,MINESHAFT,STRONGHOLD']){
      legend.update({...state,poi},catalog);
      assert.equal(root.open,true);
      assert.equal(list.childElementCount,poi.split(',').length);
      root.open=false;root.emit('toggle');
      legend.update({...state,poi,x:512,zoom:4,grid:false},catalog);
      assert.equal(root.open,false,'camera and grid reports do not reopen a manually closed legend');
    }
    legend.update(state,catalog);
    assert.equal(root.open,false,'clearing the filter restores the four-kind default');
    legend.update({...state,poi:'VILLAGE'},catalog);
    assert.equal(root.open,true,'changing the filter recalculates the default');
    legend.update({...state,dim:-1},catalog);
    assert.equal(root.open,false,'an empty legend stays collapsed');
  }finally{globalThis.document=previous;}
});
