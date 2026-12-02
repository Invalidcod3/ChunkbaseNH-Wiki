// The source iframe uses the same existing Wiki CSS library as its parent.
if (parent !== window) {
  const library = document.createElement('link');
  library.rel = 'stylesheet';
  library.href = new URL('/load.php?modules=ext.gadget.OreUICSS&only=styles', parent.location.origin).href;
  const layout = document.createElement('link');
  layout.rel = 'stylesheet';
  layout.href = '__FRAME_UI_CSS__';
  library.onload = function () {
    document.documentElement.classList.add('chunkbasenh-ore-map');
    document.querySelectorAll('#zoom-controls button, #detail button, #map-info summary').forEach(button => {
      button.classList.add('ore-button', 'ore-control-compact');
    });
    const copy = document.getElementById('detail-copy');
    const icon = document.createElement('span');
    icon.className = 'chunkbasenh-detail-copy-icon';
    icon.setAttribute('aria-hidden', 'true');
    copy.append(icon);
    document.getElementById('detail').classList.add('ore-frame');
    document.querySelector('.map-info-content').classList.add('ore-frame');
    const legendChevron = document.createElement('span');
    legendChevron.className = 'chunkbasenh-legend-chevron';
    legendChevron.setAttribute('aria-hidden', 'true');
    document.querySelector('#map-info summary').prepend(legendChevron);
    const variables = ['--brand-primary','--well','--ui-surface-alt','--ui-text','--ui-text-muted','--ui-text-faint','--ui-line-strong'];
    function syncTheme() {
      const source = parent.document.documentElement;
      const scheme = source.getAttribute('data-gtnh-color-scheme');
      if (scheme) document.documentElement.setAttribute('data-gtnh-color-scheme', scheme);
      else document.documentElement.removeAttribute('data-gtnh-color-scheme');
      const style = parent.getComputedStyle(source);
      variables.forEach(name => document.documentElement.style.setProperty(name, style.getPropertyValue(name)));
    }
    syncTheme();
    const theme = new MutationObserver(syncTheme);
    theme.observe(parent.document.documentElement, {attributes:true, attributeFilter:['data-gtnh-color-scheme','class','style']});
    const systemTheme = matchMedia('(prefers-color-scheme: dark)');
    systemTheme.addEventListener('change', syncTheme);
    window.__chunkbaseNHDisposeUI = () => { theme.disconnect(); systemTheme.removeEventListener('change', syncTheme); };
    addEventListener('pagehide', window.__chunkbaseNHDisposeUI, {once:true});
  };
  document.head.append(library, layout);
}
