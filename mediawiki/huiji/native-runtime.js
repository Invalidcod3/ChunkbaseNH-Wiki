// Runs only inside the isolated map document or its dedicated Workers.
function initializeWikiFiles(files,assets){
  var virtualOrigin='https://chunkbasenh.invalid';
  globalThis.fetch=function(input,options){
    if(options&&options.signal&&options.signal.aborted)return Promise.reject(new DOMException('Aborted','AbortError'));
    var url=new URL(String(input),virtualOrigin+'/');
    if(url.origin!==virtualOrigin)return Promise.reject(new Error('External resource request blocked: '+url.origin));
    var key=url.pathname.slice(1),body=files[key];
    return Promise.resolve(new Response(body===undefined?'':body,{status:body===undefined?404:200,headers:{'Content-Type':'application/json'}}));
  };
  globalThis.__cbAsset=function(name){
    if(!name||/^data:/.test(name))return name;
    var key=String(name).replace(/^\.\//,'');
    if(!assets[key])throw new Error('Missing bundled image: '+key);
    return assets[key];
  };
}
initializeWikiFiles(globalThis.__cbFiles,globalThis.__cbAssets||{});
if(typeof document!=='undefined'){
  window.addEventListener('message',function(event){
    if(event.source!==parent||event.origin!==new URL(document.baseURI).origin||event.data?.channel!=='chunkbasenh-native-visibility')return;
    document.documentElement.dataset.chunkbaseHidden=event.data.visible===false?'true':'false';
    document.dispatchEvent(new Event('chunkbasevisibilitychange'));
  });
  var workerSource='globalThis.__cbFiles='+JSON.stringify(globalThis.__cbFiles)+';\n'+
    '('+initializeWikiFiles.toString()+')(globalThis.__cbFiles,{});\n'+globalThis.__cbWorkerCode;
  var workerUrl=URL.createObjectURL(new Blob([workerSource],{type:'text/javascript'}));
  globalThis.__cbCreateWorker=function(options){
    var worker=new Worker(workerUrl,{name:options?.name||''});
    worker.addEventListener('error',function(event){
      var notice=document.getElementById('marker-error');
      if(notice){notice.hidden=false;notice.textContent='计算线程无法启动：'+(event.message||'浏览器未允许此线程');}
      console.error('Wiki map Worker:',event.message,event.lineno);
    });
    return worker;
  };
  window.addEventListener('pagehide',function(event){if(!event.persisted)URL.revokeObjectURL(workerUrl);});
}
