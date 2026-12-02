// Loaded before the anonymous Wiki entry point in the local release check.
let stage='waiting for the map result';
function report(result){return fetch('/result',{method:'POST',body:JSON.stringify(result)});}
const deadline=setTimeout(()=>report({error:stage+' timed out: '+document.querySelector('.chunkbasenh-status')?.textContent}),75000);
function query(worker,action,query){
  return new Promise((resolve,reject)=>{
    worker.onerror=event=>reject(Error(event.message));
    worker.onmessage=({data})=>{
      if(data.id!==1)return;
      if(data.error)reject(Error(data.error));else resolve(data.result);
    };
    worker.postMessage({id:1,epoch:0,action,query});
  });
}

async function nativeFrame(){
  stage='loading the Native biome link';
  const preview=document.createElement('iframe');
  preview.src='/native';preview.height='800';document.body.append(preview);
  preview.scrollIntoView();
  for(let attempt=0;attempt<200;attempt++){
    const frame=preview.contentDocument?.querySelector('.chunkbasenh-wiki-native iframe')?.contentWindow;
    const doc=frame?.document;
    if(doc?.querySelector('#biome-highlight')?.checked&&
      doc.querySelector('#overworld-generator').value==='rwg2-smooth'&&
      !doc.querySelector('#show-structures').checked)return frame;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw Error('Native link did not restore its generator and biome highlight');
}

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function verifyMapTools(frame){
  const doc=frame.document,canvas=doc.querySelector('#map-canvas'),menu=doc.querySelector('#map-context-menu');
  const rect=canvas.getBoundingClientRect(),open=()=>canvas.dispatchEvent(new frame.MouseEvent('contextmenu',{
    bubbles:true,cancelable:true,clientX:rect.left+rect.width/2,clientY:rect.top+rect.height/2,
  }));
  stage='Source OreUI marker menu';
  open();
  if(menu.hidden||menu.querySelector('[data-verification]').hidden||!menu.classList.contains('ore-frame'))throw Error('Portal menu unavailable');
  const rows=[...menu.querySelectorAll('[role="menuitem"]')];
  if(menu.querySelectorAll('[role="separator"]').length!==2 || rows.some(row=>{
    const style=frame.getComputedStyle(row);
    return row.classList.contains('ore-button')||style.borderTopWidth!=='0px'||style.boxShadow!=='none';
  }))throw Error('Expected borderless rows inside one OreUI frame');
  rows[0].dispatchEvent(new frame.KeyboardEvent('keydown',{bubbles:true,key:'ArrowDown'}));
  if(doc.activeElement!==rows[1])throw Error('Arrow key did not move to the next menu row');
  menu.querySelector('[data-action="verify"]').click();
  const panel=doc.querySelector('#verification-panel');
  for(let i=0;i<100 && !panel.querySelector('li');i++)await delay(100);
  const row=panel.querySelector('.verification-point');
  if(panel.hidden||!row?.textContent.includes('-11771, 64, 5377'))throw Error(panel.textContent);
  const icons=[...row.parentElement.querySelectorAll('.verification-icon')];
  if(icons.length!==2||icons.some(button=>!button.getAttribute('aria-label')||button.textContent.trim()||!button.querySelector('svg use')))
    throw Error('Expected two labeled icon-only copy actions for the candidate');
  const center=element=>{
    const rect=element.getBoundingClientRect();
    return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
  };
  const close=panel.querySelector('button.close');
  for(const button of [close,...icons]){
    const hit=center(button),glyph=center(button.querySelector('svg'));
    if(Math.abs(hit.x-glyph.x)>1||Math.abs(hit.y-glyph.y)>1)
      throw Error(button.title+' icon offset: '+(glyph.x-hit.x)+', '+(glyph.y-hit.y));
  }
  if(Math.abs(center(close).y-center(panel.querySelector('#verification-heading')).y)>1||
     Math.abs(center(close).x-center(icons[1]).x)>1)throw Error('Close button is misaligned in the header');
  if(frame.getComputedStyle(panel.querySelector('ol')).listStyleType!=='none'||[row,...icons].some(button=>{
    const style=frame.getComputedStyle(button);
    return style.borderTopWidth!=='0px'||style.boxShadow!=='none';
  }))throw Error('Expected plain result rows inside one frame');
  // Capture the production clipboard writes without replacing the user's clipboard.
  const copied=[],clipboard=frame.navigator.clipboard;
  const original=Object.getOwnPropertyDescriptor(clipboard,'writeText');
  Object.defineProperty(clipboard,'writeText',{configurable:true,value:async text=>{copied.push(text);}});
  try {
    for(const icon of icons)icon.click();
    if(copied[0]!=='-11771, 64, 5377'||copied[1]!=='/tp -11771 64 5377'||panel.hidden)
      throw Error('Incorrect verification clipboard output: '+JSON.stringify(copied));
  } finally {
    if(original)Object.defineProperty(clipboard,'writeText',original);
    else delete clipboard.writeText;
  }
  const panelRect=panel.getBoundingClientRect();
  if(panelRect.left<0||panelRect.right>frame.innerWidth+1||panelRect.bottom>frame.innerHeight+1)
    throw Error('Panel outside '+frame.innerWidth+'x'+frame.innerHeight+': '+JSON.stringify(panelRect));
  row.click();
  panel.querySelector('button.close').click();
  open();menu.querySelector('[data-action="freeze"]').click();
  canvas.dispatchEvent(new frame.KeyboardEvent('keydown',{bubbles:true,key:'F10',shiftKey:true}));
  if(menu.hidden||!menu.querySelector('[data-action="freeze"]').textContent.includes('恢复'))throw Error('Frozen menu inaccessible');
  menu.querySelector('[data-action="freeze"]').click();
}
async function verify(frame){
  await verifyMapTools(frame);
  const environment=await (await fetch('/environment.json')).json();
  for(const name of ['Source','Native']){
    const runtime=name==='Source'?frame:await nativeFrame();
    if(name==='Native'){
      stage='Native map keyboard menu';
      const doc=runtime.document,canvas=doc.querySelector('#map-canvas');
      canvas.dispatchEvent(new runtime.KeyboardEvent('keydown',{bubbles:true,key:'F10',shiftKey:true}));
      const menu=doc.querySelector('#map-context-menu');
      if(menu.hidden||!menu.querySelector('[data-action="verify"]').hidden)throw Error('Expected menu for empty biome layer');
      menu.dispatchEvent(new runtime.KeyboardEvent('keydown',{bubbles:true,key:'Escape'}));
      if(!menu.hidden)throw Error('Escape did not dismiss the Native menu');
    }
    const worker=runtime.__cbCreateWorker();
    try{
      stage=name+' Worker startup';
      await new Promise((resolve,reject)=>{
        worker.onerror=event=>reject(Error(event.message));
        worker.onmessage=({data})=>{if(data.type==='ready')resolve();};
      });
      stage=name+' calibrated Nether ore verification';
      const ore=await query(worker,'predictResources',{seed:'-768280173594230661',dimension:'nether',config:environment,
        mode:'ORES',verifyPoint:true,bounds:{minX:14088,maxX:14089,minZ:23208,maxZ:23209}});
      if(ore.basis!=='terrain'||ore.options[0]?.id!=='ore.mix.sulfur')throw Error('Ore ranking mismatch: '+JSON.stringify(ore));
      stage=name+' Twilight confirmed partial replay';
      const twilight=await query(worker,'predictResources',{seed:'3310148732949477122',dimension:'twilight',config:environment,
        mode:'ORES',verifyPoint:true,bounds:{minX:-24,maxX:-23,minZ:120,maxZ:121}});
      if(twilight?.basis!=='observedPartial'||twilight.options.map(m=>m.id).join(',')!=='ore.mix.tfgalena,ore.mix.olivine')
        throw Error('Lost the confirmed Twilight candidates');
      stage=name+' Alpha altar replay';
      const altar=await query(worker,'predictStructures',{seed:'2777967236474336022',dimension:'overworld',
        config:{...environment,overworldGenerator:'rwg-alpha'},verifyStructure:{kind:'THAUMCRAFT_ELDRITCH_ALTAR',subtype:''},
        bounds:{minX:49,maxX:50,minZ:-393,maxZ:-392}});
      if(altar.basis!=='altarMaze'||altar.options[0]!==null||altar.options[1]?.y!==116)throw Error('Altar replay mismatch: '+JSON.stringify(altar));
      for(const overworldGenerator of ['rwg2-smooth','rwg2-smooth-291']){
        const input={seed:'-47',dimension:'overworld',config:{...environment,overworldGenerator}};
        stage=name+' '+overworldGenerator+' spawn';
        const spawn=await query(worker,'predictSpawn',input);
        if(spawn.x!==145||spawn.z!==63)throw Error(name+' '+overworldGenerator+' spawn mismatch');
        stage=name+' '+overworldGenerator+' dungeons';
        const dungeons=await query(worker,'predictStructures',{...input,structureGroup:'dungeons',
          bounds:{minX:0,minZ:0,maxX:16,maxZ:16}});
        if(!Array.isArray(dungeons))throw Error(name+' '+overworldGenerator+' dungeon replay failed');
      }
      stage=name+' portal query';
      const markers=await query(worker,'predictStructures',{seed:'-47',dimension:'overworld',
        config:{...environment,overworldGenerator:'rwg2-smooth-291'},
        bounds:{minX:-11776,minZ:5376,maxX:-11760,maxZ:5392},excludedKinds:['VANILLA_SPAWNER_DUNGEON','WORLD_SPAWN']});
      if(!markers.some(m=>m.kind==='RWG2_UNLIT_TWILIGHT_PORTAL'&&m.x===-11771&&m.z===5377&&m.y===64)){
        throw Error(name+' known portal missing');
      }
    }finally{worker.terminate();}
  }
}

window.addEventListener('message',async function receive(event){
  const data=event.data;
  if(event.origin!==location.origin||event.source!==document.querySelector('.chunkbasenh-map iframe')?.contentWindow
    ||data?.channel!=='chunkbasenh-v1'||(!data.error&&data.type!=='result'))return;
  window.removeEventListener('message',receive);
  try{
    if(data.error||data.truncated||data.count!==1)throw Error(data.message||'Expected one portal on the map');
    await verify(event.source);
    await report({passed:true});
  }catch(error){
    await report({error:stage+': '+error.message});
  }finally{clearTimeout(deadline);}
});
