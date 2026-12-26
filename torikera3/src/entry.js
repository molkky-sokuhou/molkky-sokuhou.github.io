/* ===== 参加者のエントリー画面 ===== */
const entryKinds = { team: KINDS.team, solo: '1人・2人で<wbr>参加' };
function divisionLabel(div, kind) {
  const group = kind === 'solo'
    ? '<span style="white-space:nowrap">（1人・2人で</span><wbr><span style="white-space:nowrap">参加）</span>'
    : '<span style="white-space:nowrap">（チーム）</span>';
  return `<span style="white-space:nowrap">${esc(DIVS[div])}</span><wbr>${group}`;
}
let B = null;
const E = { conf: null, pools: {}, pubs: [], sending: false, me: null, myEnt: undefined, myErr: false, oc: '', checkMsg: '', checkErr: false, linkFail: false, loadSeq: 0 };
const LK = 't3_pending_' + BOX, LD = 't3_done_' + BOX, LM = 't3_linkmail';
/* 確認リンクのために覚えたメールアドレス：{ m, at }。1日たったら消す。前の版の形（アドレスだけ）は、いまの時刻を付けて覚え直す */
const LM_TTL = 86400e3;
function getLM() {
  try {
    const raw = localStorage.getItem(LM); if (!raw) return '';
    let o = null; try { o = JSON.parse(raw); } catch (e) {}
    if (!o || typeof o !== 'object') { o = { m: normMail(raw), at: Date.now() }; localStorage.setItem(LM, JSON.stringify(o)); }
    if (!o.m || !(Date.now() - o.at < LM_TTL)) { localStorage.removeItem(LM); return ''; }
    return o.m;
  } catch (e) { return ''; }
}
function setLM(m) { try { localStorage.setItem(LM, JSON.stringify({ m: normMail(m), at: Date.now() })); } catch (e) {} }
/* リンクで確かめ終わり、そのアドレスが覚えたものと同じときだけ消す */
function clearLMIf(m) { try { if (getLM() === normMail(m)) localStorage.removeItem(LM); } catch (e) {} }

/* 受付の時期：before（先行受付の前）・pre（徳島県民の先行受付中）・open（一般受付中）・closed。プレビューは受付開始を見ないが、先行と一般の区切りは本番と同じ */
function phase(now) {
  const c = E.conf;
  if (!c) return 'load';
  const gen = generalOf(c);
  if (BOX === 'test') return now < gen ? 'pre' : 'open';
  if (now < c.openAt) return 'before';
  if (c.stopped || (c.closeAt && now >= c.closeAt)) return 'closed';
  return now < gen ? 'pre' : 'open';
}
const nw = (t) => `<span style="white-space:nowrap">${esc(t)}</span>`;
/* 「12月26日（土）」「朝6:00」をそれぞれ途中で折り返さない */
function dtHtml(ms) { const t = fmtDTm(ms), i = t.indexOf('）') + 1; return nw(t.slice(0, i)) + '<wbr>' + nw(t.slice(i)); }
const openBtn = () => ($('formBox').hidden && $('doneBox').hidden ? '<button type="button" class="btn main wide" id="openForm">' + (getDraft() ? '続きから申し込む' : '申し込む') + '</button>' : '');
const closeNote = () => (E.conf.closeAt ? `<p class="note">締め切り：<wbr>${dtHtml(E.conf.closeAt)}<wbr>（枠が埋まったあとは<wbr>キャンセル待ちで<wbr>受け付けます）</p>` : '<p class="note">枠が埋まったあとは、<wbr>キャンセル待ちで<wbr>受け付けます。</p>');
/* 先行受付中：先行の枠が埋まったらキャンセル待ちは受け付けない（ルールの preOk と同じ）ので、一般受付の案内を出す */
const preNote = (gen) => `<p class="note">先行の枠が<wbr>埋まったあとは、<wbr>${dtHtml(gen)}からの<wbr>一般受付で<wbr>申し込めます。</p>${E.conf.closeAt ? `<p class="note">締め切り：<wbr>${dtHtml(E.conf.closeAt)}</p>` : ''}`;
function poolLeft(p) { const x = E.pools[p]; return x ? Math.max(0, x.cap - x.conf) : null; }
/* 先行受付の条件（県外に住んでいても、県内に通勤・通学していれば当てはまる） */
const LOCALNOTE = '<p class="note">先行受付の条件：<wbr>チームは<wbr>3人のうち<wbr>2人以上、<wbr>1人・2人の<wbr>申し込みは<wbr>本人が、<wbr>徳島県に<wbr>住んでいるか、<wbr>通勤・通学している<wbr>こと<wbr>（自己申告）。</p>';
/* 変更・取り消しの連絡先。待ちの人・メールが届かない人はオープンチャットに入れないので、運営の連絡先を出す */
function contactText(wait) {
  const l = contactLink(E.conf);
  if (wait) return l ? `変更・取り消しは、<wbr>${l} に<wbr>連絡してください<wbr>（受付番号を<wbr>書いてください）。` : '変更・取り消しの<wbr>連絡先は、<wbr>準備しています。';
  return `${memOn() ? 'メンバー以外の<wbr>変更・取り消しは、' : '内容の変更・取り消しは、'}<wbr>オープンチャットで<wbr>運営に連絡してください。${l ? `<wbr>オープンチャットに<wbr>入れない人・<wbr>メールが届かない人は、<wbr>${l} へ。` : ''}`;
}
function fillContact() { document.querySelectorAll('[data-ctc]').forEach((el) => { el.innerHTML = contactText(el.dataset.ctc === 'wait'); }); }
/* 中身が同じなら描き直さない（開いた直後の描き直しで「申し込む」が差し替わり、押している途中のタップが消えるのを防ぐ） */
let stateHtml = '';
function setState(el, html) { if (html === stateHtml) return; stateHtml = html; el.innerHTML = html; }
function renderState() {
  const now = serverNow(), ph = phase(now), el = $('state');
  if (ph === 'load') { setState(el, '<p class="muted">読み込んでいます…</p>'); return; }
  const gen = generalOf(E.conf);
  if (ph === 'before') {
    const s = Math.max(0, Math.floor((E.conf.openAt - now) / 1000)), d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    el.className = 'state before';
    const head = gen > E.conf.openAt
      ? `<p class="big">徳島県民の<wbr>先行受付は<wbr><b>${dtHtml(E.conf.openAt)}</b>から</p><p class="big2">一般受付<wbr>（どなたでも）は<wbr><b>${dtHtml(gen)}</b>から</p>${LOCALNOTE}`
      : `<p class="big">エントリーは<wbr><b>${dtHtml(E.conf.openAt)}</b>から<wbr>受け付けます</p>`;
    setState(el, `${head}<p class="cd">あと${d ? d + '日' : ''}${h}時間${m}分${d ? '' : sec + '秒'}</p><p class="note">受付が始まると、<wbr>この画面を<wbr>開いたままでも<wbr>申し込めるように<wbr>なります。</p><p class="note"><b>おすすめ：</b>受付開始の前に、<wbr>下の「<a href="#checkBox">申し込みの確認</a>」で、<wbr>メールが届くかを<wbr>確かめておいてください<wbr>（迷惑メールに<wbr>入ることが<wbr>多いです）。</p>`);
  } else if (ph === 'closed') {
    el.className = 'state closed';
    setState(el, '<p class="big">エントリーの受付は<wbr>終了しました</p><p class="note">申し込みの内容は、<wbr>下の「申し込みの確認」から<wbr>見られます。</p>');
  } else if (ph === 'pre') {
    el.className = 'state open';
    setState(el, `<p class="big">いまは<wbr>徳島県民の<wbr>先行受付中です</p><p class="big2">一般受付<wbr>（どなたでも）は<wbr><b>${dtHtml(gen)}</b>から</p>${LOCALNOTE}${preNote(gen)}${openBtn()}`);
  } else {
    el.className = 'state open';
    setState(el, `<p class="big">エントリー受付中</p>${closeNote()}${openBtn()}`);
  }
  const b = $('openForm'); if (b) b.onclick = openForm;
  syncLocal();
  renderLeft(); // 先行と一般で残りの枠の出し方が変わる
}
/* 一般受付の前（先行受付の前と先行受付中）は、先行の上限までの残りを出す */
function preNow() { const ph = phase(serverNow()); return ph === 'before' || ph === 'pre'; }
/* 枠をまだ受け取っていないときは null（読み込み中）。「残り0」とは扱わない */
function localLeft(p) { const x = E.pools[p]; if (!x) return null; return x.wait > 0 ? 0 : Math.max(0, Math.min(localCapOf(x, p), x.cap) - x.conf); }
/* 一般受付の開始の前後30秒か（この間は、県民の条件なし・先行の上限でフォームでは止めず、submitEntry に任せて開始を待つ） */
function nearGeneral() { return Math.abs(serverNow() - generalOf(E.conf)) <= OPEN_GRACE_MS; }
/* 枠の状況は「受付中・残りわずか・満枠」の3段階だけ。残りの数・申し込んだ数・チーム名は出さない（2026-12-26 の決定）。
   残りわずか：定員（先行受付中は先行の上限）の8割が埋まったら。定員が小さい枠でも、最後の1つは必ず「残りわずか」 */
