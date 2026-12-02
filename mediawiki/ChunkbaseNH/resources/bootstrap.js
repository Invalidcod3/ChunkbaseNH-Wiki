(function () {
  'use strict';
  var integration=mw.chunkbaseNHIntegration||{};
  var instances=new Map(),channel='chunkbasenh-v1',limit=navigator.hardwareConcurrency<=4?1:2;
  var jobs=[],running=new Set(),warm=null;
  function randomSeed(previous){
    var words=crypto.getRandomValues(new Uint32Array(2));
    var value=BigInt.asIntN(64,(BigInt(words[0])<<BigInt(32))|BigInt(words[1])).toString();
    return value===previous?BigInt.asIntN(64,BigInt(value)+BigInt(1)).toString():value;
  }
  function send(item,type,payload){if(item.ready&&item.frame)item.frame.contentWindow.postMessage(Object.assign({channel:channel,type:type},payload||{}),item.origin);}
  function publish(item,data){
    if(data.type==='catalog'){item.catalog=data.catalog;item.poiScope=data.poiScope||'';}
    if(data.type==='state'){item.current=data.state;if(data.url){var link=new URL(data.url,item.url);if(link.origin===item.origin)item.fullUrl=link.href;}}
    if(data.type==='status')item.message=data.message||'地图已就绪';
    if(data.type==='result')item.message=(data.truncated?'部分结果 · ':'')+data.count+' 个位置 · 拖动查看更多';
    if(item.status)item.status.textContent=item.message||'正在连接地图…';
    mw.hook('chunkbasenh.update').fire(item,data);
  }
  function pump(){
    if(document.hidden)return;
    while(running.size<limit&&jobs.length){
      var job=jobs.shift();
      if(!instances.has(job.item.node)||!job.item.active)continue;
      running.add(job);send(job.item,'grant',{id:job.id});
    }
  }
  function cancelJobs(item,id){
    jobs=jobs.filter(function(j){return j.item!==item||(id!==undefined&&j.id!==id);});
    running.forEach(function(j){if(j.item===item&&(id===undefined||j.id===id))running.delete(j);});
    pump();
  }
  function slots(node){
    ['toolbar','map','footer','caption'].forEach(function(name){
      if(!node.querySelector('.chunkbasenh-'+name)){var slot=document.createElement('div');slot.className='chunkbasenh-'+name;node.append(slot);}
    });
  }
  function start(item){
    if(item.frame)return;
    var url=new URL(item.url);url.searchParams.set('parentOrigin',location.origin);
    if(integration.theme)url.searchParams.set('theme',integration.theme);
    item.frame=document.createElement('iframe');item.frame.title='GTNH 种子地图';item.frame.src=url.href;
    item.frame.setAttribute('referrerpolicy','strict-origin-when-cross-origin');item.frame.setAttribute('allow','clipboard-write');item.map.prepend(item.frame);
    item.timeout=setTimeout(function(){publish(item,{type:'status',message:'地图连接超时，请重新载入。',error:true});},30000);
    // Map startup is independent of the optional OOUI controls module.
    var mount=function(){
      if(instances.get(item.node)!==item)return;
      if(integration.inlineControls){mw.hook('chunkbasenh.mount').fire(item);return;}
      mw.loader.using('ext.chunkbasenh.controls').then(function(){
        if(instances.get(item.node)===item)mw.hook('chunkbasenh.mount').fire(item);
      },function(){publish(item,{type:'status',message:'控件加载失败，请刷新页面；地图仍可拖动和缩放。',error:true});});
    };
    if(window.requestIdleCallback)window.requestIdleCallback(mount,{timeout:500});else setTimeout(mount,32);
  }
  function visibility(item){
    var active=item.near&&!document.hidden;
    if(active)start(item);
    if(active===item.active)return;
    item.active=active;
    if(!active){
      if(warm&&warm!==item)send(warm,'releaseEngine');
      warm=document.hidden?null:item;
      cancelJobs(item);
    }else if(warm===item)warm=null;
    send(item,'visibility',{visible:active,retain:!document.hidden});
    pump();
  }
  function remove(item){
    if(integration.cancelFrame)integration.cancelFrame(item.frame);
    observer.unobserve(item.node);clearTimeout(item.timeout);send(item,'destroy');if(item.frame)item.frame.remove();
    instances.delete(item.node);cancelJobs(item);if(warm===item)warm=null;
    ['toolbar','footer','caption'].forEach(function(name){var slot=item.node.querySelector('.chunkbasenh-'+name);if(slot)slot.replaceChildren();});
    delete item.node.dataset.mounted;
  }
  var observer=new IntersectionObserver(function(entries){entries.forEach(function(e){var item=instances.get(e.target);if(item){item.near=e.isIntersecting;visibility(item);}});},{rootMargin:'80px'});
  function register(node){
    if(instances.has(node))return;
    if(integration.prepare&&!integration.prepare(node))return;
    var url;try{url=new URL(node.dataset.embedUrl);if(!/^https?:$/.test(url.protocol))return;}catch(e){return;}
    slots(node);
    var initial={grid:true};['seed','dim','layer','poi','x','z','zoom'].forEach(function(k){initial[k]=node.dataset[k];});
    try{var mode=localStorage.getItem('chunkbasenh-overworld-generator');if(['rwg2-smooth-291','rwg2-smooth','rwg-alpha'].includes(mode))initial.overworldGenerator=mode;}catch(e){}
    if(node.dataset.worldgen){initial.worldgen=node.dataset.worldgen;initial.overworldGenerator={rwg:'rwg-alpha',rwg2:'rwg2-smooth','rwg2-291':'rwg2-smooth-291'}[initial.worldgen];}
    var item={node:node,url:url.href,origin:url.origin,initial:initial,current:initial,fixed:new Set((node.dataset.fixed||'').split(',').filter(Boolean)),ready:false,active:false,near:false};
    item.filter=node.dataset.filter==='true';
    if(!item.fixed.has('seed'))initial.seed=randomSeed();
    item.map=node.querySelector('.chunkbasenh-map');
    item.status=document.createElement('span');item.status.className='chunkbasenh-status';item.status.setAttribute('role','status');item.status.textContent='接近地图时加载…';
    var full=new URL('./index.html',url);full.searchParams.set('map','1');Object.keys(initial).forEach(function(k){if(initial[k]!==undefined)full.searchParams.set(k,initial[k]);});item.fullUrl=full.href;
    node.querySelector('.chunkbasenh-caption').append(item.status);
    item.fallback=node.querySelector('.chunkbasenh-fallback');if(item.fallback)item.fallback.href=item.fullUrl;
    instances.set(node,item);observer.observe(node);
  }
  window.addEventListener('message',function(event){
    if(!event.data||event.data.channel!==channel)return;
    instances.forEach(function(item){
      if(!item.frame||event.source!==item.frame.contentWindow||event.origin!==item.origin)return;
      var data=event.data;
      if(data.type==='ready'){
        item.ready=true;send(item,'visibility',{visible:item.active});send(item,'init',{options:item.current,fixed:Array.from(item.fixed),filter:item.filter,filterOptions:{dim:item.initial.dim,layer:item.initial.layer,poi:item.initial.poi,worldgen:item.initial.worldgen},budget:true});
      }else if(data.type==='work'){
        if(!item.active){send(item,'deny',{id:data.id});return;}
        if(!Number.isSafeInteger(data.id)||jobs.some(function(j){return j.item===item&&j.id===data.id;})||Array.from(running).some(function(j){return j.item===item&&j.id===data.id;}))return;
        jobs.push({item:item,id:data.id});pump();
      }else if(data.type==='releaseWork')cancelJobs(item,data.id);
      else if(['catalog','state','status','result','release'].includes(data.type)){
        if(data.type==='catalog'){if(item.fallback)item.fallback.remove();item.node.dataset.mounted='true';}
        // A catalog confirms the connection even if offscreen rendering is paused.
        if(data.type==='catalog'||data.type==='result'||(data.type==='status'&&data.error))clearTimeout(item.timeout);
        publish(item,data);
      }
    });
  });
  mw.chunkbaseNH={instances:instances,send:send,randomSeed:randomSeed,retry:function(item){
    if(integration.cancelFrame)integration.cancelFrame(item.frame);
    clearTimeout(item.timeout);send(item,'destroy');if(item.frame)item.frame.remove();item.frame=null;item.ready=false;cancelJobs(item);start(item);
  }};
  var selector=integration.selector||'.chunkbasenh';
  mw.hook('wikipage.content').add(function($content){$content.find(selector).addBack(selector).each(function(){register(this);});});
  new MutationObserver(function(records){
    if(!records.some(function(r){return Array.from(r.removedNodes).some(function(n){return n.nodeType===1;});}))return;
    instances.forEach(function(item,node){if(!node.isConnected)remove(item);});
  }).observe(document.body,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',function(){instances.forEach(visibility);if(document.hidden&&warm){send(warm,'releaseEngine');warm=null;}pump();});
  window.addEventListener('pageshow',function(){instances.forEach(function(item){send(item,'visibility',{visible:item.active,retain:false});});pump();});
}());
