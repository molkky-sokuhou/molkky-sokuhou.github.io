/* ===== トリケラスリー2歩目 エントリー：共通部分（保存先・ルール・版の確認・表示の切り替え） ===== */
const VER = '@@VER@@';
const FB_VER = '13.2.0';
const FB_PROJECT = 'torikera3-afec3';
const firebaseConfig = {
  apiKey: 'AIzaSyAM_HfmcI0FZ_2ztncXYnkQ2aIxoynjUfw',
  authDomain: 'torikera3-afec3.firebaseapp.com',
  projectId: 'torikera3-afec3',
  storageBucket: 'torikera3-afec3.firebasestorage.app',
  messagingSenderId: '504219934521',
  appId: '1:504219934521:web:9671cb643eb5a1ca7152e8'
};
/* App Check（自分のページ以外からの読み書きをはじく）。reCAPTCHA Enterprise のサイトキー（公開してよい文字）を入れると動く。空の間は何もしない。
   はじく（強制）かどうかは Firebase のコンソールで切り替える。同じプロジェクトを使う帳簿（choubo-src/build.py の APPCHECK）にも同じキーを入れてから強制にする */
const APPCHECK_KEY = '';
/* ルールの中身を変えたときだけ上げる（アプリの版とは別） */
const RULES_NO = 12; // 版12：公開の一覧（pub）にチーム名を書かない。版11：チームが自分でメンバーを変えられる（ent の m1〜m4）。版10：同じメールアドレスで8件まで（mail の keys）
// 版9：キャンセル待ちの上限（waitCap）を足した（版8：大会当日のデータ）
const POOLS = ['ex_team', 'ex_solo', 'bg_team', 'bg_solo'];
const PREFIX = { ex_team: 'E', ex_solo: 'ES', bg_team: 'B', bg_solo: 'BS' };
const DIVS = { ex: 'エキスパート', bg: 'ビギナー' };
const KINDS = { team: 'チーム', solo: '個人' };
const DEFAULT_CAP = { ex_team: 54, ex_solo: 18, bg_team: 21, bg_solo: 9 }; // ビギナーは24チーム（チーム21＋個人で3チーム）。組なし・抽選4試合で休みが出ない数（2026-12-09）
/* 徳島県民の先行受付で受け付ける上限（各枠の半分）。枠（pools）の localCap がないときはこの数（ルールにも同じ数を書く） */
const DEFAULT_LOCAL_CAP = { ex_team: 27, ex_solo: 9, bg_team: 11, bg_solo: 5 };
/* キャンセル待ちの上限（いたずらの申し込みで待ちが際限なく増えないように）。枠（pools）の waitCap がないときはこの数（ルールにも同じ数を書く） */
const DEFAULT_WAIT_CAP = { ex_team: 20, ex_solo: 12, bg_team: 10, bg_solo: 9 };
function waitCapOf(p, pool) { return p && typeof p.waitCap === 'number' ? p.waitCap : DEFAULT_WAIT_CAP[pool]; }
/* 枠が埋まっていて、キャンセル待ちもいっぱいか */
function waitFull(p, pool) { return !!p && !(p.conf < p.cap && p.wait === 0) && p.wait >= waitCapOf(p, pool); }
function localCapOf(p, pool) { return p && typeof p.localCap === 'number' ? p.localCap : DEFAULT_LOCAL_CAP[pool]; }
/* 先行の上限に届いたか（キャンセル待ちにも入れないので、枠が埋まっている・待ちがいるときも届いたとみなす） */
function localFull(p, pool) { return !p || p.conf >= localCapOf(p, pool) || p.conf >= p.cap || p.wait > 0; }
const DEFAULT_OPEN = Date.parse('2026-12-26T06:00:00+09:00'); // 徳島県民の先行受付の開始
/* 一般受付（県外の人も申し込める）の開始。受付設定に generalAt がないときはこの日時（ルールにも同じ数を書く） */
const DEFAULT_GENERAL = Date.parse('2027-01-26T06:00:00+09:00');
const GENERAL_MS_IN_RULES = 1800910800000; // = DEFAULT_GENERAL
/* チームが自分でメンバーを変えられるのは大会の前の日まで（受付設定の memUntil があればそちら。ルールにも同じ数を書く） */
const MEM_UNTIL = 1806073200000; // 2027-03-27T00:00:00+09:00
function memUntilOf(c) { return c && typeof c.memUntil === 'number' ? c.memUntil : MEM_UNTIL; }
function generalOf(c) { return c && c.generalAt ? c.generalAt : DEFAULT_GENERAL; }
/* 朝の時刻は「朝6:00」と書く */
function fmtDTm(ms) { const t = jst(ms); return t.mo + '月' + t.d + '日（' + t.w + '）' + (t.h >= 4 && t.h < 10 ? '朝' : '') + t.h + ':' + String(t.mi).padStart(2, '0'); }
const TS = { __ts: true }; // サーバーの時刻を入れる印
const atMs = (ms) => ({ __ms: ms }); // 決まった時刻（ミリ秒）を時刻として保存する印

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const qs = new URLSearchParams(location.search);
const BOX = qs.get('box') === 'test' ? 'test' : 'live';
const FAKE = qs.get('fake') === '1' || !!window.__FAKE;
/* ?emu=1：Google公式のエミュレーター（Firebase Emulator Suite）につなぐ。自分のパソコン（localhost）で開いたときだけ効く。
   運営のログインもエミュレーターの偽アカウントでできるので、本物の運営名簿をゆるめずに通しの試験ができる（emu/README.md） */
const EMU = qs.get('emu') === '1' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const ROOT = 't3/' + BOX;
/* 日本語の改行：文節の切れ目（BudouX、jpbreak.js）にだけ <wbr> を入れ、短い（…）「…」はまとめて、長いものは括弧と隣の1文字をつなげる。
   これで「ミニゲー｜ム」のような単語の途中や、括弧の直後で行が切れない。画面を描き直すたびに、新しく入った文字だけを見る（入力欄・コードは触らない） */
(() => {
  const M = BUDOUX_JA, G = (k, x) => (M[k] && M[k][x]) || 0;
  let tot = 0; Object.values(M).forEach((g) => Object.values(g).forEach((v) => { tot += v; }));
  const cut = (s) => { /* 文節の切れ目の位置 */
    const c = [...s], out = [];
    for (let i = 1; i < c.length; i++) {
      let sc = -tot;
      if (i > 2) sc += 2 * (G('UW1', c[i - 3]) + G('TW1', c[i - 3] + c[i - 2] + c[i - 1]));
      if (i > 1) sc += 2 * (G('UW2', c[i - 2]) + G('BW1', c[i - 2] + c[i - 1]) + G('TW2', c[i - 2] + c[i - 1] + c[i]));
      sc += 2 * (G('UW3', c[i - 1]) + G('UW4', c[i]) + G('BW2', c[i - 1] + c[i]));
      if (i + 1 < c.length) sc += 2 * (G('UW5', c[i + 1]) + G('BW3', c[i] + c[i + 1]) + G('TW3', c[i - 1] + c[i] + c[i + 1]));
      if (i + 2 < c.length) sc += 2 * (G('UW6', c[i + 2]) + G('TW4', c[i] + c[i + 1] + c[i + 2]));
      if (sc > 0) out.push(i);
    }
    return { c, out };
  };
  const RE = /（[^（）\n]{1,13}）|「[^「」\n]{1,14}」|[（「『][^\s（「『）」』]|[^\s（「『）」』][）」』]/g, JA = /[぀-ヿ一-鿿]/;
  const SKIP = 'script,style,textarea,input,select,option,code,pre,svg,.jb,.nb';
  const addText = (f, s) => {
    if (!JA.test(s)) { f.appendChild(document.createTextNode(s)); return; }
    const { c, out } = cut(s); let a = 0;
    out.forEach((k) => { f.appendChild(document.createTextNode(c.slice(a, k).join(''))); f.appendChild(document.createElement('wbr')); a = k; });
    f.appendChild(document.createTextNode(c.slice(a).join('')));
  };
  const fix = (root) => {
    if (!root || root.nodeType !== 1 || root.closest(SKIP)) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.nodeValue.length > 3 && JA.test(n.nodeValue) && !n.parentNode.closest(SKIP) ? 1 : 3) });
    const L = []; while (w.nextNode()) L.push(w.currentNode);
    L.forEach((n) => {
      const s = n.nodeValue, box = document.createElement('span'); box.className = 'jb'; /* 1つの span にまとめる（flex の中でも1つの並びのまま） */
      RE.lastIndex = 0; let m, at = 0;
      while ((m = RE.exec(s))) { if (m.index > at) addText(box, s.slice(at, m.index)); const b = document.createElement('span'); b.className = 'nb'; b.textContent = m[0]; box.appendChild(b); at = m.index + m[0].length; }
      if (at < s.length) addText(box, s.slice(at));
      if (box.childNodes.length > 1) n.parentNode.replaceChild(box, n);
    });
  };
  const go = () => { fix(document.body); new MutationObserver((rs) => rs.forEach((r) => r.addedNodes.forEach((x) => { if (x.nodeType === 1) fix(x); else if (x.nodeType === 3 && x.parentNode) fix(x.parentNode); }))).observe(document.body, { childList: true, subtree: true }); };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
