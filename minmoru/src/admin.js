/* みんもる：運営の画面 */
'use strict';
var A = { authed: false, checking: true, W: null, Winfo: null, Wmap: null, dirty: false, sec: null, presets: null, mapEdit: 'court', busy: false, gFilter: 'all', rules: { st: '', msg: '', bad: false }, logErr: '' };
function setATab(t) { S.atab = t; LS.set('mm_atab', t); renderAdmin(); window.scrollTo(0, 0); }

/* ---------- 入る ---------- */
function adminEnter() {
  S.mode = 'admin';
  if (S.demo) { A.authed = true; A.checking = false; startAdminData(); return; }
  A.checking = true; renderAdmin();
  B.waitUser().then(function (u) { A.checking = false; A.authed = !!u; if (u) startAdminData(); else renderAdmin(); }, function () { A.checking = false; A.authed = false; A.logErr = 'Firebase を読み込めませんでした。電波を確かめてください'; renderAdmin(); });
}
function startAdminData() {
  if (UNSUB) { UNSUB(); UNSUB = null; }
  S.idle = false;
  UNSUB = B.subDoc('pub/t', function (doc, fromCache) {
    S.doc = doc; S.D = derive(doc); S.loaded = true; S.fromCache = !!fromCache; S.gotAt = Date.now(); S.err = '';
    afterData();
  }, function (e) { S.err = (e && e.code) || 'error'; S.loaded = true; renderAdmin(); });
  loadSec();
  if (!S.demo) checkRules();
}
function loadSec() {
  B.get('sec/pin').then(function (p) { A.sec = p || { pin: '', pinId: '' }; renderAdmin(); }, function () {});
  B.get('sec/presets').then(function (p) { A.presets = (p && p.list) || []; if (S.atab === 'setup') renderAdmin(); }, function () { A.presets = []; });
}
function adminAfterData() {
  /* 設定の下書き：保存していない変更がなければ、サーバーの中身に合わせる */
  if (!A.dirty && S.doc) { A.W = fixCfg(clone(S.doc.cfg)); A.Winfo = { name: S.doc.name, date: S.doc.date, note: S.doc.note || '' }; A.Wmap = clone(S.doc.map) || null; }
  renderAdmin();
}

/* ---------- 運営の書き込み ---------- */
function runOp(fn, okMsg) {
  if (A.busy) { toast('前の操作を送っています。少し待ってください', true); return Promise.resolve(null); }
  A.busy = true; renderBusy();
  return B.staffTx('pub/t', function (cur) { return fn(cur); }).then(function (res) {
    A.busy = false; if (okMsg) toast(typeof okMsg === 'function' ? okMsg(res) : okMsg); renderAdmin(); return res;
  }, function (e) {
    A.busy = false; renderAdmin();
    var msg = e && e.code === 'stop' ? e.message : e && e.code === 'permission-denied' ? '書き込みを断られました（ルールが古いか、運営としてログインしていません。システムタブを見てください）' : e && e.code === 'conflict' ? e.message : 'うまくいきませんでした（' + ((e && (e.code || e.message)) || '') + '）。電波を確かめて、もう一度押してください';
    toast(msg, true); throw e;
  });
}
function renderBusy() { var b = $('busyline'); if (b) b.hidden = !A.busy; }
function genPin(prev) { var p; do { p = String(Math.floor(Math.random() * 10000)); while (p.length < 4) p = '0' + p; } while (p === prev); return p; }
function makePin(on) {
  var pin = on ? genPin(A.sec && A.sec.pin) : '', pinId = 'n' + ENG.rid(10);
  return B.setStaff('sec/pin', { pin: pin, pinId: pinId }).then(function () { A.sec = { pin: pin, pinId: pinId }; return pinId; });
}

/* ---------- 画面 ---------- */
function renderAdmin() {
  var app = $('app'); if (!app) return;
  var head = '<div class="wrap"><div class="top"><div class="org">みんもる　運営</div><button class="ib" data-act="fs"></button><button class="ib" data-act="theme"></button></div>' +
    '<div class="row" style="margin-bottom:6px"><a class="btn sm" href="' + (window.__PREVIEW ? '#' : '../') + '" data-act="toview">← 参加者の画面へ</a>' + (S.demo ? '<span class="tag wait">練習モード</span>' : '') + '</div>';
  if (!A.authed) { app.innerHTML = head + loginHtml() + footA() + '</div>'; applyLook(); return; }
  var d = S.doc, D = S.D;
  if (S.atab === 'setup' && d && d.status === 'prep') head += '<div id="busyline" class="small" ' + (A.busy ? '' : 'hidden') + '>送っています…</div>';
  else head += '<div class="hero"><h1 class="title" style="font-size:clamp(1.7rem,8vw,2.4rem)">' + esc(d ? d.name : '大会がありません') + '</h1>' + (d ? '<div class="sub">' + esc(dateJa(d.date)) + '　' + statusJa(d) + '</div>' : '') + netHtml() + '<div id="busyline" class="small" ' + (A.busy ? '' : 'hidden') + '>送っています…</div></div>';
  var body = '';
  if (!S.loaded) body = '<div class="box flat">読み込んでいます…</div>';
  else if (!d) body = '<div class="box"><h2>大会を作る</h2><p>' + wb('まだ|大会が|ありません。|作ると、|参加者の|画面に|「準備中」と|出ます。') + '</p><button class="btn primary wide" data-act="create">大会を作る</button></div>';
  else body = S.atab === 'people' ? aPeople(D) : S.atab === 'games' ? aGames(D) : S.atab === 'setup' ? aSetup(D) : S.atab === 'sys' ? aSys() : aHome(D);
  var badge = {};
  if (D && D.status === 'run') { var w = D.all.filter(function (m) { return m.ready && !m.ev.done && m.n === currentSlot(D); }).length; if (w) badge.games = w; }
  var tabs = d ? tabsHtml([['home', '進行'], ['people', '参加'], ['games', '試合'], ['setup', '設定'], ['sys', 'システム']], S.atab, badge) : '';
  app.innerHTML = head + body + footA() + '</div>' + tabs;
  applyLook();
}
function footA() { return '<div class="foot"><a class="btn sm" href="' + (window.__PREVIEW ? '#' : '../') + '" data-act="toview">参加者の画面へ戻る</a><div>版 ' + esc(VER) + (S.demo ? '（練習）' : '') + '</div></div>'; }
function statusJa(d) { return d.status === 'prep' ? '準備中' : d.status === 'run' ? '進行中' : '終わりました'; }
function loginHtml() {
  if (A.checking) return '<div class="box flat">確かめています…</div>';
  return '<div class="box"><h2>運営としてログイン</h2><p>' + wb('運営パスコードを|入れてください。') + '</p><input type="text" name="username" autocomplete="username" value="' + BK.STAFF_EMAIL + '" hidden><input id="pass" type="password" autocomplete="current-password" placeholder="運営パスコード"><button class="btn primary wide" style="margin-top:10px" data-act="login">ログイン</button><div id="loginMsg" class="small" style="margin-top:6px;color:var(--danger)">' + esc(A.logErr) + '</div></div>' +
    '<div class="box flat"><h3>練習してみる</h3><p>' + wb('本番の|データとは|つながらず、|この端末の|中だけで|すべての|操作を|試せます。') + '</p><button class="btn wide" data-act="practice">練習モードで開く</button></div>';
}

