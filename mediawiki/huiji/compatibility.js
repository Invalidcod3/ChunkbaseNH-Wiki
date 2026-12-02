// Runs inside the generated wrapper, before any modern runtime APIs are used.
if (typeof BigInt !== 'function' || typeof structuredClone !== 'function' ||
    typeof IntersectionObserver !== 'function' || typeof ResizeObserver !== 'function' ||
    typeof MutationObserver !== 'function' || typeof Worker !== 'function' ||
    typeof AbortController !== 'function' || typeof Map !== 'function' ||
    typeof Set !== 'function' || typeof Promise !== 'function' ||
    typeof URL !== 'function' || typeof URLSearchParams !== 'function' ||
    !window.crypto || typeof window.crypto.getRandomValues !== 'function' ||
    typeof Element.prototype.replaceChildren !== 'function') {
    var showUnsupported = function ($content) {
        $content.find('.chunkbasenh-huiji').addBack('.chunkbasenh-huiji').each(function () {
            this.textContent = '当前浏览器缺少地图所需功能，请更新浏览器后重试。';
            this.setAttribute('role', 'status');
        });
    };
    mw.hook('wikipage.content').add(showUnsupported);
    $(function () { showUnsupported($(document)); });
    return;
}