/* 運営画面の切り替え・行き来のリンクは、練習用（box=test）などの指定をそのまま引き継ぐ（本番を開いているときは本番のまま） */
(() => { const q = new URLSearchParams(); ['box', 'emu', 'fake'].forEach((k) => { if (qs.get(k)) q.set(k, qs.get(k)); }); const s = q.toString(); if (s) document.querySelectorAll('a[data-keepq]').forEach((a) => { a.href = a.getAttribute('href') + '?' + s; });
  /* 本番｜練習の切り替え：同じ画面を、box だけ変えて開く */
  document.querySelectorAll('a[data-box]').forEach((a) => { const u = new URLSearchParams(q); if (a.dataset.box === 'test') u.set('box', 'test'); else u.delete('box'); const t = u.toString(); a.href = location.pathname + (t ? '?' + t : ''); if (a.dataset.box === BOX) a.setAttribute('aria-current', 'page'); }); })();
const WD = ['日', '月', '火', '水', '木', '金', '土'];
/* 日本時間で表示する（端末の時刻の設定に左右されない） */
function jst(ms) { const d = new Date(ms + 9 * 3600e3); return { y: d.getUTCFullYear(), mo: d.getUTCMonth() + 1, d: d.getUTCDate(), w: WD[d.getUTCDay()], h: d.getUTCHours(), mi: d.getUTCMinutes() }; }
function fmtDT(ms) { const t = jst(ms); return t.mo + '月' + t.d + '日（' + t.w + '）' + t.h + ':' + String(t.mi).padStart(2, '0'); }
function fmtDTY(ms) { const t = jst(ms); return t.y + '年' + fmtDT(ms); }
function randKey(n) { const a = new Uint8Array(n || 20); crypto.getRandomValues(a); return Array.from(a, (x) => 'abcdefghijkmnpqrstuvwxyz23456789'[x % 32]).join(''); }
function randPin() { const a = new Uint32Array(1); for (;;) { crypto.getRandomValues(a); if (a[0] < 4294000000) return String(a[0] % 1000000).padStart(6, '0'); } }
/* 1つのメールアドレスで申し込める数（いたずらで際限なく増えないように。ルールにも同じ数を書く）。
   mail/{アドレス} は { key: 最初の受付, keys: [受付…]（2件目から）, at }。keys がなければ [key] */
const MAIL_MAX = 8;
function mailKeys(m) { return !m ? [] : Array.isArray(m.keys) && m.keys.length ? m.keys : [m.key]; }
/* 運営用：アドレスの記録から受付を外した・足した形（空になったら null＝消す） */
function mailDoc(keys, at) { return keys.length ? Object.assign({ key: keys[0], at }, keys.length > 1 ? { keys } : {}) : null; }
function normMail(s) { return String(s || '').trim().toLowerCase(); }
/* チーム名の重複よけの形：小文字にして空白（半角・全角）を除く。ルールでも同じ形かを確かめる */
/* 小文字にするのは半角の英字だけ：Firestore のルールの lower() は全角や Ö などを小文字にしないので、そろえないと「権限なし」で断られる（2026-12-26 エミュレーターで確認） */
function nameKey(s) { return String(s || '').replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/[ \u3000]/g, ''); }
function toast(msg, bad) {
  let t = $('toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.className = 'toast show' + (bad ? ' bad' : '');
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.className = 'toast'; }, bad ? 6000 : 3500);
}

/* ===== Firestore のルール（運営画面から公開する。__OWNER__ は公開する人のGoogleアカウント） ===== */
const RULES = `rules_version = '2';
// トリケラスリー2歩目 エントリー  ルールの版 ${RULES_NO}
service cloud.firestore {
  match /databases/{database}/documents {
    function signed() { return request.auth != null && request.auth.token.email_verified == true; }
    function google() { return signed() && request.auth.token.firebase.sign_in_provider == 'google.com'; }
    function owner() { return google() && request.auth.token.email == '__OWNER__'; }
    function isStaff() { return owner() || (google() && request.auth.token.email in get(/databases/$(database)/documents/t3staff/list).data.emails); }
    // 道筋は区切りごとに入れる。$( ) に「pub/xxx」のようなスラッシュ入りの文字を入れると1つの区切りになり、別の文書を見てしまう（版2までの不具合）
    function P(box, col, id) { return /databases/$(database)/documents/t3/$(box)/$(col)/$(id); }
    function s(v, n) { return v is string && v.size() <= n; }
    function req(v, n) { return s(v, n) && v.size() > 0; }
    function opt(d, k, n) { return s(d.get(k, ''), n); }
    function openNow(box) {
      let c = get(/databases/$(database)/documents/t3/$(box)/conf/entry).data;
      return box == 'test' || (request.time.toMillis() >= c.openAt && (c.closeAt == 0 || request.time.toMillis() < c.closeAt) && c.stopped != true);
    }
    // 一般受付（generalAt）の前は、徳島県民の条件にチェックした申し込みだけ（プレビューも同じ）。generalAt がなければ 2027-01-26 6:00
    function localOk(box, d) {
      let c = get(/databases/$(database)/documents/t3/$(box)/conf/entry).data;
      return d.local == true || request.time.toMillis() >= c.get('generalAt', ${GENERAL_MS_IN_RULES});
    }
    // 先行受付中（一般受付の前）は、確定の数が先行の上限（localCap）に届くまで。キャンセル待ちにはしない（版5）
    function preOk(box, d, b, room) {
      let c = get(/databases/$(database)/documents/t3/$(box)/conf/entry).data;
      return request.time.toMillis() >= c.get('generalAt', ${GENERAL_MS_IN_RULES})
        || (room && b.conf < b.get('localCap', {'ex_team':27,'ex_solo':9,'bg_team':11,'bg_solo':5}[d.pool]));
    }
    function teamOk(d) {
      return req(d.get('name', ''), 30) && req(d.get('kana', ''), 40) && req(d.get('m1', ''), 40) && req(d.get('m2', ''), 40) && req(d.get('m3', ''), 40) && opt(d, 'm4', 40)
        && d.get('nameKey', '') == d.name.lower().replace('[ 　]', '') && d.nameKey.size() > 0 && !d.keys().hasAny(['with']);
    }
    function soloOk(d) { return opt(d, 'with', 80) && !d.keys().hasAny(['name', 'kana', 'nameKey', 'm1', 'm2', 'm3', 'm4']); }
    // アドレスの記録（mail）の受付の並び。2件目から keys に足していく（版10）
    function mailKeys(m) { return m.get('keys', [m.key]); }
    function entOk(box, key, d) {
      let pp = /databases/$(database)/documents/t3/$(box)/pools/$(d.pool);
      let b = get(pp).data;
      let a = getAfter(pp).data;
      let bq = b.get('q', []);
      let room = b.conf < b.cap && b.wait == 0;
      return d.keys().hasOnly(['key','pool','div','kind','no','seq','status','wno','name','kana','nameKey','m1','m2','m3','m4','rep','phone','mail','oc','club','pref','with','sns','local','pin','at','dev'])
        && d.keys().hasAll(['key','pool','div','kind','no','seq','status','wno','rep','phone','mail','oc','pin','at','sns','local'])
        && d.pool in ['ex_team','ex_solo','bg_team','bg_solo']
        && d.div == d.pool.split('_')[0] && d.kind == d.pool.split('_')[1]
        && d.key == key && key.size() >= 16 && key.size() <= 40
        && req(d.rep, 40) && req(d.phone, 20) && req(d.oc, 40) && opt(d, 'club', 40) && opt(d, 'pref', 10) && d.get('dev', '') == '' && d.sns is bool
        && d.local is bool && localOk(box, d) && preOk(box, d, b, room)
        && d.mail is string && d.mail.size() <= 120 && d.mail.lower() == d.mail && d.mail.matches('^[^@ ]+@[^@ ]+[.][^@ ]+$')
        && (!signed() || d.mail == request.auth.token.email)
        && d.pin is string && d.pin.matches('^[0-9]{6}$')
        && (d.kind == 'team' ? teamOk(d) : soloOk(d))
        && d.seq == b.seq + 1 && a.seq == d.seq && a.last == key && a.cap == b.cap
        && d.no == {'ex_team':'E','ex_solo':'ES','bg_team':'B','bg_solo':'BS'}[d.pool] + string(d.seq)
        && (room
          ? (d.status == 'ok' && d.wno == 0 && a.conf == b.conf + 1 && a.wait == b.wait && a.wseq == b.wseq && a.get('q', []) == bq)
          : (b.wait < b.get('waitCap', {'ex_team':20,'ex_solo':12,'bg_team':10,'bg_solo':9}[d.pool]) && d.status == 'wait' && d.wno == b.wseq + 1 && a.wseq == d.wno && a.wait == b.wait + 1 && a.conf == b.conf && a.get('q', []) == bq.concat([key])))
        && d.at == request.time
        && getAfter(P(box, 'pub', key)).data.no == d.no
        && key in mailKeys(getAfter(P(box, 'mail', d.mail)).data)
        && (d.kind == 'solo' || getAfter(P(box, 'name', d.div + '_' + d.nameKey)).data.key == key);
    }
    // メンバーの変更（版11）：変えられるのはメンバーの名前だけ。申込のメールで確かめた本人か、PIN を知っている人。大会の前の日まで。
    // PIN は「PIN_毎回変わる文字（memK）」の形で一緒に書かせて照合する（memK が前と同じなら断るので、PIN を省いた書き込みは通らない）
    function memOk(box, b, a) {
      let c = get(/databases/$(database)/documents/t3/$(box)/conf/entry).data;
      return b.kind == 'team' && b.status in ['ok', 'wait'] && c.get('purging', false) != true
        && request.time.toMillis() < c.get('memUntil', ${MEM_UNTIL})
        && a.diff(b).affectedKeys().hasOnly(['m1','m2','m3','m4','memAt','memK','memP'])
        && req(a.m1, 40) && req(a.m2, 40) && req(a.m3, 40) && opt(a, 'm4', 40) && a.memAt == request.time
        && ((signed() && b.mail == request.auth.token.email && !a.diff(b).affectedKeys().hasAny(['memK','memP']))
          || (s(a.get('memK', ''), 40) && a.memK.size() >= 10 && a.memK != b.get('memK', '') && a.get('memP', '') == b.pin + '_' + a.memK));
    }
    function newEnt(box, key) { return key is string && !exists(P(box, 'ent', key)) && existsAfter(P(box, 'ent', key)); }
    function pubOk(box, key, d) {
      let e = getAfter(P(box, 'ent', key)).data;
      return newEnt(box, key) && d.keys().hasOnly(['no','div','kind','status','wno','name','at'])
        && d.no == e.no && d.div == e.div && d.kind == e.kind && d.status == e.status && d.wno == e.wno
        && (d.get('name', '') == '' || (e.kind == 'team' && d.name == e.name)) && d.at == request.time; // 版12：チーム名は書かない（開いたままの古い画面からは、まだ届くので断らない。運営画面が消す）
    }
    function confirmedApplicant(box) {
      let k = mailKeys(get(P(box, 'mail', request.auth.token.email)).data);
      return signed() && (okAt(box, k, 0) || okAt(box, k, 1) || okAt(box, k, 2) || okAt(box, k, 3) || okAt(box, k, 4) || okAt(box, k, 5) || okAt(box, k, 6) || okAt(box, k, 7));
    }
    function okAt(box, k, i) { return i < k.size() && get(P(box, 'pub', k[i])).data.status == 'ok'; }
    // 同じアドレスの2件目から：いまの並びの最後に、同時に作る自分の申込を1つ足すだけ（ほかの受付は消せない・替えられない）。8件まで
    function mailAdd(box, m, b, a) {
      let k = mailKeys(b);
      let n = a.get('keys', []);
      return a.diff(b).affectedKeys().hasOnly(['keys']) && k.size() < 8 && n.size() == k.size() + 1
        && n == k.concat([n[k.size()]]) && newEnt(box, n[k.size()]) && getAfter(P(box, 'ent', n[k.size()])).data.mail == m;
    }
    match /t3staff/list { allow read: if isStaff(); allow write: if owner(); }
    match /rulesVer/{v} { allow get: if isStaff() && int(v) <= ${RULES_NO}; }
    // 公開の一覧のまとめ（pubsum）は、チーム名を入れない形（nn）だけ。開いたままの古い運営画面が、名前入りで書き直すのを止める（版12）
    match /t3/{box}/conf/{d} {
      allow read: if true;
      allow delete: if isStaff();
      allow create, update: if isStaff() && (d != 'pubsum' || request.resource.data.get('nn', false) == true);
    }
    match /t3/{box}/pools/{p} {
      allow read: if true;
      allow create, delete: if isStaff();
      allow update: if isStaff() || (openNow(box)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['seq','conf','wait','wseq','last','q'])
        && newEnt(box, request.resource.data.last)
        && getAfter(P(box, 'ent', request.resource.data.last)).data.pool == p);
    }
    match /t3/{box}/ent/{key} {
      allow get, list: if isStaff() || (signed() && resource.data.mail == request.auth.token.email);
      allow create: if isStaff() || (openNow(box) && entOk(box, key, request.resource.data));
      allow update: if isStaff() || memOk(box, resource.data, request.resource.data);
      allow delete: if isStaff();
    }
    match /t3/{box}/pub/{key} {
      allow read: if true;
      allow create: if isStaff() || pubOk(box, key, request.resource.data);
      // 運営も、公開の一覧にチーム名を新しく書けない（消すのと、ほかの項目を変えるのはよい。版12）
      allow update: if isStaff() && (request.resource.data.get('name', '') == '' || request.resource.data.name == resource.data.get('name', ''));
      allow delete: if isStaff();
    }
    match /t3/{box}/mail/{m} {
      allow get: if true;
      allow create: if isStaff() || (request.resource.data.keys().hasOnly(['key','at']) && newEnt(box, request.resource.data.key)
        && getAfter(P(box, 'ent', request.resource.data.key)).data.mail == m);
      allow update: if isStaff() || mailAdd(box, m, resource.data, request.resource.data);
      allow delete: if isStaff();
    }
    match /t3/{box}/name/{n} {
      allow get: if true;
      allow create: if isStaff() || (request.resource.data.keys().hasOnly(['key','at']) && newEnt(box, request.resource.data.key)
        && getAfter(P(box, 'ent', request.resource.data.key)).data.div + '_' + getAfter(P(box, 'ent', request.resource.data.key)).data.nameKey == n);
      allow update, delete: if isStaff();
    }
    match /t3/{box}/sec/{d} { allow read: if isStaff() || confirmedApplicant(box); allow write: if isStaff(); }
    match /t3/{box}/log/{id} { allow read, write: if isStaff(); }
${DAY_RULES}  }
}`;

