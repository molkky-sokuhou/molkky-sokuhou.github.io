/* ===== 大会当日：参加者の画面 =====
   読むもの：dconf/main（段階・お知らせ・時刻）、dconf/teams、dconf/ties、dconf/final、自分の組の試合、自分の部門のトーナメント。
   ほかの組と全部の試合は、運営画面が作るまとめ（dconf/board_ex・board_bg）を開いたときに1回読む。
   結果の送信は「送る前に端末へ保存 → サーバーの返事で届いたと分かったら消す」。返事が10秒来なければ「まだ届いていません」 */
const D = { B: null, conf: undefined, teams: null, ties: {}, final: null, me: '', grp: [], brk: {}, board: {}, tab: 'me', lastAt: 0, err: false, subs: {}, sending: {}, modal: null, view: { grp: '', div: '' } };
const QK = 't3d_q_' + BOX, MK = 't3d_me_' + BOX;
const PK = (t) => 't3d_pin_' + BOX + '_' + t;
const SEND_MS = 10000;
const within = (p, ms) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj({ code: 'timeout' }), ms))]);
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const lsSet = (k, v) => { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
/* PINはこの端末に2日だけ覚える（「PINを消す」でいつでも消せる） */
function getPin(t) { const x = lsGet(PK(t)); return x && x.at > Date.now() - 2 * 86400e3 ? x.pin : ''; }
function setPin(t, pin) { lsSet(PK(t), pin ? { pin, at: Date.now() } : null); }
function qAll() { return lsGet(QK) || {}; }
function qPut(mid, e) { const q = qAll(); q[mid] = e; return lsSet(QK, q); }
function qDel(mid, n) { const q = qAll(); if (q[mid] && (!n || q[mid].n === n)) { delete q[mid]; lsSet(QK, q); } }

/* ===== 読み込み ===== */
async function boot() {
  initTheme();
  if (BOX === 'test') $('prevBar').hidden = false;
  initVersion(() => !D.modal && !Object.keys(D.sending).length);
  syncClock();
  D.me = lsGet(MK) || '';
  try { D.B = await within(backend(), 20000); } catch (e) { $('boot').innerHTML = '<p class="bad">読み込めませんでした。電波を確かめて、もう一度開いてください。</p><button type="button" class="btn main" onclick="location.reload()">もう一度読み込む</button>'; return; }
  D.subs.conf = D.B.subDoc(ROOT + '/dconf/main', (c) => { D.conf = c; touch(); onConf(); }, onErr);
  window.addEventListener('online', () => { net(); flushQ(); });
  window.addEventListener('offline', net);
  setInterval(() => { flushQ(); renderClock(); renderFresh(); }, 20000);
  setTimeout(() => { if (D.conf === undefined) $('boot').innerHTML = '<p class="note">時間がかかっています。電波の弱い所では、少し待ってください。</p><button type="button" class="btn sub" onclick="location.reload()">もう一度読み込む</button>'; }, 12000);
}
function touch() { D.lastAt = Date.now(); D.err = false; renderFresh(); net(); }
function onErr(e) { D.err = true; renderFresh(); net(); if (e && e.code === 'permission-denied' && D.conf && D.conf.phase === 'wait') return; }
function net() {
  const off = !navigator.onLine;
  $('net').textContent = off ? '電波なし' : D.err ? '更新が止まっています' : '';
  $('net').className = 'net' + (off || D.err ? ' bad' : '');
}
function renderFresh() {
  const el = $('fresh'); if (!el || !D.lastAt) return;
  const old = Date.now() - D.lastAt > 120000 && (D.err || !navigator.onLine);
  el.textContent = fmtTime(D.lastAt) + '時点の内容' + (old ? '（更新が止まっています。電波の良い所で開き直してください）' : '');
  el.className = 'fresh' + (old ? ' bad' : '');
}
function onConf() {
  $('boot').hidden = true;
  const c = D.conf;
  if (!c || !c.phase || c.phase === 'wait') { showWait(); return; }
  $('waitBox').hidden = true;
  if (!D.subs.teams) {
    D.subs.teams = D.B.subDoc(ROOT + '/dconf/teams', (x) => { setTeams((x && x.rows) || []); D.teams = T.teams; touch(); resubMine(); render(); }, onErr);
    D.subs.ties = D.B.subDoc(ROOT + '/dconf/ties', (x) => { D.ties = x || {}; touch(); render(); }, onErr);
    D.subs.fin = D.B.subDoc(ROOT + '/dconf/final', (x) => { D.final = x; render(); }, onErr);
  }
  resubMine();
  renderNotice(); renderClock(); render();
  flushQ();
}
function showWait() {
  $('appBox').hidden = true; $('pickBox').hidden = true; document.body.classList.remove('picked');
  const w = $('waitBox'); w.hidden = false;
  w.innerHTML = `<div class="state"><p class="big">公開待ち</p><p>このページは、大会の前日ごろに<wbr>公開します。<wbr>いまは準備中で、<wbr>エラーでは<wbr>ありません。</p><p class="note">大会は2027年3月27日（土）、北島町の北公園です。お知らせはオープンチャットで行います。</p></div>`;
  renderNotice(); renderClock();
  { w.insertAdjacentHTML('beforeend', `<details class="reg"><summary>当日のタイムスケジュール（予定）</summary>${ganttHTML(D.conf || {}, ['ex', 'bg'])}</details><p class="ylinks"><a href="../youkou-ex.html">エキスパートの部の要項</a><a href="../youkou-bg.html">ビギナーの部の要項</a></p>`); }
}
/* 自分の組・自分の部門のトーナメントだけを受け取る */
function resubMine() {
  const me = T.byId[D.me];
  const want = {};
  if (me && me.grp) want.grp = me.div + '-' + me.grp;
  if (me && D.conf && D.conf[me.div] && ['main', 'done'].includes(D.conf[me.div].stage)) { want.top = me.div + '-top'; want.low = me.div + '-low'; }
  ['grp', 'top', 'low'].forEach((k) => {
    const cur = D.subs['m_' + k];
    if (cur && cur.key === want[k]) return;
    if (cur) cur.off();
    delete D.subs['m_' + k];
    if (!want[k]) { if (k === 'grp') D.grp = []; else delete D.brk[k]; return; }
    const off = D.B.subWhere(ROOT + '/dm', k === 'grp' ? 'gk' : 'br', want[k], (rows, meta) => { rows.forEach(decM); if (k === 'grp') D.grp = rows; else D.brk[k] = rows; if (meta && meta.cache) { D.err = true; renderFresh(); net(); } else touch(); render(); }, onErr);
    D.subs['m_' + k] = { key: want[k], off };
  });
}

/* ===== 本部より（流れる帯）と時間 ===== */
function renderNotice() {
  const n = D.conf && D.conf.notice, me = T.byId[D.me];
  const show = n && n.t && (!n.div || n.div === 'all' || !me || me.div === n.div);
  $('notice').hidden = !show;
  if (show) { $('noticeT').textContent = n.t + (n.at ? '（' + fmtTime(n.at) + '）' : ''); }
}
function renderClock() {
  const el = $('clock'); if (!D.conf || !D.conf.phase || D.conf.phase === 'wait') { el.hidden = true; return; }
  const me = T.byId[D.me], divs = me ? [me.div] : ['ex', 'bg'], now = serverNow();
  const out = divs.map((d) => {
    const { cur, next, m } = nowSlots(d, D.conf, now);
    if (!cur && !next) return '';
    const head = divs.length > 1 ? `<b class="dv ${d}">${SHORT[d]}</b> ` : '';
    let s = '';
    if (cur) s += `<p class="cnow">${head}いま：${esc(cur.label)}　${ENG.hm(cur.start)}〜${ENG.hm(cur.end)}<span class="left">${cur.key === 'lunch' ? '' : '終了まで'}${leftText(cur.end - m)}</span></p>`;
    if (next) s += `<p class="cnext">${cur ? '' : head}次：${esc(next.label)}　${ENG.hm(next.start)}から（${leftText(next.start - m)}）</p>`;
    return s;
  }).join('');
  el.hidden = false;
  el.innerHTML = out + (D.conf.timeAt && Date.now() - D.conf.timeAt < 30 * 60000 ? `<p class="tchg">時間が変わりました（${fmtTime(D.conf.timeAt)}）</p>` : '')
    + `<button type="button" class="tbtn ttbtn" id="ttOpen" aria-expanded="${D.tt ? 'true' : 'false'}">${D.tt ? 'タイムスケジュールを閉じる' : 'タイムスケジュールを見る'}</button>`;
  $('ttOpen').onclick = () => { D.tt = !D.tt; renderClock(); if (D.tt) $('ttBox').scrollIntoView({ block: 'nearest' }); };
  renderTT();
}
/* タイムスケジュール：自分の部門を上に。運営が時刻を動かすと、ここのバーも動く */
function renderTT() {
  const box = $('ttBox'); if (!box) return;
  box.hidden = !D.tt || !D.conf;
  if (box.hidden) return;
  const me = T.byId[D.me], divs = me ? [me.div, me.div === 'ex' ? 'bg' : 'ex'] : ['ex', 'bg'];
  box.innerHTML = `<h2 class="bar">タイムスケジュール</h2><p class="note">本部が時刻を動かすと、ここも変わります。点線の枠は、はじめの予定です。</p>${ganttHTML(D.conf, divs)}`;
}

/* ===== 画面 ===== */
function render() {
  if (!D.conf || D.conf.phase === 'wait' || !D.teams) return;
  renderNotice(); renderClock();
  if (!T.byId[D.me]) { renderPick(); return; }
  $('pickBox').hidden = true; $('appBox').hidden = false; document.body.classList.add('picked'); // チームを選んだら見出しを小さくして、自分の試合を上に
  const me = T.byId[D.me];
  $('meBar').innerHTML = `<p class="myteam"><span class="tag ${me.div}">${SHORT[me.div]}</span> <b>${esc(me.name)}</b>${gShow(me.grp) ? ` <span class="g">${me.grp}組</span>` : ''}</p><p class="mylinks"><button type="button" class="lnk" id="chgTeam">チームを変える</button>${getPin(me.id) ? '<button type="button" class="lnk" id="clrPin">このスマホからPINを消す</button>' : ''}</p>`;
  $('chgTeam').onclick = () => { D.me = ''; lsSet(MK, null); resubMine(); render(); };
  if ($('clrPin')) $('clrPin').onclick = () => { setPin(me.id, ''); toast('このスマホからPINを消しました'); render(); };
  const gt = document.querySelector('.dtabs [data-tab=grp]'); if (gt) gt.textContent = me.grp === ENG.ALL ? '順位' : '組';
  document.querySelectorAll('.dtabs [data-tab]').forEach((b) => { b.setAttribute('aria-selected', b.dataset.tab === D.tab ? 'true' : 'false'); b.onclick = () => { D.tab = b.dataset.tab; if (D.tab === 'all' || (D.tab === 'grp' && D.view.grp && D.view.grp !== me.grp)) loadBoard(D.view.div || me.div); render(); window.scrollTo({ top: $('meBar').offsetTop - 8 }); }; });
  document.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== D.tab; });
  if (D.tab === 'me') renderMe(); else if (D.tab === 'grp') renderGrp(); else if (D.tab === 'all') renderAll(); else renderBrk();
}
function renderPick() {
  $('appBox').hidden = true; document.body.classList.remove('picked');
  const el = $('pickBox'); el.hidden = false;
  const q = (el.querySelector('#pq') || {}).value || '';
  const list = (div) => T.teams.filter((t) => t.div === div && !t.out && (!q || t.name.toLowerCase().includes(q.toLowerCase()))).sort((a, b) => (a.grp || '').localeCompare(b.grp || '') || a.name.localeCompare(b.name, 'ja'));
  if (!el.querySelector('#pq')) {
    el.innerHTML = `<h2 class="bar">あなたのチームを選んでください</h2><p class="note">選ぶと、自分の試合・コート・時刻が大きく出ます。見るだけならPINはいりません。</p><label class="fl">チーム名でさがす<input id="pq" autocomplete="off"></label><div id="pl"></div>`;
    $('pq').oninput = () => renderPick();
  }
  $('pl').innerHTML = ['ex', 'bg'].map((d) => { const L = list(d); return L.length ? `<h3 class="dvh ${d}">${SHORT[d]}の部</h3><ul class="pick-l">${L.map((t) => `<li><button type="button" class="pk" data-id="${esc(t.id)}"><b>${esc(t.name)}</b>${gShow(t.grp) ? `<small>${t.grp}組</small>` : ''}</button></li>`).join('')}</ul>` : ''; }).join('') || '<p class="note">見つかりません。チーム名を確かめてください。</p>';
  $('pl').querySelectorAll('.pk').forEach((b) => { b.onclick = () => { D.me = b.dataset.id; lsSet(MK, D.me); D.tab = 'me'; resubMine(); render(); window.scrollTo({ top: 0 }); }; });
}
/* 自分のチームの試合（予選＋本戦・下位） */
function myMatches() {
  const me = T.byId[D.me]; if (!me) return [];
  const all = D.grp.concat(D.brk.top || [], D.brk.low || []).filter((m) => (m.teams || []).includes(me.id));
  const st = (m) => { const s = slotOfKey(m.div, m.slot, D.conf); return s ? s.start : 9999; };
  return all.sort((a, b) => st(a) - st(b) || a.id.localeCompare(b.id));
}
const rankOfAll = (id) => (T.byId[id] || {}).orank || 9999;
function canInput(m) {
  return D.conf.phase === 'live' && !m.res && !m.none && !m.lock && (m.teams || []).length >= 2 && (m.teams || []).includes(D.me);
}
function lockText(m) {
  if (m.lockWhy === 'ref') return '決勝は審判が結果を入れます';
  if (m.lockWhy === 'tie') return '本部で同点の決着（モルックアウト）待ちです。決まると入力できます';
  if (m.lock) return '本部の確認待ちです（いまは入力できません）';
  return '';
}
function matchCard(m, big) {
  if (m.bye) return `<article class="mc fin"><p class="mh"><span class="mn">${esc(mName(m))}</span></p><p class="vs">シード（この回は試合がなく、次の回へ進みます）</p></article>`;
  const me = D.me, q = qAll()[m.id], opp = m.teams.filter((t) => t !== me), s = slotOfKey(m.div, m.slot, D.conf);
  const oc = ENG.outcome(m, rankOfAll), k = m.teams.indexOf(me);
  let res = '';
  if (m.none) res = `<p class="rs none">試合なし（欠場）</p>`;
  else if (m.res && oc.ok) {
    const mark = oc.order ? (oc.order[0] === me ? '<b class="mk win">○ 勝ち</b>' : '<b class="mk lose">× 負け</b>') : oc.done ? '<b class="mk draw">△ 引き分け</b>' : '';
    const setTxt = (i) => m.res.s.map((x, j) => x[i] + ((m.res.dq && (m.res.dq[j] || []).includes(i)) ? '<small>失格</small>' : '') + (m.res.p && j === m.res.s.length - 1 ? '<small>途中</small>' : '')).join('<i>・</i>');
    res = `<div class="rs">${mark}<ul class="sc2">${m.teams.map((t, i) => `<li class="${t === me ? 'me' : ''}"><b class="tnm">${esc(tn(t))}</b><span>セットの得点 ${setTxt(i)}</span><span>勝ちセット <b>${oc.wins[i]}</b>　合計 <b>${oc.pts[i]}</b>点</span></li>`).join('')}</ul>
      <p class="by">${m.res.by === me ? '自分のチーム' : esc(tn(m.res.by))}が入れました${m.res.late ? '（遅刻のため、受付していたチームが2セットとも50-0の勝ち）' : ''}${m.rat ? '（' + fmtTime(m.rat) + '）' : ''}${m.res.by !== me && m.res.by ? '。違っていたら本部へ' : ''}</p></div>`;
  }
  const qn = q ? `<div class="qbox"><p><b>まだ届いていません。</b>この端末に保存しています。電波が戻ると自動で送ります。</p><button type="button" class="btn main" data-flush>今すぐ送る</button></div>` : '';
  const sending = D.sending[m.id] ? `<p class="sendingL">送信中…</p>` : '';
  const btn = !q && !D.sending[m.id] && canInput(m) ? `<button type="button" class="btn main ${big ? 'wide' : ''}" data-in="${esc(m.id)}">この試合の結果を入力する</button>` : '';
  const lk = !m.res && !m.none ? lockText(m) : '';
  const vs = m.teams.length ? opp.map((t) => esc(tn(t))).join('・') : '（相手は前の試合で決まります）';
  return `<article class="mc ${big ? 'big' : ''} ${m.res || m.none ? 'fin' : ''}">
    <p class="mh"><span class="mn">${esc(mName(m))}</span>${s ? `<span class="mt">${ENG.hm(s.start)}〜</span>` : ''}${m.court ? `<span class="ct">コート <b>${m.court}</b></span>` : ''}</p>
    <p class="vs">相手 <b>${vs}</b></p>${regHTML(m, false)}
    ${big && s && !m.res && !m.none ? `<p class="soon">${startText(s)}</p>` : ''}
    ${res}${lk ? `<p class="lk">${lk}</p>` : ''}${sending}${qn}${btn}${big && m.court && !m.res && !m.none ? courtHTML(D.conf, { [m.court]: 'here' }) : ''}</article>`;
}
function startText(s) {
  const m = (serverNow() - dayStartOf(D.conf)) / 60000;
  if (m < s.start) return `<span class="till">開始まで${leftText(s.start - m).replace('あと', 'あと ')}</span>`;
  if (m < s.end) return `<span class="on">始まっています（終了まで${leftText(s.end - m)}）</span>`;
  return '<span class="late">終わる時刻を過ぎています。終わったら結果を入れてください</span>';
}
function renderMe() {
  const el = $('paneMe'), me = T.byId[D.me], L = myMatches();
  /* 次の試合：まだ結果がなく、送信待ちでもないもの（未送信の結果が残っていても、次の試合とコートは見える） */
  const qd = qAll(), pending = (m) => !m.res && !!(qd[m.id] || D.sending[m.id]), sent = (m) => m.res || m.none || m.bye || pending(m);
  const next = L.find((m) => !sent(m) && (m.teams || []).length >= 2) || null;
  const qn = Object.keys(qAll()).length;
  const div = me.div, stage = (D.conf[div] || {}).stage || 'pre';
  let top = '';
  if (qn) top += `<div class="qbar"><p><b>まだ届いていない結果が${qn}件あります。</b>電波が戻ると自動で送ります。</p><ul class="wl2">${Object.values(qAll()).map((e) => `<li>${esc(e.name)}${e.court ? '・コート ' + esc(e.court) : ''}：${e.res.s.map((x) => x.join('-')).join('、')}（${fmtTime(e.at)}に保存）${Date.now() - e.at > 3 * 3600e3 ? ` <button type="button" class="lnk" data-qdel="${esc(e.mid)}">${D.qdel === e.mid ? 'もう一度押すと消します' : '古いので消す'}</button>` : ''}</li>`).join('')}</ul><button type="button" class="btn main" data-flush>今すぐ送る</button></div>`;
  if (stage === 'conf') top += `<p class="stop">本部で予選の結果を確かめています。本戦の組み合わせは、まもなく出ます。</p>`;
  const pend = (D.conf[div] || {}).wait;
  if (pend) top += `<p class="stop">${esc(pend)}</p>`;
  top += miniCard(me);
  top += finalCard(div);
  const after = L.filter((m) => m !== next && !sent(m)), unsent = L.filter(pending), past = L.filter((m) => sent(m) && !pending(m)).reverse();
  const early = after.filter(canInput);
  el.innerHTML = top + guide(me, L, next, stage)
    + (next ? `<h2 class="bar">次の試合</h2>${matchCard(next, true)}` : '')
    + (unsent.length ? `<h2 class="bar">送信を待っている試合</h2>${unsent.map((m) => matchCard(m)).join('')}` : '')
    + (after.length ? `<h2 class="bar">このあとの試合</h2><ul class="aft">${after.map(afterLine).join('')}</ul>${early.length ? `<details class="early" data-mr="early" ${D.mOpen === 'early' ? 'open' : ''}><summary>順番が入れ替わったとき</summary><p class="note">先に終わった試合を選んで、結果を入れられます。</p>${early.map((m) => `<button type="button" class="btn sub wide" data-in="${esc(m.id)}">${esc(mName(m))}　${m.teams.filter((t) => t !== D.me).map((t) => esc(tn(t))).join('・')}</button>`).join('')}</details>` : ''}` : '')
    + (past.length ? `<h2 class="bar">終わった試合</h2>${matchCard(past[0])}${past.length > 1 ? `<details class="old" data-mr="old" ${D.mOpen === 'old' ? 'open' : ''}><summary>これより前の試合（${past.length - 1}）</summary>${past.slice(1).map((m) => matchCard(m)).join('')}</details>` : ''}` : '')
    + miniList();
  wireMe(el);
}
/* このあとの試合：1行ずつ（時刻・コート・相手）。大きなボタンは「次の試合」にだけ出す */
function afterLine(m) {
  const s = slotOfKey(m.div, m.slot, D.conf), o = m.teams.filter((t) => t !== D.me).map((t) => esc(tn(t))).join('・');
  return `<li><span class="at">${s ? ENG.hm(s.start) : ''}</span><span class="ac">${m.court ? `コート <b>${m.court}</b>` : ''}</span><span class="ao"><small>${esc(mName(m))}</small>${o || '相手は前の試合で決まります'}</span></li>`;
}
/* いま何をすればよいか（試合がないときも、次に何が起きるかを必ず1つ出す） */
function guide(me, L, next, stage) {
  const div = me.div, now = serverNow(), played = L.some((m) => m.res || m.none), box = (h, t) => `<div class="guide"><p class="gt1">${h}</p>${t}</div>`;
  if (D.final && D.final.pub && D.final[div]) return ''; // 結果のカードが出ている
  if (D.conf.phase === 'done') return box('大会は終わりました', '<p>ご参加ありがとうございました。</p>');
  if (me.out) return box('大会欠席になっています', '<p>会場に来ている場合は、本部へ伝えてください。</p>');
  const wait = L.some((m) => !m.res && (qAll()[m.id] || D.sending[m.id])); // 端末に残っている・送信中の結果がある
  if (!L.length && (stage === 'pre' || stage === 'none')) return box('組み合わせを待っています', '<p>決まると、ここに自分の試合が出ます。</p>');
  if (stage === 'pre') {
    const p1 = slotOfKey(div, 'p1', D.conf), lec = slotOfKey(div, 'lec', D.conf), R = ENG.SLOT.recv, O = ENG.SLOT.open;
    if (!played && p1 && !p1.started && now < msOf(D.conf, p1.start)) {
      const S = [`<b>${ENG.hm(R.at)}〜${ENG.hm(R.at + R.dur)}</b> 本部で受付（参加費はおつりのないように）`, `<b>${ENG.hm(O.at)}</b> 開会式`];
      if (lec) S.push(`<b>${ENG.hm(lec.start)}</b> ${esc(lec.label)}`);
      if (next) { const s = slotOfKey(div, next.slot, D.conf); S.push(`<b>${s ? ENG.hm(s.start) : ''}</b> 最初の試合（コート${next.court}）`); }
      return box('当日の流れ', `<ol>${S.map((x) => `<li>${x}</li>`).join('')}</ol><p class="note">結果の入力に、チームのPIN（6けた）を使います。</p>`);
    }
    if (!next && wait) return box('まだ届いていない結果があります', '<p>届くまで、このページを閉じずに待ってください。急ぐときは本部へ伝えてください。</p>');
    if (!next) return box('予選の試合は全部終わりました', '<p>本戦と下位トーナメントの組み合わせは、昼休憩に、ここへ出ます。</p>');
    return '';
  }
  if (next || wait || stage === 'conf' || (D.conf[div] || {}).wait) return ''; // 本部待ちの理由は、この上に別に出ている
  const br = L.filter((m) => m.st !== 'pre'), last = br.filter((m) => m.res || m.none).pop();
  if (!br.length) return D.brk.top && D.brk.low ? box('本戦・下位トーナメントの試合はありません', '<p>くわしくは本部で聞いてください。</p>') : '';
  const lo = last && last.res ? ENG.outcome(last, rankOfAll) : null;
  if (lo && lo.tie) return box('本部で決着をつけます', '<p>同点なので、モルックアウトで決めます。本部に来てください。</p>');
  if (last && last.none) return box('本部で確認しています', '<p>次の試合が決まると、ここに出ます。</p>');
  if (last && last.final && !(lo && lo.done)) return box('本部で決勝の結果を確認しています', '<p>本部の案内を待ってください。</p>');
  const aw = div === 'bg' ? slotOfKey('bg', 'aw', D.conf) : null, awT = aw ? `<p>ビギナーの表彰は、${ENG.hm(aw.start)}ごろから1番コートで行います。</p>` : '';
  if (last && last.final) return box('決勝が終わりました', awT || '<p>表彰があります。本部の案内を待ってください。</p>');
  if (isOut(me.id)) {
    const semi = last && last.st === 'top' && (div === 'ex' ? last.slot === 'sf' : last.slot === 'r1');
    const jk = (D.ties || {})[div === 'ex' ? 'j:ex3' : 'j:bg4'];
    if (semi && jk) return box('準決勝、おつかれさまでした', '<p>順位は、結果の発表をお待ちください。</p>');
    if (semi) return box('準決勝、おつかれさまでした', `<p>${div === 'ex' ? '3位・4位' : '4位'}は、準決勝で負けたチームのじゃんけんで決めます。本部に来てください。</p>`);
    return box('試合はこれで全部です。おつかれさまでした', '<p>このあとはミニゲームに参加できます。時刻と場所は、この下の「ミニゲーム」にあります。</p>' + awT);
  }
  const won = lo && lo.done && lo.order && lo.order[0] === me.id;
  return box(won ? '勝ち上がりました' : last ? '本部で確認しています' : br.some((m) => m.bye) ? 'シードです（この回は試合がありません）' : '次の組み合わせを待っています', '<p>次の相手は、ほかの試合が終わると決まります。決まると、ここにコートと時刻が出ます。</p>');
}
function wireMe(el) {
  /* 開いたルールは、画面を描き直しても開いたまま */
  el.querySelectorAll('details[data-mr]').forEach((d) => d.addEventListener('toggle', () => { if (d.open) D.mOpen = d.dataset.mr; else if (D.mOpen === d.dataset.mr) D.mOpen = ''; }));
  el.querySelectorAll('[data-in]').forEach((b) => { b.onclick = () => openInput(b.dataset.in); });
  el.querySelectorAll('[data-flush]').forEach((b) => { b.onclick = () => flushQ(true); });
  el.querySelectorAll('[data-qdel]').forEach((b) => { b.onclick = () => { if (D.qdel !== b.dataset.qdel) { D.qdel = b.dataset.qdel; render(); return; } qDel(b.dataset.qdel); D.qdel = ''; toast('消しました'); render(); }; });
}
/* ミニゲームの一覧（いつ・どこで・ルール）。自分の試合のいちばん下に、だれにでも出す */
function miniList() {
  const L = (D.conf && D.conf.mini) || []; if (!L.length) return '';
  const st = (g) => ({ call: '<b class="mst on">集合中</b>', run: '<b class="mst on">進行中</b>', done: g.king ? `<span class="mst">王：${esc(g.king)}</span>` : '<span class="mst">終わり</span>' }[g.st] || '');
  return `<h2 class="bar">ミニゲーム</h2><p class="note">${esc(MINI_WHO)}</p><div class="mlist">${L.map((g) => `<details data-mr="l${esc(g.id)}" ${D.mOpen === 'l' + g.id ? 'open' : ''}><summary><span class="mat">${esc(g.at || '')}${g.at ? 'ごろ' : ''}</span><b>${esc(g.name)}</b>${st(g)}</summary><p class="mpl">場所：${esc(g.place || '本部で案内します')}</p><p>${esc(miniRule(g) || 'ルールは集合のときに説明します。')}</p></details>`).join('')}</div>`;
}
/* ミニゲーム：自分の試合が全部終わったチームの画面に案内 */
function isOut(id) {
  const all = D.grp.concat(D.brk.top || [], D.brk.low || []), stage = ((D.conf[(T.byId[id] || {}).div] || {}).stage) || 'pre';
  if (stage === 'pre' || stage === 'conf') return false;
  const br = all.filter((m) => m.st !== 'pre' && (m.teams || []).includes(id));
  if (!br.length) return true;
  return br.some((m) => { const oc = ENG.outcome(m, rankOfAll); return oc.done && oc.order && oc.order[0] !== id; });
}
/* 最後まで勝って、決勝・下位の決勝も終わったチーム（ミニゲームには参加できる） */
function wonAll(id) {
  return (D.brk.top || []).concat(D.brk.low || []).some((m) => (m.final || (m.st === 'low' && m.R && m.rnd === m.R)) && (m.teams || []).includes(id) && ENG.outcome(m, rankOfAll).done);
}
function miniCard(me) {
  const L = ((D.conf && D.conf.mini) || []).filter((g) => g.st === 'call' || g.st === 'run' || (g.st === 'done' && g.king && Date.now() - (g.at2 || 0) < 40 * 60000));
  if (!L.length) return '';
  const out = isOut(me.id) || wonAll(me.id);
  return L.map((g) => {
    if (g.st === 'done') return `<div class="mini"><p class="mh2">ミニゲーム「${esc(g.name)}」</p><p>王が決まりました：<b>${esc(g.king)}</b></p></div>`;
    if (!out) return '';
    return `<div class="mini"><p class="mh2">ミニゲーム「${esc(g.name)}」${g.st === 'call' ? 'の集合' : '中'}</p>${g.st === 'call' ? `<p>試合が終わった人は、<b>${esc(g.place || '本部前')}</b>に集まってください。</p>` : `<p>いま${g.step ? '<b>' + g.step + '段目</b>・' : ''}${g.left ? '残り<b>' + g.left + '人</b>' : '進行中'}</p>`}${miniRule(g) ? `<details class="mrule" data-mr="c${esc(g.id)}" ${D.mOpen === 'c' + g.id ? 'open' : ''}><summary>ルールを見る</summary><p>${esc(miniRule(g))}</p></details>` : ''}</div>`;
  }).join('');
}
function finalCard(div) {
  const f = D.final; if (!f || !f.pub || !f[div]) return '';
  const x = f[div];
  return `<div class="final"><p class="mh2">${SHORT[div]}の部の結果</p><ol>${(x.rank || []).map((r) => `<li><b>${r.p}位</b> ${esc(tn(r.id))}</li>`).join('')}</ol>${x.low ? `<p>下位トーナメント優勝：<b>${esc(tn(x.low))}</b></p>` : ''}${(f.kings || []).length ? `<p>ミニゲームの王：${f.kings.map((k) => esc(k.name) + ' <b>' + esc(k.king) + '</b>').join('、')}</p>` : ''}</div>`;
}

