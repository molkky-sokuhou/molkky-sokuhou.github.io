/* みんもる：起動・データの受け取り・参加者の画面・結果の入力と送信 */
'use strict';
var S = {
  doc: null, D: null, loaded: false, fromCache: false, gotAt: 0, err: '', net: navigator.onLine !== false,
  mode: 'view', tab: LS.get('mm_tab', 'me'), atab: LS.get('mm_atab', 'home'), demo: false, staff: false
};
var B = null, UNSUB = null;

/* ---------- 保存先を選ぶ ---------- */
function wantDemo() { return !!window.__PREVIEW || /[?&]demo=1/.test(location.search) || !FIREBASE_CONFIG; }
function useBackend(demo) {
  if (UNSUB) { UNSUB(); UNSUB = null; }
  S.demo = !!demo;
  B = demo ? BK.fake({ key: 'minmoru_demo_v1' }) : BK.fire(FIREBASE_CONFIG);
}

/* ---------- 受け取り ---------- */
/* 参加者画面：大会の日（開催日が今日・進行中）だけ自動で受け取る。それ以外は開いたときに1回 */
function subscribe() {
  if (UNSUB) { UNSUB(); UNSUB = null; }
  UNSUB = B.subDoc('pub/t', function (doc, fromCache) {
    S.doc = doc; S.D = derive(doc); S.loaded = true; S.fromCache = !!fromCache; S.gotAt = Date.now(); S.err = '';
    afterData();
    if (S.mode === 'view' && !S.demo && !liveDay()) { if (UNSUB) { UNSUB(); UNSUB = null; } S.idle = true; }
  }, function (e) { S.err = (e && e.code) || 'error'; S.loaded = true; render(); });
}
function liveDay() { var d = S.doc; return !!d && (d.status === 'run' || (d.status === 'prep' && d.date === todayStr())); }
function refreshNow(manual) {
  if (S.idle || !UNSUB) { S.idle = false; subscribe(); }
  if (manual) checkVersion(true);
}
function afterData() {
  render();
  if (S.mode === 'view') { pumpQueue(); }
  if (typeof adminAfterData === 'function' && S.mode === 'admin') adminAfterData();
}

/* ---------- 画面の切り替え ---------- */
function render() {
  if (S.mode === 'admin' && typeof renderAdmin === 'function') return renderAdmin();
  renderView();
}
function setTab(t) { S.tab = t; LS.set('mm_tab', t); renderView(); window.scrollTo(0, 0); }

function netHtml() {
  var on = S.demo ? B.isOnline() : S.net;
  var st = !on ? '<span class="dot off"></span>電波がありません。届いた時点の内容です' : S.err ? '<span class="dot off"></span>読み込めませんでした（' + esc(S.err) + '）' : !S.loaded ? '<span class="dot wait"></span>読み込んでいます…' : '<span class="dot"></span>' + hm(S.gotAt) + ' 時点' + (UNSUB && !S.idle ? '・自動で更新中' : '');
  return '<div class="netline">' + st + ' <button class="btn sm" data-act="refresh" style="min-height:36px;padding:2px 10px">最新にする</button></div>';
}

/* ======================= 参加者の画面 ======================= */
function myTeam() { var d = S.doc; if (!d) return null; var s = LS.get('mm_me', null); return s && s.ev === d.ev && d.teams && d.teams[s.id] ? s.id : null; }
function setMyTeam(id) { if (!S.doc) return; if (id) LS.set('mm_me', { ev: S.doc.ev, id: id }); else LS.del('mm_me'); renderView(); window.scrollTo(0, 0); }

function renderView() {
  var app = $('app'); if (!app) return;
  var d = S.doc, D = S.D;
  var head = '<div class="wrap"><div class="top"><div class="org">みんもる</div><button class="ib" data-act="fs"></button><button class="ib" data-act="theme"></button></div>' +
    '<div class="hero"><h1 class="title">' + esc(d ? d.name : 'みんもる') + '</h1>' +
    (d ? '<div class="sub">' + esc(dateJa(d.date)) + '　' + esc(D.cfg.unit === 1 ? '個人戦' : D.cfg.unit + '人チーム') + '</div>' : '') + netHtml() + '</div>';
  var body = '';
  if (!S.loaded) body = '<div class="box flat">読み込んでいます…</div>';
  else if (!d) body = '<div class="box"><h2>いま開いている大会はありません</h2><p>運営が大会を作ると、ここに出ます。</p></div>';
  else if (d.status === 'prep') body = viewPrep(D);
  else body = S.tab === 'games' ? viewGames(D) : S.tab === 'stand' ? viewStand(D) : S.tab === 'venue' ? viewVenue(D) : viewMe(D);
  var foot = '<div class="foot"><a class="btn sm" href="' + (window.__PREVIEW ? '#' : 'admin/') + '" data-act="toadmin">運営の画面</a><div>版 ' + esc(VER) + (S.demo ? '（練習）' : '') + '</div></div></div>';
  var tabs = d && d.status !== 'prep' ? tabsHtml([['me', '自分の<br>試合'], ['games', '試合<br>一覧'], ['stand', '順位'], ['venue', '会場・<br>決まり']], S.tab) : '';
  app.innerHTML = head + body + foot + tabs;
  applyLook();
}
function tabsHtml(list, cur, badges) {
  return '<nav class="tabs" style="grid-template-columns:repeat(' + list.length + ',1fr)" role="tablist">' + list.map(function (t) {
    return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (t[0] === cur) + '">' + t[1] + (badges && badges[t[0]] ? '<span class="badge">' + badges[t[0]] + '</span>' : '') + '</button>';
  }).join('') + '</nav>';
}

function viewPrep(D) {
  var d = D.doc, c = D.cfg, h = '<div class="box"><h2>大会の準備中です</h2><p>' + wb('チームと|組み合わせは、|運営が|公開すると|ここに|出ます。|この画面を|開いたまま|お待ちください。') + '</p></div>';
  h += rulesBox(D);
  var ids = D.tord;
  if (ids.length) h += '<div class="box flat"><h3>' + (c.unit === 1 ? '参加者' : 'チーム') + '（' + ids.length + '）</h3>' + ids.map(function (id) { return '<div class="teamcard"><b class="nm">' + esc(teamName(D, id)) + '</b>' + (memOf(D, id) ? '<div class="muted nm">' + esc(memOf(D, id)) + '</div>' : '') + '</div>'; }).join('') + '</div>';
  else if ((d.people || []).length) h += '<div class="box flat"><h3>参加者（' + d.people.length + '人）</h3><p class="nm">' + d.people.map(function (p) { return esc(p.n); }).join('、') + '</p>' + (c.unit > 1 ? '<p class="muted">チームはくじで決まります。</p>' : '') + '</div>';
  return h;
}