/* ===== 模擬サーバー用のルール（上の RULES と同じ判定。試験とプレビューの練習用。RULES を変えたら必ずここも） ===== */
function fakeAuth(auth, staffList) {
  const signed = !!(auth && auth.verified), google = signed && auth.provider === 'google.com';
  const owner = google && auth.email === (window.__OWNER || 'owner@example.com');
  return { signed, google, owner, staff: owner || (google && (staffList || []).includes(auth.email)) };
}
function fakeRules(before, after, writes, auth, now, staffList) {
  const G = (p) => (before[p] || null), A = (p) => (after[p] || null);
  const who = fakeAuth(auth, staffList);
  const isS = (v, n) => typeof v === 'string' && v.length <= n, rq = (v, n) => isS(v, n) && v.length > 0;
  const get = (d, k, def) => (k in d ? d[k] : def);
  const opt = (d, k, n) => isS(get(d, k, ''), n);
  const same = (x, y) => JSON.stringify(x) === JSON.stringify(y);
  for (const w of writes) {
    const seg = w.path.split('/'), isNew = !G(w.path), d = A(w.path);
    if (w.path === 't3staff/list') { if (!who.owner) return 'permission-denied'; continue; }
    if (who.staff) {
      if (seg[0] === 't3' && w.op !== 'delete' && (Number(localStorage.getItem('t3_fake_rules_no')) || RULES_NO) >= 12) {
        if (seg[2] === 'conf' && seg[3] === 'pubsum' && d.nn !== true) return 'permission-denied';
        if (seg[2] === 'pub' && !isNew && get(d, 'name', '') !== '' && d.name !== get(G(w.path), 'name', '')) return 'permission-denied';
      }
      continue;
    }
    if (seg[0] !== 't3') return 'permission-denied';
    const box = seg[1], col = seg[2], id = seg[3];
    if (col && col[0] === 'd') { const why = fakeDayRules(before, after, w, now); if (why) return why; continue; }
    const c = (G('t3/' + box + '/conf/entry') || {});
    const open = box === 'test' || (now >= c.openAt && (!c.closeAt || now < c.closeAt) && c.stopped !== true);
    const P = (r) => 't3/' + box + '/' + r;
    const newEnt = (k) => typeof k === 'string' && !G(P('ent/' + k)) && !!A(P('ent/' + k));
    if (w.op === 'delete') return 'permission-denied';
    if (col === 'pools') {
      if (isNew || !open) return 'permission-denied';
      const b = G(w.path); const ks = Object.keys(Object.assign({}, b, d)).filter((k) => !same(b[k], d[k]));
      if (!ks.every((k) => ['seq', 'conf', 'wait', 'wseq', 'last', 'q'].includes(k)) || !newEnt(d.last) || (A(P('ent/' + d.last)) || {}).pool !== id) return 'permission-denied';
    } else if (col === 'ent' && !isNew) { /* メンバーの変更（ルールの memOk） */
      const b = G(w.path), ks = Object.keys(Object.assign({}, b, d)).filter((k) => !same(b[k], d[k])); let pubNo = RULES_NO; try { pubNo = Number(localStorage.getItem('t3_fake_rules_no')) || RULES_NO; } catch (x) {}
      const mk = get(d, 'memK', '');
      if (!(pubNo >= 11 && b.kind === 'team' && ['ok', 'wait'].includes(b.status) && c.purging !== true && now < get(c, 'memUntil', MEM_UNTIL)
        && ks.every((k) => ['m1', 'm2', 'm3', 'm4', 'memAt', 'memK', 'memP'].includes(k)) && rq(d.m1, 40) && rq(d.m2, 40) && rq(d.m3, 40) && opt(d, 'm4', 40) && d.memAt === now
        && ((who.signed && b.mail === auth.email && !ks.includes('memK') && !ks.includes('memP')) || (isS(mk, 40) && mk.length >= 10 && mk !== get(b, 'memK', '') && get(d, 'memP', '') === b.pin + '_' + mk)))) return 'permission-denied';
    } else if (col === 'ent') {
      if (!isNew || !open) return 'permission-denied';
      const pp = P('pools/' + d.pool), b = G(pp), a = A(pp);
      if (!b || !a) return 'permission-denied';
      const bq = get(b, 'q', []), room = b.conf < b.cap && b.wait === 0;
      const okKeys = ['key', 'pool', 'div', 'kind', 'no', 'seq', 'status', 'wno', 'name', 'kana', 'nameKey', 'm1', 'm2', 'm3', 'm4', 'rep', 'phone', 'mail', 'oc', 'club', 'pref', 'with', 'sns', 'local', 'pin', 'at', 'dev'];
      const teamOk = rq(get(d, 'name', ''), 30) && rq(get(d, 'kana', ''), 40) && rq(get(d, 'm1', ''), 40) && rq(get(d, 'm2', ''), 40) && rq(get(d, 'm3', ''), 40) && opt(d, 'm4', 40)
        && get(d, 'nameKey', '') === String(d.name).replace(/[A-Z]/g, (c) => c.toLowerCase()).replace(/[ \u3000]/g, '') && d.nameKey.length > 0 && !('with' in d);
      const soloOk = opt(d, 'with', 80) && !['name', 'kana', 'nameKey', 'm1', 'm2', 'm3', 'm4'].some((k) => k in d);
      const ok = Object.keys(d).every((k) => okKeys.includes(k))
        && ['key', 'pool', 'div', 'kind', 'no', 'seq', 'status', 'wno', 'rep', 'phone', 'mail', 'oc', 'pin', 'at', 'sns', 'local'].every((k) => k in d)
        && POOLS.includes(d.pool) && d.div === d.pool.split('_')[0] && d.kind === d.pool.split('_')[1]
        && d.key === id && id.length >= 16 && id.length <= 40
        && rq(d.rep, 40) && rq(d.phone, 20) && rq(d.oc, 40) && opt(d, 'club', 40) && opt(d, 'pref', 10) && get(d, 'dev', '') === '' && typeof d.sns === 'boolean'
        && typeof d.local === 'boolean' && (d.local === true || now >= get(c, 'generalAt', GENERAL_MS_IN_RULES))
        && (now >= get(c, 'generalAt', GENERAL_MS_IN_RULES) || (room && b.conf < get(b, 'localCap', DEFAULT_LOCAL_CAP[d.pool])))
        && isS(d.mail, 120) && d.mail.toLowerCase() === d.mail && /^[^@ ]+@[^@ ]+[.][^@ ]+$/.test(d.mail)
        && (!who.signed || d.mail === auth.email)
        && typeof d.pin === 'string' && /^[0-9]{6}$/.test(d.pin)
        && (d.kind === 'team' ? teamOk : soloOk)
        && d.seq === b.seq + 1 && a.seq === d.seq && a.last === id && a.cap === b.cap
        && d.no === PREFIX[d.pool] + d.seq
        && (room ? (d.status === 'ok' && d.wno === 0 && a.conf === b.conf + 1 && a.wait === b.wait && a.wseq === b.wseq && same(get(a, 'q', []), bq))
          : (b.wait < get(b, 'waitCap', DEFAULT_WAIT_CAP[d.pool]) && d.status === 'wait' && d.wno === b.wseq + 1 && a.wseq === d.wno && a.wait === b.wait + 1 && a.conf === b.conf && same(get(a, 'q', []), bq.concat([id]))))
        && d.at === now
        && (A(P('pub/' + id)) || {}).no === d.no
        && mailKeys(A(P('mail/' + d.mail))).includes(id)
        && (d.kind === 'solo' || (A(P('name/' + d.div + '_' + d.nameKey)) || {}).key === id);
      if (!ok) return 'permission-denied';
    } else if (col === 'pub') {
      const e = A(P('ent/' + id)) || {};
      if (!isNew || !newEnt(id) || !Object.keys(d).every((k) => ['no', 'div', 'kind', 'status', 'wno', 'name', 'at'].includes(k))
        || d.no !== e.no || d.div !== e.div || d.kind !== e.kind || d.status !== e.status || d.wno !== e.wno || !(((Number(localStorage.getItem('t3_fake_rules_no')) || RULES_NO) >= 12 && get(d, 'name', '') === '') || d.name === (e.kind === 'team' ? e.name : '')) || d.at !== now) return 'permission-denied';
    } else if (col === 'mail' || col === 'name') {
      const e = A(P('ent/' + (d && d.key))) || {};
      if (col === 'mail' && !isNew) { /* 2件目から（ルールの mailAdd） */
        const b = G(w.path), k = mailKeys(b), n = Array.isArray(d.keys) ? d.keys : [], nk = n[k.length]; let pubNo = RULES_NO; try { pubNo = Number(localStorage.getItem('t3_fake_rules_no')) || RULES_NO; } catch (x) {}
        const bare = (o) => { const r = Object.assign({}, o); delete r.keys; return r; };
        if (pubNo < 10 || !same(bare(b), bare(d)) || k.length >= MAIL_MAX || !same(n, k.concat([nk])) || !newEnt(nk) || (A(P('ent/' + nk)) || {}).mail !== id) return 'permission-denied';
        continue;
      }
      if (!isNew || !Object.keys(d).every((k) => ['key', 'at'].includes(k)) || !newEnt(d.key)) return 'permission-denied';
      if (col === 'mail' && e.mail !== id) return 'permission-denied';
      if (col === 'name' && e.div + '_' + e.nameKey !== id) return 'permission-denied';
    } else return 'permission-denied';
  }
  return '';
}
function fakeCanRead(path, data, auth, staffList, docs) {
  const who = fakeAuth(auth, staffList);
  /* t3_fake_rules_no：公開済みのルールの版を模擬する（古い版のときは名簿も読めない＝2026-12の困りごと） */
  let pub = RULES_NO; try { const v = Number(localStorage.getItem('t3_fake_rules_no')); if (v) pub = v; } catch (e) {}
  if (path.startsWith('rulesVer/')) return who.staff && pub >= RULES_NO && Number(path.split('/')[1]) <= pub;
  if (pub < RULES_NO && path === 't3staff/list') return false;
  if (who.staff) return true;
  if (path === 't3staff/list') return false;
  const seg = path.split('/');
  if (seg[0] !== 't3') return false;
  const col = seg[2];
  if (col && col[0] === 'd') return fakeDayCanRead(path, docs);
  if (['conf', 'pools', 'pub', 'mail', 'name'].includes(col)) return true;
  if (col === 'ent') return who.signed && data && data.mail === auth.email;
  if (col === 'sec') { const box = seg[1], m = docs && docs['t3/' + box + '/mail/' + (auth && auth.email)]; return who.signed && mailKeys(m).some((k) => (docs['t3/' + box + '/pub/' + k] || {}).status === 'ok'); }
  return false;
}

