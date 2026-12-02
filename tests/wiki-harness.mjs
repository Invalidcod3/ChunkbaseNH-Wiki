import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
export class Element {
  constructor(tag='div'){this.tag=tag;this.children=[];this.dataset={};this.isConnected=true;this.className='';this.textContent='';this.handlers={};this.classList={add:(...names)=>{this.className=[...new Set([...this.className.split(' ').filter(Boolean),...names])].join(' ');},toggle:(name,on)=>{const names=new Set(this.className.split(' ').filter(Boolean));if(on===undefined?!names.has(name):on)names.add(name);else names.delete(name);this.className=[...names].join(' ');}};if(tag==='iframe')this.contentWindow={messages:[],postMessage(data){this.messages.push(data);}};}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n);}}
  prepend(n){n.parent=this;this.children.unshift(n);}
  replaceChildren(...nodes){this.children=[];this.append(...nodes);}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this);}
  setAttribute(key,value){this[key]=value;}
  getAttribute(key){return key.startsWith('data-')?this.dataset[key.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]??null:this[key]??null;}
  addEventListener(name,fn){(this.handlers[name]??=[]).push(fn);}
  emit(name,event={}){for(const fn of this.handlers[name]||[])fn({preventDefault(){},...event});}
  removeAttribute(key){delete this[key];}
  focus(){}
  get childElementCount(){return this.children.length;}
  querySelector(selector){const match=n=>selector[0]==='.'?n.className.split(' ').includes(selector.slice(1)):n.tag===selector;for(const n of this.children){if(match(n))return n;const child=n.querySelector(selector);if(child)return child;}return null;}
}
export async function wikiHarness(cores=8,crypto=globalThis.crypto,{huiji=false,oreUI,localStorage,clipboard}={}){
  const hooks=new Map(),events={},docEvents={},idle=[],timers=[],observers=[];let mutation,loadResolve;
  const hook=name=>{if(!hooks.has(name)){const fns=[];hooks.set(name,{add(fn){fns.push(fn);},fire(...args){fns.forEach(fn=>fn(...args));}});}return hooks.get(name);};
  const mw={hook,loader:{using:()=>new Promise(resolve=>{loadResolve=resolve;})}};
  const document={hidden:false,body:new Element(),createElement:tag=>new Element(tag),addEventListener:(name,fn)=>docEvents[name]=fn};
  class Widget {
    constructor(options={}){this.value=options.value;this.selected=options.selected;this.options=options.options;this.disabled=options.disabled;this.$element=[new Element()];this.handlers={};this.$input={0:new Element('input'),on:(name,fn)=>this.handlers['input:'+name]=fn};}
    isSelected(){return this.selected;}setSelected(value){this.selected=value;}
    getValue(){return this.value;}setValue(value){this.value=value;}setOptions(options){this.options=options;}
    setDisabled(value){this.disabled=value;}on(name,fn){this.handlers[name]=fn;}emit(name){this.handlers[name]?.();}
  }
  const context=vm.createContext({Map,Set,WeakSet,URL,Object,Array,Number,BigInt,Uint32Array,crypto,localStorage,
    navigator:{hardwareConcurrency:cores,clipboard},location:{origin:'https://wiki.example'},document,mw,
    window:{OreUI:oreUI,addEventListener:(name,fn)=>events[name]=fn,requestIdleCallback:fn=>idle.push(fn)},
    setTimeout:fn=>{timers.push(fn);return timers.length;},clearTimeout(id){timers[id-1]=null;},
    IntersectionObserver:class{constructor(fn){this.callback=fn;this.observed=new Set();observers.push(this);}observe(n){this.observed.add(n);}unobserve(n){this.observed.delete(n);}},
    MutationObserver:class{constructor(fn){mutation=fn;}observe(){}},
    OO:{ui:{TextInputWidget:Widget,ButtonWidget:Widget,DropdownInputWidget:Widget,CheckboxInputWidget:Widget,FieldLayout:Widget,ActionFieldLayout:Widget}}});
  if(huiji){
    vm.runInContext((await readFile(new URL('../mediawiki/huiji/integration.js',import.meta.url),'utf8')).replace('__CHUNKBASENH_EMBED_URL__','https://map.example/v/abc123/embed.html'),context);
    vm.runInContext(await readFile(new URL('../mediawiki/huiji/controls.js',import.meta.url),'utf8'),context);
  }
  vm.runInContext(await readFile(new URL('../mediawiki/ChunkbaseNH/resources/bootstrap.js',import.meta.url),'utf8'),context);
  function register(node){const content={find(){return this;},addBack(){return this;},each(fn){fn.call(node);}};hook('wikipage.content').fire(content);return mw.chunkbaseNH.instances.get(node);}
  function add(data={}){const node=new Element();node.dataset=huiji?{...data}:{embedUrl:'https://map.example/embed.html',seed:'0',dim:'0',layer:'structure',poi:'',zoom:'1',x:'0',z:'0',fixed:'',...data};return register(node);}
  function near(item,value=true){observers[0].callback([{target:item.node,isIntersecting:value}]);}
  function message(item,data,origin=item.origin){events.message({source:item.frame.contentWindow,origin,data:{channel:'chunkbasenh-v1',...data}});}
  async function controls(item){if(!huiji)vm.runInContext(await readFile(new URL('../mediawiki/ChunkbaseNH/resources/loader.js',import.meta.url),'utf8'),context);idle.splice(0).forEach(fn=>fn());loadResolve?.();await Promise.resolve();hook('chunkbasenh.mount').fire(item);}
  return {mw,add,near,message,register,document,docEvents,events,observers,controls,runTimers(){timers.splice(0).forEach(fn=>fn?.());},remove(item){item.node.isConnected=false;mutation([{removedNodes:[{nodeType:1}]}]);}};
}
