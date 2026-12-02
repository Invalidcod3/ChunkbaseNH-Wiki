(function(){
  'use strict';
  if(window.chunkbaseNHSourceLoading)return;
  window.chunkbaseNHSourceLoading=true;
  // The anonymous Huiji shell can expose an incomplete mw.loader. Keep the
  // map's event bus private; the optional UI library must not block the map.
  var hooks=new Map();
  window.chunkbaseNHWikiRuntime={hook:function(name){
    if(!hooks.has(name)){
      var listeners=new Set();
      hooks.set(name,{add:function(fn){listeners.add(fn);},fire:function(){
        var args=arguments;listeners.forEach(function(fn){fn.apply(null,args);});
      }});
    }
    return hooks.get(name);
  }};
  function script(url){return new Promise(function(resolve,reject){
    var element=document.createElement('script');
    var timer=setTimeout(function(){finish('Wiki 地图控件加载超时');},30000);
    function finish(message){
      clearTimeout(timer);
      element.onload=element.onerror=null;
      if(message){element.remove();reject(Error(message));}else resolve();
    }
    element.src=url;
    element.onload=function(){finish();};
    element.onerror=function(){finish('Wiki 地图控件加载失败');};
    document.head.append(element);
  });}
  async function start(){
    var css=document.createElement('link');css.rel='stylesheet';css.href='__CONTROLS_CSS__';document.head.append(css);
    for(var url of __SCRIPTS__)await script(url);
    window.chunkbaseNHWikiRuntime.hook('wikipage.content').fire(document);
    // Use the site's existing library; never redeploy OreUI under our namespace.
    if(!window.OreUI && window.mw && window.mw.loader && typeof window.mw.loader.using==='function') {
      try {
        Promise.resolve(window.mw.loader.using('ext.gadget.OreUI')).then(function(){
          window.chunkbaseNHWikiRuntime.hook('chunkbasenh.source.oreui').fire();
        }).catch(function(){ /* Native controls remain usable if the library is unavailable. */ });
      } catch(error) { /* Incomplete anonymous shells still work without ResourceLoader. */ }
    }
  }
  function ready(){start().catch(function(error){
    // A classic script can still execute after its element was removed. Retry
    // in a fresh document so it cannot register a second set of shared hooks.
    document.querySelectorAll('.chunkbasenh-wiki-source').forEach(function(node){
      if(node.dataset.mounted)return;
      var retry=document.createElement('button');
      retry.type='button';retry.textContent='刷新页面重试';
      retry.onclick=function(){window.location.reload();};
      node.replaceChildren(error.message+'。',retry);
    });
  });}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready);else ready();
})();
