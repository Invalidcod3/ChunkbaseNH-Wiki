// Local-only benchmark server. Snapshot dist/runtime to .demo/perf/before before edits.
import http from 'node:http';
import {readFile,appendFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
import {staticResponse} from './static-response.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
await mkdir(path.join(root,'.demo/perf'),{recursive:true});
const probe=`(() => {
 const params=new URLSearchParams(location.search);if(parent===self&&!params.has('mapperf'))return;
 const start=performance.now(), tasks=[], shifts=[];let firstResult=null, count=null;
 try{new PerformanceObserver(l=>tasks.push(...l.getEntries().map(e=>({start:e.startTime,duration:e.duration})))).observe({type:'longtask'});}catch{}
 try{new PerformanceObserver(l=>shifts.push(...l.getEntries().filter(e=>!e.hadRecentInput).map(e=>e.value))).observe({type:'layout-shift'});}catch{}
 const frames={};
 addEventListener('message',e=>{if(e.data?.channel==='chunkbasenh-v1'&&e.data.type==='result'&&firstResult===null){firstResult=performance.now();count=e.data.count;}if(e.data?.type==='mapperf-frame')frames[e.data.id]=e.data.metrics;});
 function report(){const metrics={elapsed:Math.round(performance.now()-start),firstResultFromNavigation:Math.round(firstResult||0),count,longTaskSupported:PerformanceObserver.supportedEntryTypes.includes('longtask'),longTasks:tasks.length,blockingMs:Math.round(tasks.reduce((s,e)=>s+Math.max(0,e.duration-50),0)),maxTaskMs:Math.round(Math.max(0,...tasks.map(e=>e.duration))),layoutShift:shifts.reduce((s,v)=>s+v,0)};
 if(parent!==self){parent.postMessage({type:'mapperf-frame',id:location.href,metrics},new URLSearchParams(location.search).get('parentOrigin'));return;}
 let output=document.getElementById('mapperf');if(!output){output=document.createElement('pre');output.id='mapperf';output.style='position:fixed;bottom:0;left:0;z-index:99999;background:white;font-size:10px;max-height:120px;overflow:auto';document.body.append(output);}output.textContent=JSON.stringify({parent:metrics,frames});}
 setInterval(report,1000);
})();`;
await import('node:fs/promises').then(fs=>fs.writeFile(path.join(root,'.demo/perf/probe.js'),probe));
const types={'.js':'text/javascript','.json':'application/json','.html':'text/html','.css':'text/css','.png':'image/png'};
http.createServer(async(req,res)=>{
 try{
 const parts=decodeURIComponent(new URL(req.url,'http://localhost').pathname).split('/').filter(Boolean);
 if(parts.some(p=>p==='..'||p.includes('\\')))throw Error();
 if(parts.join('/')==='probe.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(probe);return;}
 const variant=parts.shift();if(!['before','after','release'].includes(variant))throw Error();
 const relative=parts.join('/'),base=variant==='before'?path.join(root,'.demo/perf/before'):root;
 const folder=relative.startsWith('packs/')||['environment.json','build-info.json'].includes(relative)?'runtime':'dist';
 const release=variant==='release'?JSON.parse(await readFile(path.join(root,'artifacts/release-report.json'))):null;
 let bytes=await readFile(release?path.join(root,release.deploymentDirectory,relative):path.join(base,folder,relative));
 if(relative.endsWith('embed.html'))bytes=Buffer.from(bytes.toString().replace('<head>','<head><script src="/probe.js"></script>'));
 const type=types[path.extname(relative)]||'application/octet-stream';
 const reply=release?staticResponse(bytes,type,req.headers,relative.startsWith('v/')):{status:200,headers:{'Content-Type':type,'Cache-Control':'no-store'},body:bytes};
 await appendFile(path.join(root,'.demo/perf/requests.jsonl'),JSON.stringify({time:Date.now(),variant,path:relative,status:reply.status,wireBytes:reply.body?.length||0,bytes:bytes.length,gzip:gzipSync(bytes).length})+'\n');
 res.writeHead(reply.status,reply.headers);res.end(reply.body);
 }catch{res.writeHead(404);res.end();}
}).listen(4175,'127.0.0.1',()=>console.log('Benchmark map server: 4175'));
