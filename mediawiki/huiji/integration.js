/* The builder replaces this URL with a pinned, administrator-selected release. */
(function () {
  'use strict';
  var embedUrl = '__CHUNKBASENH_EMBED_URL__';
  var defaults = { dim: '0', layer: 'structure', poi: '', seed: '0', x: '0', z: '0', zoom: '1', filter: 'false', worldgen: '' };
  function prepare(node) {
    if (node.dataset.chunkbasenhPrepared === 'true') return true;
    try {
      var url = new URL(embedUrl);
      if (url.protocol !== 'https:' && !(url.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(url.hostname))) {
        throw new Error('地图资源需要 HTTPS 地址');
      }
      var fixed = [], values = {};
      Object.keys(defaults).forEach(function (key) {
        var value = String(node.getAttribute('data-' + key) || '').trim();
        if (value && ['dim', 'layer', 'poi', 'seed', 'worldgen'].indexOf(key) !== -1) fixed.push(key);
        values[key] = value || defaults[key];
      });
      var coords=String(node.getAttribute('data-coords')||'').trim();
      if(coords){
        var axes=coords.split(/[,，]/).map(function(value){return value.trim();});
        if(axes.length!==2||axes.some(function(value){return !/^-?\d+$/.test(value);}))throw new Error('coords 必须为 x,z 两个整数');
        values.x=axes[0];values.z=axes[1];
      }
      if (!/^(true|false)$/.test(values.filter)) throw new Error('filter 仅支持 true 或 false');
      if (values.worldgen && !/^(rwg2-291|rwg2|rwg)$/.test(values.worldgen)) throw new Error('worldgen 仅支持 rwg2-291、rwg2 或 rwg');
      if (!/^[+-]?\d{1,19}$/.test(values.seed)) throw new Error('seed 必须是有符号 64 位整数');
      var seed = BigInt(values.seed);
      if (BigInt.asIntN(64, seed) !== seed) throw new Error('seed 超出有符号 64 位整数范围');
      if (!/^-?\d{1,10}$/.test(values.dim)) throw new Error('dim 必须是数字维度 ID');
      ['x', 'z'].forEach(function (key) {
        if (!/^-?\d+$/.test(values[key]) || Math.abs(Number(values[key])) > 29999000) {
          throw new Error(key + ' 坐标必须是 ±29,999,000 内的整数');
        }
      });
      var zoom = Number(values.zoom);
      if (!isFinite(zoom) || zoom < 0.125 || zoom > 32) throw new Error('zoom 必须在 0.125 到 32 之间');
      if (values.poi.length > 2048 || values.poi.split(/[,，]/).length > 32) throw new Error('POI 最多支持 32 项');
      Object.keys(values).forEach(function (key) { node.dataset[key] = values[key]; });
      node.dataset.fixed = fixed.join(',');
      // Never accept a resource address supplied through article markup.
      node.dataset.embedUrl = url.href;
      node.dataset.chunkbasenhPrepared = 'true';
      node.replaceChildren();
      // The HTML placeholder reserves space only until the responsive UI mounts.
      if(node.style)node.style.minHeight = '';
      node.classList.add('chunkbasenh', 'calc-card');
      return true;
    } catch (error) {
      node.textContent = '地图暂不可用：' + error.message;
      node.setAttribute('role', 'status');
      return false;
    }
  }
  mw.chunkbaseNHIntegration = { selector: '.chunkbasenh-huiji', inlineControls: true, theme: 'dark', prepare: prepare };
}());