/* ===== 保存先：Firebase =====
   開いた直後は firebase-app と firestore だけを読み込む。auth（ログイン）は要るときだけ読み込む（opts.auth か、loadAuth を呼んだとき）。
   auth をあとから読み込んでも、同じ app なので Firestore にログインの状態が渡る */
const FB_BASE = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
async function fireBackend(opts) {
  const [A, F] = await Promise.all([import(FB_BASE + 'firebase-app.js'), import(FB_BASE + 'firebase-firestore.js')]);
  /* エミュレーターでは、エミュレーター・練習データ入れ（seed）・ルールの試験と同じ demo-torikera3 を使う（本物のプロジェクト名のままだとデータの置き場がずれる） */
  const app = A.initializeApp(EMU ? Object.assign({}, firebaseConfig, { projectId: 'demo-torikera3' }) : firebaseConfig);
  /* App Check は Firestore より先に用意する。読み込めなくても止めない（強制にする前は、なくても読み書きできる） */
  if (APPCHECK_KEY && !EMU) {
    try { const C = await import(FB_BASE + 'firebase-app-check.js'); C.initializeAppCheck(app, { provider: new C.ReCaptchaEnterpriseProvider(APPCHECK_KEY), isTokenAutoRefreshEnabled: true }); } catch (e) {}
  }
  const db = F.initializeFirestore(app, { localCache: F.memoryLocalCache() });
  if (EMU) F.connectFirestoreEmulator(db, location.hostname, 8080);
  let U = null, auth = null, authP = null, authInit = false;
  const authSubs = new Set();
  function loadAuth() {
    if (!authP) {
      authP = import(FB_BASE + 'firebase-auth.js').then((m) => {
        U = m; auth = U.getAuth(app); auth.languageCode = 'ja';
        if (EMU) U.connectAuthEmulator(auth, 'http://' + location.hostname + ':9099', { disableWarnings: true });
        U.onAuthStateChanged(auth, () => { authInit = true; const u = api.user(); authSubs.forEach((f) => { try { f(u); } catch (e) {} }); });
        return auth;
      });
      authP.catch(() => { authP = null; });
    }
    return authP;
  }
  const conv = (o) => { const r = {}; Object.keys(o).forEach((k) => { r[k] = o[k] && o[k].__ts ? F.serverTimestamp() : o[k] && typeof o[k].__ms === 'number' ? F.Timestamp.fromMillis(o[k].__ms) : o[k]; }); return r; };
  const plain = (o) => { const r = {}; Object.keys(o || {}).forEach((k) => { const v = o[k]; r[k] = v && typeof v.toMillis === 'function' ? v.toMillis() : v; }); return r; };
  const one = (d) => (d.exists() ? Object.assign({ id: d.id }, plain(d.data({ serverTimestamps: 'estimate' }))) : null);
  const api = {
    kind: 'fire',
    loadAuth,
    authLoaded() { return !!auth; },
    async get(path) { return one(await F.getDocFromServer(F.doc(db, path))); },
    async list(col, field, val) {
      const q = field ? F.query(F.collection(db, col), F.where(field, '==', val)) : F.collection(db, col);
      return (await F.getDocsFromServer(q)).docs.map(one);
    },
    subDoc(path, cb, err) { return F.onSnapshot(F.doc(db, path), (d) => cb(one(d)), err || (() => {})); },
    /* 欄（field）が val の文書だけを受け取る（大会当日：自分の組・自分のトーナメント）。cb の2つ目は、サーバーで確かめた内容か */
    subWhere(col, field, val, cb, err) { return F.onSnapshot(F.query(F.collection(db, col), F.where(field, '==', val)), { includeMetadataChanges: true }, (s) => cb(s.docs.map(one), { cache: s.metadata.fromCache }), err || (() => {})); },
    /* meta：サーバーで確かめ終わったかどうか（fromCache・hasPendingWrites）の変化も受け取る（運営画面のまとめ作りだけで使う） */
    subCol(col, cb, err, meta) { return meta ? F.onSnapshot(F.collection(db, col), { includeMetadataChanges: true }, (s) => cb(s.docs.map(one), { cache: s.metadata.fromCache, pending: s.metadata.hasPendingWrites }), err || (() => {})) : F.onSnapshot(F.collection(db, col), (s) => cb(s.docs.map(one), {}), err || (() => {})); },
    /* 時刻の欄（field）が since 以降の文書だけを受け取る（まとめに入っていない分だけ読む） */
    subSince(col, field, since, cb, err) { return F.onSnapshot(F.query(F.collection(db, col), F.where(field, '>=', F.Timestamp.fromMillis(since))), { includeMetadataChanges: true }, (s) => { if (s.metadata.fromCache || s.metadata.hasPendingWrites) return; cb(s.docs.map(one)); }, err || (() => {})); },
    tx(fn) {
      return F.runTransaction(db, async (t) => {
        const T = {
          async get(path) { return one(await t.get(F.doc(db, path))); },
          set(path, data) { t.set(F.doc(db, path), conv(data)); },
          update(path, data) { t.update(F.doc(db, path), conv(data)); },
          delete(path) { t.delete(F.doc(db, path)); }
        };
        return fn(T);
      }, { maxAttempts: 8 });
    },
    batch(writes) {
      const b = F.writeBatch(db);
      writes.forEach((w) => { const r = F.doc(db, w.path); if (w.op === 'delete') b.delete(r); else if (w.op === 'update') b.update(r, conv(w.data)); else if (w.op === 'merge') b.set(r, conv(w.data), { merge: true }); else b.set(r, conv(w.data)); });
      return b.commit();
    },
    user() { const u = auth && auth.currentUser; return u ? { email: normMail(u.email), verified: !!u.emailVerified, uid: u.uid, provider: (u.providerData || []).some((p) => p.providerId === 'google.com') ? 'google.com' : 'emailLink' } : null; },
    /* auth を読み込むまでは「ログインなし」として1回だけ知らせる。読み込んだあとは、ログインの状態が変わるたびに知らせる */
    /* 読み込み済みで最初の知らせが済んでいたら、いまの状態をすぐ1回知らせる（運営画面は先に auth を読み込むため） */
    onAuth(cb) { authSubs.add(cb); if (!auth) setTimeout(() => { if (!auth) cb(null); }, 0); else if (authInit) setTimeout(() => cb(api.user()), 0); return () => authSubs.delete(cb); },
    /* ポップアップは押した直後に開かないと止められるので、auth を読み込み済みならすぐ開く（運営画面は最初に読み込む） */
    /* エミュレーターで localStorage に t3_emu_email があれば、画面の自動試験（emu/flow_test.js）用に、その偽アカウントでそのまま入る */
    googleLogin() { const go = () => { const em = EMU && localStorage.getItem('t3_emu_email'); if (em) return U.signInWithCredential(auth, U.GoogleAuthProvider.credential(JSON.stringify({ sub: 'emu-' + em, email: em, email_verified: true }))); const p = new U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return U.signInWithPopup(auth, p); }; return auth ? go() : loadAuth().then(go); },
    async logout() { if (auth) return U.signOut(auth); },
    async sendLink(email, url) { await loadAuth(); return U.sendSignInLinkToEmail(auth, email, { url, handleCodeInApp: true }); },
    /* メールのリンクかどうか。auth を読み込む前は、URLに oobCode があるかで見る（あれば auth を読み込んで確かめ直す） */
    isLink(url) { return auth ? U.isSignInWithEmailLink(auth, url) : looksLikeLink(url); },
    async finishLink(email, url) { await loadAuth(); return U.signInWithEmailLink(auth, email, url); }
  };
  if (opts && opts.auth) await loadAuth();
  return api;
}
function looksLikeLink(url) { return /[?&]oobCode=/.test(url); }