function rulesBox(D) {
  var c = D.cfg;
  return '<div class="box flat"><h3>今日の決まり</h3><dl class="kv">' +
    '<dt>参加</dt><dd>' + esc(unitJa(c)) + '</dd>' +
    '<dt>形式</dt><dd>' + esc(fmtJa(c)) + '</dd>' +
    '<dt>試合</dt><dd>' + esc(matchJa(c)) + '</dd>' +
    (limJa(c) ? '<dt>制限</dt><dd>' + esc(limJa(c)) + '</dd>' : '') +
    (hasLeague(c) ? '<dt>順位</dt><dd>' + esc(howRank(c)) + '</dd>' : '') +
    '<dt>結果</dt><dd>' + (c.input === 'win' ? '勝ち負けを入れます' : 'セットごとの点数を入れます') + (D.doc.pinOn ? '（はじめに今日のPIN）' : '') + '</dd>' +
    (D.doc.note ? '<dt>お知らせ</dt><dd class="nm">' + esc(D.doc.note) + '</dd>' : '') +
    '</dl></div>';
}

/* 自分のチームの試合（第N試合の順） */
function myMatches(D, id) { return D.all.filter(function (m) { return m.t && m.t.indexOf(id) >= 0; }); }
/* いまの第N試合（結果の入っていない試合のうち最も早いもの） */
function currentSlot(D) { var x = D.all.filter(function (m) { return !m.ev.done; })[0]; return x ? x.n : null; }

function viewMe(D) {
  var me = myTeam();
  if (!me) return pickTeamHtml(D);
  var d = D.doc, h = '';
  h += '<div class="box flat"><div class="row"><div class="grow"><div class="muted small">あなたの' + (D.cfg.unit === 1 ? '名前' : 'チーム') + '</div><b class="nm" style="font-size:1.15rem">' + esc(teamName(D, me)) + '</b>' + (memOf(D, me) ? '<div class="muted nm">' + esc(memOf(D, me)) + '</div>' : '') + '</div><button class="btn sm" data-act="unpick">変える</button></div></div>';
  h += queueHtml();
  if (d.status === 'done') h += myFinalHtml(D, me);
  if (d.status === 'run' && d.input && d.pinOn && !pinOk()) h += pinBoxHtml();
  var mine = myMatches(D, me);
  var next = mine.filter(function (m) { return !m.ev.done; })[0];
  if (d.status === 'run') {
    if (next) h += nextHtml(D, next, me);
    else h += waitingHtml(D, me);
  }
  var past = mine.filter(function (m) { return m.ev.done || (m.s && m.s.length); });
  if (past.length) h += '<h2 class="h-sec">前の試合</h2>' + past.map(function (m) { return matchRow(D, m, me); }).join('');
  if (!mine.length && d.status === 'run') h += '<div class="box flat">' + wb('あなたの|試合は|まだ|ありません。') + '</div>';
  return h;
}
function pickTeamHtml(D) {
  var q = (S.q || '').trim();
  var ids = D.tord.filter(function (id) { if (!q) return true; var t = D.teams[id]; return (t.n + ' ' + (t.mem || []).join(' ')).indexOf(q) >= 0; });
  return '<div class="box"><h2>' + (D.cfg.unit === 1 ? 'あなたの名前を選ぶ' : 'あなたのチームを選ぶ') + '</h2><label class="f" for="q">' + (D.cfg.unit === 1 ? '名前で探す' : 'チーム名・メンバー名で探す') + '</label><input id="q" type="search" value="' + esc(q) + '" placeholder="名前を入れる" autocomplete="off">' +
    '<div id="picklist">' + ids.map(function (id) { return '<button class="opt" data-pick="' + id + '"><span class="grow"><b class="nm">' + esc(teamName(D, id)) + '</b>' + (memOf(D, id) ? '<span class="d nm">' + esc(memOf(D, id)) + '</span>' : '') + '</span></button>'; }).join('') + (ids.length ? '' : '<p class="muted">見つかりません。</p>') + '</div></div>';
}
function pinOk() { var p = LS.get('mm_pin', null), d = S.doc; if (S.memPin && S.memPin.ev === d.ev && S.memPin.pinId === d.pinId) return true; return !!(p && d && p.ev === d.ev && p.pinId === d.pinId); }
function curPin() { var d = S.doc; if (S.memPin && S.memPin.ev === d.ev && S.memPin.pinId === d.pinId) return S.memPin.pin; var p = LS.get('mm_pin', null); return p && p.ev === d.ev && p.pinId === d.pinId ? p.pin : ''; }
function pinBoxHtml() {
  return '<div class="box" style="border-color:var(--cyan)"><h2>今日のPINを入れる</h2><p>' + wb('本部の|ホワイトボードに|書いてある|4けたの数字です。|この端末で|1回|入れれば、|結果を|送れるように|なります。') + '</p>' +
    '<div class="row"><input id="pinIn" class="pinin grow" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="4けた" aria-label="今日のPIN（4けた）"><button class="btn primary" data-act="pin">確かめる</button></div><div id="pinMsg" class="small" style="margin-top:6px"></div></div>';
}
function nextHtml(D, m, me) {
  var ready = m.ready && m.t.every(Boolean);
  var cur = currentSlot(D);
  var h = '<div class="box next"><div class="when"><span class="slot">第' + m.n + '試合</span><span class="court">' + m.c + 'コート</span>' + (m.stage || m.title ? '<span class="tag">' + esc([m.stage, m.title].filter(Boolean).join(' ')) + '</span>' : '') + '</div>';
  h += '<div class="muted small">' + esc(ENG.fmtName(m.f)) + (cur && m.n > cur ? '　いまは第' + cur + '試合をしています' : cur === m.n ? '　いまの試合です' : '') + '</div>';
  h += vsHtml(D, m, me);
  if (!ready) h += '<div class="note info">' + wb('相手は|まだ|決まっていません。|前の試合の|結果を|待っています。') + '</div>';
  else if (m.s && m.s.length && !m.ev.done) h += '<div class="note">途中まで入っています：' + esc(resultJa(D, m)) + '</div>';
  if (ready && D.doc.input) h += '<button class="btn primary wide" data-input="' + m.id + '" style="margin-top:10px">この試合の結果を入れる</button>';
  else if (ready && !D.doc.input) h += '<div class="note">' + wb('いまは|結果の|入力を|止めています。|本部の|案内を|待ってください。') + '</div>';
  var map = cleanMap(D.doc.map);
  if (map && map.slots.length) h += mapHtml(map, { mine: m.c });
  return h + '</div>';
}
function vsHtml(D, m, me) {
  return '<div class="vs">' + m.t.map(function (id, i) {
    var nm = id ? teamName(D, id) : (m.ph && m.ph[i]) || '未定';
    return (i ? '<div class="sep">対</div>' : '') + '<div class="t' + (id && id === me ? ' me' : '') + '"><b class="nm">' + esc(nm) + '</b>' + (id && memOf(D, id) ? '<span class="mem nm">' + esc(memOf(D, id)) + '</span>' : '') + '</div>';
  }).join('') + '</div>';
}
function waitingHtml(D, me) {
  var c = D.cfg;
  if (hasKo(c) && D.doc.bracket) {
    var inKo = (D.s2.seeds || []).indexOf(me) >= 0;
    if (!inKo) return '<div class="box">' + wb('予選の|試合は|全部|終わりました。|本戦は|「試合一覧」|「順位」で|見られます。') + '</div>';
    return '<div class="box">' + wb('あなたの|試合は|全部|終わりました。|おつかれさまでした。') + '</div>';
  }
  if (hasKo(c) && hasLeague(c) && !D.doc.bracket) return '<div class="box"><h2>予選の試合は全部終わりました</h2><p>' + wb('ほかの|試合が|終わると、|運営が|本戦の|組み合わせを|出します。') + '</p></div>';
  return '<div class="box">' + wb('あなたの|試合は|全部|終わりました。|おつかれさまでした。') + '</div>';
}
function myFinalHtml(D, me) {
  var f = (D.doc.final || []).filter(function (x) { return x.id === me; })[0];
  if (!f) return '';
  return '<div class="box next"><div class="muted small">最終順位</div><div class="court">' + (f.place ? f.place + '位' : '—') + '</div><div class="muted">' + wb('大会は|終わりました。|全部の|結果は|「順位」に|あります。') + '</div></div>';
}