/* ===== 組 ===== */
const RULE_LINE = {
  ex: '順位の決め方：勝ったセットの数 → 総得点（「試合なし」で試合数がちがうときは、1試合あたりで比べます）。並んだら、2チームなら直接対決、3チーム以上ならモルックアウト。本戦は、8組以上なら32チーム、7組以下なら16チーム。各組の1位、2位…の順に選び、同じ順位の全員が入れないときは成績のよいチームからです。',
  bg: '組はありません。予選は全チームで1つの順位表です。実際に行った1試合あたりの勝ったセットの数、次に1試合あたりの得点で比べます（休みの回と「試合なし」は数えません）。大会欠席を除いて9チーム以上なら上位9チーム、8チーム以下なら上位3チームが本戦へ。本戦に関わる同点はモルックアウト、下位トーナメントの並びだけに関わる同点は1試合あたりの失点が少ない順、それでも並べば抽選の番号の小さい順です。'
};
function grpMatchesOf(div, g) {
  const me = T.byId[D.me];
  if (me && me.div === div && me.grp === g) return D.grp;
  const b = D.board[div]; return b ? b.ms.filter((m) => m.st === 'pre' && m.grp === g) : null;
}
function renderGrp() {
  const me = T.byId[D.me], div = me.div, el = $('paneGrp');
  const groups = [...new Set(T.teams.filter((t) => t.div === div && t.grp).map((t) => t.grp))].sort();
  const g = D.view.grp && groups.includes(D.view.grp) ? D.view.grp : me.grp;
  const ms = grpMatchesOf(div, g);
  let html = groups.length > 1 ? `<div class="gsel">${groups.map((x) => `<button type="button" class="gb2 ${x === g ? 'on' : ''}" data-g="${x}">${gl(x)}</button>`).join('')}</div>` : '';
  if (!ms) { html += '<p class="note">読み込んでいます…</p>'; el.innerHTML = html; wireGrp(el, div); return; }
  const ids = T.teams.filter((t) => t.div === div && t.grp === g).map((t) => t.id), out = {};
  T.teams.forEach((t) => { if (t.out) out[t.id] = 1; });
  const tb = ENG.groupTable(div, g, ids, ms, D.ties, out, (id) => (T.byId[id] || {}).no || 0);
  html += `<h2 class="bar">${g === ENG.ALL ? '予選の順位（全チーム）' : gl(g) + 'の順位'}</h2><p class="rl">${RULE_LINE[div]}</p>
    <table class="gt"><thead><tr><th>順位</th><th>チーム</th><th>勝ちセット</th><th>総得点</th><th>失点</th><th>試合</th></tr></thead><tbody>${tb.rows.map((r) => `<tr class="${r.id === D.me ? 'me' : ''} ${qualMark(div, r.id)}"><td>${r.out ? '－' : r.rank}${r.pend ? '<small>決着待ち</small>' : ''}</td><td>${esc(tn(r.id))}${r.out ? '<small>欠席</small>' : ''}${qualText(div, r.id)}</td><td>${r.sw}</td><td>${r.pf}</td><td>${r.pa}</td><td>${r.played}</td></tr>`).join('')}</tbody></table>
    ${tb.pend.length ? `<p class="stop">同点のチームがあります。${tb.done ? '本部でモルックアウトをして決めます。' : '試合が全部終わってから、本部でモルックアウトをして決めます。'}</p>` : ''}
    ${g !== me.grp && D.board[div] ? `<p class="fresh">${fmtTime(D.board[div].at || 0)}時点（<button type="button" class="lnk" data-reload>更新</button>）</p>` : ''}
    ${g === ENG.ALL ? '<p class="note">全部の試合は「試合」タブで見られます。</p>' : `<h2 class="bar">${gl(g)}の試合</h2>${grpRounds(ms)}`}`;
  el.innerHTML = html; wireGrp(el, div);
}
function qualMark(div, id) { const st = ((D.conf[div] || {}).stage) || 'pre'; if (st !== 'main' && st !== 'done') return ''; const tops = (D.conf[div] || {}).top || []; return tops.includes(id) ? 'qtop' : ''; }
function qualText(div, id) { return qualMark(div, id) ? '<small class="qt">本戦</small>' : ''; }
function grpRounds(ms) {
  const by = {}; ms.forEach((m) => { (by[m.rnd] = by[m.rnd] || []).push(m); });
  return Object.keys(by).sort((a, b) => a - b).map((r) => { const L = by[r].sort((a, b) => a.court - b.court), s = slotOfKey(L[0].div, L[0].slot, D.conf); return `<h3 class="rh">${esc(mName(L[0]))}${s ? ' <small>' + ENG.hm(s.start) + '〜</small>' : ''}</h3><ul class="ml">${L.map(lineOf).join('')}</ul>`; }).join('');
}
function lineOf(m) {
  const oc = ENG.outcome(m, rankOfAll), w = oc.order ? oc.order[0] : null;
  const nm = (t) => `<span class="${t === w ? 'w' : ''} ${t === D.me ? 'u' : ''}">${t === w ? '○' : ''}${esc(tn(t))}</span>`;
  const teams = (m.teams || []).length ? m.teams.map(nm).join('<i>対</i>') : `<span class="muted">${srcText(m)}</span>`;
  const sc = m.none ? '試合なし' : m.res && oc.ok ? oc.wins.join('-') + '<small>（' + oc.pts.join('-') + '）</small>' : m.lock && m.lockWhy === 'tie' ? '<small>決着待ち</small>' : '';
  return `<li class="${(m.teams || []).includes(D.me) ? 'mine' : ''}"><span class="c">${m.court ? m.court + '<small>コート</small>' : ''}</span><span class="t">${teams}</span><span class="r">${sc}</span></li>`;
}
function srcText(m) {
  if (m.st === 'low') return '前の回の勝者（決まると出ます）';
  const all = (D.brk.top || []).concat(D.brk.low || [], ((D.board[m.div] || {}).ms) || []);
  return (m.src || []).map((s) => { if (!s.startsWith('w:')) return ''; const x = all.find((y) => y.id === s.slice(2)); if (!x) return '勝者'; const w = ENG.winnerOf(x, rankOfAll); if (w) return tn(w); return (x.name || '') + (x.court ? ' ' + x.court + 'コート' : '') + 'の勝者'; }).join(' 対 ') || '未定';
}
function wireGrp(el, div) {
  el.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { D.view.grp = b.dataset.g; if (b.dataset.g !== (T.byId[D.me] || {}).grp) loadBoard(div); render(); }; });
  el.querySelectorAll('[data-reload]').forEach((b) => { b.onclick = () => loadBoard(div, true); });
}
/* 全部の試合のまとめを読む（開いたとき1回。1分以内に読んでいれば読み直さない） */
function loadBoard(div, force) {
  const b = D.board[div];
  if (!force && b && Date.now() - (b.got || 0) < 60000) return;
  D.B.get(ROOT + '/dconf/board_' + div).then((x) => { D.board[div] = Object.assign({ ms: [], at: 0 }, x || {}, { got: Date.now() }); D.board[div].ms.forEach(decM); render(); }, () => { toast('試合の一覧を読めませんでした。電波を確かめてください', true); });
}