function fewLeft(left, cap) { return left <= Math.max(1, Math.floor(cap * 0.2)); }
function renderLeft() {
  const pre = preNow();
  const lt = (d) => {
    const p = d + '_' + kindNow(), x = E.pools[p]; if (!x) return '読み込み中';
    if (pre) {
      const ll = localLeft(p), cap = Math.min(localCapOf(x, p), x.cap);
      return ll <= 0 ? '先行の枠は<wbr>埋まりました' : fewLeft(ll, cap) ? '<b class="few">先行枠 残りわずか</b>' : '先行受付中';
    }
    const left = x.cap - x.conf;
    if (left > 0 && !x.wait) return fewLeft(left, x.cap) ? '<b class="few">残りわずか</b>' : '受付中';
    return waitFull(x, p) ? '満枠<wbr>（キャンセル待ちも<wbr>いっぱいです）' : '満枠<wbr>（キャンセル待ちで<wbr>受け付けます）';
  };
  ['ex', 'bg'].forEach((d) => { const el = $(d === 'ex' ? 'leftEx' : 'leftBg'), h = lt(d); if (el && el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; } }); // lt は決まった文言だけ
}
/* 同じ部門に同じチーム名があれば、入力した時点で知らせる（一覧は見せない）。1回につき1件だけ読む。
   ここでは止めない（取り消しで空くことがある。最後の判定は送信のとき） */
let dupSeq = 0;
async function checkDup() {
  const el = $('dupName'), v = readForm(), seq = ++dupSeq;
  el.hidden = true;
  const nk = nameKey(v.name);
  if (v.kind !== 'team' || !v.div || !nk || v.name.includes('/') || E.pend || E.sending) return;
  try {
    const b = await ready(), n = await b.get(ROOT + '/name/' + v.div + '_' + nk);
    if (seq !== dupSeq || !n) return;
    el.hidden = false;
  } catch (e) {} // 確かめられなくても、送信のときに確かめる
}
/* 徳島県民の条件のチェック：チームと1人・2人で文言を変える。先行受付中は、チェックがないと申し込めないことを出す */
function syncLocal() {
  const l = $('localL'); if (!l) return;
  l.innerHTML = kindNow() === 'solo'
    ? '本人が、<wbr>徳島県に<wbr>住んでいる・<wbr>通勤・通学している'
    : '3人のうち<wbr>2人以上が、<wbr>徳島県に<wbr>住んでいる・<wbr>通勤・通学している';
  const ph = phase(serverNow()), gen = generalOf(E.conf);
  $('reqLocal').hidden = ph === 'open'; // 一般受付が始まったら、県民の条件は必須でなくなる
  $('localNow').innerHTML = ph === 'open'
    ? '一般受付中です。<wbr>チェックがなくても<wbr>申し込めます。<wbr>当てはまる方は<wbr>チェックしてください。'
    : `<b>${ph === 'pre' ? 'いまは<wbr>徳島県民の<wbr>先行受付中です。' : ''}<wbr>${dtHtml(gen)}<wbr>までは、<wbr>チェックがないと<wbr>申し込めません。</b>`;
}
function kindNow() { const r = document.querySelector('input[name="kind"]:checked'); return r ? r.value : 'team'; }
function syncKind() {
  const solo = kindNow() === 'solo';
  $('teamF').hidden = solo; $('soloF').hidden = !solo;
  $('repL').textContent = solo ? '名前' : '代表者の名前';
  syncLocal();
  $('cxHalf').textContent = solo ? '500円' : '1,500円'; $('cxFull').textContent = solo ? '1,000円' : '3,000円';
  $('feeNote').firstChild.textContent = solo ? '参加費は当日、受付で払います（1人1,000円）。おつりのいらないように用意してください。入れてもらった情報は、大会の運営と連絡にだけ使い、大会の1か月後に消します。' : '参加費は当日、受付で払います（1チーム3,000円）。おつりのいらないように用意してください。入れてもらった情報は、大会の運営と連絡にだけ使い、大会の1か月後に消します。';
  renderLeft();
}
/* ===== 書きかけの自動保存 =====
   この端末だけに残す。電話番号・メールアドレス・同意のチェックは残さない（連絡先を端末に残さない決まり。同意は申し込むたびに確かめてもらう）。
   申し込みが済んだとき・「最初から入れ直す」・最後に書いてから7日で消す */
