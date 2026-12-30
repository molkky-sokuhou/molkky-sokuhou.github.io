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
  B = demo ? BK.fake({ key: 'minmoru_demo_v2' }) : BK.fire(FIREBASE_CONFIG);
}

/* ---------- 受け取り ---------- */
/* 参加者画面：その日の間（進行中か、日付が今日）だけ自動で受け取る。それ以外は開いたときに1回 */
function subscribe() {
  if (UNSUB) { UNSUB(); UNSUB = null; }
  UNSUB = B.subDoc('pub/t', function (doc, fromCache) {
    S.doc = doc; S.D = derive(doc); S.loaded = true; S.fromCache = !!fromCache; S.gotAt = Date.now(); S.err = '';
    afterData();
    if (S.mode === 'view' && !S.demo && !liveDay()) { if (UNSUB) { UNSUB(); UNSUB = null; } S.idle = true; }
  }, function (e) { S.err = (e && e.code) || 'error'; S.loaded = true; render(); });
}
function liveDay() { var d = S.doc; return !!d && (d.status === 'run' || d.date === todayStr()); }
function refreshNow(manual) {
  if (!manual) { if (S.idle || !UNSUB) { S.idle = false; subscribe(); } return; }
  /* 押したとき：サーバーから1回読んで確かめる。自動更新の返事は、中身が同じだと届かないので待たない */
  checkVersion(true);
  if (S.demo ? !B.isOnline() : navigator.onLine === false) { toast('電波がないので、最新にできませんでした', true); return; }
  toast('最新にしています…');
  var b = B, wasIdle = S.idle || !UNSUB || !!S.err;
  b.fresh('pub/t').then(function (doc) {
    if (b !== B) return;
    S.doc = doc; S.D = derive(doc); S.loaded = true; S.fromCache = false; S.gotAt = Date.now(); S.err = '';
    toast('最新です（' + hm(S.gotAt) + '）'); afterData();
    if (wasIdle) { if (S.mode === 'admin') { if (A.authed) startAdminData(); } else if (liveDay()) { S.idle = false; subscribe(); } }
  }, function (e) { toast(e && e.code === 'permission-denied' ? 'まだ準備中です' : '最新にできませんでした。電波を確かめてください', true); });
}
function afterData() {
  if (S.mode === 'admin') { adminAfterData(); return; }
  render(); pumpQueue();
}

/* ---------- 画面の切り替え ---------- */
function render() {
  if (S.mode === 'admin' && typeof renderAdmin === 'function') return renderAdmin();
  renderView();
}
function setTab(t) { S.tab = t; LS.set('mm_tab', t); renderView(); window.scrollTo(0, 0); }

function netHtml() {
  var on = S.demo ? B.isOnline() : S.net;
  var st = !on ? '<span class="dot off"></span>電波がありません。届いた時点の内容です' : S.err === 'permission-denied' ? '' : S.err ? '<span class="dot off"></span>読み込めませんでした（' + esc(S.err) + '）' : !S.loaded ? '<span class="dot wait"></span>読み込んでいます…' : '<span class="dot"></span>' + hm(S.gotAt) + ' 時点' + (UNSUB && !S.idle ? '・自動で更新中' : '');
  return '<div class="netline">' + st + '</div>';
}

/* ======================= 参加者の画面 ======================= */
/* 自分：1日に1回だけ名前を選ぶ。ゲームが変わっても、その人の組が自動で出る */
function myPid() { var d = S.doc, s = LS.get('mm_me', null); return d && s && s.dy === d.dy && (d.people || []).some(function (p) { return p.id === s.pid; }) ? s.pid : null; }
function myTeam() { var p = myPid(); return p ? OPS.teamOf(S.doc, p) : null; }
function setMe(pid) { if (!S.doc) return; if (pid) LS.set('mm_me', { dy: S.doc.dy, pid: pid }); else LS.del('mm_me'); renderView(); window.scrollTo(0, 0); }
function personName(id) { var p = (S.doc.people || []).filter(function (x) { return x.id === id; })[0]; return p ? p.n : ''; }