/* ---------- 進行 ---------- */
function stepsOf(D) {
  var c = D.cfg, d = D.doc, list = [['設定', !!c.ok]];
  var pb = c.unit === 1 || c.make === 'draw';
  list.push(['参加者', pb ? (d.people || []).length >= 2 : D.tord.length >= 2]);
  if (pb && c.unit > 1) list.push(['チーム', D.tord.length >= 2]);
  list.push(['公開', d.status !== 'prep']);
  if (hasLeague(c)) list.push([hasKo(c) ? '予選' : '試合', D.lgDone]);
  if (hasKo(c)) list.push([hasLeague(c) ? '本戦' : 'トーナメント', D.koDone]);
  list.push(['終了', d.status === 'done']);
  return list;
}
function aHome(D) {
  var d = D.doc, c = D.cfg, h = '';
  var steps = stepsOf(D), nowI = steps.findIndex(function (s) { return !s[1]; });
  h += '<div class="box"><div class="steps">' + steps.map(function (s, i) { return '<span class="' + (s[1] ? 'done' : i === nowI ? 'now' : '') + '">' + (s[1] ? '✓ ' : '') + s[0] + '</span>'; }).join('') + '</div>' + todoHtml(D) + '</div>';
  if (d.status !== 'done') h += linkCardHtml();
  if (d.status === 'run') {
    h += pinCardHtml(D);
    var cur = currentSlot(D);
    var waits = D.all.filter(function (m) { return m.ready && !m.ev.done && m.n === cur; });
    var doneN = D.all.filter(function (m) { return m.ev.done; }).length;
    h += '<div class="box flat"><h3>結果　' + doneN + ' / ' + D.all.length + ' 試合</h3>' + (cur ? '<div class="muted">いまは第' + cur + '試合</div>' : '') +
      (waits.length ? '<ul class="waitlist">' + waits.map(function (m) { return '<li><button class="mrow" data-m="' + m.id + '" style="margin:0"><span class="c"><b>' + m.c + '</b>コート</span><span class="ts">' + m.t.map(function (id) { return '<span class="nm">' + esc(teamName(D, id)) + '</span>'; }).join('') + '</span><span class="sc"><span class="tag wait">結果待ち</span></span></button></li>'; }).join('') + '</ul>' : '') + '</div>';
    var ties = openTies(D);
    if (ties.length && hasLeague(c)) h += '<div class="box" style="border-color:var(--yellow)"><h3>順位が並んでいるところ</h3><p class="small">' + wb('決め方で|差が|つかなかった|チームです。|' + tieJa(c) + 'を|したら、|順番を|入れてください。|入れなくても|大会は|進められます|（表の順で|仮に|並べます）。') + '</p>' + ties.map(function (t, i) { return '<div class="teamcard"><b>' + (D.stand.length > 1 ? letter(t.g) + '組 ' : '') + t.rank + '位で並び</b><div class="nm">' + t.ids.map(function (id) { return esc(teamName(D, id)); }).join('・') + '</div><button class="btn sm" style="margin-top:6px" data-act="tie" data-g="' + t.g + '" data-ids="' + t.ids.join(',') + '">順番を入れる</button></div>'; }).join('') + '</div>';
  }
  if (d.status === 'done') h += '<div class="box"><h3>結果の画像</h3><p class="small">' + wb('LINEなどに|貼る|画像です。|作ったら|「保存・共有」で|写真に|入れられます。') + '</p><div class="row"><button class="btn" data-act="img" data-k="rank">成績表</button><button class="btn" data-act="img" data-k="games">全試合の結果</button>' + (hasLeague(c) && matchSize(c) === 2 && lgKind(c) !== 'rnd' ? '<button class="btn" data-act="img" data-k="league">リーグ表</button>' : '') + '</div><div id="imgout" class="imgout"></div></div>';
  if (d.status !== 'prep') h += '<div class="box flat"><h3>今日の決まり</h3><dl class="kv"><dt>参加</dt><dd>' + esc(unitJa(c)) + '</dd><dt>形式</dt><dd>' + esc(fmtJa(c)) + '</dd><dt>試合</dt><dd>' + esc(matchJa(c)) + '</dd>' + (limJa(c) ? '<dt>制限</dt><dd>' + esc(limJa(c)) + '</dd>' : '') + (hasLeague(c) ? '<dt>順位</dt><dd>' + esc(howRank(c)) + '</dd>' : '') + '</dl></div>';
  return h;
}
function todoHtml(D) {
  var d = D.doc, c = D.cfg, pb = c.unit === 1 || c.make === 'draw';
  var t = function (msg, btn, act, extra) { return '<div class="todo">' + wb(msg) + '</div>' + (btn ? '<button class="btn primary wide" data-act="' + act + '"' + (extra || '') + '>' + esc(btn) + '</button>' : ''); };
  if (d.status === 'prep') {
    if (A.dirty) return t('設定が|途中です。|最後の|「確認」まで|進んで|決めてください', '設定の続きをする', 'go-setup');
    if (!c.ok) return t('まず|大会の|設定を|決めて|保存してください', '設定を開く', 'go-setup');
    if (pb && (d.people || []).length < 2) return t('参加者の|名前を|入れてください', '参加者を入れる', 'go-people');
    if (!pb && D.tord.length < 2) return t('参加する|チームを|入れてください', 'チームを入れる', 'go-people');
    if (pb && c.unit > 1 && !D.tord.length) return t((d.people || []).length + '人を|くじで|チームに|分けます', 'チームを抽選する', 'draw');
    var why = OPS.checkStart(d);
    if (why) return t(why, '設定を開く', 'go-setup');
    return t('準備が|できました。|組み合わせを|作って|参加者に|公開します', '組み合わせを作って公開', 'start');
  }
  if (d.status === 'run') {
    if (hasLeague(c) && !D.lgDone) { var left = D.lg.filter(function (m) { return !m.ev.done; }).length; return t((hasKo(c) ? '予選' : '試合') + 'の|結果を|待っています（のこり ' + left + ' 試合）'); }
    if (hasKo(c) && hasLeague(c) && !d.bracket) return t('予選が|終わりました。|本戦の|組み合わせを|出します', '本戦の組み合わせを出す', 'advance');
    if (hasKo(c) && !D.koDone) { var l2 = D.ko.filter(function (m) { return !m.ev.done; }).length; return t('本戦の|結果を|待っています（のこり ' + l2 + ' 試合）'); }
    return t('全部の|試合が|終わりました。|大会を|終えてください', '大会を終える', 'finish');
  }
  return t('大会は|終わりました。|参加者の|画面に|最終順位が|出ています', '次の大会を準備する', 'newev');
}
function linkCardHtml() {
  return '<div class="box flat"><div class="row"><div class="grow"><h3 style="margin:0">参加者に送るリンク</h3></div><button class="btn sm" data-act="copylink">リンクをコピー</button></div><input id="pubUrl" type="text" readonly value="' + PUBLIC_URL + '" aria-label="参加者に送るリンク" style="margin-top:8px;font-size:1rem">' +
    (S.demo ? '<p class="small muted" style="margin:6px 0 0">' + wb('いまは|練習なので、|このリンクに|この大会は|出ません。') + '</p>' : '') + '</div>';
}
/* コピーできたら知らせる。できない端末では、リンクを選んだ状態にして長押しを案内する */
function copyLink() {
  var ok = function () { toast('リンクをコピーしました'); };
  var ng = function () { var i = $('pubUrl'), done = false; if (i) { i.focus(); i.setSelectionRange(0, i.value.length); try { done = document.execCommand('copy'); } catch (e) {} } if (done) ok(); else toast('コピーできませんでした。リンクを長押ししてコピーしてください', true); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(PUBLIC_URL).then(ok, ng); else ng();
}
function pinCardHtml(D) {
  var d = D.doc, pin = A.sec && A.sec.pin;
  var h = '<div class="box" style="border-color:var(--cyan)"><h3>今日のPIN</h3>';
  if (!d.pinOn) h += '<p>' + wb('PINなしで|結果を|送れます。') + '</p><button class="btn" data-act="pinon">PINを使う</button>';
  else if (A.sec && A.sec.pinId && A.sec.pinId === d.pinId) h += '<div class="pinbig">' + esc(pin) + '</div><p class="small">' + wb('ホワイトボードに|書いて|ください。|参加者は|自分の|端末で|1回|入れます。') + '</p><div class="row"><button class="btn sm" data-act="pinnew">PINを作り直す</button><button class="btn sm" data-act="pinoff">PINなしにする</button></div>';
  else h += '<p>' + wb('PINを|読み込めていません。') + '</p><button class="btn" data-act="pinnew">PINを作る</button>';
  h += '<div class="row" style="margin-top:10px;border-top:1px dashed var(--line);padding-top:10px"><div class="grow"><b>参加者の入力：</b>' + (d.input ? '<span class="tag ok">受け付け中</span>' : '<span class="tag red">止めています</span>') + '</div><button class="btn sm" data-act="input" data-on="' + (d.input ? 0 : 1) + '">' + (d.input ? '止める' : '受け付ける') + '</button></div>';
  return h + '</div>';
}

/* ---------- 参加 ---------- */
function aPeople(D) {
  var d = D.doc, c = D.cfg, pb = c.unit === 1 || c.make === 'draw', h = '';
  var prep = d.status === 'prep';
  if (pb) {
    if (prep) h += '<div class="box"><h2>参加者を入れる</h2><label class="f" for="pplIn">名前（1行に1人。まとめて貼り付けもできます）</label><textarea id="pplIn" placeholder="やまだ&#10;さとう&#10;すずき"></textarea><button class="btn primary wide" style="margin-top:8px" data-act="addppl">入れる</button></div>';
    var P = d.people || [];
    h += '<div class="box flat"><h3>参加者　' + P.length + '人</h3>' + (P.length ? '<ul class="plist">' + P.map(function (p) { return '<li><span class="grow nm">' + esc(p.n) + '</span><button class="btn sm" data-act="renp" data-id="' + p.id + '">名前</button>' + (prep ? '<button class="btn sm warn" data-act="delp" data-id="' + p.id + '">外す</button>' : '') + '</li>'; }).join('') + '</ul>' : '<p class="muted">まだいません。</p>') + '</div>';
    if (c.unit > 1 && prep && P.length >= 2) {
      var T = D.tord.length || Math.max(2, Math.round(P.length / c.unit));
      var sizes = sizeText(P.length, T);
      h += '<div class="box"><h2>チームの抽選</h2><p>' + esc(P.length + '人 → ' + T + 'チーム（' + sizes + '）') + '</p><div class="row"><button class="btn sm" data-act="tcount" data-d="-1" ' + (T <= 2 ? 'disabled' : '') + '>チームを減らす</button><button class="btn sm" data-act="tcount" data-d="1" ' + (T >= P.length ? 'disabled' : '') + '>チームを増やす</button></div><button class="btn primary wide" style="margin-top:8px" data-act="draw" data-n="' + T + '">' + (D.tord.length ? '抽選し直す' : '抽選する') + '</button></div>';
    }
  } else if (prep) {
    h += '<div class="box"><h2>チームを入れる</h2><label class="f" for="tnIn">チーム名</label><input id="tnIn" type="text" autocomplete="off"><label class="f" for="tmIn">メンバー（1行に1人・なくてもよい）</label><textarea id="tmIn" style="min-height:90px"></textarea><button class="btn primary wide" style="margin-top:8px" data-act="addteam">チームを入れる</button></div>';
  }
  if (D.tord.length) {
    h += '<div class="box flat"><h3>' + (c.unit === 1 ? '参加者（試合の名前）' : 'チーム') + '　' + D.tord.length + '</h3>' + D.tord.map(function (id) {
      var t = D.teams[id];
      return '<div class="teamcard"><div class="row"><div class="grow"><b class="nm">' + esc(t.n) + '</b>' + (t.mem && t.mem.length ? '<div class="muted nm">' + esc(t.mem.join('・')) + '</div>' : '') + '</div><button class="btn sm" data-act="editteam" data-id="' + id + '">直す</button>' + (prep && !pb ? '<button class="btn sm warn" data-act="delteam" data-id="' + id + '">外す</button>' : '') + '</div></div>';
    }).join('') + '</div>';
  }
  if (!prep) h += '<p class="small muted">' + wb('公開したあとも、|名前と|メンバーは|直せます。|チームの|増減は|「試合」タブの|「組み合わせを作り直す」から|（結果が|入る前だけ）。') + '</p>';
  return h;
}
function sizeText(P, T) { var a = Math.floor(P / T), r = P % T; return r ? (a + 1) + '人×' + r + '・' + a + '人×' + (T - r) : a + '人×' + T; }

/* ---------- 試合 ---------- */
function aGames(D) {
  var d = D.doc, h = '';
  if (d.status === 'prep') return '<div class="box flat">' + wb('組み合わせは|まだ|ありません。|「進行」から|公開すると|ここに|出ます。') + '</div>';
  h += '<div class="row" style="margin-top:10px"><button class="chip" data-act="gf" data-v="all" aria-pressed="' + (A.gFilter === 'all') + '">全部</button><button class="chip" data-act="gf" data-v="wait" aria-pressed="' + (A.gFilter === 'wait') + '">結果待ちだけ</button></div>';
  h += '<p class="small muted">' + wb('試合を|押すと、|結果を|入れたり|直したり|できます。') + '</p>';
  var last = null, cur = currentSlot(D);
  D.all.forEach(function (m) {
    if (A.gFilter === 'wait' && (m.ev.done || !m.ready)) return;
    if (m.n !== last) { h += '<div class="slot-h">第' + m.n + '試合' + (m.n === cur ? '<span class="tag wait">いま</span>' : '') + '</div>'; last = m.n; }
    h += matchRow(D, m, null, true);
  });
  if (hasLeague(D.cfg)) { h += '<h2 class="h-sec">' + (hasKo(D.cfg) ? '予選の順位' : '順位') + '</h2><div class="how">順位の決め方：' + esc(howRank(D.cfg)) + '</div>'; D.stand.forEach(function (rows, gi) { h += standTable(D, rows, gi, null, true); }); }
  if (D.doc.status === 'done' && D.doc.final) h += finalHtml(D, null);
  if (d.status === 'run') {
    h += '<div class="box flat"><h3>組み合わせを作り直す</h3><p class="small">' + wb('欠席や|飛び入りで|チームが|変わったとき。|結果が|1つも|入っていない|ときだけ|できます。|チームは|「参加」タブで|直してから。') + '</p><div class="row"><button class="btn sm" data-act="rebuild">組み合わせを作り直す</button><button class="btn sm" data-act="unpublish">準備に戻す</button></div>' +
      (D.doc.bracket && hasLeague(D.cfg) ? '<button class="btn sm" style="margin-top:8px" data-act="advance">本戦を出し直す（本戦の結果が入る前だけ）</button>' : '') + '</div>';
    h += '<div class="box flat"><h3>大会を終える</h3><p class="small">' + wb('終えると、|参加者の|画面に|最終順位が|出て、|結果の|入力が|止まります。') + '</p><button class="btn" data-act="finish">大会を終える</button></div>';
  }
  if (d.status === 'done') h += '<div class="box flat"><button class="btn sm" data-act="reopen">終えた大会を、進行中に戻す</button></div>';
  return h;
}

/* ---------- 設定（1画面に1テーマ。戻る／次へで進む） ---------- */
var WZ = { info: ['大会', '大会の情報'], join: ['参加', '参加のしかた'], fmt: ['形式', '大会の形式'], match: ['試合', '試合の形'], lim: ['制限', '制限ルール'], rank: ['順位', '順位の決め方'], place: ['会場', '会場とPIN'], ok: ['確認', 'この設定でよいですか'] };
function wzSteps(W) { return ['info', 'join', 'fmt', 'match', 'lim'].concat(hasLeague(W) ? ['rank'] : [], ['place', 'ok']); }
function wzGo(s) { A.step = s; renderAdmin(); window.scrollTo(0, 0); }
/* 横並びの選択ボタン。list = [[値, 表示, 小さい説明]] */
function seg(key, list, cur, n) {
  return '<div class="seg" style="--n:' + (n || list.length) + '">' + list.map(function (x) {
    return '<button data-act="w" data-k="' + key + '" data-v="' + esc(JSON.stringify(x[0])) + '" aria-pressed="' + (JSON.stringify(cur) === JSON.stringify(x[0])) + '">' + wb(x[1]) + (x[2] ? '<small>' + wb(x[2]) + '</small>' : '') + '</button>';
  }).join('') + '</div>';
}
function stepper(key, v, unit, min, max, by) {
  var b = function (d, s, l) { return '<button data-act="w" data-k="' + key + '" data-v="' + Math.max(min, Math.min(max, v + d)) + '" aria-label="' + l + '" ' + (v + d < min || v + d > max ? 'disabled' : '') + '>' + s + '</button>'; };
  return '<div class="stepper">' + b(-by, '−', '減らす') + '<b>' + v + '<small>' + unit + '</small></b>' + b(by, '＋', '増やす') + '</div>';
}
function q(label, body, note) { return '<div class="q"><h3>' + label + '</h3>' + body + (note ? '<p class="small muted">' + wb(note) + '</p>' : '') + '</div>'; }
var F4 = [[{ k: 'one' }, '1セット'], [{ k: 'two' }, '2セット', '表裏'], [{ k: 'bo', n: 2 }, '2先'], [{ k: 'bo', n: 3 }, '3先']];

function aSetup(D) {
  var d = D.doc, prep = d.status === 'prep';
  var W = A.W || fixCfg(d.cfg), I = A.Winfo || { name: d.name, date: d.date, note: d.note };
  if (!prep) {
    return '<div class="box"><h2>大会の情報</h2>' + infoFields(I) + '</div>' +
      '<div class="note info">' + wb('組み合わせを|公開したので、|形式や|順位の決め方は|変えられません。|変えるときは|「試合」タブの|「準備に戻す」から|（結果が|入る前だけ）。') + '</div>' +
      '<div class="box flat"><h3>いまの設定</h3>' + cfgList(D.cfg) + '</div>' +
      '<div class="box"><h2>会場のコート図</h2>' + mapEditor(D, prep) + '</div>' +
      '<div id="saveBar" class="wznav" ' + (A.dirty ? '' : 'hidden') + '><button class="btn" data-act="cfgundo">元に戻す</button><button class="btn primary" data-act="cfgsave">保存する</button></div>';
  }
  var steps = wzSteps(W);
  if (steps.indexOf(A.step) < 0) A.step = d.cfg && d.cfg.ok && !A.dirty ? 'ok' : 'info';
  var i = steps.indexOf(A.step), s = A.step, last = s === 'ok';
  var body = s === 'info' ? wzInfo(I) : s === 'join' ? wzJoin(W) : s === 'fmt' ? wzFmt(W) : s === 'match' ? wzMatch(W) : s === 'lim' ? wzLim(W) : s === 'rank' ? wzRank(W) : s === 'place' ? wzPlace(D, W) : wzOk(W, I);
  return '<nav class="wzbar" aria-label="設定の順番">' + steps.map(function (x, j) { return '<button data-act="wz" data-s="' + x + '" ' + (j === i ? 'aria-current="step"' : '') + '>' + WZ[x][0] + '</button>'; }).join('') + '</nav>' +
    '<div class="box wz"><h2>' + WZ[s][1] + '</h2>' + body + '</div>' +
    '<div class="wznav">' + (i ? '<button class="btn" data-act="wz" data-s="' + steps[i - 1] + '">戻る</button>' : '') +
    (last ? '<button class="btn primary" data-act="cfgsave" ' + (A.dirty || !(d.cfg && d.cfg.ok) ? '' : 'disabled') + '>' + (A.dirty || !(d.cfg && d.cfg.ok) ? 'この設定で決める' : '保存してあります') + '</button>'
      : '<button class="btn primary" data-act="wz" data-s="' + steps[i + 1] + '">' + WZ[steps[i + 1]][0] + 'へ</button>') + '</div>';
}
function infoFields(I) {
  return '<label class="f" for="cfName">大会の名前</label><input id="cfName" type="text" value="' + esc(I.name) + '" data-w="name"><label class="f" for="cfDate">開催日</label><input id="cfDate" type="date" value="' + esc(I.date) + '" data-w="date"><label class="f" for="cfNote">参加者へのお知らせ（なくてもよい）</label><textarea id="cfNote" data-w="note" style="min-height:70px">' + esc(I.note || '') + '</textarea>';
}
function wzInfo(I) {
  var L = A.presets || [];
  return infoFields(I) + (L.length ? '<div class="q"><h3>前にとっておいた型を使う</h3><ul class="plist">' + L.map(function (p, i) {
    return '<li><span class="grow nm"><b>' + esc(p.name) + '</b><span class="small muted" style="display:block">' + esc(fmtJa(fixCfg(p.cfg))) + '</span></span><button class="btn sm" data-act="pload" data-i="' + i + '">使う</button><button class="btn sm warn" data-act="pdel" data-i="' + i + '">消す</button></li>';
  }).join('') + '</ul></div>' : '');
}
function wzJoin(W) {
  return q('1チームの人数', seg('unit', [[1, '1人', '個人戦'], [2, '2人'], [3, '3人'], [4, '4人'], [5, '5人'], [6, '6人']], W.unit, 3)) +
    (W.unit > 1 ? q('チームの作り方', seg('make', [['draw', '当日くじ', '個人の名前を|入れて分ける'], ['team', 'チームで参加', 'チーム名を|入れる']], W.make)) : '');
}
function wzFmt(W) {
  var k = lgKind(W), h = q('組み合わせ', seg('v.lg', [['rr', '総当たり'], ['grp', '組分け|総当たり'], ['rnd', '回数を|決める'], ['ko', 'トーナメント|だけ']], k, 2),
    k === 'rr' ? '全チームと|当たります。' : k === 'grp' ? '組の中で|総当たりを|します。' : k === 'rnd' ? '決めた回数だけ、|なるべく|別の相手と|当たります。' : '負けたら|終わりです。|組み合わせは|くじで決めます。');
  if (k === 'rr' || k === 'grp') {
    if (k === 'grp') h += q('組の数', stepper('lg.groups', W.lg.groups, '組', 2, 8, 1));
    h += q('同じ相手と', seg('lg.times', [[1, '1回ずつ'], [2, '2回ずつ']], W.lg.times));
  }
  if (k === 'rnd') h += q('1チームの試合数', stepper('lg.rounds', W.lg.rounds, '回', 1, 10, 1), W.lg.size === 2 ? 'チーム数が|奇数のときは、|毎回|1チームが|お休みです。' : '') +
    q('1試合の対戦', seg('lg.size', [[2, '2チーム戦'], [3, '3チーム戦']], W.lg.size), W.lg.size === 3 ? '3で|割り切れないときは、|一部が|2チーム戦に|なります。' : '');
  if (hasLeague(W)) {
    h += q('そのあとのトーナメント', seg('v.ko', [[false, 'なし'], [true, 'あり']], hasKo(W)));
    if (hasKo(W)) h += k === 'grp' ? q('各組から進む数', stepper('ko.per', W.ko.per, 'チーム', 1, 8, 1), '本戦は|' + W.ko.per * W.lg.groups + 'チームです。') : q('進む数', '<div class="row"><span>上位</span>' + stepper('ko.adv', W.ko.adv, 'チーム', 2, 32, 1) + '</div>', '4・8・16|以外の数では、|上位に|1回戦なしの|チームが|出ます。');
  }
  if (hasKo(W)) h += q('3位決定戦', seg('ko.third', [[false, 'なし'], [true, 'あり']], W.ko.third));
  return h;
}
function wzMatch(W) {
  var h = '';
  if (hasLeague(W)) h += q(hasKo(W) ? '予選' : '全試合', seg('f1', F4, W.f1));
  if (hasKo(W)) {
    h += q(hasLeague(W) ? '本戦' : 'トーナメント', seg('f2', F4, W.f2));
    h += q('決勝', seg('v.ff', [[false, '上と同じ'], [true, '決勝だけ|変える']], !!W.ff) + (W.ff ? seg('ff', F4, W.ff) : ''));
  }
  h += '<p class="small muted">' + wb('2先は|2セット先取、|3先は|3セット先取です。') + '</p>';
  h += q('結果の入れ方', seg('input', [['pts', 'セットごとの|点数'], ['win', '勝ち負け|だけ']], W.input));
  if (!hasLeague(W)) h += q('並んだときの決着', seg('tie', [['mo', 'モルック|アウト'], ['jk', 'ジャンケン']], W.tie));
  return h;
}
function wzLim(W) {
  var L = W.lim;
  return q('ターン制限（1セット）', '<div class="lim">' + seg('v.turn', [[true, 'あり'], [false, 'なし']], L.turn > 0) + (L.turn ? stepper('lim.turn', L.turn, 'ターン', 1, 50, 1) : '') + '</div>') +
    q('時間制限（1試合）', '<div class="lim">' + seg('v.time', [[true, 'あり'], [false, 'なし']], L.time > 0) + (L.time ? stepper('lim.time', L.time, '分', 5, 180, 5) : '') + '</div>') +
    (L.time ? q('時間になったら', seg('lim.end', [['this', 'このターンで|終わり'], ['next', '次のターンで|終わり']], L.end)) : '') +
    q('37点ルール', seg('lim.r37', [[true, 'あり'], [false, 'なし']], L.r37), '37点以上で|フォルトすると|25点に|戻ります。') +
    '<p class="small muted">' + wb('ここで決めた|ことは、|参加者の|「会場・決まり」に|出ます。|時間を計ったり|点を数えたりは|しません。') + '</p>';
}
var KEY_SEG = { w: '勝ち数', rp: '順位点', sw: 'セット数', sd: 'セット差', pt: '総得点', pd: '得失点差', h2h: '直接対決' };
function wzRank(W) {
  var ok = keyOptions(W), cur = effKeys(W), h = '<div class="prio">';
  for (var i = 0; i < 3; i++) {
    h += '<div><h3>優先' + (i + 1) + '</h3>';
    if (i <= cur.length) {
      ok.forEach(function (x) { if (cur.indexOf(x) >= 0 && cur.indexOf(x) < i) return; h += '<button data-act="key" data-i="' + i + '" data-kx="' + x + '" aria-pressed="' + (cur[i] === x) + '">' + KEY_SEG[x] + '</button>'; });
      if (i) h += '<button data-act="key" data-i="' + i + '" data-kx="" aria-pressed="' + !cur[i] + '">なし</button>';
    }
    h += '</div>';
  }
  h += '</div>' + q('それでも並んだら', seg('tie', [['mo', 'モルック|アウト'], ['jk', 'ジャンケン']], W.tie));
  if (matchSize(W) === 3) h += '<p class="small muted">' + wb('順位点は、|1試合ごとに|1位2点・|2位1点です。') + '</p>';
  return h + '<div class="how"><b>順位：</b>' + esc(howRank(W)) + '</div>';
}
function wzPlace(D, W) {
  return q('コート数', stepper('courts', W.courts, '面', 1, 40, 1)) +
    q('結果を送るときのPIN', seg('pinOn', [[true, '使う'], [false, '使わない']], W.pinOn !== false), '使うと、|公開したときに|4けたの|PINが|できます。') +
    '<div class="q"><h3>会場のコート図</h3>' + mapEditor(D, true) + '</div>';
}
/* 設定の一覧。edit=true で各行を押すとその画面へ */
function cfgList(c, I, edit) {
  var rows = [];
  if (I) rows.push(['info', '大会', I.name + '　' + dateJa(I.date)]);
  rows.push(['join', '参加', unitJa(c)], ['fmt', '形式', fmtJa(c)], ['match', '試合', matchJa(c) + '／' + (c.input === 'win' ? '勝ち負けを入力' : '点数を入力')], ['lim', '制限', limJa(c) || 'なし']);
  if (hasLeague(c)) rows.push(['rank', '順位', howRank(c)]);
  rows.push(['place', '会場', 'コート' + c.courts + '面・PIN' + (c.pinOn !== false ? 'あり' : 'なし')]);
  return '<div class="sumlist">' + rows.map(function (r) { var x = '<b>' + r[1] + '</b><span' + (r[0] === 'info' ? ' class="nm"' : '') + '>' + esc(r[2]).replace(/([・／→]|チームを|ときは|なったら|並んだら)/g, '$1<wbr>') + '</span>'; return edit ? '<button data-act="wz" data-s="' + r[0] + '">' + x + '<i>直す</i></button>' : '<div>' + x + '</div>'; }).join('') + '</div>';
}
function wzOk(W, I) {
  return cfgList(W, I, true) + '<div class="q"><h3>型としてとっておく（なくてもよい）</h3><p class="small muted">' + wb('名前を付けると、|次から|「大会」の画面で|選べます。') + '</p><div class="row"><input id="pname" type="text" class="grow" style="width:auto" placeholder="型の名前" aria-label="型の名前"><button class="btn" data-act="psave">とっておく</button></div></div>';
}
function mapEditor(D, prep) {
  var m = cleanMap(A.Wmap) || null, courts = (A.W || D.cfg).courts;
  var h = '';
  if (!m) return h + '<p class="small">' + wb('コートの|並びと|本部・トイレを|図にして、|参加者に|見せられます|（なくてもよい）。') + '</p><button class="btn" data-act="mapnew">コート図を作る</button>';
  h += '<div class="row"><span>横</span>' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<button class="chip" data-act="mapsz" data-k="cols" data-v="' + n + '" aria-pressed="' + (m.cols === n) + '">' + n + '</button>'; }).join('') + '</div>';
  h += '<div class="row" style="margin-top:6px"><span>縦</span>' + [1, 2, 3, 4].map(function (n) { return '<button class="chip" data-act="mapsz" data-k="rows" data-v="' + n + '" aria-pressed="' + (m.rows === n) + '">' + n + '</button>'; }).join('') + '</div>';
  h += '<div class="chips" style="margin-top:10px">' + [['court', 'コートを選ぶ'], ['hq', '本部を置く'], ['wc', 'トイレを置く']].map(function (x) { return '<button class="chip" data-act="mapmode" data-v="' + x[0] + '" aria-pressed="' + (A.mapEdit === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
  h += '<p class="small muted">' + (A.mapEdit === 'court' ? wb('使う|マスを|押した|順に|1コート、|2コート…に|なります。|もう一度|押すと|外れます。') : wb('図の|まわりの|枠を|押して|置きます。')) + '</p>';
  h += '<div id="mapbox">' + mapHtml(m, { edit: A.mapEdit }) + '</div>';
  if (m.slots.length !== courts) h += '<div class="note">' + wb('図の|コートは|' + m.slots.length + '面、|設定は|' + courts + '面です。') + (prep && m.slots.length ? '<button class="btn sm" style="margin-top:6px" data-act="mapfit">設定を図に合わせる（' + m.slots.length + '面）</button>' : '') + '</div>';
  h += '<label class="f" for="mapLabel">図の下の説明（会場名など）</label><input id="mapLabel" type="text" value="' + esc(m.label) + '" data-w="maplabel"><div class="row" style="margin-top:8px"><button class="btn sm warn" data-act="mapdel">コート図をやめる</button></div>';
  return h;
}

/* ---------- システム ---------- */
function aSys() {
  var h = '<div class="box flat"><h2>システム</h2><dl class="kv"><dt>版</dt><dd>' + esc(VER) + '</dd><dt>保存先</dt><dd>' + (S.demo ? '練習（この端末の中だけ）' : 'Firebase（' + esc(FIREBASE_CONFIG.projectId) + '）') + '</dd><dt>ルールの版</dt><dd>' + RULES_NO + '</dd></dl></div>';
  if (S.demo) {
    h += '<div class="box flat"><h3>練習のデータ</h3><p class="small">' + wb('この|端末の|中だけに|あります。|ほかの人には|見えません。') + '</p><button class="btn warn" data-act="wipe">練習のデータを全部消す</button>' + (FIREBASE_CONFIG ? '<button class="btn" style="margin-top:8px" data-act="leavepractice">練習をやめて本番に入る</button>' : '') + '</div>';
    return h;
  }
  var r = A.rules;
  h += '<div class="box"><h3>Firestore のルール</h3><div class="note ' + (r.st === 'ok' ? 'ok' : r.st === 'old' || r.st === 'newer' ? 'bad' : '') + '">' + (r.st === 'ok' ? '✓ 本番のルールは最新です' : r.st === 'old' ? wb('本番の|ルールが|古いか、|まだ|ありません。|「ルールを公開」を|押してください。') : r.st === 'newer' ? wb('この画面より|新しい|ルールが|公開されています。|ページを|再読み込みしてください。') : r.st === 'err' ? '確かめられませんでした' : '確かめています…') + '</div>' +
    '<label class="f" for="cid">公開ボタンの設定（Google Cloud のクライアントID）</label><input id="cid" type="text" value="' + esc(LS.get('mm_cid', '')) + '" placeholder="…apps.googleusercontent.com"><div class="row" style="margin-top:8px"><button class="btn sm" data-act="cidsave">クライアントIDを保存</button><button class="btn primary" data-act="rulespub" ' + (r.st === 'newer' ? 'disabled' : '') + '>ルールを公開</button></div><div class="small" style="margin-top:6px;' + (r.bad ? 'color:var(--danger)' : '') + '">' + esc(r.msg || '') + '</div><div class="small muted" style="margin-top:6px">運営アカウントのUID：' + esc(B.uid() || '') + '</div></div>';
  h += '<div class="box flat"><h3>運営パスコードを変える</h3><input id="pw0" type="password" autocomplete="current-password" placeholder="今のパスコード"><input id="pw1" type="password" autocomplete="new-password" placeholder="新しいパスコード（6文字以上）" style="margin-top:8px"><button class="btn" style="margin-top:8px" data-act="pwchange">変える</button></div>';
  h += '<div class="box flat"><h3>送信の記録の片付け</h3><p class="small">' + wb('参加者の|送信の|記録（PINの|確かめ|など）を|消します。|次の大会を|準備するときにも|自動で|消します。') + '</p><button class="btn sm" data-act="clearlogs">記録を消す</button></div>';
  h += '<div class="box flat"><button class="btn" data-act="logout">ログアウト</button>　<button class="btn" data-act="practice">練習モードにする</button></div>';
  return h;
}

/* ---------- ルール ---------- */
function rulesText(uid) {
  return "rules_version = '2';\n// みんもる：ルールの版 " + RULES_NO + "\nservice cloud.firestore {\n  match /databases/{database}/documents {\n" +
    "    function staff() { return request.auth != null && request.auth.uid == '" + uid + "'; }\n" +
    "    function pubPath() { return /databases/$(database)/documents/pub/t; }\n" +
    "    function secPin() { return get(/databases/$(database)/documents/sec/pin).data; }\n" +
    "    match /rulesVer/{v} { allow get: if staff() && int(v) <= " + RULES_NO + "; }\n" +
    "    match /sec/{id} { allow read, write: if staff(); }\n" +
    "    match /pub/{id} {\n      allow read: if id == 't';\n      allow create, delete: if staff();\n      allow update: if staff() || (id == 't' && partUpdate());\n    }\n" +
    "    // 参加者の結果：1試合だけ・記録（log）と一緒に・開いたときの版から\n" +
    "    function partUpdate() {\n      let p = resource.data;\n      let d = request.resource.data;\n      let op = d.rev;\n      let lp = /databases/$(database)/documents/log/$(op);\n      let lg = getAfter(lp).data;\n" +
    "      return p.status == 'run' && p.input == true && op is string && op != p.rev\n        && d.diff(p).affectedKeys().hasOnly(['m', 'rev', 'at']) && d.at == request.time\n        && !exists(lp) && existsAfter(lp) && lg.ev == p.ev\n        && d.m.diff(p.m).affectedKeys().hasOnly([lg.id])\n        && lg.id in p.m && p.m[lg.id].get('v', '') == lg.base\n        && d.m[lg.id].diff(p.m[lg.id]).affectedKeys().hasOnly(['s', 'pk', 'x', 'v', 'by', 'at'])\n        && d.m[lg.id].v == op && d.m[lg.id].by == 'p' && d.m[lg.id].at == request.time\n        && d.m[lg.id].s is list && d.m[lg.id].s.size() <= 5;\n    }\n" +
    "    match /log/{op} {\n      allow read, delete: if staff();\n      allow create: if op.matches('^p[0-9a-f]{24}$')\n        && request.resource.data.keys().hasOnly(['ev', 'id', 'base', 'pin', 'pinId', 'at', 's', 'pk', 'x'])\n        && request.resource.data.at == request.time\n        && (secPin().get('pin', '') == '' || (request.resource.data.pin == secPin().pin && request.resource.data.pinId == secPin().pinId))\n        && getAfter(pubPath()).data.rev == op && request.resource.data.ev == getAfter(pubPath()).data.ev;\n    }\n" +
    "    match /pk/{id} {\n      allow read, delete: if staff();\n      allow create: if request.resource.data.keys().hasOnly(['pin', 'pinId', 'at']) && request.resource.data.at == request.time\n        && secPin().get('pin', '') != '' && request.resource.data.pin == secPin().pin && request.resource.data.pinId == secPin().pinId;\n    }\n  }\n}\n";
}
function checkRules() {
  if (S.demo) return;
  A.rules.st = '';
  B.rulesState(RULES_NO).then(function (st) { A.rules.st = st; if (S.atab === 'sys') renderAdmin(); }, function () { A.rules.st = 'err'; if (S.atab === 'sys') renderAdmin(); });
}
var GT = null, gsiP = null;
function loadGsi() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (!gsiP) gsiP = new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = res; sc.onerror = function () { gsiP = null; rej(new Error('gsi')); }; document.head.appendChild(sc); });
  return gsiP;
}
function rulesMsg(m, bad) { A.rules.msg = m; A.rules.bad = !!bad; if (S.atab === 'sys') renderAdmin(); }
function publishRules() {
  var uid = B.uid(), cid = LS.get('mm_cid', '');
  if (!uid) return rulesMsg('運営としてログインしてから押してください', true);
  if (!cid) return rulesMsg('先にクライアントIDを保存してください', true);
  if (A.rules.st === 'newer') return rulesMsg('この画面より新しいルールが公開されています。再読み込みしてください', true);
  if (GT && GT.exp > Date.now() + 60000) return doPublish(uid);
  if (!(window.google && google.accounts && google.accounts.oauth2)) { loadGsi().then(function () { rulesMsg('準備ができました。もう一度「ルールを公開」を押してください'); }, function () { rulesMsg('Google のログイン画面を読み込めませんでした', true); }); return rulesMsg('Google のログイン画面を読み込んでいます…'); }
  var tc = google.accounts.oauth2.initTokenClient({
    client_id: cid, scope: 'https://www.googleapis.com/auth/firebase',
    callback: function (r) { if (!r || r.error || !r.access_token) { rulesMsg('ログインできませんでした（' + ((r && r.error) || '') + '）', true); return; } GT = { token: r.access_token, exp: Date.now() + (num(r.expires_in) || 3600) * 1000 }; doPublish(uid); },
    error_callback: function (e) { rulesMsg('ログインの画面を開けませんでした（' + ((e && e.type) || '') + '）', true); }
  });
  tc.requestAccessToken({ prompt: '' });
}
function doPublish(uid) {
  var pid = FIREBASE_CONFIG.projectId, base = 'https://firebaserules.googleapis.com/v1/projects/' + pid, H = { Authorization: 'Bearer ' + GT.token, 'Content-Type': 'application/json' };
  rulesMsg('本番のルールの版を確かめています…');
  B.rulesState(RULES_NO).then(function (st) {
    if (st === 'newer') throw new Error('この画面より新しいルールが公開されています。再読み込みしてください');
    rulesMsg('公開しています…');
    return fetch(base + '/rulesets', { method: 'POST', headers: H, body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: rulesText(uid) }] } }) });
  }, function (e) { if (e && e.message && /新しい/.test(e.message)) throw e; return fetch(base + '/rulesets', { method: 'POST', headers: H, body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: rulesText(uid) }] } }) }); }).then(function (r1) {
    if (!r1.ok) { if (r1.status === 401 || r1.status === 403) GT = null; return r1.text().then(function (t) { throw new Error((r1.status === 403 ? 'このGoogleアカウントには権限がありません（Firebaseの持ち主のアカウントで）' : 'ルールを送れませんでした') + '（' + r1.status + '）' + t.slice(0, 120)); }); }
    return r1.json();
  }).then(function (rs) {
    return fetch(base + '/releases/cloud.firestore', { method: 'PATCH', headers: H, body: JSON.stringify({ release: { name: 'projects/' + pid + '/releases/cloud.firestore', rulesetName: rs.name } }) }).then(function (r2) {
      if (r2.status === 404) return fetch(base + '/releases', { method: 'POST', headers: H, body: JSON.stringify({ name: 'projects/' + pid + '/releases/cloud.firestore', rulesetName: rs.name }) });
      return r2;
    });
  }).then(function (r2) {
    if (!r2.ok) throw new Error('ルールを切り替えられませんでした（' + r2.status + '）');
    rulesMsg('公開しました（ルールの版 ' + RULES_NO + '）。行き渡るまで1分ほどかかります');
    var n = 0; var poll = function () { checkRules(); if (n++ < 10 && A.rules.st !== 'ok') setTimeout(poll, 10000); }; setTimeout(poll, 5000);
  }).catch(function (e) { rulesMsg(e && e.message ? e.message : '公開できませんでした', true); });
}