/* ===== 保存先：模擬サーバー（?fake=1。この端末のブラウザの中だけ。同じブラウザの別タブで2台の申し込みを試せる） ===== */
function fakeBackend() {
  const LS = 't3_fake_db';
  const load = () => { try { return JSON.parse(localStorage.getItem(LS)) || { docs: {}, n: 0 }; } catch (e) { return { docs: {}, n: 0 }; } };
  const save = (db) => { localStorage.setItem(LS, JSON.stringify(db)); };
  const subs = new Set();
  const lock = (fn) => (navigator.locks ? navigator.locks.request('t3_fake', fn) : fn());
  const fire = () => subs.forEach((f) => { try { f(); } catch (e) {} });
  window.addEventListener('storage', (e) => { if (e.key === LS) fire(); });
  const strip = (o) => (o ? JSON.parse(JSON.stringify(o)) : null);
  let me = null;
  try { me = JSON.parse(sessionStorage.getItem('t3_fake_auth')); } catch (e) {}
  const authSubs = new Set();
  const setMe = (u) => { me = u; try { sessionStorage.setItem('t3_fake_auth', JSON.stringify(u)); } catch (e) {} authSubs.forEach((f) => f(u)); };
  const staffList = () => ((load().docs['t3staff/list'] || {}).emails || []);
  const delay = () => new Promise((r) => setTimeout(r, Number(window.__FAKE_DELAY || 60)));
  const offline = () => { if (window.__FAKE_OFFLINE) { const e = new Error('offline'); e.code = 'unavailable'; throw e; } };
  /* 本物と同じく、文書がなくてもルールで読めるかを先に確かめる */
  const readOne = (db, path) => { const d = db.docs[path] || null; if (!fakeCanRead(path, d, me, staffList(), db.docs)) { const e = new Error('denied'); e.code = 'permission-denied'; throw e; } if (!d) return null; return Object.assign({ id: path.split('/').pop() }, strip(d)); };
  /* 本物の Firestore は「配列の直下の配列」を保存できない（invalid-argument）。模擬でも同じく断る */
  const nested = (v, inArr) => (Array.isArray(v) ? (inArr || v.some((x) => nested(x, true))) : v && typeof v === 'object' ? Object.values(v).some((x) => nested(x, false)) : false);
  async function commit(writes, reads) {
    await delay(); offline();
    if (writes.some((w) => w.data && nested(w.data, false))) { const e = new Error('Nested arrays are not supported'); e.code = 'invalid-argument'; throw e; }
    const res = await lock(async () => {
      const db = load(), before = db.docs, after = Object.assign({}, before), now = Date.now();
      for (const [p, v] of Object.entries(reads || {})) if ((before[p] ? JSON.stringify(before[p]) : '') !== v) return { code: 'aborted' };
      const fill = (o) => { const r = {}; Object.keys(o).forEach((k) => { r[k] = o[k] && o[k].__ts ? now : o[k] && typeof o[k].__ms === 'number' ? o[k].__ms : o[k]; }); return r; };
      for (const w of writes) {
        if (w.op === 'delete') delete after[w.path];
        else if (w.op === 'update') { if (!after[w.path]) return { code: 'not-found' }; after[w.path] = Object.assign({}, after[w.path], fill(w.data)); }
        else if (w.op === 'merge') after[w.path] = Object.assign({}, after[w.path] || {}, fill(w.data));
        else after[w.path] = fill(w.data);
      }
      const why = fakeRules(before, after, writes, me, now, staffList());
      if (why) { if (window.__FAKE_LOG) console.log('denied', JSON.stringify(writes.map((w) => w.path))); return { code: why }; }
      db.docs = after; db.n++; save(db); return { ok: true };
    });
    fire();
    if (!res.ok) { const e = new Error(res.code); e.code = res.code; throw e; }
    if (window.__FAKE_DROP_REPLY) { window.__FAKE_DROP_REPLY = false; const e = new Error('通信が切れました（試験）'); e.code = 'unavailable'; throw e; }
  }
  return {
    kind: 'fake',
    loadAuth() { window.__FAKE_AUTH_LOADED = true; return Promise.resolve(); },
    authLoaded() { return !!window.__FAKE_AUTH_LOADED; },
    async get(path) { await delay(); offline(); return readOne(load(), path); },
    async list(col, field, val) {
      await delay(); offline();
      /* 本番のルールと同じく、メール・チーム名の重複よけは一覧で読めない（だれでも get だけ） */
      if (/\/(mail|name)$/.test(col)) { const e = new Error('denied'); e.code = 'permission-denied'; throw e; }
      const db = load(), pre = col + '/';
      return Object.keys(db.docs).filter((p) => p.startsWith(pre) && !p.slice(pre.length).includes('/') && (!field || db.docs[p][field] === val)).map((p) => readOne(db, p));
    },
    subDoc(path, cb, err) { const f = () => { try { cb(readOne(load(), path)); } catch (e) { (err || (() => {}))(e); } }; subs.add(f); setTimeout(f, 30); return () => subs.delete(f); },
    subCol(col, cb, err) { const f = () => { this.list(col).then((rows) => cb(rows, {}), err || (() => {})); }; subs.add(f); setTimeout(f, 30); return () => subs.delete(f); },
    subWhere(col, field, val, cb, err) { const f = () => { if (window.__FAKE_OFFLINE) return; this.list(col, field, val).then((rows) => cb(rows, {}), err || (() => {})); }; subs.add(f); setTimeout(f, 30); return () => subs.delete(f); },
    subSince(col, field, since, cb, err) { const f = () => { this.list(col).then((rows) => cb(rows.filter((x) => x && typeof x[field] === 'number' && x[field] >= since)), err || (() => {})); }; subs.add(f); setTimeout(f, 30); return () => subs.delete(f); },
    async tx(fn) {
      for (let i = 0; i < 8; i++) {
        const reads = {}, writes = [];
        const T = {
          async get(path) { if (writes.length) { const e = new Error('Firestore transactions require all reads to be executed before all writes.'); e.code = 'invalid-argument'; throw e; } await delay(); offline(); const db = load(); reads[path] = db.docs[path] ? JSON.stringify(db.docs[path]) : ''; return readOne(db, path); },
          set(path, data) { writes.push({ op: 'set', path, data }); },
          update(path, data) { writes.push({ op: 'update', path, data }); },
          delete(path) { writes.push({ op: 'delete', path }); }
        };
        const out = await fn(T);
        try { await commit(writes, reads); return out; } catch (e) { if (e.code !== 'aborted') throw e; }
      }
      const e = new Error('混み合っています'); e.code = 'aborted'; throw e;
    },
    batch(writes) { return commit(writes, null); },
    user() { return me; },
    onAuth(cb) { authSubs.add(cb); setTimeout(() => cb(me), 0); return () => authSubs.delete(cb); },
    async googleLogin() { const em = normMail(window.prompt('練習用：運営のGoogleアカウント（メールアドレス）', window.__OWNER || 'owner@example.com') || ''); if (em) setMe({ email: em, verified: true, uid: 'fake-' + em, provider: 'google.com' }); },
    async logout() { setMe(null); },
    async sendLink(email, url) { await this.loadAuth(); await delay(); offline(); const h = url.indexOf('#'), base = h < 0 ? url : url.slice(0, h), hash = h < 0 ? '' : url.slice(h); localStorage.setItem('t3_fake_link', JSON.stringify({ email, url: base + (base.includes('?') ? '&' : '?') + 'oobCode=fake' + hash })); },
    isLink(url) { return /[?&]oobCode=/.test(url); },
    async finishLink(email, url) { await this.loadAuth(); const l = JSON.parse(localStorage.getItem('t3_fake_link') || '{}'); if (normMail(email) !== normMail(l.email)) { const e = new Error('mail'); e.code = 'auth/invalid-email'; throw e; } setMe({ email: normMail(email), verified: true, uid: 'fake-' + email, provider: 'emailLink' }); }
  };
}
/* __FAKE_BOOT：模擬サーバーで、保存先の読み込みが遅い場面を試す（ミリ秒） */
async function backend(opts) { if (FAKE && window.__FAKE_BOOT) await new Promise((r) => setTimeout(r, Number(window.__FAKE_BOOT))); return FAKE ? fakeBackend() : fireBackend(opts); }