/* 試合の1行 */
function matchRow(D, m, me, admin) {
  var names = m.t.map(function (id, i) {
    var nm = id ? teamName(D, id) : (m.ph && m.ph[i]) || '未定';
    var cls = [];
    if (m.ev.done && (m.k === 2 ? m.ev.win === i : m.ev.place && m.ev.place[i] === 1)) cls.push('w');
    if (me && id === me) cls.push('me');
    return '<span class="nm ' + cls.join(' ') + '">' + (m.k === 3 && m.ev.done ? m.ev.place[i] + '位 ' : '') + esc(nm) + '</span>';
  }).join('');
  var sc = '';
  if (m.ev.done) sc = (m.f.k === 'one' ? (m.ev.hasPts ? m.ev.pts.slice(0, m.k).join('-') : '') : setsLine(m)) + (m.f.k !== 'one' && m.ev.hasPts ? '<span class="sub2">' + esc(scoreLine(m)) + '</span>' : '') + (m.ev.draw ? '<span class="sub2">引き分け</span>' : '');
  else if (m.s && m.s.length) sc = '<span class="tag wait">途中</span>';
  else sc = '';
  var q = queued(m.id);
  if (q) sc = '<span class="tag wait">未送信</span>';
  var tag = m.ev.done ? '<span class="sub2">' + (m.by === 'u' ? '運営が入力' : '入力済み') + '</span>' : '';
  var mine = me && m.t.indexOf(me) >= 0;
  var cls = 'mrow' + (mine ? ' mine' : '') + (!m.ev.done && currentSlot(D) === m.n ? ' live' : '');
  var label = (m.stage || m.title) ? '<span class="small muted">' + esc([m.stage, m.title].filter(Boolean).join(' ')) + '</span>' : '';
  return '<button class="' + cls + '" data-m="' + m.id + '"><span class="c"><b>' + m.c + '</b>コート</span><span class="ts">' + label + names + '</span><span class="sc">' + sc + tag + '</span></button>';
}

function viewGames(D) {
  var me = myTeam(), h = '<h2 class="h-sec">試合一覧</h2>';
  var cur = currentSlot(D);
  if (cur) h += '<p class="small muted">' + wb('黄色の|線が|いまの|試合。|試合を|押すと|結果を|見たり|入れたり|できます。') + '</p>';
  var last = null, html = '';
  D.all.forEach(function (m) {
    if (m.n !== last) { html += '<div class="slot-h">第' + m.n + '試合' + (m.n === cur ? '<span class="tag wait">いま</span>' : '') + '</div>'; last = m.n; }
    html += matchRow(D, m, me);
  });
  /* お休み（総当たりで奇数のとき） */
  return h + (html || '<div class="box flat">試合はまだありません。</div>');
}

