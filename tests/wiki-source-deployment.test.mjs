import {spawnSync} from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {rewriteWikiModule} from '../tools/huiji-source-graph.mjs';

test('Wiki import rewriting preserves source text, dynamic loading and virtual data paths',async()=>{
  const input='// dollar tokens $& $`\nimport {a} from "./a.js";\nconst lazy=()=>import("../b.js");\nconst variable=()=>import(url);\nconst data=new URL("./p.json",import.meta.url);';
  const actual=await rewriteWikiModule(input,'engine/test.js',{rawUrl:key=>'/raw/'+key,environmentUrl:'/raw/env.js'});
  assert.ok(actual.startsWith('import "/raw/env.js";\n// dollar tokens $& $`'));
  assert.ok(actual.includes('from "/raw/engine/a.js"'));
  assert.ok(actual.includes('import("/raw/b.js")'));
  assert.ok(actual.includes('import(globalThis.__cbModuleUrl(url))'));
  assert.ok(actual.includes('new URL("./p.json","https://chunkbasenh.invalid/engine/test.js")'));
});

test('isolated RWG2 replays remain valid modules after nested import.meta rewriting',async()=>{
  const input="export const replay=()=>import(new URL('./selection.js?instance=spawn',import.meta.url));";
  const actual=await rewriteWikiModule(input,'packs/rwg2/provider.js',{rawUrl:key=>'/raw/'+key,environmentUrl:'/raw/env.js'});
  assert.ok(actual.includes('globalThis.__cbModuleUrl(new URL('));
  assert.ok(actual.includes('selection.js?instance=spawn'));
  assert.ok(actual.includes('"https://chunkbasenh.invalid/packs/rwg2/provider.js"'));
  const checked=spawnSync(process.execPath,['--input-type=module','--check'],{input:actual,encoding:'utf8'});
  assert.equal(checked.status,0,checked.stderr);
  const environment=await readFile(new URL('../mediawiki/huiji/source-environment.js',import.meta.url),'utf8');
  assert.match(environment,/actual.searchParams.set\('instance',url.searchParams.get\('instance'\)\)/);
});
