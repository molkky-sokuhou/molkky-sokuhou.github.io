/* ===== 大会当日：運営画面 =====
   いちばん上に「いまの段階・何待ちか・次にやること」。どのタブにいても見える。
   運営メンバー（エントリーと同じ名簿）だけが入れる。データは運営画面から直接書く（ルールで運営かどうかを毎回確かめる） */
let B = null;
const A = { me: null, staff: null, conf: undefined, teams: null, ties: {}, final: null, ms: [], recv: {}, solo: null, bill: null, draft: null, ents: [], tab: 'run', unsub: [], sel: null, fRes: { div: '', st: 'todo', q: '', slot: '' }, pins: null, rulesOk: null, swap: null, tsel: {} };
const within = (p, ms) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj({ code: 'timeout' }), ms))]);
const P = (c, id) => ROOT + '/' + c + '/' + id;
const clean = (o) => JSON.parse(JSON.stringify(o));
/* キーの順番に左右されない文字列（読み直した内容と比べるため） */
const sj = (v) => JSON.stringify((function n(x) { return Array.isArray(x) ? x.map(n) : x && typeof x === 'object' ? Object.keys(x).sort().reduce((o, k) => { o[k] = n(x[k]); return o; }, {}) : x; })(v));
/* 下書きの組：{ ex:[[id…]…] } を { ex:[{t:[id…]}…] } で保存する（配列の直下に配列を置けない） */
const encDraft = (g) => { const o = {}; Object.keys(g).forEach((d) => { o[d] = g[d].map((t) => ({ t })); }); return o; };
const decDraft = (g) => { const o = {}; Object.keys(g || {}).forEach((d) => { o[d] = (g[d] || []).map((x) => (Array.isArray(x) ? x : x.t || [])); }); return o; };
const DIVS2 = ['ex', 'bg'];
const STAGES = ['エントリー', '組み合わせ発表', '受付', '予選', '予選確定', '本戦', '表彰'];
function errText2(e) { const c = (e && e.code) || ''; return c === 'permission-denied' ? '書き込みを断られました（ルールが古いか、運営メンバーでない可能性）' : c === 'timeout' || c === 'unavailable' ? '電波が弱くて届きませんでした。もう一度押してください' : (e && e.message) || '保存できませんでした'; }
async function run(label, fn) { try { await within(fn(), 20000); if (label) toast(typeof label === 'function' ? label() : label); return true; } catch (e) { toast(errText2(e), true); return false; } }
function log(what, extra) { const id = Date.now() + '-' + randKey(6); B.batch([{ op: 'set', path: P('log', id), data: clean(Object.assign({ at: Date.now(), by: (A.me && A.me.email) || '', what, day: true }, extra || {})) }]).catch(() => {}); }

/* ===== ログイン ===== */
async function boot() {
  initTheme(); if (BOX === 'test') $('prevBar').hidden = false;
  initVersion(() => !A.busy && $('ov').hidden);
  $('loginBox').innerHTML = '<p class="note">読み込んでいます…</p>';
  try { B = await within(backend({ auth: true }), 20000); } catch (e) { $('loginBox').innerHTML = '<p class="bad">読み込めませんでした。</p><button type="button" class="btn main" onclick="location.reload()">もう一度読み込む</button>'; return; }
  B.onAuth(async (u) => {
    A.unsub.forEach((f) => { try { f(); } catch (e) {} }); A.unsub = [];
    A.me = u; A.staff = null; A.pins = null;
    if (!u) { renderLogin(); return; }
    /* 速さのため、運営かどうかの確認と、データの読み込みを同時に始める（運営でなければ読み込みを止める。画面は確認が済むまで出さない） */
    const seq = (A.authSeq = (A.authSeq || 0) + 1);
    startSubs();
    try { await within(B.get('t3staff/list'), 15000); A.staff = true; } catch (e) { A.staff = e && e.code === 'permission-denied' ? false : null; }
    if (seq !== A.authSeq) return;
    renderLogin();
    if (A.staff) enter(); else { A.unsub.forEach((f) => { try { f(); } catch (e) {} }); A.unsub = []; A.entsSub = false; }
  });
  window.addEventListener('online', net); window.addEventListener('offline', net);
}
function net() { $('net').textContent = navigator.onLine ? '' : '電波なし'; $('net').className = 'net' + (navigator.onLine ? '' : ' bad'); }
function renderLogin() {
  const el = $('loginBox');
  if (A.me && A.staff) { el.innerHTML = `<p class="who">${esc(A.me.email)} でログイン中 <button type="button" class="lnk" id="logout">ログアウト</button></p>`; $('logout').onclick = () => B.logout(); return; }
  $('appBox').hidden = true;
  el.innerHTML = (A.me ? (A.staff === false ? `<p class="bad">${esc(A.me.email)} は運営メンバーに登録されていません（エントリーの運営画面の「設定」で、持ち主が追加します）。</p>` : '<p class="bad">確かめられませんでした。電波を確かめてください。</p>') : '<p>運営メンバーのGoogleアカウントでログインしてください。</p>')
    + '<button type="button" class="btn main" id="login">Googleでログイン</button>' + (A.me ? ' <button type="button" class="btn sub" id="logout">ログアウト</button>' : '');
  $('login').onclick = () => B.googleLogin().catch((e) => toast('ログインできませんでした（' + ((e && e.code) || '') + '）', true));
  if ($('logout')) $('logout').onclick = () => B.logout();
}
function startSubs() {
  A.entsSub = false; A.entsLoaded = false; A.ents = [];
  const sub = (path, f) => A.unsub.push(B.subDoc(path, (x) => { f(x); paint(); }, subErr));
  sub(P('dconf', 'main'), (x) => { A.conf = x; });
  sub(P('dconf', 'teams'), (x) => { A.teams = x; setTeams((x && x.rows) || []); });
  sub(P('dconf', 'ties'), (x) => { A.ties = x || {}; });
  sub(P('dconf', 'final'), (x) => { A.final = x; });
  sub(P('dstaff', 'recv'), (x) => { A.recv = (x && x.t) || {}; A.late = (x && x.l) || {}; A.nx = (x && x.n) || {}; A.prv = (x && x.p) || {}; });
  sub(P('dstaff', 'solo'), (x) => { A.solo = x || { teams: [] }; soloAuto(); });
  sub(P('dstaff', 'bill'), (x) => { A.bill = x || { rows: {} }; });
  sub(P('dstaff', 'tundo'), (x) => { A.tundo = (x && x.st) || []; });
  sub(P('dstaff', 'draft'), (x) => { A.draft = x && x.g ? Object.assign({}, x, { g: decDraft(x.g) }) : x; });
  A.unsub.push(B.subCol(ROOT + '/dm', (rows) => { A.ms = rows.map(decM); paint(); schedAuto(); }, subErr));
}
/* 申し込みの一覧（電話・メール・PINを含む）は、使うタブ（受付・準備・請求）を開いたときに初めて読む（開くときの読み込みを減らす） */
const ENT_TABS = ['recv', 'prep', 'bill'];
function ensureEnts() {
  if (A.entsSub || !A.staff) return;
  A.entsSub = true;
  A.unsub.push(B.subCol(ROOT + '/ent', (rows) => { A.ents = rows; A.entsLoaded = true; paint(); soloAuto(); }, subErr));
}
function entsReady() { if (A.entsLoaded) return true; ensureEnts(); toast('申し込みを読み込んでいます。少し待ってから、もう一度押してください', true); return false; }
function enter() {
  $('appBox').hidden = false;
  if (A.entered) { paint(true); checkRules(); schedAuto(); return; }
  A.entered = true; schedAuto();
  setInterval(schedAuto, 60000); // まとめの書き込みに失敗していても、1分ごとにやり直す
  checkRules();
  document.querySelectorAll('.atabs2 [data-tab]').forEach((b) => { b.onclick = () => { A.tab = b.dataset.tab; A.sel = null; paint(true); }; });
  setInterval(() => { if ($('ov').hidden && !isTyping()) paint(); }, 30000);
}
function subErr(e) { if (e && e.code === 'permission-denied' && A.staff === true) toast('読めないデータがあります。ルールの公開（システム）を確かめてください', true); }
const isTyping = () => { const a = document.activeElement; return a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') && $('pane').contains(a); };
let paintT = null;
function paint(force) {
  if (!force && isTyping()) { clearTimeout(paintT); paintT = setTimeout(() => paint(), 1500); return; }
  renderStatus();
  document.querySelectorAll('.atabs2 [data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === A.tab ? 'true' : 'false'));
  const f = { run: paneRun, recv: paneRecv, res: paneRes, rank: paneRank, time: paneTime, news: paneNews, prep: panePrep, bill: paneBill, data: paneData, conf: paneConf, sys: paneSys }[A.tab];
  if (ENT_TABS.includes(A.tab) && !A.entsLoaded) { ensureEnts(); $('pane').innerHTML = '<p class="note">申し込みを読み込んでいます…</p>'; return; }
  const y = window.scrollY; f(); window.scrollTo(0, y);
}
/* ===== 数える ===== */
const divMs = (div, st) => A.ms.filter((m) => m.div === div && (!st || m.st === st));
const isDone = (m) => m.none || (m.res && ENG.outcome(m, rankOf).done && !ENG.outcome(m, rankOf).tie);
const rankOf = (id) => (T.byId[id] || {}).orank || 9999;
const recvAt = (id) => A.recv[id] || 0;
const lateOf = (id) => !!(A.late || {})[id]; // 「遅れる」と連絡があったチーム
const nxOf = (id) => !!(A.nx || {})[id]; // 大会欠席が決まったチーム（10:15までに連絡も受付もなかった）
/* 招待（参加費なし）のチーム。エントリーの運営画面で付けた印（ent の inv） */
const invOf = (id) => A.ents.some((e) => e.key === id && e.inv);
const LIMIT = 616; // 連絡の締め切り 10:15（要項）。10:15のうちは間に合ったとして、10:16から締め切り後
const pastLimit = (at) => ((at || serverNow()) - dayStartOf(A.conf)) / 60000 >= LIMIT;
/* 予選で、開始までに受付していないチームがいる試合の扱い（2026-12-23）。
   遅刻（遅れる連絡があった・この回の途中で受付した）で、相手が来ていれば、相手が50-0を2セットの勝ち。
   連絡も受付もない（大会欠席。nx に入ったチームは、あとから来ても出られない）か、両方いないときは「試合なし」。一度決めた結果は、あとから来ても・来なくても変えない */
function absOf(m, rv, lt, nx, startMs) {
  const abs = (m.teams || []).filter((x) => nx[x] || !rv[x] || rv[x] > startMs); if (!abs.length) return null;
  const late = abs.length === 1 && m.teams.length === 2 && !nx[abs[0]] && !!(lt[abs[0]] || rv[abs[0]]);
  return { m, abs, late };
}
function teamsOf(div) { return T.teams.filter((t) => t.div === div); }
function groupsOf(div) { return [...new Set(teamsOf(div).map((t) => t.grp).filter(Boolean))].sort(); }
function tablesOf(div) {
  const out = {}; teamsOf(div).forEach((t) => { if (t.out) out[t.id] = 1; });
  const tb = {}; groupsOf(div).forEach((g) => { tb[g] = ENG.groupTable(div, g, teamsOf(div).filter((t) => t.grp === g).map((t) => t.id), divMs(div, 'pre').filter((m) => m.grp === g), A.ties, out, (id) => (T.byId[id] || {}).no || 0); });
  return tb;
}
function stageOf(div) {
  const c = A.conf || {}, s = (c[div] || {}).stage;
  if (!A.teams || !teamsOf(div).length) return 0;
  if (c.phase === 'wait' || c.phase === 'pair') return (c.phase === 'pair' && Object.keys(A.recv).length) ? 2 : 1;
  if (s === 'done') return 6;
  if (s === 'main') { const fin = divMs(div).filter((m) => m.final); return fin.length && fin.every(isDone) ? 6 : 5; }
  const pre = divMs(div, 'pre'); if (pre.length && pre.every(isDone)) return 4;
  const p1 = slotOfKey(div, 'p1', A.conf); return p1 && serverNow() < msOf(A.conf, p1.start) ? 2 : 3;
}
function slotName(m) { const s = slotOfKey(m.div, m.slot, A.conf); return mName(m) + (s ? ' ' + ENG.hm(s.start) : ''); }
function mLine(m) {
  const oc = ENG.outcome(m, rankOf), w = oc.order ? oc.order[0] : null;
  const teams = (m.teams || []).length ? m.teams.map((t) => (t === w ? '<b>○' + esc(tn(t)) + '</b>' : esc(tn(t)))).join(' 対 ') : '（前の試合の勝者）';
  const sc = m.none ? '<b>試合なし</b>' : m.res && oc.ok ? `<span class="sc2">${oc.wins.join('-')}</span>（${oc.pts.join('-')}点）${oc.tie ? ' <b class="bad">決着待ち</b>' : ''}` : '<span class="muted">未入力</span>';
  return `<span class="ln"><small>${esc(SHORT[m.div])}｜${esc(slotName(m))}${gShow(m.grp) ? '｜' + m.grp + '組' : ''}｜${m.court ? m.court + 'コート' : 'コート未定'}${m.lock ? '｜<b>' + (m.lockWhy === 'ref' ? '審判入力' : '入力止め') + '</b>' : ''}</small><br>${teams}　${sc}${m.res && m.res.by ? ` <small>（${m.res.by === 'staff' ? '本部' : esc(tn(m.res.by))}${m.rat ? ' ' + fmtTime(m.rat) : ''}）</small>` : ''}</span>`;
}

/* ===== いちばん上：いまの段階・何待ちか・次にやること ===== */
/* この部門の結果は公開済みで、いまの内容（順位・ミニゲームの王）と同じか。警告・再公開・「大会を終える」は、どれもこれで判断する */
function pubd(d) { return !!(A.final && A.final.pub && A.final[d]) && !awardNeeds(d).length && sj(A.final[d]) === sj(finalOf(d)) && sj(A.final.kings) === sj(miniKings(A.conf)); }
function renderStatus() {
  const c = A.conf, el = $('statusBox');
  if (c === undefined) { el.innerHTML = '<p class="note">読み込んでいます…</p>'; return; }
  if (!c) { el.innerHTML = `<p class="big">当日の準備がまだです</p><p>当日ページの段階・時刻・ミニゲームを、初めの値で作ります（当日ページは「公開待ち」のまま）。</p><button type="button" class="btn main" id="setupBtn">当日の準備を始める</button>`; $('setupBtn').onclick = setupDay; return; }
  el.classList.toggle('slim', A.tab !== 'run'); // 「進行」以外では、いまの段階と次のボタンだけに縮めて、開いたタブの中身を上に出す
  const ph = { wait: '当日ページ：公開待ち', pair: '当日ページ：組み合わせ公開（結果入力はまだ）', live: '大会中（結果入力できます）', done: '大会終了' }[c.phase || 'wait'];
  let html = `<p class="big">${ph}</p>`;
  const has = DIVS2.filter((d) => teamsOf(d).length);
  /* 部門をまたぐ段階の切り替えは、ボタンを1つだけ出す（部門ごとに同じボタンを並べない） */
  const both = (t, b) => `<div class="nx all"><p><b>次にやること：${t[0]}</b><br>${t[1]}</p>${b}</div>`;
  if (has.length) {
    if (c.phase === 'wait') html += both(['当日ページを公開する', '参加者に組・コート・時刻が見えます。結果入力はまだ開きません。'], btn('phase', '', '当日ページを公開する', 'pair'));
    if (c.phase === 'pair') html += both(['大会当日の朝、大会を始める', '結果入力が開きます。受付は先に始めてかまいません。'], btn('phase', '', '大会を始める（結果入力を開く）', 'live') + go('recv', '受付を開く'));
    if (c.phase === 'live' && has.every(pubd)) html += both(['大会を終える', '全部の部門の結果を公開しました。終えると結果入力が閉じます。見るのはそのままです。'], btn('phase', '', '大会を終える', 'done'));
    if (c.phase === 'done') html += `<div class="nx all"><p>結果は参加者の画面に出ています。続けて、Excelの控えと請求の確認ができます。</p>${go('data', 'データ表を開く')}${btn('phase', '', '大会中に戻す', 'live', 'sub')}</div>`;
  }
  DIVS2.forEach((div) => {
    const s = stageOf(div);
    if (A.final && A.final.pub && A.final[div] && !pubd(div)) {
      html += `<p class="warn">${SHORT[div]}の公開済み結果と現在の内容が違います。参加者には前の結果が表示されています。確認して再公開してください。</p>`;
    }
    html += `<div class="nx"><p><b class="dv ${div}">${SHORT[div]}</b></p><ol class="stg">${STAGES.map((x, i) => `<li class="${i === s ? 'on' : i < s ? 'done' : ''}">${x}</li>`).join('')}</ol>${nextHTML(div, s)}</div>`;
  });
  if (has.length && ['wait', 'pair'].includes(c.phase || 'wait')) ensureEnts(); // 大会の前は、エントリーの変化に気づけるよう一覧を読む
  const dr = entDrift(); if (dr) html = `<p class="warn">${dr.left.length ? soloLeftHTML(dr.left) + '<br>' : ''}${dr.gone.length || dr.add.length ? '<b>組み合わせを作ったあとに、エントリーが変わっています。</b>' : ''}${dr.gone.length ? '<br>組み合わせに残っている、取り消し・組み直しのチーム：' + dr.gone.map(esc).join('、') : ''}${dr.add.length ? '<br>組み合わせに入っていないチーム：' + dr.add.map(esc).join('、') : ''}<br>「準備」で${dr.left.length ? 'チームに入れて' : ''}、組み合わせを作り直して公開してください（当日の急な欠席なら、このままで受付の「大会欠席」になります）。</p>${go('prep', '「準備」を開く')}` + html;
  if (A.boardErr) html = '<p class="warn">参加者の「試合」タブのまとめを書けていません（電波）。1分ごとにやり直します。</p>' + html;
  if ((A.conflicts || []).length) html = `<p class="warn">前の試合の結果を直したので勝ち上がりが変わりましたが、次の試合にもう結果が入っています：${A.conflicts.map((id) => { const m = A.ms.find((x) => x.id === id); return m ? esc(SHORT[m.div] + ' ' + slotName(m)) + ` <button type="button" class="lnk" data-edit="${esc(id)}">確かめる</button>` : ''; }).join('、')}。どちらが正しいか確かめ、次の試合の結果を消すと、勝ち上がりが入り直します。</p>` + html;
  el.innerHTML = html;
  el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => ACT[b.dataset.act](b.dataset.div, b.dataset.arg, b); });
  el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { A.tab = b.dataset.go; if (b.dataset.div) A.fRes.div = b.dataset.div; paint(true); window.scrollTo({ top: $('pane').offsetTop - 10 }); }; });
  el.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openEdit(b.dataset.edit); });
}
const btn = (act, div, label, arg, cls) => `<button type="button" class="btn ${cls || 'main'}" data-act="${act}" data-div="${div}" ${arg ? `data-arg="${esc(arg)}"` : ''}>${label}</button>`;
const go = (tab, label, div) => `<button type="button" class="btn sub" data-go="${tab}" ${div ? `data-div="${div}"` : ''}>${label}</button>`;
function waitList(L, max) {
  if (!L.length) return '';
  return `<ul class="wl2">${L.slice(0, max || 12).map((m) => `<li>${esc(slotName(m))}｜${m.court ? m.court + 'コート' : ''}｜${(m.teams || []).map((t) => esc(tn(t))).join(' 対 ')} <button type="button" class="lnk" data-edit="${esc(m.id)}">代わりに入れる</button></li>`).join('')}${L.length > (max || 12) ? `<li>ほか${L.length - (max || 12)}試合（「試合・修正」で見られます）</li>` : ''}</ul>`;
}
function nextHTML(div, s) {
  const c = A.conf, now = serverNow();
  if (s === 0) return `<p>次にやること：個人エントリーのチームを組み、組み合わせ（予選の組とコート）を作ります。</p>${go('prep', '「準備」を開く')}`;
  if (c.phase === 'wait') return '<p>組み合わせはできています。</p>';
  if (c.phase === 'pair') {
    const r = teamsOf(div).filter((t) => recvAt(t.id)).length;
    return `<p>受付 ${r}／${teamsOf(div).length}</p>`;
  }
  if (c.phase === 'done') return '<p>大会は終わりました。</p>';
  const st = (c[div] || {}).stage;
  const { cur, next, m } = nowSlots(div, c, now);
  const tline = s === 6 ? '' : `<p class="tl">${cur ? `いま：${esc(cur.label)}（${ENG.hm(cur.start)}〜${ENG.hm(cur.end)}、終了まで${leftText(cur.end - m)}）` : ''}${next ? `　次：${esc(next.label)} ${ENG.hm(next.start)}から` : ''}</p>`;
  if (st !== 'main' && st !== 'done') {
    const pre = divMs(div, 'pre');
    const started = (k) => { const x = slotOfKey(div, k, c); return x && (x.started || m >= x.start); };
    const wait = pre.filter((x) => !x.res && !x.none && started(x.slot));
    const unRecv = teamsOf(div).filter((t) => !recvAt(t.id));
    let h = tline;
    if (s === 2) h += `<p>受付 ${teamsOf(div).length - unRecv.length}／${teamsOf(div).length}${unRecv.length ? '（まだ：' + unRecv.slice(0, 8).map((t) => esc(t.name)).join('、') + (unRecv.length > 8 ? ' ほか' : '') + '）' : ''}</p>${go('recv', '受付を開く')}`;
    if (s === 4) {
      const tb = tablesOf(div), pend = Object.values(tb).flatMap((t) => t.pend);
      h += `<p><b>予選の全試合が入りました。</b>${pend.length ? `<span class="dt">同点の決着待ちが${pend.length}か所あります（${pend.map((p) => gl(p.grp) + ' ' + p.ids.map((i) => esc(tn(i))).join('・')).join('／')}）。決着がまだでも、仮の順番で本戦を出せます（1回戦の入力は決着まで止めます）。</span>` : ''}<b>次にやること：予選を確定して本戦を出す</b>（参加者の画面にトーナメント表が出ます）。</p>${btn('confirm', div, '予選を確定して本戦を出す')} ${pend.length ? go('rank', '決着を入れる') : ''}`;
      return h;
    }
    const curKey = cur && /^p\d$/.test(cur.key) ? cur.key : null;
    if (wait.length) h += `<p><b>結果待ち ${wait.length}試合</b></p>${waitList(wait)}`;
    if (curKey) h += btn('endSlot', div, esc(cur.label) + 'を終える', curKey, 'sub') + '<p class="note">終えると、この回の開始までに受付していないチームの試合を、遅刻（遅れる連絡あり）なら相手の50-0の勝ち、連絡がなければ「試合なし」にします。結果待ちはそのまま残ります。</p>';
    if (next && !next.started && /^p\d$/.test(next.key)) h += btn('startNow', div, esc(next.label) + 'を今から始める', next.key, cur && wait.length ? 'sub' : 'main');
    return h;
  }
  /* 本戦 */
  const br = divMs(div).filter((x) => x.st !== 'pre');
  const lockTie = br.filter((x) => x.lock && x.lockWhy === 'tie');
  let h = tline;
  if (lockTie.length) {
    const tb = tablesOf(div), pend = Object.values(tb).flatMap((t) => t.pend).concat(ENG.overall(div, tb, A.ties).pend);
    h += pend.length ? `<p><b>同点の決着待ちのため、1回戦の入力を止めています</b>（${pend.length}か所）。決着を入れると表を直して開けます。</p>${go('rank', '決着を入れる')}` : `<p><b>決着がそろいました。次にやること：表を直して1回戦の入力を開く</b></p>${btn('fixBr', div, '表を直して1回戦を開く')}`;
  }
  const started = (x) => { const sl = slotOfKey(div, x.slot, c); return sl && (sl.started || m >= sl.start); };
  const wait = br.filter((x) => !x.bye && !x.lock && (x.teams || []).length >= 2 && !x.res && !x.none && started(x));
  const ties = br.filter((x) => x.res && ENG.outcome(x, rankOf).tie);
  const fin = br.find((x) => x.final);
  if (ties.length) h += `<p><b>勝ち負けの決着待ち（モルックアウト）</b></p><ul class="wl2">${ties.map((x) => `<li>${esc(slotName(x))}｜${x.teams.map((t) => esc(tn(t))).join('・')} <button type="button" class="lnk" data-edit="${esc(x.id)}">決着を入れる</button></li>`).join('')}</ul>`;
  if (wait.length) h += `<p><b>結果待ち ${wait.length}試合</b></p>${waitList(wait)}`;
  if (fin && (fin.teams || []).length >= 2 && !fin.res) h += `<p>決勝は審判が結果を入れます。</p><button type="button" class="btn sub" data-edit="${esc(fin.id)}">決勝の結果を入れる（審判）</button>`;
  if (s === 6) {
    const need = awardNeeds(div);
    h += need.length ? `<p><b>表彰の前に：</b>${need.join('、')}</p>${go('rank', '「順位・決着」で入れる')}` : pubd(div) ? '<p><b>結果を公開しました。</b></p>' : `<p><b>次にやること：結果を公開する</b>（参加者の画面にこの部門の順位とミニゲームの王が出ます）。</p>${btn('pubFinal', div, SHORT[div] + 'の結果を公開する')}`;
  }
  if (next && !next.started && s !== 6 && next.key !== 'aw') h += btn('startNow', div, esc(next.label) + 'を今から始める', next.key, 'sub');
  return h;
}