const DK = 't3_draft_' + BOX, DRAFT_TTL = 7 * 86400e3;
const DRAFT_TEXT = ['name', 'kana', 'm1', 'm2', 'm3', 'm4', 'rep', 'with', 'oc', 'club', 'pref'];
function getDraft() {
  try {
    const d = JSON.parse(localStorage.getItem(DK)); if (!d) return null;
    if (!(Math.abs(Date.now() - d.at) < DRAFT_TTL)) { localStorage.removeItem(DK); return null; }
    return d;
  } catch (e) { return null; }
}
function dropDraft() { try { localStorage.removeItem(DK); } catch (e) {} }
function saveDraft() {
  if (E.pend || E.sending) return;
  const f = $('ef').elements, d = { at: Date.now(), kind: kindNow(), div: f.div.value || '', sns: f.sns.checked, local: f.local.checked };
  DRAFT_TEXT.forEach((k) => { d[k] = f[k].value; });
  try {
    if (d.div || d.sns || d.local || DRAFT_TEXT.some((k) => d[k])) localStorage.setItem(DK, JSON.stringify(d)); else localStorage.removeItem(DK);
    E.draftNg = false;
  } catch (e) { E.draftNg = true; }
  draftNote();
}
function restoreDraft() {
  if (E.pend || writing()) return;
  const d = getDraft(); if (!d) return;
  const f = $('ef').elements;
  DRAFT_TEXT.forEach((k) => { if (typeof d[k] === 'string') f[k].value = d[k]; });
  if (d.kind === 'team' || d.kind === 'solo') f.kind.value = d.kind;
  if (d.div === 'ex' || d.div === 'bg') f.div.value = d.div;
  f.sns.checked = d.sns === true; f.local.checked = d.local === true;
  E.restored = true; syncKind(); checkDup();
}
function draftNote() {
  const b = $('draftBox'), key = E.draftNg ? 'ng' : E.restored ? 'back' : 'on';
  b.hidden = false; if (b.dataset.k === key) return; b.dataset.k = key;
  const rest = '電話番号・<wbr>メールアドレス・<wbr>同意の<wbr>チェックは、<wbr>';
  const clr = '<button type="button" class="btn sub" id="draftClear">最初から入れ直す</button>';
  if (key === 'ng') b.innerHTML = `<p>この端末では<wbr>書きかけを<wbr>残せません。<wbr>最後まで<wbr>続けて<wbr>入力してください。</p>${E.restored ? clr : ''}`;
  else if (key === 'back') {
    b.innerHTML = `<p><b>前回の<wbr>続きです。</b><wbr>${rest}もう一度<wbr>入れてください。</p>${clr}`;
  } else b.innerHTML = `<p><b>途中で<wbr>やめても<wbr>大丈夫です。</b><wbr>入力した<wbr>内容は、<wbr>この端末に<wbr>7日間<wbr>残ります。</p><p>${rest}残りません。</p>`;
  if ($('draftClear')) {
    $('draftClear').onclick = () => { if (E.sending || E.pend) return; dropDraft(); E.restored = false; E.lack = false; $('ef').reset(); checkDup(); paintBad({}); setSend(''); syncKind(); syncMail(); draftNote(); };
  }
}
function openForm() { $('formBox').hidden = false; $('doneBox').hidden = true; restoreDraft(); draftNote(); renderState(); showForm(); }
/* フォームの先頭を必ず画面に出す。なめらかな移動は、途中の描き直しやアプリ内ブラウザで止まることがあるので使わない。描き終わったあとにもう一度確かめる */
function showForm() {
  const go = () => $('formBox').scrollIntoView({ block: 'start' });
  go();
  setTimeout(() => { if ($('formBox').hidden) return; const y = $('formBox').getBoundingClientRect().top; if (y < -40 || y > innerHeight * 0.4) go(); }, 250);
}
function readForm() {
  const f = $('ef'), g = (n) => String((f.elements[n] && f.elements[n].value) || '').trim();
  const div = (document.querySelector('input[name="div"]:checked') || {}).value || '';
  return { mail2: g('mail2').normalize('NFKC'), kind: kindNow(), div, name: g('name'), kana: g('kana'), m1: g('m1'), m2: g('m2'), m3: g('m3'), m4: g('m4'), rep: g('rep'), with: g('with'), phone: half(g('phone')), mail: g('mail').normalize('NFKC'), oc: g('oc'), club: g('club'), pref: g('pref'), sns: f.elements.sns.checked, local: f.elements.local.checked, agree: f.elements.agree.checked, cxok: f.elements.cxok.checked };
}
/* 先行の上限に届いたときの文言（日付の途中で折り返さない） */
function fullHtml(gen) { return `<p>先行受付の枠は<wbr>埋まりました。<wbr>${dtHtml(gen || generalOf(E.conf))}<wbr>からの<wbr>一般受付で<wbr>申し込めます</p>`; }
/* フォームで止める理由（check と同じ条件）：先行の枠が埋まった／県民の条件なしで一般受付の前。一般受付の開始の前後30秒は止めない */
function fullBlock(v) { return !!v.div && phase(serverNow()) === 'pre' && !nearGeneral() && localLeft(v.div + '_' + v.kind) === 0; }
function timeBlock(v) { return !v.local && phase(serverNow()) !== 'open' && !nearGeneral(); }
/* 申し込めない理由をすべて集める（{ 欄の名前: 理由 }。画面の上から順） */
const LABEL = { div: '部門', local: '徳島県民の条件', name: 'チーム名', kana: 'チーム名のふりがな', m1: 'メンバー 1人目', m2: 'メンバー 2人目', m3: 'メンバー 3人目', rep: '代表者の名前', phone: '電話番号', mail: 'メールアドレス', mail2: 'メールアドレス（もう一度）', oc: 'オープンチャットで使う名前', cxok: 'キャンセル料の確認', agree: '大会要項への同意' };
function findBad(v) {
  const bad = {}, none = '入っていません';
  if (!v.div) bad.div = 'エキスパートかビギナーを選んでください';
  else if (fullBlock(v)) bad.div = 'FULL';
  if (timeBlock(v)) bad.local = 'チェックが入っていません。当てはまらない方は、' + fmtDTm(generalOf(E.conf)) + 'からの一般受付で申し込めます';
  if (v.kind === 'team') {
    ['name', 'kana', 'm1', 'm2', 'm3'].forEach((k) => { if (!v[k]) bad[k] = none; });
    if (v.name.includes('/')) bad.name = '半角の「/」は使えません。「・」や全角の「／」にしてください'; // 保存先の道筋の区切りになる文字
  }
  if (!v.rep) bad.rep = none;
  if (!v.phone) bad.phone = none; else if (!/^[0-9+()\- ]{8,20}$/.test(v.phone)) bad.phone = '数字とハイフンで入れてください';
  if (!v.mail) bad.mail = none;
  else if (!/^[^@\s\/]+@[^@\s\/]+\.[^@\s\/]+$/.test(v.mail)) bad.mail = 'メールアドレスの形を確かめてください';
  if (!verifiedMail() && !v.mail2) bad.mail2 = none;
  else if (!verifiedMail() && !bad.mail && normMail(v.mail) !== normMail(v.mail2)) bad.mail2 = '上のメールアドレスと違っています';
  if (!v.oc) bad.oc = none;
  if (!v.cxok) bad.cxok = 'キャンセル料の表を読んで、チェックを入れてください';
  if (!v.agree) bad.agree = 'チェックが入っていません';
  return bad;
}
function paintBad(bad) {
  document.querySelectorAll('#ef .err').forEach((p) => { p.hidden = true; });
  document.querySelectorAll('#ef [aria-invalid]').forEach((x) => x.removeAttribute('aria-invalid'));
  Object.keys(bad).forEach((k) => { const p = $('e_' + k); if (p) { if (bad[k] === 'FULL') p.innerHTML = fullHtml(); else p.textContent = bad[k]; p.hidden = false; } const inp = $('ef').elements[k]; if (inp && inp.setAttribute) inp.setAttribute('aria-invalid', 'true'); });
}
/* 欄へ動く。チェックや選択の欄は、フォーカスだけでは画面が動かないスマホがあるので、必ず自分で動かす */
function goField(k) {
  const x = $('ef').elements[k], el = x && x.focus ? x : x && x[0];
  if (!el) return;
  try { el.focus({ preventScroll: true }); } catch (e) {}
  (el.closest('label') || el).scrollIntoView({ block: 'center' });
}
/* 申し込めない理由を、押したボタンのすぐ上に出す（画面は動かさない）。行を押すとその欄へ動く */
function showLack(bad) {
  const ks = Object.keys(bad); E.lack = true;
  if (!ks.length) { setSend('<p><b>必須の項目が<wbr>そろいました。</b><wbr>下の<wbr>「この内容で申し込む」を<wbr>押してください。</p>', 'busy'); return; }
  /* 中身が変わらないときは描き直さない（欄から出るだけでボタンの位置が動き、押しそこねるのを防ぐ） */
  const sig = JSON.stringify(bad); if (E.lackSig === sig && !$('sendBox').hidden && $('sendBox').querySelector('.lack')) return; E.lackSig = sig;
  setSend(`<p class="bad">まだ申し込めません<wbr>（あと${ks.length}か所）</p><p class="note">押すと、<wbr>その欄へ動きます。</p><ul class="lack">${ks.map((k) => `<li><button type="button" data-go="${k}"><span><b>${esc(LABEL[k])}</b><small>${bad[k] === 'FULL' ? '先行受付の枠は埋まりました' : esc(bad[k])}</small></span><i>直す</i></button></li>`).join('')}</ul>`, 'bad');
  $('sendBox').querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => goField(b.dataset.go); });
}
/* 一度止まったあとは、直すたびに一覧を減らす */
function relack() { if (!E.lack || E.sending || E.pend) return; const bad = findBad(readForm()); paintBad(bad); showLack(bad); }
function check(v) {
  const bad = findBad(v); paintBad(bad);
  if (!Object.keys(bad).length) { E.lack = false; return true; }
  showLack(bad);
  const box = $('sendBox'); try { box.focus({ preventScroll: true }); } catch (e) {}
  const r = box.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) box.scrollIntoView({ block: r.height > innerHeight * 0.8 ? 'start' : 'center' });
  return false;
}
/* メールの確認を済ませた端末では、そのアドレスで申し込む（ルールでも同じアドレスかを確かめる） */
function verifiedMail() { return E.me && E.me.verified ? E.me.email : ''; }
/* 申し込みフォームのメール欄を固定するアドレス（確かめ済みのアドレス。2件目からも同じアドレスで申し込める） */
function syncMail() {
  const m = verifiedMail(), f = $('ef');
  if (!m && f.elements.mail.readOnly) f.elements.mail.value = ''; // 固定を外したら空にして、入れられるようにする
  f.elements.mail.readOnly = !!m; if (m) f.elements.mail.value = m;
  $('mail2L').hidden = !!m;
  $('mailVerified').hidden = !m;
  $('mailVerified').innerHTML = m ? '✓ このアドレスは確認済みです。<button type="button" class="lnk" id="mailOther">別のアドレスで申し込む</button>' : '';
  if (m) $('mailOther').onclick = () => B.logout();
}
function half(s) { return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[ー－―‐‑‒–−ｰ]/g, '-').replace(/[（]/g, '(').replace(/[）]/g, ')').replace(/\u3000/g, ' ').replace(/[＋]/g, '+'); }
function setSend(html, cls) { const b = $('sendBox'); b.hidden = !html; b.className = 'sendbox ' + (cls || ''); b.innerHTML = html || ''; }
const activeEntries = new Map();
/* 送る・送り直す・確かめ直すは、すべてここを通る。思わぬエラーでも、何も出ないまま止まらない。終わったら、結果の枠を必ず画面の中に出す */
async function trySend(ev) {
  if (ev && ev.preventDefault) ev.preventDefault();
  try { await send(); } catch (e) {
    E.sending = false; $('sendBtn').disabled = false;
    setSend(`<p><b>申し込みできませんでした。</b><wbr>画面を開き直して、<wbr>もう一度お試しください。</p><p class="note">（${esc((e && (e.code || e.message)) || '')}）</p>`, 'bad');
  }
  const b = $('sendBox'); if (b.hidden || $('formBox').hidden) return;
  const y = b.getBoundingClientRect(); if (y.top > innerHeight - 80 || y.bottom < 80) b.scrollIntoView({ block: 'center' });
}
async function send() {
  if (E.sending) return;
  /* 送り直しは、この画面で作った申し込み（または開き直したときに残っていた申し込み）だけ */
  let pend = E.pend;
  const checking = !!pend;
  const v = pend ? pend.form : readForm();
  if (!pend) {
    /* フォームで止める前に確かめ直す（覚えておいた古い情報や、受付設定の初期値で止めない）
       ・開始時刻を理由に止めそうで、最新の受付設定がまだ届いていなければ、受付設定を読み直す
       ・先行の枠が埋まったように見えるときは、選んだ枠を読み直す
       読み直しは、保存先の読み込み（ready）も含めて8秒まで。確かめられなければ止めずに、もう一度確かめるボタンを出す */
    if (fullBlock(v) || timeBlock(v)) {
      const pool = v.div + '_' + v.kind;
      const what = fullBlock(v) ? 'pool' : 'conf'; let fail = false; // 何を確かめられなかったかの言い方
      E.sending = true; $('sendBtn').disabled = true; setSend('<p>空きと受付の時刻を<wbr>確かめています…</p>', 'busy'); // 読み直している間に二度押ししない
      try {
        await Promise.race([(async () => {
          const b = await ready();
          if (!E.fresh.conf) { const c = await b.get(ROOT + '/conf/entry'); E.conf = c || { openAt: DEFAULT_OPEN, closeAt: 0, stopped: false }; E.fresh.conf = true; renderState(); renderFresh(); }
          if (fullBlock(v)) { const x = await b.get(ROOT + '/pools/' + pool); if (x) { E.pools[pool] = x; renderLeft(); } }
        })(), new Promise((_, rj) => setTimeout(() => rj(new Error('slow')), 8000))]);
      } catch (e) { fail = true; }
      E.sending = false; $('sendBtn').disabled = false; setSend('');
      if (fail) {
        setSend(`<p>${what === 'conf' ? '受付の時刻を' : '空きを'}<wbr>確かめられませんでした。<wbr>電波を確かめて、<wbr>もう一度<wbr>確かめてください。</p><button type="button" class="btn main" id="recheck">もう一度確かめる</button>`, 'warn');
        $('recheck').onclick = trySend;
        return;
      }
    }
    if (!check(v)) return;
    v.phone = half(v.phone); v.mail = normMail(v.mail); /* 画面に見えているアドレスで送る（黙って別のアドレスに替えない） */ delete v.mail2; delete v.agree; delete v.cxok; if (E.again && E.again === v.mail) v.again = true; // 確かめたアドレスと同じときだけ
    if (v.kind === 'team') v.pin = randPin(); // 先に決めておく：返事が届かず確かめ直したときも、完了の画面に同じPINを出せる
    pend = E.pend = { key: randKey(20), form: v };
    try { localStorage.setItem(LK, JSON.stringify(pend)); } catch (e) {}
  }
  E.sending = true; $('sendBtn').disabled = true;
  setSend(`<p>申し込みを送っています（${esc(DIVS[v.div])}・${v.kind === 'team' ? esc(v.name) : esc(v.rep)}）…</p>`, 'busy');
  /* 混み合って送り直している間は、その状態を出す（「まだ返事を待っています」で上書きしない） */
  let retried = 0;
  const slow = setTimeout(() => { if (!retried) setSend('<p>まだ返事を待っています。電波の弱い場所では時間がかかります。このまま待ってください。</p>', 'busy'); }, 8000);
  const onRetry = (n) => { retried = n; if (E.sending && E.pend === pend) setSend(`<p>申し込みが集中しています。<wbr>自動で送り直しています<wbr>（${n}回目）</p><p class="note">このまま<wbr>待ってください。<wbr>同じ申し込みが<wbr>2つになることは<wbr>ありません。</p>`, 'busy'); };
  let watching = true, timeout;
  const previous = activeEntries.get(pend.key);
  async function result() {
    await ready();
    if (checking) {
      const pub = await B.get(ROOT + '/pub/' + pend.key);
      if (pub) {
        const { no, status, wno, div, kind } = pub;
        return { no, status, wno, div, kind };
      }
      if (previous) return previous;
      if (!watching) throw Object.assign(new Error(), { code: 'deadline-exceeded' });
    }
    /* 確かめたアドレスと違うアドレスで申し込むときは、先にその確認を終える（ルールは、確かめたアドレスと同じかを見る） */
    if (verifiedMail() && v.mail !== verifiedMail()) await B.logout();
    const submit = () => submitEntry(B, v, pend.key, false, onRetry);
    const task = navigator.locks
      ? navigator.locks.request('t3-entry-' + BOX + '-' + pend.key, submit)
      : submit();
    activeEntries.set(pend.key, task);
    try { return await task; }
    finally { activeEntries.delete(pend.key); }
  }
  try {
    const deadline = new Promise((_, reject) => {
      timeout = setTimeout(() => reject(Object.assign(new Error(), { code: 'deadline-exceeded' })), 100000);
    });
    const r = await Promise.race([result(), deadline]);
    /* 端末に覚える記録は、受付番号・部門・種類・状態・伏せたメールアドレスだけ（名前は、この画面を出している間だけ手元に持つ。
       確認メールは、いま手元にある v.mail で送る） */
    /* 送った申し込みの書きかけだけを消す（別のタブで書いている、ほかの申し込みの分は残す） */
    const dr = getDraft(); if (dr && dr.rep.trim() === v.rep && (v.kind === 'solo' || dr.name.trim() === v.name)) dropDraft();
    E.restored = false;
    E.pend = null; E.done = Object.assign(doneRecord(Object.assign({ mail: v.mail }, r)), { name: v.kind === 'team' ? v.name : v.rep, pin: v.kind === 'team' && v.pin || '' }); // PIN はこの画面を出している間だけ（doneRecord に入れない）
    try { localStorage.removeItem(LK); localStorage.setItem(LD, JSON.stringify(doneRecord(E.done))); } catch (e) {}
    E.sending = false; $('sendBtn').disabled = false; setSend('');
    showDone(true, v.mail);
    E.again = ''; E.last = { phone: v.phone, mail: v.mail }; // 続けて2件目を申し込むときに入れておく（画面を開いている間だけ。端末には残さない）
    if (verifiedMail()) loadMine();
  } catch (e) {
    E.sending = false; $('sendBtn').disabled = false;
    const t = errText(e);
    if (e && e.code === 'mail-again') {
      E.pend = null; try { localStorage.removeItem(LK); } catch (x) {}
      setSend('<p><b>この<wbr>メールアドレスでは、<wbr>もう<wbr>申し込みがあります。</b></p><p>前とは<wbr>別の<wbr>チーム・<wbr>別の人の<wbr>申し込みですか？</p><div class="row"><button type="button" class="btn sub" id="againNo">送らない</button><button type="button" class="btn main" id="againYes"><span>別の申し込みとして<wbr>送る</span></button></div>', 'warn');
      $('againYes').onclick = () => { E.again = v.mail; trySend(); }; $('againNo').onclick = () => setSend('');
      return;
    }
    if (e && e.code === 'local-full') { E.pend = null; try { localStorage.removeItem(LK); } catch (x) {} setSend(fullHtml(e.gen), 'bad'); return; }
    if (t === 'NET') {
      setSend(`<p><b>送信の結果を確認できていません。</b>申し込みが届いているかを再確認します。</p><p class="note">電波が戻ると自動で確かめます。同じ申し込みが2つになることはありません。</p><button type="button" class="btn main" id="resend">いま確かめる</button>`, 'warn');
      $('resend').onclick = trySend;
    } else {
      E.pend = null; try { localStorage.removeItem(LK); } catch (x) {}
      setSend(`<p><b>申し込みできませんでした</b></p><p>${esc(t)}</p>${e && e.code ? `<p class="note">（理由の番号：${esc(e.code)}）</p>` : ''}`, 'bad');
    }
  } finally {
    watching = false; clearTimeout(slow); clearTimeout(timeout);
  }
}
/* メールアドレスを伏せた形（例：m●●●@gmail.com） */
function maskMail(m) { const s = String(m || ''), i = s.indexOf('@'); return i < 1 ? (s ? '●●●' : '') : (s[0] === '●' ? s : s[0] + '●●●' + s.slice(i)); }
/* 端末に覚える完了の記録の形（これ以外の項目は入れない）。名前はチーム名だけ（公開の一覧には無いので、開き直したときのために覚える）。個人の名前は入れない */
function doneRecord(x) { return { no: x.no, div: x.div, kind: x.kind, status: x.status, mail: maskMail(x.mail), name: x.kind === 'team' ? String(x.name || '') : '' }; }
function showDone(fresh, fullMail) {
  let d = E.done;
  if (!d) {
    try {
      const raw = localStorage.getItem(LD), o = raw && JSON.parse(raw);
      if (o) {
        /* 前の版で覚えた記録（名前・メールアドレスそのまま・受付キーなど）は、決まった形に直して覚え直す */
        d = E.done = doneRecord(o);
        if (JSON.stringify(d) !== raw) localStorage.setItem(LD, JSON.stringify(d));
      }
    } catch (e) {}
  }
  if (!d) return;
  const pub = E.pubs.find((x) => x.no === d.no && x.div === d.div && x.kind === d.kind);
  const nm = d.name || '';
  const st = pub ? pub.status : d.status, rank = pub && pub.status === 'wait' ? waitRank(E.pubs, pub) : 0;
  $('formBox').hidden = true; $('doneBox').hidden = false;
  $('doneBox').innerHTML = `<h2 class="bar">${st === 'ok' ? '受け付けました' : st === 'wait' ? 'キャンセル待ちで受け付けました' : '取り消し済みの申し込み'}</h2>
    <dl class="rcpt"><dt>受付番号</dt><dd class="no">${esc(d.no)}</dd><dt>部門</dt><dd>${divisionLabel(d.div, d.kind)}</dd>${nm ? `<dt>名前</dt><dd>${esc(nm)}</dd>` : ''}<dt>状態</dt><dd>${st === 'ok' ? '<b>参加確定</b>' : st === 'wait' ? `<b>キャンセル待ち ${rank || ''}番目</b>` : '取り消し'}</dd>${d.pin && st === 'ok' ? `<dt>PIN</dt><dd class="pin">${esc(d.pin)}</dd>` : ''}</dl>
    ${d.pin && st === 'ok' ? '<p class="note"><b>PINは<wbr>大会当日、<wbr>結果を<wbr>入れるときに<wbr>使います。</b><wbr>チームの外の<wbr>人には<wbr>見せないでください。<wbr>この画面を<wbr>閉じたあとは、<wbr>確認の<wbr>メールの<wbr>リンクから<wbr>見られます。</p>' : ''}
    <p><b>この画面を<wbr>スクリーンショットで<wbr>残してください。</b></p>
    <div class="mailwarn" id="mailNote">${E.mailMsg || (fresh ? '<p>確認のメールを送っています…</p>' : MAILHELP(d.mail, false, d.kind === 'solo', st === 'wait'))}</div>
    ${st === 'wait' ? '<p class="note">繰り上がったときは、運営から連絡します。「申し込みの確認」にも「参加確定」と出ます。</p>' : ''}${st === 'wait' ? `<p class="note ctc" data-ctc="wait">${contactText(true)}</p>` : ''}
    <button type="button" class="btn sub" id="again">別の申し込みをする</button>`;
  $('again').onclick = () => { E.done = null; E.again = E.last ? E.last.mail : ''; try { localStorage.removeItem(LD); } catch (e) {} $('ef').reset(); checkDup(); E.lack = false; paintBad({}); setSend(''); syncKind(); if (E.last) { const f = $('ef').elements; f.phone.value = E.last.phone; f.mail.value = f.mail2.value = E.last.mail; } syncMail(); $('doneBox').hidden = true; openForm(); };
  if (fresh && fullMail) sendLink(fullMail, true);
  renderState();
  if (fresh) $('doneBox').scrollIntoView({ block: 'start' }); // 長いフォームが閉じたあと、受付番号が画面の外に出ないように
}
/* ===== 申し込みの確認（登録したメールに届くリンクで開く） ===== */
/* 確認メールの案内。迷惑メールに入りやすいことをはっきり書く（2026-11-30 丸岡さんの試しで迷惑メールに入った） */
function MAILHELP(mail, sent, solo, plain) {
  return `<p>${sent ? '' : ''}<b>${esc(mail)}</b> に<wbr>確認のメールを${sent ? '送りました' : '送っています'}。メールのリンクを開くと、<wbr>${plain ? '申し込みの内容と<wbr>いまの状態を<wbr>見られます。' : `${solo ? '申し込みの内容と' : 'PINと'}<wbr>オープンチャットの<wbr>案内が出ます。${solo ? '<wbr>PINは、<wbr>チームが<wbr>決まってから<wbr>メールで<wbr>お知らせします。' : ''}`}</p>
    <p class="hot">迷惑メールのフォルダに<wbr>入っていることが<wbr>多いです。<wbr>受信箱に<wbr>なければ、<wbr>迷惑メールを<wbr>見てください。</p>
    <p class="note">差出人：<span class="addr">noreply@<wbr>torikera3-afec3.<wbr>firebaseapp.com</span><br>件名：「…にログイン」<wbr>（英語のこともあります）<br>数分たっても<wbr>どこにもないときは、<wbr>下の「申し込みの確認」から<wbr>送り直せます。</p>`;
}
function linkUrl() { const q = new URLSearchParams(location.search); ['oobCode', 'mode', 'apiKey', 'lang', 'v'].forEach((k) => q.delete(k)); const s = q.toString(); return location.origin + location.pathname + (s ? '?' + s : '') + '#check'; }
async function sendLink(mail, auto) {
  const box = auto ? { set innerHTML(v) { const el = $('mailNote'); if (el) el.innerHTML = v; } } : null;
  if (auto) E.mailMsg = '';
  try {
    await ready();
    await B.sendLink(normMail(mail), linkUrl());
    /* この端末でリンクを開いたとき、アドレスを打たずに済むよう覚える（確かめ済みのアドレスなら覚えない。確かめ終わったら消す） */
    if (normMail(mail) !== verifiedMail()) setLM(mail);
    const t = MAILHELP(auto ? maskMail(mail) : mail, true, !!(auto && E.done && E.done.kind === 'solo'), !auto || !!(E.done && E.done.status === 'wait')); // 完了画面では伏せた形で出す
    if (box) { E.mailMsg = t; box.innerHTML = t; } else { E.checkMsg = t; E.checkErr = false; renderCheck(); }
  } catch (e) {
    const t = '<p>確認のメールを送れませんでした。少し時間をおいて、下の「申し込みの確認」から送り直してください。</p>';
    if (box) { E.mailMsg = t; box.innerHTML = t; } else { E.checkMsg = t + `<p class="note">（${esc((e && e.code) || '')}）</p>`; E.checkErr = true; renderCheck(); }
  }
}
function maskPhone(p) { const d = String(p || ''); return d.length > 4 ? '＊'.repeat(Math.min(8, d.length - 4)) + d.slice(-4) : d; }
function renderCheck() {
  const el = $('check');
  if (E.linkFail) {
    el.innerHTML = `<div class="msg bad"><p>メールのリンクを開けませんでした。確認のメールが届いたメールアドレスを入れて、もう一度確かめてください。</p></div>
      <form id="lf" novalidate><label class="fl">メールアドレス<input name="lm" type="email" inputmode="email" autocomplete="email"></label><button type="submit" class="btn main">このリンクで確かめる</button></form>
      <p class="note">リンクの期限が切れているときは、下から送り直してください。</p><button type="button" class="btn sub" id="lfNew">リンクを送り直す</button>`;
    $('lf').onsubmit = (ev) => { ev.preventDefault(); finishWith(normMail($('lf').elements.lm.value)); };
    $('lfNew').onclick = () => { E.linkFail = false; E.checkMsg = ''; history.replaceState(null, '', linkUrl().replace(location.origin, '')); renderCheck(); };
    return;
  }
  if (E.me && E.me.verified) {
    const x = E.myEnt;
    if (x === undefined) { el.innerHTML = '<p class="muted">申し込みを探しています…</p>'; return; }
    if (E.myErr) { el.innerHTML = `<div class="msg bad"><p>申し込みを読み込めませんでした。電波を確かめてください。</p></div><button type="button" class="btn main" id="reload">もう一度読み込む</button>`; $('reload').onclick = loadMine; return; }
    if (!x) { el.innerHTML = `<p>✓ <b>${esc(E.me.email)}</b> は確認できました。${E.conf && E.conf.purgedAt ? '大会が終わったので、申し込みの情報は消しました。' : 'まだ申し込みはありません。'}</p><p class="note">${E.conf && E.conf.purgedAt ? 'ご参加ありがとうございました。' : ['open', 'pre'].includes(phase(serverNow())) ? '上の「申し込む」から、このアドレスで申し込めます。' : '受付が始まったら、この端末から、このアドレスで申し込めます。'}</p><button type="button" class="btn sub" id="logoutA">別のメールアドレスで確かめる</button>`; $('logoutA').onclick = () => B.logout(); return; }
    const one = (x) => {
    const pub = E.pubs.find((p) => p.no === x.no && p.div === x.div && p.kind === x.kind) || x;
    const st = pub.status, rank = st === 'wait' ? waitRank(E.pubs, Object.assign({}, x, pub)) : 0;
    /* 個人エントリー：使うのは、チームを組んだときにできる「チームのPIN」。申し込みのときの番号は結果入力に使えないので出さない */
    const tm = x.kind === 'solo' && st === 'ok' && x.team ? x.team : null;
    return `<dl class="rcpt"><dt>受付番号</dt><dd class="no">${esc(x.no)}</dd><dt>状態</dt><dd>${st === 'ok' ? '<b>参加確定</b>' : st === 'wait' ? `<b>キャンセル待ち ${rank}番目</b>` : '取り消し'}</dd>
      <dt>部門</dt><dd>${divisionLabel(x.div, x.kind)}</dd>
      ${x.kind === 'team' ? `<dt>チーム名</dt><dd>${esc(x.name)}（${esc(x.kana)}）</dd><dt>メンバー</dt><dd>${[x.m1, x.m2, x.m3].map(esc).join('、')}${x.m4 ? '、補欠 ' + esc(x.m4) : ''}</dd>` : `<dt>一緒に組みたい人</dt><dd>${esc(x.with || 'なし')}</dd>${tm ? `<dt>チーム</dt><dd><b>${esc(tm.name)}</b></dd><dt>メンバー</dt><dd>${(tm.mem || []).map(esc).join('、')}</dd>` : ''}`}
      <dt>代表者</dt><dd>${esc(x.rep)}</dd><dt>電話</dt><dd>${esc(maskPhone(x.phone))}<small>（末尾4桁）</small></dd><dt>メール</dt><dd>${esc(x.mail)}</dd><dt>オープンチャットの名前</dt><dd>${esc(x.oc)}</dd>
      ${st === 'ok' && (x.kind === 'team' || tm) ? `<dt>${tm ? 'チームのPIN' : 'PIN'}</dt><dd class="pin">${esc(tm ? tm.pin : x.pin)}</dd>` : st !== 'ok' ? '' : '<dt>PIN</dt><dd>チームが決まると、ここに出ます</dd>'}</dl>
      ${x.kind === 'solo' && !tm && st === 'ok' ? '<p class="note">チームは運営が3人ずつ組みます。決まったら、チーム名とPINをメールでお知らせします。</p>' : ''}
      ${st === 'ok' && (x.kind === 'team' || tm) ? '<p class="note">PINは大会当日、結果を入れるときに使います。人に見られる場所には書かないでください。</p>' : ''}
      ${st === 'wait' ? '<p class="note">繰り上がったら、この画面に「参加確定」と出ます。運営からも連絡します。</p>' : ''}
      ${st !== 'cancel' && x.kind === 'team' && memOn() ? `<button type="button" class="btn sub" data-mem="${esc(x.key)}">メンバーを変える</button>` : ''}
      ${st === 'cancel' ? '' : `<p class="note ctc" data-ctc="${st}">${contactText(st === 'wait')}</p>`}`;
    };
    const L = E.mine && E.mine.length ? E.mine : [x], stOf = (y) => (E.pubs.find((p) => p.no === y.no && p.div === y.div && p.kind === y.kind) || y).status, okN = L.filter((y) => stOf(y) === 'ok');
    el.innerHTML = `${L.length > 1 ? `<p><b>この<wbr>アドレスの<wbr>申し込みは<wbr>${L.length}件です。</b></p>` : ''}${L.map((y) => `<div class="mine">${one(y)}</div>`).join('')}
      ${okN.length ? (E.oc ? `<div class="ocbox"><p>次に、LINEのオープンチャットに入ってください。${okN.map((y) => '「' + esc(y.oc) + '」').join('')}の名前で入ってください。</p><a class="btn main wide" href="${esc(E.oc)}" target="_blank" rel="noopener">オープンチャットに入る</a></div>` : '<p class="muted">オープンチャットの案内を準備しています。</p>') : ''}
      <button type="button" class="btn sub" id="logoutA">この端末での確認を終える</button>`;
    el.querySelectorAll('[data-mem]').forEach((b) => { b.onclick = () => openMem(L.find((y) => y.key === b.dataset.mem)); });
    $('logoutA').onclick = () => B.logout();
    return;
  }
  const saved = getLM();
  el.innerHTML = `<p>メールアドレスに<wbr>確認のリンクを<wbr>送ります。<wbr>リンクを開くと、<wbr>申し込みの内容・<wbr>状態・<wbr>PINが<wbr>見られます。<wbr><b>受付開始の前に、<wbr>メールが届くかを<wbr>確かめておくのも<wbr>おすすめです。</b></p><p class="hot">メールは<wbr>迷惑メールの<wbr>フォルダに<wbr>入ることが<wbr>多いです。</p>
    <form id="cf" novalidate><label class="fl">メールアドレス<input name="cm" type="email" inputmode="email" autocomplete="email" value="${esc(saved)}"></label><button type="submit" class="btn main">確認のリンクを送る</button></form>
    ${E.checkMsg ? `<div class="${E.checkErr ? 'msg bad' : 'msg'}">${E.checkMsg}</div>` : ''}`;
  $('cf').onsubmit = (ev) => { ev.preventDefault(); const m = normMail($('cf').elements.cm.value); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { E.checkMsg = '<p>メールアドレスの形を確かめてください。</p>'; E.checkErr = true; renderCheck(); return; } E.checkMsg = '<p>送っています…</p>'; E.checkErr = false; renderCheck(); sendLink(m, false); };
}
async function finishWith(m) {
  try {
    await B.finishLink(m, location.href);
    E.linkFail = false; clearLMIf(m);
    history.replaceState(null, '', linkUrl().replace(location.origin, ''));
    setTimeout(() => $('checkBox').scrollIntoView(), 300);
  } catch (e) { E.linkFail = true; renderCheck(); setTimeout(() => $('checkBox').scrollIntoView(), 300); }
}
async function finishLinkIfAny() {
  if (!B.isLink(location.href)) return;
  /* メールのリンクで開いたときだけ auth を読み込み、本当にリンクかを確かめ直す */
  try { await B.loadAuth(); } catch (e) { E.linkFail = true; renderCheck(); return; }
  if (!B.isLink(location.href)) return;
  const m = getLM();
  if (!m) { E.linkFail = true; renderCheck(); setTimeout(() => $('checkBox').scrollIntoView(), 300); return; } // 別の端末で開いた：アドレスを入れてもらう
  await finishWith(m);
}
/* ===== メンバーの変更 =====
   受付番号とPIN（または、メールで確かめた本人）で、チームが自分で直す。大会の前の日まで。守りはルールの memOk。
   PIN だけの人には、いまのメンバーを見せられない（申込は本人と運営しか読めない）ので、全員を入れ直してもらう。
   ルールの版11が公開されると、運営画面が受付設定に rules を書き、この欄が出る */