/* ===== 試合（全部の試合を回ごとに） ===== */
function renderAll() {
  const me = T.byId[D.me], div = D.view.div || me.div, el = $('paneAll'), b = D.board[div];
  let html = `<div class="gsel">${['ex', 'bg'].map((d) => `<button type="button" class="gb2 ${d === div ? 'on' : ''}" data-d="${d}">${SHORT[d]}</button>`).join('')}</div>`;
  if (!b) { el.innerHTML = html + '<p class="note">読み込んでいます…</p>'; wireAll(el); return; }
  const ms = b.ms.concat();
  const slots = slotsOf(div, D.conf);
  html += `<p class="fresh">${b.at ? fmtTime(b.at) + '時点' : ''}（<button type="button" class="lnk" data-reload>更新</button>）</p><p class="note">○が勝ち。自分のチームに下線。</p>`;
  html += slots.map((s) => { const L = ms.filter((m) => m.slot === s.key).sort((a, b2) => (a.court || 99) - (b2.court || 99)); return L.length ? `<h3 class="rh">${esc(s.label)} <small>${ENG.hm(s.start)}〜${ENG.hm(s.end)}</small></h3><ul class="ml">${L.map(lineOf).join('')}</ul>` : ''; }).join('') || '<p class="note">まだ試合がありません。</p>';
  el.innerHTML = html; wireAll(el);
}
function wireAll(el) {
  el.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => { D.view.div = b.dataset.d; loadBoard(b.dataset.d); render(); }; });
  el.querySelectorAll('[data-reload]').forEach((b) => { b.onclick = () => loadBoard(D.view.div || T.byId[D.me].div, true); });
}