function viewStand(D) {
  var me = myTeam(), c = D.cfg, h = '';
  if (D.doc.status === 'done' && D.doc.final) h += finalHtml(D, me);
  if (hasKo(c) && D.doc.bracket) h += bracketHtml(D, me);
  if (hasLeague(c)) {
    h += '<h2 class="h-sec">' + (hasKo(c) ? '予選の順位' : '順位') + '</h2><div class="how">順位の決め方：' + esc(howRank(c)) + (hasKo(c) ? '<br>赤い線より上が本戦へ（' + (lgKind(c) === 'grp' ? '各組上位' + c.ko.per : '上位' + c.ko.adv) + '）' : '') + '</div>';
    D.stand.forEach(function (rows, gi) { h += standTable(D, rows, gi, me); });
  }
  if (!hasLeague(c) && !D.doc.bracket) h += '<div class="box flat">まだ組み合わせがありません。</div>';
  return h;
}
function standTable(D, rows, gi, me, admin) {
  var c = D.cfg, k3 = matchSize(c) === 3, cut = hasKo(c) ? (lgKind(c) === 'grp' ? c.ko.per : c.ko.adv) : 0;
  var top = rows[0] && rows[0].row, firstKey = D.keys[0];
  var dr = c.f1.k === 'two' || rows.some(function (r) { return r.row.d; }); /* 引き分けの欄を出すか */
  var head = '<tr><th>順位</th><th style="text-align:left">' + (c.unit === 1 ? '名前' : 'チーム') + '</th><th>' + (k3 ? '1位<br>回数' : '勝-分-負') + '</th>' + (k3 ? '<th>順位点</th>' : '') + (c.f1.k !== 'one' ? '<th>取った<br>セット</th>' : '') + (c.input !== 'win' ? '<th>総得点</th>' : '') + '<th>首位<br>との差</th></tr>';
  var body = rows.map(function (r, i) {
    var R = r.row, gap = top ? kv(top, firstKey) - kv(R, firstKey) : 0;
    var gapTxt = i === 0 ? '—' : (firstKey === 'pt' || firstKey === 'pd' ? gap + '点' : firstKey === 'w' ? gap + '勝' : String(gap));
    var cls = (R.id === me ? 'me' : '') + (cut && i === cut - 1 ? ' cut' : '');
    return '<tr class="' + cls + '"><td class="rk">' + r.rank + (r.tie.length ? '<div class="small muted">並び</div>' : '') + '</td><td class="tn"><span class="nm">' + esc(teamName(D, r.id)) + '</span>' + (memOf(D, r.id) ? '<span class="mem nm">' + esc(memOf(D, r.id)) + '</span>' : '') + '</td>' +
      '<td>' + (k3 ? R.w : dr ? R.w + '-' + R.d + '-' + R.l : R.w + '-' + R.l) + '</td>' + (k3 ? '<td>' + R.rp + '</td>' : '') + (c.f1.k !== 'one' ? '<td>' + R.sw + '</td>' : '') + (c.input !== 'win' ? '<td>' + R.pt + '</td>' : '') + '<td>' + gapTxt + '</td></tr>';
  }).join('');
  var anyTie = D.lgDone && rows.some(function (r) { return r.tie.length; });
  return (D.stand.length > 1 ? '<h3 style="margin:14px 0 6px">' + letter(gi) + '組</h3>' : '') + '<div class="tblwrap"><table class="tbl">' + head + body + '</table></div>' +
    (anyTie ? '<p class="small muted">' + wb('同じ|順位の|チームは、|決め方で|差が|つかなかった|ところです。|' + tieJa(c) + 'の|結果を|運営が|入れると|決まります。') + '</p>' : '');
}
function bracketHtml(D, me) {
  var h = '<h2 class="h-sec">' + (hasLeague(D.cfg) ? '本戦' : 'トーナメント') + '</h2><div class="bracket">';
  var byKr = {};
  D.ko.forEach(function (m) { (byKr[m.bm.kr] = byKr[m.bm.kr] || []).push(m); });
  Object.keys(byKr).map(Number).sort(function (a, b) { return a - b; }).forEach(function (kr) {
    byKr[kr].forEach(function (m) { h += matchRow(D, m, me); });
  });
  var byes = byeTeams(D);
  if (byes.length) h += '<p class="small muted">シード（1回戦なし）：' + byes.map(function (id) { return esc(teamName(D, id)); }).join('、') + '</p>';
  return h + '</div>';
}
function byeTeams(D) {
  var out = [];
  (D.doc.bracket || []).forEach(function (b) { if (b.kr > 1) b.src.forEach(function (s) { if (typeof s.s === 'number' && D.s2.seeds[s.s]) out.push(D.s2.seeds[s.s]); }); });
  return out;
}
function finalHtml(D, me) {
  return '<h2 class="h-sec">最終順位</h2><div class="final">' + D.doc.final.map(function (f) {
    var st = teamStats(D, f.id);
    return '<div class="fr' + (f.id === me ? ' me' : '') + '"><div class="pl">' + (f.place || '—') + '</div><div><b class="nm">' + esc(teamName(D, f.id)) + '</b>' + (memOf(D, f.id) ? '<span class="mem nm">' + esc(memOf(D, f.id)) + '</span>' : '') +
      '<span class="mem">' + st.w + '勝' + (st.d ? st.d + '分' : '') + st.l + '敗' + (D.cfg.input !== 'win' ? '・総得点 ' + st.pt : '') + '</span></div></div>';
  }).join('') + '</div>';
}
function viewVenue(D) {
  var map = cleanMap(D.doc.map), me = myTeam();
  var h = '<h2 class="h-sec">会場</h2>';
  if (map && map.slots.length) {
    var nx = me ? myMatches(D, me).filter(function (m) { return !m.ev.done; })[0] : null;
    h += '<div class="box flat">' + mapHtml(map, { mine: nx ? nx.c : 0 }) + '</div>';
  } else h += '<div class="box flat">コートは' + D.cfg.courts + '面です。</div>';
  h += rulesBox(D);
  h += '<div class="box flat"><h3>結果の入れ方</h3><p>' + wb('「自分の試合」の|「この試合の結果を入れる」から|送ります。|対戦相手と|点数を|確かめ合ってから|送ってください。|電波が|弱いときは|この端末に|とっておき、|電波が|戻ったら|自動で|送ります。') + '</p></div>';
  return h;
}