function memOn() { return !!(E.conf && E.conf.rules >= 11 && !E.conf.purging && serverNow() < memUntilOf(E.conf)); }
const MEM = { open: false, ent: null, busy: false, done: null, run: 0, writing: false };
/* 開いている欄・名前・結果をすべて捨てる。送信中の処理も失効させる（ログアウト・別の人への切り替え・欄が使えなくなったとき） */
function dropMem() { MEM.run++; MEM.open = MEM.busy = false; MEM.ent = MEM.done = null; $('mem').innerHTML = ''; $('mem').dataset.k = ''; }
function memBlock() { return MEM.open && [...$('mem').querySelectorAll('input')].some((i) => i.value); }
function renderMem(force) {
  if (MEM.busy) return;
  const on = memOn(); $('memBox').hidden = !on; if (!on) { if (MEM.open || MEM.done) dropMem(); return; }
  const key = MEM.open ? 'open' : MEM.done ? 'done' : 'shut'; if (!force && $('mem').dataset.k === key) return; // 入力中の文字を消さない
  $('mem').dataset.k = key;
  if (!MEM.open) {
    const d = MEM.done;
    $('mem').innerHTML = `${d ? `<div class="msg" role="status"><p><b>${esc(d.no)}${d.name ? ' ' + esc(d.name) : ''} の<wbr>メンバーを<wbr>変えました</b></p><p>${d.m.slice(0, 3).map(nw).join('、<wbr>')}${d.m[3] ? '、<wbr>補欠 ' + nw(d.m[3]) : ''}</p></div>` : '<p>受付番号と<wbr>PINで、<wbr>自分で<wbr>変えられます。<wbr>大会の<wbr>前の日まで<wbr>何度でも<wbr>できます。</p>'}
      <button type="button" class="btn sub" id="memOpen">${d ? 'もう一度変える' : 'メンバーを変える'}</button>`;
    $('memOpen').onclick = () => openMem(null); return;
  }
  const x = MEM.ent, f = (n, l, v, need, more) => `<label class="fl">${l}<span class="${need ? 'req' : 'opt'}">${need ? '必須' : '任意'}</span><input name="${n}" value="${esc(v || '')}" ${more || 'maxlength="40" autocomplete="off"'}></label>`;
  $('mem').innerHTML = `<form id="memF" novalidate>${x ? `<p><b>${esc(x.no)} ${esc(x.name)}</b></p>` : f('no', '受付番号', E.done && E.done.kind === 'team' ? E.done.no : '', true, 'maxlength="8" autocomplete="off" autocapitalize="characters" placeholder="例：E12"') + f('pin', 'PIN（数字6けた）', '', true, 'maxlength="6" inputmode="numeric" autocomplete="off"') + '<p class="note">PINは、<wbr>確認の<wbr>メールの<wbr>リンクから<wbr>見られます。</p><p><b>変わらない人も<wbr>含めて、<wbr>全員の名前を<wbr>入れてください。</b></p>'}
    ${f('m1', '1人目', x && x.m1, true)}${f('m2', '2人目', x && x.m2, true)}${f('m3', '3人目', x && x.m3, true)}${f('m4', '補欠（いなければ空けておく）', x && x.m4, false)}
    <p class="note">先行受付で<wbr>申し込んだ<wbr>チームは、<wbr>変えたあとも<wbr>3人のうち<wbr>2人以上が<wbr>徳島県民の<wbr>条件に<wbr>当てはまるように<wbr>してください。<wbr>代表者が<wbr>代わるときは、<wbr>運営に<wbr>連絡してください。</p>
    <div id="memMsg" role="alert"></div>
    <div class="row"><button type="button" class="btn sub" id="memNo">やめる</button><button type="submit" class="btn main" id="memGo">この内容に変える</button></div></form>`;
  $('memNo').onclick = () => { if (MEM.busy) return; MEM.open = false; MEM.ent = null; renderMem(true); };
  $('memF').onsubmit = (ev) => { ev.preventDefault(); saveMem(); };
}
function openMem(x) { if (MEM.busy) return; MEM.open = true; MEM.ent = x; MEM.done = null; renderMem(true); $('memBox').scrollIntoView({ block: 'start' }); }
async function saveMem() {
  if (MEM.busy) return;
  if (!memOn()) { const past = E.conf && serverNow() >= memUntilOf(E.conf); $('memMsg').innerHTML = `<div class="msg bad"><p>${past ? 'メンバーの変更は<wbr>締め切りました。<wbr>運営に<wbr>連絡してください。' : 'いまは<wbr>変えられません。<wbr>画面を<wbr>開き直して<wbr>ください。'}</p></div>`; return; }
  /* 書き始めた変更の返事がまだなら、次を送らせない（ログアウトで欄を捨てたあとも、書き込みは取り消せない） */
  if (MEM.writing) { $('memMsg').innerHTML = '<div class="msg"><p>前の変更の<wbr>返事を<wbr>待っています。<wbr>少し待ってから<wbr>もう一度<wbr>押してください。</p></div>'; return; }
  const f = $('memF').elements, g = (n) => (f[n] ? f[n].value.trim() : ''), say = (h, c) => { $('memMsg').innerHTML = h ? `<div class="msg ${c || ''}"><p>${h}</p></div>` : ''; };
  const x = MEM.ent, m = [g('m1'), g('m2'), g('m3'), g('m4')], no = half(g('no').normalize('NFKC')).replace(/\s/g, '').toUpperCase(), pin = half(g('pin')).replace(/\s/g, '');
  const lack = [!x && !/^[EB]\d+$/.test(no) && ['no', /^(ES|BS)/.test(no) ? 'この欄で変えられるのは、チームの申し込みだけです' : '受付番号（例：E12）'], !x && !/^\d{6}$/.test(pin) && ['pin', 'PIN（数字6けた）'], ...[0, 1, 2].map((i) => !m[i] && ['m' + (i + 1), (i + 1) + '人目の名前'])].filter(Boolean);
  ['no', 'pin', 'm1', 'm2', 'm3'].forEach((n) => { if (f[n]) f[n].removeAttribute('aria-invalid'); });
  if (lack.length) { lack.forEach(([n]) => f[n].setAttribute('aria-invalid', 'true')); say('<b>確かめてください：</b><wbr>' + lack.map((l) => nw(l[1])).join('、<wbr>'), 'bad'); return; }
  /* run：この送信の番号。時間切れ・ログアウト・切り替えのあとに古い処理が進んで、新しい内容を上書きしないよう、書く直前に確かめる */
  const run = ++MEM.run, live = () => run === MEM.run, lock = (on) => [...f].forEach((e) => { e.disabled = on; });
  MEM.busy = true; lock(true); say('変えています…');
  let err = '', done = null, wait = 0, slow = 0;
  try {
    /* 番号を調べるところまでは、20秒で打ち切る（まだ何も書いていない） */
    const at = await Promise.race([(async () => {
      const b = await ready(); if (x) return { b, key: x.key, name: x.name };
      const p = (await b.list(ROOT + '/pub', 'no', no))[0];
      if (!p) throw Object.assign(new Error(), { code: 'mem-ng' });
      if (p.status === 'cancel') throw Object.assign(new Error(), { code: 'mem-cancel' });
      return { b, key: p.id, name: p.name };
    })(), new Promise((_, rj) => { wait = setTimeout(() => rj(Object.assign(new Error(), { code: 'mem-slow' })), window.__MEM_WAIT || 20000); })]);
    clearTimeout(wait); if (!live()) return;
    if (!memOn()) throw Object.assign(new Error(), { code: 'mem-off' }); // 調べている間に期限を過ぎた・止まった
    const data = { m1: m[0], m2: m[1], m3: m[2], m4: m[3], memAt: TS };
    if (!x) { data.memK = randKey(12); data.memP = pin + '_' + data.memK; }
    /* 書き始めたら、結果が分かるまで待つ（打ち切ると、あとから届いた古い内容が、直した内容を上書きすることがある） */
    slow = setTimeout(() => { if (live()) say('まだ返事を<wbr>待っています。<wbr>電波の<wbr>よい所で、<wbr>この画面を<wbr>開いたまま<wbr>待ってください。'); }, window.__MEM_WAIT || 8000);
    MEM.writing = true;
    try { await at.b.batch([{ op: 'update', path: ROOT + '/ent/' + at.key, data }]); } finally { MEM.writing = false; }
    done = { no: x ? x.no : no, name: at.name, m };
  } catch (e) {
    const c = (e && e.code) || '';
    err = c === 'mem-cancel' ? 'この<wbr>申し込みは<wbr>取り消されています。'
      : c === 'mem-ng' || c === 'not-found' || (c === 'permission-denied' && !x) ? '受付番号か<wbr>PINが<wbr>違います。<wbr>もう一度<wbr>確かめてください。'
      : c === 'permission-denied' ? '変えられませんでした。<wbr>画面を<wbr>開き直して<wbr>ください。'
      : c === 'mem-slow' ? 'つながりませんでした。<wbr>まだ<wbr>変わっていません。<wbr>電波を<wbr>確かめて、<wbr>もう一度<wbr>押してください。'
      : '変わったかどうかを<wbr>確かめられませんでした。<wbr>もう一度<wbr>押すと、<wbr>いま入れた<wbr>内容に<wbr>なります。';
  } finally { clearTimeout(wait); clearTimeout(slow); }
  if (!live()) return;
  MEM.busy = false; lock(false);
  if (err && !memOn()) { dropMem(); renderMem(true); return; } // 使えなくなっていたら、名前もPINも残さない
  if (err) { say(err, 'bad'); return; }
  MEM.open = false; MEM.ent = null; MEM.done = done; renderMem(true); $('memBox').scrollIntoView({ block: 'nearest' });
  if (E.me && E.me.verified) loadMine();
}
/* 自分の申し込みを読む。読み込み中にログインする人が変わったら、前の人の結果は使わない */
async function loadMine() {
  const seq = ++E.loadSeq, who = E.me && E.me.email;
  E.myEnt = undefined; E.myErr = false; E.oc = ''; renderCheck();
  let rows = null;
  try { rows = await B.list(ROOT + '/ent', 'mail', who); } catch (e) { if (seq !== E.loadSeq) return; E.myErr = true; E.myEnt = null; renderCheck(); return; }
  if (seq !== E.loadSeq || !E.me || E.me.email !== who) return;
  E.myEnt = rows.sort((a, b) => (a.status === 'cancel') - (b.status === 'cancel'))[0] || null;
  E.mine = rows;
  if (rows.some((x) => x.status === 'ok')) { try { const s2 = await B.get(ROOT + '/sec/oc'); if (seq !== E.loadSeq) return; E.oc = (s2 && s2.url) || ''; } catch (e) { E.oc = ''; } }
  renderCheck();
}