/* ===== 明るい画面・暗い画面の切り替え（この端末で覚える） ===== */
function initTheme() {
  let t = ''; try { t = localStorage.getItem('t3_theme') || ''; } catch (e) {}
  const apply = () => { document.documentElement.dataset.theme = t || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); const b = $('themeBtn'); if (b) { const dk = document.documentElement.dataset.theme === 'dark'; b.textContent = dk ? '明るい画面' : '暗い画面'; b.setAttribute('aria-pressed', dk ? 'true' : 'false'); } };
  apply();
  /* 文字の大きさ：押すたびに 標準 → 大きめ → 特大。この端末で覚え、エントリー・当日・運営で同じ大きさにする */
  const fb = $('fsBtn'); let fs = 0; try { fs = Number(localStorage.getItem('t3_fs')) || 0; } catch (e) {}
  const applyFs = () => { if (fs) document.documentElement.dataset.fs = fs; else delete document.documentElement.dataset.fs; if (fb) { fb.textContent = '文字 ' + ['標準', '大きめ', '特大'][fs]; fb.setAttribute('aria-label', '文字の大きさ：' + ['標準', '大きめ', '特大'][fs]); } };
  applyFs();
  if (fb) fb.onclick = () => { fs = (fs + 1) % 3; try { localStorage.setItem('t3_fs', String(fs)); } catch (e) {} applyFs(); };
  const b = $('themeBtn');
  if (b) b.onclick = () => { t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('t3_theme', t); } catch (e) {} apply(); };
}

/* ===== サーバーの時刻に合わせる =====
   受付中かどうかの表示・カウントダウン・断られたあとの開始前／締切後の判断は、スマホの時計ではなくこの時刻で行う。
   同じサイトへの通信の返事の Date ヘッダー（秒まで）から、スマホの時計とのずれを求めて覚える。読めなければずれ0のまま */
let CLOCK_SKEW = 0;
/* __FAKE_SKEW：模擬サーバーで、補正した時刻がずれている場面を試す（ミリ秒。プラスなら進んでいる） */
function serverNow() { return Date.now() + CLOCK_SKEW + (FAKE ? Number(window.__FAKE_SKEW || 0) : 0); }
function learnSkew(r, t0, t1) {
  try {
    const d = r && r.headers && r.headers.get('Date'), s = d ? Date.parse(d) : NaN;
    if (!isNaN(s)) { CLOCK_SKEW = s + 500 - Math.round((t0 + t1) / 2); skewOk = true; } // Date は秒で切り捨てなので0.5秒足す。行きと帰りの真ん中の時刻と比べる
  } catch (e) {}
}
let skewOk = false; // サーバーの時刻を一度でも受け取れたか
/* 開いたときの時刻合わせは、版の確認（version.json）と1回の通信で済ませる。取れなかったときだけ、ページの HEAD で時刻だけ合わせる */
function syncClock() {
  if (location.protocol === 'file:' && !window.__VER_URL) return Promise.resolve();
  return checkVersion(false, verIdle).then(() => {
    if (skewOk) return; // 版の確認で時刻も合わせられた
    const t0 = Date.now();
    return fetch((window.__VER_URL || location.pathname) + '?t=' + t0, { method: 'HEAD', cache: 'no-store' }).then((r) => learnSkew(r, t0, Date.now()), () => {});
  });
}

/* ===== 新しい版への自動切り替え（開いたとき・画面に戻ったとき・5分ごと・「最新にする」） ===== */
let verBusy = false, verAt = 0, verIdle = null;
/* 返り値：版のファイルを受け取れたら true。画面に戻るたびの確認は、前に受け取ってから1分以内なら省く（「最新にする」はいつでも確かめる） */
function checkVersion(force, idle) {
  if (verBusy || (location.protocol === 'file:' && !window.__VER_URL)) return Promise.resolve(false);
  if (!force && Date.now() - verAt < 60000) return Promise.resolve(true);
  verBusy = true;
  const t0 = Date.now();
  /* 版は小さなファイル（version.json、20バイトほど）で確かめる。ページ全体（100KB）を取り直さない */
  return fetch(window.__VER_URL ? window.__VER_URL + '?v=' + t0 : 'version.json?v=' + t0, { cache: 'no-store' }).then((r) => { learnSkew(r, t0, Date.now()); return r.ok ? r.text() : ''; }).then((t) => {
    verBusy = false;
    if (!t) { if (force) toast('新しい版を確かめられませんでした。電波を確かめてください', true); return false; }
    let jv = ''; try { jv = JSON.parse(t).v || ''; } catch (e) {}
    const m = jv ? [jv, jv] : t.match(/const VER = '([^']+)'/);
    if (m && /^\d{4}\./.test(m[1])) verAt = Date.now(); // 1分の省略は、有効な版を受け取れたときから
    if (m && m[1] !== VER && /^\d{4}\./.test(m[1])) {
      let tried = ''; try { tried = sessionStorage.getItem('t3_ver') || ''; } catch (e) {}
      if (m[1] === tried && !force) return true;
      /* 切り替えの予告から実際に移るまでの間に申し込みを送り始めたら、移らずに待ち直す（送信中にページを移らない） */
      const go = () => { toast('新しい版（' + m[1] + '）に切り替えます'); setTimeout(() => { if (idle && !idle()) { setTimeout(wait, 5000); return; } try { sessionStorage.setItem('t3_ver', m[1]); } catch (e) {} const q = new URLSearchParams(location.search); q.set('v', m[1]); location.replace(location.pathname + '?' + q.toString() + location.hash); }, 1200); };
      const wait = () => { if (!idle || idle()) go(); else setTimeout(wait, 5000); };
      wait();
    } else if (force) { if (m && m[1] === VER) toast('いまの版（' + VER + '）が最新です'); else toast('新しい版を確かめられませんでした', true); }
    return true;
  }, () => { verBusy = false; if (force) toast('新しい版を確かめられませんでした。電波を確かめてください', true); return false; });
}
function initVersion(idle) {
  verIdle = idle;
  setTimeout(() => checkVersion(false, idle), 4000); // 開いたときにもう確かめていれば（1分以内）省く
  setInterval(() => { if (document.visibilityState === 'visible') checkVersion(false, idle); }, 300000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkVersion(false, idle); });
  document.querySelectorAll('[data-vercheck]').forEach((b) => { b.onclick = () => checkVersion(true, idle); });
}

/* ===== 申し込み（参加者の申し込みと、運営の代理登録で同じ処理を使う） =====
   部門の枠の数え直しと申し込みの登録を1回のまとめ書き（トランザクション）で行う。
   同じ key の送り直しは、最初の受付をそのまま返す */
/* 同時の申し込みがぶつかったときの送り直し。
   本物のFirestoreは、ぶつかると「やり直し（aborted）」ではなく「権限なし（permission-denied）」で断ることがある
   （2026-11-30 最後の1枠に2台で申し込んだ試験）。権限なしのときは枠を読み直し、送る前に読んだ枠から進んでいれば
   ぶつかっただけとみなして送り直す。変わっていなければ本当のルール違反なので、すぐ止める。
   送り直しは最初に送ってから90秒まで（回数では区切らない）。待つ時間は回ごとに伸ばし、ばらつきを入れる（受付開始の朝6時に何十人も同時に申し込むため）。
   上限まで行ったら contended で返し、画面は「送信の結果を確認できていません／いま確かめる」に入る */