/* ======================= 結果の入力 ======================= */
var DRAFT = null; // { id, s:[], pk, base, admin }
function openInput(id, admin) {
  var D = S.D, m = D && D.byId[id]; if (!m) return;
  if (!m.ready || !m.t.every(Boolean)) { openDetail(id); return; }
  if (!admin && (!D.doc.input || D.doc.status !== 'run')) { openDetail(id); return; }
  var q = queued(id);
  DRAFT = { id: id, s: clone(q ? q.s : (m.s || [])), pk: q ? q.pk : m.pk, base: m.v || '', admin: !!admin, ev: D.doc.ev, t: m.t.slice() };
  if (!DRAFT.s.length) DRAFT.s = [];
  drawInput();
}
function draftEval() { var m = S.D.byId[DRAFT.id]; return ENG.evalMatch({ t: m.t, s: cleanSets(DRAFT.s, m.k), pk: DRAFT.pk }, m.f, m.st === 2, m.k); }
function cleanSets(s, k) {
  return (s || []).filter(function (x) { return x && ((x.p && x.p.slice(0, k).every(function (v) { return typeof v === 'number'; })) || typeof x.w === 'number'); }).map(function (x) {
    var o = {}; if (x.p) o.p = x.p.slice(0, k); if (typeof x.w === 'number' && (!x.p || ENG.setNeedsPick(x, k))) o.w = x.w; if (x.z) o.z = 1; return o;
  }).filter(function (x, i, a) { return !a.slice(0, i).some(function (y) { return y.z; }); });
}
function rowsNeeded(m, sets) {
  var f = m.f, max = ENG.maxSets(f);
  if (f.k === 'one') return 1;
  var zi = (sets || []).findIndex(function (x) { return x && x.z; }); if (zi >= 0) return zi + 1;
  if (f.k === 'two') return 2;
  /* 先取：決まるまで行を足す */
  var c = cleanSets(sets, m.k), ev = ENG.evalMatch({ t: m.t, s: c }, f, true, m.k);
  var base = f.n || 2;
  if (ev.played >= c.length && !ev.done) return Math.min(max, Math.max(base, c.length + (c.length >= base ? 1 : 0)));
  return Math.min(max, Math.max(base, ev.played));
}
function draftBad() { return DRAFT.s.some(function (x) { return x && x.p && x.p.some(function (v) { return typeof v === 'number' && (v < 0 || v > 50); }); }); }
function draftSig() {
  var m = S.D.byId[DRAFT.id], k = m.k, ev = draftEval();
  var ties = DRAFT.s.map(function (s) { return s && s.p && s.p.slice(0, k).every(function (x) { return typeof x === 'number'; }) && ENG.setNeedsPick({ p: s.p }, k) ? 1 : 0; }).join('');
  return rowsNeeded(m, DRAFT.s) + '|' + ties + '|' + (ev.needPick && m.st === 2 ? 1 : 0) + '|' + (draftBad() ? 1 : 0) + '|' + (canCut(m, ev) ? ev.played : 0);
}
/* 時間制限のある大会で、決まる前に時間切れになった試合を終えられるか */
function canCut(m, ev) { return !!S.D.cfg.lim.time && m.f.k !== 'one' && !ev.done && ev.played > 0 && !DRAFT.s.some(function (x) { return x && x.z; }); }
function partialInput() {
  var D = S.D, m = D.byId[DRAFT.id], ev = draftEval();
  var sum = document.getElementById('sum'); if (sum) sum.textContent = resultJa(D, { t: m.t, k: m.k, f: m.f, ev: ev });
  var ok = ev.done && !draftBad();
  var b = SHEET && SHEET.el.querySelector('[data-act="send"],[data-act="save"]'); if (b && !SENDING[DRAFT.id]) b.disabled = !ok;
}
function drawInput(stateHtml) {
  var D = S.D, m = D.byId[DRAFT.id], k = m.k, c = D.cfg;
  var nm = function (i) { return teamName(D, m.t[i]); };
  var rows = rowsNeeded(m, DRAFT.s);
  while (DRAFT.s.length < rows) DRAFT.s.push(c.input === 'win' ? {} : { p: [] });
  var h = '<button class="btn sm x" data-x>閉じる</button><h2>第' + m.n + '試合　' + m.c + 'コート</h2><div class="muted small">' + esc([m.stage, m.title, ENG.fmtName(m.f)].filter(Boolean).join('　')) + '</div>';
  h += '<div class="vs">' + m.t.map(function (id, i) { return (i ? '<div class="sep">対</div>' : '') + '<div class="t"><b class="nm">' + esc(nm(i)) + '</b>' + (memOf(D, id) ? '<span class="mem nm">' + esc(memOf(D, id)) + '</span>' : '') + '</div>'; }).join('') + '</div>';
  for (var j = 0; j < rows; j++) {
    var s = DRAFT.s[j] || {};
    h += '<div class="setrow"><div class="lbl">' + (ENG.maxSets(m.f) > 1 ? (j + 1) + 'セット目' : c.input === 'win' ? '勝ったのは' : '点数') + (m.f.k === 'two' ? (j === 0 ? '（表）' : '（裏）') : '') + '</div>';
    if (c.input === 'win') {
      h += '<div class="wbtns">' + m.t.map(function (id, i) { return '<button class="opt" data-sw="' + j + ':' + i + '" aria-pressed="' + (s.w === i) + '"><span class="mk"></span><span class="grow"><b class="nm">' + esc(nm(i)) + 'の勝ち</b></span></button>'; }).join('') + '</div>';
    } else {
      h += '<div class="pts">' + m.t.map(function (id, i) { var v = s.p && typeof s.p[i] === 'number' ? s.p[i] : ''; return '<label class="pr"><span class="nm">' + esc(nm(i)) + '</span><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="2" data-sp="' + j + ':' + i + '" value="' + v + '" aria-label="' + (j + 1) + 'セット目 ' + esc(nm(i)) + 'の点数"></label>'; }).join('') + '</div>';
      if (s.p && ENG.setNeedsPick({ p: s.p.slice(0, k).map(function (x) { return typeof x === 'number' ? x : -1; }) }, k) && s.p.slice(0, k).every(function (x) { return typeof x === 'number'; })) {
        h += '<div class="note" style="margin-bottom:0">同点です。このセットを取ったのは？' + '<div class="wbtns" style="margin-top:6px">' + m.t.map(function (id, i) { return '<button class="opt" data-sw="' + j + ':' + i + '" aria-pressed="' + (s.w === i) + '"><span class="mk"></span><span class="grow"><b class="nm">' + esc(nm(i)) + '</b></span></button>'; }).join('') + '</div></div>';
      }
    }
    h += '</div>';
  }
  var ev = draftEval();
  if (ev.needPick && m.st === 2 && ev.played >= Math.min(ENG.maxSets(m.f), ev.played) && !ev.done && cleanSets(DRAFT.s, k).length === rows) {
    h += '<div class="note">取ったセットも点数も並びました。勝ち上がるのは？（' + esc(tieJa(c)) + 'などで決めた方）<div class="wbtns" style="margin-top:6px">' + m.t.map(function (id, i) { return '<button class="opt" data-pk="' + i + '" aria-pressed="' + (DRAFT.pk === i) + '"><span class="mk"></span><span class="grow"><b class="nm">' + esc(nm(i)) + '</b></span></button>'; }).join('') + '</div></div>';
  }
  if (canCut(m, ev)) h += '<button class="btn wide" style="margin-top:10px" data-act="cut">時間切れ：' + ev.played + 'セット目までで終える</button>';
  if (DRAFT.s.some(function (x) { return x && x.z; })) h += '<div class="note"><b>時間切れで終わり</b>：取ったセット数、同じなら合計点で決めます。<button class="btn sm" data-act="uncut">取り消す</button></div>';
  h += '<div class="result-sum" id="sum">' + esc(resultJa(D, { t: m.t, k: k, f: m.f, ev: ev })) + '</div>';
  var badNum = DRAFT.s.some(function (x) { return x.p && x.p.some(function (v) { return typeof v === 'number' && (v < 0 || v > 50); }); });
  if (badNum) h += '<div class="note bad">点数は0〜50で入れてください</div>';
  if (!DRAFT.admin) h += '<div class="note">' + wb('送る前に、|対戦相手と|点数を|確かめ合って|ください。') + '</div>';
  h += '<div id="sendst">' + (stateHtml || '') + '</div>';
  var canSend = ev.done && !badNum;
  if (DRAFT.admin) {
    h += '<div class="row" style="margin-top:12px"><button class="btn primary grow" data-act="save" ' + (canSend ? '' : 'disabled') + '>この結果を保存</button>' + (m.s && m.s.length ? '<button class="btn warn" data-act="clearres">結果を消す</button>' : '') + '</div>';
  } else {
    var busy = SENDING[DRAFT.id];
    h += '<button class="btn primary wide" style="margin-top:12px" data-act="send" ' + (canSend && !busy ? '' : 'disabled') + '>' + (busy ? '送っています…' : 'この結果を送る') + '</button>';
  }
  var keep = SHEET && SHEET.id === 'in:' + DRAFT.id ? SHEET : null;
  if (keep) {
    var focusKey = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.sp : null;
    var selStart = focusKey && document.activeElement.selectionStart;
    keep.el.innerHTML = h;
    if (focusKey) { var el = keep.el.querySelector('[data-sp="' + focusKey + '"]'); if (el) { el.focus(); try { el.setSelectionRange(selStart, selStart); } catch (e) {} } }
  } else openSheet(h, { id: 'in:' + DRAFT.id, onClose: function () { DRAFT = null; } });
  DRAFT.sig = draftSig();
}
function openDetail(id) {
  var D = S.D, m = D.byId[id]; if (!m) return;
  var h = '<button class="btn sm x" data-x>閉じる</button><h2>第' + m.n + '試合　' + m.c + 'コート</h2><div class="muted small">' + esc([m.stage, m.title, ENG.fmtName(m.f)].filter(Boolean).join('　')) + '</div>' + vsHtml(D, m, myTeam());
  if (m.s && m.s.length) {
    h += m.s.map(function (s, j) { return '<div class="setrow"><div class="lbl">' + (j + 1) + 'セット目</div>' + (s.p ? m.t.map(function (id, i) { return '<div class="row"><span class="grow nm">' + esc(teamName(D, id)) + '</span><b>' + s.p[i] + '点</b></div>'; }).join('') : '<b class="nm">' + esc(teamName(D, m.t[s.w])) + 'の勝ち</b>') + '</div>'; }).join('');
    h += '<div class="result-sum">' + esc(resultJa(D, m)) + '</div><div class="muted small" style="margin-top:6px">' + (m.by === 'u' ? '運営が入力' : '参加者が入力') + (m.at ? '　' + hm(m.at) : '') + '</div>';
  } else h += '<p class="muted">' + (m.ready ? 'まだ結果は入っていません。' : '前の試合の結果で、対戦チームが決まります。') + '</p>';
  if (S.doc.status === 'run' && !S.doc.input && m.ready) h += '<div class="note">いまは結果の入力を止めています。</div>';
  openSheet(h, { id: 'det:' + id });
}