/* ===== 開いた直後に出す情報（最後に受け取った枠・一覧・受付設定をこの端末に覚えておく。個人の情報は覚えない） ===== */
const CK = 't3_cache_' + BOX, AK = 't3_authed';
const pick = (o, ks) => { const r = {}; ks.forEach((k) => { if (o && k in o) r[k] = o[k]; }); return r; };
function loadCache() {
  let c = null; try { c = JSON.parse(localStorage.getItem(CK)); } catch (e) {}
  if (!c || !c.at) return false;
  if (c.conf) E.conf = c.conf;
  if (c.pools) E.pools = c.pools;
  if (Array.isArray(c.pubs)) E.pubs = c.pubs;
  if (typeof c.upto === 'number') E.cacheUpto = c.upto;
  E.cacheAt = c.at;
  return true;
}
let cacheT = 0;
function saveCache() {
  clearTimeout(cacheT);
  cacheT = setTimeout(() => {
    /* 枠・一覧・受付設定の最新がそろってから保存する（一部だけ届いたときに、古いものを新しい時刻で残さない） */
    /* 申込の状態は、自分の申し込みを見ている人だけが受け取る。受け取っていない間は、前に覚えた内容と印をそのまま残す。チーム名は覚えない */
    if (!(E.fresh.conf && POOLS.every((p) => E.fresh.pools[p]))) return;
    const pools = {}; POOLS.forEach((p) => { if (E.pools[p]) pools[p] = pick(E.pools[p], ['cap', 'conf', 'wait', 'localCap']); });
    const c = { at: Date.now(), conf: E.conf ? pick(E.conf, ['openAt', 'closeAt', 'stopped', 'generalAt', 'contact', 'purgedAt', 'rules', 'memUntil', 'purging']) : null, pools, pubs: E.pubs.map((x) => pick(x, ['id', 'no', 'div', 'kind', 'status', 'wno', 'at'])), upto: E.fresh.pub ? E.pubUpto : E.cacheUpto };
    try { localStorage.setItem(CK, JSON.stringify(c)); } catch (e) {}
  }, 500);
}
/* 覚えておいた情報を出している間は「○時○分の情報」と出す。受付設定・4つの枠・一覧の最新がそろったら消す */
function renderFresh() {
  const el = $('fresh'); if (!el) return;
  const f = E.fresh, all = f.conf && (f.pub || !PS.watching) && POOLS.every((p) => f.pools[p]); // 一覧を見ていない間は、一覧の新しさを待たない
  if (E.loadErr && !all) { el.hidden = false; el.className = 'fresh bad'; el.innerHTML = `${E.cacheAt ? esc(fmtDT(E.cacheAt)) + 'の情報です。<wbr>' : ''}最新の情報を<wbr>読み込めませんでした。<wbr>電波を確かめて、<wbr>開き直してください。`; return; }
  el.className = 'fresh';
  el.hidden = all || !E.cacheAt;
  if (!el.hidden) el.innerHTML = `${esc(fmtDT(E.cacheAt))}の情報です。<wbr>最新を<wbr>読み込んでいます…`;
}
/* 保存先は開いた直後から読み込み始め、使う所で待つ（読み込めなかったときは、次に使うときに読み込み直す） */
let BP = null;
function ready() {
  if (B) return Promise.resolve(B);
  if (!BP) BP = backend().then((b) => { B = b; return b; }, (e) => { BP = null; throw e; });
  return BP;
}

