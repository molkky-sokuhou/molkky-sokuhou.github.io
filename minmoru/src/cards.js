/* みんもる：結果の画像（運営だけ）。成績表・全試合の結果・リーグ表 */
'use strict';
var IMG = { blob: null, name: '' };
var CF = '"Hiragino Sans","Hiragino Kaku Gothic ProN","BIZ UDPGothic","Yu Gothic","Meiryo","Noto Sans JP",sans-serif';
function cardCanvas(W, H) { var c = document.createElement('canvas'); var s = 1; if (W * H > 16000000) s = Math.sqrt(16000000 / (W * H)); c.width = Math.floor(W * s); c.height = Math.floor(H * s); var x = c.getContext('2d'); x.scale(s, s); return { c: c, x: x }; }
/* 区切り（・／→、空白）のあとで折り返す。1つの区切りが長すぎるときだけ文字の途中で */
function wrapText(x, text, maxW) {
  var toks = String(text).match(/[^・／→、 　（]+[・／→、 　]*|（[^）]*）[・／→、 　]*|./g) || [''];
  var out = [], line = '';
  toks.forEach(function (tk) {
    if (x.measureText(line + tk).width <= maxW) { line += tk; return; }
    if (line) { out.push(line); line = ''; }
    if (x.measureText(tk).width <= maxW) { line = tk; return; }
    Array.from(tk).forEach(function (ch) { if (x.measureText(line + ch).width > maxW && line) { out.push(line); line = ch; } else line += ch; });
  });
  if (line) out.push(line);
  return out.length ? out : [''];
}
function cardHead(x, W, D, sub) {
  x.fillStyle = '#ece2cd'; x.fillRect(0, 0, W, 9999);
  x.fillStyle = '#d8121a'; x.font = '900 54px ' + CF; x.textBaseline = 'top';
  x.fillStyle = '#1c2a4e'; x.fillText(D.doc.name, 43, 43); x.fillStyle = '#d8121a'; x.fillText(D.doc.name, 40, 40);
  x.fillStyle = '#1d2230'; x.font = '700 28px ' + CF; x.fillText(dateJa(D.doc.date) + (D.doc.cardDay ? '　' : '　第' + (D.doc.gno || 1) + 'ゲーム ' + unitName(D.cfg.unit) + '　') + sub, 40, 110);
  x.font = '500 24px ' + CF; x.fillStyle = '#565a68';
  var l = wrapText(x, D.doc.cardDay || fmtJa(D.cfg) + '／' + matchJa(D.cfg), W - 80);
  l.forEach(function (s, i) { x.fillText(s, 40, 150 + i * 32); });
  return 150 + l.length * 32 + 16;
}
/* 出す先：開いている窓の中の枠、なければ画面の枠 */
function imgOut() { return (SHEET && SHEET.el.querySelector('[data-out]')) || $('imgout'); }
function makeImage(kind, D0) {
  if (kind === 'day') return makeDayImage();
  var D = D0 || S.D; if (!D) return;
  var W = 1080, out = imgOut();
  /* 確定した順位と試合の合計が合わないときは作らない */
  if (kind === 'rank' && D.doc.final) {
    var bad = D.doc.final.some(function (f) { return !D.teams[f.id]; });
    if (bad) { if (out) out.innerHTML = '<div class="note bad">最終順位のチームが今のチームと合いません。ゲームを進行中に戻して、もう一度終えてください。</div>'; return; }
  }
  var meas = cardCanvas(10, 10).x, rows = [], y0 = 0;
  var lines = []; // {t, font, color, x, h, bg}
  var add = function (t, font, color, xx, h, extra) { lines.push(Object.assign({ t: t, font: font, color: color, x: xx, h: h }, extra || {})); };
  if (kind === 'rank') {
    var list = D.doc.final || finalPlaces(D);
    list.forEach(function (f) {
      var st = teamStats(D, f.id);
      add(teamName(D, f.id), '800 34px ' + CF, '#1d2230', 150, 46, { place: f.place || '—', top: true });
      var mem = memOf(D, f.id);
      meas.font = '500 24px ' + CF;
      if (mem) wrapText(meas, mem, W - 200).forEach(function (s) { add(s, '500 24px ' + CF, '#565a68', 150, 32); });
      add(st.w + '勝' + (st.d ? st.d + '分' : '') + st.l + '敗' + (rateJa(D, f.id) ? '　' + rateJa(D, f.id) : '') + (D.cfg.input !== 'win' ? '　総得点 ' + st.pt : ''), '600 24px ' + CF, '#1b7543', 150, 40, { gap: true });
      /* 1チーム分の枠の高さ */
      var i0 = lines.length - 1; while (i0 >= 0 && lines[i0].place === undefined) i0--;
      var hsum = 0; for (var q = i0; q < lines.length; q++) hsum += lines[q].h;
      lines[i0].block = hsum + 8;
    });
  } else if (kind === 'games') {
    var last = null;
    D.all.forEach(function (m) {
      if (m.n !== last) { add('第' + m.n + '試合', '900 32px ' + CF, '#d8121a', 40, 50, { rule: true }); last = m.n; }
      var head = m.c + 'コート' + ((m.stage || m.title) ? '　' + [m.stage, m.title].filter(Boolean).join(' ') : '');
      add(head, '700 22px ' + CF, '#565a68', 60, 32);
      m.t.forEach(function (id, i) {
        var nm = id ? teamName(D, id) : (m.ph && m.ph[i]) || '未定';
        var win = m.ev.done && (m.k === 2 ? m.ev.win === i : m.ev.place[i] === 1);
        var sc = m.ev.done ? (m.ev.hasPts ? (m.s || []).map(function (s) { return s.p ? s.p[i] : ''; }).join(' / ') : m.ev.wo ? (m.ev.win === i ? '不戦勝' : '') : win ? '勝ち' : '') : '';
        add((win ? '◎ ' : '　 ') + nm, (win ? '800' : '600') + ' 28px ' + CF, win ? '#1b7543' : '#1d2230', 60, 38, { right: sc });
        var mem = id ? memOf(D, id) : '';
        meas.font = '500 22px ' + CF;
        if (mem) wrapText(meas, mem, W - 260).forEach(function (s) { add(s, '500 22px ' + CF, '#565a68', 110, 30); });
      });
      add('', '500 10px ' + CF, '#000', 0, 14);
    });
  } else if (kind === 'league') {
    return makeLeagueImage(D);
  }
  var H = 0; lines.forEach(function (l) { H += l.h + (l.gap ? 22 : 0); });
  var top = 0; { var tmp = cardCanvas(W, 10); top = cardHead(tmp.x, W, D, kind === 'rank' ? '最終順位' : '全試合の結果'); }
  var cv = cardCanvas(W, top + H + 60), x = cv.x;
  cardHead(x, W, D, kind === 'rank' ? '最終順位' : '全試合の結果');
  var y = top;
  lines.forEach(function (l) {
    if (l.rule) { x.fillStyle = '#6b6440'; x.fillRect(40, y + 2, W - 80, 3); y += 10; }
    if (l.place !== undefined) { x.fillStyle = '#fffdf6'; x.strokeStyle = '#cfc3a8'; x.lineWidth = 2; x.beginPath(); if (x.roundRect) x.roundRect(30, y - 12, W - 60, l.block, 14); else x.rect(30, y - 12, W - 60, l.block); x.fill(); x.stroke(); x.font = '900 44px ' + CF; x.fillStyle = '#d8121a'; x.textAlign = 'center'; x.fillText(String(l.place), 90, y + 4); x.textAlign = 'left'; }
    x.font = l.font; x.fillStyle = l.color; x.fillText(l.t, l.x, y);
    if (l.right) { x.textAlign = 'right'; x.font = '800 28px ' + CF; x.fillStyle = '#1d2230'; x.fillText(l.right, W - 50, y); x.textAlign = 'left'; }
    y += l.h + (l.gap ? 22 : 0);
  });
  x.font = '500 20px ' + CF; x.fillStyle = '#565a68'; x.fillText('みんもる', 40, y + 20);
  finishImage(cv.c, kind);
}
function makeLeagueImage(D) {
  var W = 1080;
  var blocks = D.groups.map(function (g, gi) { return { g: gi, ids: D.stand[gi].map(function (r) { return r.id; }) }; });
  var cell = function (n) { return Math.max(70, Math.min(130, Math.floor((W - 80 - 260) / (n + 2)))); };
  var H = 0; blocks.forEach(function (b) { H += (D.groups.length > 1 ? 50 : 0) + (b.ids.length + 1) * 64 + 30 + b.ids.length * 30 + 14; });
  var tmp = cardCanvas(W, 10), top = cardHead(tmp.x, W, D, 'リーグ表');
  var cv = cardCanvas(W, top + H + 60), x = cv.x;
  cardHead(x, W, D, 'リーグ表');
  var y = top;
  blocks.forEach(function (b) {
    var n = b.ids.length, cw = cell(n), nameW = 260, x0 = 40;
    if (D.groups.length > 1) { x.font = '900 32px ' + CF; x.fillStyle = '#d8121a'; x.fillText(letter(b.g) + 'グループ', x0, y); y += 50; }
    x.font = '700 20px ' + CF; x.fillStyle = '#1d2230';
    b.ids.forEach(function (id, j) { var nm = teamName(D, id); x.save(); x.beginPath(); x.rect(x0 + nameW + j * cw, y, cw, 64); x.clip(); x.textAlign = 'center'; var ps = nm.split('・').slice(0, 2); ps.forEach(function (p, q) { x.fillText(p, x0 + nameW + j * cw + cw / 2, y + (ps.length > 1 ? 8 + q * 26 : 20), cw - 6); }); x.restore(); });
    x.textAlign = 'center'; x.fillText('順位', x0 + nameW + n * cw + cw / 2, y + 20); x.textAlign = 'left';
    y += 64;
    b.ids.forEach(function (id, i) {
      x.strokeStyle = '#cfc3a8'; x.lineWidth = 2; x.strokeRect(x0, y, nameW + (n + 1) * cw, 64);
      x.font = '800 24px ' + CF; x.fillStyle = '#1d2230'; x.fillText(teamName(D, id), x0 + 10, y + 18, nameW - 16);
      b.ids.forEach(function (op, j) {
        var cx = x0 + nameW + j * cw;
        x.strokeRect(cx, y, cw, 64);
        if (op === id) { x.fillStyle = '#cfc3a8'; x.fillRect(cx + 1, y + 1, cw - 2, 62); return; }
        var ms = D.lg.filter(function (m) { return m.ev.done && m.t.indexOf(id) >= 0 && m.t.indexOf(op) >= 0; });
        var txt = ms.map(function (m) { var a = m.t.indexOf(id); return m.ev.draw ? '△' : m.ev.win === a ? '○' : '●'; }).join('');
        var sub = ms.map(function (m) { var a = m.t.indexOf(id); return m.ev.hasPts ? m.ev.pts[a] + '-' + m.ev.pts[1 - a] : ''; }).join(' ');
        x.textAlign = 'center'; x.font = '900 26px ' + CF; x.fillStyle = txt.indexOf('○') >= 0 ? '#1b7543' : '#1d2230'; x.fillText(txt, cx + cw / 2, y + 8);
        x.font = '600 16px ' + CF; x.fillStyle = '#565a68'; x.fillText(sub, cx + cw / 2, y + 40); x.textAlign = 'left';
      });
      var rk = D.stand[b.g][i].rank;
      x.textAlign = 'center'; x.font = '900 30px ' + CF; x.fillStyle = '#d8121a'; x.fillText(String(rk || '—'), x0 + nameW + n * cw + cw / 2, y + 16); x.textAlign = 'left';
      y += 64;
    });
    y += 16;
    x.font = '500 20px ' + CF; x.fillStyle = '#565a68';
    b.ids.forEach(function (id) { var mm = memOf(D, id); if (mm) { x.fillText(teamName(D, id) + '：' + mm, x0, y); y += 30; } });
    y += 14;
  });
  x.font = '500 20px ' + CF; x.fillStyle = '#565a68'; x.fillText('順位の決め方：' + howRank(D.cfg), 40, y + 10);
  finishImage(cv.c, 'league');
}
/* きょうの通算成績 */
function makeDayImage() {
  var d = S.doc, T = dayTotals(d), G = dayGames(d), W = 1080, D = { doc: { name: d.name, date: d.date, cardDay: G.map(function (g) { return '第' + g.no + ' ' + unitName(g.unit) + '（優勝 ' + g.top.filter(function (x) { return x.p === 1; }).map(function (x) { return x.n; }).join('、') + '）'; }).join('／') }, cfg: S.D.cfg };
  var top = cardHead(cardCanvas(W, 10).x, W, D, 'きょうの通算成績'), cv = cardCanvas(W, top + 60 + T.length * 64 + 60), x = cv.x;
  cardHead(x, W, D, 'きょうの通算成績'); var y = top + 10;
  x.font = '700 22px ' + CF; x.fillStyle = '#565a68'; x.fillText('名前', 150, y); x.textAlign = 'right'; x.fillText('勝ち-負け', 780, y); x.fillText('ゲーム', 900, y); x.fillText('優勝', 1020, y); x.textAlign = 'left'; y += 40;
  T.forEach(function (r) {
    x.fillStyle = '#fffdf6'; x.fillRect(30, y, W - 60, 56); x.fillStyle = '#d8121a'; x.font = '900 34px ' + CF; x.textAlign = 'center'; x.fillText(String(r.rank), 86, y + 9);
    x.textAlign = 'left'; x.fillStyle = '#1d2230'; x.font = '800 30px ' + CF; x.fillText(r.n, 150, y + 12, 430);
    x.textAlign = 'right'; x.font = '700 28px ' + CF; x.fillText(r.w + '-' + r.l + (r.d ? '（' + r.d + '分）' : ''), 780, y + 13); x.fillText(String(r.g), 900, y + 13); x.fillText(r.win ? String(r.win) : '', 1020, y + 13); x.textAlign = 'left'; y += 64;
  });
  x.font = '500 20px ' + CF; x.fillStyle = '#565a68'; x.fillText('みんもる', 40, y + 16);
  finishImage(cv.c, 'day');
}
function finishImage(canvas, kind) {
  var out = imgOut(); if (!out) return;
  out.innerHTML = '<p class="small">作っています…</p>';
  canvas.toBlob(function (blob) {
    if (!blob) { out.innerHTML = '<div class="note bad">画像を作れませんでした</div>'; return; }
    IMG.blob = blob; IMG.name = 'minmoru_' + (S.doc.date || '') + '_' + kind + '.png';
    var url = URL.createObjectURL(blob);
    out.innerHTML = '<button class="btn primary wide" data-act="imgshare" style="margin-top:8px">保存・共有</button><p class="small muted">' + wb('画像を|長押ししても|保存できます。') + '</p><img alt="結果の画像" src="' + url + '">';
  }, 'image/png');
}
function shareImage() {
  if (!IMG.blob) return;
  var file = null; try { file = new File([IMG.blob], IMG.name, { type: 'image/png' }); } catch (e) {}
  if (file && navigator.canShare && navigator.canShare({ files: [file] })) { navigator.share({ files: [file] }).catch(function () {}); return; }
  var a = document.createElement('a'); a.href = URL.createObjectURL(IMG.blob); a.download = IMG.name; document.body.appendChild(a); a.click(); a.remove();
}