function renderView() {
  var app = $('app'); if (!app) return;
  var d = S.doc, D = S.D;
  var head = '<div class="wrap"><div class="top"><div class="org">みんもる</div><button class="ib" data-act="refresh">最新にする</button><button class="ib" data-act="fs"></button><button class="ib" data-act="theme"></button></div>' +
    '<div class="hero"><h1 class="title">' + esc(d ? d.name : 'みんもる') + '</h1>' +
    (d ? '<div class="sub">' + esc(dateJa(d.date)) + '　' + (d.status === 'prep' && !d.past.length ? '' : '第' + (d.gno || 1) + 'ゲーム' + (d.status === 'prep' ? 'の準備中' : '　' + unitName(D.cfg.unit))) + '</div>' : '') + netHtml() + '</div>';
  var body = '';
  if (!S.loaded) body = '<div class="box flat">読み込んでいます…</div>';
  else if (!d && S.err) body = S.err === 'permission-denied' ? '<div class="box"><h2>準備中です</h2><p>' + wb('このページは、|まだ|使えません。') + '</p></div>' : '<div class="box"><h2>読み込めませんでした</h2><p>' + wb('電波を|確かめて、|「最新にする」を|押して|ください。') + '</p></div>';
  else if (!d) body = '<div class="box"><h2>いまは何もありません</h2><p>' + wb('運営が|始めると、|ここに|出ます。') + '</p></div>';
  else body = S.tab === 'stand' || S.tab === 'games' ? viewStand(D) : S.tab === 'day' ? dayHtml(D, myPid(), false) : S.tab === 'venue' ? viewVenue(D) : d.status === 'prep' ? viewPrep(D) : viewMe(D);
  var foot = '<div class="foot"><a class="btn sm" href="' + (window.__PREVIEW ? '#' : 'admin/') + '" data-act="toadmin">運営の画面</a><div>版 ' + esc(VER) + (S.demo ? '（練習）' : '') + '</div></div></div>';
  var tabs = d ? tabsHtml([['me', '自分の<br>試合'], ['stand', '順位・<br>全試合'], ['day', 'きょうの<br>記録'], ['venue', '会場・<br>決まり']], S.tab === 'games' ? 'stand' : S.tab) : '';
  app.innerHTML = head + body + foot + tabs;
  applyLook();
}
function tabsHtml(list, cur, badges) {
  return '<nav class="tabs" style="grid-template-columns:repeat(' + list.length + ',1fr)" role="tablist">' + list.map(function (t) {
    return '<button role="tab" data-tab="' + t[0] + '" aria-selected="' + (t[0] === cur) + '">' + t[1] + (badges && badges[t[0]] ? '<span class="badge">' + badges[t[0]] + '</span>' : '') + '</button>';
  }).join('') + '</nav>';
}

function viewPrep(D) {
  var d = D.doc, me = myPid(), h = '', P = active(d);
  h += queueHtml();
  h += '<div class="box"><h2>' + (d.past.length ? '次のゲームの準備中です' : '準備中です') + '</h2><p>' + wb(D.tord.length ? '組が|決まりました。|まもなく|始まります。' : '運営が|ゲームを|始めると、|ここに|自分の試合が|出ます。') + '</p></div>';
  if (D.tord.length && D.cfg.unit > 1) h += '<div class="box flat"><h3>組　' + D.tord.length + '</h3><div class="pairs">' + D.tord.map(function (id, i) { return '<div class="pr1' + (me && (D.teams[id].pids || []).indexOf(me) >= 0 ? ' mine' : '') + '"><span class="no">' + (i + 1) + '</span><span class="grow nm"><b>' + escn(teamName(D, id)) + '</b>' + (memOf(D, id) ? '　' + escn(memOf(D, id)) : '') + '</span></div>'; }).join('') + '</div></div>';
  if (!me && P.length) return h + pickHtml(D);
  return h + '<div class="box flat"><h3>集まっている人　' + P.length + '人</h3><div class="pchips">' + P.map(function (p) { return '<span class="pchip nm' + (p.id === me ? ' mine' : '') + '">' + esc(p.n) + '</span>'; }).join('') + '</div></div>';
}

function rulesBox(D) {
  var c = D.cfg, d = D.doc;
  return '<div class="box flat"><h3>第' + (d.gno || 1) + 'ゲームの決まり</h3>' + ruleList(D) + '<p class="small">' + wb(formNote(hasLeague(c) ? c.f1 : c.f2[0], c.r100)) + '</p></div>';
}

/* 自分のチームの試合（第N試合の順） */
function myMatches(D, id) { return D.all.filter(function (m) { return m.t && m.t.indexOf(id) >= 0; }); }
/* いまの第N試合（結果の入っていない試合のうち最も早いもの） */
function currentSlot(D) { var x = D.all.filter(function (m) { return !m.ev.done; })[0]; return x ? x.n : null; }