/* ===== ボタンの働き ===== */
const ACT = {
  phase: (div, p) => setPhase(p),
  endSlot: (div, key) => endSlot(div, key),
  startNow: (div, key) => startNow(div, key),
  confirm: (div) => confirmPre(div, false),
  fixBr: (div) => confirmPre(div, true),
  pubFinal: (div) => pubFinal(div)
};
async function updConf(fn, label) {
  return run(label, () => B.tx(async (t) => { const c = (await t.get(P('dconf', 'main'))) || {}; const n = clean(c); delete n.id; fn(n); t.set(P('dconf', 'main'), n); }));
}
/* 時刻の操作：変える前と後の時刻（sch）を、運営だけが読む dstaff/tundo に積む（参加者が読む dconf/main は軽いまま）。
   「元に戻す」は、いちばん新しい操作のあとに時刻が変わっていない（ほかの運営・回を終える などが入っていない）ときだけ戻す */
const TUNDO_MAX = 10;
async function updTime(fn, label) {
  let what = ''; const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 10); /* 操作ごとの印（端末が違っても重ならない） */
  return run(() => (typeof label === 'function' ? label() : label), () => B.tx(async (t) => {
    const c = (await t.get(P('dconf', 'main'))) || {}, u = (await t.get(P('dstaff', 'tundo'))) || {};
    const n = clean(c); delete n.id; const before = JSON.parse(JSON.stringify(n.sch || {}));
    fn(n);
    what = typeof label === 'function' ? label() : label;
    const st = (u.st || []).concat([{ b: before, ah: sj(n.sch || {}), t: what, at: Date.now(), id }]).slice(-TUNDO_MAX);
    t.set(P('dconf', 'main'), n); t.set(P('dstaff', 'tundo'), { st });
  }));
}
/* いま戻せる操作（いちばん新しい操作のあとの時刻が今と同じ） */
function undoTop() { const st = A.tundo || [], top = st[st.length - 1]; return top && top.id && A.conf && top.ah === sj(A.conf.sch || {}) ? top : null; } /* 印のない古い履歴は戻さない */
function undoTime() {
  const top = undoTop(); if (!top) { toast('戻せる操作がありません', true); return; }
  let did = '';
  run(() => '元に戻しました：' + did, () => B.tx(async (t) => {
    const c = (await t.get(P('dconf', 'main'))) || {}, u = (await t.get(P('dstaff', 'tundo'))) || {};
    const st = (u.st || []).slice(), x = st[st.length - 1];
    if (!x || !x.id || x.id !== top.id) throw new Error('ほかの運営が時刻を変えました。画面を見直してください');
    if (x.ah !== sj(c.sch || {})) throw new Error('そのあとで時刻が変わっている（回を終えた・ほかの運営が変えた など）ので、元に戻せません');
    const n = clean(c); delete n.id; n.sch = x.b; n.timeAt = Date.now(); st.pop(); did = x.t;
    t.set(P('dconf', 'main'), n); t.set(P('dstaff', 'tundo'), { st });
  }));
}
function undoHTML() {
  const top = undoTop();
  return `<div class="undo"><div class="ub"><button type="button" class="btn sub" id="tUndo" ${top ? '' : 'disabled'}>1つ前に戻す</button><button type="button" class="btn sub" id="tReset">はじめの予定に戻す</button></div><span>${top ? '直前：' + esc(top.t) : '戻せる操作はありません'}</span></div>`;
}
/* はじめの予定に戻す：大会要項（レギュレーション発表時）の時間配分に戻す。
   まだ始まっていない回の長さ・入れ替え・固定を消す。始まった回・終わった回の時刻と記録はそのまま（全体がずれるため） */
function resetPlan() {
  confirmBox('はじめの予定に戻す', 'まだ始まっていない回の長さ・入れ替え・昼休み・固定を、<b>大会要項の時間配分</b>に戻します。<br>始まった回・終わった回の時刻はそのまま残し、そのあとに続けて並べ直します。<br>戻したあとでも「1つ前に戻す」で取り消せます。', () => updTime((n) => {
    freezePast(n, 'ex', null); freezePast(n, 'bg', null);
    const c2 = JSON.parse(JSON.stringify(n)), now = (serverNow() - dayStartOf(c2)) / 60000;
    n.sch = n.sch || {};
    DIVS2.forEach((div) => {
      const st = slotStates(div, c2, now);
      slotsOf(div, c2).forEach((x) => {
        if (st[x.key] !== '') return; /* 始まった回（記録・みなし）は変えない */
        ['gap', 'dur', 'fix'].forEach((f) => { if (n.sch[f]) delete n.sch[f][x.full]; });
        if (x.full === 'ex.sf' && n.sfShort) { n.sch.dur = n.sch.dur || {}; n.sch.dur[x.full] = 35; } /* 準決勝を短縮しているときは35分のまま */
      });
    });
    n.timeAt = Date.now();
  }, 'はじめの予定に戻した'), '戻す');
}
async function setupDay() {
  await run('当日の準備を作りました', () => B.tx(async (t) => {
    if (await t.get(P('dconf', 'main'))) return;
    t.set(P('dconf', 'main'), { phase: 'wait', ex: { stage: 'none' }, bg: { stage: 'none' }, sheet: true, mini: MINI0, sch: {}, court: {}, day: BOX === 'live' ? DAY_LIVE : dayStartOf(null), courtsSet: 42 });
  }));
}
function setPhase(p) {
  const txt = { wait: '当日ページを「公開待ち」に戻します（参加者は組み合わせを見られなくなります）。', pair: '当日ページを公開します。参加者に組・コート・時刻が見えます（結果入力はまだ）。', live: '結果入力を開きます。参加者がPINで結果を入れられるようになります。', done: '大会を終えます。結果入力を閉じます（見るのはそのまま）。' }[p];
  confirmBox('当日ページの段階', txt, async () => { if (await updConf((c) => { c.phase = p; }, '切り替えました')) log('段階を' + p + 'に'); });
}
/* 回を終える：開始時刻までに受付していないチームの試合を、遅刻なら相手の勝ち、欠場なら「試合なし」に */
function endSlot(div, key) {
  const c = A.conf, sl = slotOfKey(div, key, c), startMs = sl.started ? c.sch.act[div + '.' + key].s : msOf(c, sl.start), lk = !!ENG.linkOf(div, key);
  const L = divMs(div, 'pre').filter((m) => m.slot === key && !m.res && !m.none);
  const ab = L.map((m) => absOf(m, A.recv, A.late || {}, A.nx || {}, startMs)).filter(Boolean), abL = ab.filter((x) => x.late), abN = ab.filter((x) => !x.late);
  const abT = (x) => esc(x.m.court + 'コート ' + x.m.teams.map(tn).join(' 対 ') + '（' + (x.late ? '遅刻：' : '欠場：') + x.abs.map(tn).join('・') + '）');
  const withRes = divMs(div, 'pre').filter((m) => m.slot === key && m.res && !m.none && m.teams.some((t) => !recvAt(t) || recvAt(t) > startMs));
  confirmBox(sl.label + 'を終える', `${abL.length ? `<b>遅刻：待っていたチームの勝ち（50-0を2セット）</b>にする${abL.length}試合：<br>${abL.map(abT).join('<br>')}<br>` : ''}${abN.length ? `<b>欠場：「試合なし」</b>にする${abN.length}試合：<br>${abN.map(abT).join('<br>')}<br>遅れる連絡があったチームは、先に「受付」で「遅れる連絡」を押してください。` : ab.length ? '' : '遅刻・欠場の試合はありません。'}${withRes.length ? `<br><b>受付していないチームの試合に、結果が入っているものがあります（そのまま残します。どうするか本部で決めてください）：</b><br>${withRes.map((m) => esc(m.court + 'コート ' + m.teams.map(tn).join(' 対 '))).join('<br>')}` : ''}<br>終わった時刻を記録し、あとの時刻を計算し直します。`, async () => {
    let done = [], changed = false;
    const shown = sj(ab.map((x) => [x.m.id, x.abs, x.late]).concat(withRes.map((m) => m.id)));
    const ok = await run('', () => B.tx(async (t) => {
      const rd = (await t.get(P('dstaff', 'recv'))) || {}, rv = rd.t || {}, lt = rd.l || {}, nx = Object.assign({}, rd.n || {});
      const cur = []; for (const m of divMs(div, 'pre').filter((x) => x.slot === key)) cur.push(decM(Object.assign((await t.get(P('dm', m.id))) || {}, { id: m.id })));
      const c0 = (await t.get(P('dconf', 'main'))) || {};
      const a1 = ((c0.sch || {}).act || {})[div + '.' + key] || {}, a0 = lk && a1.inf ? {} : a1; /* つながった回の「みなし」は記録なしと同じ */
      if (a0.e) { changed = 'ended'; return; }
      if (c0.phase !== 'live' || ['main', 'done'].includes((c0[div] || {}).stage)) { changed = 'stage'; return; }
      if ((a0.s || 0) !== (sl.started ? startMs : 0)) { changed = true; return; }
      const nAb = cur.filter((d) => !d.res && !d.none).map((d) => absOf(d, rv, lt, nx, startMs)).filter(Boolean);
      const nRes = cur.filter((d) => d.res && !d.none && (d.teams || []).some((x) => !rv[x] || rv[x] > startMs));
      changed = sj(nAb.map((x) => [x.m.id, x.abs, x.late]).concat(nRes.map((m) => m.id))) !== shown;
      if (changed) return;
      done = [];
      nAb.forEach((x) => {
        if (x.late) { const k = x.m.teams.indexOf(x.abs[0]), one = k === 0 ? [0, 50] : [50, 0]; t.update(P('dm', x.m.id), { res: encRes({ s: [one, one.slice()], by: 'staff', teams: x.m.teams.slice(), n: randKey(12), late: x.abs[0] }), rat: TS, uat: TS }); }
        else t.update(P('dm', x.m.id), { none: true, abs: x.abs, uat: TS });
        done.push(x.m.id);
      });
      /* 10:15を過ぎて、連絡も受付もないチームは、ここで大会欠席に決める（あとから来ても出られない） */
      if (pastLimit()) { let add = false; nAb.forEach((x) => x.abs.forEach((i) => { if (!rv[i] && !lt[i] && !nx[i]) { nx[i] = serverNow(); add = true; } })); if (add) t.set(P('dstaff', 'recv'), { t: rv, l: lt, n: nx, p: rd.p || {} }); }
      const n = clean(c0); delete n.id; n.sch = n.sch || {}; n.sch.act = n.sch.act || {}; const k = div + '.' + key;
      n.sch.act[k] = { s: a0.s || startMs, e: Date.now() };
      /* 「時間が変わりました」は、このあとの回の始まりが1分以上動いたときだけ出す（予定どおりに終えたのに出ると、参加者が時刻を探し直す） */
      const was = {}; DIVS2.forEach((d) => slotsOf(d, c0).forEach((x) => { if (!x.started && x.start > (Date.now() - dayStartOf(c0)) / 60000) was[x.full] = x.start; })); // まだ始まっていない回だけ
      if (DIVS2.some((d) => slotsOf(d, n).some((x) => x.full !== k && x.full in was && Math.abs(x.start - was[x.full]) >= 1))) n.timeAt = Date.now();
      t.set(P('dconf', 'main'), n); t.set(P('dstaff', 'tundo'), { st: [] }); /* 「回を終える」より前の時刻の操作は、元に戻せなくする */
    }));
    if (ok && changed === 'ended') { toast('この回は、ほかの運営がもう終えています', true); return; }
    if (ok && changed === 'stage') { toast('大会の段階が変わったので、この回を終える操作はやめました', true); return; }
    if (ok && changed) { toast('確認のあとに受付・結果・開始の時刻が変わりました。今の内容で確かめ直してください', true); endSlot(div, key); return; }
    if (ok) { toast('終えました'); log('回を終える', { div, key, none: done }); }
  });
}
function startNow(div, key) {
  const sl = slotOfKey(div, key, A.conf);
  const prev = slotsOf(div, A.conf).filter((s) => s.end <= sl.start && !s.ended && s.started);
  /* 確認を開いた時点の記録（この回と、一緒に終える前の回）。保存のときに読み直して違えば止める（ほかの運営の記録を消さない） */
  const seen = (c) => sj([div + '.' + key].concat(prev.map((p) => p.full)).map((k) => (((c.sch || {}).act || {})[k] || null)));
  const seen0 = seen(A.conf), day0 = A.conf.day, sfWarn = div === 'ex' && key === 'sf' && !A.conf.sfShort && sfLate(A.conf) > 20;
  confirmBox(sl.label + 'を今から始める', `開始を今（${fmtTime(serverNow())}）にして、あとの回もそろえて動かします（固定した時刻はそのまま）。参加者の画面に新しい時刻が出ます。${prev.length ? '<br><b>前の回がまだ「終える」になっていません。前の回も今の時刻で終えたことにします。</b>' : ''}${sfWarn ? '<br><b>予定より20分を超えて遅れています。短縮するときは、始める前に「時間」のタブで準決勝を2先・35分にして、放送で伝えます。</b>' : ''}`, () => updTime((n) => {
    if (n.day !== day0) throw new Error('確認のあとに大会日が変わりました。画面を見直してください');
    if (seen(n) !== seen0) throw new Error('確認のあとに、ほかの運営がこの回の記録を変えました。画面を見直してください');
    if (div === 'ex' && key === 'sf' && !sfWarn && !n.sfShort && sfLate(n) > 20) throw new Error('準決勝の遅れが20分を超えました。短縮するか決めてから、もう一度押してください');
    n.sch = n.sch || {}; n.sch.act = n.sch.act || {}; const now = serverNow();
    prev.forEach((p) => { const k = p.full, o = n.sch.act[k] || {}; if (o.e && !o.inf) return; n.sch.act[k] = { s: o.s && !(o.inf && p.link) ? o.s : msOf(A.conf, p.start), e: now }; }); /* 本当の終わりがあればそのまま。書くときは「みなし」の印を残さない */
    n.sch.act[div + '.' + key] = { s: now };
    if (ENG.linkOf(div, key)) { n.sch.dur = n.sch.dur || {}; n.sch.dur[div + '.' + key] = Math.round(sl.plan != null ? sl.plan : sl.dur); } /* つながった回は、エキスパートの予定の長さで見込む（エキスパートが早く終えていても、その実際の長さは使わない） */
    n.timeAt = Date.now();
  }, `${SHORT[div]}の${sl.label}を始めた`));
}

