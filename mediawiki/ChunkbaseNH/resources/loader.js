(function () {
  'use strict';
  var send=mw.chunkbaseNH.send;
  var layerNames={structure:'结构',ore:'矿脉',fluid:'流体',biome:'生物群系'};
  function layerOption(key){return {data:key,label:layerNames[key]||key};}
  function status(item,text,error){item.status.textContent=text;item.status.classList.toggle('is-error',!!error);}
  function field(widget,label,extra){return new OO.ui.FieldLayout(widget,{label:label,align:'inline',classes:extra?[extra]:[]}).$element[0];}
  function icon(label,name,disabled){return new OO.ui.ButtonWidget({label:label,title:label,invisibleLabel:true,disabled:!!disabled,classes:['chunkbasenh-icon-button','chunkbasenh-'+name]});}
  function editable(item,key){return !item.fixed.has(key)||(key==='poi'&&item.filter);}
  function options(item,reset){
    if(!item.catalog||item.fixed.has('layer')&&!editable(item,'poi'))return;
    var d=item.catalog.find(function(d){return String(d.id)===item.dim.getValue();});if(!d)return;
    var layer=item.layer.getValue();
    item.layer.setOptions(d.layers.map(layerOption));
    item.layer.setValue(d.layers.includes(layer)?layer:d.layers[0]);
    var list=d.options[item.layer.getValue()]||[],previous=reset?'':item.poi.getValue();
    var all=item.poiScope?list.map(function(p){return p.id;}).join(','):'';
    item.poi.setOptions([{data:all,label:'全部'}].concat(list.filter(function(p){return p.id!==all;}).map(function(p){return {data:p.id,label:p.label};})));
    item.poi.setValue(previous===all||list.some(function(p){return p.id===previous;})?previous:all);
  }
  function mount(item){
    if(item.controls)return;item.controls=true;
    var node=item.node,initial=item.current;
    item.toolbar=node.querySelector('.chunkbasenh-toolbar');
    function widget(key,create){if(editable(item,key))return create();var value=initial[key];return {getValue:function(){return value;},setValue:function(v){value=v;},setOptions:function(){},on:function(){}};}
    item.seed=widget('seed',function(){return new OO.ui.TextInputWidget({value:initial.seed,placeholder:'输入世界种子',name:'seed'});});
    item.reroll=item.fixed.has('seed')?{on:function(){},setDisabled:function(){}}:icon('随机种子 / Reroll','dice',true);
    item.dim=widget('dim',function(){return new OO.ui.DropdownInputWidget({options:[{data:initial.dim,label:'维度 '+initial.dim}],value:initial.dim});});
    item.layer=widget('layer',function(){return new OO.ui.DropdownInputWidget({options:Object.keys(layerNames).map(layerOption),value:initial.layer});});
    item.poi=widget('poi',function(){return new OO.ui.DropdownInputWidget({options:[{data:initial.poi,label:initial.poi||'全部'}],value:initial.poi});});
    if(!item.fixed.has('seed')){
      var seedGroup=document.createElement('div');seedGroup.className='chunkbasenh-seed';
      seedGroup.append(field(item.seed,'世界种子','chunkbasenh-seed-field'),item.reroll.$element[0]);item.toolbar.append(seedGroup);
    }
    item.grid=new OO.ui.CheckboxInputWidget({selected:!!initial.grid,title:'显示坐标网格'});
    [['poi','筛选'],['dim','维度'],['layer','图层']].forEach(function(entry){if(editable(item,entry[0]))item.toolbar.append(field(item[entry[0]],entry[1],'chunkbasenh-'+entry[0]));});
    // One application path for selectors, seed input and Reroll.
    var apply=new OO.ui.ButtonWidget({label:'应用地图',disabled:true});item.apply=apply;
    apply.on('click',function(){
      if(!item.catalog||item.syncing)return;
      var next={zoom:item.current.zoom,x:item.current.x,z:item.current.z,grid:item.grid.isSelected(),overworldGenerator:item.overworldGenerator.getValue()};
      ['seed','dim','layer','poi'].forEach(function(key){next[key]=editable(item,key)?item[key].getValue():item.initial[key];});
      if(next.overworldGenerator!==(item.current.overworldGenerator||'rwg2-smooth-291')&&editable(item,'poi'))next.poi='';
      send(item,'apply',{options:next});
    });
    item.reroll.on('click',function(){
      item.seed.setValue(mw.chunkbaseNH.randomSeed(item.seed.getValue()));apply.emit('click');
    });
    item.seed.on('enter',function(){apply.emit('click');});
    if(!item.fixed.has('seed'))item.seed.$input.on('blur',function(){if(item.seed.getValue()!==item.current.seed)apply.emit('click');});
    ['dim','layer'].forEach(function(key){item[key].on('change',function(){if(item.syncing)return;item.syncing=true;options(item,true);item.syncing=false;apply.emit('click');});});
    item.poi.on('change',function(){if(!item.syncing)apply.emit('click');});
    item.grid.on('change',function(){if(!item.syncing){item.current.grid=item.grid.isSelected();send(item,'grid',{visible:item.current.grid});}});
    item.retry=icon('重新载入地图','refresh');
    item.retry.on('click',function(){item.apply.setDisabled(true);item.reroll.setDisabled(true);mw.chunkbaseNH.retry(item);});
    item.toolbar.hidden=!item.toolbar.childElementCount;
    item.map=node.querySelector('.chunkbasenh-map');
    var footer=node.querySelector('.chunkbasenh-footer');
    item.x=new OO.ui.TextInputWidget({value:String(initial.x),inputMode:'numeric'});
    item.z=new OO.ui.TextInputWidget({value:String(initial.z),inputMode:'numeric'});
    function navigate(){
      var x=item.x.getValue().trim(),z=item.z.getValue().trim();
      if(!/^-?\d+$/.test(x)||!/^-?\d+$/.test(z)||Math.abs(Number(x))>29999000||Math.abs(Number(z))>29999000){status(item,'坐标需为 -29999000 至 29999000 的整数',true);return;}
      send(item,'navigate',{x:Number(x),z:Number(z)});
    }
    item.x.on('enter',navigate);item.z.on('enter',navigate);
    [item.x,item.z].forEach(function(w){w.$input.on('blur',function(){if(item.x.getValue()!==String(item.current.x)||item.z.getValue()!==String(item.current.z))navigate();});});
    function copy(text,success){if(!navigator.clipboard){status(item,'当前浏览器无法访问剪贴板',true);return;}navigator.clipboard.writeText(text).then(function(){status(item,success);},function(){status(item,'复制失败，请手动复制',true);});}
    item.copy=icon('复制地图中心坐标','copy');item.copy.on('click',function(){copy(item.current.x+' ~ '+item.current.z,'坐标已复制');});
    item.goto=icon('定位','rocket');item.goto.on('click',navigate);
    footer.replaceChildren(field(item.x,'X','chunkbasenh-coordinate'),field(item.z,'Z','chunkbasenh-coordinate'),item.goto.$element[0],item.copy.$element[0],field(item.grid,'网格','chunkbasenh-grid'),item.retry.$element[0]);
    item.overworldGenerator=new OO.ui.DropdownInputWidget({value:initial.overworldGenerator||'rwg2-smooth-291',disabled:!item.catalog,options:[{data:'rwg2-smooth-291',label:'RWG2 Smooth（2.9.1+ 修正版）'},{data:'rwg2-smooth',label:'RWG2 Smooth（2.9.0）'},{data:'rwg-alpha',label:'RWG-Alpha（2.3.0~2.8.4）'}]});
    item.overworldGenerator.on('change',function(){if(!item.syncing)apply.emit('click');});
    item.generatorField=field(item.overworldGenerator,'主世界生成模式','chunkbasenh-generator');
    footer.append(item.generatorField);
    var caption=node.querySelector('.chunkbasenh-caption');caption.tabIndex=-1;
    caption.replaceChildren(item.status);item.caption=caption;
    item.toolbar.removeAttribute('aria-busy');
    if(item.catalog)update(item,{type:'catalog',catalog:item.catalog});
    update(item,{type:'state',state:item.current});
  }
  function update(item,data){
    if(!item.controls)return;
    if(data.type==='catalog'){
      item.overworldGenerator.setDisabled(false);item.apply.setDisabled(false);item.reroll.setDisabled(false);item.catalog=data.catalog;item.syncing=true;
      if(!item.fixed.has('dim'))item.dim.setOptions(item.catalog.map(function(d){return {data:String(d.id),label:d.label+' ('+d.id+')'};}));
      item.dim.setValue(String(item.current.dim));options(item,false);item.syncing=false;
    }else if(data.type==='state'){
      var changed=item.dim.getValue()!==String(data.state.dim)||item.layer.getValue()!==data.state.layer;
      item.current=data.state;item.syncing=true;
      item.generatorField.hidden=item.fixed.has('worldgen')||Number(data.state.dim)!==0;
      if(data.state.overworldGenerator){
        item.overworldGenerator.setValue(data.state.overworldGenerator);
        if(!item.fixed.has('worldgen'))try{localStorage.setItem('chunkbasenh-overworld-generator',data.state.overworldGenerator);}catch(e){}
      }
      if(item.seed.getValue()===item.appliedSeed||item.seed.getValue()===data.state.seed)item.seed.setValue(data.state.seed);
      item.appliedSeed=data.state.seed;
      item.dim.setValue(String(data.state.dim));item.layer.setValue(data.state.layer);if(changed)options(item,false);item.poi.setValue(data.state.poi);item.grid.setSelected(!!data.state.grid);
      [item.x,item.z].forEach(function(w,index){if(document.activeElement!==w.$input[0])w.setValue(String(data.state[index?'z':'x']));});item.syncing=false;
    }else if(data.type==='status'){
      if(data.error){item.syncing=true;item.overworldGenerator.setValue(item.current.overworldGenerator||'rwg2-smooth-291');item.syncing=false;}
      status(item,data.message||'地图已就绪',data.error);
    }
    else if(data.type==='result')status(item,(data.truncated?'部分结果 · ':'')+data.count+' 个位置');
    else if(data.type==='release')item.caption.focus({preventScroll:true});
  }
  mw.hook('chunkbasenh.mount').add(mount);
  mw.hook('chunkbasenh.update').add(update);
}());
