/* ===== 運営画面 ===== */
let B = null;
const A = { authSeq: 0, me: null, staff: null, conf: null, pools: {}, ents: [], tab: 'list', oc: '', deploy: {}, rules: '', rulesMsg: '', busy: false, unsub: [] };
const isOwner = () => !!(A.me && ((A.staff && A.staff.owner === A.me.email) || A.ownerOnly));
/* ルールの持ち主のアドレス（名簿が読めないときは、ログインしている持ち主本人） */
const ownerMail = () => (A.staff && A.staff.owner) || (A.ownerOnly && A.me && A.me.email) || '';
/* ===== ルールが古くて名簿が読めないときの持ち主の見分け =====
   持ち主がこの端末で運営画面に入れたとき、アドレスの指紋（SHA-256）を覚えておく（アドレスそのものは覚えない）。
   名簿が読めず、ログインしたアドレスの指紋が同じなら持ち主とみなし、「システム」の「ルールを公開」だけを出す。
   公開そのものは Google の許可（Firebase の権限）が要るので、ほかの人が使うことはできない */
const OWK = 't3_owner_fp';
async function mailFp(m) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('t3owner:' + normMail(m))); return Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join(''); }
async function rememberOwner() { try { if (A.staff && A.me && A.staff.owner === A.me.email) localStorage.setItem(OWK, await mailFp(A.me.email)); } catch (e) {} }
async function isRememberedOwner() { try { const v = localStorage.getItem(OWK); return !!v && !!A.me && v === await mailFp(A.me.email); } catch (e) { return false; } }

/* 画面が空のままにならないように：待っている間は「確かめています」、つながらないときは「もう一度」を出す */
const within = (p, ms) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj({ code: 'timeout' }), ms))]);
function waitMsg(t) { $('loginBox').innerHTML = `<p class="note">${t}</p>`; }
function showStuck(t) {
  $('appBox').hidden = true;
  $('loginBox').innerHTML = `<p class="bad">${t}</p><p class="note">電波の<wbr>弱い所では、<wbr>時間が<wbr>かかることが<wbr>あります。</p><button type="button" class="btn main" id="retry">もう一度<wbr>読み込む</button>`;
  $('retry').onclick = () => { if (A.me) enter(); else location.reload(); };
}
function renderLogin() {
  const el = $('loginBox');
  if (A.me && A.ownerOnly) {
    el.innerHTML = `<p class="who">${esc(A.me.email)} でログイン中 <button type="button" class="lnk" id="logout">ログアウト</button></p><p class="warn">本番の<wbr>ルールが<wbr>古いので、<wbr>運営メンバーの<wbr>名簿を<wbr>読めません。<wbr>まず下の<wbr>「ルールを公開」を<wbr>押して、<wbr>公開してください。<wbr>公開のあと<wbr>1分ほどで、<wbr>いつもの<wbr>運営画面に<wbr>入れます。</p>`;
    $('logout').onclick = () => B.logout(); return;
  }
  if (A.me && A.staff !== false) { el.innerHTML = `<p class="who">${esc(A.me.email)} でログイン中 <button type="button" class="lnk" id="logout">ログアウト</button></p>`; $('logout').onclick = () => B.logout(); return; }
  el.innerHTML = `${A.me ? `<p class="bad">${esc(A.me.email)} は運営メンバーに登録されていません。運営メンバーの追加は、持ち主（丸岡さん）が「設定」で行います。初めて使うときは、先に「システム」のルールを公開してください。</p>` : '<p>運営メンバーのGoogleアカウントでログインしてください。</p>'}
    <button type="button" class="btn main" id="login">Googleでログイン</button>${A.me ? ' <button type="button" class="btn sub" id="logout">ログアウト</button>' : ''}
    ${A.me ? '<details class="boot"><summary>はじめて使うとき（ルールの公開）</summary><p class="note">ログインしたアカウントを持ち主として、ルールの全文を作ります。コピーして、Firebaseのコンソールの「Firestore Database」→「ルール」に貼り付けて「公開」を押してください。公開のあと、この画面を開き直します。</p><button type="button" class="btn sub" id="bootCopy">ルールの全文をコピー</button></details>' : ''}`;
  $('login').onclick = () => B.googleLogin().catch((e) => toast('ログインできませんでした（' + ((e && e.code) || '') + '）', true));
  if ($('logout')) $('logout').onclick = () => B.logout();
  if ($('bootCopy')) $('bootCopy').onclick = () => copyText(rulesFor(A.me.email));
}
function rulesFor(owner) { return RULES.replace('__OWNER__', owner); }
function copyText(t) {
  const ta = $('rulesTa') || document.createElement('textarea');
  const fb = () => { ta.value = t; if (!ta.parentNode) document.body.appendChild(ta); ta.removeAttribute('readonly'); ta.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.setAttribute('readonly', ''); toast(ok ? 'コピーしました' : '全文を選択しました。コピーしてください', !ok); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => toast('コピーしました'), fb); else fb();
}

/* ===== いまの状態（いちばん上） ===== */
function renderStatus() {
  const c = A.conf, now = Date.now();
  const ready = c && POOLS.every((p) => A.pools[p]);
  let html = '';
  if (!ready) {
    html = `<p class="big">受付の準備がまだです</p><p>受付開始の日時（${esc(fmtDT(DEFAULT_OPEN))}）と枠の数を、初めの値で作ります。あとから「設定」で変えられます。</p><button type="button" class="btn main" id="setup">受付の準備をする</button>`;
  } else {
    const gen = generalOf(c), pre = now < gen ? `徳島県民の先行受付中（一般受付は${fmtDT(gen)}から）` : '一般受付中';
    const ph = BOX === 'test' ? '練習（受付開始・締め切りの日時は見ない）・' + pre : c.stopped ? '受付を止めています' : now < c.openAt ? `受付前（徳島県民の先行受付は${fmtDT(c.openAt)}から、一般受付は${fmtDT(gen)}から）` : c.closeAt && now >= c.closeAt ? '締め切りました' : pre;
    const waiting = POOLS.filter((p) => A.pools[p].wait > 0 && A.pools[p].conf < A.pools[p].cap);
    html = `<p class="big">${esc(ph)}</p><div class="pgrid">${POOLS.map((p) => { const x = A.pools[p]; return `<div class="pc ${p.slice(0, 2)}"><b>${DIVS[p.slice(0, 2)]}・${KINDS[p.slice(3)]}</b><span>確定 ${x.conf}／${x.cap}</span><span>待ち ${x.wait}</span><span>先行 確定 ${Math.min(x.conf, localCapOf(x, p))}／${localCapOf(x, p)}</span>${x.conf >= localCapOf(x, p) ? '<span><b>先行は<wbr>埋まった</b></span>' : ''}</div>`; }).join('')}</div>
      ${waiting.length ? `<p class="warn">空きがあり、キャンセル待ちの人がいます：${waiting.map((p) => esc(DIVS[p.slice(0, 2)] + '・' + KINDS[p.slice(3)])).join('、')}。「申込」で先頭の人を繰り上げて、オープンチャットで連絡してください。</p>` : ''}
      ${!A.oc && BOX === 'live' ? '<p class="warn">オープンチャットのリンクがまだです。「設定」で入れてください。</p>' : ''}${!contactLink(c) && !c.purging ? '<p class="warn">参加者からの連絡先がまだです。キャンセル待ちの人や、確認のメールが届かない人が連絡できません。「設定」で入れてください。</p>' : ''}`;
    if (c.purging && !c.purgedAt) html += '<p class="warn">個人情報の削除が途中です。「システム」で続きを消してください。</p>';
    else if (BOX === 'live' && serverNow() >= PURGE_AT && !c.purgedAt) html += '<p class="warn">大会から1か月がたちました。エントリーのときの約束どおり、個人情報を消してください。' + (purgeReady() ? '「システム」のいちばん下で、持ち主が消せます。' : '消すボタンの仕上げを、Claudeに頼んでください。') + '</p>';
  }
  $('statusBox').innerHTML = html;
  if ($('setup')) $('setup').onclick = setup;
}
async function setup() {
  /* 本番とプレビューの両方。トランザクションの中で読み直し、まだない文書だけを作る（2台で押しても、申込の入った枠を0に戻さない） */
  try {
    await B.tx(async (t) => {
      const plan = [];
      for (const bx of ['live', 'test']) {
        const r = 't3/' + bx;
        if (!(await t.get(r + '/conf/entry'))) plan.push([r + '/conf/entry', { openAt: DEFAULT_OPEN, generalAt: DEFAULT_GENERAL, closeAt: 0, stopped: false }]);
        for (const p of POOLS) { const cur = await t.get(r + '/pools/' + p); if (cur && typeof cur.localCap !== 'number') plan.push([r + '/pools/' + p, { localCap: DEFAULT_LOCAL_CAP[p] }, 'update']); if (!cur) plan.push([r + '/pools/' + p, { cap: DEFAULT_CAP[p], localCap: DEFAULT_LOCAL_CAP[p], seq: 0, conf: 0, wait: 0, wseq: 0, last: '', q: [] }]); }
      }
      plan.forEach(([path, data, op]) => (op === 'update' ? t.update(path, data) : t.set(path, data)));
    });
    toast('受付の準備をしました（練習の準備も済みました）');
  } catch (e) { toast('準備できませんでした（' + ((e && e.code) || '') + '）。先に「システム」でルールを公開してください', true); }
}
/* 版1で作った枠には待ちの列（q）がない。申込の一覧から作る。版5より前の枠には先行の上限（localCap）がないので初期値で足す（1回だけ） */
let qFixed = false;
/* ===== 公開一覧のまとめ（conf/pubsum） =====
   参加者は、このまとめ1件と、まとめたあとに届いた申込・運営の変更（pub の at・u がまとめの upto 以降）だけを読む。
   何人が開いても、1人あたりの読み取りが申込の数に比例しないようにする。運営画面を開いている間に自動で書く。
   まとめは申込（ent）の一覧から作る（pub は ent と同じトランザクションで書くので中身が同じ）。だれでも読めるので、チーム名は入れない。
   upto は一覧に入っている時刻の最大。一覧のあとに変わった pub は、時刻がそれ以降になる */
