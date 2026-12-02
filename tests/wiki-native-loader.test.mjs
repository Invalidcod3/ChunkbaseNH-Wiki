import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {createHash,webcrypto} from 'node:crypto';

test('Wiki loader verifies compressed resources and preserves JS replacement tokens in srcdoc',async()=>{
 const payload={schema:1,files:{'environment.json':'{}'},assets:{},worker:'const $=true; if($&&!false){}',runtime:'',main:'// $& $` $\' </script>\n',html:'<html><body></body></html>'};
 const zipped=gzipSync(JSON.stringify(payload)),hash=createHash('sha256').update(zipped).digest('hex');
 const source=(await readFile(new URL('../mediawiki/huiji/native-loader.js',import.meta.url),'utf8')).replace('__PACKAGE_TITLE__','Gadget:Test.js').replace('__PACKAGE_SHA256__',hash);
 let frame,resolve;const done=new Promise(r=>resolve=r);
 const node={isConnected:true,dataset:{},getAttribute:key=>key==='data-seed'?'0':null,replaceChildren:f=>{frame=f;resolve();}};
 const context={window:{},WeakSet,fetch:async url=>{assert.match(url,/title=Gadget%3ATest.js/);return new Response(JSON.stringify(zipped.toString('base64')));},Response,Blob,DecompressionStream,crypto:webcrypto,atob,Uint8Array,URLSearchParams,BigInt,
 document:{readyState:'complete',querySelectorAll:()=>[node],createElement:()=>({style:{},setAttribute(){}})}};
 Object.assign(context.window,{DecompressionStream,Worker:class{},crypto:webcrypto});
 vm.runInNewContext(source,context);await done;
 assert.match(frame.srcdoc,/if\(\$&&!false\)/);
 assert.ok(frame.srcdoc.includes('https://chunkbasenh.invalid/?map=1&seed=0'));
 assert.equal(frame.srcdoc.match(/<\/script>/g).length,1,'only the generated closing tag may terminate the module');
 assert.ok(!frame.srcdoc.includes('if(</body>'));
});