/* ======================= 送信（この端末にとっておき、届くまで送り直す） ======================= */
var SENDING = {}; // 試合ID → 送っている op
function Q() { return LS.get('mm_q', {}); }
function queued(id) { var q = Q()[id]; return q && S.doc && q.ev === S.doc.ev ? q : null; }
function putQ(item) { var q = Q(); q[item.id] = item; return LS.set('mm_q', q); }
function dropQ(id, op) { var q = Q(); if (q[id] && (!op || q[id].op === op)) { delete q[id]; LS.set('mm_q', q); } }
function queueHtml() {
  var q = Q(), ids = Object.keys(q);
  if (!ids.length) return '';
  var D = S.D;
  return ids.map(function (id) {
    var it = q[id], m = D && D.byId[id], old = !S.doc || it.ev !== S.doc.ev;
    var label = m && !old ? '第' + m.n + '試合 ' + m.c + 'コート' : (it.label || '前の大会の結果');
    var pts = (it.s || []).map(function (s) { return s.p ? s.p.join('-') : 'セット' ; }).join('／');
    return '<div class="qbar"><b>まだ届いていない結果があります</b><div class="nm">' + esc(label) + '：' + esc(pts) + '</div>' +
      (old ? '<div class="small">この大会はもう終わっているので送れません。</div><div class="row" style="margin-top:6px"><button class="btn sm warn" data-qdel="' + id + '">この結果を消す</button></div>'
        : '<div class="small">' + wb('電波が|戻ったら|自動で|送ります。') + '</div><div class="row" style="margin-top:6px"><button class="btn sm primary" data-qsend="' + id + '" ' + (SENDING[id] ? 'disabled' : '') + '>' + (SENDING[id] ? '送っています…' : '今すぐ送る') + '</button><button class="btn sm" data-qdel="' + id + '">消す</button></div>') + '</div>';
  }).join('');
}
function submitDraft() {
  var D = S.D, m = D.byId[DRAFT.id]; if (!m) return;
  var d = S.doc;
  if (d.pinOn && !pinOk()) { drawInput(sendState('bad', 'PINがまだです。画面の「今日のPINを入れる」で入れてから送ってください。')); return; }
  var item = { op: 'p' + ENG.rid(24), ev: d.ev, id: DRAFT.id, base: DRAFT.base, s: cleanSets(DRAFT.s, m.k), pk: typeof DRAFT.pk === 'number' && draftEval().needPick === false && m.st === 2 ? DRAFT.pk : (typeof DRAFT.pk === 'number' ? DRAFT.pk : null), x: m.st === 2 ? m.t.slice() : null, pin: curPin(), pinId: d.pinId || '', label: '第' + m.n + '試合 ' + m.c + 'コート', t: m.t.slice() };
  var stored = putQ(item);
  sendItem(item, SHEET && SHEET.token, stored);
}
function sendState(kind, msg) { return '<div class="sendst ' + kind + '">' + msg + '</div>'; }
function sendItem(item, tok, stored) {
  if (SENDING[item.id]) return;
  SENDING[item.id] = item.op;
  var upd = function (html) { if (tok && sheetAlive(tok) && DRAFT && DRAFT.id === item.id) { var e = document.getElementById('sendst'); if (e) e.innerHTML = html; var b = SHEET.el.querySelector('[data-act="send"]'); if (b) { b.disabled = !!SENDING[item.id]; b.textContent = SENDING[item.id] ? '送っています…' : 'この結果を送る'; } } };
  upd(sendState('ing', esc(item.label) + 'の結果を送っています…' + (stored === false ? '<br>この端末に保存できませんでした。この画面を閉じないでください。' : '')));
  var slow = setTimeout(function () { upd(sendState('ing', '電波が弱いようです。まだ送っています…')); }, 5000);
  var done = function () { clearTimeout(slow); delete SENDING[item.id]; };
  var hard = new Promise(function (_, rej) { setTimeout(function () { var e = new Error('timeout'); e.code = 'timeout'; rej(e); }, 15000); });
  Promise.race([B.submit(item), hard]).then(function () {
    done(); dropQ(item.id, item.op);
    var msg = '✓ 届きました（' + hm(Date.now()) + '）';
    if (tok && sheetAlive(tok) && DRAFT && DRAFT.id === item.id) { upd(sendState('ok', msg)); setTimeout(function () { if (sheetAlive(tok)) closeSheet(); }, 1400); }
    else toast(item.label + 'の結果が届きました');
    render();
  }, function (e) {
    done();
    var code = (e && e.code) || '';
    if (code === 'conflict') {
      dropQ(item.id, item.op);
      var cur = e.current, txt = '';
      try { var mm = S.D.byId[item.id]; txt = resultJa(S.D, Object.assign({}, mm, { s: cur.s, ev: ENG.evalMatch({ t: mm.t, s: cur.s, pk: cur.pk }, mm.f, mm.st === 2, mm.k) })); } catch (x) {}
      upd(sendState('bad', '送れませんでした。先にほかの人が別の結果を入れています（' + esc(txt) + '）。直すときは本部に伝えてください。'));
      if (!(tok && sheetAlive(tok))) toast(item.label + '：ほかの結果が先に入っていました。本部へ', true);
    } else if (code === 'closed' || code === 'event' || code === 'nomatch') {
      dropQ(item.id, item.op);
      upd(sendState('bad', '送れませんでした：' + esc(e.message) + '。本部に伝えてください。'));
      if (!(tok && sheetAlive(tok))) toast(item.label + '：' + e.message, true);
    } else if (code === 'permission-denied') {
      LS.del('mm_pin'); S.memPin = null;
      upd(sendState('bad', 'PINが違うか、新しくなりました。この窓を閉じて、PINを入れ直してから送ってください（結果はとってあります）。'));
      if (!(tok && sheetAlive(tok))) toast('PINを入れ直してください', true);
    } else {
      upd(sendState('q', 'まだ届いていません。この端末にとってあります。電波が戻ったら自動で送ります。<div class="row" style="margin-top:8px"><button class="btn sm primary" data-qsend="' + item.id + '">今すぐ送る</button></div>'));
    }
    render();
  });
}
var pumpT = 0;
function pumpQueue() {
  var q = Q();
  Object.keys(q).forEach(function (id) {
    var it = q[id];
    if (!S.doc || it.ev !== S.doc.ev || SENDING[id]) return;
    if (S.doc.pinOn && !it.pin && !pinOk()) return;
    if (!it.pin && pinOk()) { it.pin = curPin(); it.pinId = S.doc.pinId; putQ(it); }
    sendItem(it, null);
  });
}
function startPump() {
  window.addEventListener('online', function () { S.net = true; pumpQueue(); render(); });
  window.addEventListener('offline', function () { S.net = false; render(); });
  setInterval(function () { if (Object.keys(Q()).length) pumpQueue(); }, 15000);
}
function checkPinInput() {
  var v = ($('pinIn') || {}).value || '', msg = $('pinMsg');
  v = v.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/\D/g, '');
  if (v.length !== 4) { msg.textContent = '4けたの数字を入れてください'; return; }
  var d = S.doc, pid = d.pinId, ev = d.ev;
  msg.textContent = '確かめています…';
  B.checkPin(v, pid).then(function () {
    if (!S.doc || S.doc.ev !== ev || S.doc.pinId !== pid) { msg.textContent = 'その間にPINが変わりました。本部で新しいPINを確かめてください'; return; }
    S.memPin = { ev: ev, pinId: pid, pin: v };
    var ok = LS.set('mm_pin', { ev: ev, pinId: pid, pin: v });
    toast(ok ? 'PINを確かめました。結果を送れます' : 'PINを確かめました（この端末に覚えられないので、ページを閉じると入れ直しです）');
    /* とってある結果にPINを付けて送る */
    var q = Q(); Object.keys(q).forEach(function (id) { if (q[id].ev === ev) { q[id].pin = v; q[id].pinId = pid; } }); LS.set('mm_q', q);
    renderView(); pumpQueue();
  }, function (e) {
    var c = e && e.code;
    msg.innerHTML = '<span style="color:var(--danger);font-weight:800">' + (c === 'permission-denied' ? 'PINが違います。もう一度確かめてください' : c === 'pinid' ? 'PINが新しくなりました。本部で確かめてください' : '確かめられませんでした。電波を確かめて、もう一度押してください') + '</span>';
  });
}