let sumT = 0, sumSrc = null;
function schedulePubSum(meta) {
  /* サーバーで確かめ終わった一覧だけを使う。まとめの通知では予約し直さない（古い一覧で書き直さない） */
  if (!(meta && !meta.cache && !meta.pending && A.entsLoaded)) return;
  sumSrc = A.ents.slice();
  if (!A.staff) return;
  /* 変化が落ち着いてから10秒後に書く。申込が続いても、最初の変化から60秒たったら書く（先送りし続けない） */
  const wait = window.__SUM_WAIT || 10000, most = window.__SUM_MAX || 60000;
  if (!sumFirst) sumFirst = Date.now();
  clearTimeout(sumT);
  sumT = setTimeout(writePubSum, Math.max(0, Math.min(wait, sumFirst + most - Date.now())));
}
let sumFirst = 0, sumRe = 0;
/* 1分後にもう一度するのは、続けて10回まで。権限がないときはしない（一覧が変わったとき・開き直したときに、また試す） */
const RETRY = { sum: 0, pub: 0 };
function retryLater(k, fn, e) { return (e && e.code === 'permission-denied') || ++RETRY[k] > 10 ? 0 : setTimeout(fn, window.__RETRY_MS || 60000); }
async function writePubSum() {
  sumFirst = 0; clearTimeout(sumRe); cleanPubNames();
  if (!sumSrc || !A.staff || (A.conf && A.conf.purging)) return; // 個人情報を消している間・消したあとは、減った一覧で公開の一覧を書き直さない
  /* 印は、公開一覧が変わった時刻だけで決める（非公開の項目だけの変更では進めない）。
     pubAt は取り消し・繰り上げで付ける。それより前の版で付けた変更は一覧に入っているので、印が小さめになるだけ */
  let upto = 0;
  const rows = sumSrc.map((e) => {
    ['at', 'upAt', 'cancelAt', 'pubAt'].forEach((k) => { if (typeof e[k] === 'number' && e[k] > upto) upto = e[k]; });
    return { id: e.id, no: e.no, div: e.div, kind: e.kind, status: e.status, wno: e.wno, at: e.at };
  }).sort((a, b) => (a.at - b.at) || (a.id < b.id ? -1 : 1));
  const cur = A.pubsum;
  if (cur && cur.nn && cur.upto === upto && JSON.stringify(cur.rows) === JSON.stringify(rows)) return;
  try { await B.batch([{ op: 'set', path: ROOT + '/conf/pubsum', data: { rows, upto: atMs(upto), at: TS, nn: true } }]); RETRY.sum = 0; } catch (e) { clearTimeout(sumRe); sumRe = retryLater('sum', writePubSum, e); } // だめなら1分後にもう一度
}
/* 公開の一覧（pub）に残っているチーム名を消す。前の版で書いた分と、開いたままの古い画面から届いた分。
   最初の1回だけ全部を読み、そのあとは新しく届いた申込の分だけを読む */
let pubSeen = null, pubBusy = false, pubAgain = false, pubT = 0;
async function wipePubNames(rows) {
  const bad = rows.filter((x) => x && x.name);
  for (let i = 0; i < bad.length; i += 200) await B.batch(bad.slice(i, i + 200).map((x) => ({ op: 'update', path: ROOT + '/pub/' + x.id, data: { name: '' } })));
}
async function cleanPubNames() {
  if (pubBusy) { pubAgain = true; return; } // 消している間に届いた分は、終わってからもう一度見る
  if (!A.staff || !A.conf || A.conf.purging || !sumSrc) return;
  const ids = sumSrc.map((e) => e.id), fresh = pubSeen ? ids.filter((k) => !pubSeen.has(k)) : ids;
  if (pubSeen && !fresh.length) return; // 最初の1回は、申し込みが0件でも残りがないか全部見る
  pubBusy = true; pubAgain = false; clearTimeout(pubT);
  try {
    await wipePubNames(pubSeen ? await Promise.all(fresh.map((k) => B.get(ROOT + '/pub/' + k).then((x) => x && Object.assign({}, x, { id: k })))) : await B.list(ROOT + '/pub'));
    pubSeen = new Set([...(pubSeen || []), ...fresh]); RETRY.pub = 0;
  } catch (e) { pubT = retryLater('pub', cleanPubNames, e); } // 電波などでだめなら、1分後にもう一度
  finally { pubBusy = false; }
  if (pubAgain) cleanPubNames();
}
async function fixQueues() {
  if (qFixed || !A.staff || !A.entsLoaded || !POOLS.every((p) => A.pools[p])) return;
  qFixed = true;
  const needL = POOLS.filter((p) => typeof A.pools[p].localCap !== 'number');
  if (needL.length) {
    try {
      await B.tx(async (t) => {
        const curs = {}; for (const p of needL) curs[p] = await t.get(ROOT + '/pools/' + p);
        for (const p of needL) if (curs[p] && typeof curs[p].localCap !== 'number') t.update(ROOT + '/pools/' + p, { localCap: DEFAULT_LOCAL_CAP[p] });
      });
    } catch (e) { toast('先行の上限を作れませんでした（' + ((e && e.code) || '') + '）', true); }
  }
  const need = POOLS.filter((p) => !Array.isArray(A.pools[p].q));
  if (!need.length) return;
  try {
    await B.tx(async (t) => {
      const curs = {}; for (const p of need) curs[p] = await t.get(ROOT + '/pools/' + p); // 読むのを全部先に（Firestoreの決まり）
      for (const p of need) {
        const cur = curs[p];
        if (!cur || Array.isArray(cur.q)) continue;
        const q = A.ents.filter((x) => x.pool === p && x.status === 'wait').sort((a, b) => a.wno - b.wno).map((x) => x.key);
        if (q.length !== cur.wait) throw new Error('待ちの数が合いません（' + p + '）。Claudeに知らせてください');
        t.update(ROOT + '/pools/' + p, { q });
      }
    });
  } catch (e) { toast(e && e.message ? e.message : '待ちの列を作れませんでした', true); }
}

