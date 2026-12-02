import {biomeRegistry} from './engine/catalog.js';
import {createMapContextMenu,mapActionIcon} from './map-context-menu.js';
import {createVerificationPanel} from './verification-panel.js';

const actions = [
  ['verify','inspect','核查点位','Verify point'], ['copy','copy','复制坐标','Copy coordinates'],
  ['tp','terminal','复制 TP 指令','Copy TP command'], ['in','zoom-in','放大','Zoom in'],
  ['out','zoom-out','缩小','Zoom out'], ['origin','origin','回到原点','Go to origin'],
  ['reload','reload','重载地图','Reload map'], ['freeze','pause','冻结渲染','Freeze rendering'],
];

// Local symbols also work in the Wiki's srcdoc and the offline Native bundle.
const symbols = `<svg aria-hidden="true" width="0" height="0" style="position:absolute">
  <symbol id="map-action-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></symbol>
  <symbol id="map-action-terminal" viewBox="0 0 24 24"><rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="m6 9 3 3-3 3m6 0h5"/></symbol>
  <symbol id="map-action-inspect" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10l2 2 4-4"/></symbol>
  <symbol id="map-action-zoom-in" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6m-3-3v6"/></symbol>
  <symbol id="map-action-zoom-out" viewBox="0 0 24 24"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6M7 10h6"/></symbol>
  <symbol id="map-action-origin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/></symbol>
  <symbol id="map-action-reload" viewBox="0 0 24 24"><path d="M20 4v6h-6m6 0a8 8 0 1 0 .1 4"/></symbol>
  <symbol id="map-action-pause" viewBox="0 0 24 24"><rect x="5" y="4" width="4" height="16" rx="1"/><rect x="15" y="4" width="4" height="16" rx="1"/></symbol>
  <symbol id="map-action-resume" viewBox="0 0 24 24"><path d="m7 4 13 8-13 8z"/></symbol>
  <symbol id="map-action-close" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></symbol>
  <symbol id="map-action-absent" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="m6.5 17.5 11-11"/></symbol>
</svg>`;

export function createMapTools(view, {request,getWorld,getLanguage,markerName,markerIcon,biomeAt,copy,reload,hideDetail}) {
  const container=view.canvas.parentElement;
  container.insertAdjacentHTML('beforeend',symbols);
  const sprite=container.lastElementChild;
  const menu=document.createElement('div');
  menu.id='map-context-menu';menu.className='map-tools ore-frame';menu.hidden=true;
  menu.setAttribute('role','menu');menu.setAttribute('aria-labelledby','map-context-heading');
  menu.innerHTML='<header><img alt="" hidden><i class="ui-icon" aria-hidden="true"></i><strong id="map-context-heading"></strong></header>';
  const panel=document.createElement('section');
  panel.id='verification-panel';panel.className='map-tools ore-frame';panel.hidden=true;
  panel.setAttribute('aria-labelledby','verification-heading');
  panel.innerHTML='<header><strong id="verification-heading"></strong><button type="button" class="close verification-icon"></button></header><div class="verification-summary"><p class="verification-target"></p><p class="verification-status" role="status"></p></div><ol role="list"></ol>';
  panel.querySelector('button.close').append(mapActionIcon('close'));
  for(const [action,icon] of actions){
    if(action==='in'||action==='reload'){
      const divider=document.createElement('div');
      divider.setAttribute('role','separator');
      menu.append(divider);
    }
    const button=document.createElement('button');
    button.type='button';button.dataset.action=action;button.setAttribute('role','menuitem');
    if(action==='verify')button.dataset.verification='';
    button.append(mapActionIcon(icon),document.createElement('span'));
    menu.append(button);
  }
  container.append(menu,panel);
  const verification=createVerificationPanel(panel,view,{request,getWorld,getLanguage,markerName,markerIcon,copy});
  const context=createMapContextMenu(menu,view,{copy,reload,getLanguage,verify:marker=>{
    hideDetail();verification.open(marker);
  }});
  function open(clientX,clientY){
    const zh=getLanguage()==='zh',rect=view.canvas.getBoundingClientRect();
    const point=view.world(clientX-rect.left,clientY-rect.top);
    const marker=view.contextMarkerAt(point);
    const biome=!marker && biomeAt(point);
    for(const [action,,chinese,english] of actions)
      menu.querySelector('[data-action="'+action+'"] span').textContent=zh?chinese:english;
    panel.querySelector('header strong').textContent=zh?'核查结果':'Verification results';
    const name=marker?markerName(marker):biome?.[zh?'zh':'en'] || (zh?'地图坐标':'Map coordinates');
    hideDetail();
    const signal=context.open({clientX,clientY,point,marker,name,src:marker && markerIcon(marker),color:biome?.color});
    if(!marker && !biome && view.showBiomes && !view.frozen){
      const query={...getWorld(),x:Math.floor(point.x),z:Math.floor(point.z),width:1,height:1,step:1};
      request('sampleBiomes',query,{priority:0,signal}).then(samples=>{
        const entry=biomeRegistry.at(samples?.[0]);
        if(!signal.aborted && entry)context.updateBiome(entry[zh?'zh':'en'],entry.color);
      }).catch(()=>{}); // Keep the coordinates menu available while a pack is offline.
    }
  }
  return {open,position(){context.close();verification.position();},
    close(){context.close();verification.close({cancel:true});},
    reset(){context.close();verification.reset();},
    destroy(){context.destroy();verification.destroy();menu.remove();panel.remove();sprite.remove();}};
}