/* ===== 予選の確定と本戦の表 ===== */
function courtsFor(div, list) {
  const PAT = { r2: [1, 3, 5, 7, 9, 11, 13, 15], qf: [1, 3, 5, 7], sf: [3, 9], fin: [1] };
  const base = div === 'ex' ? 1 : 31;
  const bySlot = {}; list.forEach((m) => { if (!m.bye) (bySlot[m.slot] = bySlot[m.slot] || []).push(m); });
  Object.keys(bySlot).forEach((sk) => {
    const L = bySlot[sk], top = L.filter((m) => m.st === 'top').sort((a, b) => a.k - b.k), low = L.filter((m) => m.st === 'low').sort((a, b) => a.k - b.k);
    const pat = div === 'ex' ? PAT[sk] : null;
    top.forEach((m, i) => { m.court = pat && top.length <= pat.length ? pat[i] : base + i; });
    let c = div === 'ex' ? Math.max(17, (top.length ? Math.max(...top.map((m) => m.court)) : 0) + 1) : base + top.length;
    if (div === 'ex' && !top.length) c = 17;
    if (div === 'bg' && !top.length) c = base;
    low.forEach((m) => { m.court = c++; });
  });
}
function confirmPre(div, fixOnly) {
  const tb = tablesOf(div), out = {};
  teamsOf(div).forEach((t) => { if (!recvAt(t.id) || nxOf(t.id)) out[t.id] = 1; });
  /* 受付がないのに、実際に試合をした結果がある（受付の押し忘れかもしれない） */
  const odd = Object.keys(out).filter((i) => divMs(div, 'pre').some((m) => m.res && !m.res.late && m.teams.includes(i)));
  Object.keys(tb).forEach((g) => { tb[g] = ENG.groupTable(div, g, teamsOf(div).filter((t) => t.grp === g).map((t) => t.id), divMs(div, 'pre').filter((m) => m.grp === g), A.ties, out, (id) => (T.byId[id] || {}).no || 0); });
  const ov = ENG.overall(div, tb, A.ties), q = ENG.qualify(div, ov, Object.keys(tb).length);
  const pend = Object.values(tb).flatMap((t) => t.pend).concat(ov.pend);
  const grpOf = (id) => (T.byId[id] || {}).grp;
  const old = divMs(div).filter((m) => m.st !== 'pre');
  if (old.some((m) => m.res && !m.bye)) { toast('本戦・下位にもう結果が入っているので、表を作り直せません。直したい試合は「試合・修正」で直してください', true); return; }
  const top = div === 'ex' ? ENG.buildTopEx(q.top, grpOf) : ENG.buildTopBg(q.top);
  const low = ENG.buildLow(div, q.low);
  const all = top.concat(low); courtsFor(div, all);
  all.forEach((m) => { m.br = div + '-' + m.st; m.res = null; m.none = false; if (m.ref) { m.lock = true; m.lockWhy = 'ref'; } if (pend.length && m.rnd === 1 && !m.ref) { m.lock = true; m.lockWhy = 'tie'; } });
  const ranks = {}; ov.rows.forEach((r) => { ranks[r.id] = r.orank; });
  const absent = Object.keys(out);
  const msg = `${fixOnly ? '決着を反映して、表を作り直します。' : '予選を確定して、本戦と下位トーナメントを作ります。'}<br>本戦 ${q.top.length}チーム・下位 ${q.low.length}チーム${absent.length ? `<br>大会欠席（受付なし）：${absent.map((i) => esc(tn(i))).join('、')}` : ''}${odd.length ? `<br><b>受付がないのに試合の結果があるチーム：${odd.map((i) => esc(tn(i))).join('、')}。受付の押し忘れなら、やめて先に「受付」のタブで直してください（大会欠席になっていれば、先に「欠席を取り消す」）（このままだと大会欠席になり、午後に出られません）。</b>` : ''}${pend.length ? `<br><b>同点の決着待ちが${pend.length}か所あるので、仮の順番で作り、1回戦の入力を止めます。</b>` : ''}`;
  /* 確認の窓を開いた時点の予選の結果と決着（実行のときに、これと同じかを確かめる） */
  const preSnap = sj(divMs(div, 'pre').map((m) => [m.id, m.res ? encRes(m.res) : null, !!m.none]));
  const tieSnap = sj((() => { const x = clean(A.ties || {}); delete x.id; return x; })());
  confirmBox(fixOnly ? '表を直す' : '予選を確定する', msg, async () => {
    /* 確認の窓を開いたあとに、予選の結果・決着が変わっていないか、本戦・下位に結果が入っていないかを、トランザクションの中で読み直して確かめる */
    let srvIds = [], mver0 = 0;
    try { mver0 = ((await within(B.get(P('dconf', 'main')), 15000)) || {}).mver || 0; srvIds = (await within(Promise.all([B.list(ROOT + '/dm', 'br', div + '-top'), B.list(ROOT + '/dm', 'br', div + '-low')]), 15000)).flat().map((m) => m.id); } catch (e) { toast(errText2(e), true); return; }
    const keep = new Set(all.map((m) => m.id)), touch = [...new Set(srvIds.concat(old.map((m) => m.id), all.map((m) => m.id)))];
    let why = '', c0m = null;
    const ok = await run('', () => B.tx(async (t) => {
      const pre = []; for (const m of divMs(div, 'pre')) { const d = await t.get(P('dm', m.id)); pre.push([m.id, d && d.res ? encRes(decRes(d.res)) : null, !!(d && d.none)]); }
      const cur = []; for (const id of touch) cur.push([id, await t.get(P('dm', id))]);
      const ti2 = clean((await t.get(P('dconf', 'ties'))) || {}); delete ti2.id;
      const tm = (await t.get(P('dconf', 'teams'))) || { rows: [] };
      c0m = await t.get(P('dconf', 'main'));
      if (((c0m || {}).mver || 0) !== mver0) { why = 'ほかの運営が、同時に組み合わせや本戦を作りました'; return; }
      const rd2 = (await t.get(P('dstaff', 'recv'))) || {}, rv = rd2.t || {}, nx2 = rd2.n || {};
      const out2 = tm.rows.filter((x) => x.div === div && (!rv[x.id] || nx2[x.id])).map((x) => x.id).sort();
      if (why) return;
      why = sj(pre) !== preSnap ? '予選の結果が、確認のあとに変わりました' : sj(ti2) !== tieSnap ? '決着が、確認のあとに変わりました' : sj(out2) !== sj(Object.keys(out).sort()) ? '受付が、確認のあとに変わりました' : cur.some(([, d]) => d && d.res && !d.bye) ? '本戦・下位に結果が入りました' : '';
      if (why) return;
      cur.forEach(([id, d]) => { if (d && !keep.has(id)) { t.delete(P('dm', id)); t.delete(P('dproof', id)); } });
      all.forEach((m) => { const d = clean(m); delete d.id; d.res = null; d.uat = TS; t.set(P('dm', m.id), d); t.delete(P('dproof', m.id)); });
      const rows = clean(tm.rows).map((x) => (x.div === div ? Object.assign(x, { orank: ranks[x.id] || 0, out: !!out[x.id] }) : x));
      t.set(P('dconf', 'teams'), { rows, at: Date.now() });
      const mv = ((await Promise.resolve(c0m)) || {}).mver || 0;
      t.update(P('dconf', 'main'), { mver: mv + 1, ...(div === 'ex' && c0m && c0m.sfShort ? (() => { const sch = JSON.parse(JSON.stringify(c0m.sch || {})); if (sch.dur) delete sch.dur['ex.sf']; return { sfShort: false, sch }; })() : {}), [div]: { stage: 'main', top: q.top, wait: pend.length ? '本部で同点の決着（モルックアウト）を待っています。本戦1回戦は、決着がついてから入力できます。' : '' } });
    }));
    if (ok && why) { toast(why + '。今の内容で確かめ直してください', true); return; }
    if (ok) { toast(fixOnly ? '表を直しました' : '本戦を出しました'); log(fixOnly ? '表を直す' : '予選確定', { div, top: q.top.length, low: q.low.length, pend: pend.length }); }
  });
}
/* ===== 自動の仕事（運営画面が開いている間）：勝ち上がりの反映・試合一覧のまとめ ===== */
let autoT = null, boardSig = {};
function schedAuto() { clearTimeout(autoT); autoT = setTimeout(autoWork, Number(window.__AUTO_WAIT || 2500)); }
async function autoWork() {
  if (!A.staff || !A.teams) return;
  const br = A.ms.filter((m) => m.st !== 'pre');
  /* 前の試合を直して勝者が変わった・決まらなくなったのに、次の試合にもう結果が入っているもの（自動では直さない。本部に知らせる） */
  const cf = ENG.conflicts(br, rankOf);
  if (JSON.stringify(cf) !== JSON.stringify(A.conflicts || [])) { A.conflicts = cf; paint(); }
  /* 勝ち上がり：手元の内容で変わるものがあるときだけ、トランザクションで全部の本戦・下位を読み直し、新しい内容から計算して書く */
  if (br.length && Object.keys(ENG.advance(br, rankOf)).length) {
    try {
      await B.tx(async (t) => {
        const fresh = []; for (const m of br) { const d = await t.get(P('dm', m.id)); if (d) fresh.push(decM(Object.assign(d, { id: m.id }))); }
        const ch = ENG.advance(fresh, rankOf);
        Object.keys(ch).forEach((id) => t.update(P('dm', id), { teams: ch[id], uat: TS }));
      });
    } catch (e) {}
  }
  /* 試合一覧のまとめ（参加者が「試合」タブで読む）。保存の形に戻してから書く */
  let bad = false;
  for (const div of DIVS2) {
    const L = divMs(div).map((m) => { const x = clean(m); if (x.res) x.res = encRes(x.res); return x; }).sort((a, b) => a.id.localeCompare(b.id));
    const sig = sj(L), ver = Math.max(0, ...L.map((m) => Math.max(m.rat || 0, m.uat || 0)));
    if (boardSig[div] === sig) continue;
    try {
      let skip = false;
      await B.tx(async (t) => {
        const cur = await t.get(P('dconf', 'board_' + div));
        if (cur && (sj(cur.ms) === sig || (cur.ver || 0) > ver)) { skip = true; return; } // 同じ、またはもっと新しいまとめがある
        t.set(P('dconf', 'board_' + div), { ms: L, ver, at: Date.now() });
      });
      boardSig[div] = sig; if (skip) schedAuto();
    } catch (e) { bad = true; }
  }
  if (bad !== !!A.boardErr) { A.boardErr = bad; paint(); }
}
function nextIdsOf(m) {
  if (m.st === 'top') return m.div === 'ex' ? ['ex-t-' + (m.rnd + 1) + '-' + Math.ceil(m.k / 2)] : m.rnd === 1 ? ['bg-t-2-1'] : [];
  if (m.st === 'low') return Array.from({ length: 12 }, (_, j) => m.div + '-l-' + (m.rnd + 1) + '-' + (j + 1));
  return [];
}
/* ===== 確認の窓（ブラウザのダイアログは使わない） ===== */
function confirmBox(title, html, ok, okLabel) {
  const S = $('ovS'); $('ov').hidden = false;
  S.innerHTML = `<h2>${esc(title)}</h2><p>${html}</p><div class="row"><button type="button" class="btn sub" id="cNo">やめる</button><button type="button" class="btn main" id="cOk">${okLabel || '実行する'}</button></div>`;
  $('cNo').onclick = closeOv; $('cOk').onclick = async () => { $('cOk').disabled = true; closeOv(); await ok(); };
}
function closeOv() { $('ov').hidden = true; $('ovS').innerHTML = ''; paint(); }

/* ===== 進行 ===== */
function paneRun() {
  const el = $('pane'), c = A.conf;
  if (!c) { el.innerHTML = ''; return; }
  const live = A.ms.filter((m) => !m.res && !m.none && !m.bye && (m.teams || []).length >= 2);
  el.innerHTML = `<h2 class="bar">コートの使い方</h2><p class="note">いまと次の回で、どのコートを使うか（赤：エキスパート、青：ビギナー、黄：ミニゲーム）。番号は九十九折り（南の行が1〜14）。</p>${courtMap()}
    <h2 class="bar">共有するもの</h2><p>参加者の当日ページ：<code>${esc(dayUrl())}</code></p><div class="row"><button type="button" class="btn sub" id="cpUrl">URLをコピー</button></div>
    <p class="note">未入力の試合は ${live.length} 試合。直すときは「試合・修正」。</p>`;
  $('cpUrl').onclick = () => copy(dayUrl());
}
function dayUrl() { return location.origin + location.pathname.replace(/admin\/?(index\.html)?$/, '') + (BOX === 'test' ? '?box=test' : ''); }
function courtMap() {
  const c = A.conf, now = serverNow();
  const used = {};
  DIVS2.forEach((div) => {
    const { cur, next } = nowSlots(div, c, now), keys = [cur && cur.key, next && next.key].filter(Boolean);
    A.ms.filter((m) => m.div === div && keys.includes(m.slot) && m.court && !m.bye).forEach((m) => { used[m.court] = div; });
  });
  ['29', '30'].forEach((x) => { if ((c.mini || []).some((g) => g.st === 'call' || g.st === 'run')) used[x] = 'mg'; });
  return courtHTML(c, used);
}
function copy(t) { if (navigator.clipboard) navigator.clipboard.writeText(t).then(() => toast('コピーしました'), () => toast('コピーできませんでした。長押しで選んでください', true)); }