function viewMe(D) {
  var pid = myPid(), me = myTeam(), d = D.doc, h = '';
  if (!pid) return queueHtml() + pickHtml(D);
  h += '<div class="mebar"><span class="grow nm"><b>' + esc(personName(pid)) + '</b>' + (me && D.cfg.unit > 1 ? '　' + escn(teamName(D, me)) + (memOf(D, me) ? '（' + escn(memOf(D, me)) + '）' : '') : '') + '</span><button class="btn sm" data-act="unpick">変える</button></div>';
  h += queueHtml();
  if (!me) return h + '<div class="box">' + wb('このゲームには|入っていません。|途中から|入るときは、|運営に|声を|かけて|ください。') + '</div>';
  if (d.status === 'done') h += myFinalHtml(D, me);
  if (d.status === 'run' && d.input && d.pinOn && !pinOk()) h += pinBoxHtml();
  var mine = myMatches(D, me), next = mine.filter(function (m) { return !m.ev.done; })[0];
  if (d.status === 'run') h += next ? nextHtml(D, next, me) : waitingHtml(D, me);
  var past = mine.filter(function (m) { return m.ev.done || (m.s && m.s.length); }), rest = mine.filter(function (m) { return !m.ev.done && m !== next; });
  if (past.length) h += '<h3 class="ph">前の試合</h3>' + past.slice().reverse().map(function (m) { return matchRow(D, m, me); }).join('');
  if (rest.length && d.status === 'run') h += '<h3 class="ph">このあとの試合</h3>' + rest.map(function (m) { return matchRow(D, m, me); }).join('');
  return h;
}
function pickHtml(D) {
  return '<div class="box"><h2>あなたの名前を押す</h2><p class="small muted">' + wb('1日に|1回だけです。|ゲームが|変わっても、|自分の試合が|出ます。') + '</p><div class="pchips">' + active(D.doc).map(function (p) { return '<button class="pchip nm" data-pick="' + p.id + '">' + esc(p.n) + '</button>'; }).join('') + '</div></div>';
}
function pinOk() { return !!curPin(); }
/* PINは1日同じ。ゲームが変わっても入れ直さない */
function curPin() { var d = S.doc, ok = function (p) { return p && d && d.pinId && p.dy === d.dy && p.pinId === d.pinId; }; if (ok(S.memPin)) return S.memPin.pin; var p = LS.get('mm_pin', null); return ok(p) ? p.pin : ''; }
function pinBoxHtml() {
  return '<div class="box" style="border-color:var(--cyan)"><h2>きょうのPINを入れる</h2><p>' + wb('ホワイトボードに|書いてある|4けたの|数字です。|きょう|1回|入れれば|大丈夫です。') + '</p>' +
    '<div class="row"><input id="pinIn" class="pinin grow" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="4けた" aria-label="きょうのPIN（4けた）"><button class="btn primary" data-act="pin">確かめる</button></div><div id="pinMsg" class="small" style="margin-top:6px"></div></div>';
}
function nextHtml(D, m, me) {
  var ready = m.ready && m.t.every(Boolean), cur = currentSlot(D);
  var h = '<div class="box next"><div class="when"><span class="slot">第' + m.n + '試合</span><span class="court">' + m.c + 'コート</span>' + (m.stage || m.title ? '<span class="tag">' + esc([m.stage, m.title].filter(Boolean).join(' ')) + '</span>' : '') + '</div>';
  h += '<div class="muted small">' + esc(ENG.fmtName(m.f)) + (cur && m.n > cur ? '　いまは第' + cur + '試合をしています' : cur === m.n ? '　いまの試合です' : '') + '</div>' + vsHtml(D, m, me);
  if (!ready) h += '<div class="note info">' + wb('相手は|まだ|決まっていません。|前の試合の|結果を|待っています。') + '</div>';
  else if (m.s && m.s.length && !m.ev.done) h += '<div class="note">途中まで入っています：' + esc(resultJa(D, m)) + '</div>';
  if (ready && D.doc.input) h += '<button class="btn primary wide" data-input="' + m.id + '" style="margin-top:10px">この試合の結果を入れる</button>';
  else if (ready) h += '<div class="note">' + wb('いまは|結果の|入力を|止めています。|運営の|案内を|待って|ください。') + '</div>';
  var map = cleanMap(D.doc.map);
  if (map && map.slots.length) h += mapHtml(map, { mine: m.c });
  return h + '</div>';
}
function vsHtml(D, m, me) {
  return '<div class="vs">' + m.t.map(function (id, i) {
    var nm = id ? teamName(D, id) : (m.ph && m.ph[i]) || '未定';
    return (i ? '<div class="sep">対</div>' : '') + '<div class="t' + (id && id === me ? ' me' : '') + '"><b class="nm">' + escn(nm) + '</b>' + (id && memOf(D, id) ? '<span class="mem nm">' + escn(memOf(D, id)) + '</span>' : '') + '</div>';
  }).join('') + '</div>';
}
function waitingHtml(D, me) {
  var c = D.cfg;
  if (hasLeague(c) && !D.brs.length && (hasKo(c) || c.ko.k === 'later')) return '<div class="box"><h2>予選の試合は全部終わりました</h2><p>' + wb('ほかの|試合が|終わると、|次が|決まります。') + '</p></div>';
  if (D.brs.length && hasLeague(c) && !D.brs.some(function (b) { return b.seeds.indexOf(me) >= 0; })) return '<div class="box">' + wb('予選の|試合は|全部|終わりました。|本戦は|「順位・全試合」で|見られます。') + '</div>';
  return '<div class="box">' + wb('このゲームの|あなたの|試合は|全部|終わりました。|おつかれさまでした。') + '</div>';
}
function myFinalHtml(D, me) {
  var f = (D.doc.final || []).filter(function (x) { return x.id === me; })[0]; if (!f) return '';
  return '<div class="box next"><div class="muted small">第' + (D.doc.gno || 1) + 'ゲームの最終順位</div><div class="court">' + (f.place ? f.place + '位' : '—') + '</div></div>';
}