const POOL_KEYS = ['cap', 'seq', 'conf', 'wait', 'wseq', 'last'];
const poolSig = (p) => (p ? POOL_KEYS.map((k) => String(p[k])).join('|') : '');
/* onRetry(n)：ぶつかって送り直すたびに呼ぶ（n は何回目の送り直しか。画面に出す） */
/* 送り直しは回数ではなく「最初に送ってから90秒まで」（受付開始の朝に50人ほどが一度に来ても、上限に届く人を出さない） */
const RETRY_MS = 90000;
const OPEN_GRACE_MS = 30000; // 受付開始の前後30秒は、断られても「開始前」で止めずに送り直す
/* 受付開始・一般受付の開始を待って送り直したあと、開始を過ぎても同じように断られるときは、この回数で送り直しをやめて理由を出す
   （開始のあとに断られる理由は、時計の小さなずれか、条件と関係ない理由。ずれなら1〜2回で通る） */
const AFTER_START_TRIES = 2;
/* 開始の直後は、補正した時刻が少し進んでいるだけで、サーバーではまだ開始前のことがある。開始からこの時間がたつまでは数えずに待って送り直す */
const AFTER_START_SETTLE_MS = 3000;
async function submitEntry(B, form, key, byStaff, onRetry) {
  const pool = form.div + '_' + form.kind, t0 = Date.now();
  const afterStart = {};
  /* 受付開始・一般受付の開始の前後30秒に断られたとき：開始前なら開始を待つ。
     開始から3秒（補正した時刻）までは、数えずに少し待って送り直す。
     それより後は（開始の時刻ごとに）AFTER_START_TRIES 回まで送り直し、それでも断られたら e を返す。
     ぶつかっただけの送り直し（aborted、枠が動いていた）は、ここを通らないので数えない */
  const startWait = (at, e) => {
    const left0 = at - serverNow();
    if (left0 > 0) return left0;
    if (-left0 < AFTER_START_SETTLE_MS) return 1; // 1：開始の待ちと同じく 0.3〜1秒待つ
    afterStart[at] = (afterStart[at] || 0) + 1;
    if (afterStart[at] > AFTER_START_TRIES) throw e;
    return 0;
  };
  for (let i = 0; ; i++) {
    const seen = {};
    let untilOpen = 0;
    try { return await submitOnce(B, form, key, byStaff, seen); } catch (e) {
      const c = (e && e.code) || '';
      let clash = c === 'aborted';
      /* 先行の上限に届いていた：送り直さない。ただし一般受付の開始まで30秒以内なら、開始を待って送り直す */
      if (c === 'local-full') {
        if (e.gen - serverNow() > OPEN_GRACE_MS) throw e;
        clash = true; untilOpen = startWait(e.gen, e);
      }
      if (c === 'permission-denied' || c === 'failed-precondition') {
        /* まず枠を読み直す。前に読んだ枠から進んでいれば、ぶつかっただけなので受付設定は見ずに送り直す
           （受付開始の6:00ちょうどは大勢がぶつかる。スマホの時計が遅れていても「開始前」で止めない） */
        if (seen.sig) {
          // 読み直しが通信切れなら、その通信エラーを画面へ返して受付キーを残す。
          const current = await B.get(ROOT + '/pools/' + pool);
          clash = !!current && poolSig(current) !== seen.sig;
        }
        /* 枠が変わっていないときだけ、受付設定を読んで止まった理由を出す。どれでもなければルール違反として止める。
           時刻はサーバーに合わせた時刻（serverNow）。受付開始の前後30秒は、時計の小さなずれで断られただけかもしれないので止めない */
        if (!clash && !byStaff) {
          const conf = await B.get(ROOT + '/conf/entry');
          const now = serverNow();
          if (conf && BOX !== 'test') {
            if (conf.stopped) throw Object.assign(new Error(), { code: 'entry-stopped' });
            if (conf.closeAt && now >= conf.closeAt) throw Object.assign(new Error(), { code: 'entry-closed' });
            if (Math.abs(now - conf.openAt) <= OPEN_GRACE_MS) { clash = true; untilOpen = startWait(conf.openAt, e); }
            else if (now < conf.openAt) throw Object.assign(new Error(), { code: 'entry-before' });
          }
          /* 県民の条件にチェックがないとき・先行の上限に届いているときは、一般受付の開始も受付開始と同じ扱い（前後30秒は止めずに、開始後に送り直す） */
          if (conf && !clash) {
            const gen = generalOf(conf);
            const full = localFull(await B.get(ROOT + '/pools/' + pool), pool);
            if ((!form.local || full) && Math.abs(now - gen) <= OPEN_GRACE_MS) { clash = true; untilOpen = startWait(gen, e); }
            else if (now < gen && !form.local) throw Object.assign(new Error(), { code: 'entry-local' });
            else if (now < gen && full) throw Object.assign(new Error(), { code: 'local-full', gen });
          }
        }
      }
      /* 2件目を許すルール（版10）がまだ公開されていないとき */
      if (!clash && c === 'permission-denied' && seen.mail2) throw Object.assign(new Error(), { code: 'dup-mail' });
      if (!clash) throw e;
      /* 90秒たったら止める（画面は「確認できていません」へ）。最後の待ちは90秒ちょうどまでに縮めて、もう1回送る */
      const left = RETRY_MS - (Date.now() - t0);
      if (left <= 0) { const x = new Error('混み合っています'); x.code = 'contended'; throw x; }
      const base = Math.min(1500, 200 * Math.pow(1.5, i));
      const upper = Math.min(2000, base * 2);
      /* 開始前に断られたときは、開始時刻を過ぎるまで待ってから送り直す（少しばらつかせる） */
      const wait = Math.min(left, untilOpen ? untilOpen + 300 + Math.random() * 700 : base + Math.random() * (upper - base));
      if (onRetry) { try { onRetry(i + 1); } catch (x) {} }
      await new Promise((r) => setTimeout(r, wait));
    }
  }
}
async function submitOnce(B, form, key, byStaff, seen) {
  const pool = form.div + '_' + form.kind;
  const mail = normMail(form.mail);
  return B.tx(async (t) => {
    const prev = await t.get(ROOT + '/pub/' + key);
    if (prev) return { again: true, no: prev.no, status: prev.status, wno: prev.wno, div: prev.div, kind: prev.kind };
    const p = await t.get(ROOT + '/pools/' + pool);
    if (!p) { const e = new Error('nopool'); e.code = 'nopool'; throw e; }
    if (seen) seen.sig = poolSig(p);
    let oldRules = false;
    /* 先行受付中（一般受付の前）は、確定が先行の上限に届いていたら申し込まない（キャンセル待ちにも入れない）。運営の代理登録は対象外 */
    if (!byStaff) {
      const conf = await t.get(ROOT + '/conf/entry');
      oldRules = !(conf && conf.rules >= 12);
      const gen = generalOf(conf);
      if (serverNow() < gen && localFull(p, pool)) { const e = new Error('local-full'); e.code = 'local-full'; e.gen = gen; throw e; }
    }
    const m = await t.get(ROOT + '/mail/' + mail);
    const mk = mailKeys(m);
    if (seen) seen.mail2 = mk.length > 0;
    if (mk.length >= MAIL_MAX) { const e = new Error('mail'); e.code = 'mail-full'; throw e; }
    /* 同じアドレスの2件目から：うっかりの二重の申し込みで枠を取らないよう、別の申し込みだと確かめてから（form.again） */
    if (mk.length && !byStaff && !form.again) { const e = new Error('mail'); e.code = 'mail-again'; throw e; }
    const nk = form.kind === 'team' ? nameKey(form.name) : '';
    if (nk) { const n = await t.get(ROOT + '/name/' + form.div + '_' + nk); if (n) { const e = new Error('name'); e.code = 'dup-name'; throw e; } }
    const room = p.conf < p.cap && p.wait === 0;
    if (!byStaff && waitFull(p, pool)) { const e = new Error('wait-full'); e.code = 'wait-full'; throw e; }
    const seq = p.seq + 1, no = PREFIX[pool] + seq, wno = room ? 0 : p.wseq + 1, status = room ? 'ok' : 'wait';
    const d = { key, pool, div: form.div, kind: form.kind, no, seq, status, wno, rep: form.rep, phone: form.phone, mail, oc: form.oc, club: form.club || '', pref: form.pref || '', sns: !!form.sns, local: !!form.local, pin: /^[0-9]{6}$/.test(form.pin || '') ? form.pin : randPin(), at: TS, dev: byStaff ? 'staff' : '' };
    if (form.kind === 'team') Object.assign(d, { name: form.name, kana: form.kana, nameKey: nk, m1: form.m1, m2: form.m2, m3: form.m3, m4: form.m4 || '' });
    else d.with = form.with || '';
    const q = Array.isArray(p.q) ? p.q : [];
    t.update(ROOT + '/pools/' + pool, room ? { seq, conf: p.conf + 1, last: key, q } : { seq, wait: p.wait + 1, wseq: wno, last: key, q: q.concat([key]) });
    t.set(ROOT + '/ent/' + key, d);
    /* pub はだれでも読める。チーム名は書かない（ルールの版12が公開される前だけは、前のルールが求めるので書く。運営画面が消す） */
    t.set(ROOT + '/pub/' + key, { no, div: form.div, kind: form.kind, status, wno, name: oldRules && form.kind === 'team' ? form.name : '', at: TS });
    if (mk.length) t.update(ROOT + '/mail/' + mail, { keys: mk.concat([key]) }); else t.set(ROOT + '/mail/' + mail, { key, at: TS });
    if (nk) t.set(ROOT + '/name/' + form.div + '_' + nk, { key, at: TS });
    return { no, status, wno, div: form.div, kind: form.kind };
  });
}
/* ===== 個人チームと、本人の申し込み（ent の team）をそろえる =====
   正は dstaff/solo。本人が「申し込みの確認」で見る ent.team はその写し。
   全員が参加確定のチームだけに書く。1人でも取り消したら、残りの人からも消す（前のPINは取り消した人も知っているので、組み直して新しいPINにする）。名前の直し・取り消し・前の版で組んだチームも、ここでそろう */