/* ===== 受付 ===== */
function paneRecv() {
  const el = $('pane'); const q = (A.rq || '').toLowerCase();
  if (!A.teams) { el.innerHTML = '<p class="note">組み合わせを作ると、ここに参加チームが並びます。</p>'; return; }
  const kana = (t) => { const e = A.ents.find((x) => x.key === t.id); return (e && e.kana) || ((A.solo && (A.solo.teams || []).find((s) => s.id === t.id)) || {}).kana || t.name; };
  const list = (div) => teamsOf(div).filter((t) => !q || t.name.toLowerCase().includes(q) || kana(t).includes(q) || peopleOf(t.id).some((n) => n.toLowerCase().replace(/[ 　]/g, '').includes(q.replace(/[ 　]/g, '')))).sort((a, b) => kana(a).localeCompare(kana(b), 'ja'));
  const filt = A.rOnly ? (t) => !recvAt(t.id) : () => true;
  el.innerHTML = `<label class="fl">さがす（チーム名・ふりがな・人の名前。両方の部門から）<input id="rq" value="${esc(A.rq || '')}" autocomplete="off"></label><label class="ck"><input type="checkbox" id="rOnly" ${A.rOnly ? 'checked' : ''}> まだ受付していないチームだけ</label>
    ${DIVS2.map((div) => { const all = teamsOf(div), n = all.filter((t) => recvAt(t.id)).length; return `<h2 class="bar">${SHORT[div]}　受付 ${n}／${all.length}</h2><p class="note">参加費（1チーム3,000円。個人で組んだチームは1人1,000円ずつ、全員分）を受け取ったら押します。「招待・参加費なし」のチームからは受け取りません。押し間違えたら、もう一度押すと取り消せます。「遅れる」と連絡があったチームは「遅れる連絡」を押します（間に合わなかった予選は、相手の50-0の勝ち）。10:15までに連絡も受付もないチームは大会欠席です。</p>${list(div).filter(filt).map((t) => recvRow(t)).join('') || '<p class="note">いません</p>'}`; }).join('')}`;
  $('rq').oninput = (e) => { A.rq = e.target.value; clearTimeout(A.rqT); A.rqT = setTimeout(() => { paint(true); const x = $('rq'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 250); };
  $('rOnly').onchange = (e) => { A.rOnly = e.target.checked; paint(true); };
  el.querySelectorAll('[data-rv]').forEach((b) => { b.onclick = () => toggleRecv(b.dataset.rv); });
  el.querySelectorAll('[data-nx]').forEach((b) => { b.onclick = () => { const id = b.dataset.nx, seen = seenNow(id); confirmBox('大会欠席を取り消す', `<b>${esc(tn(id))}</b> が、10:15までに連絡していたと分かったときだけ押します。「遅れる連絡あり」に直します。もう終わった回の「試合なし」はそのままです。`, () => setRecv(id, (x) => { delete x.n[id]; x.l[id] = serverNow(); }, '大会欠席を取り消しました', seen)); }; });
  el.querySelectorAll('[data-lt]').forEach((b) => { b.onclick = () => toggleLate(b.dataset.lt); });
  el.querySelectorAll('[data-rp]').forEach((b) => { b.onclick = () => { const x = entrants().find((y) => y.id === b.dataset.rp); if (x) b.outerHTML = '<b> PIN ' + esc(x.pin) + ' </b>'; else toast('PINが見つかりません。「準備」のPINの一覧を見てください', true); }; });
  el.querySelectorAll('[data-rn]').forEach((b) => { b.onclick = () => renameTeam(b.dataset.rn); });
}
/* チームの人の名前（受付で、個人エントリーの人がチーム名を覚えていなくても見つけられるように） */
const soloOf = (id) => ((A.solo && A.solo.teams) || []).find((x) => x.id === id);
function peopleOf(id) {
  const e = A.ents.find((x) => x.key === id); if (e) return [e.rep, e.m1, e.m2, e.m3, e.m4].filter(Boolean);
  const s = soloOf(id); return s ? s.members.map((k) => A.ents.find((x) => x.key === k)).filter((x) => x && x.status !== 'cancel').map((x) => x.rep) : [];
}
function phonesOf(id) {
  const e = A.ents.find((x) => x.key === id); if (e) return [e.phone];
  const s = A.solo && (A.solo.teams || []).find((x) => x.id === id); return s ? s.members.map((k) => (A.ents.find((x) => x.key === k) || {}).phone).filter(Boolean) : [];
}
function recvRow(t) {
  const at = recvAt(t.id), ph = phonesOf(t.id)[0], solo = soloOf(t.id);
  return `<div class="rx ${at ? 'ok' : ''}"><span class="nm">${esc(t.name)}<small>${gShow(t.grp) ? t.grp + '組' : ''}${invOf(t.id) ? ' <b class="chip inv">招待・参加費なし</b>' : ''}${nxOf(t.id) ? '　大会欠席' : ''}${at ? '　受付 ' + fmtTime(at) : ''}</small><br>${solo ? `<small class="ppl">${solo.members.map((k) => A.ents.find((x) => x.key === k)).filter((x) => x && x.status !== 'cancel').map((x) => `<a class="lnk" href="tel:${esc(x.phone)}">${esc(x.rep)}</a>`).join('・')}</small><br>` : ph ? `<a class="lnk" href="tel:${esc(ph)}">電話</a>` : ''}<button type="button" class="lnk" data-rp="${esc(t.id)}">PIN</button><button type="button" class="lnk" data-rn="${esc(t.id)}">名前</button>${nxOf(t.id) ? `<button type="button" class="lnk" data-nx="${esc(t.id)}">欠席を取り消す</button>` : at ? '' : `<button type="button" class="lnk ltb" aria-pressed="${lateOf(t.id)}" data-lt="${esc(t.id)}">${lateOf(t.id) ? '<b>遅れる連絡 ✓</b>' : '遅れる連絡'}</button>`}</span><button type="button" class="rbtn" data-rv="${esc(t.id)}" ${nxOf(t.id) ? 'disabled' : ''}>${nxOf(t.id) ? '出られません' : at ? '受付済み' : '受付する'}</button></div>`;
}
/* 受付の記録 dstaff/recv：t 受付した時刻、l 遅れる連絡、n 大会欠席、p 取り消した受付の元の時刻。
   画面で見ていた値と保存先の値が違えば（ほかの運営が先に押した）、書かずに止める。受付の時刻は、最初に押した時刻を守る */
const recvSeen = (r, id) => sj(['t', 'l', 'n', 'p'].map((k) => (r[k] || {})[id] || 0));
const seenNow = (id) => recvSeen({ t: A.recv, l: A.late, n: A.nx, p: A.prv }, id); // 確認の窓を開く前に取っておく（開いているあいだに届いた変更を、見たことにしない）
async function setRecv(id, fn, label, seen0) {
  const seen = seen0 || seenNow(id); let stale = false;
  const ok = await run('', () => B.tx(async (t) => {
    const x = (await t.get(P('dstaff', 'recv'))) || {}, r = { t: Object.assign({}, x.t || {}), l: Object.assign({}, x.l || {}), n: Object.assign({}, x.n || {}), p: Object.assign({}, x.p || {}) };
    stale = recvSeen(r, id) !== seen; if (stale) return;
    fn(r); t.set(P('dstaff', 'recv'), r);
  }));
  if (ok && stale) { toast(tn(id) + '：ほかの運営が先に押しています。いまの表示を確かめてください', true); return false; }
  if (ok) { toast(tn(id) + '：' + label); log('受付', { id, what: label }); }
  return ok;
}
function choose(title, html, opts) {
  const S = $('ovS'); $('ov').hidden = false;
  S.innerHTML = `<h2>${esc(title)}</h2><p>${html}</p><div class="row">${opts.map((o, i) => `<button type="button" class="btn ${i ? 'sub' : 'main'}" data-ch="${i}">${esc(o[0])}</button>`).join('')}<button type="button" class="btn sub" id="cNo">やめる</button></div>`;
  $('cNo').onclick = closeOv; S.querySelectorAll('[data-ch]').forEach((b) => { b.onclick = () => { closeOv(); opts[Number(b.dataset.ch)][1](); }; });
}
async function toggleRecv(id) {
  /* 締め切りの判断と記録には、ボタンを押した時刻を使う（通信の遅れで締め切りをまたがないように） */
  const at0 = serverNow(), past = pastLimit(at0), seen = seenNow(id), save = (fn, label) => setRecv(id, fn, label, seen);
  if (nxOf(id)) { toast('大会欠席に決まっています', true); return; }
  if (recvAt(id)) {
    const off = () => save((r) => { r.p[id] = r.t[id]; delete r.t[id]; }, '受付を取り消しました');
    if (!past) return off();
    return confirmBox('受付を取り消す', `<b>${esc(tn(id))}</b> の受付（${fmtTime(recvAt(id))}）を取り消します。`, off, '取り消す');
  }
  const now = (r) => { r.t[id] = at0; delete r.p[id]; }, old = (A.prv || {})[id];
  /* 取り消した受付の直しか、（10:15を過ぎていれば）連絡があったかを確かめる */
  if (old) return choose('受付する', `<b>${esc(tn(id))}</b> は、${fmtTime(old)} の受付を一度取り消しています。`, [['元の時刻（' + fmtTime(old) + '）に戻す', () => save((r) => { r.t[id] = r.p[id]; delete r.p[id]; }, '元の時刻の受付に戻しました')], ['いま来たので、今の時刻で受付する', () => late()]]);
  return late();
  function late() {
    if (!past || lateOf(id)) return save(now, invOf(id) ? '受付しました（招待・参加費なし）' : '受付しました');
    return choose('10:15を過ぎています', `<b>${esc(tn(id))}</b> から、10:15までに「遅れる」と連絡がありましたか？<br>連絡がなければ大会欠席で、今日の試合には出られません。`, [['連絡があった（受付する）', () => save((r) => { r.l[id] = at0; now(r); }, '遅れる連絡ありで受付しました')], ['連絡はなかった（大会欠席）', () => save((r) => { r.n[id] = at0; }, '大会欠席にしました')]]);
  }
}
async function toggleLate(id) {
  const at0 = serverNow(), on = !lateOf(id), seen = seenNow(id), go2 = () => setRecv(id, (r) => { if (on) r.l[id] = at0; else delete r.l[id]; }, on ? '遅れる連絡ありにしました' : '遅れる連絡を取り消しました', seen);
  if (!pastLimit(at0)) return go2();
  return confirmBox(on ? '遅れる連絡を記録する' : '遅れる連絡を取り消す', on ? `<b>${esc(tn(id))}</b> から、<b>10:15までに</b>「遅れる」と連絡があったときだけ押してください（10:15を過ぎてからの連絡は、大会欠席です）。` : `<b>${esc(tn(id))}</b> の「遅れる連絡」を取り消します。連絡がなかったあつかいになります。`, go2, on ? '10:15までに連絡があった' : '取り消す');
}
function renameTeam(id) {
  const S = $('ovS'); $('ov').hidden = false;
  S.innerHTML = `<h2>チーム名を直す</h2><label class="fl">チーム名<input id="rnI" value="${esc(tn(id))}"></label><div class="row"><button type="button" class="btn sub" id="cNo">やめる</button><button type="button" class="btn main" id="cOk">保存する</button></div>`;
  $('cNo').onclick = closeOv;
  $('cOk').onclick = async () => { const v = $('rnI').value.trim(); if (!v) return; closeOv(); const before = tn(id); if (await run('直しました', () => B.tx(async (t) => { const x = await t.get(P('dconf', 'teams')); const rows = x.rows.map((r) => (r.id === id ? Object.assign({}, r, { name: v }) : r)); t.set(P('dconf', 'teams'), { rows, at: Date.now() }); }))) log('チーム名', { id, before, after: v }); };
}

/* ===== 試合・修正：「何の何の試合が、結果がこう」を1行ずつ。押すとすぐ直せる ===== */
function paneRes() {
  const el = $('pane'), f = A.fRes;
  const slots = [...new Set(A.ms.filter((m) => !f.div || m.div === f.div).map((m) => m.div + '|' + m.slot))];
  let L = A.ms.filter((m) => !m.bye && (!f.div || m.div === f.div) && (!f.slot || m.div + '|' + m.slot === f.slot));
  if (f.st === 'todo') L = L.filter((m) => !m.res && !m.none && (m.teams || []).length >= 2);
  if (f.st === 'done') L = L.filter((m) => m.res || m.none);
  if (f.st === 'tie') L = L.filter((m) => m.res && ENG.outcome(m, rankOf).tie);
  if (f.q) { const q = f.q.toLowerCase(); L = L.filter((m) => String(m.court) === q || (m.teams || []).some((t) => tn(t).toLowerCase().includes(q))); }
  const st = (m) => { const s = slotOfKey(m.div, m.slot, A.conf); return s ? s.start : 0; };
  L.sort((a, b) => st(a) - st(b) || (a.court || 99) - (b.court || 99));
  el.innerHTML = `<div class="filters"><label>部門<select id="fd"><option value="">すべて</option><option value="ex" ${f.div === 'ex' ? 'selected' : ''}>エキスパート</option><option value="bg" ${f.div === 'bg' ? 'selected' : ''}>ビギナー</option></select></label>
    <label>状態<select id="fs"><option value="todo" ${f.st === 'todo' ? 'selected' : ''}>未入力</option><option value="done" ${f.st === 'done' ? 'selected' : ''}>入力済み</option><option value="tie" ${f.st === 'tie' ? 'selected' : ''}>決着待ち</option><option value="" ${!f.st ? 'selected' : ''}>すべて</option></select></label>
    <label>回<select id="fl"><option value="">すべて</option>${slots.map((s) => { const [d, k] = s.split('|'), x = slotOfKey(d, k, A.conf); return `<option value="${s}" ${f.slot === s ? 'selected' : ''}>${esc(SHORT[d].slice(0, 2) + ' ' + (x ? x.label : k))}</option>`; }).join('')}</select></label>
    <label class="grow">さがす（チーム名・コート番号）<input id="fq" value="${esc(f.q)}" autocomplete="off"></label></div>
    <p class="note">${L.length}試合。行の「直す」で、得点の入力・修正・取り消し・試合なし・棄権・決着ができます。</p>
    <ul class="ml2">${L.slice(0, 200).map((m) => `<li class="${!m.res && !m.none ? 'todo' : ''} ${m.res && ENG.outcome(m, rankOf).tie ? 'bad' : ''}">${mLine(m)}<button type="button" class="sbtn" data-edit="${esc(m.id)}">${m.res || m.none ? '直す' : '入れる'}</button></li>`).join('')}</ul>`;
  $('fd').onchange = (e) => { f.div = e.target.value; f.slot = ''; paint(true); };
  $('fs').onchange = (e) => { f.st = e.target.value; paint(true); };
  $('fl').onchange = (e) => { f.slot = e.target.value; paint(true); };
  $('fq').oninput = (e) => { f.q = e.target.value; clearTimeout(A.fqT); A.fqT = setTimeout(() => { paint(true); const x = $('fq'); x.focus(); x.setSelectionRange(x.value.length, x.value.length); }, 300); };
  el.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openEdit(b.dataset.edit); });
}
/* 試合を直す窓。開いた時点の結果（base）と保存の直前の結果を比べ、違えば止めて今の結果を見せる */
function openEdit(id) {
  const m = A.ms.find((x) => x.id === id); if (!m) return;
  A.forceSave = false;
  const snap = (x) => sj({ res: x.res ? encRes(decRes(x.res)) : null, none: !!x.none, teams: x.teams || [], court: x.court || 0, lock: !!x.lock });
  const base = snap(m);
  /* この試合の勝者が進む先（本戦は src、下位は同じ部門の次の回の全試合） */
  const nextIds = nextIdsOf(m);
  const nextHas = A.ms.filter((x) => nextIds.includes(x.id) && x.res);
  const mverOpen = (A.conf && A.conf.mver) || 0;
  const S = $('ovS'); $('ov').hidden = false;
  const oc = ENG.outcome(m, rankOf);
  S.innerHTML = `<p class="oh">${esc(SHORT[m.div])}｜${esc(slotName(m))}${gShow(m.grp) ? '｜' + m.grp + '組' : ''}</p><h2>${(m.teams || []).map((t) => esc(tn(t))).join(' 対 ') || '（相手未定）'}</h2>
    ${regHTML(m, false)}
    ${nextHas.length ? `<p class="warn">この試合の勝者が進んだ次の試合（${nextHas.map((x) => esc(slotName(x))).join('、')}）に、もう結果が入っています。勝者が変わる直しをしたら、次の試合の結果も確かめてください。</p>` : ''}
    ${m.none ? `<p class="warn">いまは「試合なし」（欠場：${(m.abs || []).map((t) => esc(tn(t))).join('・') || '―'}）です。</p>` : ''}
    ${(m.teams || []).length >= 2 ? `${gridHTML(m, m.res, true)}<p class="err" id="eE" hidden></p>` : '<p class="note">相手が決まっていません。</p>'}
    ${oc.tie || oc.tieLow ? `<div class="nx"><p><b>決着（モルックアウトなど）</b>：上から順に、チームを押してください。</p><div class="tord" id="tord">${(m.teams || []).map((t) => `<button type="button" data-t="${esc(t)}">${esc(tn(t))}</button>`).join('')}</div></div>` : ''}
    <label class="fl">コート<input id="eC" inputmode="numeric" value="${m.court || ''}"></label>
    <div class="row"><button type="button" class="btn main" id="eSave">保存する</button></div>
    <details><summary>そのほかの直し方</summary><div class="row">
      ${m.res ? '<button type="button" class="btn danger" id="eClr">結果を消す（2回押す）</button>' : ''}
      ${m.st === 'pre' ? `<button type="button" class="btn sub" id="eNone">${m.none ? '「試合なし」をやめる' : '試合なし（欠場）にする'}</button>` : ''}
      ${(m.teams || []).length === 2 ? m.teams.map((t, k) => `<button type="button" class="btn sub" data-ab="${k}">${esc(tn(t))}の棄権</button>`).join('') : ''}
      <button type="button" class="btn sub" id="eLock">${m.lock ? '入力止めを外す' : '参加者の入力を止める'}</button>
    </div><p class="note">棄権は、各セットを棄権したチーム0点・相手50点で入れます（1対1）。3チーム戦の棄権は、そのチームを0点にして残りの得点を入れ、「失格」を付けてください。</p></details>
    <button type="button" class="btn sub wide" id="eNo">閉じる</button>`;
  if ((m.teams || []).length >= 2) wireGrid(S, m);
  let order = [];
  if ($('tord')) $('tord').querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { if (order.includes(b.dataset.t)) return; order.push(b.dataset.t); b.innerHTML = `<b>${order.length}</b>` + b.textContent; b.disabled = true; }; });
  $('eNo').onclick = closeOv;
  const save = async (patch, label) => {
    let stale = false, nx = '';
    const winChange = !!A.winChange || patch.res === null || patch.none === true; A.winChange = false;
    const ok = await run('', () => B.tx(async (t) => {
      const cur = await t.get(P('dm', id));
      const nexts = []; if (winChange) for (const x of nextIds) nexts.push(await t.get(P('dm', x)));
      const cm = winChange ? await t.get(P('dconf', 'main')) : null;
      if (!cur || snap(cur) !== base || (cm && (cm.mver || 0) !== mverOpen)) { stale = true; return; }
      const hit = nexts.map((d, i) => [nextIds[i], d]).filter(([, d]) => d && d.res);
      const sigNext = hit.length ? sj({ patch: Object.assign({}, patch, { rat: null, uat: null }), next: hit.map(([i, d]) => [i, d.teams || [], encRes(decRes(d.res))]) }) : '';
      if (winChange && sigNext && A.forceSave !== sigNext) { nx = sigNext; return; }
      patch.uat = TS; patch.uv = (cur.uv || 0) + 1;
      t.update(P('dm', id), patch);
      if (patch.res === null) t.delete(P('dproof', id));
    }));
    if (stale) { toast('ほかの人（または参加者）が先にこの試合を変えました。今の内容を開き直します', true); openEdit(id); return; }
    if (ok && nx) { A.forceSave = nx; const e = $('eE'); if (e) { e.hidden = false; e.textContent = '勝者が変わるかもしれない直しです。この試合の勝者が進んだ次の試合に、もう結果が入っています。もう一度「保存する」を押すと保存します（次の試合の結果は自分で確かめてください）'; } else toast('次の試合にもう結果があります。もう一度押すと保存します', true); return; }
    if (ok) { toast(label); A.forceSave = false; log('試合の修正', { mid: id, before: JSON.parse(base), after: clean(Object.assign({}, patch, { rat: null, uat: null })), uv: patch.uv }); closeOv(); }
  };
  $('eSave').onclick = () => {
    const patch = {};
    const court = Number($('eC').value); if (court && court !== m.court) patch.court = court;
    if ((m.teams || []).length >= 2) {
      const r = readGrid(S, m);
      const filled = [...S.querySelectorAll('input[data-k]')].some((x) => x.value.trim() !== '');
      if (filled) {
        if (r.err && !(order.length && /まだありません/.test(r.err))) { $('eE').hidden = false; $('eE').textContent = r.err; return; }
        const res = r.res || readGridLoose(S, m);
        if (order.length) { if (order.length !== m.teams.length) { order = order.concat(m.teams.filter((t) => !order.includes(t))); } res.w = order; }
        else if (m.res && m.res.w) {
          /* 前の決着は、得点を直しても同じチームどうしが並んでいるときだけ引き継ぐ */
          const before = ENG.outcome(Object.assign({}, m, { res: Object.assign({}, m.res, { w: null }) }), rankOf), after = ENG.outcome(Object.assign({}, m, { res }), rankOf);
          const tie = (o) => sj((o.tie || o.tieLow || []).slice().sort());
          if (tie(before) === tie(after) && (after.tie || after.tieLow)) res.w = m.res.w;
        }
        /* 勝者が変わる直しで、次の試合にもう結果があるときは、もう一度押してもらう */
        const wOld = m.res ? (ENG.outcome(m, rankOf).order || [])[0] : null, wNew = (ENG.outcome(Object.assign({}, m, { res }), rankOf).order || [])[0];
        if (wOld !== wNew) A.winChange = true;
        if (!m.res || !resEqual(m.res, res) || JSON.stringify(m.res.w || null) !== JSON.stringify(res.w || null)) { patch.res = encRes(Object.assign(res, { by: (m.res && m.res.by) || 'staff', teams: m.teams.slice(), n: randKey(12) })); patch.rat = TS; if (m.none) { patch.none = false; patch.abs = []; } }
      }
    }
    if (!Object.keys(patch).length) { closeOv(); return; }
    save(patch, '保存しました');
  };
  let clr = 0;
  if ($('eClr')) $('eClr').onclick = () => { if (++clr < 2) { $('eClr').textContent = 'もう一度押すと消します'; return; } save({ res: null, rat: null }, '結果を消しました'); };
  if ($('eNone')) $('eNone').onclick = () => save(m.none ? { none: false, abs: [] } : { none: true, abs: [], res: null }, m.none ? '試合なしをやめました' : '試合なしにしました');
  S.querySelectorAll('[data-ab]').forEach((b) => { b.onclick = () => { const k = Number(b.dataset.ab), s = [0, 1].map(() => (k === 0 ? [0, 50] : [50, 0])); const n = m.fmt === 'k3' ? 3 : 2; const res = encRes({ s: Array.from({ length: n }, () => s[0].slice()), by: 'staff', teams: m.teams.slice(), n: randKey(12), ab: m.teams[k] }); save({ res, rat: TS, none: false }, tn(m.teams[k]) + 'の棄権で入れました'); }; });
  $('eLock').onclick = () => save({ lock: !m.lock, lockWhy: m.lock ? '' : 'staff' }, m.lock ? '入力止めを外しました' : '参加者の入力を止めました');
}
/* 決着を入れるときは、先取に届いていなくても保存できる */
function readGridLoose(box) {
  const s = [], dq = [];
  box.querySelectorAll('.gr').forEach((row) => { const v = [...row.querySelectorAll('input[data-k]')].map((x) => Number(x.value) || 0); const d = [...row.querySelectorAll('input[data-dq]')].filter((x) => x.checked).map((x) => Number(x.dataset.dq)); if (v.some((x) => x) || d.length) { s.push(ENG.dqFix(v, d)); dq.push(d); } });
  const r = { s }; if (dq.some((d) => d.length)) r.dq = dq; const pc = box.querySelector('[data-partial]'); if (pc && pc.checked) r.p = true; const ec = box.querySelector('[data-end]'); if (ec && ec.checked) r.end = true;
  return r;
}

