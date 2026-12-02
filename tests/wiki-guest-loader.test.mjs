import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const loader=(await readFile(new URL('../mediawiki/huiji/source-loader.js',import.meta.url),'utf8'))
  .replace('__CONTROLS_CSS__','/controls.css').replace('__SCRIPTS__','["/controls.js","/bootstrap.js"]');

for(const shell of ['absent','incomplete'])test('Wiki starts without ResourceLoader: '+shell,async()=>{
  const loaded=[],root={},window={};let mounted=0;
  if(shell==='incomplete')window.mw={loader:{}};
  const document={readyState:'complete',createElement:tag=>({tag}),querySelectorAll:()=>[],head:{append(element){
    if(element.tag!=='script')return;
    loaded.push(element.src);
    if(element.src==='/bootstrap.js')window.chunkbaseNHWikiRuntime.hook('wikipage.content').add(node=>{assert.equal(node,document);mounted++;});
    queueMicrotask(()=>element.onload());
  }}};
  const context=vm.createContext({window,document,Map,Set,Promise,Error,setTimeout,clearTimeout});
  vm.runInContext(loader,context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(loaded,['/controls.js','/bootstrap.js']);assert.equal(mounted,1);
  vm.runInContext(loader,context);
  assert.equal(loaded.length,2,'duplicate templates must not start a second runtime');
});

test('a stalled first control script exposes recovery and cannot start a second chain',async()=>{
  const scripts=[],timers=new Map();
  let recovery,reloads=0;
  const node={dataset:{},replaceChildren(text,button){recovery={text,button};}};
  const document={readyState:'complete',querySelectorAll:()=>[node],
    createElement:tag=>({tag,remove(){this.removed=true;}}),
    head:{append(element){if(element.tag==='script')scripts.push(element);}}};
  const context=vm.createContext({document,window:{location:{reload(){reloads++;}}},
    setTimeout(fn,ms){assert.equal(ms,30000);timers.set(1,fn);return 1;},
    clearTimeout(id){timers.delete(id);}});
  vm.runInContext(loader,context);
  const lateLoad=scripts[0].onload;
  timers.get(1)();
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(recovery.text,/超时/);
  assert.equal(timers.size,0);
  assert.ok(scripts[0].removed);
  lateLoad();
  vm.runInContext(loader,context);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(scripts.length,1);
  recovery.button.onclick();
  assert.equal(reloads,1);
});
