(function () {
  'use strict';
  var layerNames = { structure: '结构', ore: '矿脉', fluid: '流体', biome: '生物群系' };
  var searchSequence = 0;
  function poiLabel(entry) { return entry.label + (entry.kind === 'crop' ? ' · ' + entry.via : '') + (entry.kind === 'vegetation' || entry.kind === 'crop' ? ' · ' + entry.count + ' 个群系' : ''); }
  function element(tag, className, text) {
    var node = document.createElement(tag);
    node.className = className || '';
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function button(text, callback) {
    var node = element('button', 'chunkbasenh-button ore-button ore-control-compact', text);
    node.type = 'button';
    node.addEventListener('click', callback);
    return node;
  }
  function iconButton(label, name, callback, text) {
    var node = button(text || '', callback);
    node.classList.add('chunkbasenh-icon-button', 'chunkbasenh-' + name);
    if (text) node.classList.add('chunkbasenh-text-button');
    node.setAttribute('aria-label', label);
    node.title = label;
    var icon = element('span', 'chunkbasenh-button-icon');
    icon.setAttribute('aria-hidden', 'true');
    node.append(icon);
    return node;
  }
  function field(label, input) {
    var wrapper = element('label', 'calc-field chunkbasenh-field');
    input.setAttribute('aria-label', label);
    wrapper.append(element('span', 'calc-field-label', label), input);
    return wrapper;
  }
  function setOptions(select, options, value) {
    var key = JSON.stringify(options);
    if (select.chunkbaseOptionsKey !== key) {
      select.replaceChildren();
      options.forEach(function (entry) {
        var option = element('option', '', entry.label);
        option.value = String(entry.value);
        select.append(option);
      });
      select.chunkbaseOptionsKey = key;
    }
    var wanted = String(value === undefined ? '' : value);
    select.value = options.some(function (entry) { return String(entry.value) === wanted; })
      ? wanted : options.length ? String(options[0].value) : '';
  }
  function editable(item, key) { return !item.fixed.has(key) || (key === 'poi' && item.filter); }
  // OreUI owns control rendering. init also synchronizes native select values
  // without dispatching change, so map state reports cannot resubmit a query.
  function syncOreUI(item) {
    var ui = item.ui, library = window.OreUI;
    if (!ui || !library || !library.init) return;
    if (!ui.oreReady) {
      ['seed', 'x', 'z', 'biomeQuery'].forEach(function (key) { if (ui[key]) ui[key].classList.add('ore-textfield', 'ore-control-compact'); });
      ['dim', 'layer', 'poi', 'overworldGenerator'].forEach(function (key) { if (ui[key]) ui[key].classList.add('ore-dropdown', 'ore-control-compact'); });
      item.node.classList.add('ore-frame');
      ui.oreReady = true;
    }
    var signature = ['seed', 'dim', 'layer', 'poi', 'overworldGenerator'].map(function (key) {
      var input = ui[key];
      return input ? [key, input.chunkbaseOptionsKey, key === 'seed' ? '' : input.value, !!input.disabled] : null;
    });
    signature = JSON.stringify(signature);
    if (signature === ui.oreSignature) return;
    library.init(item.node);
    ui.oreSignature = signature;
  }
  function send(item, type, payload) { mw.chunkbaseNH.send(item, type, payload); }
  function status(item, message, error) {
    item.status.textContent = message;
    item.status.classList.toggle('is-error', !!error);
    if (item.caption) item.caption.hidden = !error;
  }
  function refreshOptions(item, reset) {
    var ui = item.ui;
    if (!item.catalog) return;
    var dim = ui.dim ? ui.dim.value : item.current.dim;
    var current = item.catalog.filter(function (entry) { return String(entry.id) === String(dim); })[0];
    if (!current) return;
    var layer = ui.layer ? ui.layer.value : item.current.layer;
    if (ui.layer) {
      setOptions(ui.layer, current.layers.map(function (key) { return { value: key, label: layerNames[key] }; }), layer);
      layer = ui.layer.value;
    }
    if (ui.poi) {
      var options = current.options[layer] || [];
      var all = item.poiScope ? options.map(function (entry) { return entry.id; }).join(',') : '';
      setOptions(ui.poi, [{ value: all, label: '全部' }].concat(options.filter(function (entry) {
        return entry.id !== all;
      }).map(function (entry) { return { value: entry.id, label: poiLabel(entry) }; })), reset ? all : ui.poi.value);
    }
    if (ui.biomeField) {
      ui.biomeField.hidden = layer !== 'biome';
      var candidates = current.options.biome || [];
      var signature = JSON.stringify(candidates);
      if (ui.biomeCandidatesKey !== signature) {
        ui.biomeCandidates.replaceChildren();
        candidates.forEach(function (entry) {
          var option = element('option', '', poiLabel(entry));
          option.value = entry.id; ui.biomeCandidates.append(option);
        });
        ui.biomeCandidatesKey = signature;
      }
      if (reset) ui.biomeQuery.value = '';
    }
  }
  function mount(item) {
    if (item.ui) return;
    var ui = item.ui = {}, node = item.node;
    var toolbar = node.querySelector('.chunkbasenh-toolbar');
    var footer = node.querySelector('.chunkbasenh-footer');
    var caption = node.querySelector('.chunkbasenh-caption');
    footer.tabIndex = -1;
    caption.hidden = true;
    item.caption = caption;
    var heading = node.querySelector('.chunkbasenh-heading');
    if (!heading) { heading = element('div', 'chunkbasenh-heading'); node.prepend(heading); }
    heading.replaceChildren();
    var brand = element('div', 'chunkbasenh-brand');
    brand.append(element('strong', 'chunkbasenh-title', 'ChunkbaseNH'), element('span', 'chunkbasenh-subtitle', '种子地图'));
    ui.headingTools = element('div', 'chunkbasenh-heading-tools');
    ui.context = element('div', 'chunkbasenh-context'); ui.context.hidden = true;
    ['dimension','layer'].forEach(function(key){
      var row=element('div','chunkbasenh-context-row');
      var icon=ui[key+'ContextIcon']=element(key==='dimension'?'img':'span','chunkbasenh-context-icon');
      icon.setAttribute('aria-hidden','true');if(key==='dimension')icon.alt='';
      var name=ui[key+'ContextName']=element('span','chunkbasenh-context-name');
      row.append(element('span','chunkbasenh-context-label',key==='dimension'?'维度':'图层'),icon,name);
      ui.context.append(row);
    });
    ui.headingTools.append(ui.context); heading.append(brand, ui.headingTools);
    function apply(poi) {
      if (!item.catalog || !item.ready) return;
      ui.oreSignature = null;
      var next = { x: item.current.x, z: item.current.z, zoom: item.current.zoom, grid: !!item.current.grid, overworldGenerator:ui.overworldGenerator.value };
      if (item.initial.worldgen) next.worldgen = item.initial.worldgen;
      ['seed', 'dim', 'layer', 'poi'].forEach(function (key) {
        next[key] = ui[key] ? ui[key].value : item.initial[key];
      });
      if (typeof poi === 'string') next.poi = poi;
      if(next.overworldGenerator!==(item.current.overworldGenerator||'rwg2-smooth-291')&&editable(item,'poi'))next.poi='';
      if (!/^[+-]?\d{1,19}$/.test(next.seed)) { status(item, '种子必须为有符号 64 位整数', true); return; }
      var seed = BigInt(next.seed);
      if (BigInt.asIntN(64, seed) !== seed) { status(item, '种子超出有符号 64 位整数范围', true); return; }
      next.seed = seed.toString();
      if (Object.keys(next).every(function (key) { return String(next[key]) === String(item.current[key]); })) return;
      var requestKey = JSON.stringify(next);
      if (ui.pendingApply === requestKey) return;
      ui.pendingApply = requestKey;
      send(item, 'apply', { options: next });
    }
    ['seed', 'poi', 'dim', 'layer'].forEach(function (key) {
      if (!editable(item, key)) return;
      var input = element(key === 'seed' ? 'input' : 'select', 'chunkbasenh-input');
      if (key === 'seed') {
        input.type = 'text'; input.inputMode = 'numeric'; input.autocomplete = 'off';
        input.value = item.current.seed;
        input.placeholder = '输入世界种子';
        input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); apply(); } });
        input.addEventListener('blur', function () { if (input.value !== String(item.current.seed)) apply(); });
      } else {
        setOptions(input, [{ value: item.current[key], label: key === 'poi' ? '全部' : String(item.current[key]) }], item.current[key]);
        input.addEventListener('change', function () { if (key !== 'poi') refreshOptions(item, true); apply(); });
      }
      input.disabled = true;
      ui[key] = input;
      var wrapper = field(({ seed: '世界种子', dim: '维度', layer: '图层', poi: '筛选' })[key], input);
      wrapper.classList.add('chunkbasenh-' + key + '-field');
      if (key === 'seed') {
        wrapper.classList.add('chunkbasenh-seed-field');
        ui.reroll = iconButton('随机种子', 'dice', function () { input.value = mw.chunkbaseNH.randomSeed(input.value); apply(); });
        ui.reroll.disabled = true;
        var group = element('div', 'chunkbasenh-seed-group');
        group.append(wrapper, ui.reroll); toolbar.append(group);
      } else toolbar.append(wrapper);
    });
    if (ui.poi) {
      ui.biomeQuery = element('input', 'chunkbasenh-input');
      ui.biomeQuery.type = 'text'; ui.biomeQuery.value = ''; ui.biomeQuery.autocomplete = 'off';
      ui.biomeQuery.placeholder = '输入群系、植被或作物 ID / 名称';
      ui.biomeQuery.title = '支持花、树木、菜园、果树及潘马斯作物；多个 ID 用逗号分隔，按 Enter 筛选';
      ui.biomeCandidates = element('datalist');
      ui.biomeCandidates.id = 'chunkbasenh-biome-candidates-' + (++searchSequence);
      ui.biomeQuery.setAttribute('list', ui.biomeCandidates.id);
      function applyBiomeQuery() {
        if (!item.catalog || !item.ready) return;
        var dim = ui.dim ? ui.dim.value : item.current.dim;
        var current = item.catalog.filter(function (entry) { return String(entry.id) === String(dim); })[0];
        var available = current && current.options.biome || [];
        var text = ui.biomeQuery.value.trim(), tokens = text ? text.split(/[,，]/) : [], ids = [];
        var normalize = function (value) { return String(value).normalize('NFKC').toLowerCase().replace(/\s+/g, ''); };
        if (tokens.length > 32 || text.length > 2048) { status(item, '筛选最多支持 32 项', true); return; }
        for (var i = 0; i < tokens.length; i++) {
          var token = tokens[i].trim();
          var exact = available.filter(function (entry) { return entry.id.toLowerCase() === token.toLowerCase(); });
          var matches = exact.length ? exact : available.filter(function (entry) {
            return (entry.aliases || [entry.id, entry.label]).some(function (alias) { return normalize(alias) === normalize(token); });
          });
          if (matches.length !== 1) { status(item, matches.length ? '名称不唯一，请输入完整 ID：' + token : '当前维度或文章范围没有此群系 / 植被：' + token, true); return; }
          if (ids.indexOf(matches[0].id) < 0) ids.push(matches[0].id);
        }
        apply(ids.join(',') || item.poiScope || '');
      }
      ui.biomeQuery.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); applyBiomeQuery(); }
      });
      ui.biomeApply = button('筛选', applyBiomeQuery);
      ui.biomeApply.setAttribute('aria-label', '应用群系筛选');
      ui.biomeQuery.disabled = ui.biomeApply.disabled = true;
      ui.biomeField = field('群系 / 植被', ui.biomeQuery);
      ui.biomeField.classList.add('chunkbasenh-biome-query-field');
      ui.biomeField.hidden = true;
      ui.biomeField.append(ui.biomeApply, ui.biomeCandidates); toolbar.append(ui.biomeField);
    }
    toolbar.hidden = !toolbar.childElementCount;
    toolbar.dataset.selectCount = String(['poi', 'dim', 'layer'].filter(function (key) { return !!ui[key]; }).length);
    function navigate() {
      var x = ui.x.value.trim(), z = ui.z.value.trim();
      if (!/^-?\d+$/.test(x) || !/^-?\d+$/.test(z) || Math.abs(Number(x)) > 29999000 || Math.abs(Number(z)) > 29999000) {
        status(item, '坐标需为 -29999000 至 29999000 的整数', true); return;
      }
      x = Number(x); z = Number(z);
      var requestKey = x + ',' + z;
      if ((x === Number(item.current.x) && z === Number(item.current.z)) || ui.pendingNavigate === requestKey) return;
      ui.pendingNavigate = requestKey;
      send(item, 'navigate', { x: x, z: z });
    }
    var coordinates = element('div', 'chunkbasenh-coordinates');
    coordinates.append(element('span', 'chunkbasenh-coordinate-label', '中心坐标'));
    footer.append(coordinates);
    ['x', 'z'].forEach(function (key) {
      var input = ui[key] = element('input', 'chunkbasenh-input chunkbasenh-coordinate');
      input.type = 'text'; input.inputMode = 'numeric'; input.value = String(item.current[key]);
      input.addEventListener('keydown', function (event) { if (event.key === 'Enter') { event.preventDefault(); navigate(); } });
      input.addEventListener('blur', function () { if (input.value !== String(item.current[key])) navigate(); });
      coordinates.append(field(key.toUpperCase(), input));
    });
    var actions = element('div', 'chunkbasenh-actions');
    footer.append(actions);
    actions.append(iconButton('复制坐标', 'copy', function () {
      var text = item.current.x + ' ~ ' + item.current.z;
      if (!navigator.clipboard) { status(item, '请复制坐标：' + text); return; }
      navigator.clipboard.writeText(text).then(function () { status(item, '坐标已复制'); }, function () { status(item, '请复制坐标：' + text); });
    }, '复制'));
    ui.grid = iconButton('地图网格', 'grid', function () {
      item.current.grid = !item.current.grid;
      ui.grid.setAttribute('aria-pressed', String(item.current.grid));
      send(item, 'grid', { visible: item.current.grid });
    }, '网格');
    actions.append(ui.grid, iconButton('重载地图', 'refresh', function () {
      ['seed', 'dim', 'layer', 'poi', 'reroll', 'overworldGenerator', 'biomeQuery', 'biomeApply'].forEach(function (key) { if (ui[key]) ui[key].disabled = true; });
      item.catalog = null;
      ui.pendingApply = ui.pendingNavigate = null;
      status(item, '正在重新连接地图…'); mw.chunkbaseNH.retry(item);
      syncOreUI(item);
    }, '重载'));
    ui.overworldGenerator=element('select','chunkbasenh-input');
    setOptions(ui.overworldGenerator,[{value:'rwg2-smooth-291',label:'RWG2 Smooth（2.9.1+ 修正版）'},{value:'rwg2-smooth',label:'RWG2 Smooth（2.9.0）'},{value:'rwg-alpha',label:'RWG-Alpha（2.3.0~2.8.4）'}],item.current.overworldGenerator||'rwg2-smooth-291');
    ui.overworldGenerator.disabled=!item.catalog;
    ui.overworldGenerator.addEventListener('change',apply);
    var secondary=ui.secondary=element('div','chunkbasenh-secondary');footer.append(secondary);
    var generatorField=ui.generatorField=field('生成模式',ui.overworldGenerator);
    ui.overworldGenerator.setAttribute('aria-label','主世界生成模式');
    generatorField.classList.add('chunkbasenh-generator-field');
    ui.generatorAtTop=!ui.poi&&!ui.dim&&!ui.layer;
    (ui.generatorAtTop?toolbar:secondary).append(generatorField);
    var fullMap=element('div','chunkbasenh-full-map');
    var fullMapLink=element('a','','ChunkbaseNH');
    fullMapLink.href='https://chunkbasenh.beyomoes.com/';
    fullMapLink.target='_blank';fullMapLink.rel='noopener noreferrer';
    fullMap.append(element('span','','如需要更完整的种子地图体验，请前往 '),fullMapLink);
    footer.append(fullMap);
    if (item.catalog) update(item, { type: 'catalog' });
    update(item, { type: 'state', state: item.current });
  }
  function update(item, data) {
    var ui = item.ui;
    if (!ui) return;
    if (data.type === 'catalog') {
      ui.pendingApply = ui.pendingNavigate = null;
      ['seed', 'dim', 'layer', 'poi', 'reroll', 'overworldGenerator', 'biomeQuery', 'biomeApply'].forEach(function (key) { if (ui[key]) ui[key].disabled = false; });
      if (ui.dim) setOptions(ui.dim, item.catalog.map(function (d) { return { value: d.id, label: d.label + ' (' + d.id + ')' }; }), item.current.dim);
      refreshOptions(item, false);
    } else if (data.type === 'state') {
      var state = data.state;
      if(state.overworldGenerator){
        ui.overworldGenerator.value=state.overworldGenerator;
        if (!item.initial.worldgen) try{localStorage.setItem('chunkbasenh-overworld-generator',state.overworldGenerator);}catch(e){}
      }
      if (ui.pendingNavigate === Number(state.x) + ',' + Number(state.z)) ui.pendingNavigate = null;
      if (ui.pendingApply) {
        var pending = JSON.parse(ui.pendingApply);
        if (Object.keys(pending).every(function (key) { return String(pending[key]) === String(state[key]); })) ui.pendingApply = null;
      }
      if (ui.seed && (ui.seed.value === ui.appliedSeed || ui.seed.value === String(state.seed))) ui.seed.value = state.seed;
      ui.appliedSeed = String(state.seed);
      if (ui.dim) ui.dim.value = String(state.dim);
      if (ui.layer) ui.layer.value = state.layer;
      refreshOptions(item, false);
      if (ui.poi) {
        var selected = state.poi || (item.poiScope || '');
        if (selected && !Array.from(ui.poi.children).some(function (option) { return option.value === selected; })) {
          var combined = element('option', '', '组合筛选（' + selected.split(',').length + ' 项）');
          combined.value = selected; ui.poi.append(combined);
        }
        ui.poi.value = selected;
      }
      if (ui.biomeQuery && state.layer === 'biome' && ui.appliedBiomePoi !== state.poi) {
        ui.biomeQuery.value = state.poi || ''; ui.appliedBiomePoi = state.poi;
      }
      ['x', 'z'].forEach(function (key) { if (document.activeElement !== ui[key]) ui[key].value = String(state[key]); });
      ui.grid.setAttribute('aria-pressed', String(!!state.grid));
    } else if (data.type === 'status') {
      if (data.error) {ui.pendingApply = ui.pendingNavigate = null;ui.overworldGenerator.value=item.current.overworldGenerator||'rwg2-smooth-291';}
      status(item, data.message || '地图已就绪', data.error);
    }
    else if (data.type === 'result') status(item, (data.truncated ? '部分结果 · ' : '') + data.count + ' 个位置');
    else if (data.type === 'release') item.node.querySelector('.chunkbasenh-footer').focus({ preventScroll: true });
    ui.generatorField.hidden = !!item.initial.worldgen || Number(item.current.dim) !== 0;
    ui.secondary.hidden=ui.generatorAtTop||ui.generatorField.hidden;
    item.node.querySelector('.chunkbasenh-toolbar').hidden=ui.generatorAtTop&&!ui.seed&&ui.generatorField.hidden;
    var dimension=item.catalog&&item.catalog.filter(function(d){return String(d.id)===String(item.current.dim);})[0];
    ui.context.hidden=!dimension;
    ui.dimensionContextName.textContent=dimension?dimension.label:'';
    ui.dimensionContextIcon.hidden=!dimension||!dimension.icon;
    if(dimension&&dimension.icon&&ui.dimensionContextIcon.getAttribute('src')!==dimension.icon)ui.dimensionContextIcon.src=dimension.icon;
    ui.layerContextName.textContent=layerNames[item.current.layer]||item.current.layer;
    ui.layerContextIcon.className='chunkbasenh-context-icon chunkbasenh-context-layer chunkbasenh-layer-'+item.current.layer;
    syncOreUI(item);
  }
  mw.hook('chunkbasenh.oreui').add(function () { mw.chunkbaseNH.instances.forEach(syncOreUI); });
  mw.hook('chunkbasenh.mount').add(mount);
  mw.hook('chunkbasenh.update').add(update);
}());