/* ===== 順位・決着 ===== */
function paneRank() {
  const el = $('pane'); let html = '';
  DIVS2.forEach((div) => {
    if (!groupsOf(div).length) return;
    const tb = tablesOf(div), ov = ENG.overall(div, tb, A.ties), q = ENG.qualify(div, ov, Object.keys(tb).length);
    html += `<h2 class="bar">${SHORT[div]}</h2>`;
    const pend = Object.values(tb).flatMap((t) => t.pend).concat(ov.pend);
    if (pend.length) html += `<div class="nx"><p><b>同点の決着（モルックアウト）を入れる</b>：上から順にチームを押して「保存」。</p>${pend.map((p) => `<div class="tie" data-key="${esc(p.key)}"><p>${p.grp === 'all' ? '組をまたぐ比較' : gl(p.grp)}：${p.ids.map((i) => esc(tn(i))).join('・')}${p.need === false ? '（組の試合がまだ残っています）' : ''}</p><div class="tord">${p.ids.map((i) => `<button type="button" data-t="${esc(i)}">${esc(tn(i))}</button>`).join('')}</div><button type="button" class="btn sub" data-tsave>保存</button> <button type="button" class="lnk" data-tclr>押し直す</button></div>`).join('')}</div>`;
    html += Object.keys(tb).map((g) => `<h3 class="rh">${gl(g)}${tb[g].done ? '' : '（試合中）'}</h3><table class="gt"><thead><tr><th>順位</th><th>チーム</th><th>勝ちセット</th><th>総得点</th><th>失点</th><th>試合</th></tr></thead><tbody>${tb[g].rows.map((r) => `<tr class="${q.top.includes(r.id) ? 'qtop' : ''}"><td>${r.rank}${r.pend ? '<small>決着待ち</small>' : ''}</td><td>${esc(tn(r.id))}${r.out ? '<small>欠席</small>' : ''}</td><td>${r.sw}</td><td>${r.pf}</td><td>${r.pa}</td><td>${r.played}</td></tr>`).join('')}</tbody></table>${forceBox(div, g, tb[g])}`).join('');
    html += `<details><summary>全体の順位と本戦に進むチーム（${q.N}）</summary><ol>${ov.rows.map((r) => `<li>${esc(tn(r.id))}（${gShow(r.grp) ? r.grp + '組' : ''}${r.rank}位）${q.top.includes(r.id) ? ' <b>本戦</b>' : ''}${r.xpend ? ' <small>決着待ち</small>' : ''}</li>`).join('')}</ol></details>`;
    html += awardInputs(div);
  });
  el.innerHTML = html || '<p class="note">組み合わせを作ると、ここに順位が出ます。</p>';
  /* 押した順番は A.tsel に覚える（データが届いて画面を描き直しても消えない） */
  const sel = (key) => (A.tsel[key] = A.tsel[key] || []);
  const wireOrd = (box, key, onSave) => {
    const order = sel(key);
    box.querySelectorAll('[data-t]').forEach((b) => {
      const k = order.indexOf(b.dataset.t); if (k >= 0) { b.innerHTML = `<b>${k + 1}</b>` + esc(tn(b.dataset.t)); b.disabled = true; }
      b.onclick = () => { if (order.includes(b.dataset.t)) return; order.push(b.dataset.t); paint(true); };
    });
    const clr = box.querySelector('[data-tclr]'); if (clr) clr.onclick = () => { A.tsel[key] = []; paint(true); };
    box.querySelector('[data-tsave]').onclick = () => onSave(order, [...box.querySelectorAll('[data-t]')].map((x) => x.dataset.t));
  };
  const saveTie = async (key, val, label) => { if (await run('保存しました', () => B.tx(async (t) => { const x = (await t.get(P('dconf', 'ties'))) || {}; const y = clean(x); delete y.id; y[key] = val; t.set(P('dconf', 'ties'), y); }))) { delete A.tsel[key]; log(label, { key, order: val }); } };
  el.querySelectorAll('.tie').forEach((box) => wireOrd(box, box.dataset.key, (order, all) => { if (order.length < all.length - 1) { toast('上から順に、全部のチームを押してください', true); return; } saveTie(box.dataset.key, order.concat(all.filter((x) => !order.includes(x))), '決着'); }));
  el.querySelectorAll('[data-jk]').forEach((box) => {
    const div = box.dataset.jk === 'j:ex3' ? 'ex' : 'bg';
    wireOrd(box, box.dataset.jk, (order, all) => saveAward(div, order, all));
  });
  el.querySelectorAll('details.force').forEach((box) => {
    const key = box.dataset.fk, [, div, g] = key.split(':');
    box.addEventListener('toggle', () => { if (box.open) A.fopen = key; else if (A.fopen === key) A.fopen = null; });
    const later = ((A.conf || {})[div] || {}).stage && (A.conf[div].stage !== 'pre') ? '<br><b>予選はもう確定しています。</b>本戦の組み合わせは自動では作り直されません。' : '';
    wireOrd(box, key, (order, all) => {
      if (order.length < all.length - 1) { toast('1位から順に、全部のチームを押してください', true); return; }
      const full = order.concat(all.filter((x) => !order.includes(x)));
      confirmBox('順位を手で変える', `${esc(SHORT[div])} ${esc(gl(g))}の順位を、計算ではなく次の順にします。本当に変えますか？<br>${full.map((id, k) => `${k + 1}位 ${esc(tn(id))}`).join('<br>')}${later}`, () => saveTie(key, full, '順位を手で決めた'), '変える');
    });
    const un = box.querySelector('[data-funset]');
    if (un) un.onclick = () => confirmBox('計算した順位に戻す', `${esc(SHORT[div])} ${esc(gl(g))}を、手で決めた順位から計算した順位に戻します。本当に戻しますか？${later}`, async () => {
      if (await run('戻しました', () => B.tx(async (t) => { const x = (await t.get(P('dconf', 'ties'))) || {}; const y = clean(x); delete y.id; delete y[key]; t.set(P('dconf', 'ties'), y); }))) log('手で決めた順位を外した', { key });
    }, '戻す');
  });
}
/* もしものときに、組の順位を運営が手で決める（計算・決着より優先）。押した順に並べ、確認の窓で「変える」を押したときだけ保存 */
function forceBox(div, g, t) {
  const key = 'f:' + div + ':' + g, ids = t.rows.map((r) => r.id);
  return `${t.forced ? '<p class="warn">この順位は、運営が手で決めた順位です（計算した順位ではありません）。</p>' : ''}<details class="force" data-fk="${esc(key)}" ${A.fopen === key ? 'open' : ''}><summary>この順位を手で決める（もしものとき）</summary>
    <p class="note">上の順位から変えたいときだけ使います。1位から順にチームを押し、「この順位にする」。</p>
    <div class="tord">${ids.map((id) => `<button type="button" data-t="${esc(id)}">${esc(tn(id))}</button>`).join('')}</div>
    <div class="row"><button type="button" class="btn sub" data-tclr>押し直す</button><button type="button" class="btn danger" data-tsave>この順位にする</button>${t.forced ? '<button type="button" class="btn sub" data-funset>計算した順位に戻す</button>' : ''}</div></details>`;
}
/* 3位・4位（エキスパート：準決勝で負けた2チームのじゃんけん）、ビギナー4位（準決勝で負けた6チームのじゃんけん） */
function sfLosers(div) {
  const top = divMs(div, 'top'), fin = top.find((m) => m.final); if (!fin) return [];
  const sf = top.filter((m) => m.rnd === fin.rnd - 1);
  return sf.flatMap((m) => { const oc = ENG.outcome(m, rankOf); return oc.done && oc.order ? oc.order.slice(1) : []; });
}
const awardKey = (div) => div === 'ex' ? 'j:ex3' : 'j:bg4';
const sameIds = (a, b) => Array.isArray(a) && sj(a.slice().sort()) === sj(b.slice().sort());
const miniKings = (c) => ((c && c.mini) || []).filter((g) => g.king).map((g) => ({ name: g.name, king: g.king }));
function validAward(div, L) {
  const key = awardKey(div), order = A.ties[key];
  if (!Array.isArray(order) || !order.length || !L.length) return false;
  // 旧版のエキスパートは保存された2人から対象者を確認できる。
  if (div === 'ex') return sameIds(order, L);
  return L.includes(order[0]) && sameIds(A.ties[key + ':players'], L);
}
function awardInputs(div) {
  const L = sfLosers(div), key = awardKey(div);
  const top = divMs(div, 'top'), fin = top.find((m) => m.final);
  if (L.length < 2 || top.some((m) => m.rnd === fin.rnd - 1 && !ENG.winnerOf(m, rankOf))) return '';
  const ids = sj(L.slice().sort());
  if (A.tsel[key + ':ids'] !== ids) { A.tsel[key] = []; A.tsel[key + ':ids'] = ids; }
  const cur = validAward(div, L) ? A.ties[key] : null;
  const prompt = div === 'ex' ? '3位を押すと、残りのチームが4位になります。' : '4位を押してください。';
  const choice = A.tsel[key][0];
  const preview = choice ? (div === 'ex' ? '3位 ' + esc(tn(choice)) + '、4位 ' + esc(tn(L.find(i => i !== choice))) : '4位 ' + esc(tn(choice))) : prompt;
  return `<div class="nx" data-jk="${key}"><p><b>${div === 'ex' ? '3位・4位' : '4位'}（準決勝で負けた${L.length}チームのじゃんけん${div === 'bg' ? '。先に3回勝ったチーム' : ''}）</b>
    ${cur ? 'いま：' + cur.slice(0, div === 'ex' ? 2 : 1).map((i,k) => (div === 'ex' ? k + 3 : 4) + '位 ' + esc(tn(i))).join('、') : A.ties[key] ? '対象者を確認して、もう一度入力してください。' : ''}</p>
    <p class="note">${preview}</p><div class="tord">${L.map((i) => `<button type="button" data-t="${esc(i)}" ${choice ? 'disabled' : ''}>${esc(tn(i))}</button>`).join('')}</div>
    <button type="button" class="btn sub" data-tsave ${choice ? '' : 'disabled'}>保存</button> <button type="button" class="lnk" data-tclr>押し直す</button></div>`;
}
// 確認時の試合と保存時の試合を照合する。トランザクションの再試行でも同じ基準で比較。
function awardSnapshot(div, publishing) {
  const key = awardKey(div), matches = divMs(div).filter(m => m.st === 'top' || (publishing && m.st === 'low'));
  const signature = (main, teams, ties, ms, final) => sj({
    version: main.mver, teams, ms, order: ties[key], players: ties[key + ':players'],
    kings: publishing ? miniKings(main) : null, final: publishing ? final : null
  });
  const before = signature(A.conf, A.teams, A.ties, matches, A.final);
  return async (t) => {
    const [main, teams, ties, final, ...ms] = await Promise.all([
      t.get(P('dconf','main')), t.get(P('dconf','teams')), t.get(P('dconf','ties')),
      publishing ? t.get(P('dconf','final')) : null, ...matches.map(m => t.get(P('dm',m.id)))
    ]);
    if (!main || signature(main, teams, ties || {}, ms.map(decM), final) !== before)
      throw new Error('試合や表彰の内容が変わりました。最新の内容を確認して、もう一度操作してください。');
    return { ties, final };
  };
}
async function saveAward(div, order, all) {
  const key = awardKey(div), first = order[0];
  if (!all.includes(first) || !sameIds(all, sfLosers(div))) return toast('準決勝の結果を確認してください', true);
  const val = div === 'ex' ? [first, ...all.filter(i => i !== first)] : [first];
  const verify = awardSnapshot(div, false);
  if (await run('保存しました', () => B.tx(async t => {
    const { ties } = await verify(t);
    const data = { ...ties, [key]: val, [key + ':players']: all.slice().sort() };
    delete data.id;
    t.set(P('dconf','ties'), data);
  }))) { A.tsel[key] = []; log('じゃんけん', { key, order: val }); paint(true); }
}
function awardNeeds(div) {
  const need = [], L = sfLosers(div), br = divMs(div).filter(m => m.st !== 'pre');
  if (L.length >= 2 && !validAward(div, L)) need.push(div === 'ex' ? '3位・4位のじゃんけん' : '4位のじゃんけん');
  const fin = divMs(div, 'top').find(m => m.final);
  if (!fin || !fin.res || !isDone(fin)) need.push('決勝の結果');
  else if (ENG.outcome(fin, rankOf).tieLow) need.push('決勝の2位・3位のモルックアウト（決勝の「直す」で入れる）');
  if (ENG.conflicts(br, rankOf).length) need.push('勝ち上がりの確認');
  const result = finalOf(div);
  if (result) {
    const ids = result.rank.map(r => r.id);
    if (ids.some(id => !id) || new Set(ids).size !== ids.length) need.push('表彰チームの重複・不足の確認');
    if (!result.low && br.some(m => m.st === 'low' && !m.bye)) need.push('下位の決勝結果');
  }
  return need;
}
function finalOf(div) {
  const fin = divMs(div, 'top').find((m) => m.final); if (!fin || !fin.res) return null;
  const oc = ENG.outcome(fin, rankOf); if (!oc.order) return null;
  const rank = [];
  if (div === 'ex') { rank.push({ p: 1, id: oc.order[0] }, { p: 2, id: oc.order[1] }); (validAward(div, sfLosers(div)) ? A.ties['j:ex3'] : []).slice(0, 2).forEach((id, k) => rank.push({ p: 3 + k, id })); }
  else { oc.order.forEach((id, k) => rank.push({ p: k + 1, id })); const f4 = validAward(div, sfLosers(div)) && A.ties['j:bg4'][0]; if (f4) rank.push({ p: 4, id: f4 }); }
  const low = divMs(div, 'low'), R = low.length ? Math.max(...low.map((m) => m.rnd)) : 0, lf = low.find((m) => m.rnd === R && !m.bye);
  const lw = lf ? ENG.winnerOf(lf, rankOf) : null;
  return { rank, low: lw || '' };
}
function pubFinal(div) {
  const need = awardNeeds(div), result = finalOf(div);
  if (need.length || !result) return toast(need.join('、') || '決勝の結果を確認してください', true);
  const verify = awardSnapshot(div, true), kings = miniKings(A.conf);
  const summary = result.rank.map(r => r.p + '位 ' + esc(tn(r.id))).join('、') + (result.low ? '、下位優勝 ' + esc(tn(result.low)) : '');
  confirmBox(SHORT[div] + 'の結果を公開する', summary + (kings.length ? '<br>ミニゲームの王：' + kings.map(k => esc(k.name + ' ' + k.king)).join('、') : '') + '<br>もう一方の部門の順位は変更しません。', async () => {
    if (await run('公開しました', () => B.tx(async t => {
      const { final } = await verify(t);
      const data = { ...final, pub: true, at: Date.now(), kings, [div]: result };
      delete data.id;
      t.set(P('dconf','final'), data);
    }))) log('結果の公開', { div });
  });
}

/* ===== 時間 ===== */
function setSlotFixed(n, div, key, shown) {
  const now = slotOfKey(div, key, n);
  if (!now || now.started || now.link || now.fixed !== shown.fixed || now.start !== shown.start)
    throw new Error('時刻または固定状態が変わりました。最新の予定を確認してください。');
  n.sch = n.sch || {}; n.sch.fix = n.sch.fix || {};
  if (shown.fixed) delete n.sch.fix[now.full];
  else n.sch.fix[now.full] = shown.start;
  n.timeAt = Date.now();
}
function paneTime() {
  const el = $('pane'), c = A.conf; if (!c) { el.innerHTML = ''; return; }
  el.innerHTML = `<h2 class="bar">タイムスケジュール</h2><p class="note">いまの時刻の動かし方が、そのままバーに出ます（点線の枠は、はじめの予定）。参加者の画面にも同じものが出ます。</p>${ganttHTML(c, DIVS2)}
    <h2 class="bar">時刻を動かす</h2>${undoHTML()}<p class="note">「はじめの予定に戻す」は、大会要項の時間配分に戻します（始まった回はそのまま）。「−」「＋」で、同じ試合形式の回がまとめて変わります。変わるのは<b>まだ始まっていない回だけ</b>で、始まった回・終わった回の時刻はそのまま残ります。変えるとすぐ参加者の画面に新しい時刻と「時間が変わりました」が出ます。</p>
    ${BOX === 'test' ? `<p class="note">練習の大会日：${esc(fmtDTY(dayStartOf(c)))} <button type="button" class="btn sub" id="today">今日を大会日にする</button></p>` : ''}
    ${DIVS2.map((div) => `<h2 class="bar">${SHORT[div]}</h2>${endLine(div, c)}${div === 'bg' ? '<p class="note">開始・予選・入れ替え・昼休みは、<b>エキスパートと同じ時刻</b>で動きます（上のエキスパートの欄で変えると、ビギナーも一緒に変わります）。ここで変えるのは昼休みのあとです。</p>' : '<p class="note">試合開始・予選・昼休み（と昼までの入れ替え）は、<b>ビギナーも一緒に</b>変わります。</p>'}${knobHTML(div, c)}${div === 'ex' ? sfHTML(c) : ''}<details class="kdet" data-div="${div}" ${(A.kopen || {})[div] ? 'open' : ''}><summary>回ごとに細かく動かす</summary><p class="note">トラブルで1つの回だけずらすときや、「今から始める」「終えた」を記録するときに使います。</p><table class="tbl"><thead><tr><th>回</th><th>時刻</th><th>操作</th></tr></thead><tbody>${slotsOf(div, c).map((s) => { const inf = !s.link && !!(((c.sch || {}).act || {})[s.full] || {}).inf; return `<tr><td>${esc(s.label)}${inf ? '<br><small>予定の時刻で進んだとみなしています（本当の時刻は下のボタンで）</small>' : s.ended ? '<br><small>終了</small>' : s.started ? '<br><small>始まっています</small>' : ''}${s.fixed ? ' <span class="chip">固定</span>' : ''}</td><td>${ENG.hm(s.start)}〜${ENG.hm(s.end)}<br><small>${s.dur}分</small>${(SFMT[div] || {})[s.key] ? '<br><small>' + nwParts(s.full === 'ex.sf' && c.sfShort ? '2先（短縮）' : SFMT[div][s.key]) + '</small>' : ''}</td><td>${s.link && !s.started ? `<p class="lk">エキスパートの<b>${esc(TT_SHORT.ex[s.link.split('.')[1]] || '')}</b>と同じ時刻で動きます</p>` : ''}<div class="row" style="margin:0">${!s.started && !s.link ? `<button type="button" class="tbtn" data-sh="${div}|${s.key}|-5">−5分</button><button type="button" class="tbtn" data-sh="${div}|${s.key}|5">＋5分</button>` : ''}${!s.started || inf ? `<button type="button" class="tbtn" data-now="${div}|${s.key}">今から始める</button>` : ''}${s.started && (!s.ended || inf) ? `<button type="button" class="tbtn" data-end="${div}|${s.key}">終えた</button>` : ''}${s.link ? '' : `<button type="button" class="tbtn" data-fix="${div}|${s.key}">${s.fixed ? '固定を外す' : '固定'}</button>`}${(s.ended && !inf) || (s.link && !s.started) ? '' : `<button type="button" class="tbtn" data-dur="${div}|${s.key}">${s.started && !s.ended ? '終わりの見込み' : '長さ'}</button>`}${s.started ? `<button type="button" class="tbtn" data-undo="${div}|${s.key}">記録を消す</button>` : ''}</div></td></tr>`; }).join('')}</tbody></table></details>`).join('')}`;
  $('tUndo').onclick = undoTime; $('tReset').onclick = resetPlan; if ($('sfS')) $('sfS').onclick = sfToggle;
  if ($('today')) $('today').onclick = () => run('今日を大会日にしました', () => B.tx(async (t) => { const c0 = (await t.get(P('dconf', 'main'))) || {}; const n = clean(c0); delete n.id; n.day = dayStartOf(null); n.sch = {}; n.timeAt = Date.now(); t.set(P('dconf', 'main'), n); t.set(P('dstaff', 'tundo'), { st: [] }); }));
  const ed = (attr, fn) => el.querySelectorAll('[' + attr + ']').forEach((b) => { b.onclick = () => { const [div, key, v] = b.getAttribute(attr).split('|'); fn(div, key, v); }; });
  el.querySelectorAll('.kdet').forEach((d) => { d.ontoggle = () => { A.kopen = A.kopen || {}; A.kopen[d.dataset.div] = d.open; }; });
  ed('data-kn', (div, id, v) => knobSet(div, id, Number(v)));
  ed('data-sh', (div, key, v) => { const d = ENG.SLOT[div][key], full = div + '.' + key; updTime((n) => { freezePast(n, div, key); if (div === 'ex') freezePast(n, 'bg', null); n.sch = n.sch || {}; n.sch.gap = n.sch.gap || {}; const cur = n.sch.gap[full] != null ? n.sch.gap[full] : (d.gap || 0); if (d.after) n.sch.gap[full] = cur + Number(v); else { n.sch.fix = n.sch.fix || {}; n.sch.fix[full] = (n.sch.fix[full] != null ? n.sch.fix[full] : d.at) + Number(v); } n.timeAt = Date.now(); }, () => `${SHORT[div]}の${slotOfKey(div, key, c).label}を${v > 0 ? '＋' : '−'}${Math.abs(v)}分`); });
  ed('data-now', (div, key) => startNow(div, key));
  ed('data-end', (div, key) => { const s0 = (((c.sch || {}).act || {})[div + '.' + key] || {}).s; updTime((n) => { const a = ((n.sch || {}).act || {})[div + '.' + key]; if (!a || (a.inf && ENG.linkOf(div, key))) throw new Error('まだ始まっていません'); if (a.e && !a.inf) throw new Error('ほかの運営が、もう終わった時刻を記録しています'); if (a.s !== s0) throw new Error('開始の記録が変わりました。画面を見直してください'); a.e = serverNow(); delete a.inf; n.timeAt = Date.now(); }, `${SHORT[div]}の${slotOfKey(div, key, c).label}を終えた`); });
  ed('data-undo', (div, key) => { const a0 = sj((((c.sch || {}).act || {})[div + '.' + key]) || null); updTime((n) => { if (sj((((n.sch || {}).act || {})[div + '.' + key]) || null) !== a0) throw new Error('ほかの運営がこの回の記録を変えました。画面を見直してください'); if (!(((n.sch || {}).act || {})[div + '.' + key])) throw new Error('この回には消す記録がありません'); delete n.sch.act[div + '.' + key]; n.timeAt = Date.now(); }, `${SHORT[div]}の${slotOfKey(div, key, c).label}の記録を消した`); });
  ed('data-fix', (div, key) => {
    const s = slotOfKey(div, key, c);
    updTime(n => setSlotFixed(n, div, key, s), `${SHORT[div]}の${s.label}の固定${s.fixed ? 'を外した' : ''}`);
  });
  ed('data-dur', (div, key) => { const s = slotOfKey(div, key, c), S = $('ovS'); if (s.ended && !((c.sch.act || {})[s.full] || {}).inf) { toast('終わった回の長さは変えられません', true); return; } $('ov').hidden = false; S.innerHTML = `<h2>${esc(s.label)}の${s.started && !s.ended ? '終わりの見込み' : '長さ'}</h2>${s.ended ? '<p class="note">予定の時刻で終わったとみなしている回です。長さを変えると、終わりの時刻と、後ろの回の時刻が動きます。</p>' : s.started ? '<p class="note">進んでいる回です。長さを変えると、終わりの見込みと、後ろの回の時刻が動きます。</p>' : ''}<label class="fl">分<input id="durI" inputmode="numeric" value="${s.dur}"></label><div class="row"><button type="button" class="btn sub" id="cNo">やめる</button><button type="button" class="btn main" id="cOk">保存する</button></div>`; $('cNo').onclick = closeOv; $('cOk').onclick = () => { const v = Number($('durI').value); if (!(v > 0 && v < 300)) return; closeOv(); updTime((n) => { const now2 = slotOfKey(div, key, JSON.parse(JSON.stringify(n))); if (!now2 || (now2.ended && !((n.sch.act || {})[div + '.' + key] || {}).inf)) throw new Error('終わった回の長さは変えられません'); freezePast(n, div, key); if (div === 'ex') freezePast(n, 'bg', null); n.sch = n.sch || {}; n.sch.dur = n.sch.dur || {}; n.sch.dur[div + '.' + key] = v; { const a = (n.sch.act || {})[div + '.' + key]; if (a && a.inf && a.e && a.s) a.e = a.s + v * 60000; /* みなしで終えた回は、終わりの時刻も長さに合わせて直す */ } n.timeAt = Date.now(); }, `${SHORT[div]}の${s.label}を${v}分に`); }; });
}

