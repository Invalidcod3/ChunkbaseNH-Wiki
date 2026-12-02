import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {PNG} from 'pngjs';
const out=new URL('../artifacts/huiji-source/texture-audit/',import.meta.url);
await mkdir(out,{recursive:true});
const manifest=JSON.parse(await readFile(new URL('../artifacts/huiji-source/pages/wiki-manifest.json',import.meta.url)));
const entries=[...new Map(Object.entries(manifest.assets).filter(([,a])=>a.url).map(([key,a])=>[a.url,{key,...a}])).values()];
const results=[];let next=0;
await Promise.all(Array.from({length:4},async()=>{while(next<entries.length){const entry=entries[next++];try{
  const file=new URL(encodeURIComponent(entry.file)+'.png',out);let buffer;
  try{buffer=await readFile(file);}catch{
    const response=await fetch(entry.url,{signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error('HTTP '+response.status);
    buffer=Buffer.from(await response.arrayBuffer());await writeFile(file,buffer);
  }
  const png=PNG.sync.read(buffer);
  let minX=png.width,minY=png.height,maxX=-1,maxY=-1;
  for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++)if(png.data[(y*png.width+x)*4+3]){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
  results.push({...entry,width:png.width,height:png.height,bounds:[minX,minY,maxX,maxY]});
}catch(error){results.push({...entry,error:error.message,cause:error.cause?.code});}}}));
await writeFile(new URL('report.json',out),JSON.stringify(results,null,2));
console.log(JSON.stringify({total:results.length,errors:results.filter(r=>r.error),nonSquare:results.filter(r=>r.width!==r.height),sizes:[...new Set(results.filter(r=>r.width).map(r=>r.width+'x'+r.height))]},null,2));