/* 試合の1行 */
function matchRow(D, m, me, admin, still) {
  var names = m.t.map(function (id, i) {
    var nm = id ? teamName(D, id) : (m.ph && m.ph[i]) || '未定';
    var cls = [];
    if (m.ev.done && (m.k === 2 ? m.ev.win === i : m.ev.place && m.ev.place[i] === 1)) cls.push('w');
    if (me && id === me) cls.push('me');
    return '<span class="nm ' + cls.join(' ') + '">' + (m.k === 3 && m.ev.done ? m.ev.place[i] + '位 ' : '') + escn(nm) + '</span>';
  }).join('');
  var sc = '';
  var bySet = m.f.k === 'two' || m.f.k === 'bo';
  if (m.ev.done) sc = m.ev.wo ? '不戦勝' : (!bySet ? (m.ev.hasPts ? m.ev.pts.slice(0, m.k).join('-') : '') : setsLine(m)) + (m.f.k !== 'one' && m.ev.hasPts ? '<span class="sub2">' + esc(scoreLine(m)) + '</span>' : '') + (m.ev.draw ? '<span class="sub2">引き分け</span>' : '');
  else if (m.s && m.s.length) sc = '<span class="tag wait">途中</span>';
  else sc = '';
  var q = !still && queued(m.id);
  if (q) sc = '<span class="tag wait">未送信</span>';
  var tag = m.xc ? '<span class="sub2">順位には入れない</span>' : '';
  var mine = me && m.t.indexOf(me) >= 0;
  var cls = 'mrow' + (mine ? ' mine' : '') + (!still && !m.ev.done && currentSlot(D) === m.n ? ' live' : '');
  var lab = [m.st === 2 || (D.brs.length && m.title) ? m.stage : '', m.title].filter(Boolean);
  var label = lab.length ? '<span class="small muted">' + esc(lab.join(' ')) + '</span>' : '';
  return '<' + (still ? 'div' : 'button') + ' class="' + cls + '"' + (still ? '' : ' data-m="' + m.id + '"') + '><span class="c"><b>' + m.c + '</b>コート</span><span class="ts">' + label + names + '</span><span class="sc">' + sc + tag + '</span></' + (still ? 'div' : 'button') + '>';
}

/* 試合の一覧（第N試合ごと） */
function gamesList(D, me, o) {
  o = o || {}; var last = null, h = '', cur = o.still ? null : currentSlot(D);
  D.all.forEach(function (m) {
    if (o.wait && (m.ev.done || !m.ready)) return;
    if (m.n !== last) { h += '<div class="slot-h">第' + m.n + '試合' + (m.n === cur ? '<span class="tag wait">いま</span>' : '') + '</div>'; last = m.n; }
    h += matchRow(D, m, me, o.admin, o.still);
  });
  return h || '<div class="box flat">' + (o.wait ? '結果待ちの試合はありません。' : '試合はまだありません。') + '</div>';
}
function standBlock(D, me) {
  var c = D.cfg, h = ''; if (!hasLeague(c) || !D.lg.length) return '';
  var cs = hasKo(c) ? koCounts(c, D.tord.filter(function (t) { return !D.isOut(t); }).length) : [];
  h += '<h2 class="h-sec">' + (hasKo(c) || c.ko.k === 'later' ? '予選の順位' : '順位') + '</h2><div class="how">' + brk('順位の決め方：' + howRank(c)) + (cs.length ? '<br>' + brk('本戦：' + koJa(c)) : '') + (D.st.cut !== undefined ? '<br>' + (D.st.cut > 0 ? '第' + D.st.cut + '巡目までの結果で決めました。' : '予選を途中で切り上げました。') : '') + '</div>';
  D.stand.forEach(function (rows, gi) { h += standTable(D, rows, gi, me); });
  return h;
}
function viewStand(D) {
  var me = myTeam(), h = '';
  if (D.doc.status === 'prep') return '<div class="box flat">' + wb('ゲームが|始まると、|順位と|全部の|試合が|出ます。|前の|ゲームは|「きょうの記録」に|あります。') + '</div>';
  var v = S.tab === 'games' ? 'games' : 'stand';
  h += '<div class="seg two" style="--n:2;margin-top:4px"><button data-act="sv" data-v="stand" aria-pressed="' + (v === 'stand') + '">順位</button><button data-act="sv" data-v="games" aria-pressed="' + (v === 'games') + '">全部の試合</button></div>';
  if (v === 'games') return h + gamesList(D, me);
  if (D.doc.status === 'done' && D.doc.final) h += finalHtml(D, me);
  return h + bracketHtml(D, me) + standBlock(D, me);
}
function standTable(D, rows, gi, me, admin) {
  var c = D.cfg, k3 = matchSize(c) === 3, cuts = {}, acc = 0;
  if (hasKo(c) && c.ko.k !== 'all' && (c.fmt === 'grp' || D.stand.length === 1)) koCounts(c, rows.filter(function (r) { return !r.gone; }).length * (c.fmt === 'grp' ? c.lg.groups : 1)).forEach(function (n) { acc += c.fmt === 'grp' ? Math.round(n / c.lg.groups) : n; cuts[acc] = 1; });
  var showR = D.keys.indexOf('wr') >= 0, live = 0; /* live：残っているチームの何番目か（本戦の境目の線） */
  var bySet = (c.f1.k === 'two' || c.f1.k === 'bo') && (!showR || D.keys.some(function (k) { return k === 'sw' || k === 'sd'; }));
  var top = rows[0] && rows[0].row, firstKey = D.keys[0];
  var dr = rows.some(function (r) { return r.row.d; }); /* 引き分けの欄を出すか */
  var head = '<tr><th>順位</th><th style="text-align:left">' + (c.unit === 1 ? '名前' : 'チーム') + '</th><th>' + (k3 ? '1位<br>回数' : dr ? '勝-分-負' : '勝-負') + '</th>' + (showR ? '<th>勝率</th>' : '') + (k3 ? '<th>順位点</th>' : '') + (bySet ? '<th>取った<br>セット</th>' : '') + (c.input !== 'win' ? '<th>総得点</th>' : '') + (c.minG && k3 ? '<th>試合</th>' : '') + (showR ? '' : '<th>首位<br>との差</th>') + '</tr>';
  var body = rows.map(function (r, i) {
    var R = r.row, gap = top ? kv(top, firstKey) - kv(R, firstKey) : 0;
    if (!R.pl && !(top && top.pl)) gap = 0;
    var gapTxt = i === 0 ? '—' : (firstKey === 'pt' || firstKey === 'pd' ? gap + '点' : firstKey === 'w' ? gap + '勝' : String(gap));
    var cls = (R.id === me ? 'me' : '') + (!r.gone && cuts[++live] && i < rows.length - 1 ? ' cut' : '') + (r.gone ? ' gone' : '');
    return '<tr class="' + cls + '"><td class="rk">' + (r.rank || '—') + (r.tie.length ? '<div class="small muted">並び</div>' : '') + '</td><td class="tn"><span class="nm">' + escn(teamName(D, r.id)) + '</span>' + (r.gone ? '<span class="mem">途中で帰りました</span>' : r.few ? '<span class="mem">' + (D.lgDone ? '試合数が不足' : 'あと' + r.few + '試合') + '</span>' : '') + (memOf(D, r.id) ? '<span class="mem nm">' + escn(memOf(D, r.id)) + '</span>' : '') + '</td>' +
      '<td>' + (k3 ? R.w : dr ? R.w + '-' + R.d + '-' + R.l : R.w + '-' + R.l) + '</td>' + (showR ? '<td style="white-space:nowrap"><b>' + (R.pl ? pct(R.wr) : '—') + '</b></td>' : '') + (k3 ? '<td>' + R.rp + '</td>' : '') + (bySet ? '<td>' + R.sw + '</td>' : '') + (c.input !== 'win' ? '<td>' + R.pt + '</td>' : '') + (c.minG && k3 ? '<td>' + R.pl + '</td>' : '') + (showR ? '' : '<td>' + gapTxt + '</td>') + '</tr>';
  }).join('');
  var anyTie = D.lgDone && rows.some(function (r) { return r.tie.length; });
  return (D.stand.length > 1 ? '<h3 style="margin:14px 0 6px">' + letter(gi) + 'グループ</h3>' : '') + '<div class="tblwrap"><table class="tbl' + (showR ? ' rate' : '') + '">' + head + body + '</table></div>' +
    (anyTie ? '<p class="small muted">' + wb('同じ|順位の|チームは、|決め方で|差が|つかなかった|ところです。|' + tieJa(c) + 'の|結果を|運営が|入れると|決まります。') + '</p>' : '');
}
function bracketHtml(D, me, still) {
  return D.brs.map(function (b) {
    var byes = []; b.b.forEach(function (x) { if (x.kr > 1) x.src.forEach(function (s) { if (typeof s.s === 'number') byes.push(b.seeds[s.s]); }); });
    return '<h2 class="h-sec">' + esc(D.brs.length > 1 ? b.nm + 'トーナメント' : hasLeague(D.cfg) ? '本戦' : 'トーナメント') + '</h2><div class="bracket">' + b.ms.slice().sort(function (x, y) { return y.bm.kr - x.bm.kr || (x.third ? 1 : 0) - (y.third ? 1 : 0); }).map(function (m) { return matchRow(D, m, me, false, still); }).join('') +
      (byes.length ? '<p class="small muted">' + wb('1回戦なし：') + '<span class="nm">' + byes.map(function (id) { return escn(teamName(D, id)); }).join('、') + '</span></p>' : '') + '</div>';
  }).join('');
}
function finalHtml(D, me) {
  return '<h2 class="h-sec">最終順位</h2><div class="final">' + (D.doc.final || []).map(function (f) {
    var st = teamStats(D, f.id);
    return '<div class="fr' + (f.id === me ? ' me' : '') + '"><div class="pl">' + (f.place || '—') + '</div><div class="nm"><b>' + escn(teamName(D, f.id)) + '</b>' + (memOf(D, f.id) ? '<span class="mem">' + escn(memOf(D, f.id)) + '</span>' : '') + '</div><div class="rec">' + st.w + '勝' + (st.d ? st.d + '分' : '') + st.l + '敗' + (rateJa(D, f.id) ? '<br>' + rateJa(D, f.id) : '') + '</div></div>';
  }).join('') + '</div>';
}

