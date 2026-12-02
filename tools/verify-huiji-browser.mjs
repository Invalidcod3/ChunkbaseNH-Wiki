import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {access,mkdtemp,readFile,rm} from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {serveHuijiSource} from './serve-huiji-source.mjs';

const read = file => readFile(new URL('../'+file,import.meta.url),'utf8');
const html = await read('artifacts/huiji-source/Html-ChunkbaseNH.html');
const options = {seed:'-47',dim:'0',worldgen:'rwg2-291',poi:'RWG2_UNLIT_TWILIGHT_PORTAL',coords:'-11771,5377',zoom:'4'};
const page = '<!doctype html><meta charset="utf-8"><script src="/checks.js"></script>'
  + html.replace(/{{(\w+)}}/g,(_,key)=>options[key]??'');
const nativeDir='artifacts/huiji-native/';
const native=JSON.parse(await read(nativeDir+'release.json'));
const nativeFiles=new Map([[native.packageName,await read(nativeDir+'package.js')],[native.loaderName,await read(nativeDir+'loader.js')]]);
const nativeOptions={...options,worldgen:'rwg2',layer:'biome',poi:'harvestcraft:tomatoItem'};
const nativePage=(await read(nativeDir+'Html-ChunkbaseNH.html')).replace(/{{(\w+)}}/g,(_,key)=>nativeOptions[key]??'');
const environment=await read('runtime/environment.json');
const checks = await read('tests/release/huiji-browser.js');
const orePreview=await access(new URL('../.test-work/oreui-preview/OreUI.css',import.meta.url)).then(()=>true,()=>false);
const report = Promise.withResolvers();
const server = http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const title=url.searchParams.get('title');
  if(url.pathname==='/index.php'&&nativeFiles.has(title)){
    res.setHeader('Content-Type','text/javascript');res.end(nativeFiles.get(title));return;
  }
  switch(req.url){
    case '/verify': res.setHeader('Content-Type','text/html;charset=utf-8');res.end(page);return;
    case '/checks.js': res.setHeader('Content-Type','text/javascript');res.end(checks);return;
    case '/native': res.setHeader('Content-Type','text/html;charset=utf-8');res.end(nativePage);return;
    case '/environment.json': res.end(environment);return;
    case '/result': {
      if(req.method!=='POST'||req.headers.origin!==origin){res.writeHead(403);res.end();return;}
      let body='';
      for await(const chunk of req)body+=chunk;
      res.end();report.resolve(body);return;
    }
    default: await serveHuijiSource(req,res,{offlineAssets:true,orePreview});
  }
});

await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(path.join(os.tmpdir(),'chunkbasenh-verify-'));
const chrome=process.env.CHROME_BIN || ({
  win32:'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
})[process.platform] || 'google-chrome';
const browser=spawn(chrome,['--headless=new','--no-first-run','--disable-background-networking',
  '--user-data-dir='+profile,origin+'/verify'],{stdio:'ignore',windowsHide:true});
const closed=once(browser,'close');
const timeout=setTimeout(()=>report.reject(Error('Wiki browser checks timed out')),90000);
try{
  const result=await Promise.race([report.promise,closed.then(([code])=>{throw Error('Test browser exited: '+code);})]);
  const {passed,error}=JSON.parse(result);
  assert.ifError(error ? Error(error) : null);
  assert.equal(passed,true);
  console.log('Verified the Wiki context menu, point panel, freeze/resume, ore ranking, Alpha altar and both Smooth replays in the local release.');
}finally{
  clearTimeout(timeout);
  browser.kill();await closed.catch(()=>{});
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});
}