/* ===== 申込の一覧 ===== */
function filtered() {
  const d = $('fDiv').value, k = $('fKind').value, st = $('fSt').value, q = $('fQ').value.trim().toLowerCase();
  return A.ents.filter((x) => (!d || x.div === d) && (!k || x.kind === k) && (!st || (st === 'live' ? x.status !== 'cancel' : x.status === st))
    && (!q || [x.no, x.name, x.kana, x.rep, x.m1, x.m2, x.m3, x.m4, x.phone, x.mail, x.oc].some((v) => String(v || '').toLowerCase().includes(q))))
    .sort((a, b) => (a.div > b.div ? 1 : a.div < b.div ? -1 : 0) || (a.kind > b.kind ? 1 : a.kind < b.kind ? -1 : 0) || ({ ok: 0, wait: 1, cancel: 2 }[a.status] - { ok: 0, wait: 1, cancel: 2 }[b.status]) || (a.status === 'wait' ? a.wno - b.wno : a.seq - b.seq));
}
/* まとめて取り消す（いたずらの申し込みが続いたとき用）。A.sel は選んだ key の集まり。選ぶ画面を出していないときは null */
function renderSel(rows) {
  const on = !!A.sel, bar = $('selBar');
  $('selBtn').setAttribute('aria-pressed', on ? 'true' : 'false'); $('selBtn').textContent = on ? '選ぶのをやめる' : 'まとめて取り消す';
  bar.hidden = !on; $('selNote').hidden = !on; if (!on) return;
  const can = rows.filter((x) => x.status !== 'cancel'), n = A.sel.size;
  const all = can.length > 0 && n === can.length;
  bar.innerHTML = `<p><b>${n}件を選んでいます</b>（表示中 ${can.length}件）</p><div class="row"><button type="button" class="btn sub" id="selAll" ${can.length ? '' : 'disabled'}>${all ? '全部外す' : '全部選ぶ'}</button><button type="button" class="btn danger" id="selGo" ${n ? '' : 'disabled'}>${n}件を取り消す</button></div>`;
  $('selAll').onclick = () => { if (all) A.sel.clear(); else can.forEach((x) => A.sel.add(x.key)); renderList(); };
  $('selGo').onclick = askCancelMany;
}
function firstWait(pool) { const p = A.pools[pool]; const k = p && Array.isArray(p.q) ? p.q[0] : null; return k ? A.ents.find((x) => x.key === k) : null; }
/* メモを打っている間と、打ち終えて次のボタンを押す一瞬は、一覧を描き直さない（打った文字や押したボタンが消えるため） */
function holdList() {
  const a = document.activeElement, typing = !!(a && a.dataset && a.dataset.memo);
  if (!typing && Date.now() >= (A.holdTill || 0)) return false;
  clearTimeout(A.holdT); A.holdT = setTimeout(renderList, 450); return true;
}
/* 一覧は1件2行（番号・名前・気をつけること／メンバー）。押すと詳細と操作が開く。開いた key は A.open に覚え、描き直しても開いたまま */
function renderList() {
  if (holdList()) return;
  const rows = filtered(); if (!A.open) A.open = new Set();
  /* 選べるのは、いま表示していて、まだ取り消していない申し込みだけ（見えないものを取り消さない） */
  if (A.sel) { const ok = new Set(rows.filter((x) => x.status !== 'cancel').map((x) => x.key)); A.sel.forEach((k) => { if (!ok.has(k)) A.sel.delete(k); }); }
  renderSel(rows);
  $('alist').innerHTML = rows.length ? rows.map((x) => {
    const p = A.pools[x.pool], canUp = x.status === 'wait' && p && p.conf < p.cap && firstWait(x.pool) === x;
    const rank = x.status === 'wait' && p && Array.isArray(p.q) ? p.q.indexOf(x.key) + 1 : 0;
    const op = A.open.has(x.key), team = x.kind === 'team', id = 'ed_' + esc(x.key);
    /* 待ち・取り消し・招待・メモと、運営から連絡が要る人（代理登録・繰り上げ）だけ印を出す。ふつうの確定は印なし */
    const mk = [x.status === 'wait' ? `<span class="st">待ち${rank}番目</span>` : x.status === 'cancel' ? '<span class="st">取り消し</span>' : '', canUp ? '<span class="tag up">繰り上げ可</span>' : '',
      x.inv ? '<span class="tag inv">招待</span>' : '', x.status === 'ok' && !told(x) ? '<span class="tag nc">未連絡</span>' : '', x.memo ? '<span class="tag">メモ</span>' : ''].join('');
    const sub = team ? [x.m1, x.m2, x.m3].map(esc).join('、') + (x.m4 ? '、補欠 ' + esc(x.m4) : '') : x.team ? 'チーム：' + esc(x.team.name) : x.with ? '一緒に：' + esc(x.with) : '個人';
    return `<article class="ent ${x.status}${op ? ' open' : ''}"><div class="erow">${A.sel && x.status !== 'cancel' ? `<label class="selck"><input type="checkbox" data-sel="${esc(x.key)}" aria-label="${esc(label(x))} を取り消しに選ぶ" ${A.sel.has(x.key) ? 'checked' : ''}></label>` : ''}
      <button type="button" class="ebtn" data-open="${esc(x.key)}" aria-expanded="${op}" aria-controls="${id}"><span class="el1"><span class="eno">${esc(x.no)}</span><span class="en">${esc(team ? x.name : x.rep)}</span>${mk}</span><span class="mm">${sub}</span></button></div>
      <div class="edet" id="${id}" ${op ? '' : 'hidden'}>
      <div class="eh"><span class="tag ${x.div}">${DIVS[x.div]}・${KINDS[x.kind]}</span><span class="st">${x.status === 'ok' ? '確定' : x.status === 'wait' ? `待ち${rank}番目` : '取り消し'}</span>${x.dev === 'staff' ? '<span class="tag">代理</span>' : ''}${x.inv ? '<span>参加費なし</span>' : ''}</div>
      ${team ? `<p class="ct">ふりがな：${esc(x.kana)}</p>` : x.with && x.team ? `<p class="ct">一緒に：${esc(x.with)}</p>` : ''}
      <p class="ct">${esc(x.rep)}・<a href="tel:${esc(x.phone)}">${esc(x.phone)}</a>・${esc(x.mail)}<br>オープンチャット：${esc(x.oc)}${x.club ? '・所属 ' + esc(x.club) : ''}${x.pref ? '・' + esc(x.pref) : ''}・SNS ${x.sns ? '可' : '不可'}・徳島県民の条件 ${x.local ? 'あり' : x.local === false ? 'なし' : '—'}</p>
      <p class="ct">申込 ${x.at ? esc(fmtDT(x.at)) : ''}　${x.kind === 'team' || x.team ? `PIN <button type="button" class="lnk" data-pin="${esc(x.key)}">見る</button>` : 'PIN：チームが決まってから'}${x.kind === 'solo' && x.team ? '（' + esc(x.team.name) + '）' : ''}${x.memAt ? '<br>メンバーを本人が変更 ' + esc(fmtDT(x.memAt)) : ''}</p>
      <div class="ctl"><label class="ck"><input type="checkbox" data-contact="${esc(x.key)}" data-seen="${esc(x.status + ' ' + x.mail)}" ${told(x) ? 'checked' : ''}> 連絡済み${autoTold(x) ? '（自動メール）' : ''}</label>
        <input class="memo" data-memo="${esc(x.key)}" value="${esc(x.memo || '')}" placeholder="メモ" aria-label="メモ"></div>
      <div class="row">${canUp ? `<button type="button" class="btn main" data-up="${esc(x.key)}">繰り上げる</button>` : ''}${x.status !== 'cancel' ? `<button type="button" class="btn sub" data-edit="${esc(x.key)}">直す</button><button type="button" class="btn sub" data-guide="${esc(x.key)}">案内メール</button><button type="button" class="btn sub danger" data-cancel="${esc(x.key)}">取り消す</button>` : ''}${x.kind === 'team' ? `<label class="ck invck"><input type="checkbox" data-inv="${esc(x.key)}" ${x.inv ? 'checked' : ''}> 招待</label>` : ''}</div>
      </div></article>`;
  }).join('') : '<p class="muted">該当する申し込みはありません</p>';
  $('alist').querySelectorAll('[data-sel]').forEach((c) => { c.onchange = () => { if (!A.sel) return; if (c.checked) A.sel.add(c.dataset.sel); else A.sel.delete(c.dataset.sel); renderSel(filtered()); }; });
  $('alist').querySelectorAll('[data-open]').forEach((b) => { b.onclick = () => {
    const k = b.dataset.open, on = !A.open.has(k), e = b.closest('.ent'); if (on) A.open.add(k); else A.open.delete(k);
    b.setAttribute('aria-expanded', on ? 'true' : 'false'); e.classList.toggle('open', on); e.querySelector('.edet').hidden = !on;
  }; });
  $('alist').querySelectorAll('[data-pin]').forEach((b) => { b.onclick = () => { const x = A.ents.find((y) => y.key === b.dataset.pin); b.outerHTML = '<b class="pin">' + esc(x.team ? x.team.pin : x.pin) + '</b>'; }; });
  $('alist').querySelectorAll('[data-contact]').forEach((c) => { c.onchange = async () => {
    /* 見ていたアドレス・状態と違っていたら付けない（直したあとの新しいアドレスまで「連絡済み」にしない） */
    const x = A.ents.find((y) => y.key === c.dataset.contact), on = c.checked, seen = c.dataset.seen;
    try { await B.tx(async (t) => { const e = await t.get(ROOT + '/ent/' + c.dataset.contact); if (!x || !e || e.status + ' ' + e.mail !== seen) throw new Error('ほかの運営が、申し込みを変えています。いまの内容を確かめてください'); t.update(ROOT + '/ent/' + c.dataset.contact, { contacted: on }); }); }
    catch (e) { c.checked = !on; toast(e && /[ぁ-ん]/.test(e.message || '') ? e.message : '保存できませんでした', true); }
  }; });
  /* 招待（参加費なし）：お金に関わるので、押し間違えないように確認の窓を通す。印は保存できてから付く */
  $('alist').querySelectorAll('[data-inv]').forEach((c) => { c.onchange = () => { const on = c.checked; c.checked = !on; askInv(c.dataset.inv, on); }; });
  $('alist').querySelectorAll('[data-memo]').forEach((c) => { c.onblur = () => { A.holdTill = Date.now() + 400; }; c.onchange = () => B.batch([{ op: 'update', path: ROOT + '/ent/' + c.dataset.memo, data: { memo: c.value.slice(0, 300) } }]).then(() => toast('メモを保存しました'), () => toast('保存できませんでした', true)); });
  $('alist').querySelectorAll('[data-cancel]').forEach((b) => { b.onclick = () => askCancel(b.dataset.cancel); });
  $('alist').querySelectorAll('[data-up]').forEach((b) => { b.onclick = () => askUp(b.dataset.up); });
  $('alist').querySelectorAll('[data-guide]').forEach((b) => { b.onclick = () => guideMail(b.dataset.guide); });
  $('alist').querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => openEdit(b.dataset.edit); });
}
function dialog(html, onOk, okLabel, danger) {
  $('ovIn').innerHTML = html + `<div class="row"><button type="button" class="btn sub" id="ovNo">やめる</button><button type="button" class="btn ${danger ? 'danger' : 'main'}" id="ovOk">${esc(okLabel)}</button></div>`;
  $('ov').hidden = false;
  $('ovNo').onclick = () => { $('ov').hidden = true; };
  /* 保存を待っている間は「やめる」も押せない（閉じても保存は進むので、やめたと思わせない） */
  const ok = $('ovOk'), no = $('ovNo'), busy = (v) => { ok.disabled = no.disabled = v; };
  ok.onclick = async () => { busy(true); try { if (await onOk() === false) return busy(false); $('ov').hidden = true; } catch (e) { busy(false); toast(e && e.code === 'permission-denied' ? 'できませんでした（権限がありません）。Claudeに知らせてください' : e && e.message && !/[a-z]{4}/i.test(e.message) ? e.message : 'できませんでした（' + ((e && (e.code || e.message)) || '') + '）', true); } };
}
/* 確認のメールを自動で送る前に、宛先を見せて聞く。窓の中身（直す画面の入力）は隠すだけで、やめたら元のまま戻る */
function askMail(mail, who, okLabel) {
  return new Promise((done) => {
    const S = $('ovIn'), back = [...S.children].filter((x) => !x.hidden), d = document.createElement('div');
    back.forEach((x) => { x.hidden = true; });
    d.innerHTML = `<h2>このアドレスに送ります</h2><p>${who}</p><p class="mchk">${esc(mail)}</p><p>押すと、このアドレスに確認のメールがすぐ届きます。まちがいがないか、確かめてください。</p>
      <div class="row"><button type="button" class="btn sub" id="amNo">戻って直す</button><button type="button" class="btn main" id="amOk">${esc(okLabel)}</button></div>`;
    S.appendChild(d); $('ov').hidden = false; S.scrollTop = 0;
    const end = (v) => { d.remove(); back.forEach((x) => { x.hidden = false; }); done(v); };
    $('amNo').onclick = () => end(false); $('amOk').onclick = () => end(true);
  });
}
const label = (x) => x.no + ' ' + (x.kind === 'team' ? x.name : x.rep);
function askInv(key, on) {
  const x = A.ents.find((y) => y.key === key);
  dialog(`<h2>${on ? '招待（参加費なし）にしますか' : '招待をやめますか'}</h2><p><b>${esc(label(x))}</b>${x.status === 'cancel' ? '（取り消し済み。キャンセル料を請求するかどうかが変わります）' : ''}</p><p class="note">${on ? '当日の受付に「参加費なし」と出て、キャンセル料・天候で中止のときの請求もなくなります。参加者の画面には出ません。' : 'ほかのチームと同じく、参加費3,000円を受け取るあつかいに戻ります。'}</p>`, () => setInv(key, on), on ? '招待にする' : '招待をやめる');
}
async function setInv(key, on) {
  await B.tx(async (t) => {
    const e = await t.get(ROOT + '/ent/' + key); if (!e) throw new Error('この申し込みが見つかりません');
    if (e.kind !== 'team') throw new Error('招待にできるのはチームだけです');
    if (!!e.inv === on) throw new Error('ほかの運営が、もう変えています');
    t.update(ROOT + '/ent/' + key, { inv: on });
    t.set(ROOT + '/log/' + Date.now() + '_' + randKey(4), { at: TS, by: A.me.email, act: on ? 'inv' : 'uninv', no: e.no });
  });
  toast(on ? '招待（参加費なし）にしました' : '招待をやめました');
}
function askCancel(key) {
  const x = A.ents.find((y) => y.key === key);
  dialog(`<h2>取り消しますか</h2><p><b>${esc(label(x))}</b>（${x.status === 'ok' ? '確定' : 'キャンセル待ち'}）</p><p class="note">${x.status === 'ok' ? 'オープンチャットなどで' : ''}本人に「取り消します。よろしいですか」と確かめてから押してください。取り消すと枠が1つ空きます。${x.status === 'ok' ? 'キャンセル待ちの人がいれば、このあと先頭の人を繰り上げてください。' : ''}</p>`, () => cancelEnt(key), '取り消す', true);
}
/* 連絡済みか。本人が申し込んだものは、申し込みのすぐあとに確認のメールが自動で出るので「連絡済み」とみなす（2026-12-26 丸岡さん）。
   運営が印を外した・繰り上げた・アドレスを直したもの（contacted が false）は、みなさない */
function autoTold(x) { return x.contacted === undefined && x.dev !== 'staff' && !x.upAt; }
function told(x) { return !!x.contacted || autoTold(x); }
/* アドレスの記録から、取り消した受付を外す（同じアドレスのほかの申し込みは残す） */
function mailDrop(t, mail, m, keys) {
  const k = mailKeys(m), rest = k.filter((x) => !keys.includes(x)); if (rest.length === k.length) return;
  const d = mailDoc(rest, atMs(typeof m.at === 'number' ? m.at : Date.now()));
  if (d) t.set(ROOT + '/mail/' + mail, d); else t.delete(ROOT + '/mail/' + mail);
}
async function cancelEnt(key) {
  await B.tx(async (t) => {
    const e = await t.get(ROOT + '/ent/' + key); if (!e || e.status === 'cancel') throw new Error('すでに取り消されています');
    const p = await t.get(ROOT + '/pools/' + e.pool);
    const mi = await t.get(ROOT + '/mail/' + e.mail), ni = e.kind === 'team' ? await t.get(ROOT + '/name/' + e.div + '_' + e.nameKey) : null;
    t.update(ROOT + '/pools/' + e.pool, e.status === 'ok' ? { conf: p.conf - 1 } : { wait: p.wait - 1, q: (p.q || []).filter((k) => k !== key) });
    t.update(ROOT + '/ent/' + key, Object.assign({ status: 'cancel', cancelAt: TS, cancelBy: A.me.email, pubAt: TS }, e.team ? { team: null } : {}));
    t.update(ROOT + '/pub/' + key, { status: 'cancel', u: TS });
    t.set(ROOT + '/log/' + Date.now() + '_' + randKey(4), { at: TS, by: A.me.email, act: 'cancel', no: e.no, from: e.status });
    mailDrop(t, e.mail, mi, [key]);
    if (ni && ni.key === key) t.delete(ROOT + '/name/' + e.div + '_' + e.nameKey);
  });
  toast('取り消しました'); fixMates();
}
/* 個人チームの残りの人の画面（メンバーの名前）もそろえる。失敗しても、当日の運営画面を開いたときに自動でそろう */
function fixMates() { soloFix(B).catch(() => {}); }
/* 確認の窓を開いた時点の内容（状態・連絡済み・だれの申し込みか）を覚え、取り消すときに読み直して同じものだけを取り消す。
   窓を開いたあとに、ほかの運営が本人と確かめて「連絡済み」にした・名前を直した申し込みを巻き込まない */