/* 準決勝の短縮（要項の決まり）：始まりが予定（15:20）より20分を超えて遅れるときは、始まる前に2先・35分にできる */
/* 準決勝の始まりの見込みが、要項の予定より何分おそいか（もう過ぎていれば今の時刻で） */
function sfLate(c) { return Math.max(slotOfKey('ex', 'sf', c).start, (serverNow() - dayStartOf(c)) / 60000) - ENG.times('ex', {}, dayStartOf(c)).find((x) => x.key === 'sf').start; }
function sfHTML(c) {
  const s = slotOfKey('ex', 'sf', c);
  const L = divMs('ex', 'top').filter((m) => m.slot === 'sf'), on = !!c.sfShort, can = L.length > 0 && !s.started && !L.some((m) => m.res) && (on || sfLate(c) > 20);
  return `<div class="undo"><div class="ub"><button type="button" class="btn sub" id="sfS" ${can ? '' : 'disabled'}>${on ? '準決勝を3先・50分に戻す' : '準決勝を2先・35分に短縮する'}</button></div><span>${on ? '短縮中です（2先・35分）' : sfLate(c) > 20 ? '準決勝は予定より20分を超えて遅れる見込みです。短縮できます' : '準決勝の始まりが予定（15:20）より20分を超えて遅れると、始まる前に押せるようになります'}</span></div>`;
}
function sfToggle() {
  const on = !(A.conf && A.conf.sfShort), ids = divMs('ex', 'top').filter((m) => m.slot === 'sf').map((m) => m.id), mver0 = (A.conf || {}).mver || 0;
  confirmBox(on ? '準決勝を短縮する' : '準決勝を元に戻す', on ? '準決勝の2試合を、<b>2セット先取・35分</b>にします。参加者の画面の決まりと時刻も変わります。放送でも伝えてください。' : '準決勝の2試合を、<b>3セット先取・50分</b>に戻します。', async () => {
    let why = '';
    const ok = await run('', () => B.tx(async (t) => {
      const c0 = (await t.get(P('dconf', 'main'))) || {}, ms = []; for (const id of ids) ms.push(await t.get(P('dm', id)));
      why = !!c0.sfShort === on ? 'ほかの運営が、もう変えています' : (c0.mver || 0) !== mver0 || ids.length !== 2 || ms.some((m) => !m || m.div !== 'ex' || m.st !== 'top' || m.slot !== 'sf') ? '本戦の表が変わりました' : (((c0.sch || {}).act || {})['ex.sf'] || {}).s || ms.some((m) => m.res) ? '準決勝はもう始まっています' : on && !(sfLate(c0) > 20) ? '遅れが20分以内なので短縮できません' : '';
      if (why) return;
      ids.forEach((id) => t.update(P('dm', id), { fmt: on ? 'k2' : 'k3', uat: TS }));
      const n = clean(c0); delete n.id; n.sfShort = on; n.sch = n.sch || {}; n.sch.dur = n.sch.dur || {}; if (on) n.sch.dur['ex.sf'] = 35; else delete n.sch.dur['ex.sf']; n.timeAt = Date.now();
      t.set(P('dconf', 'main'), n); t.set(P('dstaff', 'tundo'), { st: [] });
    }));
    if (ok && why) { toast(why + '。画面を見直してください', true); return; }
    if (ok) { toast(on ? '準決勝を2先・35分にしました' : '準決勝を3先・50分に戻しました'); log('準決勝の短縮', { on }); }
  });
}

/* 同じ試合形式の回をまとめて：まだ始まっていない回だけ長さを変える。
   終わった回・進んでいる回は変えない（変えると、そこから後ろが全部ずれるため） */
function shortSlot(x) { return (TT_SHORT[x.full.split('.')[0]] || {})[x.key] || x.label; }
/* 予定の時刻を過ぎたのに「始めた・終えた」を押していない回を、いまの予定の時刻で記録して止める。
   こうしておくと、前の回の長さを変えても、過ぎた回の時刻は動かない */
function freezePast(n, div, except) {
  /* サーバーから読み直した設定 n で判断する（ほかの運営が同時に記録していても、それを上書きしない） */
  const c0 = JSON.parse(JSON.stringify(n)), now = (serverNow() - dayStartOf(c0)) / 60000, cur = slotsOf(div, c0), st = slotStates(div, c0, now);
  n.sch = n.sch || {}; n.sch.act = n.sch.act || {};
  cur.forEach((x) => {
    if (x.key === except || ENG.linkOf(div, x.key)) return; /* つながったビギナーの回は、エキスパート側を止めれば止まる */
    const a = n.sch.act[x.full] || {}, s0 = msOf(c0, x.start), e0 = msOf(c0, x.end);
    /* 記録のある回（始まった・終わった）には書かない。進行中の回に終わりの時刻を書くと「終えた」が押せなくなるため。
       押し忘れとみなして書いた記録には inf を付け、あとから「今から始める」「終えた」で本当の時刻に直せるようにする */
    if (st[x.key] === 'idone') n.sch.act[x.full] = Object.assign({ s: s0 }, a, { e: e0, inf: 1 });
    else if (st[x.key] === 'irun') n.sch.act[x.full] = Object.assign({}, a, { s: s0, inf: 1 });
  });
}
/* 渦潮と同じ「−／＋」のつまみ。同じ試合形式の回はまとめて変わる。
   入るのはまだ始まっていない回だけ（始まった回・終わった回は変えない） */
const KNOB = {
  ex: [
    { id: 'start', t: '試合開始', sub: '予選 第1試合', kind: 'start', keys: ['p1'] },
    { id: 'pre', t: '予選 1試合', fmt: '2セット', sub: '第1〜5試合', kind: 'dur', keys: ['p1', 'p2', 'p3', 'p4', 'p5'] },
    { id: 'k40', t: '1・2回戦と下位', fmt: '2先', sub: '下位は3チーム2先（最大3セット）', kind: 'dur', keys: ['r1', 'r2', 'lsf', 'lfin'] },
    { id: 'qf', t: '準々決勝', fmt: '2先', sub: '', kind: 'dur', keys: ['qf'] },
    { id: 'sf', t: '準決勝', fmt: '3先', sub: '', kind: 'dur', keys: ['sf'] },
    { id: 'fin', t: '決勝', fmt: '3先', sub: '時間制限なし', kind: 'dur', keys: ['fin'] },
    { id: 'gap', t: '入れ替え', sub: '試合のあいだ', kind: 'gap' },
    { id: 'lunch', t: '昼休み', sub: '組み合わせ発表', kind: 'dur', keys: ['lunch'] }
  ],
  /* ビギナーの開始・予選・昼休みはエキスパートと同じ時間軸（ENG.LINK）。ここで動かせるのは昼休みのあとだけ */
  bg: [
    { id: 't30', t: '本戦・下位', fmt: '3チーム・2セット', sub: '準決勝・決勝と下位', kind: 'dur', keys: ['r1', 'r2', 'r3'] },
    { id: 'gap', t: '入れ替え', sub: '昼休みのあとの試合のあいだ', kind: 'gap' }
  ]
};
/* 試合形式（回ごとに細かく動かす表で、時刻の下に出す） */
const SFMT = {
  ex: { p1: '2セット', p2: '2セット', p3: '2セット', p4: '2セット', p5: '2セット', r1: '2先（下位は3チーム2先）', r2: '2先（下位は3チーム2先）', qf: '2先', lsf: '3チーム2先', sf: '3先', lfin: '3チーム2先', bgaw: '', fin: '3先・時間制限なし' },
  bg: { p1: '2セット', p2: '2セット', p3: '2セット', p4: '2セット', r1: '3チーム・2セット', r2: '3チーム・2セット', r3: '3チーム・2セット' }
};
/* 「・」と「（」の所でだけ折り返す（単語の途中で切らない） */
const nwParts = (t) => esc(t).split(/(?<=・)|(?=（)/).map((x) => `<span class="kw">${x}</span>`).join('<wbr>');
const kfmt = (f) => (f ? `<i class="kfmt">${esc(f)}</i>` : '');
function knobLeft(div, k, c) {
  const now = (serverNow() - dayStartOf(c)) / 60000, L = slotsOf(div, c);
  const keys = k.kind === 'gap' ? Object.keys(ENG.SLOT[div]).filter((x) => ENG.SLOT[div][x].gap > 0 && !ENG.linkOf(div, x)) : k.keys;
  const st = slotStates(div, c, now);
  /* まだ始まっていない回：記録がなく、押し忘れとみなす回（前の回が終わっていて予定の時刻を過ぎた回）でもない。
     前の回が延びて待っている回は、予定の時刻を過ぎていても入る。入れ替えは「固定」した回には効かないので外す */
  return L.filter((x) => keys.includes(x.key) && st[x.key] === '' && !(k.kind === 'gap' && x.fixed));
}
function knobVal(div, k, c, left) {
  const x = left[0]; if (!x) return null;
  if (k.kind === 'start') return x.start;
  if (k.kind === 'gap') { const g = ((c.sch || {}).gap || {}); return left.map((y) => g[y.full] != null ? g[y.full] : ENG.SLOT[div][y.key].gap); }
  return left.map((y) => y.dur);
}
function knobHTML(div, c) {
  return `<div class="knobs">${KNOB[div].map((k) => {
    const left = knobLeft(div, k, c), v = knobVal(div, k, c, left);
    const first = Array.isArray(v) ? v[0] : v, mixed = Array.isArray(v) && v.some((y) => y !== first);
    const show = v == null ? '<span class="kdone">始まった</span>' : k.kind === 'start' ? `<b>${ENG.hm(first)}</b>` : `<b>${first}</b><small>分</small>`;
    const step = k.kind === 'gap' ? 1 : 5;
    return `<div class="knob"><p><span>${esc(k.t)}</span>${k.fmt || k.sub ? `<small>${kfmt(div === 'ex' && k.id === 'sf' && c.sfShort ? '2先' : k.fmt)}${esc(k.sub || '')}</small>` : ''}${mixed ? '<small class="kmix">回によって違います（押すとそろいます）</small>' : ''}</p>
      <button type="button" class="kb" data-kn="${div}|${k.id}|-${step}" ${v == null ? 'disabled' : ''} aria-label="${esc(k.t)}を${step}分減らす">−</button><output>${show}</output><button type="button" class="kb" data-kn="${div}|${k.id}|${step}" ${v == null ? 'disabled' : ''} aria-label="${esc(k.t)}を${step}分増やす">＋</button></div>`;
  }).join('')}</div>`;
}
function knobSet(div, id, delta) {
  const k = KNOB[div].find((x) => x.id === id);
  if (!knobLeft(div, k, A.conf).length) { toast('もう始まっているので変えられません', true); return; }
  let saved = null;
  /* 値は保存の処理の中で、サーバーから読み直した設定から計算する（ほかの運営が同時に押しても、押した分だけ積み上がる） */
  updTime((n) => {
    const c2 = JSON.parse(JSON.stringify(n)), L2 = knobLeft(div, k, c2);
    if (!L2.length) throw new Error('もう始まっているので変えられません');
    const v0 = knobVal(div, k, c2, L2), first = Array.isArray(v0) ? v0[0] : v0, v = first + delta;
    if (k.kind === 'gap' ? v < 0 : k.kind === 'dur' ? v < (k.id === 'lunch' ? 0 : 5) : false) throw new Error('これ以上は減らせません');
    freezePast(n, div, null); if (div === 'ex') freezePast(n, 'bg', null);
    n.sch = n.sch || {};
    if (k.kind === 'start') { n.sch.fix = n.sch.fix || {}; n.sch.fix[L2[0].full] = v; }
    else { const f = k.kind === 'gap' ? 'gap' : 'dur'; n.sch[f] = n.sch[f] || {}; L2.forEach((x) => { n.sch[f][x.full] = v; }); }
    n.timeAt = Date.now(); saved = v;
  }, () => `${SHORT[div]}の${k.t}を${k.kind === 'start' ? ENG.hm(saved) : saved + '分'}にしました`);
}
function endLine(div, c) {
  const L = slotsOf(div, c), now = (serverNow() - dayStartOf(c)) / 60000;
  const nx = L.find((x) => !x.ended && x.end > now && x.key !== 'award'), last = L.find((x) => x.key === (div === 'ex' ? 'award' : 'r3'));
  return `<p class="kline">${nx ? `${nx.start <= now ? 'いま' : '次は'} <b>${esc(shortSlot(nx))}</b> ${ENG.hm(nx.start)}〜${ENG.hm(nx.end)}` : 'すべて終わりました'}<br>${last ? `${div === 'ex' ? '表彰式の見込み' : '試合の終わりの見込み'} <b>${ENG.hm(div === 'ex' ? last.start : last.end)}ごろ</b>` : ''}</p>${div === 'bg' && last && !last.ended && (L.find((x) => x.key === 'aw') || {}).start < last.end ? '<p class="warn">ビギナーの試合が、表彰の時刻より遅くまでかかる見込みです。エキスパートの欄の「回ごとに細かく動かす」で、ビギナーの表彰を後ろへ動かしてください（決勝も一緒に動きます）。</p>' : ''}`;
}

/* ===== お知らせ・ミニゲーム ===== */
function paneNews() {
  const el = $('pane'), c = A.conf; if (!c) { el.innerHTML = ''; return; }
  const n = c.notice || {};
  el.innerHTML = `<h2 class="bar">本部からのお知らせ</h2><p class="note">全員の画面のいちばん上に、流れる帯で出ます。</p>
    <label class="fl">お知らせ（1行）<input id="nT" value="${esc(n.t || '')}" maxlength="80" placeholder="例：次の回を10分早めます"></label>
    <label class="fl">出す相手<select id="nD"><option value="all">全員</option><option value="ex" ${n.div === 'ex' ? 'selected' : ''}>エキスパートだけ</option><option value="bg" ${n.div === 'bg' ? 'selected' : ''}>ビギナーだけ</option></select></label>
    <div class="row"><button type="button" class="btn main" id="nGo">出す</button><button type="button" class="btn sub" id="nOff">消す</button></div>
    <h2 class="bar">ミニゲーム</h2><p class="note">時刻を直すと、タイムスケジュールの「ミニゲーム」の列も動きます。試合の時刻を動かしても、ミニゲームの時刻は変わりません（動かすときはここで直します）。</p><p class="note">時刻・場所・ルールは、参加者の画面（自分の試合のいちばん下）にいつでも出ます。時刻になったら「集合の案内」を出すと、自分の試合が全部終わったチームの画面にだけ出ます。勝ち残りは現場で決め、画面には段と残り人数だけを出します。</p>
    ${(c.mini || []).map((g, i) => `<div class="nx" data-mg="${i}"><p><b>${esc(g.name)}</b>（${esc(g.at || '')}ごろ・${esc(g.place || '')}）　いま：${{ wait: 'まだ', call: '集合の案内中', run: '進行中', done: '終わり' }[g.st] || g.st}${g.king ? '　王：' + esc(g.king) : ''}</p>
      <div class="row2"><label class="fl">名前<input data-f="name" value="${esc(g.name)}"></label><label class="fl">時刻<input data-f="at" value="${esc(g.at || '')}" placeholder="13:55"></label></div>
      <label class="fl">場所<input data-f="place" value="${esc(g.place || '')}"></label>
      <label class="fl">ルール（参加者の画面に出ます）<textarea class="rtx" data-f="rule" maxlength="400">${esc(miniRule(g))}</textarea></label>
      ${g.st === 'run' ? `<div class="row2"><label class="fl">いまの段<input data-f="step" inputmode="numeric" value="${g.step || ''}"></label><label class="fl">残り人数<input data-f="left" inputmode="numeric" value="${g.left || ''}"></label></div>` : ''}
      ${g.st === 'run' || g.st === 'done' ? `<label class="fl">王の名前<input data-f="king" value="${esc(g.king || '')}"></label>` : ''}
      <div class="row"><button type="button" class="btn sub" data-ms="save">保存</button>${g.st === 'wait' ? '<button type="button" class="btn main" data-ms="call">集合の案内を出す</button>' : ''}${g.st === 'call' ? '<button type="button" class="btn main" data-ms="run">始める</button>' : ''}${g.st === 'run' ? '<button type="button" class="btn main" data-ms="done">王を決めて終える</button>' : ''}${g.st !== 'wait' ? '<button type="button" class="btn sub" data-ms="wait">「まだ」に戻す</button>' : ''}</div></div>`).join('')}`;
  $('nGo').onclick = () => { const t = $('nT').value.trim(); if (!t) return; updConf((x) => { x.notice = { t, div: $('nD').value, at: Date.now() }; }, 'お知らせを出しました'); };
  $('nOff').onclick = () => updConf((x) => { x.notice = null; }, 'お知らせを消しました');
  el.querySelectorAll('[data-mg]').forEach((box) => {
    const i = Number(box.dataset.mg);
    box.querySelectorAll('[data-ms]').forEach((b) => { b.onclick = () => {
      const v = {}; box.querySelectorAll('[data-f]').forEach((x) => { v[x.dataset.f] = x.value.trim(); });
      if (b.dataset.ms === 'done' && !v.king) { toast('王の名前を入れてください', true); return; }
      const mt = hmMin(v.at); if (v.at && mt == null) { toast('時刻は「13:55」の形で入れてください', true); return; }
      if (mt != null) v.at = ENG.hm(mt); /* 全角や「ごろ」つきで入れても、同じ形にそろえる */
      if (v.rule === (MINI_RULE[(c.mini[i] || {}).id] || '')) v.rule = ''; /* 初めの文のままなら保存しない（あとで文を直したとき、こちらが使われる） */
      updConf((x) => { const g = x.mini[i]; Object.assign(g, v); if (v.step) g.step = Number(v.step) || v.step; if (v.left) g.left = Number(v.left) || v.left; if (b.dataset.ms !== 'save') g.st = b.dataset.ms; if (b.dataset.ms === 'done') g.at2 = Date.now(); g.at = g.at || ''; }, '保存しました');
    }; });
  });
}

