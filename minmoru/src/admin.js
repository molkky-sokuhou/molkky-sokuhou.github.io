/* みんもる：運営の画面。人が集まる → 人数 → 組 → 形式 → 試合 → 本戦 の順に、1画面で1つずつ決める */
'use strict';
var A = { authed: false, checking: true, W: null, Winfo: null, Wmap: null, dirty: false, sec: null, presets: null, mapEdit: 'court', busy: false, gFilter: 'all', rules: { st: '', msg: '', bad: false }, logErr: '',
  ev: '', step: 'people', back: '', fix: [], cur: [], T: 0, avoid: true, how: 'rand', edit: '', pend: [], sending: false, addErr: '' };
function setATab(t) { S.atab = t; LS.set('mm_atab', t); renderAdmin(); window.scrollTo(0, 0); }

/* ---------- 入る ---------- */
function adminEnter() {
  S.mode = 'admin';
  if (S.demo) { A.authed = true; A.checking = false; startAdminData(); return; }
  A.checking = true; renderAdmin();
  B.waitUser().then(function (u) { A.checking = false; A.authed = !!u; if (u) startAdminData(); else renderAdmin(); }, function () { A.checking = false; A.authed = false; A.logErr = 'Firebase を読み込めませんでした。電波を確かめてください'; renderAdmin(); });
}
function startAdminData(noCheck) {
  if (UNSUB) { UNSUB(); UNSUB = null; }
  S.idle = false;
  UNSUB = B.subDoc('pub/t', function (doc, fromCache) {
    S.doc = doc; S.D = derive(doc); S.loaded = true; S.fromCache = !!fromCache; S.gotAt = Date.now(); S.err = '';
    afterData();
  }, function (e) { S.err = (e && e.code) || 'error'; S.loaded = true; renderAdmin(); });
  loadSec();
  if (!S.demo && !noCheck) checkRules();
}
function loadSec() {
  B.get('sec/pin').then(function (p) { A.sec = p || { pin: '', pinId: '' }; renderAdmin(); }, function () {});
  B.get('sec/presets').then(function (p) { A.presets = (p && p.list) || []; renderAdmin(); }, function () { A.presets = []; });
}

/* ゲームごとの下書き：選んでいる途中の内容はこの端末に覚える（ページを閉じても続きから） */
function adminAfterData() {
  var d = S.doc;
  if (d && A.ev !== d.ev) {
    A.ev = d.ev; A.edit = ''; var k = LS.get('mm_draft', null);
    if (k && k.ev === d.ev && d.status === 'prep') { A.W = fixCfg(k.W); A.fix = k.fix || []; A.cur = k.cur || []; A.T = k.T || 0; A.avoid = k.avoid !== false; A.how = k.how || 'rand'; A.step = k.step || 'people'; }
    else { A.W = fixCfg(clone(d.cfg)); A.fix = []; A.cur = []; A.T = 0; A.avoid = true; A.how = 'rand'; A.step = 'people'; }
  }
  if (d && d.status !== 'prep' && !A.edit) A.W = fixCfg(clone(d.cfg));
  if (!A.dirty && d) { A.Winfo = { name: d.name, date: d.date, note: d.note || '' }; A.Wmap = clone(d.map) || null; }
  renderAdmin();
}
function keepDraft() { if (S.doc && S.doc.status === 'prep') LS.set('mm_draft', { ev: S.doc.ev, W: A.W, fix: A.fix, cur: A.cur, T: A.T, avoid: A.avoid, how: A.how, step: A.step }); }
function redraw() { keepDraft(); var y = window.scrollY; renderAdmin(); window.scrollTo(0, y); }
function wzGo(s) { A.step = s; keepDraft(); renderAdmin(); window.scrollTo(0, 0); }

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


/* 名前の登録：押したらすぐ名簿に出し、裏でまとめて送る。届かなければ残して送り直せる */
function queueNames(list) {
  var have = {}; (S.doc.people || []).forEach(function (p) { have[p.n] = 1; }); A.pend.forEach(function (n) { have[n] = 1; });
  var dup = []; list.map(cleanName).filter(Boolean).forEach(function (n) { if (have[n]) dup.push(n); else { have[n] = 1; A.pend.push(n); } });
  if (dup.length) toast('同じ名前の人がもういます（' + dup.join('、') + '）', true);
  A.addErr = ''; paintPeople(); pumpNames();
}
function pumpNames() {
  if (A.sending || !A.pend.length) return;
  var send = A.pend.slice(); A.sending = true;
  B.staffTx('pub/t', function (cur) { return OPS.addPeople(cur, send); }).then(function (r) {
    A.sending = false; A.pend = A.pend.filter(function (n) { return send.indexOf(n) < 0; }); if (r && r._cleared) toast('人が増えたので、組は組み直しです');
    paintPeople(); pumpNames();
  }, function (e) {
    A.sending = false;
    if (e && e.code === 'stop') { A.pend = A.pend.filter(function (n) { return send.indexOf(n) < 0; }); toast(e.message, true); } else A.addErr = 'まだ届いていません';
    paintPeople();
  });
}
function paintPeople() { var b = $('plbox'); if (b) { b.innerHTML = peopleList(); var n = $('pnav'); if (n) n.innerHTML = navInner(); } else renderAdmin(); }

/* ---------- 画面 ---------- */
function renderAdmin() {
  var app = $('app'); if (!app) return;
  /* 名前を打っている間は、入力欄を作り直さない（キーボードが閉じないように） */
  if (A.authed && document.activeElement && document.activeElement.id === 'pplOne' && $('plbox') && A.shown === S.atab + A.step + (S.doc && S.doc.status)) { paintPeopleOnly(); return; }
  var head = '<div class="wrap"><div class="top"><a class="ib lk" href="' + (window.__PREVIEW ? '#' : '../') + '" data-act="toview">参加者へ</a><button class="ib" data-act="refresh">最新にする</button><button class="ib" data-act="fs"></button><button class="ib" data-act="theme"></button></div>';
  if (!A.authed) { app.innerHTML = head + loginHtml() + footA() + '</div>'; applyLook(); return; }
  var d = S.doc, D = S.D;
  head += '<div class="ahead"><span class="tag">運営</span><b class="nm">' + esc(d ? d.name : 'まだ始めていません') + '</b>' + (d ? '<span>' + esc(gameJa(d)) + '</span>' : '') + '<span id="busyline" ' + (A.busy ? '' : 'hidden') + '>送っています…</span></div>' + (S.err || (S.demo && !B.isOnline()) || !S.net ? netHtml() : '');
  var body = '';
  if (!S.demo && !d && A.rules.st === 'old') body = '<div class="box"><h2>はじめの準備</h2><p>' + wb('保存先に|つながりました。|あとは|下の|「ルールを公開」を|押すと|使えるように|なります。') + '</p></div>' + rulesBoxA() + '<div class="box flat"><button class="btn" data-act="practice">練習モードで開く</button>　<button class="btn" data-act="logout">ログアウト</button></div>';
  else if (!S.loaded || (!S.demo && !d && S.err === 'permission-denied' && A.rules.st !== 'ok')) body = '<div class="box flat">読み込んでいます…</div>';
  else if (!d) body = '<div class="box"><h2>きょうのモルックを始める</h2><p>' + wb('まず|名簿を|作ります。|人が|集まってきたら、|名前を|どんどん|登録して|ください。') + '</p><button class="btn primary wide" data-act="create">名簿を作り始める</button></div>';
  else body = S.atab === 'people' ? aPeople(D) : S.atab === 'games' ? aGames(D) : S.atab === 'day' ? dayHtml(D, null, true) : S.atab === 'setup' ? aSetup(D) : S.atab === 'sys' ? aSys() : aHome(D);
  var badge = {};
  if (D && D.status === 'run') { var w = D.all.filter(function (m) { return m.ready && !m.ev.done && m.n === currentSlot(D); }).length; if (w) badge.games = w; }
  var tabs = d ? tabsHtml([['setup', '設定'], ['people', '名簿'], ['home', '進行'], ['games', '試合'], ['day', '記録']], S.atab === 'sys' ? 'setup' : S.atab, badge) : '';
  app.innerHTML = head + body + footA() + '</div>' + tabs;
  A.shown = S.atab + A.step + (d && d.status);
  applyLook();
}
function paintPeopleOnly() { $('plbox').innerHTML = peopleList(); var n = $('pnav'); if (n) n.innerHTML = navInner(); }
function gameJa(d) { return '第' + (d.gno || 1) + 'ゲーム　' + (d.status === 'prep' ? '準備中' : d.status === 'run' ? unitName(fixCfg(d.cfg).unit) + '・進行中' : '終わりました'); }
function footA() { return '<div class="foot"><a class="btn sm" href="' + (window.__PREVIEW ? '#' : '../') + '" data-act="toview">参加者の画面へ戻る</a><div>版 ' + esc(VER) + (S.demo ? '（練習）' : '') + '</div></div>'; }
function loginHtml() {
  if (A.checking) return '<div class="box flat">確かめています…</div>';
  return '<div class="box"><h2>運営としてログイン</h2><p>' + wb('運営パスコードを|入れてください。') + '</p><input type="text" name="username" autocomplete="username" value="' + BK.STAFF_EMAIL + '" hidden><input id="pass" type="password" autocomplete="current-password" placeholder="運営パスコード"><button class="btn primary wide" style="margin-top:10px" data-act="login">ログイン</button><div id="loginMsg" class="small" style="margin-top:6px;color:var(--danger)">' + esc(A.logErr) + '</div></div>' +
    '<div class="box flat"><h3>練習してみる</h3><p>' + wb('本番の|データとは|つながらず、|この端末の|中だけで|すべての|操作を|試せます。') + '</p><button class="btn wide" data-act="practice">練習モードで開く</button></div>';
}


/* 部品 */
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
var FORMS = [[{ k: 'one' }, '1セット'], [{ k: 'two' }, '2セット'], [{ k: 'sum' }, '裏表|100点'], [{ k: 'n100' }, '新|100点'], [{ k: 'bo', n: 2 }, '2先'], [{ k: 'bo', n: 3 }, '3先']];
function formSeg(key, f, W) { return seg(key, FORMS, f.k === 'bo' ? { k: 'bo', n: f.n || 2 } : { k: f.k }, 3) + '<p class="small muted">' + wb(formNote(f, W.r100)) + '</p>'; }

/* ---------- 進行 ---------- */
function wzSteps(W) { return [['people', '名簿'], ['unit', '人数']].concat(W.unit > 1 ? [['team', '組']] : [], [['fmt', '形式'], ['match', '試合']], hasLeague(W) ? [['post', '本戦']] : [], [['ok', '確認']]); }
var WZ_T = { people: '集まった人を登録する', unit: '何人で組む？', team: 'どう組む？', fmt: 'どうやって戦う？', match: '1試合はどうする？', post: '予選のあとは？', ok: 'この内容で始めますか', lim: '制限と順位の決め方' };
function nT() { var d = S.doc, W = A.W; return d.status !== 'prep' ? S.D.tord.filter(function (t) { return !S.D.isOut(t); }).length : W.unit === 1 ? active(d).length : teamsOk() ? d.tord.length : (A.T || guessTeams(active(d).length, W.unit)); }
function teamsOk() { var d = S.doc; return A.W.unit === 1 || (d.tord.length > 1 && fixCfg(d.cfg).unit === A.W.unit); }