const cancelSig = (e) => JSON.stringify([e.status, !!e.contacted, e.pool, e.mail, e.rep, e.name || '', e.phone, e.memo || '']);
function askCancelMany() {
  const L = A.ents.filter((x) => A.sel && A.sel.has(x.key) && x.status !== 'cancel').map((x) => ({ key: x.key, status: x.status, label: label(x), contacted: !!x.contacted, sig: cancelSig(x) }));
  if (!L.length) return;
  const okN = L.filter((x) => x.status === 'ok').length, ct = L.filter((x) => x.contacted);
  dialog(`<h2>${L.length}件を取り消しますか</h2><p>確定 ${okN}件・<wbr>キャンセル待ち ${L.length - okN}件</p>${ct.length ? `<p class="warn">「連絡済み」の<wbr>申し込みが<wbr>${ct.length}件<wbr>入っています：<wbr>${ct.map((x) => esc(x.label)).join('、')}</p>` : ''}<ul class="sellist">${L.map((x) => `<li>${esc(x.label)}<small>（${x.status === 'ok' ? '確定' : '待ち'}）</small></li>`).join('')}</ul><p class="note">取り消すと<wbr>元に戻せません。<wbr>本物の申し込みが<wbr>まざっていないか、<wbr>名前を確かめてください。</p><p class="note" id="selProg" role="status"></p>`, async () => {
    const r = await cancelMany(L, (n) => { const p = $('selProg'); if (p) p.textContent = n + '/' + L.length + '件 終わりました'; });
    A.sel = null; renderList(); fixMates();
    toast(r.done + '件を取り消しました' + (r.skip.length ? '。' + r.skip.length + '件は、開いている間に申し込みの内容か状態が変わったので残しました' : ''), !!r.skip.length);
  }, L.length + '件を取り消す', true);
}
const CANCEL_CHUNK = 20; // 1回のまとめ書きで取り消す数
async function cancelMany(L, onProg) {
  let done = 0; const skip = [];
  for (let i = 0; i < L.length; i += CANCEL_CHUNK) {
    const part = L.slice(i, i + CANCEL_CHUNK);
    let r;
    try {
      r = await B.tx(async (t) => {
        const es = await Promise.all(part.map((x) => t.get(ROOT + '/ent/' + x.key)));
        const go = [], sk = [];
        es.forEach((e, j) => { if (e && e.status !== 'cancel' && cancelSig(e) === part[j].sig) go.push({ key: part[j].key, e }); else sk.push(part[j].key); });
        if (!go.length) return { n: 0, sk };
        const ps = Array.from(new Set(go.map((g) => g.e.pool)));
        const pools = await Promise.all(ps.map((p) => t.get(ROOT + '/pools/' + p)));
        const ml = await Promise.all(go.map((g) => t.get(ROOT + '/mail/' + g.e.mail)));
        const nm = await Promise.all(go.map((g) => (g.e.kind === 'team' ? t.get(ROOT + '/name/' + g.e.div + '_' + g.e.nameKey) : null)));
        ps.forEach((p, j) => {
          const c = pools[j], mine = go.filter((g) => g.e.pool === p), okN = mine.filter((g) => g.e.status === 'ok').length, w = new Set(mine.filter((g) => g.e.status === 'wait').map((g) => g.key));
          const up = {};
          if (okN) up.conf = c.conf - okN;
          if (w.size) { up.wait = c.wait - w.size; up.q = (c.q || []).filter((k) => !w.has(k)); }
          t.update(ROOT + '/pools/' + p, up);
        });
        go.forEach((g, j) => {
          t.update(ROOT + '/ent/' + g.key, Object.assign({ status: 'cancel', cancelAt: TS, cancelBy: A.me.email, pubAt: TS }, g.e.team ? { team: null } : {}));
          t.update(ROOT + '/pub/' + g.key, { status: 'cancel', u: TS });
          t.set(ROOT + '/log/' + Date.now() + '_' + randKey(8), { at: TS, by: A.me.email, act: 'cancel', no: g.e.no, from: g.e.status, many: true });
          if (go.findIndex((h) => h.e.mail === g.e.mail) === j) mailDrop(t, g.e.mail, ml[j], go.filter((h) => h.e.mail === g.e.mail).map((h) => h.key)); // 同じアドレスは1回でまとめて外す
          if (nm[j] && nm[j].key === g.key) t.delete(ROOT + '/name/' + g.e.div + '_' + g.e.nameKey);
        });
        return { n: go.length, sk };
      });
    } catch (e) {
      /* 途中で切れたら、終わった数を伝えて止める。残りは一覧に残るので、選び直して続けられる */
      if (!done) throw e;
      throw new Error(done + '件は取り消しました。残りはできませんでした。窓を閉じて、残ったものを選び直してください');
    }
    done += r.n; skip.push(...r.sk); if (onProg) onProg(done + skip.length);
  }
  return { done, skip };
}
function askUp(key) {
  const x = A.ents.find((y) => y.key === key);
  dialog(`<h2>繰り上げますか</h2><p><b>${esc(label(x))}</b> をキャンセル待ちから「参加確定」にします。</p><p class="note">繰り上げたら、一覧の「案内メール」やオープンチャットで本人に連絡し、「連絡済み」にチェックを入れてください。</p>`, () => upEnt(key), '繰り上げる');
}
async function upEnt(key) {
  await B.tx(async (t) => {
    const e = await t.get(ROOT + '/ent/' + key); if (!e || e.status !== 'wait') throw new Error('キャンセル待ちではなくなっています');
    const p = await t.get(ROOT + '/pools/' + e.pool);
    if (p.conf >= p.cap) throw new Error('空きがありません');
    if (!Array.isArray(p.q) || p.q[0] !== key) throw new Error('この人は待ちの先頭ではありません。画面を開き直して、先頭の人から繰り上げてください');
    t.update(ROOT + '/pools/' + e.pool, { conf: p.conf + 1, wait: p.wait - 1, q: p.q.slice(1) });
    t.update(ROOT + '/ent/' + key, { status: 'ok', upAt: TS, upBy: A.me.email, contacted: false, pubAt: TS });
    t.update(ROOT + '/pub/' + key, { status: 'ok', u: TS });
    t.set(ROOT + '/log/' + Date.now() + '_' + randKey(4), { at: TS, by: A.me.email, act: 'up', no: e.no });
  });
  toast('繰り上げました。本人に連絡してください');
}
function openEdit(key) {
  const x = A.ents.find((y) => y.key === key);
  const f = (n, l) => `<label class="fl">${l}<input name="${n}" value="${esc(x[n] || '')}"></label>`;
  dialog(`<h2>${esc(x.no)} を直す</h2><form id="edf" class="af">${x.kind === 'team' ? f('name', 'チーム名') + f('kana', 'ふりがな') + f('m1', '1人目') + f('m2', '2人目') + f('m3', '3人目') + f('m4', '補欠') : f('with', '一緒に組みたい人')}${f('rep', '代表者の名前')}${f('phone', '電話番号')}${f('mail', 'メールアドレス')}${f('oc', 'オープンチャットの名前')}${f('club', '所属チーム')}${f('pref', '地域')}</form><p class="note">メールアドレスを直すと、新しいアドレスへ確認のメールを自動で送ります（受付番号・順番・PINは変わりません）。</p>`, () => saveEdit(x), '保存');
}
async function saveEdit(x) {
  const fm = $('edf'), g = (n) => (fm.elements[n] ? String(fm.elements[n].value).trim() : undefined);
  const up = {}; ['name', 'kana', 'm1', 'm2', 'm3', 'm4', 'with', 'rep', 'phone', 'mail', 'oc', 'club', 'pref'].forEach((k) => { const v = k === 'mail' ? normMail(g(k)) : g(k); if (v !== undefined && v !== (x[k] || '')) up[k] = v; });
  if (x.kind === 'team' && (up.name === '' || up.m1 === '' || up.m2 === '' || up.m3 === '')) throw new Error('チーム名とメンバー3人は空にできません');
  if (up.mail !== undefined && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(up.mail)) throw new Error('メールアドレスの形を確かめてください');
  if (!Object.keys(up).length) return;
  if (up.mail && !await askMail(up.mail, `<b>${esc(label(x))}</b><br>前のアドレス：${esc(x.mail)}`, '保存して送る')) return false;
  const now = await B.tx(async (t) => {
    const e = await t.get(ROOT + '/ent/' + x.key);
    if (!e || e.status === 'cancel') throw new Error('この申し込みは取り消されています（ほかの運営が操作しました）');
    /* メールアドレスの直し：重複よけの文書も付け替える（読み取りは書き込みより先に全部済ませる） */
    if (up.mail !== undefined && e.mail !== x.mail) throw new Error('ほかの運営が、先にメールアドレスを変えています。開き直して確かめてください');
    const nm = up.mail !== undefined ? up.mail : '';
    if (nm) up.contacted = false; // 新しいアドレスには、まだ案内していない
    const mNew = nm ? await t.get(ROOT + '/mail/' + nm) : null, mOld = nm ? await t.get(ROOT + '/mail/' + e.mail) : null;
    if (mailKeys(mNew).length >= MAIL_MAX) throw new Error('このメールアドレスでは、もう' + MAIL_MAX + '件の申し込みがあります');
    if (up.name !== undefined) {
      const nk = nameKey(up.name);
      if (nk !== e.nameKey) {
        const n = await t.get(ROOT + '/name/' + e.div + '_' + nk); if (n) throw new Error('同じチーム名がすでにあります');
        const old = await t.get(ROOT + '/name/' + e.div + '_' + e.nameKey);
        if (old && old.key === x.key) t.delete(ROOT + '/name/' + e.div + '_' + e.nameKey);
        t.set(ROOT + '/name/' + e.div + '_' + nk, { key: x.key, at: TS });
        up.nameKey = nk;
      }
      t.update(ROOT + '/pub/' + x.key, { name: '' }); // 公開の一覧には、チーム名を出さない
    }
    if (nm) {
      mailDrop(t, e.mail, mOld, [x.key]);
      t.set(ROOT + '/mail/' + nm, mailDoc(mailKeys(mNew).concat([x.key]), TS));
      t.set(ROOT + '/log/' + Date.now() + '_' + randKey(4), { at: TS, by: A.me.email, act: 'mail', no: e.no });
    }
    t.update(ROOT + '/ent/' + x.key, Object.assign({ editAt: TS, editBy: A.me.email }, up));
    return Object.assign({}, e, up);
  });
  toast('保存しました'); if (x.team && up.rep !== undefined) fixMates();
  if (up.mail) setTimeout(() => addedSheet(x.key, now, now, 'メールアドレスを直しました'), 0); // この窓が閉じたあとに出す
}