/* ---------- 押したとき ---------- */
function adminClick(act, t, e) {
  var d = S.doc, D = S.D;
  if (act === 'toview') { if (window.__PREVIEW) { e.preventDefault(); switchMode('view'); if (window.__demoDraw) window.__demoDraw(); } return; }
  if (act === 'login') {
    var p = ($('pass') || {}).value || ''; if (!p) return;
    A.logErr = ''; $('loginMsg').textContent = 'ログインしています…';
    B.login(p).then(function () { A.authed = true; startAdminData(); }, function (er) { A.logErr = er && /wrong-password|invalid-credential|invalid-login/.test(er.code || '') ? 'パスコードが違います' : 'ログインできませんでした（' + ((er && er.code) || '') + '）'; renderAdmin(); });
    return;
  }
  if (act === 'practice') { useBackend(true); A.authed = true; A.checking = false; A.dirty = false; startAdminData(); return; }
  if (act === 'leavepractice') { useBackend(false); A.dirty = false; adminEnter(); return; }
  if (act === 'logout') { B.logout().then(function () { A.authed = false; if (UNSUB) { UNSUB(); UNSUB = null; } renderAdmin(); }); return; }
  if (act === 'create') { runOp(function (cur) { if (cur) OPS.needPrep(cur); return OPS.create(cur, false); }, '大会を作りました').then(function () { A.step = 'info'; setATab('setup'); }); return; }
  if (act === 'go-setup') { var g0 = fixCfg(d.cfg); if (!A.dirty) A.step = g0.ok ? (OPS.checkStart(d) ? 'fmt' : 'ok') : 'info'; return setATab('setup'); }
  if (act === 'wz') { wzGo(t.dataset.s); return; }
  if (act === 'go-people') return setATab('people');
  if (act === 'copylink') { copyLink(); return; }
  if (act === 'gf') { A.gFilter = t.dataset.v; renderAdmin(); return; }
  /* 参加者 */
  if (act === 'addppl') {
    var names = (($('pplIn') || {}).value || '').split(/[\n,、，]+/).map(function (x) { return x.trim(); }).filter(Boolean);
    if (!names.length) { toast('名前を入れてください', true); return; }
    runOp(function (cur) { return OPS.addPeople(cur, names); }, function (r) { return (r && r._dup && r._dup.length ? '入れました（同じ名前の ' + r._dup.join('、') + ' は入れていません）' : names.length + '人を入れました'); }).then(function () { var x = $('pplIn'); if (x) x.value = ''; }).catch(function () {});
    return;
  }
  if (act === 'delp') { var pp = (d.people || []).filter(function (x) { return x.id === t.dataset.id; })[0]; ask('外しますか', '<p class="nm">' + esc(pp ? pp.n : '') + '</p>' + (D.tord.length && D.cfg.unit > 1 ? '<p>作ったチームは消えるので、抽選し直してください。</p>' : ''), '外す', { danger: true }).then(function (ok) { if (ok) runOp(function (cur) { return OPS.removePerson(cur, t.dataset.id); }, '外しました').catch(function () {}); }); return; }
  if (act === 'renp') { var p0 = (d.people || []).filter(function (x) { return x.id === t.dataset.id; })[0]; if (!p0) return; editText('名前を直す', p0.n, function (v) { return runOp(function (cur) { return OPS.renamePerson(cur, p0.id, v); }, '直しました'); }); return; }
  if (act === 'tcount') { var cnt = (D.tord.length || Math.max(2, Math.round((d.people || []).length / D.cfg.unit))) + Number(t.dataset.d); runOp(function (cur) { return OPS.peopleTeams(cur, cnt); }, cnt + 'チームで抽選しました').catch(function () {}); return; }
  if (act === 'draw') {
    var go = function () { runOp(function (cur) { return OPS.peopleTeams(cur, Number(t.dataset.n) || 0); }, '抽選しました').then(function () { setATab('people'); }).catch(function () {}); };
    if (D.tord.length) ask('抽選し直しますか', '<p>いまのチーム分けは消えます。</p>', '抽選し直す').then(function (ok) { if (ok) go(); }); else go();
    return;
  }
  if (act === 'addteam') { var tn = ($('tnIn') || {}).value || '', tm = (($('tmIn') || {}).value || '').split(/[\n,、，]+/); runOp(function (cur) { return OPS.addTeam(cur, tn, tm); }, '入れました').then(function () { $('tnIn').value = ''; $('tmIn').value = ''; }).catch(function () {}); return; }
  if (act === 'delteam') { var tt = D.teams[t.dataset.id]; ask('チームを外しますか', '<p class="nm">' + esc(tt ? tt.n : '') + '</p>', '外す', { danger: true }).then(function (ok) { if (ok) runOp(function (cur) { return OPS.removeTeam(cur, t.dataset.id); }, '外しました').catch(function () {}); }); return; }
  if (act === 'editteam') { editTeam(t.dataset.id); return; }
  /* 進行 */
  if (act === 'start') {
    if (A.dirty) { toast('設定の変更がまだ決まっていません。設定の「確認」で決めてください', true); return; }
    var why = OPS.checkStart(d); if (why) { toast(why, true); return; }
    var c = D.cfg, n = D.tord.length || (c.unit === 1 ? (d.people || []).length : '');
    ask('組み合わせを作って公開しますか', '<p>' + esc(fmtJa(c)) + '<br>' + esc(matchJa(c)) + '<br>コート ' + c.courts + '面' + (n ? '・' + n + (c.unit === 1 ? '人' : 'チーム') : '') + '</p><p>' + wb('参加者の|画面に|チームと|試合が|出て、|結果を|入れられるように|なります。') + (c.pinOn !== false ? wb('|PINも|できます。') : '') + '</p>', '公開する').then(function (ok) {
      if (!ok) return;
      var p = c.pinOn !== false ? makePin(true) : B.setStaff('sec/pin', { pin: '', pinId: '' }).then(function () { A.sec = { pin: '', pinId: '' }; return ''; });
      p.then(function (pinId) { return runOp(function (cur) { var x = OPS.start(cur); x.pinId = pinId; x.pinOn = c.pinOn !== false; return x; }, '公開しました'); }).then(function () { setATab('home'); }).catch(function (er) { if (er && er.code !== 'stop') toast('PINを作れませんでした。電波を確かめてください', true); });
    });
    return;
  }
  if (act === 'advance') { advanceDialog(); return; }
  if (act === 'rebuild') { ask('組み合わせを作り直しますか', '<p>' + wb('いまの|チームで|試合を|作り直します。|参加者の|画面も|変わります。') + '</p>', '作り直す').then(function (ok) { if (ok) runOp(function (cur) { return OPS.rebuildLeague(cur); }, '作り直しました').catch(function () {}); }); return; }
  if (act === 'unpublish') { ask('準備に戻しますか', '<p>' + wb('試合が|消えて、|参加者の|画面は|「準備中」に|なります。|設定や|チームを|直してから、|また|公開してください。') + '</p>', '準備に戻す', { danger: true }).then(function (ok) { if (ok) runOp(function (cur) { return OPS.unpublish(cur); }, '準備に戻しました').then(function () { setATab('home'); }).catch(function () {}); }); return; }
  if (act === 'finish') {
    var left = D.all.filter(function (m) { return !m.ev.done; }).length;
    ask('大会を終えますか', '<p>' + wb('参加者の|画面に|最終順位が|出て、|結果の|入力が|止まります。') + '</p>' + (left ? '<div class="note bad">まだ結果のない試合が ' + left + ' 試合あります。</div>' : '') + (openTies(D).length ? '<div class="note">順位が並んでいるところがあります（並んだまま終えると同順位になります）。</div>' : ''), '大会を終える', { danger: !!left }).then(function (ok) { if (ok) runOp(function (cur) { return OPS.finish(cur); }, '大会を終えました').then(function () { setATab('home'); }).catch(function () {}); });
    return;
  }
  if (act === 'reopen') { ask('進行中に戻しますか', '<p>最終順位が消え、結果を直せるようになります。</p>', '戻す').then(function (ok) { if (ok) runOp(function (cur) { return OPS.reopen(cur); }, '戻しました').catch(function () {}); }); return; }
  if (act === 'newev') {
    ask('次の大会を準備しますか', '<p>' + wb('いまの|大会の|結果は|消えます。|画像は|保存しましたか？') + '</p><p>' + wb('設定・コート図・大会の名前は|引き継ぎます。') + '</p><label class="opt" style="cursor:pointer"><input type="checkbox" id="keepP" checked style="width:22px;height:22px;margin-top:3px"><span class="grow"><b>参加者の名前（チーム）も残す</b><span class="d">同じ顔ぶれのときに便利です</span></span></label>', '次の大会を準備する', { danger: true }).then(function () {});
    var sh = SHEET; if (!sh) return;
    var okB = sh.el.querySelector('[data-ok]');
    okB.onclick = function () { var keep = !!(sh.el.querySelector('#keepP') || {}).checked; SHEET.onClose = null; closeSheet(true); runOp(function (cur) { return OPS.create(cur, keep); }, '次の大会を準備しました').then(function () { B.clearLogs().catch(function () {}); setATab('home'); }).catch(function () {}); };
    return;
  }
  if (act === 'input') { var on = t.dataset.on === '1'; runOp(function (cur) { return OPS.setInput(cur, on); }, on ? '受け付けます' : '止めました').catch(function () {}); return; }
  if (act === 'pinnew' || act === 'pinon') { var go2 = function () { makePin(true).then(function (pid) { return runOp(function (cur) { return OPS.setPin(cur, pid, true); }, 'PINを作りました'); }).catch(function () {}); }; if (act === 'pinnew' && A.sec && A.sec.pin) ask('PINを作り直しますか', '<p>' + wb('前の|PINを|入れた|参加者は、|新しい|PINを|入れ直しに|なります。') + '</p>', '作り直す').then(function (ok) { if (ok) go2(); }); else go2(); return; }
  if (act === 'pinoff') { ask('PINなしにしますか', '<p>' + wb('だれでも|結果を|送れるように|なります。') + '</p>', 'PINなしにする', { danger: true }).then(function (ok) { if (ok) makePin(false).then(function (pid) { return runOp(function (cur) { return OPS.setPin(cur, pid, false); }, 'PINなしにしました'); }).catch(function () {}); }); return; }
  if (act === 'tie') { tieDialog(Number(t.dataset.g), t.dataset.ids.split(',')); return; }
  if (act === 'save') { saveResult(false); return; }
  if (act === 'clearres') { ask('この試合の結果を消しますか', '', '消す', { danger: true }).then(function (ok) { if (!ok) return; var m = S.D.byId[DRAFT0.id]; var item = { op: 'u' + ENG.rid(20), ev: S.doc.ev, s: [], pk: null, x: null }; runOp(function (cur) { return OPS.setResult(cur, DRAFT0.id, item, DRAFT0.base, true); }, '消しました').catch(function () {}); }); return; }
  if (act === 'img') { makeImage(t.dataset.k); return; }
  if (act === 'imgshare') { shareImage(); return; }
  /* 設定 */
  if (act === 'w') { setW(t.dataset.k, JSON.parse(t.dataset.v)); return; }
  if (act === 'key') {
    var ks = effKeys(A.W), at = Number(t.dataset.i), x = t.dataset.kx, old = ks.indexOf(x);
    if (!x) ks.splice(at, 1);
    else { if (old >= 0) { if (at < ks.length) ks[old] = ks[at]; else ks.splice(old, 1); } ks[Math.min(at, ks.length)] = x; }
    A.W.keys = ks; dirty(); return;
  }
  if (act === 'cfgsave') { saveCfg(); return; }
  if (act === 'cfgundo') { A.dirty = false; adminAfterData(); return; }
  if (act === 'mapnew') { A.Wmap = { rows: 2, cols: 3, slots: [], hq: '', wc: '', label: '' }; A.mapEdit = 'court'; dirty(); return; }
  if (act === 'mapdel') { A.Wmap = null; dirty(); return; }
  if (act === 'mapsz') { var mm = cleanMap(A.Wmap); mm[t.dataset.k] = Number(t.dataset.v); mm.slots = []; A.Wmap = mm; dirty(); return; }
  if (act === 'mapmode') { A.mapEdit = t.dataset.v; renderAdmin(); return; }
  if (act === 'mapfit') { A.W.courts = cleanMap(A.Wmap).slots.length; dirty(); return; }
  if (act === 'psave') { savePreset(); return; }
  if (act === 'pload') { var pr = A.presets[Number(t.dataset.i)]; if (!pr) return; A.W = fixCfg(clone(pr.cfg)); A.Wmap = clone(pr.map) || null; A.dirty = true; wzGo('ok'); toast('「' + pr.name + '」を入れました。よければ「この設定で決める」を押してください'); return; }
  if (act === 'pdel') { var pi = Number(t.dataset.i), pn = A.presets[pi]; ask('型を消しますか', '<p class="nm">' + esc(pn && pn.name) + '</p>', '消す', { danger: true }).then(function (ok) { if (!ok) return; var L = A.presets.filter(function (_, j) { return j !== pi; }); B.setStaff('sec/presets', { list: L }).then(function () { A.presets = L; renderAdmin(); toast('消しました'); }, function () { toast('消せませんでした', true); }); }); return; }
  /* システム */
  if (act === 'wipe') { ask('練習のデータを全部消しますか', '', '消す', { danger: true }).then(function (ok) { if (ok) { B.wipe(); LS.del('mm_q'); LS.del('mm_pin'); LS.del('mm_me'); A.sec = null; A.presets = []; A.dirty = false; loadSec(); toast('消しました'); } }); return; }
  if (act === 'cidsave') { var v = (($('cid') || {}).value || '').trim(); if (v && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) { rulesMsg('形が違います（…apps.googleusercontent.com で終わる文字）', true); return; } LS.set('mm_cid', v); rulesMsg('保存しました'); return; }
  if (act === 'rulespub') { publishRules(); return; }
  if (act === 'pwchange') { var a0 = $('pw0').value, a1 = $('pw1').value; if (a1.length < 6) { toast('新しいパスコードは6文字以上にしてください', true); return; } B.changePass(a0, a1).then(function () { toast('変えました'); $('pw0').value = ''; $('pw1').value = ''; }, function (er) { toast('変えられませんでした（' + ((er && er.code) || '') + '）', true); }); return; }
  if (act === 'clearlogs') { B.clearLogs().then(function () { toast('片付けました'); }, function () { toast('片付けられませんでした', true); }); return; }
}
function adminInput(e) {
  var t = e.target;
  if (t.dataset && t.dataset.w) {
    if (t.dataset.w === 'maplabel') { var m = cleanMap(A.Wmap); if (m) { m.label = t.value; A.Wmap = m; } }
    else { A.Winfo = A.Winfo || {}; A.Winfo[t.dataset.w] = t.value; }
    A.dirty = true; var sb = $('saveBar'); if (sb) sb.hidden = false;
  }
}
document.addEventListener('click', function (e) {
  if (S.mode !== 'admin') return;
  var c = e.target.closest('[data-cell],[data-pt]'); if (!c || !A.Wmap) return;
  var m = cleanMap(A.Wmap);
  if (c.dataset.cell !== undefined) { var i = Number(c.dataset.cell), k = m.slots.indexOf(i); if (k >= 0) m.slots.splice(k, 1); else m.slots.push(i); }
  else { var p = c.dataset.pt; m[A.mapEdit] = m[A.mapEdit] === p ? '' : p; }
  A.Wmap = m; dirty();
});