function soloCopy(teams, es, key) {
  const x = teams.find((y) => y.members.includes(key));
  return x && x.members.every((m) => es[m] && es[m].status === 'ok') ? { id: x.id, name: x.name, pin: x.pin, mem: x.members.map((m) => es[m].rep) } : null;
}
const teamSig = (x) => (x ? JSON.stringify([x.id, x.name, x.pin, x.mem]) : '');
/* t の中で、読み取りを済ませてから書く。teams：新しいチーム、old：前のチーム */
async function soloWrite(t, teams, old, before) {
  const keys = [...new Set(old.concat(teams).flatMap((x) => x.members))], es = {};
  (await Promise.all(keys.map((k) => t.get(ROOT + '/ent/' + k)))).forEach((e, i) => { es[keys[i]] = e; });
  if (before) before(es);
  keys.forEach((k) => { if (!es[k]) return; const c = soloCopy(teams, es, k); if (teamSig(c) !== teamSig(es[k].team)) t.update(ROOT + '/ent/' + k, { team: c }); });
}
async function soloFix(B) { return B.tx(async (t) => { const L = ((await t.get(ROOT + '/dstaff/solo')) || {}).teams || []; if (L.length) await soloWrite(t, L, []); }); }
/* ===== 請求（当日の運営の「請求」と、個人情報を消す前の未払いの確認で使う） ===== */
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
/* 招待のチームには、どの請求も出さない（中止のときに割るチームの数には入れるので、ほかのチームの額は変わらない） */
function billRows(ents, bill, conf, teams, solo, recv) {
  const rows = [], stop = (bill && bill.stop) || {}, ok = ents.filter((e) => e.status === 'ok');
  if (stop.on) {
    const nTeam = ok.filter((e) => e.kind === 'team').length + ok.filter((e) => e.kind === 'solo').length / 3, per = nTeam ? Math.ceil((stop.total || 0) / nTeam) : 0;
    ok.filter((e) => !e.inv).forEach((e) => rows.push({ e, kind: '天候で中止', amt: e.kind === 'team' ? per : Math.ceil(per / 3) }));
  }
  ents.filter((e) => e.status === 'cancel').forEach((e) => { const f = cancelFee(e); if (f) rows.push({ e, kind: 'キャンセル料（' + fmtDT(e.cancelAt) + '取り消し）', amt: f }); });
  if (conf && conf.phase === 'done' && teams) ok.filter((e) => !e.inv).forEach((e) => { const tid = e.kind === 'team' ? e.key : (solo.find((t) => t.members.includes(e.key)) || {}).id; if (tid && !(recv || {})[tid]) rows.push({ e, kind: '無断欠場', amt: FEE[e.kind] }); });
  return rows;
}
/* ===== 運営の連絡先（受付の設定 conf/entry の contact。だれでも見られる）=====
   メール・https のリンク・@インスタのアカウント のどれか。空なら '' */
function contactLink(c) {
  const v = String((c && c.contact) || '').trim();
  if (/^https:/i.test(v)) {
    let u; try { u = new URL(v); } catch (e) { return ''; }
    if (u.protocol !== 'https:' || !/\.[a-z]{2,}$/i.test(u.hostname) || u.username || u.password || /[\s"'<>]/.test(v)) return '';
    return `<a href="${esc(u.href)}" target="_blank" rel="noopener">${esc(v.replace(/^https:\/\/(www\.)?/i, '').replace(/\/$/, ''))}</a>`;
  }
  if (/^[^@\s:\/]+@[^@\s:\/]+\.[^@\s:\/]+$/.test(v)) return `<a href="mailto:${encodeURIComponent(v)}">${esc(v)}</a>`;
  if (/^@[\w.]{1,30}$/.test(v)) return `<a href="https://www.instagram.com/${esc(v.slice(1))}/" target="_blank" rel="noopener">Instagram ${esc(v)}</a>`;
  return '';
}
/* ===== 案内メールの窓（運営画面で共通）=====
   中身の入ったメールは、運営のメールアプリから送る（Firebase が送れるのは、文面を変えられない確認のリンクだけ）。
   o = { to:[…], bcc（true なら宛先を BCC に）, subject, body, sentLabel, onSent, valid }
   valid：窓を開いたあとに、宛先や中身が変わっていないか。変わっていたら、開く・コピー・済みのどれもさせない */
function mailHref(o) {
  const to = o.to.map(encodeURIComponent).join(','), e = (s) => encodeURIComponent(s.replace(/\r?\n/g, '\r\n'));
  return 'mailto:' + (o.bcc ? '' : to) + '?' + (o.bcc ? 'bcc=' + to + '&' : '') + 'subject=' + e(o.subject) + '&body=' + e(o.body);
}
function mailSheet(S, close, o) {
  const ok = () => { if (!o.valid || o.valid()) return true; toast('窓を開いている間に、申し込みの内容が変わりました。もう一度開き直してください', true); close(); return false; };
  const cp = (id, l) => `<button type="button" class="btn sub mcp" data-mcp="${id}">${l}をコピー</button>`;
  S.innerHTML = `<h2>${esc(o.title)}</h2>${o.head || ''}
    <p class="mto"><b>宛先${o.bcc ? '（BCC）' : ''}</b><br>${o.to.map(esc).join('<br>')}</p>
    <p class="msj"><b>件名</b><br>${esc(o.subject)}</p><div class="mbody">${esc(o.body)}</div>
    <a class="btn main wide" id="mOpen" href="${esc(mailHref(o))}">メールアプリで開く</a>
    <p class="note">宛先・件名・本文が入った状態で開きます。宛先を確かめてから、メールアプリで送信してください。</p>
    <details><summary>開かないとき（コピーして送る）</summary><div class="row">${cp('to', '宛先')}${cp('subject', '件名')}${cp('body', '本文')}</div></details>
    <div class="row"><button type="button" class="btn sub" id="mNo">閉じる</button><button type="button" class="btn main" id="mSent">${esc(o.sentLabel || '送った（済みにする）')}</button></div>`;
  S.querySelectorAll('[data-mcp]').forEach((b) => { b.onclick = () => {
    if (!ok()) return;
    const v = b.dataset.mcp === 'to' ? o.to.join(', ') : o[b.dataset.mcp];
    const ng = () => toast('コピーできませんでした。長押しで選んでください', true);
    if (navigator.clipboard) navigator.clipboard.writeText(v).then(() => toast('コピーしました'), ng); else ng();
  }; });
  S.querySelector('#mOpen').onclick = (ev) => { if (!ok()) ev.preventDefault(); };
  S.querySelector('#mNo').onclick = close;
  S.querySelector('#mSent').onclick = async (ev) => { if (!ok()) return; ev.target.disabled = true; try { if (await o.onSent() !== false) close(); else ev.target.disabled = false; } catch (e) { ev.target.disabled = false; toast(e && /[ぁ-ん]/.test(e.message || '') ? e.message : '保存できませんでした。もう一度押してください', true); } };
}
/* キャンセル待ちの何番目か（同じ部門・同じ種類で、まだ待っている人の中の順番） */
function waitRank(pubs, me) {
  return pubs.filter((x) => x.div === me.div && x.kind === me.kind && x.status === 'wait' && x.wno <= me.wno).length;
}
function errText(e) {
  const c = (e && e.code) || '';
  if (c === 'entry-stopped') return '現在、申し込みの受付を停止中です';
  if (c === 'entry-before') return 'まだ受付開始前です';
  if (c === 'local-full') return '先行受付の枠は埋まりました。' + fmtDTm(e.gen || DEFAULT_GENERAL) + 'からの一般受付で申し込めます';
  if (c === 'wait-full') return 'この部門は、枠もキャンセル待ちもいっぱいになったため、いまは受け付けられません。空きが出ると、また申し込めるようになります';
  if (c === 'entry-local') return 'いまは徳島県民の先行受付中です。徳島県民の条件にチェックがないと申し込めません。県外の方は、一般受付が始まってから申し込めます';
  if (c === 'entry-closed') return '申し込みの受付は締め切りました';
  if (c === 'dup-mail') return '同じメールアドレスの2件目を受け付けられませんでした。少し待ってからもう一度送るか、別のメールアドレスで申し込んでください';
  if (c === 'mail-full') return '1つのメールアドレスで申し込めるのは' + MAIL_MAX + '件までです。別のメールアドレスを入れてください';
  if (c === 'dup-name') return '同じチーム名の申し込みがすでにあります。チーム名を少し変えてください';
  if (c === 'permission-denied') return '受け付けられませんでした。受付の時間外か、入力の形が違います。画面を開き直してから、もう一度お試しください';
  if (c === 'nopool') return BOX === 'test' ? '練習の準備ができていません。エントリーの運営画面を「練習」に切り替えて「受付の準備をする」を押してください' : '受付の準備ができていません。運営にお知らせください';
  if (c === 'contended' || c === 'unavailable' || c === 'deadline-exceeded' || /network|offline|fetch/i.test((e && e.message) || '')) return 'NET';
  return '受け付けられませんでした（' + (c || (e && e.message) || '') + '）。もう一度お試しください';
}