/* ===== 準備：個人チーム・組み合わせ・段階・共有 ===== */
function entrants() {
  const t = A.ents.filter((e) => e.kind === 'team' && e.status === 'ok').map((e) => ({ id: e.key, name: e.name, div: e.div, pin: e.pin, src: 'ent', no: e.no }));
  const s = ((A.solo && A.solo.teams) || []).map((x) => ({ id: x.id, name: x.name, div: x.div, pin: x.pin, src: 'solo' }));
  return t.concat(s);
}
function panePrep() {
  const el = $('pane'), c = A.conf || {};
  const soloE = A.ents.filter((e) => e.kind === 'solo' && e.status === 'ok');
  const used = new Set(((A.solo && A.solo.teams) || []).flatMap((t) => t.members));
  const res = A.ms.some((m) => m.res);
  let html = `<h2 class="bar">1. 個人エントリーのチーム組み</h2><p class="note">一緒に組みたい人がいる人は、先に手で組んでください。残りは抽選で3人ずつ組めます。組むとチームのPINができます。チームごとの「PINを案内」で、3人にメールで知らせてください（本人の「申し込みの確認」にも出ます）。</p>`;
  const unm = ((A.solo && A.solo.teams) || []).filter((t) => !soloTold(t)).length; if (unm) html += `<p class="warn">PINの案内がまだのチームが${unm}つあります。</p>`;
  DIVS2.forEach((div) => {
    const L = soloE.filter((e) => e.div === div), free = L.filter((e) => !used.has(e.key)), teams = ((A.solo && A.solo.teams) || []).filter((t) => t.div === div);
    html += `<h3 class="rh">${SHORT[div]}（個人 ${L.length}人・まだ ${free.length}人${free.length % 3 ? `。<b>${free.length % 3}人余ります（運営スタッフか補欠で埋めます）</b>` : ''}）</h3>
      ${free.map((e) => `<label class="ck"><input type="checkbox" data-solo="${esc(e.key)}"> ${esc(e.rep)}${e.with ? `<small class="muted">（一緒に：${esc(e.with)}）</small>` : ''} <small class="muted">${esc(e.no)}</small></label>`).join('')}
      ${free.length ? `<div class="row"><button type="button" class="btn sub" data-mk="${div}">選んだ人でチームを作る</button><button type="button" class="btn sub" data-rand="${div}">残りを抽選で組む</button></div>` : ''}
      ${teams.map((t) => `<div class="rx"><span class="nm">${esc(t.name)}<small>PIN ${esc(t.pin)}</small> <span class="chip${soloTold(t) ? '' : ' inv'}">${soloTold(t) ? '案内済み' : '案内まだ'}</span><br><small>${t.members.map((k) => esc((A.ents.find((e) => e.key === k) || {}).rep || k) + ((A.ents.find((e) => e.key === k) || {}).status === 'cancel' ? '（取り消し）' : '')).join('・')}</small></span><span><button type="button" class="lnk" data-sml="${esc(t.id)}">PINを案内</button><button type="button" class="lnk" data-srn="${esc(t.id)}">名前</button><button type="button" class="lnk" data-sdel="${esc(t.id)}">ばらす</button></span></div>`).join('')}`;
  });
  const E = entrants();
  html += `<h2 class="bar">2. 組み合わせ（予選の組とコート）</h2><p>参加チーム：エキスパート ${E.filter((x) => x.div === 'ex').length}・ビギナー ${E.filter((x) => x.div === 'bg').length}（確定のチーム＋個人で組んだチーム。キャンセル待ちは入りません）</p>
    ${res ? '<p class="warn">結果が入っているので、組み合わせは作り直せません。</p>' : `<div class="row"><button type="button" class="btn main" id="draw">抽選で組み合わせを作る（下書き）</button></div>`}`;
  if (A.draft && A.draft.g) {
    html += `<p class="note">下書き（${fmtTime(A.draft.at)}）。2チームを順に押すと入れ替わります。よければ「公開する」。</p>`;
    DIVS2.forEach((div) => {
      const gs = A.draft.g[div] || [];
      if (ENG.POOL[div]) { const n = (gs[0] || []).length; html += `<h3 class="rh">${SHORT[div]}：組なし・${n}チーム</h3><p class="note">予選の${ENG.POOL_ROUNDS}回の対戦（同じ相手とは当たらない）とコート（${ENG.groupCourts(div, 0, 2, c)[0]}番から${Math.floor(n / 2)}面）は、公開するときに抽選します。</p>`; return; }
      html += `<h3 class="rh">${SHORT[div]}：${gs.length}組（${gs.map((g) => g.length).join('・')}チーム）</h3>${gs.map((g, gi) => `<p><b>${ENG.GL[gi]}組</b>（コート ${ENG.groupCourts(div, gi, g.length, c).join('・')}）：${g.map((id) => `<button type="button" class="chip ${A.swap === id ? 'on' : ''}" data-sw="${esc(id)}" style="min-height:40px">${esc(draftName(id))}</button>`).join(' ')}</p>`).join('')}`;
    });
    if (!res) html += `<div class="row"><button type="button" class="btn main" id="pubDraft">この組み合わせを公開する</button></div><p class="note">公開すると、当日ページを「組み合わせ公開」にします（参加者に組・コート・時刻が見えます）。</p>`;
  }
  html += `<h2 class="bar">3. 当日ページの段階</h2><div class="row">${['wait', 'pair', 'live', 'done'].map((p) => `<button type="button" class="btn ${c.phase === p ? 'main' : 'sub'}" data-ph="${p}">${{ wait: '公開待ち', pair: '組み合わせ公開', live: '大会中', done: '終了' }[p]}</button>`).join('')}</div>
    <h2 class="bar">4. 代表者への案内</h2><p class="note">全代表者のアドレスをコピーして、Gmailの「BCC」に貼って送ります（個人エントリーの人も入ります）。</p>
    <div class="row"><button type="button" class="btn sub" id="cpMail">全代表者のアドレスをコピー</button><button type="button" class="btn sub" id="cpText">案内の文面をコピー</button></div>
    <h2 class="bar">5. PINの一覧（本部用）</h2><button type="button" class="btn sub" id="pinL">PINを表示する</button><div id="pinBox"></div>`;
  el.innerHTML = html;
  el.querySelectorAll('[data-mk]').forEach((b) => { b.onclick = () => makeSolo(b.dataset.mk, [...el.querySelectorAll('[data-solo]:checked')].map((x) => x.dataset.solo).filter((k) => (A.ents.find((e) => e.key === k) || {}).div === b.dataset.mk)); });
  el.querySelectorAll('[data-rand]').forEach((b) => { b.onclick = () => randSolo(b.dataset.rand); });
  el.querySelectorAll('[data-sdel]').forEach((b) => { b.onclick = () => updSolo((L) => L.filter((t) => t.id !== b.dataset.sdel), 'ばらしました'); });
  el.querySelectorAll('[data-sml]').forEach((b) => { b.onclick = () => soloMail(b.dataset.sml); });
  el.querySelectorAll('[data-srn]').forEach((b) => { b.onclick = () => { const t = A.solo.teams.find((x) => x.id === b.dataset.srn); const S = $('ovS'); $('ov').hidden = false; S.innerHTML = `<h2>チーム名</h2><label class="fl">チーム名<input id="snI" value="${esc(t.name)}"></label><label class="fl">ふりがな<input id="skI" value="${esc(t.kana || '')}"></label><div class="row"><button type="button" class="btn sub" id="cNo">やめる</button><button type="button" class="btn main" id="cOk">保存する</button></div>`; $('cNo').onclick = closeOv; $('cOk').onclick = () => { const v = $('snI').value.trim(), k = $('skI').value.trim(); closeOv(); if (v) updSolo((L) => L.map((x) => (x.id === t.id ? Object.assign({}, x, { name: v, kana: k }) : x)), '保存しました'); }; }; });
  if ($('draw')) $('draw').onclick = drawDraft;
  if ($('pubDraft')) $('pubDraft').onclick = publishDraft;
  el.querySelectorAll('[data-sw]').forEach((b) => { b.onclick = () => swapDraft(b.dataset.sw); });
  el.querySelectorAll('[data-ph]').forEach((b) => { b.onclick = () => setPhase(b.dataset.ph); });
  $('cpMail').onclick = () => copy([...new Set(A.ents.filter((e) => e.status === 'ok').map((e) => e.mail))].join(', '));
  $('cpText').onclick = () => copy(`トリケラスリー2歩目の大会ページです。\n${dayUrl()}\n\n・3月27日（土）受付 9:15〜9:45（北島町 北公園）。参加費はおつりのないようにお願いします。\n・当日は、自分のチームを選ぶと試合・コート・時刻が出ます。\n・試合の結果は、勝ったチームが「結果を入力する」から入れます。チームのPIN（6けたの番号。エントリーのページの「申し込みの確認」で見られます。個人でお申し込みの方は、チームが決まったときのメールに書いています）を使います。\n・スコアシートは本部に出してください。`);
  $('pinL').onclick = showPins;
}
const draftName = (id) => { const e = entrants().find((x) => x.id === id); return e ? e.name : id; };
/* 個人チームの保存。本人が「申し込みの確認」でチーム名とPINを見られるよう、メンバーの申し込み（ent の team）にも同時に書く。
   ent は本人と運営だけが読める。参加者は team を書けない（ルールの entOk の hasOnly） */
async function updSolo(fn, label) {
  return run(label, () => B.tx(async (t) => {
    const old = ((await t.get(P('dstaff', 'solo'))) || {}).teams || [], now = fn(old), oldIds = new Set(old.map((x) => x.id));
    const all = now.flatMap((x) => x.members);
    if (new Set(all).size !== all.length) throw new Error('ほかの運営が、同時に同じ人のチームを組みました。画面を確かめてから、もう一度押してください');
    await soloWrite(t, now, old, (es) => { if (now.some((x) => !oldIds.has(x.id) && x.members.some((k) => !es[k] || es[k].status !== 'ok'))) throw new Error('選んだ人の中に、取り消された申し込みがあります。画面を確かめてください'); });
    t.set(P('dstaff', 'solo'), { teams: now });
  }));
}
/* 本人の側の写しがずれていたら、自動でそろえる（前の版で組んだチーム・途中で切れた保存） */
function soloAuto() {
  const L = (A.solo && A.solo.teams) || []; if (!A.entsLoaded || !L.length || A.soloBusy) return;
  const es = {}; A.ents.forEach((e) => { es[e.key] = e; });
  if (!L.some((x) => x.members.some((k) => es[k] && teamSig(soloCopy(L, es, k)) !== teamSig(es[k].team)))) return;
  A.soloBusy = true; soloFix(B).catch(() => {}).then(() => setTimeout(() => { A.soloBusy = false; soloAuto(); }, 5000));
}
/* だれに・何を案内したか。チーム名・PIN・メンバー・アドレスのどれかが変わると「案内まだ」に戻る */
const soloSig = (x, get) => JSON.stringify([x.id, x.name, x.pin, x.members.map((k) => { const e = get(k); return e ? [k, e.status, e.mail, e.rep] : [k]; })]);
const entOf = (k) => A.ents.find((e) => e.key === k);
const soloTold = (x) => !!x.mailed && x.mailSig === soloSig(x, entOf);
/* チームのPINの案内メール。3人のアドレスはお互いに見えないよう BCC にする */
function soloMail(id) {
  const x = ((A.solo && A.solo.teams) || []).find((t) => t.id === id); if (!x) return;
  const M = x.members.map((k) => A.ents.find((e) => e.key === k)).filter((e) => e && e.status === 'ok');
  if (M.length !== x.members.length) { toast('取り消した人がいるチームです。「ばらす」を押して、残りの人で組み直してから案内してください（PINも新しくなります）', true); return; }
  const sig = soloSig(x, entOf);
  const eu = location.origin + location.pathname.replace(/taikai\/admin\/?(index\.html)?$/, '') + (BOX === 'test' ? '?box=test' : '');
  const body = [M.map((e) => e.rep + ' 様').join('\n'), '', '徳島モルックの会です。', 'トリケラスリー2歩目に個人でお申し込みいただいた皆さまの、チームが決まりました。', '',
    '■ チーム', 'チーム名：' + x.name, '部門：' + (x.div === 'ex' ? 'エキスパート' : 'ビギナー'), 'メンバー：' + M.map((e) => e.rep).join('、'), '',
    '■ チームのPIN：' + x.pin, '大会当日、試合の結果をスマホで入れるときに使います。チームの全員が同じ番号です。チームの外の人には見せないでください。', '',
    '■ 申し込みの確認', 'チーム名とPINは、このページの「申し込みの確認」でも見られます。', eu + '#check', '',
    '3月27日（土）、北島町 北公園でお待ちしています。', '', '徳島モルックの会'].join('\n');
  $('ov').hidden = false;
  mailSheet($('ovS'), closeOv, { title: 'チームのPINを案内する', head: `<p><b>${esc(x.name)}</b>（${M.length}人）</p>`, to: M.map((e) => e.mail), bcc: true, subject: '【トリケラスリー2歩目】チームとPINのお知らせ（' + x.name + '）', body, sentLabel: '送った（案内済みにする）',
    valid: () => { const y = soloOf(id); return !!y && soloSig(y, entOf) === sig; },
    onSent: () => run('案内済みにしました', () => B.tx(async (t) => {
      const L = ((await t.get(P('dstaff', 'solo'))) || {}).teams || [], y = L.find((z) => z.id === id), es = {};
      if (y) (await Promise.all(y.members.map((k) => t.get(P('ent', k))))).forEach((e, i) => { es[y.members[i]] = e; });
      if (!y || soloSig(y, (k) => es[k]) !== sig) throw new Error('窓を開いている間に、チームかアドレスが変わりました。もう一度「PINを案内」を開いてください');
      t.set(P('dstaff', 'solo'), { teams: L.map((z) => (z.id === id ? Object.assign({}, z, { mailed: Date.now(), mailSig: sig }) : z)) });
    })) });
}
function makeSolo(div, keys) {
  if (!keys.length) { toast('人を選んでください', true); return; }
  const n = ((A.solo && A.solo.teams) || []).filter((t) => t.div === div).length + 1;
  updSolo((L) => L.concat([{ id: 'S' + randKey(10), div, name: '個人チーム' + n, kana: 'こじんちーむ' + n, members: keys, pin: randPin() }]), 'チームを作りました');
}
function randSolo(div) {
  const used = new Set(((A.solo && A.solo.teams) || []).flatMap((t) => t.members));
  const free = ENG.shuffle(A.ents.filter((e) => e.kind === 'solo' && e.status === 'ok' && e.div === div && !used.has(e.key)).map((e) => e.key), Math.random);
  if (free.length < 3) { toast('3人そろいません', true); return; }
  confirmBox('残りを抽選で組む', `${free.length}人を3人ずつ組みます${free.length % 3 ? `（${free.length % 3}人余ります）` : ''}。`, () => updSolo((L) => { let n = L.filter((t) => t.div === div).length; const add = []; for (let i = 0; i + 3 <= free.length; i += 3) { n++; add.push({ id: 'S' + randKey(10), div, name: '個人チーム' + n, kana: 'こじんちーむ' + n, members: free.slice(i, i + 3), pin: randPin() }); } return L.concat(add); }, '組みました'));
}
/* 参加確定なのに、まだチームに入っていない個人。このまま組み合わせを作ると、その人だけ試合に出られない */
function soloLeft() { const used = new Set(((A.solo && A.solo.teams) || []).flatMap((t) => t.members)); return A.ents.filter((e) => e.kind === 'solo' && e.status === 'ok' && !used.has(e.key)); }
/* 組み合わせを作ったあとに、エントリーが変わっていないか（取り消し・繰り上げ・個人チームの組み直し） */
function entDrift() {
  if (!A.entsLoaded || !A.teams || !(A.teams.rows || []).length || !['wait', 'pair'].includes((A.conf || {}).phase || 'wait')) return null;
  const E = entrants(), ids = new Set(E.map((x) => x.id)), rows = A.teams.rows, on = new Set(rows.map((r) => r.id));
  const gone = rows.filter((r) => !ids.has(r.id)).map((r) => r.name), add = E.filter((x) => !on.has(x.id)).map((x) => x.name);
  const left = soloLeft();
  return gone.length || add.length || left.length ? { gone, add, left } : null;
}
const soloLeftHTML = (L) => `<b>まだチームに入っていない個人が${L.length}人います：</b>${L.map((e) => esc(e.rep)).join('、')}。このままだと、試合に出られません。`;
function drawDraft() {
  if (!entsReady()) return;
  const L = soloLeft(); if (L.length) return confirmBox('組み合わせを作る前に', soloLeftHTML(L) + '先に「1. 個人エントリーのチーム組み」で、チームに入れてください。', drawGo, 'このまま作る');
  return drawGo();
}
function drawGo() {
  const E = entrants(), g = {};
  DIVS2.forEach((div) => { g[div] = ENG.drawGroups(E.filter((x) => x.div === div).map((x) => x.id), div, Math.random); });
  run('下書きを作りました', () => B.batch([{ op: 'set', path: P('dstaff', 'draft'), data: { g: encDraft(g), at: Date.now(), by: A.me.email } }]));
}
function swapDraft(id) {
  if (!A.swap) { A.swap = id; paint(true); return; }
  const a = A.swap; A.swap = null; if (a === id) { paint(true); return; }
  const g = clean(A.draft.g);
  DIVS2.forEach((d) => (g[d] || []).forEach((grp) => grp.forEach((x, i) => { if (x === a) grp[i] = id; else if (x === id) grp[i] = a; })));
  const divOf = (x) => (entrants().find((e) => e.id === x) || {}).div;
  if (divOf(a) !== divOf(id)) { toast('部門が違うチームは入れ替えられません', true); paint(true); return; }
  run('入れ替えました', () => B.batch([{ op: 'set', path: P('dstaff', 'draft'), data: { g: encDraft(g), at: Date.now(), by: A.me.email } }]));
}
function publishDraft() {
  if (!entsReady()) return;
  const E = entrants(), g = A.draft.g, c = A.conf || {};
  const ids = new Set(E.map((x) => x.id)), inDraft = new Set(DIVS2.flatMap((d) => (g[d] || []).flat()));
  const miss = E.filter((x) => !inDraft.has(x.id)), gone = [...inDraft].filter((x) => !ids.has(x));
  if (miss.length || gone.length) { toast('下書きのあとにエントリーが変わりました。もう一度「抽選で組み合わせを作る」を押してください', true); return; }
  if (A.ms.some((m) => m.res)) { toast('結果が入っているので作り直せません', true); return; }
  if (c.phase === 'live') { toast('大会中（結果入力が開いている間）は、組み合わせを作り直せません。先に「準備」の段階を「組み合わせ公開」に戻してください', true); return; }
  confirmBox('組み合わせを公開する', `予選の試合（エキスパート・ビギナー）を作り、当日ページを「組み合わせ公開」にします。参加者に組・コート・時刻が見えます。${soloLeft().length ? `<br><br>${soloLeftHTML(soloLeft())}` : ''}`, async () => {
    const rows = [], pre = [];
    DIVS2.forEach((div) => { (g[div] || []).forEach((grp, gi) => grp.forEach((id, k) => { const e = E.find((x) => x.id === id); rows.push({ id, name: e.name, div, grp: ENG.grpName(div, gi), no: gi * 100 + k + 1 }); })); ENG.buildPre(div, g[div] || [], c).forEach((m) => pre.push(m)); });
    let srvIds = [], mver0 = 0;
    try { mver0 = ((await within(B.get(P('dconf', 'main')), 15000)) || {}).mver || 0; srvIds = (await within(B.list(ROOT + '/dm'), 20000)).map((m) => m.id); } catch (e) { toast(errText2(e), true); return; }
    const keep = new Set(pre.map((m) => m.id)), touch = [...new Set(srvIds.concat(pre.map((m) => m.id)))];
    if (pre.length + E.length + touch.length - keep.size + 3 > 490) { toast('試合の数が多すぎて、1回で書けません（Claudeに相談してください）', true); return; }
    let why = '';
    const ok = await run('', () => B.tx(async (t) => {
      const c2 = (await t.get(P('dconf', 'main'))) || {};
      const cur = []; for (const id of touch) cur.push([id, await t.get(P('dm', id))]);
      why = (c2.mver || 0) !== mver0 ? 'ほかの運営が、同時に組み合わせや本戦を作りました。画面を確かめてから、もう一度押してください' : c2.phase === 'live' ? 'ほかの運営が大会を始めた（結果入力を開いた）ので、作り直しをやめました' : cur.some(([, d]) => d && d.res) ? '結果が入っているので作り直せません' : '';
      if (why) return;
      cur.forEach(([id, d]) => { if (d && !keep.has(id)) t.delete(P('dm', id)); });
      pre.forEach((m) => { const d = clean(m); delete d.id; d.gk = m.div + '-' + m.grp; d.br = ''; d.res = null; d.none = false; d.lock = false; d.uat = TS; t.set(P('dm', m.id), d); });
      E.forEach((x) => t.set(P('dsec', x.id), { pin: String(x.pin) }));
      t.set(P('dconf', 'teams'), { rows, at: Date.now() });
      t.update(P('dconf', 'main'), { mver: mver0 + 1, phase: 'pair', ex: { stage: 'pre', top: [], wait: '' }, bg: { stage: 'pre', top: [], wait: '' } });
    }));
    if (!ok) return;
    if (why) { toast(why, true); return; }
    toast('公開しました');
    log('組み合わせの公開', { ex: (g.ex || []).length, bg: (g.bg || []).length });
  });
}
async function showPins() {
  if (!entsReady()) return;
  const E = entrants();
  $('pinBox').innerHTML = `<table class="tbl"><thead><tr><th>部門</th><th>組</th><th>チーム</th><th>PIN</th></tr></thead><tbody>${E.sort((a, b) => a.div.localeCompare(b.div) || (T.byId[a.id] || {}).no - (T.byId[b.id] || {}).no).map((x) => `<tr><td>${SHORT[x.div]}</td><td>${(T.byId[x.id] || {}).grp || ''}</td><td>${esc(x.name)}</td><td><b>${esc(x.pin)}</b></td></tr>`).join('')}</tbody></table><p class="note">本部の人だけが見てください。</p>`;
}