/* ===== 代理登録 ===== */
async function addEntry(ev) {
  ev.preventDefault();
  const fm = $('af'), g = (n) => String(fm.elements[n].value || '').trim();
  const v = { kind: g('kind'), div: g('div'), name: g('name'), kana: g('kana'), m1: g('m1'), m2: g('m2'), m3: g('m3'), m4: g('m4'), rep: g('rep'), with: g('with'), phone: g('phone'), mail: normMail(g('mail')), oc: g('oc'), club: g('club'), pref: g('pref'), sns: fm.elements.sns.checked, local: fm.elements.local.checked };
  const miss = (v.kind === 'team' ? ['name', 'kana', 'm1', 'm2', 'm3'] : []).concat(['rep', 'phone', 'mail', 'oc']).filter((k) => !v[k]);
  const er = $('afErr');
  if (miss.length || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.mail)) { er.textContent = '入っていない項目か、メールアドレスの形の誤りがあります'; er.hidden = false; return; }
  er.hidden = true;
  const key = randKey(20), btn = fm.querySelector('[type=submit]'); btn.disabled = true;
  $('ovIn').innerHTML = '';
  const yes = await askMail(v.mail, `<b>${esc(v.kind === 'team' ? v.name : v.rep)}</b>（${esc(DIVS[v.div])}・${esc(KINDS[v.kind])}）`, '登録して送る');
  $('ov').hidden = true;
  if (!yes) { btn.disabled = false; return; }
  fm.inert = true; btn.textContent = '登録しています…'; // 終わると入力を空にするので、待っている間は次の人を入れさせない
  try { const r = await submitEntry(B, v, key, true); fm.reset(); syncAddKind(); await addedSheet(key, v, r); }
  catch (e) { const t = errText(e); er.textContent = t === 'NET' ? '送れませんでした。電波を確かめてください' : t; er.hidden = false; }
  finally { btn.disabled = false; fm.inert = false; btn.textContent = '登録する'; }
}
function entryUrl() { return location.origin + location.pathname.replace(/admin\/?(index\.html)?$/, '') + (BOX === 'test' ? '?box=test' : ''); }
/* 代理登録のあと：本人が申し込んだときと同じ確認のメールを、登録したアドレスへ自動で送る。登録は済んでいるので、メールの失敗は登録の失敗にしない */
async function addedSheet(key, v, r, title) {
  const st = r.status === 'ok' ? '参加確定' : 'キャンセル待ち';
  const draw = (m) => { $('ovIn').innerHTML = `<h2>${esc(title || '登録しました')}</h2><p><b>${esc(r.no)} ${esc(v.kind === 'team' ? v.name : v.rep)}</b>（${st}）</p><div id="addMail" role="status">${m}</div>
    <div class="row"><button type="button" class="btn sub" id="ovNo">閉じる</button><button type="button" class="btn main" id="addGuide">完了の案内メールを作る</button></div>`;
    $('ovNo').onclick = () => { $('ov').hidden = true; }; $('addGuide').onclick = () => guideMail(key, Object.assign({ key, no: r.no, status: r.status }, v)); };
  draw('<p>確認のメールを送っています…</p>'); $('ov').hidden = false;
  const slot = $('addMail'); // 送っている間に別の窓を開いたら、そちらには書かない
  let m;
  try { await B.sendLink(v.mail, entryUrl() + '#check');
    /* 自動のメールを送れたら「連絡済み」にする（送っている間にアドレスや状態が変わっていたら付けない） */
    try { await B.tx(async (t) => { const e = await t.get(ROOT + '/ent/' + key); if (e && e.mail === v.mail && e.status === r.status) t.update(ROOT + '/ent/' + key, { contacted: true }); }); } catch (x) {}
    m = `<p>確認のメールを、<b>${esc(v.mail)}</b> へ自動で送りました。</p><p class="note">申し込んだ本人に届くものと同じメールです（文面は変えられません。迷惑メールに入ることが多いです）。${r.status !== 'ok' ? '受付番号とキャンセル待ちの説明' : v.kind === 'team' ? '受付番号・PIN・オープンチャット' : '受付番号・オープンチャット'}を書いた案内は、下のボタンから送れます。</p>`; }
  catch (e) { m = '<p class="warn">保存はできていますが、確認のメールを自動で送れませんでした。下のボタンから案内メールを送ってください。</p>'; }
  if ($('addMail') === slot) slot.innerHTML = m; else if (/warn/.test(m)) toast(v.mail + ' への確認のメールを送れませんでした', true);
}
/* 受付番号・PIN・オープンチャットを書いた案内メール。登録の直後は一覧にまだ届いていないことがあるので、PIN はサーバーから読む */
async function guideMail(key, base) {
  let x;
  try { x = await B.get(ROOT + '/ent/' + key); } catch (e) {}
  if (!x) { toast('申し込みを読み込めませんでした。電波を確かめて、もう一度押してください', true); return; }
  if (x.status === 'cancel') { toast('この申し込みは取り消されています', true); return; }
  /* 一覧（リアルタイム）に届いてから開く。届いていないと、窓を開いたあとの変更に気づけない */
  for (let i = 0; i < 20 && !A.ents.some((y) => y.key === key); i++) await new Promise((r) => setTimeout(r, 200));
  if (!A.ents.some((y) => y.key === key)) { toast('申し込みの一覧を読み込んでいます。少し待ってから、もう一度押してください', true); return; }
  /* 取り消した人がいる個人チーム（写しを消す前）は、前のPINを案内しない */
  const norm = (e) => (e && e.team && A.ents.filter((y) => y.status === 'ok' && y.team && y.team.id === e.team.id).length !== e.team.mem.length ? Object.assign({}, e, { team: null }) : e);
  x = norm(x);
  const oc0 = A.oc || '';
  const o = guideText(Object.assign({}, base || {}, x)), sg = (e) => JSON.stringify([e.status, e.mail, e.pin, e.name || '', e.rep, e.m1, e.m2, e.m3, e.m4, e.oc, e.with || '', !!e.inv, teamSig(e.team)]), sig = sg(x);
  mailSheet($('ovIn'), () => { $('ov').hidden = true; }, Object.assign(o, { title: '案内メール', to: [x.mail], head: `<p><b>${esc(label(x))}</b></p>`, sentLabel: '送った（連絡済みにする）', 
    valid: () => { const e = A.ents.find((y) => y.key === key); return !!e && sg(norm(e)) === sig && (A.oc || '') === oc0; },
    onSent: async () => { await B.tx(async (t) => { let e = await t.get(ROOT + '/ent/' + key); if (e && e.team) { const L = ((await t.get(ROOT + '/dstaff/solo')) || {}).teams || [], y = L.find((z) => z.members.includes(key)), es = {}; if (y) (await Promise.all(y.members.map((k) => t.get(ROOT + '/ent/' + k)))).forEach((d, i) => { es[y.members[i]] = d; }); e = Object.assign({}, e, { team: soloCopy(L, es, key) }); } if (!e || sg(e) !== sig) throw new Error('窓を開いている間に、申し込みの内容が変わりました。もう一度「案内メール」を開いてください'); t.update(ROOT + '/ent/' + key, { contacted: true }); }); toast('「連絡済み」にしました'); } }));
  $('ov').hidden = false;
}
function guideText(x) {
  const ok = x.status === 'ok', team = x.kind === 'team', tm = !team && x.team, u = entryUrl();
  const yk = u.split('?')[0] + (x.div === 'ex' ? 'youkou-ex.html' : 'youkou-bg.html');
  const L = [(team ? x.name + '\n' : '') + x.rep + ' 様', '', '徳島モルックの会です。',
    ok ? 'トリケラスリー2歩目のエントリーが完了しました。ご参加ありがとうございます。' : 'トリケラスリー2歩目のお申し込みを、キャンセル待ちで受け付けました。空きが出て参加が決まりましたら、あらためてご連絡します。',
    '', '■ お申し込みの内容', '受付番号：' + x.no, '状態：' + (ok ? '参加確定' : 'キャンセル待ち'), '部門：' + DIVS[x.div] + '（' + (team ? 'チーム' : '個人') + '）'];
  if (team) L.push('チーム名：' + x.name, 'メンバー：' + [x.m1, x.m2, x.m3].join('、') + (x.m4 ? '（補欠 ' + x.m4 + '）' : ''));
  else if (tm) L.push('チーム：' + tm.name + '（' + (tm.mem || []).join('、') + '）');
  else if (x.with) L.push('一緒に組みたい人：' + x.with);
  if (ok) {
    if (team || tm) L.push('', '■ チームのPIN：' + (tm ? tm.pin : x.pin), '大会当日、試合の結果をスマホで入れるときに使います。チームの外の人には見せないでください。');
    else L.push('', '■ チームとPINについて', 'チームは運営が3人ずつ組みます。決まりましたら、チーム名とPINをメールでお知らせします。');
    if (A.oc) L.push('', '■ LINEオープンチャット', '大会の連絡に使います。「' + x.oc + '」の名前で入ってください。', A.oc);
    L.push('', '■ 大会当日', '3月27日（土）北島町 北公園', x.inv ? '参加費：ご招待のため、いただきません。' : '参加費：' + (team ? '1チーム3,000円' : '1人1,000円') + '（当日、受付でお支払いください）');
  }
  L.push('', '■ 大会要項', 'キャンセル料や天候による中止のことも書いています。必ずご確認ください。', yk,
    '', '■ 申し込みの確認', 'このページの「申し込みの確認」に、このメールアドレスを入れると、いつでも内容を見られます。', u + '#check',
    '', '内容に間違いがあれば、このメールに返信してお知らせください。', '', '徳島モルックの会');
  return { subject: '【トリケラスリー2歩目】' + (ok ? 'エントリー完了のご案内' : 'キャンセル待ちのご案内') + '（' + x.no + '）', body: L.join('\n') };
}
function syncAddKind() { const solo = $('af').elements.kind.value === 'solo'; $('af').querySelectorAll('.t').forEach((x) => { x.hidden = solo; }); $('af').querySelectorAll('.s').forEach((x) => { x.hidden = !solo; }); }

