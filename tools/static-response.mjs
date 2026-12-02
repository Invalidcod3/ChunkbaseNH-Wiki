import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
export function staticResponse(bytes,type,requestHeaders={},immutable=false){
  const compressed=/^(text\/|application\/(json|javascript))/.test(type)&&/\bgzip\b/.test(requestHeaders['accept-encoding']||'');
  const body=compressed?gzipSync(bytes):bytes;
  const etag='"'+createHash('sha256').update(body).digest('hex')+'"';
  const headers={'Content-Type':type,'ETag':etag,'Vary':'Accept-Encoding','Cache-Control':immutable?'public, max-age=31536000, immutable':'no-cache','X-Content-Type-Options':'nosniff'};
  if(compressed)headers['Content-Encoding']='gzip';
  const unchanged=(requestHeaders['if-none-match']||'').split(',').map(v=>v.trim().replace(/^W\//,'')).some(v=>v===etag||v==='*');
  return {status:unchanged?304:200,headers,body:unchanged?undefined:body};
}