/* ===== 申込の一覧：まとめ（conf/pubsum）1件＋まとめたあとに届いた分だけを読む =====
   まとめがない（運営画面がまだ作っていない）ときは、これまでどおり全部を購読する。
   前に開いたときの upto があれば、まとめを待たずにすぐ購読を始める（覚えておいた一覧＋そのあとの分で、一覧はそろう）。
   届いたまとめの upto が違えば、一度だけ購読し直す */
const PS = { stops: [], since: undefined, base: null, at: null, u: null };
function pubStop() { PS.stops.forEach((f) => { try { f(); } catch (e) {} }); PS.stops = []; }
function pubMerge() {
  if (PS.since === null) return;
  if (!PS.base || !PS.at || !PS.u) return;
  const m = new Map(); PS.base.forEach((x) => m.set(x.id || x.no, x)); PS.got = new Set();
  /* 同じ申込が両方の購読に入っているときは、新しいほう（運営の変更の時刻 u が大きいほう）を使う */
  const t = (x) => (typeof x.u === 'number' ? x.u : 0);
  PS.at.concat(PS.u).forEach((x) => { const o = m.get(x.id); if (!o || !PS.got.has(x.id) || t(x) >= t(o)) { m.set(x.id, x); PS.got.add(x.id); } });
  E.pubUpto = PS.since; pubShow([...m.values()]);
}
function pubShow(rows) { E.pubs = rows.filter(Boolean); E.fresh.pub = true; renderFresh(); saveCache(); if (!$('doneBox').hidden) showDone(false); if (E.me) renderCheck(); }
function pubSub(since) {
  pubStop(); PS.since = since; PS.at = PS.u = null;
  if (since === null) { E.pubUpto = undefined; PS.stops.push(B.subCol(ROOT + '/pub', (rows) => { if (PS.since === null) pubShow(rows); })); return; }
  /* 時刻で絞った購読が止まったら（エラー）、全部の購読に切り替える（止まった側の古い一覧を使い続けない） */
  const fall = () => { if (PS.since === since) pubSub(null); };
  PS.stops.push(B.subSince(ROOT + '/pub', 'at', since, (rows) => { if (PS.since !== since) return; PS.at = rows.filter(Boolean); pubMerge(); }, fall));
  PS.stops.push(B.subSince(ROOT + '/pub', 'u', since, (rows) => { if (PS.since !== since) return; PS.u = rows.filter(Boolean); pubMerge(); }, fall));
}
/* 購読し直すのは、最初に届いたまとめの印が今の購読と違うとき（覚えた印が古い・新しい）と、印が今の購読より前に戻った・なくなったときだけ。
   印が先へ進んだだけなら、今の購読（それより前からの分も入っている）をそのまま使い、まとめの行だけ入れ替える（見ている人の読み取りを増やさない） */
