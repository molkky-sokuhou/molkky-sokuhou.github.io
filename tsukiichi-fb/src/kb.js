/* ---------- 下のメニューを画面の下にとどめる（iPhone で文字を入れたあと・画面の帯が出入りしたあとに、メニューが浮いて見える件） ---------- */
(function () {
  var NAV = '#bnav, #tabs', vv = window.visualViewport, root = document.documentElement, t1 = 0, t2 = 0, raf = 0, TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function nav() { return document.querySelector(NAV); }
  function typing() {
    var a = document.activeElement; if (!a) return false;
    if (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') return true;
    return a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|file|color|image)$/i.test(a.type || '');
  }
  function fit() {
    raf = 0; var n = nav(); if (!n) return;
    var k = typing() && TOUCH; root.classList.toggle('kbopen', k);
    n.style.transform = '';
  }
  function soon() { if (!raf) raf = requestAnimationFrame(fit); }
  function settle() {   // キーボードが閉じたあと：位置を計算し直させる
    clearTimeout(t1); clearTimeout(t2);
    t1 = setTimeout(function () { fit(); var n = nav(); if (n && !typing()) { n.style.display = 'none'; void n.offsetHeight; n.style.display = ''; } }, 120);
    t2 = setTimeout(fit, 450);
  }
  if (vv) { vv.addEventListener('resize', soon); vv.addEventListener('scroll', soon); }
  window.addEventListener('scroll', soon, { passive: true });
  document.addEventListener('focusin', soon);
  document.addEventListener('focusout', function (e) { var a = e.target; soon(); if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable)) settle(); });
  window.addEventListener('orientationchange', settle);
  window.addEventListener('pageshow', settle);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) settle(); });
})();
function toTop() { window.scrollTo(0, 0); }