/* ======================= きょうの記録 ======================= */
var ARCH = {}; /* 終わったゲームの全試合。見たいときに1回だけ読む */
function dayHtml(D, pid, admin) {
  var d = D.doc, G = dayGames(d), T = dayTotals(d), h = '';
  if (!G.length) return '<div class="box flat">' + wb('ゲームが|終わると、|結果と|個人の|通算成績が|ここに|たまります。') + '</div>';
  h += '<h2 class="h-sec">きょうの通算成績</h2><div class="how">' + brk('勝った数 → 勝った割合 → 優勝の回数の順') + '</div><div class="tblwrap"><table class="tbl"><tr><th>順位</th><th style="text-align:left">名前</th><th>勝ち-負け</th><th>ゲーム</th><th>優勝</th></tr>' +
    T.map(function (r) { return '<tr class="' + (r.pid === pid ? 'me' : '') + '"><td class="rk">' + r.rank + '</td><td class="tn nm">' + esc(r.n) + '</td><td>' + r.w + '-' + r.l + (r.d ? '（' + r.d + '分）' : '') + '</td><td>' + r.g + '</td><td>' + (r.win || '') + '</td></tr>'; }).join('') + '</table></div>';
  if (admin) h += '<div class="row" style="margin-top:8px"><button class="btn sm" data-act="img" data-k="day">通算成績の画像を作る</button></div><div id="imgout" class="imgout"></div>';
  h += '<h2 class="h-sec">終わったゲーム</h2>' + G.slice().reverse().map(function (g) {
    return '<button class="grow1" data-act="arch" data-no="' + g.no + '"><span class="no">第' + g.no + '</span><span class="grow"><b>' + esc(unitName(g.unit)) + '</b>　<span class="small muted">' + brk(g.fmt) + '</span><span class="nm" style="display:block">' + g.top.filter(function (x) { return x.p === 1; }).map(function (x) { return '優勝 ' + escn(x.n); }).join('　') + '</span></span><span class="small muted">見る</span></button>';
  }).join('');
  return h;
}
function openArch(no) {
  var d = S.doc, admin = S.mode === 'admin', body = function (D) {
    ARCH[no] = D;
    return '<button class="btn sm x" data-x>閉じる</button><h2>第' + no + 'ゲーム　' + esc(unitName(D.cfg.unit)) + '</h2><div class="small muted">' + brk(fmtJa(D.cfg) + '・' + matchJa(D.cfg)) + '</div>' + (admin ? '<div class="chg" style="margin-top:8px">' + imgBtns(D, no) + '</div><div class="imgout" data-out></div>' : '') + finalHtml(D, null) + bracketHtml(D, null, true) + standBlock(D, null) + '<h2 class="h-sec">全部の試合</h2>' + gamesList(D, null, { still: true });
  };
  if (d.status === 'done' && d.gno === no) { openSheet(body(S.D)); return; }
  var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>第' + no + 'ゲーム</h2><p>読み込んでいます…</p>'), tok = sh.token, dy = d.dy;
  B.get('pub/g' + no).then(function (g) { if (!sheetAlive(tok)) return; if (!g || g.dy !== dy) throw new Error('none'); SHEET.el.innerHTML = body(derive(g)); }).catch(function () { if (sheetAlive(tok)) SHEET.el.innerHTML = '<button class="btn sm x" data-x>閉じる</button><h2>第' + no + 'ゲーム</h2><div class="note bad">読み込めませんでした。電波を確かめて、もう一度開いてください。</div>'; });
}