/* ======================= 押したときの動き ======================= */
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act],[data-tab],[data-pick],[data-m],[data-input],[data-x],[data-sw],[data-pk],[data-qsend],[data-qdel]');
  if (!t) return;
  if (t.dataset.x !== undefined) { closeSheet(); return; }
  if (t.dataset.tab) { if (S.mode === 'admin') { setATab(t.dataset.tab); } else setTab(t.dataset.tab); return; }
  if (t.dataset.pick) { setMyTeam(t.dataset.pick); return; }
  if (t.dataset.input) { openInput(t.dataset.input, S.mode === 'admin'); return; }
  if (t.dataset.m) { var D = S.D, m = D.byId[t.dataset.m]; if (S.mode === 'admin') { openInput(t.dataset.m, true); return; } var me = myTeam(); if (m && me && m.t.indexOf(me) >= 0 && D.doc.input && D.doc.status === 'run' && m.ready) openInput(t.dataset.m); else openDetail(t.dataset.m); return; }
  if (t.dataset.sw) { var a = t.dataset.sw.split(':').map(Number); var s = DRAFT.s[a[0]] = DRAFT.s[a[0]] || {}; s.w = a[1]; drawInput(); return; }
  if (t.dataset.pk) { DRAFT.pk = Number(t.dataset.pk); drawInput(); return; }
  if (t.dataset.qsend) { var it = Q()[t.dataset.qsend]; if (it) { if (!it.pin && pinOk()) { it.pin = curPin(); it.pinId = S.doc.pinId; putQ(it); } sendItem(it, SHEET && DRAFT && DRAFT.id === it.id ? SHEET.token : null); } return; }
  if (t.dataset.qdel) { var it2 = Q()[t.dataset.qdel]; ask('この結果を消しますか', '<p>' + esc(it2 && it2.label || '') + '：' + esc((it2 && it2.s || []).map(function (s) { return s.p ? s.p.join('-') : ''; }).join('／')) + '</p><p>まだサーバーに届いていない結果です。消すと送れません。</p>', '消す', { danger: true }).then(function (ok) { if (ok) { dropQ(t.dataset.qdel); render(); } }); return; }
  var act = t.dataset.act;
  if (act === 'theme') toggleTheme();
  else if (act === 'fs') cycleFs();
  else if (act === 'refresh') refreshNow(true);
  else if (act === 'unpick') setMyTeam(null);
  else if (act === 'pin') checkPinInput();
  else if (act === 'send') submitDraft();
  else if (act === 'cut') { DRAFT.s[draftEval().played - 1].z = 1; drawInput(); }
  else if (act === 'uncut') { DRAFT.s.forEach(function (x) { if (x) delete x.z; }); drawInput(); }
  else if (act === 'toadmin') { if (window.__PREVIEW) { e.preventDefault(); switchMode('admin'); } }
  else if (typeof adminClick === 'function') adminClick(act, t, e);
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (t.id === 'q') { S.q = t.value; var D = S.D; var box = $('picklist'); if (box) { var tmp = document.createElement('div'); tmp.innerHTML = pickTeamHtml(D); box.innerHTML = tmp.querySelector('#picklist').innerHTML; } return; }
  if (t.dataset.sp && DRAFT) {
    var a = t.dataset.sp.split(':').map(Number);
    var v = t.value.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/\D/g, '').slice(0, 2);
    if (v !== t.value) t.value = v;
    var s = DRAFT.s[a[0]] = DRAFT.s[a[0]] || { p: [] }; s.p = s.p || [];
    s.p[a[1]] = v === '' ? null : Number(v);
    delete s.w;
    /* 形が変わらないとき（行の数・同点の選択が同じ）は、まとめと押せるかどうかだけ直す（iPhone でキーボードが閉じないように） */
    if (draftSig() === DRAFT.sig) partialInput(); else drawInput();
    if (v.length === 2 || (v === '0')) { var nx = SHEET && (SHEET.el.querySelector('[data-sp="' + a[0] + ':' + (a[1] + 1) + '"]') || SHEET.el.querySelector('[data-sp="' + (a[0] + 1) + ':0"]')); if (nx && nx.value === '') nx.focus(); }
    return;
  }
  if (typeof adminInput === 'function') adminInput(e);
});
document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target && e.target.id === 'pinIn') checkPinInput(); });
document.addEventListener('visibilitychange', function () {
  if (document.visibilityState !== 'visible') return;
  if (S.mode === 'view' && S.idle && Date.now() - S.gotAt > 3 * 60 * 1000) refreshNow(false);
  pumpQueue();
});

