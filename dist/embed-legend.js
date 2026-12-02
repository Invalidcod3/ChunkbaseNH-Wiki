import {markerAssets} from './marker-assets.js';
import {kinds} from './engine/catalog.js';
import {resourceIcon} from './resource-icons.js';
export function embedLegendEntries(state,catalog){
  const dimension=catalog.find(d=>d.id===state.dim);
  const selected=new Set((state.poi||'').split(',').filter(Boolean));
  if(state.layer==='biome'){
    const options=dimension?.options.biome||[];
    const keys=new Set(options.filter(entry=>selected.has(entry.id)).flatMap(entry=>entry.keys||[entry.id]));
    return options.filter(entry=>!['vegetation','crop'].includes(entry.kind)&&(!selected.size||keys.has(entry.id)));
  }
  return (dimension?.options[state.layer]||[]).filter(entry=>!selected.size||selected.has(entry.id));
}

// Native details/summary keeps this small, keyboard accessible and independent of OreUI.
export function createEmbedLegend(root,assetUrl){
  let state,catalog,signature='',selectionSignature='';
  const list=root.querySelector('.map-legend');
  function render(){
    if(!state||!root.open)return;
    const next=JSON.stringify([state.dim,state.layer,state.poi,state.overworldGenerator]);
    if(next===signature)return;
    signature=next;
    list.replaceChildren();
    for(const entry of embedLegendEntries(state,catalog)){
      const row=document.createElement('li'),name=document.createElement('span');name.textContent=entry.label;row.title=entry.id;
      const asset=state.layer==='structure'?markerAssets[entry.id]:null;
      const src=asset?assetUrl(asset):state.layer==='ore'||state.layer==='fluid'?resourceIcon(state.dimension,state.mode,entry.id):null;
      const symbol=document.createElement(src?'img':'span');symbol.className='map-legend-symbol';symbol.setAttribute('aria-hidden','true');
      if(src){symbol.alt='';symbol.src=src;symbol.loading='lazy';}
      else symbol.style.backgroundColor=entry.color||kinds[entry.id]?.color||'#89959f';
      if(state.layer==='fluid'&&/^#[0-9a-f]{6}$/i.test(entry.color||'')){
        symbol.classList.add('map-legend-fluid');symbol.style.borderColor=entry.color;
      }
      row.append(symbol,name);list.append(row);
    }
    if(!list.childElementCount){const empty=document.createElement('li');empty.className='map-legend-empty';empty.textContent='暂无图例';list.append(empty);}
  }
  root.addEventListener('toggle',render);
  return {update(next,available){
    const selection=JSON.stringify([next.dim,next.layer,next.poi,next.overworldGenerator]);
    const changed=selection!==selectionSignature||catalog!==available;
    state=next;catalog=available;
    if(changed){
      selectionSignature=selection;signature='';
      const count=embedLegendEntries(state,catalog).length;
      root.open=count>0&&count<=3;
    }
    // Camera reports preserve the reader's manual expand/collapse choice.
    render();
  }};
}