/* ===== トーナメント ===== */
function renderBrk() {
  const me = T.byId[D.me], div = me.div, el = $('paneBrk'), st = ((D.conf[div] || {}).stage) || 'pre';
  if (st === 'pre' || st === 'conf') { el.innerHTML = '<p class="note">本戦と下位トーナメントの組み合わせは、予選が終わって本部が確定すると出ます（昼休憩のあいだ）。</p>'; return; }
  const top = D.brk.top || [], low = D.brk.low || [];
  const inLow = low.some((m) => (m.teams || []).includes(D.me));
  const part = (L, title) => {
    if (!L.length) return '';
    const rounds = [...new Set(L.map((m) => m.rnd))].sort((a, b) => a - b);
    return `<h2 class="bar">${title}</h2>` + rounds.map((r) => { const R = L.filter((m) => m.rnd === r).sort((a, b) => a.k - b.k), s = slotOfKey(div, R[0].slot, D.conf); const rgs = [...new Set(R.filter((x) => !x.bye).map((x) => (regOf(x) || {}).s).filter(Boolean))]; return `<h3 class="rh">${esc(R[0].name || '')}${s ? ' <small>' + ENG.hm(s.start) + '〜</small>' : ''}</h3>${rgs.map((x) => `<p class="rgs">${esc(x)}</p>`).join('')}<ul class="ml">${R.filter((m) => !m.bye).map(lineOf).join('')}${R.filter((m) => m.bye && m.teams.length).map((m) => `<li class="${m.teams.includes(D.me) ? 'mine' : ''}"><span class="c"></span><span class="t">${esc(tn(m.teams[0]))}</span><span class="r"><small>シード</small></span></li>`).join('')}</ul>`; }).join('');
  };
  const a = part(top, (div === 'ex' ? '本戦（決勝トーナメント）' : '本戦（3チーム戦）')), b = part(low, '下位トーナメント');
  el.innerHTML = (inLow ? b + a : a + b) || '<p class="note">読み込んでいます…</p>';
}