function viewVenue(D) {
  var d = D.doc, map = cleanMap(d.map), me = myTeam(), h = '';
  if (d.note) h += '<div class="box"><h3>お知らせ</h3><p class="nm" style="margin:0;white-space:pre-wrap">' + esc(d.note) + '</p></div>';
  if (map && map.slots.length) { var nx = me ? myMatches(D, me).filter(function (m) { return !m.ev.done; })[0] : null; h += '<h2 class="h-sec">会場</h2><div class="box flat">' + mapHtml(map, { mine: nx ? nx.c : 0 }) + '</div>'; }
  if (d.status !== 'prep') h += rulesBox(D);
  return h + '<div class="box flat"><h3>結果の入れ方</h3><p>' + wb('「自分の試合」の|「この試合の結果を入れる」から|送ります。|対戦相手と|点数を|確かめ合ってから|送ってください。|電波が|弱いときは|この端末に|とっておき、|電波が|戻ったら|自動で|送ります。') + '</p></div>';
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
  if (ENG.byTotal(f) && S.D.cfg.input === 'win') return 1;
  if (f.k === 'one') return 1;
  var zi = (sets || []).findIndex(function (x) { return x && x.z; }); if (zi >= 0) return zi + 1;
  if (f.k === 'two' || ENG.byTotal(f)) return 2;
  /* 先取：決まるまで行を足す */
  var c = cleanSets(sets, m.k), ev = ENG.evalMatch({ t: m.t, s: c }, f, true, m.k);
  var base = f.n || 2;
  if (ev.played >= c.length && !ev.done) return Math.min(max, Math.max(base, c.length + (c.length >= base ? 1 : 0)));
  return Math.min(max, Math.max(base, ev.played));
}
function draftBad() { var f = S.D.byId[DRAFT.id].f; return DRAFT.s.some(function (x, j) { return x && x.p && x.p.some(function (v) { return typeof v === 'number' && (v < 0 || v > ENG.maxPt(f, j)); }); }); }
function draftSig() {
  var m = S.D.byId[DRAFT.id], k = m.k, ev = draftEval();
  var ties = DRAFT.s.map(function (s) { return s && s.p && s.p.slice(0, k).every(function (x) { return typeof x === 'number'; }) && !ENG.byTotal(m.f) && ENG.setNeedsPick({ p: s.p }, k) ? 1 : 0; }).join('');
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
  h += '<div class="vs">' + m.t.map(function (id, i) { return (i ? '<div class="sep">対</div>' : '') + '<div class="t"><b class="nm">' + esc(nm(i)) + '</b>' + (memOf(D, id) ? '<span class="mem nm">' + escn(memOf(D, id)) + '</span>' : '') + '</div>'; }).join('') + '</div>';
  for (var j = 0; j < rows; j++) {
    var s = DRAFT.s[j] || {};
    h += '<div class="setrow"><div class="lbl">' + (rows > 1 || (ENG.maxSets(m.f) > 1 && !(ENG.byTotal(m.f) && c.input === 'win')) ? (j + 1) + 'セット目' : c.input === 'win' ? '勝ったのは' : '点数') + (m.f.k === 'two' || m.f.k === 'sum' ? (rows < 2 ? '' : j === 0 ? '（表）' : '（裏）') : m.f.k === 'n100' && rows > 1 ? (j === 0 ? '（50点まで）' : '（持ち点。100点まで）') : '') + '</div>';
    if (c.input === 'win') {
      h += '<div class="wbtns">' + m.t.map(function (id, i) { return '<button class="opt" data-sw="' + j + ':' + i + '" aria-pressed="' + (s.w === i) + '"><span class="mk"></span><span class="grow"><b class="nm">' + esc(nm(i)) + 'の勝ち</b></span></button>'; }).join('') + '</div>';
    } else {
      h += '<div class="pts">' + m.t.map(function (id, i) { var v = s.p && typeof s.p[i] === 'number' ? s.p[i] : ''; return '<label class="pr"><span class="nm">' + esc(nm(i)) + '</span><input type="text" inputmode="numeric" pattern="[0-9]*" maxlength="3" data-sp="' + j + ':' + i + '" value="' + v + '" aria-label="' + (j + 1) + 'セット目 ' + esc(nm(i)) + 'の点数"></label>'; }).join('') + '</div>';
      if (!ENG.byTotal(m.f) && s.p && ENG.setNeedsPick({ p: s.p.slice(0, k).map(function (x) { return typeof x === 'number' ? x : -1; }) }, k) && s.p.slice(0, k).every(function (x) { return typeof x === 'number'; })) {
        h += '<div class="note" style="margin-bottom:0">同点です。このセットを取ったのは？' + '<div class="wbtns" style="margin-top:6px">' + m.t.map(function (id, i) { return '<button class="opt" data-sw="' + j + ':' + i + '" aria-pressed="' + (s.w === i) + '"><span class="mk"></span><span class="grow"><b class="nm">' + esc(nm(i)) + '</b></span></button>'; }).join('') + '</div></div>';
      }
    }
    h += '</div>';
  }
  var ev = draftEval();
  if (ev.needPick && m.st === 2 && ev.played >= Math.min(ENG.maxSets(m.f), ev.played) && !ev.done && cleanSets(DRAFT.s, k).length === rows) {
    h += '<div class="note">並びました。勝ち上がるのは？（' + esc(tieJa(c)) + 'などで決めた方）<div class="wbtns" style="margin-top:6px">' + m.t.map(function (id, i) { return '<button class="opt" data-pk="' + i + '" aria-pressed="' + (DRAFT.pk === i) + '"><span class="mk"></span><span class="grow"><b class="nm">' + esc(nm(i)) + '</b></span></button>'; }).join('') + '</div></div>';
  }
  if (canCut(m, ev)) h += '<button class="btn wide" style="margin-top:10px" data-act="cut">時間切れ：' + ev.played + 'セット目までで終える</button>';
  if (DRAFT.s.some(function (x) { return x && x.z; })) h += '<div class="note"><b>時間切れで終わり</b>：' + (ENG.byTotal(m.f) ? 'ここまでの点数' : '取ったセット数、同じなら合計点') + 'で決めます。<button class="btn sm" data-act="uncut">取り消す</button></div>';
  h += '<div class="result-sum" id="sum">' + esc(resultJa(D, { t: m.t, k: k, f: m.f, ev: ev })) + '</div>';
  var badNum = draftBad();
  if (badNum) h += '<div class="note bad">点数は0〜50' + (m.f.k === 'n100' ? '（2セット目は0〜100）' : '') + 'で入れてください</div>';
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
    h += m.s.map(function (s, j) { return '<div class="setrow"><div class="lbl">' + (j + 1) + 'セット目</div>' + (s.p ? m.t.map(function (id, i) { return '<div class="row"><span class="grow nm">' + escn(teamName(D, id)) + '</span><b>' + s.p[i] + '点</b></div>'; }).join('') : '<b class="nm">' + escn(teamName(D, m.t[s.w])) + 'の勝ち</b>') + '</div>'; }).join('');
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
    var label = m && !old ? '第' + m.n + '試合 ' + m.c + 'コート' : (it.label || '前のゲームの結果');
    var pts = (it.s || []).map(function (s) { return s.p ? s.p.join('-') : 'セット' ; }).join('／');
    return '<div class="qbar"><b>まだ届いていない結果があります</b><div class="nm">' + esc(label) + '：' + esc(pts) + '</div>' +
      (old ? '<div class="small">そのゲームはもう終わっているので送れません。</div><div class="row" style="margin-top:6px"><button class="btn sm warn" data-qdel="' + id + '">この結果を消す</button></div>'
        : '<div class="small">' + wb('電波が|戻ったら|自動で|送ります。') + '</div><div class="row" style="margin-top:6px"><button class="btn sm primary" data-qsend="' + id + '" ' + (SENDING[id] ? 'disabled' : '') + '>' + (SENDING[id] ? '送っています…' : '今すぐ送る') + '</button><button class="btn sm" data-qdel="' + id + '">消す</button></div>') + '</div>';
  }).join('');
}
function submitDraft() {
  var D = S.D, m = D.byId[DRAFT.id]; if (!m) return;
  var d = S.doc;
  if (d.pinOn && !pinOk()) { drawInput(sendState('bad', 'PINがまだです。画面の「今日のPINを入れる」で入れてから送ってください。')); return; }
  var item = { op: 'p' + ENG.rid(24), ev: d.ev, id: DRAFT.id, base: DRAFT.base, s: cleanSets(DRAFT.s, m.k), pk: typeof DRAFT.pk === 'number' && draftEval().needPick === false && m.st === 2 ? DRAFT.pk : (typeof DRAFT.pk === 'number' ? DRAFT.pk : null), x: m.st === 2 ? m.t.slice() : null, pin: curPin(), pinId: d.pinId || '', fk: formKey(m.f), label: '第' + m.n + '試合 ' + m.c + 'コート', t: m.st === 1 ? m.t.slice() : null };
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
      upd(sendState('bad', '送れませんでした。先にほかの人が別の結果を入れています（' + esc(txt) + '）。直すときは運営に伝えてください。'));
      if (!(tok && sheetAlive(tok))) toast(item.label + '：ほかの結果が先に入っていました。運営へ', true);
    } else if (code === 'closed' || code === 'event' || code === 'nomatch') {
      dropQ(item.id, item.op);
      upd(sendState('bad', '送れませんでした：' + esc(e.message) + '。運営に伝えてください。'));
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
  var d = S.doc, pid = d.pinId, ev = d.ev, dy = d.dy;
  msg.textContent = '確かめています…';
  B.checkPin(v, pid).then(function () {
    if (!S.doc || S.doc.dy !== dy || S.doc.pinId !== pid) { msg.textContent = 'その間にPINが変わりました。運営に新しいPINを確かめてください'; return; }
    S.memPin = { dy: dy, pinId: pid, pin: v };
    var ok = LS.set('mm_pin', { dy: dy, pinId: pid, pin: v });
    toast(ok ? 'PINを確かめました。結果を送れます' : 'PINを確かめました（この端末に覚えられないので、ページを閉じると入れ直しです）');
    /* とってある結果にPINを付けて送る */
    var q = Q(); Object.keys(q).forEach(function (id) { if (q[id].ev === ev) { q[id].pin = v; q[id].pinId = pid; } }); LS.set('mm_q', q);
    renderView(); pumpQueue();
  }, function (e) {
    var c = e && e.code;
    msg.innerHTML = '<span style="color:var(--danger);font-weight:800">' + (c === 'permission-denied' ? 'PINが違います。もう一度確かめてください' : c === 'pinid' ? 'PINが新しくなりました。運営に確かめてください' : '確かめられませんでした。電波を確かめて、もう一度押してください') + '</span>';
  });
}