/* ===== 設定 ===== */
function toLocal(ms) { if (!ms) return ''; const t = jst(ms); const p = (n) => String(n).padStart(2, '0'); return t.y + '-' + p(t.mo) + '-' + p(t.d) + 'T' + p(t.h) + ':' + p(t.mi); }
function fromLocal(s) { return s ? Date.parse(s + ':00+09:00') : 0; }
function renderConf() {
  const c = A.conf || {};
  const pf = $('pf');
  if (document.activeElement && pf.contains(document.activeElement)) return;
  pf.elements.openAt.value = toLocal(c.openAt); pf.elements.generalAt.value = toLocal(generalOf(c)); pf.elements.closeAt.value = toLocal(c.closeAt); pf.elements.stopped.checked = !!c.stopped;
  if ($('capf') && $('capf').contains(document.activeElement)) return;
  A.capSnap = {}; POOLS.forEach((p) => { A.capSnap[p] = (A.pools[p] || {}).cap; A.capSnap[p + '_l'] = A.pools[p] ? localCapOf(A.pools[p], p) : undefined; A.capSnap[p + '_w'] = A.pools[p] ? waitCapOf(A.pools[p], p) : undefined; });
  $('capBox').innerHTML = `<form id="capf" class="af" novalidate>${POOLS.map((p) => { const x = A.pools[p] || {}; return `<div class="row2 capr"><label class="fl">${DIVS[p.slice(0, 2)]}・${KINDS[p.slice(3)]}<wbr><span style="white-space:nowrap">（確定 ${x.conf || 0}）</span><input type="number" inputmode="numeric" min="${x.conf || 0}" name="${p}" value="${x.cap || ''}"></label><label class="fl">うち<wbr>先行の上限<input type="number" inputmode="numeric" min="0" name="${p}_l" value="${A.pools[p] ? localCapOf(x, p) : ''}"></label></div><label class="fl waitr">キャンセル待ちの<wbr>上限<wbr><span style="white-space:nowrap">（いま ${x.wait || 0}）</span><input type="number" inputmode="numeric" min="0" name="${p}_w" value="${A.pools[p] ? waitCapOf(x, p) : ''}"></label>`; }).join('')}<p class="note">個人の枠が埋まらないときは、個人を減らしてチームを増やせます（個人3人＝1チーム分）。確定している数より少なくはできません。</p><p class="note">先行の上限：<wbr>徳島県民の<wbr>先行受付で<wbr>受け付ける数です。<wbr>届いたら、<wbr>一般受付の開始まで<wbr>止めます<wbr>（キャンセル待ちにも<wbr>しません）。<wbr>一般受付のあとは<wbr>使いません。</p><p class="note">キャンセル待ちの上限：<wbr>いたずらの<wbr>申し込みで、<wbr>待ちが<wbr>際限なく<wbr>増えるのを<wbr>防ぎます。<wbr>届いたら、<wbr>空きが出るまで<wbr>受け付けません<wbr>（代理登録は<wbr>できます）。</p><button type="submit" class="btn main">枠の数を保存</button></form>`;
  $('capf').onsubmit = saveCaps;
  if (document.activeElement !== $('ctf').elements.contact) $('ctf').elements.contact.value = c.contact || '';
  renderPurge();
  if (document.activeElement !== $('ocf').elements.url) $('ocf').elements.url.value = A.oc || '';
  const st = A.staff || {};
  $('staffBox').innerHTML = `<p class="note">運営画面に入れる人のGoogleアカウントです。持ち主：${esc(st.owner || '')}</p><ul class="sl">${(st.emails || []).map((m) => `<li>${esc(m)} ${isOwner() && m !== st.owner ? `<button type="button" class="lnk" data-rm="${esc(m)}">外す</button>` : ''}</li>`).join('')}</ul>
    ${isOwner() ? '<form id="stf" class="af" novalidate><label class="fl">追加するGoogleアカウント<input name="m" type="email"></label><button type="submit" class="btn sub">追加</button></form>' : '<p class="note">追加・削除は持ち主だけができます。</p>'}`;
  if ($('stf')) $('stf').onsubmit = (ev) => { ev.preventDefault(); const m = normMail($('stf').elements.m.value); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) return toast('メールアドレスの形を確かめてください', true); saveStaff((st.emails || []).concat([m])); };
  $('staffBox').querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => saveStaff((st.emails || []).filter((m) => m !== b.dataset.rm)); });
}
function saveStaff(list) { const u = Array.from(new Set(list)); B.batch([{ op: 'set', path: 't3staff/list', data: { owner: A.staff.owner, emails: u } }]).then(() => { A.staff.emails = u; renderConf(); toast('保存しました'); }, () => toast('保存できませんでした', true)); }
async function savePeriod(ev) {
  ev.preventDefault();
  const pf = $('pf'), o = fromLocal(pf.elements.openAt.value), c = fromLocal(pf.elements.closeAt.value), gn = fromLocal(pf.elements.generalAt.value);
  if (!o) return toast('受付開始の日時を入れてください', true);
  if (!gn) return toast('一般受付の開始の日時を入れてください', true);
  if (gn < o) return toast('一般受付の開始は、徳島県民の先行受付の開始と同じか、それより後にしてください', true);
  if (c && c <= o) return toast('締め切りは受付開始より後にしてください', true);
  try { await B.batch([{ op: 'merge', path: ROOT + '/conf/entry', data: { openAt: o, generalAt: gn, closeAt: c, stopped: pf.elements.stopped.checked } }]); toast('期間を保存しました。エントリー画面にすぐ反映されます'); } catch (e) { toast('保存できませんでした（' + ((e && e.code) || '') + '）', true); }
}
async function saveCaps(ev) {
  ev.preventDefault();
  const fm = $('capf');
  try {
    await B.tx(async (t) => {
      const cur = {}; for (const p of POOLS) cur[p] = await t.get(ROOT + '/pools/' + p);
      let n = 0;
      for (const p of POOLS) {
        const v = Math.floor(Number(fm.elements[p].value)), nm = DIVS[p.slice(0, 2)] + '・' + KINDS[p.slice(3)];
        const lv = Math.floor(Number(fm.elements[p + '_l'].value)), up = {};
        if (v !== A.capSnap[p]) { // 変えていない枠は保存しない（ほかの人の変更を戻さない）
          if (cur[p].cap !== A.capSnap[p]) throw new Error(nm + 'の枠は、ほかの運営が ' + cur[p].cap + ' に変えています。画面を確かめてから、もう一度保存してください');
          if (!(v >= cur[p].conf)) throw new Error(nm + 'は、確定している ' + cur[p].conf + ' より少なくできません');
          up.cap = v;
        }
        if (lv !== A.capSnap[p + '_l']) {
          if (localCapOf(cur[p], p) !== A.capSnap[p + '_l']) throw new Error(nm + 'の先行の上限は、ほかの運営が ' + localCapOf(cur[p], p) + ' に変えています。画面を確かめてから、もう一度保存してください');
          if (!(lv >= 0)) throw new Error(nm + 'の先行の上限は、0以上の数にしてください');
          if (lv > (up.cap !== undefined ? up.cap : cur[p].cap)) throw new Error(nm + 'の先行の上限は、枠の数より多くできません');
          up.localCap = lv;
        }
        const wv = String(fm.elements[p + '_w'].value).trim() === '' ? NaN : Math.floor(Number(fm.elements[p + '_w'].value));
        if (wv !== A.capSnap[p + '_w']) {
          if (waitCapOf(cur[p], p) !== A.capSnap[p + '_w']) throw new Error(nm + 'のキャンセル待ちの上限は、ほかの運営が ' + waitCapOf(cur[p], p) + ' に変えています。画面を確かめてから、もう一度保存してください');
          if (!(wv >= 0)) throw new Error(nm + 'のキャンセル待ちの上限は、0以上の数にしてください');
          up.waitCap = wv;
        }
        if (!Object.keys(up).length) continue;
        /* どちらを変えたときも、保存後に「先行の上限 ≦ 全体の枠」になっているかを確かめる */
        const capA = up.cap !== undefined ? up.cap : cur[p].cap, lA = up.localCap !== undefined ? up.localCap : localCapOf(cur[p], p);
        /* 通知は文字だけなので、文節の区切りに幅0の空白（\u200b）を入れて、単語の途中で折り返さない */
        if (lA > capA) throw new Error([nm + 'は、', '先行の上限（' + lA + '）が', '全体の枠（' + capA + '）より', '多くなります。', '先に', '先行の上限を', '減らしてください'].join('\u200b'));
        t.update(ROOT + '/pools/' + p, up); n++;
      }
      if (!n) throw new Error('変えた枠がありません');
    });
    toast('枠の数を保存しました。空きができてキャンセル待ちの人がいれば、繰り上げてください');
  } catch (e) { toast(e && e.message ? e.message : '保存できませんでした', true); }
}

/* ===== プレビューの片付け ===== */
async function clearTest() {
  dialog('<h2>練習の申し込みをすべて消しますか</h2><p class="note">本番の申し込みは消えません。</p>', async () => {
    const tr = 't3/test/';
    /* メール・チーム名の重複よけは一覧で読めない（ルール）ので、申込から場所を割り出して消す */
    const w = [], ents = await B.list(tr + 'ent');
    ents.forEach((e) => { w.push({ op: 'delete', path: tr + 'ent/' + e.id }); if (e.mail) w.push({ op: 'delete', path: tr + 'mail/' + e.mail }); if (e.kind === 'team' && e.nameKey) w.push({ op: 'delete', path: tr + 'name/' + e.div + '_' + e.nameKey }); });
    w.push({ op: 'delete', path: tr + 'conf/pubsum' });
    for (const c of ['pub', 'log']) { const rows = await B.list(tr + c); rows.forEach((r) => w.push({ op: 'delete', path: tr + c + '/' + r.id })); }
    POOLS.forEach((p) => w.push({ op: 'set', path: tr + 'pools/' + p, data: { cap: DEFAULT_CAP[p], localCap: DEFAULT_LOCAL_CAP[p], seq: 0, conf: 0, wait: 0, wseq: 0, last: '', q: [] } }));
    w.push({ op: 'set', path: tr + 'conf/entry', data: { openAt: DEFAULT_OPEN, generalAt: DEFAULT_GENERAL, closeAt: 0, stopped: false } });
    for (let i = 0; i < w.length; i += 400) await B.batch(w.slice(i, i + 400));
    toast('練習の申し込みを消しました');
  }, '消す', true);
  /* 失敗したときに理由が英語で出ないように */
}

/* ===== 個人情報を消す（大会の1か月後。エントリーの画面で約束している） =====
   申し込み（名前・電話・メール・PIN）、重複よけ、当日のPIN・送信の控え・個人チーム・請求・操作の記録
   まだ消せないもの：Firebase のログインの名簿に残るメールアドレス（2026-12-24 時点。同じプロジェクトの帳簿の人を消さないよう、本物で試してから足す）
   残すもの：受付番号とチーム名の公開の一覧、受付の時刻、組み合わせ・試合の結果・順位 */