/* ===== 請求（キャンセル料・天候で中止のとき） ===== */
const FEE = { team: 3000, solo: 1000 };
const DAY0 = Date.parse('2027-03-27T00:00:00+09:00');
function cancelFee(e) {
  if (e.status !== 'cancel' || !e.cancelAt || e.inv) return 0;
  if (e.wno > 0 && !e.upAt) return 0; // キャンセル待ちのまま（一度も参加確定になっていない）取り消した人には請求しない
  const left = DAY0 - e.cancelAt, full = FEE[e.kind];
  if (left > 27 * 86400e3) return 0; // 1か月前まで無料（2月27日のうちまで）
  if (left > 7 * 86400e3) return full / 2; // 3月19日のうちまで半額
  return full;
}
function paneBill() {
  const el = $('pane'), b = A.bill || { rows: {} }, stop = b.stop || {};
  const ok = A.ents.filter((e) => e.status === 'ok'), free = A.ents.filter((e) => e.inv);
  const rows = []; /* 招待のチームには、どの請求も出さない（中止のときに割るチームの数には入れるので、ほかのチームの額は変わらない） */
  if (stop.on) {
    const nTeam = ok.filter((e) => e.kind === 'team').length + ok.filter((e) => e.kind === 'solo').length / 3, per = nTeam ? Math.ceil((stop.total || 0) / nTeam) : 0;
    ok.filter((e) => !e.inv).forEach((e) => rows.push({ e, kind: '天候で中止', amt: e.kind === 'team' ? per : Math.ceil(per / 3) }));
  }
  A.ents.filter((e) => e.status === 'cancel').forEach((e) => { const f = cancelFee(e); if (f) rows.push({ e, kind: 'キャンセル料（' + fmtDT(e.cancelAt) + '取り消し）', amt: f }); });
  if (A.conf && A.conf.phase === 'done' && A.teams) ok.filter((e) => !e.inv).forEach((e) => { const tid = e.kind === 'team' ? e.key : ((A.solo && A.solo.teams || []).find((t) => t.members.includes(e.key)) || {}).id; if (tid && !recvAt(tid)) rows.push({ e, kind: '無断欠場', amt: FEE[e.kind] }); });
  const R = (k) => b.rows[k] || {};
  const sum = rows.reduce((a, r) => a + (R(r.e.key + '|' + r.kind).amt != null ? R(r.e.key + '|' + r.kind).amt : r.amt), 0), paid = rows.filter((r) => R(r.e.key + '|' + r.kind).paid).length;
  el.innerHTML = `<p class="note">キャンセル料：2月27日まで無料、2月28日〜3月19日は半額、3月20日から（当日の無断欠場を含む）全額。支払いは振込かPayPay。</p>${free.length ? `<p class="note">招待（請求しない）：${free.map((e) => esc(e.name)).join('、')}</p>` : ''}
    <h2 class="bar">天候で中止になったとき</h2><label class="ck"><input type="checkbox" id="stOn" ${stop.on ? 'checked' : ''}> 中止になった（かかった実費をチーム数で割って請求。個人はその3分の1）</label><label class="fl">かかった実費の合計（円）<input id="stT" inputmode="numeric" value="${stop.total || ''}"></label><button type="button" class="btn sub" id="stSave">保存</button>
    <h2 class="bar">請求の一覧（${rows.length}件・合計 ${sum.toLocaleString()}円・支払い済み ${paid}件）</h2>
    ${rows.map((r) => { const k = r.e.key + '|' + r.kind, x = R(k); return `<div class="rx ${x.paid ? 'ok' : ''}" data-bk="${esc(k)}"><span class="nm">${esc(r.e.kind === 'team' ? r.e.name : r.e.rep)}<small>${esc(r.e.no)}・${esc(r.kind)}</small><br><small>${esc(r.e.rep)}　${esc(r.e.phone)}　${esc(r.e.mail)}</small><br><label>金額 <input class="memo" data-b="amt" inputmode="numeric" value="${x.amt != null ? x.amt : r.amt}" style="max-width:7rem"></label> <select class="memo" data-b="how" style="max-width:8rem"><option value="">払い方</option><option ${x.how === '振込' ? 'selected' : ''}>振込</option><option ${x.how === 'PayPay' ? 'selected' : ''}>PayPay</option></select> <input class="memo" data-b="memo" placeholder="メモ" value="${esc(x.memo || '')}"></span><button type="button" class="rbtn" data-bp>${x.paid ? '支払い済み' : '未払い'}</button></div>`; }).join('') || '<p class="note">いまは請求するものがありません。</p>'}`;
  $('stSave').onclick = () => updBill((x) => { x.stop = { on: $('stOn').checked, total: Number($('stT').value) || 0 }; }, '保存しました');
  el.querySelectorAll('[data-bk]').forEach((box) => {
    const k = box.dataset.bk;
    const save = (paidToggle) => updBill((x) => { const r = Object.assign({}, x.rows[k] || {}); box.querySelectorAll('[data-b]').forEach((i) => { r[i.dataset.b] = i.dataset.b === 'amt' ? Number(i.value) || 0 : i.value; }); if (paidToggle) r.paid = !r.paid; x.rows[k] = r; }, paidToggle ? '変えました' : '');
    box.querySelector('[data-bp]').onclick = () => save(true);
    box.querySelectorAll('[data-b]').forEach((i) => { i.onchange = () => save(false); });
  });
}
function updBill(fn, label) { return run(label, () => B.tx(async (t) => { const x = (await t.get(P('dstaff', 'bill'))) || { rows: {} }; const y = clean(x); delete y.id; y.rows = y.rows || {}; fn(y); t.set(P('dstaff', 'bill'), y); })); }

/* ===== データ表：まとめて見る・Excelで保存・控え ===== */
function paneData() {
  const el = $('pane');
  const logs = A.logs || [];
  el.innerHTML = `<div class="row"><button type="button" class="btn main" id="xl">Excelで保存（チーム・全試合・順位）</button><button type="button" class="btn sub" id="js">控え（JSON）を保存</button></div><p class="note">Excelのファイルは、Googleスプレッドシートでも開けます。未入力の試合は赤で出ます。</p>
    <h2 class="bar">チーム</h2><div class="tblw"><table class="tbl"><thead><tr><th>部門</th><th>組</th><th>チーム</th><th>受付</th><th>全体順位</th></tr></thead><tbody>${T.teams.map((t) => `<tr><td>${SHORT[t.div]}</td><td>${t.grp || ''}</td><td>${esc(t.name)}${t.out ? '（欠席）' : ''}</td><td>${recvAt(t.id) ? fmtTime(recvAt(t.id)) : '<b class="bad">未</b>'}</td><td>${t.orank || ''}</td></tr>`).join('')}</tbody></table></div>
    <h2 class="bar">操作の記録</h2><button type="button" class="btn sub" id="lg">最近の操作を読む</button><div id="lgBox">${logs.map((l) => `<p class="note">${fmtTime(l.at)} ${esc(l.by)}：${esc(l.what)}${l.mid ? '（' + esc(l.mid) + '）' : ''}${l.mid && l.before ? ` <button type="button" class="lnk" data-undo="${esc(l.id)}">この前の状態に戻す</button>` : ''}</p>`).join('')}</div>`;
  $('xl').onclick = saveXlsx; $('js').onclick = () => download('トリケラスリー2歩目_当日_' + stamp() + '.json', JSON.stringify({ conf: A.conf, teams: A.teams, ties: A.ties, ms: A.ms, recv: A.recv, solo: A.solo, final: A.final }, null, 1), 'application/json');
  $('lg').onclick = async () => { try { const L = await B.list(ROOT + '/log'); A.logs = L.filter((x) => x.day).sort((a, b) => b.at - a.at).slice(0, 60); paint(true); } catch (e) { toast('読めませんでした', true); } };
  el.querySelectorAll('[data-undo]').forEach((b) => { b.onclick = () => { const l = A.logs.find((x) => x.id === b.dataset.undo); const m = A.ms.find((x) => x.id === l.mid); if (!m) return; confirmBox('元に戻す', `${esc(slotName(m))} を、この操作の前の状態（${l.before.none ? '試合なし' : l.before.res ? decRes(l.before.res).s.map((x) => x.join('-')).join('、') : '未入力'}）に戻します。`, async () => {
      const snap0 = sj({ res: m.res ? encRes(m.res) : null, none: !!m.none, teams: m.teams || [] }); let stale = false;
      if (l.before.res && sj(l.before.res.teams || []) !== sj(m.teams || [])) { toast('対戦が変わっているので、前の結果には戻せません', true); return; }
      if (!l.after || !('res' in l.after || 'none' in l.after)) { toast('この記録からは戻せません。「試合・修正」で直してください', true); return; }
      const afterRes = 'res' in l.after ? l.after.res || null : (l.before.res || null), afterNone = 'none' in l.after ? !!l.after.none : !!l.before.none;
      if (sj(m.res ? encRes(m.res) : null) !== sj(afterRes) || !!m.none !== afterNone) { toast('この操作のあとに、別の直しが入っています。いまの内容から直してください', true); return; }
      const nextRes = A.ms.filter((x) => ((x.src || []).includes('w:' + m.id) || (m.st === 'low' && x.st === 'low' && x.div === m.div && x.rnd === m.rnd + 1)) && x.res);
      const wNow = (ENG.outcome(m, rankOf).order || [])[0], wBack = l.before.res ? (ENG.outcome(Object.assign({}, m, { res: decRes(l.before.res) }), rankOf).order || [])[0] : null;
      if (nextRes.length && wNow !== wBack) { toast('勝者が変わり、次の試合にもう結果があるので戻せません。「試合・修正」で直してください', true); return; }
      if (!l.uv) { toast('この記録からは戻せません（古い記録）。「試合・修正」で直してください', true); return; }
      let nxt = false;
      const ok = await run('', () => B.tx(async (t) => {
        const d = await t.get(P('dm', m.id));
        const nx = []; if (wNow !== wBack) for (const x of nextIdsOf(m)) nx.push(await t.get(P('dm', x)));
        if (!d || (d.uv || 0) !== l.uv || sj({ res: d.res ? encRes(decRes(d.res)) : null, none: !!d.none, teams: d.teams || [] }) !== snap0) { stale = true; return; }
        if (nx.some((x) => x && x.res)) { nxt = true; return; }
        t.update(P('dm', m.id), { res: l.before.res ? encRes(decRes(l.before.res)) : null, none: !!l.before.none, uat: TS, uv: (d.uv || 0) + 1 }); t.delete(P('dproof', m.id));
      }));
      if (ok && nxt) { toast('勝者が変わり、次の試合にもう結果があるので戻せません。「試合・修正」で直してください', true); return; }
      if (ok && stale) { toast('この試合は、ほかの人がそのあと変えました。今の内容を確かめてください', true); return; }
      if (ok) { toast('戻しました'); log('元に戻す', { mid: m.id }); }
    }); }; });
}
function download(name, data, type) { const blob = data instanceof Blob ? data : new Blob([data], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
function stamp() { const t = jst(Date.now()); const p = (n) => String(n).padStart(2, '0'); return t.y + p(t.mo) + p(t.d) + '_' + p(t.h) + p(t.mi); }
function saveXlsx() {
  const h = (a) => a.map((v) => ({ v, s: 'h' }));
  const teams = [h(['部門', '組', 'チーム', '受付', '全体順位', '欠席'])].concat(T.teams.map((t) => [SHORT[t.div], t.grp || '', t.name, recvAt(t.id) ? fmtTime(recvAt(t.id)) : { v: '未', s: 'red' }, t.orank || '', t.out ? '欠席' : '']));
  const ms = [h(['部門', '試合', '時刻', '組', 'コート', 'チーム1', 'チーム2', 'チーム3', 'セットの得点', '勝ちセット', '得点', '勝ち', '入れた人'])].concat(A.ms.filter((m) => !m.bye).sort((a, b) => a.id.localeCompare(b.id)).map((m) => { const oc = ENG.outcome(m, rankOf), t = m.teams || []; return [SHORT[m.div], mName(m), mWhen(m, A.conf), m.grp || '', m.court || '', tn(t[0]), tn(t[1]), t[2] ? tn(t[2]) : '', m.none ? '試合なし' : m.res ? m.res.s.map((s) => s.join('-')).join(' / ') : { v: '未入力', s: 'red' }, oc.ok ? oc.wins.join('-') : '', oc.ok ? oc.pts.join('-') : '', oc.order ? tn(oc.order[0]) : '', m.res ? (m.res.by === 'staff' ? '本部' : tn(m.res.by)) : '']; }));
  const rk = [h(['部門', '組', '順位', 'チーム', '勝ちセット', '総得点', '失点', '試合', '決着待ち'])];
  DIVS2.forEach((d) => { const tb = tablesOf(d); Object.keys(tb).forEach((g) => tb[g].rows.forEach((r) => rk.push([SHORT[d], g, r.rank, tn(r.id), r.sw, r.pf, r.pa, r.played, r.pend ? '決着待ち' : '']))); });
  download('トリケラスリー2歩目_当日_' + stamp() + '.xlsx', buildXlsx([{ name: 'チーム', rows: teams, freeze: 1 }, { name: '全試合', rows: ms, freeze: 1 }, { name: '順位', rows: rk, freeze: 1 }]), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

/* ===== 大会の設定 ===== */
function paneConf() {
  const el = $('pane'), c = A.conf; if (!c) { el.innerHTML = ''; return; }
  const need = Math.max(0, ...A.ms.map((m) => m.court || 0));
  el.innerHTML = `<h2 class="bar">紙のスコアシート</h2><label class="ck"><input type="checkbox" id="sh" ${c.sheet !== false ? 'checked' : ''}> 使う（結果を送ったあと、紙の提出の案内を出す）</label>
    <h2 class="bar">コート</h2><div class="row2"><label class="fl">設営する面数<input id="cs" inputmode="numeric" value="${c.courtsSet || 42}"></label><p class="need">組み合わせに<br>必要な数：<b>${need}</b>面</p></div>${need > (c.courtsSet || 42) ? '<p class="warn">コートが足りません。</p>' : ''}
    <p class="note">予選は1組に、エキスパート3面・ビギナー2面を使います。始めの番号は、組み合わせを作る前なら変えられます。</p>
    <h3 class="rh">予選コートの始めの番号</h3>
    <div class="row2"><label class="fl">エキスパート<input id="cbE" inputmode="numeric" value="${((c.court || {}).ex || {}).base || 1}"></label><label class="fl">ビギナー<input id="cbB" inputmode="numeric" value="${((c.court || {}).bg || {}).base || 31}"></label></div>
    <div class="row"><button type="button" class="btn main" id="cSave">保存する</button></div>
    <h2 class="bar">会場図の本部とトイレ</h2><p class="note">置くものを選んで、コートのまわりの「＋」を押します。もう一度押すと消えます。参加者の「次の試合」のコート図に出ます。</p>
    <div class="gsel"><button type="button" class="gb2 ${A.mpk !== 'wc' ? 'on' : ''}" data-mpk="hq">本部</button><button type="button" class="gb2 ${A.mpk === 'wc' ? 'on' : ''}" data-mpk="wc">トイレ</button></div>${courtHTML(c, {}, true)}`;
  el.querySelectorAll('[data-mpk]').forEach((b) => { b.onclick = () => { A.mpk = b.dataset.mpk; paint(true); }; });
  el.querySelectorAll('[data-mp]').forEach((b) => { b.onclick = () => { const k = A.mpk === 'wc' ? 'wc' : 'hq', v = Number(b.dataset.mp), to = ((c.map || {})[k] || 0) === v ? 0 : v; updConf((n) => { n.map = Object.assign({}, n.map, { [k]: to }); }, (k === 'hq' ? '本部' : 'トイレ') + (to ? 'を' + MAP_POS[to - 1] + 'に置きました' : 'を消しました')); }; });
  $('cSave').onclick = () => updConf((n) => { n.sheet = $('sh').checked; n.courtsSet = Number($('cs').value) || 42; n.court = { ex: { base: Number($('cbE').value) || 1, per: 3 }, bg: { base: Number($('cbB').value) || 31, per: 2 } }; }, '保存しました');
}
/* ===== システム ===== */
async function checkRules() { try { await B.get('rulesVer/' + RULES_NO); A.rulesOk = true; } catch (e) { A.rulesOk = e && e.code === 'permission-denied' ? false : null; } if (A.tab === 'sys') paint(); }
function paneSys() {
  const el = $('pane');
  el.innerHTML = `<h2 class="bar">版</h2><p>この画面の版：${esc(VER)}（参加者の画面も同じ版）。「最新にする」で確かめられます。</p>
    <h2 class="bar">データを守るルール</h2><p class="rulestate ${A.rulesOk ? 'ok' : 'old'}">${A.rulesOk ? `大会当日のデータを守るルール（版${RULES_NO}）が公開されています` : A.rulesOk === false ? `ルールが古いままです（版${RULES_NO}が必要）。エントリーの運営画面の「システム」で「ルールを公開」を押してください` : '確かめられませんでした'}</p>
    <div class="row"><a class="btn sub" href="../../admin/${BOX === 'test' ? '?box=test' : ''}">エントリーの運営画面を開く</a><button type="button" class="btn sub" id="rc">もう一度確かめる</button></div>
    <h2 class="bar">運営メンバー</h2><p class="note">運営メンバーの追加・削除は、エントリーの運営画面の「設定」で持ち主（丸岡さん）が行います（同じ名簿です）。</p>
    ${BOX === 'test' ? `<h2 class="bar">練習データを消す</h2><p class="note">練習用の大会（box=test）の当日のデータを全部消します。本番には触れません。</p><button type="button" class="btn danger" id="wipe">練習の当日データを消す</button>` : ''}
    <h2 class="bar">ログアウト</h2><button type="button" class="btn sub" id="lo">ログアウト</button>`;
  $('rc').onclick = checkRules; $('lo').onclick = () => B.logout();
  if ($('wipe')) $('wipe').onclick = () => confirmBox('練習の当日データを消す', '練習用の大会の試合・チーム・PIN・受付・設定を消します。', async () => {
    /* 試合・PIN・送信の控えは、画面の一覧ではなくサーバーにあるものを全部消す（前は PIN と控えが残っていた） */
    const ids = async (col) => (await B.list(ROOT + '/' + col)).map((d) => d.id);
    const [dm, dsec, dproof] = await Promise.all([ids('dm'), ids('dsec'), ids('dproof')]);
    const w = dm.map((id) => ({ op: 'delete', path: P('dm', id) })).concat(dsec.map((id) => ({ op: 'delete', path: P('dsec', id) })), dproof.map((id) => ({ op: 'delete', path: P('dproof', id) })),['main', 'teams', 'ties', 'final', 'board_ex', 'board_bg'].map((d) => ({ op: 'delete', path: P('dconf', d) })), ['recv', 'draft', 'solo', 'bill', 'tundo'].map((d) => ({ op: 'delete', path: P('dstaff', d) })));
    (await B.list(ROOT + '/ent')).filter((x) => x.team).forEach((x) => w.push({ op: 'update', path: P('ent', x.id || x.key), data: { team: null } })); // 本人の確認の画面に、消したチームのPINを残さない
    for (let i = 0; i < w.length; i += 400) await run('', () => B.batch(w.slice(i, i + 400)));
    toast('消しました');
  });
}
$('ov').addEventListener('click', (e) => { if (e.target === $('ov')) closeOv(); });
window.__t3a = { A, get B() { return B; }, ENG, endSlot, startNow, undoTime, undoTop, resetPlan, sfToggle, cancelFee, readGridLoose, toggleLate, absOf, autoWork, confirmPre, publishDraft, drawDraft, setPhase, openEdit, toggleRecv, slotsOf, updConf, knobSet, nowMin: () => (serverNow() - dayStartOf(A.conf)) / 60000 };
boot();
