(function(){
  'use strict';
  var packageTitle='__PACKAGE_TITLE__',expectedHash='__PACKAGE_SHA256__';
  var state=window.chunkbaseNHNative=window.chunkbaseNHNative||{packages:{},nodes:new WeakSet()};
  function payload(){
    if(state.packages[packageTitle])return state.packages[packageTitle];
    var url='/index.php?title='+encodeURIComponent(packageTitle)+'&action=raw&ctype=text/javascript';
    var promise=fetch(url,{credentials:'same-origin'}).then(function(response){if(!response.ok)throw Error('地图资源请求失败（'+response.status+'）');return response.text();}).then(function(text){
      var binary=atob(JSON.parse(text)),bytes=new Uint8Array(binary.length);
      for(var i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      return crypto.subtle.digest('SHA-256',bytes).then(function(digest){
        var actual=Array.from(new Uint8Array(digest)).map(function(b){return b.toString(16).padStart(2,'0');}).join('');
        if(actual!==expectedHash)throw Error('地图资源校验失败，请刷新页面');
        return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
      });
    }).then(function(data){if(data.schema!==1)throw Error('地图资源版本不匹配');return data;});
    state.packages[packageTitle]=promise.catch(function(error){delete state.packages[packageTitle];throw error;});
    return state.packages[packageTitle];
  }
  function mount(node){
    if(state.nodes.has(node))return;state.nodes.add(node);
    if(!window.DecompressionStream||!window.Worker||!window.crypto||!crypto.subtle){node.textContent='浏览器缺少地图所需功能，请使用近期版本的 Chrome、Edge 或 Firefox。';return;}
    payload().then(function(data){
      if(!node.isConnected)return;
      var options=new URLSearchParams({map:'1'});
      ['seed','dim','layer','poi','coords','x','z','zoom','worldgen'].forEach(function(key){var value=node.getAttribute('data-'+key);if(value)options.set(key,value);});
      if(!options.has('seed')){var words=crypto.getRandomValues(new Uint32Array(2));options.set('seed',BigInt.asIntN(64,(BigInt(words[0])<<BigInt(32))|BigInt(words[1])).toString());}
      var script='globalThis.__cbFiles='+JSON.stringify(data.files)+';globalThis.__cbAssets='+JSON.stringify(data.assets)+';globalThis.__cbWorkerCode='+JSON.stringify(data.worker)+';globalThis.__cbMapUrl='+JSON.stringify('https://chunkbasenh.invalid/?'+options)+';\n'+data.runtime+'\n'+data.main;
      var html=data.html.replace('</body>',function(){return '<script type="module">'+script.replace(/<\/script/gi,'<\\/script')+'<\/script></body>';});
      var frame=document.createElement('iframe');frame.title='ChunkbaseNH 完整种子地图';frame.width='100%';frame.height='760';
      frame.style.cssText='display:block;width:100%;max-width:100%;height:760px;border:1px solid #525862;border-radius:4px;background:#181a1d;box-sizing:border-box';
      frame.setAttribute('allow','clipboard-write; fullscreen');frame.setAttribute('allowfullscreen','');
      if(window.IntersectionObserver){
        var visible=true;
        var report=function(){frame.contentWindow.postMessage({channel:'chunkbasenh-native-visibility',visible:visible},location.origin);};
        frame.addEventListener('load',report);
        var activity=new IntersectionObserver(function(entries){visible=entries.some(function(e){return e.isIntersecting;});if(frame.contentWindow)report();},{rootMargin:'80px'});
        activity.observe(node);
      }
      frame.srcdoc=html;node.replaceChildren(frame);
    }).catch(function(error){
      node.replaceChildren();var text=document.createElement('p');text.textContent='地图加载失败：'+error.message;node.appendChild(text);
      var retry=document.createElement('button');retry.type='button';retry.textContent='重新载入地图';retry.onclick=function(){state.nodes.delete(node);node.textContent='正在加载地图程序…';mount(node);};node.appendChild(retry);
    });
  }
  function scan(){
    document.querySelectorAll('.chunkbasenh-wiki-native').forEach(function(node){
      if(state.nodes.has(node)||node.dataset.observed)return;node.dataset.observed='true';
      if(!window.IntersectionObserver){mount(node);return;}
      var observer=new IntersectionObserver(function(entries){if(entries.some(function(e){return e.isIntersecting;})){observer.disconnect();mount(node);}},{rootMargin:'80px'});observer.observe(node);
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',scan);else scan();
})();