const PURGE_AT = Date.parse('2027-04-27T00:00:00+09:00');
const PG = { busy: false, msg: '' };
/* 本番の削除はまだ開けない。4月までに、消している間のほかの端末の書き込みをルールで止める・ログインの名簿・重複よけの残りを仕上げてから true にする（レビュー121） */
const PURGE_READY = false;
const purgeReady = () => PURGE_READY || (FAKE && !!window.__PURGE_READY);
const purgeOpen = () => BOX === 'test' || (purgeReady() && serverNow() >= PURGE_AT);
function renderPurge() {
  const el = $('purgeBox'), c = A.conf || {}; if (!el) return;
  const st = (at) => (at ? `✓ 消しました（${esc(fmtDT(at))}）` : 'まだ');
  el.innerHTML = `<p class="note">消すもの：申し込みの名前・電話番号・メールアドレス・PIN、請求と操作の記録。残すもの：チーム名・試合の結果・順位。</p>
    ${BOX === 'test' ? '<p class="note">練習では、練習の申し込みだけを消します。</p>' : `<p>${purgeOpen() ? '消せる時期になりました。' : `<b>${esc(fmtDT(PURGE_AT).replace(/0:00$/, ''))}から</b>消します。${purgeReady() ? 'それまでは押せません。' : '本番で消すボタンは仕上げの途中で、まだ押せません（練習では試せます）。'}`}</p>`}
    <p>申し込みの情報：${st(c.purgedAt)}</p>${BOX === 'test' ? '' : '<p class="note">確認のメールを開いた人の「ログインの記録」（メールアドレス）は、ここではまだ消せません。4月までに、消し方を用意します。</p>'}
    ${isOwner() ? `<div class="row"><button type="button" class="btn danger" id="pg1" ${PG.busy || !purgeOpen() ? 'disabled' : ''}>${c.purgedAt ? '残りがないか確かめて、もう一度消す' : '申し込みの情報を消す'}</button></div>` : '<p class="note">消せるのは持ち主だけです。</p>'}
    <p class="muted" role="status">${esc(PG.msg)}</p>
    ${c.purgedAt ? '<p class="warn">保存したExcel・控え（JSON）、スマホの連絡先、案内メールの送信済みにも名前や電話番号が残っています。要らないものは消してください。</p>' : ''}`;
  if ($('pg1')) $('pg1').onclick = askPurge;
}
function pgSay(m) { PG.msg = m; renderPurge(); }
async function askPurge() {
  if (!isOwner() || !purgeOpen()) return;
  let un;
  try { un = await unpaid(); } catch (e) { return toast('請求を確かめられませんでした。電波を確かめて、もう一度押してください', true); }
  dialog(`<h2>申し込みの情報を消しますか</h2><p><b>${BOX === 'test' ? '練習' : '本番'}の申し込み ${A.ents.length}件</b>の、名前・電話番号・メールアドレス・PINを消します。<b>元に戻せません。</b></p>
    ${un.length ? `<p class="warn">まだ支払いが済んでいない請求が${un.length}件あります（${un.slice(0, 5).map((r) => esc(label(r.e))).join('、')}${un.length > 5 ? ' ほか' : ''}）。消すと連絡先が分からなくなります。</p><label class="ck"><input type="checkbox" id="pgUn"> 未払いのままで消してよい</label>` : '<p>未払いの請求はありません。</p>'}
    <label class="fl">よければ「消す」と入れてください<input id="pgW" autocomplete="off"></label>`, async () => {
    if ($('pgW').value.trim() !== '消す') throw new Error('「消す」と入れてください');
    if (un.length && !$('pgUn').checked) throw new Error('未払いのままでよいか、チェックを入れてください');
    await purge(un.map(unSig));
  }, '消す', true);
}
async function unpaid() {
  const [ents, bill, conf, teams, solo, recv] = await Promise.all([B.list(ROOT + '/ent')].concat(['dstaff/bill', 'dconf/main', 'dconf/teams', 'dstaff/solo', 'dstaff/recv'].map((p) => B.get(ROOT + '/' + p))));
  const R = (bill && bill.rows) || {};
  return billRows(ents, bill, conf, teams, (solo && solo.teams) || [], (recv && recv.t) || {}).map((r) => { const x = R[r.e.key + '|' + r.kind] || {}; return Object.assign({ due: x.paid ? 0 : x.amt != null ? x.amt : r.amt }, r); }).filter((r) => r.due > 0);
}
/* だれの・何の請求が・いくらか。確かめたあとに増えた・変わった請求を見分ける */
const unSig = (r) => r.e.key + '|' + r.kind + '|' + r.due;
async function purge(seen) {
  if (!isOwner() || !purgeOpen()) throw new Error('まだ消せません');
  PG.busy = true;
  try {
    /* 確かめている間に未払いが増えていたら止める */
    if ((await unpaid()).some((r) => !seen.includes(unSig(r)))) throw new Error('未払いの請求が変わりました。窓を閉じて、もう一度確かめてください');
    /* 先に受付を止める。途中で切れても、もう一度押せば続きから消える（申し込み1件分は必ず同じまとめで消す） */
    await B.batch([{ op: 'merge', path: ROOT + '/conf/entry', data: { stopped: true, purging: true } }]);
    /* だれでも読める一覧に、前の版のチーム名が残っていたら消す（申し込みを消したあとは cleanPubNames が動かない） */
    await wipePubNames(await B.list(ROOT + '/pub'));
    const ps = await B.get(ROOT + '/conf/pubsum'); if (ps && (ps.rows || []).some((r) => r.name)) await B.batch([{ op: 'delete', path: ROOT + '/conf/pubsum' }]);
    const del = (p) => ({ op: 'delete', path: ROOT + '/' + p }), L = await B.list(ROOT + '/ent');
    for (let i = 0; i < L.length; i += 100) {
      const w = [];
      L.slice(i, i + 100).forEach((e) => { w.push(del('ent/' + e.id)); if (e.mail) w.push(del('mail/' + e.mail)); if (e.kind === 'team' && e.nameKey) w.push(del('name/' + e.div + '_' + e.nameKey)); });
      await B.batch(w); pgSay(Math.min(i + 100, L.length) + '／' + L.length + '件を消しました…');
    }
    const w = ['solo', 'bill', 'draft', 'tundo'].map((d) => del('dstaff/' + d));
    for (const c of ['dsec', 'dproof', 'log']) (await B.list(ROOT + '/' + c)).forEach((d) => w.push(del(c + '/' + d.id)));
    for (let i = 0; i < w.length; i += 400) await B.batch(w.slice(i, i + 400));
    /* 全部を読み直して、残っていないことを確かめてから「消しました」にする（ほかの端末が、消している間に書いたとき） */
    const rest = (await Promise.all(['ent', 'dsec', 'dproof', 'log'].map((c) => B.list(ROOT + '/' + c)))).some((x) => x.length) || (await Promise.all(['solo', 'bill', 'draft', 'tundo'].map((d) => B.get(ROOT + '/dstaff/' + d)))).some(Boolean);
    if (rest) throw new Error('消している間に、新しい記録が入りました。もう一度押してください');
    await B.batch([{ op: 'merge', path: ROOT + '/conf/entry', data: { purgedAt: TS } }]);
    PG.msg = '申し込みの情報を消しました。';
    toast('消しました');
  } catch (e) { PG.msg = '最後まで消せませんでした。もう一度押すと、続きから消します。'; throw e; }
  finally { PG.busy = false; renderPurge(); }
}
/* ===== Excel・控え ===== */
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
function stamp() { const t = jst(Date.now()); const p = (n) => String(n).padStart(2, '0'); return t.y + p(t.mo) + p(t.d) + '_' + p(t.h) + p(t.mi); }
function saveXlsx() {
  const head = ['受付番号', '部門', '種類', '状態', '待ち順', 'チーム名', 'ふりがな', '1人目', '2人目', '3人目', '補欠', '代表者', '一緒に組みたい人', '電話', 'メール', 'オープンチャットの名前', '所属', '地域', 'SNS', '徳島県民の条件', 'PIN', '申込日時', '連絡済み', 'メモ', '代理', '招待（参加費なし）'];
  const rowOf = (x) => [x.no, DIVS[x.div], KINDS[x.kind], { ok: '確定', wait: 'キャンセル待ち', cancel: '取り消し' }[x.status], x.status === 'wait' ? x.wno : '', x.name || (x.team && x.team.name) || '', x.kana || '', x.m1 || '', x.m2 || '', x.m3 || '', x.m4 || '', x.rep, x.with || '', x.phone, x.mail, x.oc, x.club || '', x.pref || '', x.sns ? '可' : '不可', x.local ? 'あり' : x.local === false ? 'なし' : '', x.kind === 'team' ? x.pin : x.team ? x.team.pin : '', x.at ? fmtDTY(x.at) : '', told(x) ? '済' : '', x.memo || '', x.dev === 'staff' ? '代理' : '', x.inv ? '招待' : ''];
  const all = A.ents.slice().sort((a, b) => (a.pool > b.pool ? 1 : a.pool < b.pool ? -1 : a.seq - b.seq));
  const sheets = [{ name: '申込一覧', rows: [head.map((v) => ({ v, s: 'h' }))].concat(all.map(rowOf)), freeze: 1 }].concat(['ex', 'bg'].map((d) => ({ name: DIVS[d], rows: [head.map((v) => ({ v, s: 'h' }))].concat(all.filter((x) => x.div === d && x.status !== 'cancel').map(rowOf)), freeze: 1 })));
  download('トリケラスリー2歩目_エントリー_' + stamp() + '.xlsx', buildXlsx(sheets), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
function saveBackup() { download('torikera3_entry_' + BOX + '_' + stamp() + '.json', JSON.stringify({ savedAt: Date.now(), by: A.me && A.me.email, box: BOX, conf: A.conf, pools: A.pools, ents: A.ents }, null, 1), 'application/json'); toast('控えを保存しました。NASのフォルダに入れておいてください'); }

/* ===== ルールの公開（月いちと同じ。Googleでログインして Firebase Rules API で公開） ===== */
const RS = { state: '', busy: false, token: '', exp: 0, tokenFor: '', tokenSeq: -1 };
/* 公開用の許可は、受け取ったときにログインしていたアドレスのものとして持つ。ログアウト・アカウントの切り替えで捨てる */
function dropToken() { RS.token = ''; RS.exp = 0; RS.tokenFor = ''; RS.tokenSeq = -1; RS.reenter = false; clearTimeout(RS.again); }
async function checkRules() {
  RS.state = 'checking'; renderSys();
  try {
    let cur = true;
    try { await B.get('rulesVer/' + RULES_NO); } catch (e) { RS.state = e && e.code === 'permission-denied' ? 'old' : 'err'; cur = false; }
    /* 古い・確かめられないと分かったときも、下の再確認の予約を通ってから戻る */
    if (cur) { try { await B.get('rulesVer/' + (RULES_NO + 1)); RS.state = 'newer'; } catch (e) { RS.state = e && e.code === 'permission-denied' ? 'ok' : 'err'; } }
  } catch (e) { RS.state = 'err'; }
  renderSys(); flagRules();
  /* 公開が行き渡るまで確かめ直す */
  if (!A.ownerOnly && RS.reenter) { if (RS.state === 'ok') RS.reenter = false; else if (RS.state !== 'newer') { clearTimeout(RS.again); RS.again = setTimeout(checkRules, 15000); } }
  /* 名簿が読めずにルールの公開だけを出していたとき、公開が行き渡ったら、いつもの運営画面に入り直す */
  if (A.ownerOnly && RS.reenter && RS.state === 'ok') { RS.reenter = false; enter(); }
  else if (A.ownerOnly && RS.reenter && (RS.state === 'old' || RS.state === 'err')) { clearTimeout(RS.again); RS.again = setTimeout(checkRules, 15000); }
  return RS.state;
}
/* 公開済みのルールの版を受付設定に書いておく。参加者の画面は、この数で公開済みのルールに合わせる */
function flagRules() {
  if (!A.staff || RS.state !== 'ok' || !A.conf || A.conf.rules >= RULES_NO) return;
  B.batch([{ op: 'merge', path: ROOT + '/conf/entry', data: { rules: RULES_NO } }]).catch(() => {});
}
function renderSys() {
  renderPurge();
  $('rulesH').textContent = 'データを守るルール（ルールの版 ' + RULES_NO + '）';
  const st = { ok: '✓ |本番の|ルールは|最新です', old: '本番の|ルールが|古いです。|「ルールを公開」を|押してください', newer: 'この画面より|新しいルールが|公開されています。|ページを|再読み込みしてください', err: '本番の|ルールを|確かめられませんでした', checking: '確かめています…', '': '' }[RS.state] || '';
  $('rulesState').innerHTML = st.split('|').map(esc).join('<wbr>');
  $('rulesState').className = 'rulestate ' + (RS.state === 'ok' ? 'ok' : RS.state === 'old' || RS.state === 'newer' ? 'old' : '');
  $('rulesMsg').textContent = A.rulesMsg;
  $('rulesPub').disabled = RS.busy || RS.state === 'newer' || !isOwner();
  if (document.activeElement !== $('rulesCid')) $('rulesCid').value = A.deploy.clientId || '';
  $('rulesTa').value = ownerMail() ? rulesFor(ownerMail()) : '';
}
function loadGsi() { if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve(); return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
function msg(m) { A.rulesMsg = m; renderSys(); }
/* 公開用の許可が、いまのログインの状態（アドレスと、ログインの状態の番号 A.authSeq）のものか */
function tokenOk() { return !!(RS.token && A.me && RS.tokenFor === A.me.email && RS.tokenSeq === A.authSeq && RS.exp > Date.now() + 60000); }
/* 公開してよい状態か：ログイン中のアドレスが、ルールに入れる持ち主のアドレスと同じで、許可もいまのログインの状態のもの */
function publishOk() { return !!(A.me && ownerMail() && normMail(A.me.email) === normMail(ownerMail()) && tokenOk()); }
function publishRules() {
  const cid = String(A.deploy.clientId || '').trim();
  if (!isOwner()) return msg('ルールの公開は持ち主だけができます');
  if (RS.token && !tokenOk()) dropToken();
  if (tokenOk()) return doPublish();
  if (B.kind !== 'fake' && !cid) return msg('「公開ボタンの設定」がまだです。かわりに「ルールの全文をコピー」して、Firebaseのコンソールに貼り付けてください');
  /* 許可の画面を開いた時点のアドレスとログインの状態の番号を覚え、許可が返ったときに変わっていたら捨てる */
  const askFor = A.me.email, askSeq = A.authSeq;
  const onToken = (r) => {
    if (!r || !r.access_token) return msg('ログインできませんでした');
    if (!A.me || A.me.email !== askFor || A.authSeq !== askSeq || !isOwner()) { dropToken(); return msg('許可の画面を開いている間に、ログインの状態が変わりました。もう一度「ルールを公開」を押してください'); }
    RS.token = r.access_token; RS.tokenFor = askFor; RS.tokenSeq = askSeq; RS.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000; doPublish();
  };
  /* 模擬サーバー：Google の許可画面のかわりに、__FAKE_GIS_DELAY ミリ秒後に練習用の許可が返ったことにする */
  if (B.kind === 'fake') { msg('許可を待っています（練習）…'); setTimeout(() => onToken({ access_token: 'fake', expires_in: 3600 }), Number(window.__FAKE_GIS_DELAY || 0)); return; }
  if (!(window.google && google.accounts && google.accounts.oauth2)) { loadGsi().then(() => msg('準備ができました。もう一度「ルールを公開」を押してください'), () => msg('Googleのログイン画面を読み込めませんでした')); return msg('Googleのログイン画面を読み込んでいます…'); }
  google.accounts.oauth2.initTokenClient({ client_id: cid, scope: 'https://www.googleapis.com/auth/firebase', callback: onToken }).requestAccessToken();
}
async function doPublish() {
  /* 公開の直前に、ログイン中のアドレスと、ルールに入れる持ち主のアドレスが同じかを確かめる */
  if (!publishOk()) { dropToken(); return msg('ルールの公開は、持ち主のアカウントでログインしているときだけできます'); }
  RS.busy = true; msg('本番のルールの版を確かめています…');
  if (await checkRules() === 'newer') { RS.busy = false; return msg('この画面より新しいルールが公開されています。再読み込みしてください'); }
  /* 版を確かめている間にログインの状態が変わっていないか、送る直前にもう一度確かめる */
  if (!publishOk()) { RS.busy = false; dropToken(); return msg('ログインの状態が変わったので、公開をやめました。もう一度「ルールを公開」を押してください'); }
  /* __FAKE_PUBLISH_DELAY：公開が行き渡るまでの時間を模擬する（ミリ秒） */
  if (B.kind === 'fake') { setTimeout(() => { try { localStorage.setItem('t3_fake_rules_no', String(RULES_NO)); } catch (e) {} }, Number(window.__FAKE_PUBLISH_DELAY || 0)); RS.busy = false; RS.reenter = true; msg('公開しました（練習）。行き渡るまで1分ほどかかります'); setTimeout(checkRules, 500); return; }
  const H = { Authorization: 'Bearer ' + RS.token, 'Content-Type': 'application/json' }, base = 'https://firebaserules.googleapis.com/v1/projects/' + FB_PROJECT;
  try {
    const r1 = await fetch(base + '/rulesets', { method: 'POST', headers: H, body: JSON.stringify({ source: { files: [{ name: 'firestore.rules', content: rulesFor(ownerMail()) }] } }) });
    if (!r1.ok) throw new Error('ルールを送れませんでした（' + r1.status + '）');
    const rs = await r1.json();
    const r2 = await fetch(base + '/releases/cloud.firestore', { method: 'PATCH', headers: H, body: JSON.stringify({ release: { name: 'projects/' + FB_PROJECT + '/releases/cloud.firestore', rulesetName: rs.name } }) });
    if (!r2.ok) throw new Error('ルールを切り替えられませんでした（' + r2.status + '）');
    RS.busy = false; RS.reenter = true; msg('公開しました。行き渡るまで1分ほどかかります');
    setTimeout(checkRules, 30000);
  } catch (e) { RS.busy = false; msg(e.message || '公開できませんでした'); }
}

/* ===== 読み込み ===== */
function stopSubs() { A.unsub.forEach((f) => { try { f(); } catch (e) {} }); A.unsub = []; }
async function enter() {
  stopSubs();
  const seq = A.authSeq;
  $('appBox').hidden = true;
  waitMsg(`${esc(A.me.email)} で<wbr>ログイン中。<wbr>運営メンバーか<wbr>確かめています…`);
  /* 運営かどうかは、運営だけが読める名簿が読めるかで確かめる（名簿がまだなければ、ルールの持ち主として作る） */
  let st = null;
  A.ownerOnly = false; $('appBox').classList.remove('rulesonly');
  /* 速さのため、運営かどうかの確認と同時に、データの読み込みも始める（運営でなければ止める。画面は確認が済むまで出さない） */
  startSubs();
  /* 返事が来ないまま待ち続けないよう、8秒で区切って1回だけ読み直す */
  for (let i = 0; ; i++) {
    try { st = await within(B.get('t3staff/list'), 8000); break; }
    catch (e) {
      if (seq !== A.authSeq) return;
      if (e && e.code === 'permission-denied') {
        stopSubs();
        if (await isRememberedOwner()) return enterRulesOnly();
        A.staff = false; renderLogin(); $('appBox').hidden = true; return;
      }
      if (i >= 1) { stopSubs(); return showStuck('サーバーに<wbr>つながりませんでした'); }
    }
  }
  if (seq !== A.authSeq) return;
  if (!st) {
    try { await B.batch([{ op: 'set', path: 't3staff/list', data: { owner: A.me.email, emails: [A.me.email] } }]); st = { owner: A.me.email, emails: [A.me.email] }; }
    catch (e) { stopSubs(); A.staff = false; renderLogin(); $('appBox').hidden = true; return; }
  }
  A.staff = st; renderLogin(); $('appBox').hidden = false; rememberOwner();
  renderStatus(); renderConf(); renderList(); renderSys();
  /* 確認より先に届いていた一覧で、運営だけがする片付け（待ちの列・公開一覧のまとめ）を始める */
  fixQueues(); if (A.entMeta) schedulePubSum(A.entMeta);
  checkRules();
}
function startSubs() {
  A.unsub.push(B.subDoc(ROOT + '/conf/entry', (c) => { A.conf = c; renderStatus(); renderConf(); flagRules(); }));
  POOLS.forEach((p) => A.unsub.push(B.subDoc(ROOT + '/pools/' + p, (x) => { A.pools[p] = x; renderStatus(); renderConf(); renderList(); fixQueues(); })));
  A.unsub.push(B.subCol(ROOT + '/ent', (rows, meta) => { A.ents = rows.filter(Boolean); A.entsLoaded = true; A.entMeta = meta; renderList(); fixQueues(); schedulePubSum(meta); }, () => { if (A.staff) toast('申込を読めませんでした', true); }, true));
  A.unsub.push(B.subDoc(ROOT + '/conf/pubsum', (x) => { A.pubsum = x; }, () => {}));
  A.unsub.push(B.subDoc(ROOT + '/sec/oc', (x) => { A.oc = (x && x.url) || ''; renderStatus(); renderConf(); }));
  A.unsub.push(B.subDoc('t3/live/conf/deploy', (x) => { A.deploy = x || {}; renderSys(); }));
}
/* 持ち主だけ：ルールが古くて名簿が読めないとき、「システム」（ルールの公開）だけを出す */
function enterRulesOnly() {
  A.ownerOnly = true; A.staff = null; renderLogin();
  $('appBox').hidden = false; $('appBox').classList.add('rulesonly'); setTab('sys');
  A.unsub.push(B.subDoc('t3/live/conf/deploy', (x) => { A.deploy = x || {}; renderSys(); }, () => { A.deploy = {}; renderSys(); }));
  checkRules();
}
function setTab(t) { A.tab = t; document.querySelectorAll('[data-tab]').forEach((b) => b.setAttribute('aria-selected', b.dataset.tab === t ? 'true' : 'false')); document.querySelectorAll('[data-pane]').forEach((s) => { s.hidden = s.dataset.pane !== t; }); }
async function start() {
  initTheme();
  if (BOX === 'test') { $('prevBar').hidden = false; $('testBox').hidden = false; $('toPart').href = '../?box=test'; }
  $('prevUrl').textContent = location.origin + location.pathname.replace(/admin\/?$/, '') + '?box=test';
  document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); });
  ['fDiv', 'fKind', 'fSt'].forEach((id) => { $(id).onchange = renderList; }); $('fQ').oninput = renderList;
  $('selBtn').onclick = () => { A.sel = A.sel ? null : new Set(); renderList(); };
  $('af').onsubmit = addEntry; $('af').elements.kind.onchange = syncAddKind; syncAddKind();
  $('pf').onsubmit = savePeriod;
  $('ocf').onsubmit = (ev) => { ev.preventDefault(); const u = $('ocf').elements.url.value.trim(); if (u && !/^https:\/\/line\.me\//.test(u)) return toast('LINEのオープンチャットのリンク（https://line.me/…）を入れてください', true); B.batch([{ op: 'set', path: ROOT + '/sec/oc', data: { url: u.replace(/\?.*$/, ''), at: TS } }]).then(() => toast('保存しました'), () => toast('保存できませんでした', true)); };
  $('ctf').onsubmit = (ev) => { ev.preventDefault(); let v = $('ctf').elements.contact.value.trim().replace(/＠/g, '@'); if (v && !contactLink({ contact: v })) return toast('メールアドレス・@から始まるインスタのアカウント・https から始まるリンクの、どれかを入れてください', true); B.batch([{ op: 'merge', path: ROOT + '/conf/entry', data: { contact: v } }]).then(() => toast(v ? '保存しました。エントリーのページに出ます' : '連絡先を空にしました'), () => toast('保存できませんでした', true)); };
  $('clearTest').onclick = clearTest;
  $('xlsxBtn').onclick = saveXlsx; $('bkBtn').onclick = saveBackup;
  $('rulesPub').onclick = publishRules; $('rulesCheck').onclick = checkRules; $('rulesCopy').onclick = () => copyText($('rulesTa').value);
  $('rulesCidSave').onclick = () => { const v = $('rulesCid').value.trim(); if (v && !/^[\w-]+\.apps\.googleusercontent\.com$/.test(v)) return toast('形が違います（…apps.googleusercontent.com で終わる文字です）', true); B.batch([{ op: 'set', path: 't3/live/conf/deploy', data: { clientId: v } }]).then(() => toast('保存しました'), () => toast('保存できませんでした', true)); };
  initVersion(() => $('ov').hidden && !(document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)));
  waitMsg('読み込み中…');
  try { B = await within(backend({ auth: true }), 15000); } catch (e) { return showStuck('読み込めませんでした'); }
  /* ログインの状態が8秒たっても分からないときは、開き直しを出す */
  setTimeout(() => { if (!A.authSeen) showStuck('ログインの<wbr>状態を<wbr>確かめられませんでした'); }, 8000);
  B.onAuth((u) => { A.authSeen = true; A.authSeq = (A.authSeq || 0) + 1; if (!u || !A.me || u.email !== A.me.email) { dropToken(); A.rulesMsg = ''; } A.me = u; A.staff = null; A.ownerOnly = false; $('appBox').classList.remove('rulesonly'); if (u && u.provider !== 'google.com') { A.staff = false; stopSubs(); $('appBox').hidden = true; renderLogin(); $('loginBox').insertAdjacentHTML('afterbegin', '<p class="bad">いまは参加者のメールのリンクでログインしています。運営画面は、Googleでログインし直してください。</p>'); return; } if (u) enter(); else { stopSubs(); $('appBox').hidden = true; renderLogin(); } });
  setInterval(renderStatus, 30000);
}
window.__t3 = { get B() { return B; }, A, RS, PG, purge, ROOT, publishRules, cancelEnt, cancelMany, cancelSig, saveEdit };
start();