/* ===== 結果の入力 ===== */
function findM(id) { return D.grp.concat(D.brk.top || [], D.brk.low || []).find((m) => m.id === id); }
function openInput(mid) {
  const m = findM(mid); if (!m) return;
  D.modal = { mid, token: Math.random(), step: getPin(D.me) ? 'grid' : 'pin', base: m, res: null };
  drawModal();
}
function closeModal() { const fin = D.modal && ['done', 'queued'].includes(D.modal.step); D.modal = null; $('ov').hidden = true; document.body.classList.remove('lock'); render(); if (fin) window.scrollTo({ top: 0 }); } // 登録が済んだら、次の試合が見える位置へ
function drawModal() {
  const M = D.modal, m = M && (findM(M.mid) || M.base); if (!M) return;
  const ov = $('ov'), S = $('ovS'); ov.hidden = false; document.body.classList.add('lock');
  const rg = regOf(m);
  const head = `<p class="oh">${esc(mName(m))}${m.court ? '・コート ' + m.court : ''}</p><h2 id="ovT">${m.teams.map((t) => esc(tn(t))).join(' <i>対</i> ')}</h2>${rg && (M.step === 'grid' || M.step === 'pin') ? regHTML(m, false) : ''}`;
  const close = `<button type="button" class="btn sub wide" data-close>${M.step === 'done' ? '大会ページに戻る' : '閉じる'}</button>`;
  let body = '';
  if (M.step === 'pin') {
    body = `<p>チームのPIN（6けたの番号）を入れてください。エントリーのページの「申し込みの確認」で見られます。わからないときは本部へ。</p><label class="fl">PIN<input id="pinI" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"></label><p class="err" id="pinE" hidden></p><button type="button" class="btn main wide" id="pinOk">次へ</button>${close}`;
  } else if (M.step === 'grid') {
    if (m.res) { body = `<p class="warn">この試合には、もう結果が入っています（${esc(tn(m.res.by))}）。違っていたら本部へ。</p>${close}`; }
    else body = `<p>各セットの得点を入れてください。50点のチームがそのセットの勝ちです。</p>${gridHTML(m, M.res, false, D.me)}<p class="err" id="gE" hidden></p><button type="button" class="btn main wide" id="gOk">確認する</button>${close}`;
  } else if (M.step === 'confirm') {
    body = `<p class="warn2">相手チームと点数を確かめ合ってから、登録してください。</p>${confirmHTML(m, M.res, rankOfAll, D.me)}<div class="row two"><button type="button" class="btn sub" id="back">直す</button><button type="button" class="btn main" id="send">登録する</button></div>`;
  } else if (M.step === 'sending') {
    body = `<div class="sendbox busy"><p><b>送信中です</b>（${esc(mName(m))}・コート ${m.court || ''}）。そのまま待ってください。</p><p class="note" id="slow" hidden>時間がかかっています。電波の良い所へ移ってください。</p></div>`;
  } else if (M.step === 'done') {
    body = `<div class="done"><p class="big">登録完了</p><p>本部に届きました（${fmtTime(M.at || Date.now())} 受付）。</p></div>${sheetNote(m)}${close}`;
  } else if (M.step === 'queued') {
    body = `<div class="sendbox warn"><p class="big">まだ届いていません</p><p>結果はこのスマホに保存しました。電波が戻ると自動で送ります。届いたら知らせます。</p><button type="button" class="btn main wide" data-flush>今すぐ送る</button></div>${sheetNote(m)}${close}`;
  } else if (M.step === 'error') {
    body = `<div class="sendbox bad"><p class="big">登録できませんでした</p><p>${M.msg || ''}</p></div>${close}`;
  }
  S.innerHTML = head + body;
  S.querySelectorAll('[data-close]').forEach((b) => { b.onclick = closeModal; });
  S.querySelectorAll('[data-flush]').forEach((b) => { b.onclick = () => flushQ(true); });
  if (M.step === 'pin') { $('pinI').focus(); $('pinOk').onclick = () => { const v = $('pinI').value.trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)); if (!/^\d{6}$/.test(v)) { $('pinE').hidden = false; $('pinE').textContent = '6けたの数字を入れてください'; return; } M.pin = v; M.step = 'grid'; drawModal(); }; }
  if (M.step === 'grid' && $('gOk')) { wireGrid(S, m); $('gOk').onclick = () => { const r = readGrid(S, m); if (r.err) { $('gE').hidden = false; $('gE').textContent = r.err; return; } M.res = r.res; M.step = 'confirm'; drawModal(); }; }
  if (M.step === 'confirm') { $('back').onclick = () => { M.step = 'grid'; drawModal(); }; $('send').onclick = () => startSend(m); }
}
/* 予選の紙は本部がコートごとにまとめて集める。本戦・下位は試合ごとに本部へ（2026-12-23） */
function sheetNote(m) { return D.conf && D.conf.sheet !== false ? `<p class="sheetN">${m && m.st === 'pre' ? 'スコアシートはコートに置いておいてください' : 'スコアシートを本部に出してください'}</p>` : ''; }
/* 送る：端末に保存 → 送る → 返事で届いたと分かったら消す */
async function startSend(m) {
  const M = D.modal, token = M.token, me = D.me;
  if (D.sending[m.id]) return;
  const pin = M.pin || getPin(me);
  const n = randKey(16);
  const entry = { mid: m.id, team: me, teams: m.teams.slice(), res: M.res, n, at: Date.now(), name: mName(m), court: m.court || '' };
  const saved = qPut(m.id, entry); M.n = n;
  if (M.pin) setPin(me, M.pin);
  M.step = 'sending'; drawModal();
  const slow = setTimeout(() => { const s = $('slow'); if (D.modal && D.modal.token === token && s) s.hidden = false; }, 4000);
  const r = await sendOne(entry, pin);
  clearTimeout(slow);
  if (!saved && r.queued) r.msg = 'このスマホに保存できませんでした。電波の良い所で、もう一度入れてください。';
  const mine = D.modal && D.modal.token === token && D.modal.mid === m.id;
  if (r.ok) { if (mine) { M.step = 'done'; M.at = r.at; drawModal(); } else toast(entry.name + 'の結果が届きました'); }
  else if (r.queued) { if (mine) { M.step = saved ? 'queued' : 'error'; M.msg = r.msg; drawModal(); } }
  else if (r.badpin) { setPin(me, ''); if (mine) { M.pin = ''; M.step = 'pin'; drawModal(); const e = $('pinE'); if (e) { e.hidden = false; e.textContent = 'PINが違います。もう一度入れてください（入れた得点は残っています）'; } } }
  else if (mine) { M.step = 'error'; M.msg = r.msg; drawModal(); }
  render();
}
/* 1件を送る。返り値 { ok, at } / { queued } / { badpin } / { msg }（ほかの理由で断られた） */
async function sendOne(entry, pin) {
  const mid = entry.mid;
  if (!pin) return { badpin: true };
  if (D.sending[mid]) return { queued: true };
  D.sending[mid] = entry.n;
  const payload = encRes(Object.assign({}, entry.res, { by: entry.team, teams: entry.teams, n: entry.n }));
  const p = D.B.batch([
    { op: 'update', path: ROOT + '/dm/' + mid, data: { res: payload, rat: TS } },
    { op: 'set', path: ROOT + '/dproof/' + mid, data: { pin, by: entry.team, n: entry.n } }
  ]);
  /* 時間切れのあとに届いたときも、端末の保存を消して知らせる（同じ送信のときだけ） */
  p.then(() => {
    if (qAll()[mid] && qAll()[mid].n === entry.n) {
      qDel(mid, entry.n);
      const M = D.modal; if (!(M && M.mid === mid && M.n === entry.n)) toast(entry.name + 'の結果が届きました'); // 送った画面を開いている間は「登録完了」で分かるので、重ねて出さない
      if (M && M.mid === mid && M.n === entry.n && M.step === 'queued') { M.step = 'done'; M.at = Date.now(); drawModal(); }
      render();
    }
  }, () => {});
  try {
    await within(p, SEND_MS);
    qDel(mid, entry.n);
    return { ok: true, at: Date.now() };
  } catch (e) {
    const code = (e && e.code) || '';
    if (code === 'timeout' || code === 'unavailable' || code === 'deadline-exceeded' || !navigator.onLine) return { queued: true };
    if (code === 'permission-denied' || code === 'not-found') return verify(entry, pin);
    return { queued: true };
  } finally { if (D.sending[mid] === entry.n) delete D.sending[mid]; }
}
/* 断られたとき：サーバーの試合を読み直して理由を見分ける */
async function verify(entry, pin) {
  let m = null;
  try { m = decM(await within(D.B.get(ROOT + '/dm/' + entry.mid), SEND_MS)); } catch (e) { return { queued: true }; }
  const drop = (msg) => { qDel(entry.mid, entry.n); return { msg }; };
  if (!m) return drop('この試合が見つかりません（組み合わせが変わった可能性があります）。本部へ伝えてください。');
  const sameTeams = JSON.stringify(m.teams) === JSON.stringify(entry.teams);
  if (m.res && sameTeams && resEqual(m.res, entry.res)) { qDel(entry.mid, entry.n); return { ok: true, at: m.rat || Date.now(), other: m.res.n !== entry.n && m.res.by !== entry.team ? m.res.by : '' }; }
  if (m.res) return drop(`この試合には、別の結果がもう入っています（${esc(tn(m.res.by))}が入れました）。違っていたら本部へ伝えてください。入れようとした得点：${entry.res.s.map((x) => x.join('-')).join('、')}`);
  if (JSON.stringify(m.teams) !== JSON.stringify(entry.teams)) return drop('この試合の対戦が変わりました。画面を確かめて、もう一度入れてください。');
  if (m.none) return drop('この試合は「試合なし」になっています。本部へ伝えてください。');
  if (m.lock) return drop(lockText(m) || 'いまは入力できません。');
  if (!D.conf || D.conf.phase !== 'live') return drop('いまは結果の入力を受け付けていません。本部へ伝えてください。');
  return { badpin: true };
}
/* 端末に残っている結果を送る（電波が戻ったとき・20秒ごと・「今すぐ送る」） */
let flushing = false;
async function flushQ(byHand) {
  if (flushing || !D.B || !D.conf || D.conf.phase !== 'live') return;
  const q = qAll(), keys = Object.keys(q); if (!keys.length) return;
  if (!navigator.onLine && !byHand) return;
  flushing = true;
  try {
    for (const k of keys) {
      const e = qAll()[k]; // 送る直前に今の保存を読み直す（途中で消した・入れ替えたものを送らない）
      if (!e || e.n !== q[k].n) continue;
      if (Date.now() - e.at > 36 * 3600e3) continue; // 古いものは黙って消さない（画面に出したまま）
      const r = await sendOne(e, getPin(e.team));
      if (r.ok) toast(e.name + 'の結果が届きました');
      else if (r.badpin) { if (byHand) toast('PINを入れ直してから送ります', true); if (byHand && e.team === D.me) { D.modal = { mid: e.mid, token: Math.random(), step: 'pin', base: findM(e.mid), res: e.res, resend: true }; drawModalResend(e); } }
      else if (r.msg) toast(r.msg, true);
      else if (byHand) toast('まだ届きません。電波の良い所で、もう一度押してください', true);
    }
  } finally { flushing = false; render(); }
}
/* PINを入れ直して、保存してある結果を送る */
function drawModalResend(e) {
  drawModal();
  const ok = $('pinOk'); if (!ok) return;
  const token = D.modal.token;
  ok.onclick = async () => {
    const v = $('pinI').value.trim(); if (!/^\d{6}$/.test(v)) { $('pinE').hidden = false; $('pinE').textContent = '6けたの数字を入れてください'; return; }
    const now = qAll()[e.mid]; // 窓を開いたあとに保存が消えた・入れ替わったときは送らない
    if (!now || now.n !== e.n) { toast('この結果はもう送られたか、入れ直されています', true); closeModal(); return; }
    setPin(e.team, v); D.modal.step = 'sending'; D.modal.n = e.n; drawModal();
    const r = await sendOne(e, v);
    if (!D.modal || D.modal.token !== token) { if (r.ok) toast(e.name + 'の結果が届きました'); return; }
    if (r.ok) { D.modal.step = 'done'; D.modal.at = r.at; } else if (r.badpin) { setPin(e.team, ''); D.modal.step = 'pin'; drawModalResend(e); const x = $('pinE'); if (x) { x.hidden = false; x.textContent = 'PINが違います'; } return; } else if (r.queued) D.modal.step = 'queued'; else { D.modal.step = 'error'; D.modal.msg = r.msg; }
    drawModal();
  };
}
$('ov').addEventListener('click', (e) => { if (e.target === $('ov') && D.modal && !['sending'].includes(D.modal.step)) closeModal(); });
window.__t3d = { D, get B() { return D.B; }, qAll, sendOne, flushQ, T, ganttHTML, ttPng };
boot();