function watchPubs() {
  if (PS.watching) return;
  PS.watching = true; PS.fresh = false; renderFresh(); // 見始めたら、そろうまで「読み込んでいます」
  if (typeof E.cacheUpto === 'number') { PS.base = E.pubs.slice(); pubSub(E.cacheUpto); }
  PS.sumStop = B.subDoc(ROOT + '/conf/pubsum', (s) => {
    const up = s && Array.isArray(s.rows) && typeof s.upto === 'number' ? s.upto : null;
    const first = !PS.fresh; PS.fresh = true;
    if (up === null) { if (PS.since !== null) pubSub(null); return; }
    PS.base = s.rows;
    /* 購読し直す：まだ購読していない・全部を購読している・最初のまとめと印が違う・印が購読の開始点より前に戻った（その前の分を受け取っていない） */
    if (PS.since === undefined || PS.since === null || (first && PS.since !== up) || up < PS.since) pubSub(up); else pubMerge();
  }, () => { if (PS.since === undefined) pubSub(null); });
}
function unwatchPubs() {
  if (!PS.watching) return;
  PS.watching = false; pubStop(); PS.since = undefined;
  E.fresh.pub = false; renderFresh(); // 止めている間の一覧は最新とは言えない（見始めて、そろったらまた最新に）
  if (PS.sumStop) { try { PS.sumStop(); } catch (e) {} PS.sumStop = null; }
  E.cacheUpto = E.pubUpto; // 次に見始めるときは、いま持っている一覧と印から
}
/* ===== 見ている間だけ受け取る（受付開始の瞬間に、申込1件ごとの通知を全員に配らない） =====
   申込の状態（自分の状態と、待ちの順番を出すため）：申し込み完了の画面・申し込みの確認を見ている間だけ。閉じて30秒で止める。画面には一覧を出さない。
   残りの枠：申し込みフォームを開いている間だけ、選んでいる種類（チーム／1人・2人）の2つ。ほかは開いたときに1回だけ読む */