/* ---------- 起動 ---------- */
function switchMode(m) { S.mode = m; LS.set('mm_mode_prev', m); if (m === 'admin' && typeof adminEnter === 'function') adminEnter(); else { subscribe(); render(); } window.scrollTo(0, 0); }
function boot() {
  applyLook();
  verBusy = function () { return Object.keys(SENDING).length ? 'send' : S.mode === 'admin' && typeof A !== 'undefined' && A.dirty ? 'setup' : (SHEET ? 'sheet' : (document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName) ? 'typing' : '')); };
  var admin = window.__PREVIEW ? LS.get('mm_mode_prev', 'view') === 'admin' : /\/admin\/?$/.test(location.pathname) || window.__ADMIN;
  if (!admin && !FIREBASE_CONFIG && !window.__PREVIEW && !/[?&]demo=1/.test(location.search)) {
    /* 本番の保存先がまだないとき：参加者には準備中とだけ出す（つながったら自動で切り替わる） */
    $('app').innerHTML = '<div class="wrap"><div class="hero"><h1 class="title">みんもる</h1></div><div class="box"><h2>準備中です</h2><p>' + wb('このページは、|まだ|使えません。') + '</p></div><div class="foot">版 ' + esc(VER) + '</div></div>';
    startVersionWatch(); return;
  }
  useBackend(wantDemo());
  S.mode = admin ? 'admin' : 'view';
  if (window.__PREVIEW) demoBar();
  startPump();
  if (S.mode === 'admin') adminEnter(); else { subscribe(); render(); }
  startVersionWatch();
}
function demoBar() {
  var bar = document.createElement('div'); bar.className = 'demo-bar'; bar.id = 'demobar';
  document.body.insertBefore(bar, document.body.firstChild);
  var draw = function () {
    bar.innerHTML = '<b>試しの画面</b><button data-dm="view" aria-pressed="' + (S.mode === 'view') + '">参加者</button><button data-dm="admin" aria-pressed="' + (S.mode === 'admin') + '">運営</button><button data-dm="net" aria-pressed="' + !B.isOnline() + '">' + (B.isOnline() ? '電波を切る' : '電波を戻す') + '</button>';
  };
  bar.addEventListener('click', function (e) {
    var b = e.target.closest('[data-dm]'); if (!b) return;
    if (b.dataset.dm === 'net') { B.setOnline(!B.isOnline()); S.net = B.isOnline(); if (B.isOnline()) pumpQueue(); render(); }
    else switchMode(b.dataset.dm);
    draw();
  });
  draw();
  window.__demoDraw = draw;
}