/* ======================= 押したときの動き ======================= */
document.addEventListener('click', function (e) {
  var t = e.target.closest('[data-act],[data-tab],[data-pick],[data-m],[data-input],[data-x],[data-sw],[data-pk],[data-qsend],[data-qdel]');
  if (!t) return;
  if (t.dataset.x !== undefined) { closeSheet(); return; }
  if (t.dataset.tab) { if (S.mode === 'admin') { setATab(t.dataset.tab); } else setTab(t.dataset.tab); return; }
  if (t.dataset.pick) { setMe(t.dataset.pick); return; }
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
  else if (act === 'unpick') setMe(null);
  else if (act === 'sv') setTab(t.dataset.v);
  else if (act === 'arch') openArch(Number(t.dataset.no));
  else if (act === 'pin') checkPinInput();
  else if (act === 'send') submitDraft();
  else if (act === 'cut') { DRAFT.s[draftEval().played - 1].z = 1; drawInput(); }
  else if (act === 'uncut') { DRAFT.s.forEach(function (x) { if (x) delete x.z; }); drawInput(); }
  else if (act === 'toadmin') { if (window.__PREVIEW) { e.preventDefault(); switchMode('admin'); } }
  else if (typeof adminClick === 'function') adminClick(act, t, e);
});
document.addEventListener('input', function (e) {
  var t = e.target;
  if (t.dataset.sp && DRAFT) {
    var a = t.dataset.sp.split(':').map(Number);
    var v = t.value.replace(/[０-９]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); }).replace(/\D/g, '').slice(0, S.D.byId[DRAFT.id].f.k === 'n100' && a[0] === 1 ? 3 : 2);
    if (v !== t.value) t.value = v;
    var s = DRAFT.s[a[0]] = DRAFT.s[a[0]] || { p: [] }; s.p = s.p || [];
    s.p[a[1]] = v === '' ? null : Number(v);
    delete s.w;
    /* 形が変わらないとき（行の数・同点の選択が同じ）は、まとめと押せるかどうかだけ直す（iPhone でキーボードが閉じないように） */
    if (draftSig() === DRAFT.sig) partialInput(); else drawInput();
    if (v.length === 3 || (v.length === 2 && !(v === '10' && S.D.byId[DRAFT.id].f.k === 'n100' && a[0] === 1)) || (v === '0')) { var nx = SHEET && (SHEET.el.querySelector('[data-sp="' + a[0] + ':' + (a[1] + 1) + '"]') || SHEET.el.querySelector('[data-sp="' + (a[0] + 1) + ':0"]')); if (nx && nx.value === '') nx.focus(); }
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
  /* iPhone の2回押し拡大の念押し（touch-action が効かない場面の備え） */
  document.addEventListener('dblclick', function (e) { if (!/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) e.preventDefault(); }, { passive: false });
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