const SEE = { timer: 0, pools: '', poolStops: [] };
function needList() { return !$('doneBox').hidden || !!E.me; }
function syncWatch() {
  if (needList()) { clearTimeout(SEE.timer); SEE.timer = 0; watchPubs(); }
  else if (PS.watching && !SEE.timer) SEE.timer = setTimeout(() => { SEE.timer = 0; if (!needList()) unwatchPubs(); }, window.__UNWATCH_MS || 30000);
  const want = $('formBox').hidden || document.hidden ? '' : kindNow();
  if (want !== SEE.pools) {
    SEE.poolStops.forEach((f) => { try { f(); } catch (e) {} }); SEE.poolStops = []; SEE.pools = want;
    if (want) ['ex', 'bg'].forEach((d) => { const p = d + '_' + want; SEE.poolStops.push(B.subDoc(ROOT + '/pools/' + p, (x) => { E.pools[p] = x; E.fresh.pools[p] = true; renderLeft(); renderFresh(); saveCache(); })); });
  }
}
function startWatch() {
  /* 枠は開いたときに1回だけ読む（フォームの枠の状況の初めの表示に使う） */
  POOLS.forEach((p) => B.get(ROOT + '/pools/' + p).then((x) => { if (x && !(SEE.pools && p.endsWith(SEE.pools))) { E.pools[p] = x; E.fresh.pools[p] = true; renderLeft(); renderFresh(); saveCache(); } }, () => {}));
  ['formBox', 'doneBox'].forEach((id) => new MutationObserver(syncWatch).observe($(id), { attributes: true, attributeFilter: ['hidden'] }));
  document.addEventListener('change', (ev) => { if (ev.target && ev.target.name === 'kind') syncWatch(); });
  document.addEventListener('visibilitychange', syncWatch);
  syncWatch();
}

/* 申し込みを書いている途中か（途中で新しい版に切り替わって、書いた内容が消えないように） */
function writing() { return !$('formBox').hidden && [...$('ef').elements].some((x) => (x.type === 'checkbox' ? x.checked : x.type !== 'radio' && x.tagName === 'INPUT' && x.value)); }
async function start() {
  initTheme();
  if (BOX === 'test') { $('prevBar').hidden = false; document.title = '【練習】' + document.title; }
  E.fresh = { conf: false, pub: false, pools: {} };
  getLM(); // 1日たった確認リンク用のアドレスを消す
  /* 保存先を待たずに、受付の案内・残りの枠・一覧をすぐ出す（覚えた情報がなければ、受付設定の初期値で案内とカウントダウンを出す） */
  loadCache();
  if (!E.conf) E.conf = { openAt: DEFAULT_OPEN, closeAt: 0, stopped: false };
  const bp = ready();
  $('ef').onsubmit = trySend;
  ['input', 'change'].forEach((n) => $('ef').addEventListener(n, () => { saveDraft(); relack(); }));
  document.querySelectorAll('input[name="kind"]').forEach((r) => { r.onchange = syncKind; });
  $('cancelForm').onclick = () => { if (E.sending) return; E.lack = false; paintBad({}); if (!E.pend) setSend(''); $('formBox').hidden = true; renderState(); };
  $('ef').elements.name.addEventListener('input', () => { dupSeq++; $('dupName').hidden = true; }); // 直し始めたら消す
  $('ef').elements.name.addEventListener('change', checkDup);
  document.querySelectorAll('input[name="div"]').forEach((r) => r.addEventListener('change', checkDup));
  /* 「申し込みの確認」を触ったら、メールのリンクを送るための auth を先に読み込み始める */
  $('check').addEventListener('focusin', () => { ready().then((b) => b.loadAuth()).catch(() => {}); });
  syncKind(); renderState(); renderCheck(); renderMem(); renderFresh();
  try { E.pend = JSON.parse(localStorage.getItem(LK)); } catch (e) {}
  if (E.pend) { openForm(); trySend(); }
  else if (localStorage.getItem(LD)) showDone(false);
  initVersion(() => !E.sending && !writing() && !MEM.busy && !memBlock() && !(E.done && E.done.pin && !$('doneBox').hidden) && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))); // 先に「切り替えてよいとき」を決めてから
  syncClock().then(() => renderState()); // ページを開いたときに、サーバーの時刻とのずれを求める（版の確認と1回の通信で）
  window.addEventListener('online', () => { if (E.pend && !E.sending) trySend(); });
  let last = '';
  /* 受付前のカウントダウンは、表示が変わるときだけ描き直す（1日以上前は分まで、それより近いと秒まで） */
  setInterval(() => { const now = serverNow(), ph = phase(now), left = (E.conf && E.conf.openAt || 0) - now;
    const mo = memOn(); if (mo !== E.memWas) { E.memWas = mo; renderMem(); fillContact(); if (E.me) renderCheck(); } // 期限をまたいだとき
    const key = ph === 'before' ? ph + Math.floor(left / (left >= 86400000 ? 60000 : 1000)) : ph;
    if (key !== last) renderState(); last = key; }, 1000);
  if (location.hash === '#check') setTimeout(() => $('checkBox').scrollIntoView(), 400);
  try { await bp; } catch (e) { E.loadErr = true; renderFresh(); return; }
  B.subDoc(ROOT + '/conf/entry', (c) => { E.conf = c || { openAt: DEFAULT_OPEN, closeAt: 0, stopped: false }; E.fresh.conf = true; renderState(); renderMem(); fillContact(); if (E.me) renderCheck(); renderFresh(); saveCache(); });
  startWatch();
  /* ログインの印：メールのリンクで確かめた端末だけ、次に開いたときも auth を読み込む（確かめを終えたら消す） */
  B.onAuth((u) => {
    if (E.me && (!u || u.email !== E.me.email)) { dropMem(); renderMem(true); } // 前の人の名前を残さない
    E.me = u; syncMail(); syncWatch();
    try { if (u && u.verified) localStorage.setItem(AK, '1'); else if (B.authLoaded()) localStorage.removeItem(AK); } catch (e) {}
    if (u && u.verified) loadMine(); else { E.loadSeq++; E.myEnt = undefined; renderCheck(); }
  });
  let mark = ''; try { mark = localStorage.getItem(AK) || ''; } catch (e) {}
  if (mark) B.loadAuth().catch(() => {});
  await finishLinkIfAny();
}
window.__t3 = { get B() { return B; }, E, MEM, PS, SEE, submitEntry, randKey, ROOT, ready, saveCache };
start();
