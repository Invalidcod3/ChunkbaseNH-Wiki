// Attach the map-only document to the existing Wiki controls/message protocol.
(function(){
const frameRequests=new WeakMap();
mw.chunkbaseNHIntegration.cancelFrame=function(frame){
  frameRequests.get(frame)?.abort();
  if(frame&&frame.contentWindow&&typeof frame.contentWindow.__chunkbaseNHDisposeUI==='function')frame.contentWindow.__chunkbaseNHDisposeUI();
};
mw.chunkbaseNHIntegration.loadFrame=async function(frame,url) {
  mw.chunkbaseNHIntegration.cancelFrame(frame);
  const controller=new AbortController();frameRequests.set(frame,controller);
  let timedOut=false;
  const timeout=setTimeout(()=>{timedOut=true;controller.abort();},30000);
  try {
  const response=await fetch(url,{credentials:'same-origin',signal:controller.signal});
  if(!response.ok)throw Error('地图页面请求失败（'+response.status+'）');
  const documentSource=await response.text();
  if(controller.signal.aborted||!frame.isConnected)return;
  const setup='globalThis.__cbEmbedSearch='+JSON.stringify(url.search)+';import('+JSON.stringify('__FRAME_UI_MODULE_URL__')+').catch(function(){});import('+JSON.stringify('__EMBED_MODULE_URL__')+').catch(function(error){document.getElementById("notice").textContent="地图加载失败："+error.message;parent.postMessage({channel:"chunkbasenh-v1",type:"status",error:true,message:error.message},'+JSON.stringify(location.origin)+');});';
  frame.srcdoc=documentSource.replace('</body>',()=>'<script type="module">'+setup.replace(/<\/script/gi,'<\\/script')+'<\/script></body>');
  } catch(error) {
    if(timedOut)throw Error('地图页面加载超时，请重新载入。');
    if(!controller.signal.aborted)throw error;
  } finally {
    clearTimeout(timeout);
    if(frameRequests.get(frame)===controller)frameRequests.delete(frame);
  }
};
})();