function aHome(D) {
  if (D.doc.status === 'prep') return aPrep(D);
  return D.doc.status === 'run' ? aRun(D) : aDone(D);
}
function aPrep(D) {
  var W = A.W, st = wzSteps(W), s = A.step, i = st.findIndex(function (x) { return x[0] === s; });
  if (i < 0 && s !== 'lim') { s = A.step = 'people'; i = 0; }
  var old = D.doc.date !== todayStr() ? '<div class="note">' + wb(dateJa(D.doc.date) + 'の|名簿です。|きょう|始めるなら、|新しい日にして|ください。') + '<div class="row" style="margin-top:6px"><button class="btn sm" data-act="newday">新しい日を始める</button></div></div>' : '';
  var body = s === 'people' ? addBox() + '<div id="plbox">' + peopleList() + '</div>' : s === 'unit' ? wzUnit(W) : s === 'team' ? wzTeam(D, W) : s === 'fmt' ? wzFmt(W) : s === 'match' ? wzMatch(W) : s === 'post' ? wzPost(W) : s === 'lim' ? wzLim(W) : wzOk(W);
  return old + '<nav class="wzbar" aria-label="決める順番">' + st.map(function (x, j) { return '<button data-act="wz" data-s="' + x[0] + '" ' + (j === i || (s === 'lim' && x[0] === 'ok') ? 'aria-current="step"' : '') + '>' + x[1] + '</button>'; }).join('') + '</nav>' +
    '<div class="box wz"><h2>' + wb(WZ_T[s]) + '</h2>' + body + '</div><div class="wznav" id="pnav">' + navInner() + '</div>';
}
function navInner() {
  var W = A.W, st = wzSteps(W), s = A.step, i = st.findIndex(function (x) { return x[0] === s; }), P = active(S.doc).length, off = '', go = '';
  if (s === 'lim') return '<button class="btn primary" data-act="wz" data-s="ok">確認へ戻る</button>';
  if (s === 'people') return '<button class="btn primary" data-act="wz" data-s="unit" ' + (P < 2 || A.pend.length ? 'disabled' : '') + '>' + (A.pend.length ? '登録しています…' : P < 2 ? '2人から始められます' : 'ミニゲームを決める（' + P + '人）') + '</button>';
  if (s === 'team' && !teamsOk()) off = 'まず組んでください';
  if (s === 'ok') { var why = P < 2 ? '出る人が足りません' : OPS.checkStart(S.doc, W); go = '<button class="btn primary" data-act="start" ' + (why || A.pend.length ? 'disabled' : '') + '>ゲームを始める</button>'; }
  else go = '<button class="btn primary" data-act="wz" data-s="' + st[i + 1][0] + '" ' + (off ? 'disabled' : '') + '>' + (off || st[i + 1][1] + 'へ') + '</button>';
  return '<button class="btn" data-act="wz" data-s="' + st[i - 1][0] + '">戻る</button>' + go;
}
/* 名簿 */
function addBox() {
  return '<form class="addrow" data-form="add"><input id="pplOne" type="text" autocomplete="off" enterkeyhint="done" placeholder="名前" aria-label="登録する名前"><button class="btn primary">登録</button></form><div class="row addsub"><button class="lkb" data-act="bulk">まとめて貼り付ける</button>' + (S.demo ? '<button class="lkb" data-act="sample">見本の名前を入れる</button>' : '') + '</div>';
}
function peopleList() {
  var d = S.doc, D = S.D, P = d.people || [], run = d.status === 'run', on = P.filter(function (p) { return !p.off; }), offp = P.filter(function (p) { return p.off; });
  var chip = function (p, c) { return '<button class="pchip nm ' + (c || '') + '" data-act="person" data-id="' + p.id + '">' + esc(p.n) + '</button>'; }, h = '';
  if (A.addErr) h += '<div class="note bad">' + esc(A.addErr) + '：' + esc(A.pend.join('、')) + '<div class="row" style="margin-top:6px"><button class="btn sm" data-act="resend">もう一度送る</button></div></div>';
  if (run) {
    var inn = on.filter(function (p) { return OPS.teamOf(d, p.id); }), wait = on.filter(function (p) { return !OPS.teamOf(d, p.id); });
    if (wait.length || A.pend.length) h += '<h3 class="ph">まだ入っていない人　' + wait.length + '人</h3><p class="small muted">' + wb('押すと、|このゲームに|途中から|入れられます。') + '</p><div class="pchips">' + wait.map(function (p) { return chip(p, 'wait'); }).join('') + A.pend.map(pendChip).join('') + '</div>';
    h += '<h3 class="ph">いまのゲームに出ている人　' + inn.length + '人</h3><div class="pchips">' + inn.map(function (p) { return chip(p); }).join('') + '</div>';
  } else {
    h += '<h3 class="ph"><span class="bign">' + (on.length + A.pend.length) + '</span>人　集まっています</h3>' + (on.length || A.pend.length ? '<div class="pchips">' + on.map(function (p) { return chip(p); }).join('') + A.pend.map(pendChip).join('') + '</div>' : '<p class="muted">' + wb('まだ|だれも|いません。|チームで|来たときは、|チーム名を|1つ|登録して|「個人戦」を|選べば|大丈夫です。') + '</p>');
  }
  if (offp.length) h += '<h3 class="ph">休み・帰った人　' + offp.length + '人</h3><div class="pchips">' + offp.map(function (p) { return chip(p, 'off'); }).join('') + '</div>';
  if (P.length) h += '<p class="small muted">' + wb('名前を|押すと、|直す・|休みにする|などが|できます。') + '</p>';
  return h;
}
function pendChip(n) { return '<span class="pchip pend nm">' + esc(n) + '</span>'; }
/* 人数 */
function wzUnit(W) {
  var P = active(S.doc).length, L = A.presets || [], T = guessTeams(P, W.unit);
  return seg('unit', [[1, '個人戦', '1人ずつ'], [2, 'ペア戦', '2人組'], [3, 'チーム戦', '3人'], [4, 'チーム戦', '4人'], [5, 'チーム戦', '5人'], [6, 'チーム戦', '6人']], W.unit, 3) +
    '<div class="how"><b>' + P + '人 → ' + (W.unit === 1 ? P + '人の個人戦' : T + '組（' + sizeText(P, T) + '）') + '</b></div>' +
    (L.length ? q('とっておいた型を使う', '<ul class="plist">' + L.map(function (p, i) { return '<li><span class="grow nm"><b>' + esc(p.name) + '</b><span class="small muted" style="display:block">' + esc(unitName(p.cfg.unit) + '・' + fmtJa(fixCfg(p.cfg))) + '</span></span><button class="btn sm" data-act="pload" data-i="' + i + '">使う</button><button class="btn sm warn" data-act="pdel" data-i="' + i + '">消す</button></li>'; }).join('') + '</ul>') : '');
}
function sizeText(P, T) { var a = Math.floor(P / T), r = P % T; return r ? (a + 1) + '人×' + r + '・' + a + '人×' + (T - r) : a + '人×' + T; }
/* 組 */
function pName(id) { var p = (S.doc.people || []).filter(function (x) { return x.id === id; })[0]; return p ? p.n : '？'; }
function wzTeam(D, W) {
  var d = D.doc, ppl = active(d), P = ppl.length, T = A.T || guessTeams(P, W.unit), ok = teamsOk(), last = lastTeams(d, W.unit), u = W.unit;
  var h = seg('v.how', [['rand', 'ランダム'], ['fix', '決めて組む']], A.how);
  if (A.how === 'fix') {
    var used = {}; A.fix.forEach(function (g) { g.forEach(function (x) { used[x] = 1; }); }); A.cur.forEach(function (x) { used[x] = 1; });
    var left = ppl.filter(function (p) { return !used[p.id]; });
    h += '<p class="small muted">' + wb('一緒に|組む人を|順に|押して|ください。|決めなかった|人は、|残りの|ところに|ランダムで|入ります。') + '</p>';
    if (last.length) h += '<button class="btn sm" data-act="fixlast">前のゲームと同じ組を入れる</button>';
    h += '<div class="pairs">' + A.fix.map(function (g, i) { return '<div class="pr1"><span class="grow nm">' + g.map(function (x) { return esc(pName(x)); }).join('・') + (g.length < u ? '<span class="muted">＋あと' + (u - g.length) + '人</span>' : '') + '</span><button class="btn sm" data-act="fixdel" data-i="' + i + '" aria-label="この組をほどく">ほどく</button></div>'; }).join('') +
      (A.cur.length ? '<div class="pr1 now"><span class="grow nm">' + A.cur.map(function (x) { return esc(pName(x)); }).join('・') + '・…</span>' + (u > 2 && A.cur.length > 1 ? '<button class="btn sm" data-act="fixcut">ここまで</button>' : '') + '<button class="btn sm" data-act="fixundo">消す</button></div>' : '') + '</div>';
    if (left.length) h += '<div class="pchips">' + left.map(function (p) { return '<button class="pchip nm" data-act="fixadd" data-id="' + p.id + '">' + esc(p.n) + '</button>'; }).join('') + '</div>';
  }
  h += '<div class="q row"><h3 class="grow" style="margin:0">組の数</h3>' + stepper('v.T', T, '組', 2, Math.max(2, P), 1) + '</div><p class="small muted">' + P + '人 → ' + esc(sizeText(P, T)) + '</p>';
  if ((d.past || []).some(function (g) { return g.tm && g.tm.length; })) h += q('前のゲームと同じ組', seg('v.avoid', [[true, 'なるべく|避ける'], [false, '気にしない']], A.avoid));
  h += '<button class="btn ' + (ok ? '' : 'primary') + ' wide" style="margin-top:12px" data-act="draw">' + (A.how === 'fix' ? (ok ? 'この内容で組み直す' : 'この内容で組む') : ok ? '抽選し直す' : '抽選する') + '</button>';
  if (ok) h += '<h3 class="ph">できた組　' + d.tord.length + '</h3>' + teamList(D);
  return h;
}
function teamList(D) {
  return '<div class="pairs">' + D.tord.map(function (id, i) { var t = D.teams[id]; return '<button class="pr1" data-act="editteam" data-id="' + id + '"><span class="no">' + (i + 1) + '</span><span class="grow nm' + (t.out ? ' gone' : '') + '"><b>' + escn(t.n) + '</b>' + (memOf(D, id) ? '　' + escn(memOf(D, id)) : '') + (t.out ? '（帰りました）' : '') + '</span></button>'; }).join('') + '</div>';
}
/* 形式 */
function wzFmt(W) {
  var k = W.fmt, N = nT(), h = seg('fmt', [['rr', '総当たり', '全員と|当たる'], ['grp', 'グループ|分け', 'グループの|中で|総当たり'], ['rnd', '試合数を|決める', '決めた|数だけ|当たる'], ['ko', 'トーナメント|だけ', '負けたら|終わり']], k, 2);
  if (k === 'grp') h += q('グループの数', stepper('lg.groups', W.lg.groups, 'グループ', 2, 8, 1), W.lg.groups * 2 > N ? '' : '1グループ|' + sizeText(N, W.lg.groups).replace(/人/g, 'チーム') + 'です。');
  if (k === 'rr' || k === 'grp') h += q('同じ相手と', seg('lg.times', [[1, '1回ずつ'], [2, '2回ずつ']], W.lg.times));
  if (k === 'rnd') h += q('1チームの試合数', stepper('lg.rounds', W.lg.rounds, '試合', 1, 10, 1), 'なるべく|まだ|当たって|いない|相手と|組みます。') + q('1試合の対戦', seg('lg.size', [[2, '2チーム戦'], [3, '3チーム戦']], W.lg.size), W.lg.size === 3 ? '3で|割り切れないときは、|一部が|2チーム戦に|なります。' : '');
  if (k === 'ko') h += q('3位決定戦', seg('ko.third', [[false, 'なし'], [true, 'あり']], W.ko.third));
  return h + '<div class="q row"><h3 class="grow" style="margin:0">使うコート</h3>' + stepper('courts', W.courts, '面', 1, 40, 1) + '</div>' + volHtml(W, N);
}
/* 試合の数の目安 */
function volume(W, N) {
  var g, s, t, i;
  if (W.fmt === 'ko') return { games: N - 1 + (W.ko.third && N > 3 ? 1 : 0), slots: 0 };
  if (W.fmt === 'rnd') { var p = ENG.partsFor(N, W.lg.size === 3 ? 3 : 2).length; return { games: p * W.lg.rounds, slots: W.lg.rounds * Math.ceil(p / W.courts) }; }
  g = W.fmt === 'grp' ? W.lg.groups : 1; var sz = []; for (i = 0; i < g; i++) sz.push(Math.floor(N / g) + (i < N % g ? 1 : 0));
  t = W.lg.times; var games = 0, R = 0; sz.forEach(function (n) { games += n * (n - 1) / 2 * t; R = Math.max(R, (n % 2 ? n : n - 1) * t); });
  s = 0; for (i = 0; i < R; i++) { var m = 0; sz.forEach(function (n) { if (i < (n % 2 ? n : n - 1) * t) m += Math.floor(n / 2); }); s += Math.ceil(m / W.courts); }
  return { games: games, slots: s };
}
function volHtml(W, N) { if (N < 2) return ''; var v = volume(W, N); return '<div class="how"><b>' + N + (W.unit === 1 ? '人' : '組') + 'で 全' + v.games + '試合' + (v.slots ? '（' + W.courts + '面で' + v.slots + '回に分けて回します）' : '') + '</b></div>'; }
/* 試合 */
function wzMatch(W) {
  var ko = !hasLeague(W), h = ko ? formSeg('f2.0', W.f2[0], W) : formSeg('f1', W.f1, W);
  if (ko) h += finalQ(W);
  if ((ko ? W.f2[0] : W.f1).k === 'n100' || (ko && W.ff && W.ff.k === 'n100')) h += r100Q(W);
  return h + q('結果の入れ方', seg('input', [['pts', '点数を|入れる'], ['win', '勝ち負け|だけ']], W.input));
}
function r100Q(W) { return q('だれも100点に届かなかったら', seg('r100', [['pts', '持ち点の|多いほう'], ['s50', '先に|50点の|ほう'], ['draw', '引き分け']], W.r100), W.r100 === 's50' ? '1セット目に|だれも|50点を|取って|いなければ、|持ち点の|多いほうです。' : W.r100 === 'draw' ? '本戦では、|' + tieJa(W) + 'で|決めます。' : ''); }
function finalQ(W) { return q(koParts(W) > 1 ? '上位の決勝' : '決勝', seg('v.ff', [[false, 'ほかと同じ'], [true, '決勝だけ|変える']], !!W.ff) + (W.ff ? formSeg('ff', W.ff, W) : '')); }
/* 本戦 */
function wzPost(W, run) {
  var N = nT(), K = W.ko, grp = W.fmt === 'grp', h = '<div class="opts">' + [['none', 'なし', '予選の順位で決まり'], ['all', '全チームで1つに入る', '予選の順位でシードが決まる'], ['top', '上位だけでトーナメント', '下位のチームは予選で終わり'], ['two', '上位と下位、2つに分ける', '全員が最後まで戦える'], ['three', '上位・中位・下位、3つに分ける', '人数が多いとき'], ['later', 'あとで決める', '予選が終わってから選ぶ']].filter(function (x) { return !(run && x[0] === 'later'); }).map(function (x) {
    return '<button class="opt" data-act="w" data-k="ko.k" data-v="&quot;' + x[0] + '&quot;" aria-pressed="' + (K.k === x[0]) + '"><span class="mk"></span><span class="grow"><b>' + x[1] + '</b><span class="d">' + x[2] + '</span></span></button>'; }).join('') + '</div>';
  if (!hasKo(W)) return h;
  var P = koParts(W), nm = koNames(W), cs = koCounts(W, N), un = grp ? 'チームずつ' : 'チーム';
  if (K.k !== 'all') for (var i = 0; i < P; i++) {
    var lastOne = P > 1 && i === P - 1;
    h += q((P > 1 ? nm[i] : '進む数') + '　' + (cs[i] || 0) + 'チーム', (lastOne ? seg('v.rest', [[true, '残り全部'], [false, '数を決める']], !K.n[i]) : '') + (!lastOne || K.n[i] ? '<div class="row" style="margin-top:6px"><span>' + (grp ? '各グループから' : i ? '次の' : '上から') + '</span>' + stepper('ko.n.' + i, K.n[i], un, 1, 32, 1) + '</div>' : ''));
  }
  var why = koProblem(W, N); if (why) h += '<div class="note bad">' + esc(why) + '</div>';
  for (var j = 0; j < P; j++) h += q((P > 1 ? nm[j] + 'の' : '本戦の') + '試合', formSeg('f2.' + j, W.f2[j], W));
  h += finalQ(W); if (uses(W, 'n100')) h += r100Q(W);
  return h + q('3位決定戦', seg('ko.third', [[false, 'なし'], [true, 'あり']], K.third));
}
/* 制限と順位 */
function wzLim(W) {
  var L = W.lim, h = '';
  if (hasLeague(W)) {
    var ok = keyOptions(W), cur = effKeys(W); h += '<div class="q"><h3>順位の決め方</h3><div class="prio">';
    for (var i = 0; i < 3; i++) {
      h += '<div><h3>優先' + (i + 1) + '</h3>';
      if (i <= cur.length) { ok.forEach(function (x) { if (cur.indexOf(x) >= 0 && cur.indexOf(x) < i) return; h += '<button data-act="key" data-i="' + i + '" data-kx="' + x + '" aria-pressed="' + (cur[i] === x) + '">' + KEY_JA[x].replace('取った', '') + '</button>'; }); if (i) h += '<button data-act="key" data-i="' + i + '" data-kx="" aria-pressed="' + !cur[i] + '">なし</button>'; }
      h += '</div>';
    }
    h += '</div>' + (matchSize(W) === 3 ? '<p class="small muted">' + wb('順位点は、|1試合ごとに|1位2点・|2位1点です。') + '</p>' : '') + (cur.indexOf('wr') >= 0 ? '<p class="small muted">' + wb('勝率は、|勝った数 ÷ 試合数です。|引き分けは|半分の|勝ちと|数えます。') + '</p>' : '') + '</div>';
    var ge = gamesEach(W, nT());
    h += q('順位に入る最低の試合数', '<div class="lim">' + seg('v.min', [[true, '決める'], [false, '決めない']], W.minG > 0) + (W.minG ? stepper('minG', W.minG, '試合', 1, Math.max(1, ge.max, W.minG), 1) : '') + '</div>',
      (W.minG ? '届かない|チームは、|順位なしで|いちばん下に|並びます。' + (hasKo(W) ? '|本戦に|進む数が|足りないときだけ、|そこから|入ります。' : '') : '') + (ge.max ? '|いまの|形式だと、|1チーム|' + (ge.min === ge.max ? ge.max : ge.min + '〜' + ge.max) + '試合です。' : ''));
  }
  h += q('それでも並んだら', seg('tie', [['mo', 'モルック|アウト'], ['jk', 'ジャンケン']], W.tie));
  return h + q('ターン制限（1セット）', '<div class="lim">' + seg('v.turn', [[true, 'あり'], [false, 'なし']], L.turn > 0) + (L.turn ? stepper('lim.turn', L.turn, 'ターン', 1, 50, 1) : '') + '</div>') +
    q('時間制限（1試合）', '<div class="lim">' + seg('v.time', [[true, 'あり'], [false, 'なし']], L.time > 0) + (L.time ? stepper('lim.time', L.time, '分', 5, 180, 5) : '') + '</div>') +
    (L.time ? q('時間になったら', seg('lim.end', [['this', 'このターンで|終わり'], ['next', '次のターンで|終わり']], L.end)) : '') +
    q('37点ルール', seg('lim.r37', [[true, 'あり'], [false, 'なし']], L.r37), '37点以上で|フォルトすると|25点に|戻ります。');
}
/* 確認 */
function wzOk(W) {
  var rows = [['people', '名簿', active(S.doc).length + '人'], ['unit', '人数', unitName(W.unit)]];
  if (W.unit > 1) rows.push(['team', '組', teamsOk() ? S.doc.tord.length + '組（決まっています）' : 'まだ組んでいません']);
  rows.push(['fmt', '形式', leagueJa(W) + '・コート' + W.courts + '面'], ['match', '試合', ENG.fmtName(hasLeague(W) ? W.f1 : W.f2[0]) + '・' + (W.input === 'win' ? '勝ち負けだけ入れる' : '点数を入れる')]);
  if (hasLeague(W)) rows.push(['post', '本戦', koJa(W) + (hasKo(W) ? '・' + matchJa(W).split('・').slice(1).join('・') : '')]);
  rows.push(['lim', '制限', limJa(W) || 'なし']); if (hasLeague(W)) rows.push(['lim', '順位', howRank(W)]);
  var why = OPS.checkStart(S.doc, W);
  return (why ? '<div class="note bad">' + esc(why) + '</div>' : '') + '<div class="sumlist">' + rows.map(function (r) { return '<button data-act="wz" data-s="' + r[0] + '"><b>' + r[1] + '</b><span>' + brk(r[2]) + '</span><i>直す</i></button>'; }).join('') + '</div>' + volHtml(W, nT()) +
    q('結果を送るときのPIN', seg('v.pin', [[true, '使う'], [false, '使わない']], S.doc.pinOn !== false), '使うときは|4けたの|PINが|出ます。|1日|同じ|PINです。') +
    '<details class="q"><summary>この内容を型としてとっておく</summary><div class="row" style="margin-top:8px"><input id="pname" type="text" class="grow" style="width:auto" placeholder="型の名前" aria-label="型の名前"><button class="btn" data-act="psave">とっておく</button></div></details>';
}
function brk(t) { return esc(t).replace(/([・／→、]|チームを|ときは|なったら|並んだら)/g, '$1<wbr>'); }