/* 設定の下書きを変える */
function setW(key, val) {
  var W = A.W; if (!W) return;
  var path = key.split('.');
  if (key === 'v.lg') W.fmt = val === 'ko' ? 'ko' : val + (hasLeague(W) && hasKo(W) ? '_ko' : '');
  else if (key === 'v.ko') W.fmt = lgKind(W) + (val ? '_ko' : '');
  else if (key === 'v.ff') W.ff = val ? { k: 'bo', n: 3 } : null;
  else if (key === 'v.turn') W.lim.turn = val ? W.lim.turn || 10 : 0;
  else if (key === 'v.time') W.lim.time = val ? W.lim.time || 45 : 0;
  else if (path.length === 2) W[path[0]][path[1]] = val; else W[key] = val;
  if (key === 'unit' && val === 1) W.make = 'draw';
  if (/^(v\.lg|lg\.size|input)$/.test(key)) {
    /* 使える決め方が変わったら合わせる。勝ち数と順位点は、2チーム戦と3チーム戦で入れ替える */
    var three = matchSize(W) === 3;
    W.keys = W.keys.map(function (k) { return three && k === 'w' ? 'rp' : !three && k === 'rp' ? 'w' : k; }).filter(function (k, i, a) { return a.indexOf(k) === i; });
    W.keys = effKeys(W);
  }
  dirty();
}
function dirty() { A.dirty = true; var y = window.scrollY; renderAdmin(); window.scrollTo(0, y); }
function saveCfg() {
  var W = fixCfg(A.W), I = A.Winfo || {}, map = A.Wmap ? cleanMap(A.Wmap) : null;
  W.keys = effKeys(W);
  runOp(function (cur) { return OPS.saveCfg(cur, W, { name: I.name, date: I.date, note: I.note, map: map }); }, '設定を決めました').then(function (r) { A.dirty = false; adminAfterData(); if (r && r.status === 'prep') { var cc = fixCfg(r.cfg); setATab(peopleBased(cc) ? ((r.people || []).length < 2 ? 'people' : 'home') : ((r.tord || []).length < 2 ? 'people' : 'home')); } }).catch(function () {});
}
function savePreset() {
  var name = (($('pname') || {}).value || '').trim().slice(0, 30);
  if (!name) { toast('型の名前を入れてください', true); return; }
  var L = (A.presets || []).filter(function (p) { return p.name !== name; });
  L.push({ name: name, cfg: fixCfg(A.W), map: A.Wmap ? cleanMap(A.Wmap) : null, at: Date.now() });
  B.setStaff('sec/presets', { list: L }).then(function () { A.presets = L; renderAdmin(); toast('「' + name + '」をとっておきました'); }, function () { toast('とっておけませんでした', true); });
}
function editText(title, val, save) {
  var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>' + esc(title) + '</h2><input id="etx" type="text" value="' + esc(val) + '"><button class="btn primary wide" style="margin-top:10px" id="etok">保存</button>');
  sh.el.querySelector('#etok').onclick = function () { var v = sh.el.querySelector('#etx').value; save(v).then(function () { closeSheet(); }).catch(function () {}); };
}
function editTeam(id) {
  var D = S.D, T = D.teams[id]; if (!T) return;
  var before = { n: T.n, mem: (T.mem || []).slice() };
  var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>チームを直す</h2><label class="f" for="etn">' + (D.cfg.unit === 1 ? '名前' : 'チーム名') + '</label><input id="etn" type="text" value="' + esc(T.n) + '">' + (D.cfg.unit > 1 ? '<label class="f" for="etm">メンバー（1行に1人）</label><textarea id="etm">' + esc((T.mem || []).join('\n')) + '</textarea><p class="small muted">' + wb('メンバーを|入れ替えるときは、|両方の|チームを|直してください。') + '</p>' : '') + '<button class="btn primary wide" style="margin-top:10px" id="etok">保存</button>');
  sh.el.querySelector('#etok').onclick = function () {
    var n = sh.el.querySelector('#etn').value, mm = sh.el.querySelector('#etm') ? sh.el.querySelector('#etm').value.split(/[\n,、，]+/) : T.mem;
    runOp(function (cur) { return OPS.editTeam(cur, id, n, mm, before); }, '直しました').then(function () { closeSheet(); }).catch(function () {});
  };
}
/* 並んだチームの順番 */
function tieDialog(g, ids) {
  var D = S.D, order = ids.slice();
  var draw = function () {
    var h = '<button class="btn sm x" data-x>閉じる</button><h2>' + esc(tieJa(D.cfg)) + 'の結果</h2><p>' + wb('上が|上位です。|↑↓で|並べて|「この順に決める」を|押してください。') + '</p><ul class="plist keys">' + order.map(function (id, i) { return '<li><span class="grow nm">' + (i + 1) + '. ' + esc(teamName(D, id)) + '</span><button class="btn sm" data-tu="' + i + '" ' + (i === 0 ? 'disabled' : '') + '>↑</button><button class="btn sm" data-td="' + i + '" ' + (i === order.length - 1 ? 'disabled' : '') + '>↓</button></li>'; }).join('') + '</ul>' +
      (D.doc.bracket ? '<div class="note">' + wb('本戦の|結果が|まだ|ないときは、|本戦の|組み合わせも|この順で|出し直します。') + '</div>' : '') + '<button class="btn primary wide" style="margin-top:10px" id="tieok">この順に決める</button>';
    var sh = SHEET && SHEET.id === 'tie' ? SHEET : openSheet('', { id: 'tie' });
    sh.el.innerHTML = h;
    sh.el.querySelectorAll('[data-tu]').forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.tu); var x = order[i]; order[i] = order[i - 1]; order[i - 1] = x; draw(); }; });
    sh.el.querySelectorAll('[data-td]').forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.td); var x = order[i]; order[i] = order[i + 1]; order[i + 1] = x; draw(); }; });
    sh.el.querySelector('#tieok').onclick = function () { runOp(function (cur) { return OPS.setOrder(cur, g, order); }, function (r) { return r && r._note === 'rebuilt' ? '決めました。本戦も出し直しました' : r && r._note === 'kept' ? '決めました（本戦の結果があるので、本戦はそのままです）' : '決めました'; }).then(function () { closeSheet(); }).catch(function () {}); };
  };
  draw();
}
function advanceDialog() {
  var D = S.D;
  if (!D.lgDone) { toast('予選の結果がまだそろっていません', true); return; }
  var q = qualifiers(D);
  var h = '<p>本戦に進むチーム（この順でシード）：</p><ol class="nm">' + q.ids.map(function (id) { return '<li>' + esc(teamName(D, id)) + '</li>'; }).join('') + '</ol>';
  if (q.cutTie.length) h += '<div class="note bad">' + wb('進むか|どうかの|境目で|並んでいる|チームがあります。|先に|「進行」の|「順番を入れる」で|決めると|確かです。|このまま|出すと|表の順で|進みます|（本戦の|結果が|入る前なら|直せます）。') + '</div>';
  if (D.doc.bracket) h += '<div class="note">いまの本戦の組み合わせは作り直します。</div>';
  ask('本戦の組み合わせを出しますか', h, '本戦を出す').then(function (ok) { if (ok) runOp(function (cur) { return OPS.advance(cur, q.ids); }, '本戦を出しました').then(function () { setATab('games'); }).catch(function () {}); });
}
/* 運営の結果保存：画面にはすぐ出し、失敗したら開き直す */
var DRAFT0 = null;
var _openInput = openInput;
openInput = function (id, admin) { _openInput(id, admin); if (admin && DRAFT) DRAFT0 = { id: DRAFT.id, base: DRAFT.base }; };
function saveResult(force) {
  var dr = DRAFT; if (!dr) return;
  var m = S.D.byId[dr.id], item = { op: 'u' + ENG.rid(20), ev: S.doc.ev, s: cleanSets(dr.s, m.k), pk: typeof dr.pk === 'number' ? dr.pk : null, x: m.st === 2 ? m.t.slice() : null };
  var keep = clone(dr);
  closeSheet(true); DRAFT = null;
  /* 先に画面へ */
  var local = clone(S.doc); try { local = OPS.setResult(local, dr.id, item, dr.base, true); S.doc = local; S.D = derive(local); renderAdmin(); } catch (x) {}
  runOp(function (cur) { return OPS.setResult(cur, dr.id, item, dr.base, force); }, '保存しました').catch(function (e) {
    if (e && e.code === 'conflict') {
      var cur = e.current, mm = S.D.byId[dr.id];
      var txt = mm ? resultJa(S.D, Object.assign({}, mm, { s: cur.s, ev: ENG.evalMatch({ t: mm.t, s: cur.s, pk: cur.pk }, mm.f, mm.st === 2, mm.k) })) : '';
      ask('ほかの端末で結果が変わりました', '<p>今の結果：' + esc(txt) + '</p><p>あなたの入れた結果で上書きしますか？</p>', '上書きする', { danger: true }).then(function (ok) { if (ok) { DRAFT = keep; DRAFT.base = cur.v || ''; saveResult(true); } });
    } else { DRAFT = keep; drawInput('<div class="sendst bad">保存できませんでした。入れた点数はそのままです。もう一度押してください。</div>'); }
  });
}
