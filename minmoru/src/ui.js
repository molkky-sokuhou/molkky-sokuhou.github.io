/* みんもる：画面の共通部品（明るさ・文字の大きさ・お知らせ・下から出る窓・コート図・版の自動切り替え） */
'use strict';
var LS = {
  get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  del: function (k) { try { localStorage.removeItem(k); } catch (e) {} }
};

/* ---------- 明るさ・文字の大きさ（端末で覚える。参加者画面と運営画面で共通） ---------- */
function applyLook() {
  var th = LS.get('mm_theme', null);
  if (!th) th = (window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
  document.documentElement.dataset.theme = th;
  document.documentElement.dataset.fs = String(LS.get('mm_fs', 0));
  var tb = document.querySelectorAll('[data-act="theme"]');
  tb.forEach(function (b) { b.textContent = th === 'dark' ? '明るく' : '暗く'; b.setAttribute('aria-label', th === 'dark' ? '明るい画面にする' : '暗い画面にする'); });
  var fb = document.querySelectorAll('[data-act="fs"]');
  var fsn = ['文字 標準', '文字 大', '文字 特大'][LS.get('mm_fs', 0)] || '文字 標準';
  fb.forEach(function (b) { b.textContent = fsn; });
}
function toggleTheme() { LS.set('mm_theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); applyLook(); }
function cycleFs() { LS.set('mm_fs', (LS.get('mm_fs', 0) + 1) % 3); applyLook(); }

/* ---------- お知らせ ---------- */
var toastT = 0;
function toast(msg, bad) {
  var t = $('toast'); if (!t) return;
  t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, bad ? 6000 : 3200);
}

/* ---------- 下から出る窓 ---------- */
var SHEET = null; // { id, token, onClose }
function openSheet(html, opts) {
  closeSheet(true);
  opts = opts || {};
  var bg = document.createElement('div'); bg.className = 'sheet-bg'; bg.id = 'sheetBg';
  bg.innerHTML = '<div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
  document.body.appendChild(bg);
  bg.addEventListener('click', function (e) { if (e.target === bg && !opts.sticky) closeSheet(); });
  SHEET = { id: opts.id || '', token: ENG.rid(10), onClose: opts.onClose || null, el: bg.firstChild };
  document.body.style.overflow = 'hidden';
  return SHEET;
}
function closeSheet(silent) {
  var bg = $('sheetBg'); if (bg) bg.remove();
  document.body.style.overflow = '';
  var s = SHEET; SHEET = null;
  if (s && s.onClose && !silent) s.onClose();
}
function sheetAlive(tok) { return SHEET && SHEET.token === tok; }
/* ページ内の確認（ブラウザの確認窓は使わない） */
function ask(title, bodyHtml, okLabel, opts) {
  opts = opts || {};
  return new Promise(function (res) {
    var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>' + esc(title) + '</h2><div>' + (bodyHtml || '') + '</div>' +
      '<div class="row" style="margin-top:14px"><button class="btn grow ' + (opts.danger ? 'warn' : 'primary') + '" data-ok>' + esc(okLabel || 'はい') + '</button><button class="btn" data-no>やめる</button></div>', { onClose: function () { res(false); } });
    sh.el.querySelector('[data-ok]').onclick = function () { SHEET.onClose = null; closeSheet(true); res(true); };
    sh.el.querySelector('[data-no]').onclick = function () { closeSheet(); };
    sh.el.querySelector('[data-x]').onclick = function () { closeSheet(); };
  });
}

/* ---------- コート図 ---------- */
/* map = { rows, cols, slots:[マスの番号…]（添字+1 がコート番号）, hq:'t0' など, wc, label } */
function cleanMap(m) {
  if (!m || !Array.isArray(m.slots)) return null;
  var rows = Math.max(1, Math.min(4, num(m.rows, 2))), cols = Math.max(1, Math.min(6, num(m.cols, 3)));
  var slots = m.slots.filter(function (x, i, a) { return Number.isInteger(x) && x >= 0 && x < rows * cols && a.indexOf(x) === i; });
  var pt = function (p) { return typeof p === 'string' && /^[tblr]\d$/.test(p) ? p : ''; };
  return { rows: rows, cols: cols, slots: slots, hq: pt(m.hq), wc: pt(m.wc), label: String(m.label || '').slice(0, 40) };
}
function mapHtml(m, opts) {
  m = cleanMap(m); if (!m) return '';
  opts = opts || {};
  var edit = opts.edit || '';
  var point = function (p) {
    var inner = (m.hq === p ? '<span class="hq">本部</span>' : '') + (m.wc === p ? '<span class="wc">トイレ</span>' : '');
    if (edit === 'hq' || edit === 'wc') {
      var on = m[edit] === p;
      return '<button type="button" class="pt" data-pt="' + p + '" aria-pressed="' + on + '" aria-label="' + (edit === 'hq' ? '本部' : 'トイレ') + 'をここに">' + (inner || '＋') + '</button>';
    }
    return '<div class="pt">' + inner + '</div>';
  };
  var cols = 'grid-template-columns:repeat(' + m.cols + ',minmax(0,1fr))';
  var top = '<div class="edge" style="grid-template-columns:40px repeat(' + m.cols + ',minmax(0,1fr)) 40px"><div></div>';
  var bot = top;
  for (var c = 0; c < m.cols; c++) { top += point('t' + c); bot += point('b' + c); }
  top += '<div></div></div>'; bot += '<div></div></div>';
  var left = '<div class="side" style="grid-template-rows:repeat(' + m.rows + ',minmax(0,1fr))">', right = left;
  for (var r = 0; r < m.rows; r++) { left += point('l' + r); right += point('r' + r); }
  left += '</div>'; right += '</div>';
  var cells = '';
  for (var i = 0; i < m.rows * m.cols; i++) {
    var no = m.slots.indexOf(i) + 1;
    var cls = 'cell' + (no ? ' on' : '') + (opts.mine && opts.mine === no ? ' mine' : '');
    var lab = (Math.floor(i / m.cols) + 1) + '段目・左から' + (i % m.cols + 1) + '番目　' + (no ? no + 'コート' : '使わない');
    var inner = no ? '<b>' + no + '</b>' : '–';
    cells += edit === 'court' ? '<button type="button" class="' + cls + '" data-cell="' + i + '" aria-label="' + lab + '">' + inner + '</button>' : '<div class="' + cls + '" role="img" aria-label="' + lab + '">' + inner + '</div>';
  }
  return '<div class="cmap">' + top + '<div class="mid">' + left + '<div class="field" style="' + cols + '">' + cells + '</div>' + right + '</div>' + bot + '</div>' +
    '<div class="cmap-cap">' + (m.label ? esc(m.label) + '　' : '') + '数字＝コート番号' + (opts.mine ? '　黄色の枠＝あなたのコート' : '') + '</div>';
}

/* ---------- 版の自動切り替え ---------- */
var verBusy = null; // 入れ替えを待つ理由を返す関数（送信中など）
function checkVersion(manual) {
  if (window.__PREVIEW || VER === '__VER__' || location.protocol === 'file:') { if (manual) location.reload(); return; }
  fetch('version.json?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
    if (!j || !j.v) { if (manual) location.reload(); return; }
    if (j.v === VER) { if (manual) location.reload(); return; }
    var why = verBusy && verBusy();
    if (why && !manual) return; // 送信中・入力中はあとで
    var tried = sessionStorage.getItem('mm_ver_try');
    if (tried === j.v && !manual) return;
    try { sessionStorage.setItem('mm_ver_try', j.v); } catch (e) {}
    toast('新しい版（' + j.v + '）に切り替えます');
    setTimeout(function () { location.replace(location.pathname + '?v=' + encodeURIComponent(j.v) + location.hash); }, 900);
  }).catch(function () { if (manual) location.reload(); });
}
function startVersionWatch() {
  checkVersion(false);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') checkVersion(false); });
  setInterval(function () { if (document.visibilityState === 'visible') checkVersion(false); }, 5 * 60 * 1000);
}