/* ---------- 進行中 ---------- */
var EDITS = { match: ['試合の形を変える', wzMatchRun], post: ['本戦の決め方', function (W) { return wzPost(W, false); }], after: ['トーナメントを決める', function (W) { return wzPost(W, true); }], lim: ['制限と順位の決め方を変える', wzLim], courts: ['コートの数を変える', function (W) { return stepper('courts', W.courts, '面', 1, 40, 1) + '<p class="small muted">' + wb('いま|投げている|第' + (currentSlot(S.D) || '') + '試合は|そのままで、|その次から|コートを|割り振り直します。') + '</p>'; }] };
function wzMatchRun(W) {
  var D = S.D, lg = hasLeague(W) && !D.brs.length, h = '<div class="note info">' + wb('変わるのは|これからの|試合だけです。|もう|結果が|入っている|試合は、|前の形の|まま|残ります。') + '</div>', i, nm = koNames(W);
  if (lg) h += q(hasKo(W) ? '予選' : 'これからの試合', formSeg('f1', W.f1, W));
  if (D.brs.length) { for (i = 0; i < D.brs.length; i++) h += q((nm[i] || 'トーナメント') + (D.brs.length > 1 ? 'トーナメント' : ''), formSeg('f2.' + i, W.f2[i], W)); h += finalQ(W); }
  if (uses(W, 'n100')) h += r100Q(W);
  if (lg && effKeys(W).some(function (k) { return k === 'pt' || k === 'pd' || k === 'sw' || k === 'sd'; }) && formKey(full(W, W.f1)) !== formKey(full(D.cfg, D.cfg.f1)) && D.lg.some(function (m) { return m.ev.done; })) h += '<div class="note">' + wb('前の形と|新しい形が|混ざると、|総得点や|セット数の|比べ方が|そろわなく|なります。|勝ち数は|そのまま|比べられます。') + '</div>';
  return h;
}
function aRun(D) {
  var d = D.doc, c = D.cfg;
  if (A.edit && EDITS[A.edit]) return '<div class="box wz"><h2>' + EDITS[A.edit][0] + '</h2>' + EDITS[A.edit][1](A.W) + '</div><div class="wznav"><button class="btn" data-act="editno">やめる</button><button class="btn primary" data-act="editok" ' + ((A.edit === 'after' && !hasKo(A.W)) || ((A.edit === 'post' || A.edit === 'after') && koProblem(A.W, nT())) ? 'disabled' : '') + '>' + (A.edit === 'after' ? '組み合わせを見る' : 'これに変える') + '</button></div>';
  var h = '<div class="box">' + todoHtml(D) + '</div>', cur = currentSlot(D);
  var waits = D.all.filter(function (m) { return m.ready && !m.ev.done && m.n === cur; }), doneN = D.all.filter(function (m) { return m.ev.done; }).length;
  if (waits.length) h += '<h3 class="ph">第' + cur + '試合の結果待ち<span class="muted">　全体 ' + doneN + ' / ' + D.all.length + '</span></h3>' + waits.map(function (m) { return matchRow(D, m, null, true); }).join('');
  var ties = openTies(D);
  if (ties.length && !D.brs.length) h += '<div class="box" style="border-color:var(--yellow)"><h3>順位が並んでいます</h3><p class="small">' + wb(tieJa(c) + 'を|したら、|順番を|入れてください。|入れなくても|先へ|進めます。') + '</p>' + ties.map(function (t) { return '<div class="row" style="margin-top:8px"><span class="grow nm"><b>' + (D.stand.length > 1 ? letter(t.g) + 'グループ ' : '') + t.rank + '位</b>　' + t.ids.map(function (id) { return escn(teamName(D, id)); }).join('／') + '</span><button class="btn sm" data-act="tie" data-g="' + t.g + '" data-ids="' + t.ids.join(',') + '">順番を入れる</button></div>'; }).join('') + '</div>';
  var few = D.lgDone && !D.brs.length ? D.stand.reduce(function (a, s) { return a.concat(s.filter(function (r) { return r.few; })); }, []) : [];
  if (few.length) h += '<div class="note">' + wb('試合数が|' + c.minG + '試合に|届かず、|順位なしの|チームが') + few.length + wb('つ|あります：') + '<span class="nm">' + few.map(function (r) { return escn(teamName(D, r.id)); }).join('、') + '</span>。<br>' + wb('最低の|試合数は|「制限と順位」で|変えられます。') + '</div>';
  h += '<div class="box flat"><h3>途中で変える</h3><div class="chg">';
  var bt = function (act, t, x) { return '<button class="btn sm" data-act="' + act + '" ' + (x || '') + '>' + t + '</button>'; };
  h += bt('edit', '試合の形', 'data-e="match"');
  if (hasLeague(c) && !D.brs.length) { if (d.st.cut !== undefined) h += bt('uncutlg', '切り上げをやめる'); else if (!D.lgDone) h += bt('cutlg', '予選をここまでにする') + bt('edit', '本戦の決め方', 'data-e="post"'); }
  if (D.brs.length && hasLeague(c) && !D.ko.some(function (m) { return m.s && m.s.length; })) h += bt('dropko', '本戦を決め直す');
  h += bt('go-people', '人の出入り') + bt('edit', 'コートの数', 'data-e="courts"') + bt('edit', '制限と順位', 'data-e="lim"') + bt('input', d.input ? '入力を止める' : '入力を受け付ける', 'data-on="' + (d.input ? 0 : 1) + '"') + '</div>' + (d.input ? '' : '<div class="note bad">参加者の入力を止めています。</div>') + '</div>';
  h += pinCardHtml(D);
  return h + '<div class="box flat"><h3>このゲームの決まり</h3>' + ruleList(D) + '</div>';
}
function ruleList(D) {
  var c = D.cfg, r = [['参加', unitName(c.unit) + '（' + D.tord.length + (c.unit === 1 ? '人' : '組') + '）'], ['形式', leagueJa(c)], ['試合', matchJa(c)]];
  if (hasLeague(c)) r.push(['本戦', koJa(c)]); if (limJa(c)) r.push(['制限', limJa(c)]); if (hasLeague(c)) r.push(['順位', howRank(c)]);
  return '<dl class="kv">' + r.map(function (x) { return '<dt>' + x[0] + '</dt><dd>' + brk(x[1]) + '</dd>'; }).join('') + '</dl>';
}
function todoHtml(D) {
  var d = D.doc, c = D.cfg, t = function (msg, btn, act, second) { return '<div class="todo">' + wb(msg) + '</div>' + (btn ? '<button class="btn primary wide" data-act="' + act + '">' + esc(btn) + '</button>' : '') + (second || ''); };
  var two = function (l, act, x) { return '<button class="btn wide" style="margin-top:10px" data-act="' + act + '" ' + (x || '') + '>' + l + '</button>'; };
  if (hasLeague(c) && !D.lgDone) return t((hasKo(c) || c.ko.k === 'later' ? '予選' : '試合') + 'を|しています。|のこり ' + D.lg.filter(function (m) { return !m.ev.done; }).length + ' 試合') + (S.demo ? '<button class="lkb" data-act="demofill">見本の結果で埋める（練習だけ）</button>' : '');
  if (hasLeague(c) && !D.brs.length) {
    if (c.ko.k === 'none') return t('全部の|試合が|終わりました', 'ゲームを終える', 'finish', two('続けてトーナメントもする', 'edit', 'data-e="after"'));
    if (c.ko.k === 'later') return t('予選が|終わりました。|次は|どうしますか', 'トーナメントを決める', 'editafter', two('予選の順位で決まりにして終える', 'finish'));
    return t('予選が|終わりました。|' + koJa(c).replace(/、/g, '、|'), '本戦の組み合わせを見る', 'advance', two('本戦の決め方を変える', 'edit', 'data-e="after"') + two('本戦はせずに終える', 'finish'));
  }
  if (!D.koDone) return t((hasLeague(c) ? '本戦' : 'トーナメント') + 'を|しています。|のこり ' + D.ko.filter(function (m) { return !m.ev.done; }).length + ' 試合') + (S.demo ? '<button class="lkb" data-act="demofill">見本の結果で埋める（練習だけ）</button>' : '');
  return t('全部の|試合が|終わりました', 'ゲームを終える', 'finish');
}
function aDone(D) {
  return '<div class="box"><div class="todo">' + wb('第' + (D.doc.gno || 1) + 'ゲームが|終わりました') + '</div><button class="btn primary wide" data-act="next">次のゲームを決める</button><p class="small muted">' + wb('名簿は|そのまま|残ります。|きょうは|これで|終わりなら、|このままで|大丈夫です。') + '</p></div>' +
    '<div class="box flat"><h3>結果の画像</h3><div class="chg">' + imgBtns(D) + '</div><div id="imgout" class="imgout"></div></div>' + finalHtml(D, null);
}
function imgBtns(D, no) {
  var x = no ? ' data-no="' + no + '"' : '';
  return '<button class="btn sm" data-act="img" data-k="rank"' + x + '>成績表</button><button class="btn sm" data-act="img" data-k="games"' + x + '>全試合</button>' + (hasLeague(D.cfg) && D.cfg.fmt !== 'rnd' && Math.max.apply(null, D.groups.map(function (g) { return g.length; })) <= 12 ? '<button class="btn sm" data-act="img" data-k="league"' + x + '>リーグ表</button>' : '');
}
/* コピーできたら知らせる。できない端末では、リンクを選んだ状態にして長押しを案内する */
function copyLink() {
  var ok = function () { toast('リンクをコピーしました'); };
  var ng = function () { var i = $('pubUrl'), done = false; if (i) { i.focus(); i.setSelectionRange(0, i.value.length); try { done = document.execCommand('copy'); } catch (e) {} } if (done) ok(); else toast('コピーできませんでした。リンクを長押ししてコピーしてください', true); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(PUBLIC_URL).then(ok, ng); else ng();
}

function pinCardHtml(D) {
  var d = D.doc, pin = A.sec && A.sec.pin, h = '<div class="box" style="border-color:var(--cyan)">';
  if (!d.pinOn) h += '<div class="row"><span class="grow"><b>PINなしで結果を送れます</b></span><button class="btn sm" data-act="pinnew">PINを使う</button></div>';
  else if (A.sec && A.sec.pinId && A.sec.pinId === d.pinId) h += '<div class="row"><span class="grow"><b>きょうのPIN</b><span class="small muted" style="display:block">' + wb('ホワイトボードに|書いてください') + '</span></span><span class="pinbig">' + esc(pin) + '</span></div><div class="row" style="margin-top:6px"><button class="lkb" data-act="pinnew">作り直す</button><button class="lkb" data-act="pinoff">PINなしにする</button></div>';
  else h += '<div class="row"><span class="grow">PINを読み込めていません</span><button class="btn sm" data-act="pinnew">PINを作る</button></div>';
  return h + '<div class="row" style="margin-top:8px;border-top:1px dashed var(--line);padding-top:8px"><span class="grow"><b>参加者に送るリンク</b></span><button class="btn sm" data-act="copylink">コピー</button></div><input id="pubUrl" type="text" readonly value="' + PUBLIC_URL + '" aria-label="参加者に送るリンク" style="margin-top:6px;font-size:1rem">' + (S.demo ? '<p class="small muted" style="margin:6px 0 0">' + wb('練習なので、|このリンクに|このゲームは|出ません。') + '</p>' : '') + '</div>';
}

/* ---------- 名簿タブ ---------- */
function aPeople(D) {
  var h = '<div class="box"><h2>名簿</h2>' + addBox() + '<div id="plbox">' + peopleList() + '</div></div>';
  if (D.tord.length && D.cfg.unit > 1) h += '<div class="box flat"><h3>組　' + D.tord.length + '</h3>' + teamList(D) + '</div>';
  return h;
}
function personSheet(id) {
  var d = S.doc, p = (d.people || []).filter(function (x) { return x.id === id; })[0]; if (!p) return;
  var t = OPS.teamOf(d, id), run = d.status === 'run', b = function (act, l, x) { return '<button class="btn wide ' + (x || '') + '" style="margin-top:10px" data-p="' + act + '">' + l + '</button>'; }, h = '<button class="btn sm x" data-x>閉じる</button><h2 class="nm">' + esc(p.n) + '</h2>';
  if (run && t) h += '<p>' + wb('いまの|ゲームに|出ています。') + '</p>' + b('leave', '途中で帰る', 'warn');
  else if (run) h += b('join', '途中から入る', 'primary') + (p.off ? b('on', '休みをやめる') : b('off', '休みにする'));
  else h += p.off ? b('on', '出る', 'primary') : b('off', '休みにする');
  h += b('name', '名前を直す') + (d.status === 'prep' ? b('del', '名簿から外す', 'warn') : '');
  var sh = openSheet(h);
  sh.el.querySelectorAll('[data-p]').forEach(function (x) { x.onclick = function () {
    var a = x.dataset.p, none = function () {};
    if (a === 'name') { editText('名前を直す', p.n, function (v) { return runOp(function (cur) { return OPS.renamePerson(cur, id, v); }, '直しました'); }); return; }
    if (a === 'join') { joinSheet(id); return; }
    if (a === 'leave') { leaveAsk(id, t); return; }
    closeSheet(true);
    if (a === 'del') runOp(function (cur) { return OPS.removePerson(cur, id); }, '外しました').catch(none);
    if (a === 'off' || a === 'on') runOp(function (cur) { return OPS.setOff(cur, id, a === 'off'); }, a === 'off' ? '休みにしました' : '出る人に戻しました').catch(none);
  }; });
}
function leaveAsk(id, t) {
  var D = S.D, T = D.teams[t], solo = T.pids.length === 1, ko = D.brs.length > 0;
  ask(pName(id) + 'さんは途中で帰りますか', '<p>' + wb(!solo ? '組の|ほかの人は|そのまま|続けます。|それまでの|試合だけが|この人の|成績に|残ります。' : ko ? 'これからの|試合は|相手の|不戦勝に|なります。' : D.st.cut !== undefined ? '本戦には|進みません。' : 'これからの|試合が|なくなり、|残りの|組み合わせを|組み直します。|いま|投げている|試合と、|入っている|結果は|そのままです。') + '</p>', '帰る', { danger: true }).then(function (ok) { if (ok) runOp(function (cur) { return OPS.leave(cur, id); }, function (r) { return r && r._note === 'team' && !ko ? '抜けました。残りの試合を組み直しました' : '抜けました'; }).catch(function () {}); });
}
function joinSheet(id) {
  var D = S.D, d = S.doc, c = D.cfg, canNew = hasLeague(c) && !D.brs.length && d.st.cut === undefined, sel = [id];
  var free = active(d).filter(function (p) { return p.id !== id && !OPS.teamOf(d, p.id); });
  var draw = function () {
    var h = '<button class="btn sm x" data-x>閉じる</button><h2 class="nm">' + esc(pName(id)) + 'さんが入る</h2>';
    if (canNew) {
      if (c.unit > 1 && free.length) h += '<p class="small muted">一緒に組む人</p><div class="pchips">' + free.map(function (p) { return '<button class="pchip nm" data-s="' + p.id + '" aria-pressed="' + (sel.indexOf(p.id) >= 0) + '">' + esc(p.n) + '</button>'; }).join('') + '</div>';
      h += '<button class="btn primary wide" style="margin-top:10px" data-new>' + (c.unit === 1 ? '途中から入る' : '新しい組で入る（' + sel.length + '人）') + '</button><p class="small muted">' + wb('いまの|回が|終わった|あとの|試合から|入ります。|残りの|組み合わせを|組み直します。') + '</p>';
    } else h += '<div class="note">' + wb(c.unit === 1 ? 'トーナメントが|始まっているか、|予選を|切り上げています。|次の|ゲームから|入れて|ください。' : '新しい組は|もう|作れません。|今ある|組には|入れます。') + '</div>';
    if (c.unit > 1) h += '<h3 class="ph">今ある組に入る</h3><div class="pairs">' + D.tord.filter(function (t) { return !D.isOut(t); }).sort(function (a, b) { return D.teams[a].pids.length - D.teams[b].pids.length; }).map(function (t) { return '<button class="pr1" data-to="' + t + '"><span class="grow nm"><b>' + escn(teamName(D, t)) + '</b>' + (memOf(D, t) ? '　' + escn(memOf(D, t)) : '') + '</span><span class="small muted">' + D.teams[t].pids.length + '人</span></button>'; }).join('') + '</div>';
    var sh = SHEET && SHEET.id === 'join' ? SHEET : openSheet('', { id: 'join' }); sh.el.innerHTML = h;
    var go = function (ids, to) { closeSheet(true); runOp(function (cur) { return OPS.join(cur, ids, to); }, '入りました').catch(function () {}); };
    sh.el.querySelectorAll('[data-s]').forEach(function (b) { b.onclick = function () { var i = sel.indexOf(b.dataset.s); if (i >= 0) sel.splice(i, 1); else sel.push(b.dataset.s); draw(); }; });
    sh.el.querySelectorAll('[data-to]').forEach(function (b) { b.onclick = function () { go([id], b.dataset.to); }; });
    var nw = sh.el.querySelector('[data-new]'); if (nw) nw.onclick = function () { go(sel, null); };
  };
  draw();
}

/* ---------- 試合タブ ---------- */
function aGames(D) {
  var d = D.doc, h = '';
  if (d.status === 'prep') return '<div class="box flat">' + wb('試合は|まだ|ありません。|「進行」で|ゲームを|始めると|出ます。') + '</div>';
  h += '<div class="row" style="margin-top:10px"><button class="chip" data-act="gf" data-v="all" aria-pressed="' + (A.gFilter === 'all') + '">全部</button><button class="chip" data-act="gf" data-v="wait" aria-pressed="' + (A.gFilter === 'wait') + '">結果待ちだけ</button></div><p class="small muted">' + wb('押すと、|結果を|入れたり|直したり|できます。') + '</p>';
  h += gamesList(D, null, { admin: true, wait: A.gFilter === 'wait' });
  h += standBlock(D, null);
  if (d.status === 'run') h += '<div class="box flat"><div class="chg">' + (!D.all.some(function (m) { return m.s && m.s.length; }) ? '<button class="btn sm" data-act="unpublish">準備に戻す</button>' : '') + '<button class="btn sm" data-act="finish">ここでゲームを終える</button></div></div>';
  if (d.status === 'done') h += '<div class="box flat"><button class="btn sm" data-act="reopen">終えたゲームを進行中に戻す</button></div>';
  return h;
}

/* ---------- 設定タブ（その日の会場とお知らせ） ---------- */
function aSetup(D) {
  var I = A.Winfo;
  return '<div class="box"><h2>きょうの会</h2><label class="f" for="cfName">名前</label><input id="cfName" type="text" value="' + esc(I.name) + '" data-w="name"><label class="f" for="cfDate">日付</label><div class="datebox"><input id="cfDate" type="date" value="' + esc(I.date) + '" data-w="date"></div><label class="f" for="cfNote">参加者へのお知らせ（なくてもよい）</label><textarea id="cfNote" data-w="note" style="min-height:70px">' + esc(I.note || '') + '</textarea></div>' +
    '<div class="box"><h2>会場のコート図</h2>' + mapEditor(D, true) + '</div>' +
    '<div class="box flat"><h3>新しい日を始める</h3><p class="small">' + wb('いまの日の|記録は|消えます。|画像は|先に|保存して|ください。') + '</p><button class="btn sm" data-act="newday">新しい日を始める</button></div>' +
    '<div class="box flat"><button class="btn sm" data-act="gosys">システムの画面へ</button></div>' +
    '<div id="saveBar" class="wznav" ' + (A.dirty ? '' : 'hidden') + '><button class="btn" data-act="infoundo">元に戻す</button><button class="btn primary" data-act="infosave">保存する</button></div>';
}
function mapEditor(D, prep) {
  var m = cleanMap(A.Wmap) || null, courts = D.cfg.courts;
  var h = '';
  if (!m) return h + '<p class="small">' + wb('コートの|並びと|本部・トイレを|図にして、|参加者に|見せられます|（なくてもよい）。') + '</p><button class="btn" data-act="mapnew">コート図を作る</button>';
  h += '<div class="row"><span>横</span>' + [1, 2, 3, 4, 5, 6].map(function (n) { return '<button class="chip" data-act="mapsz" data-k="cols" data-v="' + n + '" aria-pressed="' + (m.cols === n) + '">' + n + '</button>'; }).join('') + '</div>';
  h += '<div class="row" style="margin-top:6px"><span>縦</span>' + [1, 2, 3, 4].map(function (n) { return '<button class="chip" data-act="mapsz" data-k="rows" data-v="' + n + '" aria-pressed="' + (m.rows === n) + '">' + n + '</button>'; }).join('') + '</div>';
  h += '<div class="chips" style="margin-top:10px">' + [['court', 'コートを選ぶ'], ['hq', '本部を置く'], ['wc', 'トイレを置く']].map(function (x) { return '<button class="chip" data-act="mapmode" data-v="' + x[0] + '" aria-pressed="' + (A.mapEdit === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
  h += '<p class="small muted">' + (A.mapEdit === 'court' ? wb('使う|マスを|押した|順に|1コート、|2コート…に|なります。|もう一度|押すと|外れます。') : wb('図の|まわりの|枠を|押して|置きます。')) + '</p>';
  h += '<div id="mapbox">' + mapHtml(m, { edit: A.mapEdit }) + '</div>';
  if (m.slots.length && m.slots.length !== courts) h += '<div class="note">' + wb('図の|コートは|' + m.slots.length + '面、|いまの|ゲームは|' + courts + '面です。') + '</div>';
  h += '<label class="f" for="mapLabel">図の下の説明（会場名など）</label><input id="mapLabel" type="text" value="' + esc(m.label) + '" data-w="maplabel"><div class="row" style="margin-top:8px"><button class="btn sm warn" data-act="mapdel">コート図をやめる</button></div>';
  return h;
}


/* ---------- システム ---------- */
function rulesBoxA() {
  var r = A.rules;
  return '<div class="box"><h3>Firestore のルール</h3><div class="note ' + (r.st === 'ok' ? 'ok' : r.st === 'old' || r.st === 'newer' ? 'bad' : '') + '">' + (r.st === 'ok' ? '✓ 本番のルールは最新です' : r.st === 'old' ? wb('本番の|ルールが|古いか、|まだ|ありません。|「ルールを公開」を|押してください。') : r.st === 'newer' ? wb('この画面より|新しい|ルールが|公開されています。|ページを|再読み込みしてください。') : r.st === 'err' ? '確かめられませんでした' : '確かめています…') + '</div>' +
    (FIREBASE_CONFIG && FIREBASE_CONFIG.cid ? '<div class="row" style="margin-top:8px">' : '<label class="f" for="cid">公開ボタンの設定（Google Cloud のクライアントID）</label><input id="cid" type="text" value="' + esc((LS.get('mm_cid', '') || (FIREBASE_CONFIG && FIREBASE_CONFIG.cid) || '')) + '" placeholder="…apps.googleusercontent.com"><div class="row" style="margin-top:8px"><button class="btn sm" data-act="cidsave">クライアントIDを保存</button>') + '<button class="btn primary" data-act="rulespub" ' + (r.st === 'newer' ? 'disabled' : '') + '>ルールを公開</button></div><div class="small" style="margin-top:6px;' + (r.bad ? 'color:var(--danger)' : '') + '">' + esc(r.msg || '') + '</div><div class="small muted" style="margin-top:6px">運営アカウントのUID：' + esc(B.uid() || '') + '</div></div>';
}
function aSys() {
  var h = '<div class="row" style="margin-top:10px"><button class="btn sm" data-act="gosetup">← 設定へ戻る</button></div><div class="box flat"><h2>システム</h2><dl class="kv"><dt>版</dt><dd>' + esc(VER) + '</dd><dt>保存先</dt><dd>' + (S.demo ? '練習（この端末の中だけ）' : 'Firebase（' + esc(FIREBASE_CONFIG.projectId) + '）') + '</dd><dt>ルールの版</dt><dd>' + RULES_NO + '</dd></dl></div>';
  if (S.demo) {
    h += '<div class="box flat"><h3>練習のデータ</h3><p class="small">' + wb('この|端末の|中だけに|あります。|ほかの人には|見えません。') + '</p><button class="btn warn" data-act="wipe">練習のデータを全部消す</button>' + (FIREBASE_CONFIG ? '<button class="btn" style="margin-top:8px" data-act="leavepractice">練習をやめて本番に入る</button>' : '') + '</div>';
    return h;
  }
  h += rulesBoxA();
  h += '<div class="box flat"><h3>運営パスコードを変える</h3><input id="pw0" type="password" autocomplete="current-password" placeholder="今のパスコード"><input id="pw1" type="password" autocomplete="new-password" placeholder="新しいパスコード（6文字以上）" style="margin-top:8px"><button class="btn" style="margin-top:8px" data-act="pwchange">変える</button></div>';
  h += '<div class="box flat"><h3>送信の記録の片付け</h3><p class="small">' + wb('参加者の|送信の|記録（PINの|確かめ|など）を|消します。|次の|ゲームに|進むときにも|自動で|消します。') + '</p><button class="btn sm" data-act="clearlogs">記録を消す</button></div>';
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
    "    match /pub/{id} {\n      allow read: if id == 't' || id.matches('^g[0-9]+$');\n      allow create, delete: if staff();\n      allow update: if staff() || (id == 't' && partUpdate());\n    }\n" +
    "    // 参加者の結果：1試合だけ・記録（log）と一緒に・開いたときの版から\n" +
    "    function partUpdate() {\n      let p = resource.data;\n      let d = request.resource.data;\n      let op = d.rev;\n      let lp = /databases/$(database)/documents/log/$(op);\n      let lg = getAfter(lp).data;\n" +
    "      return p.status == 'run' && p.input == true && op is string && op != p.rev\n        && d.diff(p).affectedKeys().hasOnly(['m', 'rev', 'at']) && d.at == request.time\n        && !exists(lp) && existsAfter(lp) && lg.ev == p.ev\n        && d.m.diff(p.m).affectedKeys().hasOnly([lg.id])\n        && lg.id in p.m && p.m[lg.id].get('off', 0) == 0 && p.m[lg.id].get('v', '') == lg.base\n        && d.m[lg.id].diff(p.m[lg.id]).affectedKeys().hasOnly(['s', 'pk', 'x', 'v', 'by', 'at'])\n        && d.m[lg.id].v == op && d.m[lg.id].by == 'p' && d.m[lg.id].at == request.time\n        && d.m[lg.id].s is list && d.m[lg.id].s.size() <= 5;\n    }\n" +
    "    match /log/{op} {\n      allow read, delete: if staff();\n      allow create: if op.matches('^p[0-9a-f]{24}$')\n        && request.resource.data.keys().hasOnly(['ev', 'id', 'base', 'pin', 'pinId', 'at', 's', 'pk', 'x'])\n        && request.resource.data.at == request.time\n        && (secPin().get('pin', '') == '' || (request.resource.data.pin == secPin().pin && request.resource.data.pinId == secPin().pinId))\n        && getAfter(pubPath()).data.rev == op && request.resource.data.ev == getAfter(pubPath()).data.ev;\n    }\n" +
    "    match /pk/{id} {\n      allow read, delete: if staff();\n      allow create: if request.resource.data.keys().hasOnly(['pin', 'pinId', 'at']) && request.resource.data.at == request.time\n        && secPin().get('pin', '') != '' && request.resource.data.pin == secPin().pin && request.resource.data.pinId == secPin().pinId;\n    }\n  }\n}\n";
}
function checkRules() {
  if (S.demo) return;
  A.rules.st = '';
  B.rulesState(RULES_NO).then(function (st) { A.rules.st = st; if (st === 'ok' && S.err && A.authed) { S.err = ''; startAdminData(true); return; } renderAdmin(); }, function () { A.rules.st = 'err'; renderAdmin(); });
}
var GT = null, gsiP = null;
function loadGsi() {
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  if (!gsiP) gsiP = new Promise(function (res, rej) { var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = res; sc.onerror = function () { gsiP = null; rej(new Error('gsi')); }; document.head.appendChild(sc); });
  return gsiP;
}
function rulesMsg(m, bad) { A.rules.msg = m; A.rules.bad = !!bad; if (S.atab === 'sys' || !S.doc) renderAdmin(); }
function publishRules() {
  var uid = B.uid(), cid = (LS.get('mm_cid', '') || (FIREBASE_CONFIG && FIREBASE_CONFIG.cid) || '');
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
var NOP = function () {};
function finishAsk() {
  var D = S.D, left = D.all.filter(function (m) { return !m.ev.done; }).length, sig = resSig(S.doc);
  ask('ゲームを終えますか', '<p>' + wb('参加者の|画面に|最終順位が|出ます。') + '</p>' + (left ? '<div class="note bad">まだ結果のない試合が ' + left + ' 試合あります。</div>' : '') + (openTies(D).length && !D.brs.length ? '<div class="note">順位が並んでいるところは、同じ順位になります。</div>' : ''), 'ゲームを終える', { danger: !!left }).then(function (ok) { if (ok) { A.edit = ''; runOp(function (cur) { return OPS.finish(cur, sig); }, '終えました').then(function () { setATab('home'); }).catch(NOP); } });
}
/* 進むチームを見せてから出す */
function advanceDialog(W) {
  var D = S.D, c = W ? fixCfg(W) : D.cfg; if (!D.lgDone) { toast('予選の結果がまだそろっていません', true); return; }
  var qd = qualifiers(D, c), nm = koNames(c), seen = JSON.stringify(qd.lists), h = '';
  qd.lists.forEach(function (l, i) { h += '<h3 class="ph">' + esc(qd.lists.length > 1 ? nm[i] + 'トーナメント' : 'トーナメント') + '　' + l.length + 'チーム<span class="muted">　' + esc(ENG.fmtName(c.f2[i])) + '</span></h3><ol class="nm seeds">' + l.map(function (id) { return '<li>' + escn(teamName(D, id)) + '</li>'; }).join('') + '</ol>'; });
  h += '<p class="small muted">上から順にシードになります。</p>';
  if (qd.cutTie.length) h += '<div class="note bad">' + wb('分かれ目で|順位が|並んでいる|チームが|あります（|' + qd.cutTie.map(function (t) { return t.ids.map(function (id) { return teamName(D, id); }).join('・'); }).join('／') + '）。|先に|「順番を入れる」で|決めると|確かです。') + '</div>';
  ask('この組み合わせで本戦を始めますか', h, '本戦を始める').then(function (ok) { if (ok) runOp(function (cur) { return OPS.advance(cur, W || null, seen); }, '本戦を出しました').then(function () { A.edit = ''; adminAfterData(); setATab('home'); }).catch(NOP); });
}
function cutDialog() {
  var d = S.doc, D = S.D, R = OPS.evenRound(d), sig = resSig(d, 1), maxR = Math.max.apply(null, D.lg.map(function (m) { return m.r; })), extra = D.lg.filter(function (m) { return m.ev.done && m.r > R; }).length;
  if (!D.lg.some(function (m) { return m.ev.done; })) { toast('まだ結果が1つも入っていません', true); return; }
  var left = D.lg.filter(function (m) { return !m.ev.done; }).length;
  var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>予選をここまでにする</h2><p>' + wb('まだの ' + left + ' 試合を|なくして、|ここまでの|結果で|順位を|決めます。') + '</p>' +
    (R > 0 ? '<button class="opt" data-c="even"><span class="grow"><b>全部そろっている第' + R + '巡目までで決める</b><span class="d">試合数がそろって公平です。' + (extra ? 'その先の' + extra + '試合は順位に入れません。' : '') + '</span></span></button>' : '') +
    '<button class="opt" data-c="all"><span class="grow"><b>入っている結果を全部使う</b><span class="d">チームによって試合数が違うことがあります。</span></span></button><p class="small muted">' + wb('あとで|「切り上げをやめる」で|戻せます。') + '</p>');
  sh.el.querySelectorAll('[data-c]').forEach(function (b) { b.onclick = function () { closeSheet(true); runOp(function (cur) { return OPS.cutLeague(cur, b.dataset.c, sig); }, '予選をここまでにしました').catch(NOP); }; });
}
function newDayAsk() {
  var has = S.doc && (S.doc.past.length || S.doc.status !== 'prep');
  var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>新しい日を始める</h2>' + (has ? '<div class="note bad">' + wb('いまの日の|ゲームの|記録は|消えます。|画像は|保存しましたか？') + '</div>' : '') + '<button class="btn primary wide" style="margin-top:10px" data-n="1">名簿を残して始める</button><button class="btn wide" style="margin-top:10px" data-n="0">名簿も空にして始める</button>');
  sh.el.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { var ev = S.doc.ev; closeSheet(true); runOp(function (cur) { if (cur && cur.ev !== ev) stop('ほかの端末で変わりました。確かめてください'); return OPS.newDay(cur, b.dataset.n === '1'); }, '新しい日を始めました').then(function () { B.clearLogs().catch(NOP); A.step = 'people'; setATab('home'); }).catch(NOP); }; });
}
function startGame() {
  var W = fixCfg(A.W), d = S.doc, rev = d.rev, on = d.pinOn !== false, why = OPS.checkStart(d, W); if (why) { toast(why, true); return; }
  if (A.busy) return;
  /* PINは1日同じ。その日はじめてのときだけ作る */
  var have = A.sec && A.sec.pinId && A.sec.pinId === d.pinId && !!A.sec.pin === on;
  var p = have ? Promise.resolve(d.pinId) : makePin(on);
  p.then(function (pinId) { return runOp(function (cur) { var x = OPS.start(cur, W, rev); x.pinId = pinId; x.pinOn = on; return x; }, 'ゲームを始めました'); }).then(function () { setATab('home'); }).catch(function (e) { if (e && e.code !== 'stop' && !A.busy) toast('始められませんでした。電波を確かめて、もう一度押してください', true); });
}
function demoFill() { /* 練習だけ：いまの段の残りを見本の結果で埋める */
  if (!S.demo) return; var st = S.D.brs.length ? 2 : 1;
  runOp(function (d) { for (var it = 0; it < 12; it++) { var D = derive(d), any = false; D.all.forEach(function (m) { if (m.ev.done || !m.ready || m.st !== st) return; any = true; var w = Math.floor(Math.random() * m.k), mk = function (a, b) { return S.D.cfg.input === 'win' ? { w: w } : { p: m.t.map(function (_, i) { return i === w ? a : Math.floor(Math.random() * b); }) }; }; var s = m.f.k === 'n100' ? [mk(50, 49), mk(100, 95)] : m.f.k === 'sum' || m.f.k === 'two' ? [mk(50, 49), mk(50, 49)] : m.f.k === 'bo' ? Array.apply(null, Array(m.f.n)).map(function () { return mk(50, 49); }) : [mk(50, 49)]; if (ENG.byTotal(m.f) && S.D.cfg.input === 'win') s = [s[0]]; d = OPS.setResult(d, m.id, { ev: d.ev, op: newRev(), s: s, x: st === 2 ? m.t.slice() : null }, '', true); }); if (!any) break; } return d; }, '見本の結果を入れました').catch(NOP);
}
function adminClick(act, t, e) {
  var d = S.doc, D = S.D, run = function (fn, msg) { return runOp(fn, msg).catch(NOP); };
  if (act === 'toview') { if (window.__PREVIEW) { e.preventDefault(); switchMode('view'); if (window.__demoDraw) window.__demoDraw(); } return; }
  if (act === 'login') {
    var p = ($('pass') || {}).value || ''; if (!p) return;
    A.logErr = ''; $('loginMsg').textContent = 'ログインしています…';
    B.login(p).then(function () { A.authed = true; startAdminData(); }, function (er) { A.logErr = er && /wrong-password|invalid-credential|invalid-login/.test(er.code || '') ? 'パスコードが違います' : 'ログインできませんでした（' + ((er && er.code) || '') + '）'; renderAdmin(); });
    return;
  }
  if (act === 'practice') { useBackend(true); A.authed = true; A.checking = false; A.dirty = false; A.ev = ''; startAdminData(); return; }
  if (act === 'leavepractice') { useBackend(false); A.dirty = false; A.ev = ''; adminEnter(); return; }
  if (act === 'logout') { B.logout().then(function () { A.authed = false; if (UNSUB) { UNSUB(); UNSUB = null; } renderAdmin(); }); return; }
  if (act === 'create') { runOp(function (cur) { if (cur) stop('もう始まっています'); return OPS.newDay(null, false); }, '').then(function () { A.step = 'people'; setATab('home'); var x = $('pplOne'); if (x) x.focus(); }).catch(NOP); return; }
  if (act === 'newday') { newDayAsk(); return; }
  if (act === 'wz') { wzGo(t.dataset.s); return; }
  if (act === 'go-people') return setATab('people');
  if (act === 'gosys') return setATab('sys');
  if (act === 'gosetup') return setATab('setup');
  if (act === 'copylink') { copyLink(); return; }
  if (act === 'gf') { A.gFilter = t.dataset.v; renderAdmin(); return; }
  /* 名簿 */
  if (act === 'person') { personSheet(t.dataset.id); return; }
  if (act === 'resend') { A.addErr = ''; paintPeople(); pumpNames(); return; }
  if (act === 'sample') { queueNames(['やまだ', 'さとう', 'すずき', 'たなか', 'いとう', 'わたなべ', 'なかむら', 'こばやし']); return; }
  if (act === 'bulk') { var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>まとめて登録する</h2><label class="f" for="bulkIn">名前（1行に1人）</label><textarea id="bulkIn" style="min-height:180px"></textarea><button class="btn primary wide" style="margin-top:10px" id="bulkOk">登録</button>'); sh.el.querySelector('#bulkOk').onclick = function () { var L = $('bulkIn').value.split(/[\n,、，]+/); closeSheet(true); queueNames(L); }; return; }
  /* 組 */
  if (act === 'fixadd') { A.cur.push(t.dataset.id); if (A.cur.length >= A.W.unit) { A.fix.push(A.cur); A.cur = []; } redraw(); return; }
  if (act === 'fixcut') { A.fix.push(A.cur); A.cur = []; redraw(); return; }
  if (act === 'fixundo') { A.cur = []; redraw(); return; }
  if (act === 'fixdel') { A.fix.splice(Number(t.dataset.i), 1); redraw(); return; }
  if (act === 'fixlast') { A.fix = lastTeams(d, A.W.unit); A.cur = []; A.T = 0; redraw(); return; }
  if (act === 'draw') {
    var on = {}; active(d).forEach(function (x) { on[x.id] = 1; });
    var fx = A.how === 'fix' ? A.fix.concat(A.cur.length > 1 ? [A.cur] : []).map(function (g) { return g.filter(function (x) { return on[x]; }); }).filter(function (g) { return g.length; }) : [], u = A.W.unit, T = A.T || guessTeams(active(d).length, u), av = A.avoid;
    run(function (cur) { return OPS.makeTeams(cur, u, fx, T, av); }, '組みました'); return;
  }
  if (act === 'editteam') { var tm = D.teams[t.dataset.id]; if (tm) editText(D.cfg.unit === 1 ? '名前を直す' : 'チーム名を直す', tm.n, function (v) { return runOp(function (cur) { return OPS.editTeam(cur, t.dataset.id, v, tm.n); }, '直しました'); }); return; }
  /* 進行 */
  if (act === 'start') { startGame(); return; }
  if (act === 'demofill') { demoFill(); return; }
  if (act === 'edit' || act === 'editafter') { A.W = fixCfg(clone(d.cfg)); A.edit = t.dataset.e || 'after'; if (A.edit === 'after' && !hasKo(A.W)) setKoK(A.W, 'all'); renderAdmin(); window.scrollTo(0, 0); return; }
  if (act === 'editno') { A.edit = ''; adminAfterData(); return; }
  if (act === 'editok') {
    var W = fixCfg(A.W), ed = A.edit; if (ed === 'after') { advanceDialog(W); return; }
    runOp(function (cur) { return ed === 'match' ? OPS.changeMatch(cur, W) : ed === 'lim' ? OPS.changeRules(cur, W) : ed === 'courts' ? OPS.changeCourts(cur, W.courts) : OPS.setKo(cur, W); }, '変えました').then(function () { A.edit = ''; adminAfterData(); window.scrollTo(0, 0); }).catch(NOP); return;
  }
  if (act === 'advance') { advanceDialog(null); return; }
  if (act === 'cutlg') { cutDialog(); return; }
  if (act === 'uncutlg') { run(function (cur) { return OPS.uncut(cur); }, '予選の続きに戻しました'); return; }
  if (act === 'dropko') { ask('本戦を決め直しますか', '<p>' + wb('いまの|本戦の|組み合わせを|取りやめて、|予選が|終わった|ところに|戻ります。') + '</p>', '決め直す').then(function (ok) { if (ok) run(function (cur) { return OPS.dropKo(cur); }, '予選が終わったところに戻りました'); }); return; }
  if (act === 'unpublish') { ask('準備に戻しますか', '<p>' + wb('いまの|組み合わせが|消えます。|名簿と|組は|残ります。') + '</p>', '準備に戻す', { danger: true }).then(function (ok) { if (ok) runOp(function (cur) { return OPS.unpublish(cur); }, '準備に戻しました').then(function () { A.step = 'ok'; keepDraft(); setATab('home'); }).catch(NOP); }); return; }
  if (act === 'finish') { finishAsk(); return; }
  if (act === 'next') { runOp(function (cur) { return OPS.nextGame(cur); }, '次のゲームを決めましょう').then(function () { B.clearLogs().catch(NOP); wzGo('people'); }).catch(NOP); return; }
  if (act === 'reopen') { ask('進行中に戻しますか', '<p>最終順位が消え、結果を直せるようになります。</p>', '戻す').then(function (ok) { if (ok) run(function (cur) { return OPS.reopen(cur); }, '戻しました'); }); return; }
  if (act === 'input') { var o = t.dataset.on === '1'; run(function (cur) { return OPS.setInput(cur, o); }, o ? '受け付けます' : '止めました'); return; }
  if (act === 'pinnew') { var mk = function () { makePin(true).then(function (pid) { return runOp(function (cur) { return OPS.setPin(cur, pid, true); }, 'PINを作りました'); }).catch(NOP); }; if (d.pinOn && A.sec && A.sec.pin) ask('PINを作り直しますか', '<p>' + wb('参加者は、|新しい|PINを|入れ直しに|なります。') + '</p>', '作り直す').then(function (ok) { if (ok) mk(); }); else mk(); return; }
  if (act === 'pinoff') { ask('PINなしにしますか', '<p>' + wb('だれでも|結果を|送れるように|なります。') + '</p>', 'PINなしにする', { danger: true }).then(function (ok) { if (ok) makePin(false).then(function (pid) { return runOp(function (cur) { return OPS.setPin(cur, pid, false); }, 'PINなしにしました'); }).catch(NOP); }); return; }
  if (act === 'tie') { tieDialog(Number(t.dataset.g), t.dataset.ids.split(',')); return; }
  if (act === 'save') { saveResult(false); return; }
  if (act === 'clearres') { ask('この試合の結果を消しますか', '', '消す', { danger: true }).then(function (ok) { if (!ok) return; var item = { op: newRev(), ev: S.doc.ev, s: [], pk: null, x: null }; run(function (cur) { return OPS.setResult(cur, DRAFT0.id, item, DRAFT0.base, false); }, '消しました'); }); return; }
  if (act === 'img') { makeImage(t.dataset.k, t.dataset.no ? ARCH[t.dataset.no] : null); return; }
  if (act === 'imgshare') { shareImage(); return; }
  /* 決める画面 */
  if (act === 'w') { setW(t.dataset.k, JSON.parse(t.dataset.v)); return; }
  if (act === 'key') {
    var ks = effKeys(A.W), at = Number(t.dataset.i), x = t.dataset.kx, old = ks.indexOf(x);
    if (!x) ks.splice(at, 1); else { if (old >= 0) { if (at < ks.length) ks[old] = ks[at]; else ks.splice(old, 1); } ks[Math.min(at, ks.length)] = x; }
    A.W.keys = ks; redraw(); return;
  }
  if (act === 'infosave') { var I = A.Winfo, map = A.Wmap ? cleanMap(A.Wmap) : null; runOp(function (cur) { return OPS.setInfo(cur, { name: I.name, date: I.date, note: I.note, map: map }); }, '保存しました').then(function () { A.dirty = false; adminAfterData(); }).catch(NOP); return; }
  if (act === 'infoundo') { A.dirty = false; adminAfterData(); return; }
  if (act === 'mapnew') { A.Wmap = { rows: 2, cols: 3, slots: [], hq: '', wc: '', label: '' }; A.mapEdit = 'court'; dirty(); return; }
  if (act === 'mapdel') { A.Wmap = null; dirty(); return; }
  if (act === 'mapsz') { var mm = cleanMap(A.Wmap); mm[t.dataset.k] = Number(t.dataset.v); mm.slots = []; A.Wmap = mm; dirty(); return; }
  if (act === 'mapmode') { A.mapEdit = t.dataset.v; renderAdmin(); return; }
  if (act === 'psave') { savePreset(); return; }
  if (act === 'pload') { var pr = A.presets[Number(t.dataset.i)]; if (!pr) return; A.W = fixCfg(clone(pr.cfg)); A.T = 0; A.fix = []; A.cur = []; toast('「' + pr.name + '」を入れました'); wzGo(teamsOk() ? 'ok' : 'team'); return; }
  if (act === 'pdel') { var pi = Number(t.dataset.i), pn = A.presets[pi]; ask('型を消しますか', '<p class="nm">' + esc(pn && pn.name) + '</p>', '消す', { danger: true }).then(function (ok) { if (!ok) return; var L = A.presets.filter(function (_, j) { return j !== pi; }); B.setStaff('sec/presets', { list: L }).then(function () { A.presets = L; renderAdmin(); toast('消しました'); }, function () { toast('消せませんでした', true); }); }); return; }
  /* システム */
  if (act === 'wipe') { ask('練習のデータを全部消しますか', '', '消す', { danger: true }).then(function (ok) { if (ok) { B.wipe(); ['mm_q', 'mm_pin', 'mm_me', 'mm_draft'].forEach(LS.del); A.sec = null; A.presets = []; A.dirty = false; A.ev = ''; A.pend = []; loadSec(); setATab('home'); toast('消しました'); } }); return; }
  if (act === 'cidsave') { var v = (($('cid') || {}).value || '').trim(); if (v && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) { rulesMsg('形が違います（…apps.googleusercontent.com で終わる文字）', true); return; } LS.set('mm_cid', v); rulesMsg('保存しました'); return; }
  if (act === 'rulespub') { publishRules(); return; }
  if (act === 'pwchange') { var a0 = $('pw0').value, a1 = $('pw1').value; if (a1.length < 6) { toast('新しいパスコードは6文字以上にしてください', true); return; } B.changePass(a0, a1).then(function () { toast('変えました'); $('pw0').value = ''; $('pw1').value = ''; }, function (er) { toast('変えられませんでした（' + ((er && er.code) || '') + '）', true); }); return; }
  if (act === 'clearlogs') { B.clearLogs().then(function () { toast('片付けました'); }, function () { toast('片付けられませんでした', true); }); return; }
}
function adminInput(e) {
  var t = e.target; if (!t.dataset || !t.dataset.w) return;
  if (t.dataset.w === 'maplabel') { var m = cleanMap(A.Wmap); if (m) { m.label = t.value; A.Wmap = m; } } else { A.Winfo = A.Winfo || {}; A.Winfo[t.dataset.w] = t.value; }
  A.dirty = true; var sb = $('saveBar'); if (sb) sb.hidden = false;
}
document.addEventListener('submit', function (e) { if (!e.target.dataset.form) return; e.preventDefault(); var i = $('pplOne'), v = i.value; i.value = ''; i.focus(); if (v.trim()) queueNames(v.split(/[\n,、，]+/)); });
document.addEventListener('click', function (e) {
  if (S.mode !== 'admin') return;
  var c = e.target.closest('[data-cell],[data-pt]'); if (!c || !A.Wmap) return;
  var m = cleanMap(A.Wmap);
  if (c.dataset.cell !== undefined) { var i = Number(c.dataset.cell), k = m.slots.indexOf(i); if (k >= 0) m.slots.splice(k, 1); else m.slots.push(i); }
  else { var p = c.dataset.pt; m[A.mapEdit] = m[A.mapEdit] === p ? '' : p; }
  A.Wmap = m; dirty();
});


/* 本戦の分け方を選んだとき、チーム数に合う数を先に入れておく */
function setKoK(W, k) {
  W.ko.k = k; var N = nT(), g = W.fmt === 'grp', M = g ? Math.floor(N / W.lg.groups) : N;
  if (k === 'top') W.ko.n = [g ? Math.max(1, Math.min(2, M)) : Math.max(2, Math.min(4, N - 1)), 0, 0];
  if (k === 'two') W.ko.n = [Math.max(1, Math.ceil(M / 2)), 0, 0];
  if (k === 'three') W.ko.n = [Math.max(1, Math.ceil(M / 3)), Math.max(1, Math.round(M / 3)), 0];
}
function setW(key, val) {
  var W = A.W; if (!W) return;
  if (key === 'v.how') A.how = val; else if (key === 'v.T') A.T = val; else if (key === 'v.avoid') A.avoid = val;
  else if (key === 'v.pin') { runOp(function (cur) { return OPS.setPin(cur, '', val); }, '').catch(NOP); return; }
  else if (key === 'v.ff') W.ff = val ? { k: 'bo', n: 2 } : null;
  else if (key === 'v.rest') { var i = koParts(W) - 1; W.ko.n[i] = val ? 0 : Math.max(1, (W.ko.n[i - 1] || 1)); }
  else if (key === 'v.min') W.minG = val ? W.minG || Math.max(1, Math.ceil(gamesEach(W, nT()).min / 2)) : 0;
  else if (key === 'v.turn') W.lim.turn = val ? W.lim.turn || 10 : 0;
  else if (key === 'v.time') W.lim.time = val ? W.lim.time || 45 : 0;
  else if (key === 'ko.k') setKoK(W, val);
  else { var p = key.split('.'), o = W; while (p.length > 1) o = o[p.shift()]; o[p[0]] = val; }
  if (key === 'unit') { A.T = 0; A.fix = []; A.cur = []; }
  if (key === 'fmt') { if (val !== 'ko' && W.ko.k === 'all' && A.wasKo) W.ko.k = 'none'; A.wasKo = val === 'ko'; if (W.ko.k === 'top' || W.ko.k === 'two' || W.ko.k === 'three') setKoK(W, W.ko.k); A.W = fixCfg(W); }
  redraw();
}
function dirty() { A.dirty = true; var y = window.scrollY; renderAdmin(); window.scrollTo(0, y); }
function savePreset() {
  var name = (($('pname') || {}).value || '').trim().slice(0, 30);
  if (!name) { toast('型の名前を入れてください', true); return; }
  var L = (A.presets || []).filter(function (p) { return p.name !== name; });
  L.push({ name: name, cfg: fixCfg(A.W), at: Date.now() });
  B.setStaff('sec/presets', { list: L }).then(function () { A.presets = L; renderAdmin(); toast('「' + name + '」をとっておきました'); }, function () { toast('とっておけませんでした', true); });
}

function editText(title, val, save) {
  var sh = openSheet('<button class="btn sm x" data-x>閉じる</button><h2>' + esc(title) + '</h2><input id="etx" type="text" value="' + esc(val) + '"><button class="btn primary wide" style="margin-top:10px" id="etok">保存</button>');
  sh.el.querySelector('#etok').onclick = function () { var v = sh.el.querySelector('#etx').value; save(v).then(function () { closeSheet(); }).catch(function () {}); };
}

/* 並んだチームの順番 */
function tieDialog(g, ids) {
  var D = S.D, order = ids.slice();
  var draw = function () {
    var h = '<button class="btn sm x" data-x>閉じる</button><h2>' + esc(tieJa(D.cfg)) + 'の結果</h2><p>' + wb('上が|上位です。|↑↓で|並べて|「この順に決める」を|押してください。') + '</p><ul class="plist keys">' + order.map(function (id, i) { return '<li><span class="grow nm">' + (i + 1) + '. ' + escn(teamName(D, id)) + '</span><button class="btn sm" data-tu="' + i + '" ' + (i === 0 ? 'disabled' : '') + '>↑</button><button class="btn sm" data-td="' + i + '" ' + (i === order.length - 1 ? 'disabled' : '') + '>↓</button></li>'; }).join('') + '</ul>' +
      (D.doc.bracket ? '<div class="note">' + wb('本戦の|結果が|まだ|ないときは、|本戦の|組み合わせも|この順で|出し直します。') + '</div>' : '') + '<button class="btn primary wide" style="margin-top:10px" id="tieok">この順に決める</button>';
    var sh = SHEET && SHEET.id === 'tie' ? SHEET : openSheet('', { id: 'tie' });
    sh.el.innerHTML = h;
    sh.el.querySelectorAll('[data-tu]').forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.tu); var x = order[i]; order[i] = order[i - 1]; order[i - 1] = x; draw(); }; });
    sh.el.querySelectorAll('[data-td]').forEach(function (b) { b.onclick = function () { var i = Number(b.dataset.td); var x = order[i]; order[i] = order[i + 1]; order[i + 1] = x; draw(); }; });
    sh.el.querySelector('#tieok').onclick = function () { runOp(function (cur) { return OPS.setOrder(cur, g, order); }, function (r) { return r && r._note === 'rebuilt' ? '決めました。本戦も出し直しました' : r && r._note === 'kept' ? '決めました（本戦の結果があるので、本戦はそのままです）' : '決めました'; }).then(function () { closeSheet(); }).catch(function () {}); };
  };
  draw();
}
/* 運営の結果保存：画面にはすぐ出し、失敗したら開き直す */
var DRAFT0 = null;
var _openInput = openInput;
openInput = function (id, admin) { _openInput(id, admin); if (admin && DRAFT) DRAFT0 = { id: DRAFT.id, base: DRAFT.base }; };
function saveResult(force) {
  var dr = DRAFT; if (!dr) return;
  var m = S.D.byId[dr.id], item = { op: 'u' + ENG.rid(20), ev: S.doc.ev, s: cleanSets(dr.s, m.k), pk: typeof dr.pk === 'number' ? dr.pk : null, x: m.st === 2 ? m.t.slice() : null, fk: formKey(m.f) };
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
