import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {staticResponse} from '../tools/static-response.mjs';
import {versionWikiRelease} from '../tools/version-wiki-release.mjs';
import {mkdtemp,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
test('compressed assets revalidate without a body and changed content gets a new validator',()=>{
  const body=Buffer.from('map resource '.repeat(100));
  const first=staticResponse(body,'text/javascript',{'accept-encoding':'gzip'});
  assert.ok(first.body.length<body.length);assert.deepEqual(gunzipSync(first.body),body);
  const warm=staticResponse(body,'text/javascript',{'accept-encoding':'gzip','if-none-match':first.headers.ETag});
  assert.equal(warm.status,304);assert.equal(warm.body,undefined);
  const changed=staticResponse(Buffer.from('changed'),'text/javascript',{'if-none-match':first.headers.ETag});
  assert.equal(changed.status,200);assert.notEqual(changed.headers.ETag,first.headers.ETag);
  assert.match(staticResponse(body,'text/javascript',{},true).headers['Cache-Control'],/immutable/);
});
test('release URLs depend on content, preserve relative paths and redirect both entries',async()=>{
  const create=async(value)=>{const directory=await mkdtemp(path.join(os.tmpdir(),'chunkbasenh-version-'));for(const file of ['index.html','embed.html','_headers','404.html','LICENSE.txt','NOTICE.md'])await writeFile(path.join(directory,file),value);return {directory,release:await versionWikiRelease(directory)};};
  const a=await create('one'),b=await create('one'),c=await create('two');
  assert.equal(a.release.version,b.release.version);assert.notEqual(a.release.version,c.release.version);
  assert.equal(await readFile(path.join(a.directory,a.release.embed),'utf8'),'one');
  assert.match(await readFile(path.join(a.directory,'embed.html'),'utf8'),/location.search\+location.hash/);
});
