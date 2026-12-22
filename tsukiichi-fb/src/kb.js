/* ---------- 文字を入れている間（タッチ端末）は、下のメニューをしまう。閉じたら、iPhone がずらしたページの位置を戻す ---------- */
(function () {
  var root = document.documentElement, t1 = 0, t2 = 0, TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function typing() {
    var a = document.activeElement; if (!a) return false;
    if (a.isContentEditable || a.tagName === 'TEXTAREA') return true;
    return a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|file|color|image)$/i.test(a.type || '');
  }
  function fit() { var k = TOUCH && typing(); root.classList.toggle('kbopen', k); if (!k && window.pageYOffset) window.scrollTo(0, 0); }
  function settle() { clearTimeout(t1); clearTimeout(t2); t1 = setTimeout(fit, 120); t2 = setTimeout(fit, 600); }
  document.addEventListener('focusin', fit);
  document.addEventListener('focusout', settle);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', settle);
  window.addEventListener('orientationchange', settle);
  window.addEventListener('pageshow', settle);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) settle(); });
})();
function toTop() { document.getElementById('scroller').scrollTop = 0; }
