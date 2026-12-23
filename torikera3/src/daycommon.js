/* ===== 大会当日：参加者の画面と運営画面で使う共通の部品 ===== */
const DROOT = ROOT; // t3/live か t3/test
const DAY_LIVE = Date.parse('2027-03-27T00:00:00+09:00'); // 大会当日の0時（日本時間）
const SHORT = { ex: 'エキスパート', bg: 'ビギナー' };
/* ミニゲームのルール（運営画面の「お知らせ・ミニゲーム」で書き換えられる。空のときはこの文） */
const MINI_RULE = {
  m1: '3.5m先の自分のスキットルに向けて、モルック棒を1回投げます。スキットルから10cm以内に止まれば通過、スキットルを倒したら負け。通過するたびに1mずつ遠くなり、いちばん遠くまで残った人が王です。',
  m2: 'モルック棒をカゴに投げ入れます。1回に2投まで投げられ、入れば勝ち残り。クリアするたびにカゴの位置が変わり、最後まで残った人が王です。',
  m3: '集合のときに発表します。'
};
/* ミニゲームのはじめの予定（要項の時刻）。当日の準備をするまでは、時間割にもこれを出す */
const MINI0 = [{ id: 'm1', name: 'ドローショット王', at: '13:55', place: '29・30番コート', st: 'wait' }, { id: 'm2', name: '籠棒王', at: '14:40', place: '29・30番コート', st: 'wait' }, { id: 'm3', name: 'シークレットゲーム', at: '15:20', place: '29〜42番コート', st: 'wait' }];
const MINI_JOIN = '自分の試合が全部終わった人が参加できます（エキスパートもビギナーも）。';
const MINI_WHO = MINI_JOIN + '回を追うごとに、参加できる人が増えます。時間どおりに、現地で進めます。王には小さな賞品があります。';
const miniRule = (g) => String(g.rule || MINI_RULE[g.id] || '').trim();
const T = { teams: [], byId: {} };
/* 組の呼び名。ビギナーは組なし（ENG.ALL）なので「全チーム」 */
const gl = (g) => (g === ENG.ALL ? '全チーム' : (g || '') + '組');
const gShow = (g) => !!g && g !== ENG.ALL; // 「A組」のように出すか
function setTeams(rows) { T.teams = rows || []; T.byId = {}; T.teams.forEach((t) => { T.byId[t.id] = t; }); }
const tn = (id) => (id === 'staff' ? '本部' : T.byId[id] ? T.byId[id].name : id ? '（不明のチーム）' : '未定');
/* 大会の日の0時。練習（box=test）は運営が決めた日（day）。なければ今日 */
function dayStartOf(conf) { if (conf && conf.day) return conf.day; if (BOX === 'live') return DAY_LIVE; const t = jst(Date.now()); return Date.parse(t.y + '-' + String(t.mo).padStart(2, '0') + '-' + String(t.d).padStart(2, '0') + 'T00:00:00+09:00'); }
function slotsOf(div, conf) { return ENG.times(div, (conf && conf.sch) || {}, dayStartOf(conf)); }
function slotOfKey(div, key, conf) { return slotsOf(div, conf).find((s) => s.key === key) || null; }
const msOf = (conf, min) => dayStartOf(conf) + min * 60000;
/* 試合の呼び名：「予選 第3試合」「準々決勝」「下位 1回戦」 */
function mName(m) {
  if (m.st === 'pre') return '予選 ' + (m.div === 'ex' ? '第' + m.rnd + '試合' : '第' + m.rnd + '回');
  return m.name || '';
}
function mWhen(m, conf) { const s = slotOfKey(m.div, m.slot, conf); return s ? ENG.hm(s.start) + '〜' + ENG.hm(s.end) : ''; }
/* 結果の短い文：「2-0（100-63）」 */
function scoreText(m) {
  const oc = ENG.outcome(m);
  if (m.none) return '試合なし';
  if (!oc.ok) return '';
  return oc.wins.join('-') + '（' + oc.pts.join('-') + '点）';
}
/* 保存の形：Firestore は「配列の直下の配列」を保存できないので、セットは { p:[得点…], d:[失格…] } の並びで保存する。
   画面と計算では s:[[得点…]…]・dq:[[…]…] の形で扱い、読み書きのところで変える */
function encRes(r) {
  if (!r) return r;
  const o = Object.assign({}, r);
  o.s = (r.s || []).map((x, i) => { const d = (r.dq || [])[i]; return d && d.length ? { p: x, d } : { p: x }; });
  delete o.dq;
  return o;
}
function decRes(r) {
  if (!r || !Array.isArray(r.s) || !r.s.length || Array.isArray(r.s[0])) return r;
  const o = Object.assign({}, r);
  o.s = r.s.map((x) => (x && Array.isArray(x.p) ? x.p : []));
  const dq = r.s.map((x) => (x && Array.isArray(x.d) ? x.d : []));
  delete o.dq; if (dq.some((d) => d.length)) o.dq = dq;
  return o;
}
function decM(m) { if (m && m.res) m.res = decRes(m.res); return m; }
function resEqual(a, b) {
  if (!a || !b) return false;
  const pick = (r) => JSON.stringify([r.s, r.dq || [], !!r.p, !!r.end]);
  return pick(a) === pick(b);
}
/* 時間の状況：いまの枠と次の枠 */
function nowSlots(div, conf, now) {
  /* 本戦に進んだら（予選が時刻表より早く終わったときも）、予選の回は「いま・次」に出さない */
  const st = ((conf && conf[div]) || {}).stage, afterPre = st === 'main' || st === 'done';
  const L = slotsOf(div, conf).filter((s) => !(afterPre && /^p\d$/.test(s.key))), d0 = dayStartOf(conf), m = (now - d0) / 60000;
  const cur = L.find((s) => m >= s.start && m < s.end && !s.ended) || null;
  const next = L.find((s) => s.start > m && !s.started) || null;
  return { cur, next, m };
}
function leftText(min) { min = Math.ceil(min); if (min <= 0) return 'まもなく'; if (min < 60) return 'あと' + min + '分'; return 'あと' + Math.floor(min / 60) + '時間' + (min % 60 ? (min % 60) + '分' : ''); }

/* ===== 得点を入れる表（参加者と運営で同じ） =====
   1セット1行、列の見出しがチーム名。失格はセットごとにチェック。本戦はセットを足せる・時間切れで途中を選べる */
const jibun = (t, me) => (me && t === me ? '<i class="jb-me">自分</i>' : '');
function gridHTML(m, res, staff, me) {
  const f = ENG.FMT[m.fmt] || ENG.FMT.pre, n = m.teams.length;
  const sets = res && res.s ? res.s.length : (m.fmt === 'pre' || m.fmt === 'f2' || m.fmt === 't3f2' ? 2 : f.first);
  const rows = [];
  for (let i = 0; i < Math.max(sets, 1); i++) rows.push(setRow(m, i, res));
  return `<div class="grid" data-n="${n}"><div class="gh"><span>セット</span>${m.teams.map((t) => `<span>${jibun(t, me)}${esc(tn(t))}</span>`).join('')}</div><div class="gb">${rows.join('')}</div></div>
    ${m.fmt !== 'pre' ? `<div class="row"><button type="button" class="btn sub" data-add>セットを1つ足す</button><button type="button" class="btn sub" data-del>最後のセットを消す</button></div>` : ''}
    ${f.first ? `<label class="ck"><input type="checkbox" data-partial ${res && res.p ? 'checked' : ''}> 時間切れ：最後のセットは途中で終わった</label><label class="ck"><input type="checkbox" data-end ${res && res.end ? 'checked' : ''}> 時間切れ：セットとセットの間で終わった</label>` : ''}
    ${m.fmt === 'pre' ? '<p class="note">時間切れで2セット目に入れなかったときは、2セット目を0と0にします。</p>' : ''}
    ${staff ? '' : '<p class="note">3回続けてミスして失格したチームは「失格」を押してください（そのセットは0点。1対1なら相手は50点になります）。</p>'}`;
}
function setRow(m, i, res) {
  const s = res && res.s && res.s[i], dq = (res && res.dq && res.dq[i]) || [];
  return `<div class="gr" data-i="${i}"><span class="gi">${i + 1}</span>${m.teams.map((t, k) => `<span class="gc"><input inputmode="numeric" pattern="[0-9]*" maxlength="2" aria-label="${i + 1}セット目 ${esc(tn(t))} の得点" value="${s ? s[k] : ''}" data-k="${k}"><label class="dq"><input type="checkbox" data-dq="${k}" ${dq.includes(k) ? 'checked' : ''}>失格</label></span>`).join('')}</div>`;
}
function wireGrid(box, m) {
  const gb = box.querySelector('.gb');
  /* 「失格」を押すと、そのチームは0点。1チームだけ残ったら、そのチームは50点。外すと空に戻す */
  const dqRow = (row, back) => {
    const I = [...row.querySelectorAll('input[data-k]')], D = I.map((x) => row.querySelector(`input[data-dq="${x.dataset.k}"]`).checked), left = D.filter((x) => !x).length;
    if (!left) return; // 全チーム失格は入力の誤り（読み取りのときに知らせる）
    I.forEach((x, k) => { const fix = D[k] ? '0' : left === 1 ? '50' : null; if (fix !== null) { x.value = fix; x.readOnly = true; } else { if (back && x.readOnly) x.value = ''; x.readOnly = false; } });
  };
  gb.addEventListener('change', (e) => { if (e.target.matches('input[data-dq]')) dqRow(e.target.closest('.gr'), true); });
  gb.querySelectorAll('.gr').forEach((row) => dqRow(row, false));
  const add = box.querySelector('[data-add]'), del = box.querySelector('[data-del]');
  if (add) add.onclick = () => { const i = gb.children.length; if (i >= (m.fmt === 't3k2' ? 3 : 8)) { toast(m.fmt === 't3k2' ? 'この試合は3セットまでです。決まらないときは、勝ったセットの数、次に総得点で決めます' : 'これ以上は足せません', true); return; } gb.insertAdjacentHTML('beforeend', setRow(m, i, null)); };
  if (del) del.onclick = () => { if (gb.children.length > 1) gb.lastElementChild.remove(); };
}
/* 表から結果を読む。誤りがあれば { err } */
function readGrid(box, m) {
  const n = m.teams.length, s = [], dq = [];
  let err = '';
  box.querySelectorAll('.gr').forEach((row, i) => {
    const v = [...row.querySelectorAll('input[data-k]')].map((x) => x.value.trim().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)));
    if (v.every((x) => x === '') && i > 0 && m.fmt !== 'pre') return; // 空の行（足しただけ）は飛ばす
    if (v.some((x) => !/^\d{1,2}$/.test(x) || Number(x) > 50)) { err = err || (i + 1) + 'セット目の得点を、0〜50の数で入れてください'; return; }
    const d = [...row.querySelectorAll('input[data-dq]')].filter((x) => x.checked).map((x) => Number(x.dataset.dq));
    s.push(ENG.dqFix(v.map(Number), d)); dq.push(d);
  });
  if (err) return { err };
  if (!s.length) return { err: '得点を入れてください' };
  if (m.fmt === 'pre' && s.length !== 2) return { err: '予選は2セットぶん入れてください' };
  const r = { s };
  if (dq.some((d) => d.length)) r.dq = dq;
  const pc = box.querySelector('[data-partial]'), ec = box.querySelector('[data-end]');
  if (pc && pc.checked) r.p = true;
  if (ec && ec.checked) r.end = true;
  if (r.p && s[s.length - 1].includes(50)) return { err: '最後のセットは50点で決まっています。「途中で終わった」を外してください（まだ勝ちが決まっていなければ「セットとセットの間で終わった」を選びます）' };
  if (r.p && r.end) return { err: '時間切れの終わり方は、どちらか1つを選んでください' };
  for (let i = 0; i < s.length; i++) if (ENG.setWin(s[i], dq[i]) === 'bad') return { err: (i + 1) + 'セット目：50点のチームが2つあります（または全チーム失格）' };
  const f = ENG.FMT[m.fmt];
  if (f && f.first) {
    const w = m.teams.map(() => 0);
    for (let i = 0; i < s.length; i++) {
      if (w.some((x) => x >= f.first)) return { err: (i) + 'セット目で勝ちが決まっています。' + (i + 1) + 'セット目からあとを消してください' };
      const x = ENG.setWin(s[i], dq[i]); if (x !== null && !(r.p && i === s.length - 1)) w[x]++;
    }
  }
  if ((m.fmt === 'f2' || m.fmt === 't3f2') && s.length > 2) return { err: 'この試合は2セットです。3セット目からあとを消してください' };
  if ((m.fmt === 'f2' || m.fmt === 't3f2') && s.length < 2 && !r.end) return { err: '2セットぶん入れてください（時間切れで2セット目に入れなかったときは0と0）' };
  if (m.fmt === 't3k2' && s.length > 3) return { err: 'この試合は3セットまでです。4セット目からあとを消してください' };
  const oc = ENG.outcome(Object.assign({}, m, { res: r }), () => 0);
  if (f && f.first && !oc.done) return { err: f.first + 'セットを取ったチームがまだありません。セットを足すか、時間切れを選んでください' };
  if (m.fmt === 'pre' && s.some((x) => x.length !== n)) return { err: '得点の数が合いません' };
  return { res: r, oc };
}
/* 確認の文：チームごとに「勝ちセット数 2　合計得点 100点」 */
function confirmHTML(m, r, rankOf, me) {
  const oc = ENG.outcome(Object.assign({}, m, { res: r }), rankOf);
  const win = oc.order ? oc.order[0] : null;
  return `<table class="cf"><tbody>${m.teams.map((t, k) => `<tr class="${t === win ? 'w' : ''}"><th>${jibun(t, me)}${esc(tn(t))}${t === win ? ' <b class="wl">勝ち</b>' : ''}</th><td>勝ちセット数 <b>${oc.wins[k]}</b></td><td>合計得点 <b>${oc.pts[k]}</b>点</td></tr>`).join('')}</tbody></table>
    ${!win && m.fmt === 'pre' ? '<p class="note">この試合は引き分けです。</p>' : ''}${oc.tie ? '<p class="warn">勝ち負けが決まっていません（モルックアウトで決めます）。本部に伝えてください。</p>' : ''}`;
}
/* 会場のコート図：横14コートの九十九折り（下の行の左が1番）。mark：{ コート番号: クラス }。本部・トイレは、図のまわりの12か所のどこか（conf.map の hq・wc） */
const MAP_POS = ['左上', '上', '右上', '左側の上', '右側の上', '左側', '右側', '左側の下', '右側の下', '左下', '下', '右下'];
function courtHTML(conf, mark, edit) {
  const c = conf || {}, N = Math.max(42, c.courtsSet || 42), rows = [], mp = c.map || {};
  for (let r = Math.ceil(N / 14) - 1; r >= 0; r--) { const L = []; for (let i = 0; i < 14; i++) L.push(r % 2 ? r * 14 + 14 - i : r * 14 + i + 1); rows.push(L); }
  const grid = `<div class="court">${rows.flat().map((n) => `<span class="${n > N ? 'x' : (mark || {})[n] || ''}">${n > N ? '' : n}</span>`).join('')}</div>`;
  const at = (i) => { const t = [mp.hq === i + 1 ? '本部' : '', mp.wc === i + 1 ? 'トイレ' : ''].filter(Boolean).join('・'); return edit ? `<button type="button" class="cmp ${t ? 'on' : ''}" data-mp="${i + 1}" aria-label="${MAP_POS[i]}">${t || '＋'}</button>` : `<span class="cmp ${t ? 'on' : ''}">${t}</span>`; };
  if (!edit && !mp.hq && !mp.wc) return `<div class="cmap">${grid}</div>`;
  const col = (L) => (edit || L.some((i) => mp.hq === i + 1 || mp.wc === i + 1) ? `<div class="cms">${L.map(at).join('')}</div>` : '<div></div>');
  const row = (L) => (edit || L.some((i) => mp.hq === i + 1 || mp.wc === i + 1) ? `<div class="cmr">${L.map(at).join('')}</div>` : '');
  return `<div class="cmap ${edit ? 'edit' : ''}">${row([0, 1, 2])}<div class="cmm">${col([3, 5, 7])}${grid}${col([4, 6, 8])}</div>${row([9, 10, 11])}</div>`;
}
function fmtTime(ms) { const t = jst(ms); return t.h + ':' + String(t.mi).padStart(2, '0'); }

/* ===== 試合の決まり（要項の各ステージの要点）。試合のカードと入力の窓に出す =====
   出典：youkou-ex.html・youkou-bg.html。要項を直したら、ここも同じに */
function regOf(m) {
  const ex = m.div === 'ex', T = ex ? 12 : 10;
  const rest = '1チームが失格になっても、残りの2チームでそのセットを続けます（失格したチームのそのセットは0点）。2チームが失格になったら、残りの1チームが50点でそのセットを取ります';
  const stop = '終了の合図が鳴ったら、そのとき進んでいるターンを全チームが投げ終えてからセットを終えます';
  const fifty = '50点ちょうどになったチームがそのセットを取り、そのセットは終わり';
  if (m.bye) return null;
  if (m.st === 'pre') return { s: `1対1・2セットを最後まで・25分・1セット${T}ターンまで`, l: ['1セット目はじゃんけんで先攻・後攻を決め、2セット目は入れ替え', `${T}ターンで同点のセットは引き分け`, '3回続けてミスしたら失格。そのセットは0点で、相手は50点', stop, '時間切れで2セット目に入れなかったときは0-0の引き分け', '終わったら勝ったチーム（引き分けは1セット目の先攻）が得点を入れる'] };
  if (ex && m.final) return { s: '1対1・3セット先取・時間とターン数の制限なし・審判つき', l: ['結果は審判が入れます', '1セット目はじゃんけんで先攻・後攻、セットごとに入れ替え', '2-2のセットはドローショットで先攻・後攻を決める'] };
  /* エキスパートの下位の2チーム戦も、本戦の2チーム戦と同じ決まり（2026-12-09 丸岡さん） */
  if (ex && (m.fmt === 'k2' || m.fmt === 'k3')) {
    const n = m.fmt === 'k3' ? 3 : 2, min = m.fmt === 'k3' ? 50 : 35;
    return { s: `1対1・${n}セット先取・${min}分・1セット12ターンまで`, l: [`1セット目はじゃんけんで先攻・後攻、セットごとに入れ替え。${n === 2 ? '1-1' : '2-2'}のセットはドローショットで先攻・後攻を決める`, '12ターンで同点のセットは勝ちに数えず、もう1セット', '3回続けてミスしたら失格。そのセットは0点で、相手は50点', stop, '時間切れ：終わったセットの勝ち数 → 途中のセットの得点 → 予選の全体順位 → モルックアウト（途中のセットは勝ちに数えない）'] };
  }
  if (ex && m.fmt === 't3k2') return { s: '3チーム戦・2セット先取（最大3セット）・40分・1セット12ターンまで・1チームだけ勝ち抜け', l: [fifty, '投げる順番：1セット目はじゃんけん、2セット目はその逆、3セット目はドローショットで近いチームから選ぶ', '同点で終わったセットは、だれの勝ちにも数えない', rest, '最大3セット（4セット目はしない）。2セット取ったチームがいないとき・時間切れのときは、勝ったセットの数 → 総得点 → モルックアウト（途中のセットは勝ちに数えず、得点だけ入れる）', stop] };
  if (m.fmt === 't3f2' && m.final) return { s: '3チーム戦・2セット・時間とターン数の制限なし・1位〜3位が決まる', l: [fifty, '投げる順番：1セット目はじゃんけん、次のセットはその逆', rest, '優勝：勝ったセットの数 → 総得点 → モルックアウト', '2位と3位が並んだときは、その2チームでモルックアウト'] };
  if (m.fmt === 't3f2') return { s: '3チーム戦・2セット・40分・1セット10ターンまで・1チームだけ勝ち抜け', l: [fifty, '投げる順番：1セット目はじゃんけん、次のセットはその逆', rest, stop, '勝ち抜け：勝ったセットの数 → 総得点 → モルックアウト'] };
  if (m.fmt === 'f2') return { s: '1対1・2セット・40分・1セット10ターンまで（下位の2チーム戦）', l: ['1セット目はじゃんけんで先攻・後攻を決める', stop, '勝ち抜け：勝ったセットの数 → 総得点 → モルックアウト'] };
  return null;
}
function regHTML(m, open) {
  const r = regOf(m); if (!r) return '';
  return `<details class="reg" ${open ? 'open' : ''}><summary><span class="rgl">この試合の決まり</span>${esc(r.s)}</summary><ul>${r.l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
}

/* ===== タイムスケジュール（横のバー）。運営が時刻を動かすと、バーが伸び縮み・前後に動く =====
   うすい枠は、はじめの予定（要項の時刻）。今の時刻に赤い縦線 */
const TT_SHORT = {
  ex: { p1: '予選1', p2: '予選2', p3: '予選3', p4: '予選4', p5: '予選5', lunch: '昼休憩', r1: '1回戦（本戦・下位）', r2: '2回戦（本戦・下位）', qf: '準々決勝', lsf: '下位 準決勝', sf: '準決勝', lfin: '下位 決勝', bgaw: 'ビギナー表彰', fin: '決勝', award: '表彰式' },
  bg: { lec: 'レクチャー', p1: '予選1', p2: '予選2', p3: '予選3', p4: '予選4', lunch: '昼休憩', r1: '準決勝・下位1回戦', r2: '決勝・下位準決勝', r3: '下位 決勝', aw: '表彰（1番コート）' }
};
/* 回の状態：done 終えた記録あり／run 始めた記録あり／idone・irun 記録はないが、前の回が終わっていて予定の時刻を過ぎた（押し忘れとみなす）／'' まだ。
   前の回が進行中・まだのときは、予定の時刻を過ぎていても「まだ」（延びて待っている） */
function slotStates(div, conf, now) {
  const L = slotsOf(div, conf), by = {}, out = {};
  L.forEach((x) => { by[x.key] = x; });
  const st = (x) => {
    if (out[x.key] != null) return out[x.key];
    if (x.ended) return (out[x.key] = 'done');
    if (x.started) return (out[x.key] = 'run');
    const d = ENG.SLOT[div][x.key] || {}, pk = d.after, pr = by[pk];
    const pOk = pr ? ['done', 'idone'].includes(st(pr)) : (ENG.SLOT[pk] ? ENG.SLOT[pk].at + ENG.SLOT[pk].dur <= now : true);
    out[x.key] = !pOk ? '' : x.end <= now ? 'idone' : x.start <= now ? 'irun' : '';
    return out[x.key];
  };
  L.forEach(st);
  return out;
}
function ttKind(k) { return /^p\d/.test(k) ? 'pre' : k === 'lunch' ? 'rest' : k === 'fin' ? 'fin' : k === 'lec' ? 'lec' : k === 'aw' || k === 'bgaw' ? 'rest' : /^l/.test(k) || k === 'r3' ? 'low' : 'top'; }
/* 縦の時間割（2列：エキスパート｜ビギナー）。時刻を動かすと、ブロックが上下に動き、長さが伸び縮みする。
   点線の枠ははじめの予定、赤い横線は今。同じ時間に2つある枠（本戦と下位）は列の中で左右に分ける */
/* 時間割の枠をタップしたら、下にくわしい時刻を出す（短い枠では中の文字が切れるため） */
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.ttv .tk[data-info], .ttv .tk-pick'); if (!b) return; const v = b.closest('.ttv'), t = v && v.querySelector('.tsel'); if (!t) return; t.textContent = b.dataset.info; v.querySelectorAll('.tk.ksel').forEach((x) => x.classList.remove('ksel')); b.classList.add('ksel'); });
/* タイムスケジュールを1枚の画像にする。画面に描いた時間割をそのまま写す（枠の位置・色・文字を読み取って描く）ので、画面と画像がずれない */
function ttCanvas(ttv, SC) {
  const R = ttv.getBoundingClientRect(), HEAD = 64, PAD = 12, G = ttv.querySelector('.ttg').getBoundingClientRect(), wm = ttv.classList.contains('wm'), FOOT = wm ? 60 : 40;
  const skip = (el) => el.closest('[data-noimg], .tsel, .tclash, .gleg');
  const W = Math.ceil(R.width) + PAD * 2, H = Math.ceil(G.bottom - R.top) + HEAD + FOOT;
  const cv = document.createElement('canvas'); cv.width = W * SC; cv.height = H * SC;
  const g = cv.getContext('2d'); g.scale(SC, SC);
  const cs = getComputedStyle(ttv), clear = (c) => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
  let bg = null; for (let e = ttv; e && !bg; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (!clear(c)) bg = c; }
  g.fillStyle = bg || '#fff'; g.fillRect(0, 0, W, H); /* 時間割の実際の背景色（近い親から探す） */
  g.fillStyle = cs.color; g.textBaseline = 'top';
  g.font = `900 20px ${cs.fontFamily}`; g.fillText((document.title || '').split(' ')[0] || 'タイムスケジュール', PAD, 12);
  const d = new Date(serverNow());
  g.font = `400 14px ${cs.fontFamily}`; g.fillText(`タイムスケジュール　${d.getMonth() + 1}月${d.getDate()}日 ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')} の時点`, PAD, 40);
  const X = (r) => r.left - R.left + PAD, Y = (r) => r.top - R.top + HEAD;
  const clipOf = (el) => { const c = el && el.closest('.tk'); return c ? c.getBoundingClientRect() : null; }; /* 枠からはみ出した文字は画面と同じく切る（枠そのものと外側の線は、親の枠でだけ切る） */
  const clipTo = (c) => { if (c) { g.beginPath(); g.rect(X(c), Y(c), c.width, c.height); g.clip(); } };
  const opa = (el) => { let o = 1; for (let e = el; e && e !== ttv.parentElement; e = e.parentElement) { const v = parseFloat(getComputedStyle(e).opacity); o *= isNaN(v) ? 1 : v; } return o; };
  const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
  [...ttv.querySelectorAll('*')].forEach((el) => {
    if (skip(el)) return;
    const st = getComputedStyle(el); if (st.display === 'none' || st.visibility === 'hidden') return;
    const r = el.getBoundingClientRect(); if (!r.width && !r.height && !st.borderTopWidth) return;
    const al = opa(el); if (al <= 0) return;
    g.save(); g.globalAlpha = al;
    clipTo(clipOf(el.parentElement));
    const rad = parseFloat(st.borderTopLeftRadius) || 0;
    if (!clear(st.backgroundColor)) { g.fillStyle = st.backgroundColor; rr(X(r), Y(r), r.width, r.height, rad); g.fill(); }
    [['Top', 0], ['Right', 1], ['Bottom', 2], ['Left', 3]].forEach(([sd]) => {
      const bw = parseFloat(st['border' + sd + 'Width']) || 0, bs = st['border' + sd + 'Style']; if (!bw || bs === 'none') return;
      g.strokeStyle = st['border' + sd + 'Color']; g.lineWidth = bw; g.setLineDash(bs === 'dotted' ? [bw, bw * 1.5] : bs === 'dashed' ? [bw * 3, bw * 2] : []);
      const x0 = X(r), y0 = Y(r), x1 = x0 + r.width, y1 = y0 + r.height, h2 = bw / 2; g.beginPath();
      if (sd === 'Top') { g.moveTo(x0, y0 + h2); g.lineTo(x1, y0 + h2); } else if (sd === 'Bottom') { g.moveTo(x0, y1 - h2); g.lineTo(x1, y1 - h2); } else if (sd === 'Left') { g.moveTo(x0 + h2, y0); g.lineTo(x0 + h2, y1); } else { g.moveTo(x1 - h2, y0); g.lineTo(x1 - h2, y1); }
      g.stroke();
    });
    const ow = parseFloat(st.outlineWidth) || 0;
    if (ow && st.outlineStyle !== 'none') { const off = parseFloat(st.outlineOffset) || 0; g.setLineDash(st.outlineStyle === 'dotted' ? [ow, ow * 1.5] : st.outlineStyle === 'dashed' ? [ow * 3, ow * 2] : []); g.strokeStyle = st.outlineColor; g.lineWidth = ow; rr(X(r) - off - ow / 2, Y(r) - off - ow / 2, r.width + (off + ow / 2) * 2, r.height + (off + ow / 2) * 2, rad); g.stroke(); }
    g.restore(); g.save(); g.globalAlpha = al; clipTo(clipOf(el));
    /* 文字：1文字ずつ画面の位置に描く（折り返しも画面どおり） */
    g.fillStyle = st.color; g.font = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`; g.textBaseline = 'alphabetic';
    el.childNodes.forEach((n) => {
      if (n.nodeType !== 3 || !n.textContent.trim()) return;
      const rg = document.createRange();
      for (let i = 0; i < n.textContent.length; i++) {
        const ch = n.textContent[i]; if (!ch.trim()) continue;
        rg.setStart(n, i); rg.setEnd(n, i + 1); const q = rg.getBoundingClientRect(); if (!q.width) continue;
        g.fillText(ch, X(q), Y(q) + q.height * 0.8);
      }
    });
    g.restore();
  });
  /* 下に凡例（画面の凡例は写さず、画像用に描く） */
  const fy = H - FOOT + 14; g.setLineDash([4, 3]); g.strokeStyle = cs.color; g.lineWidth = 2; g.strokeRect(PAD, fy, 22, 14); g.setLineDash([]);
  g.fillStyle = cs.color; g.font = `400 13px ${cs.fontFamily}`; g.textBaseline = 'top'; g.fillText('はじめの予定', PAD + 28, fy);
  g.strokeStyle = '#e0241a'; g.beginPath(); g.moveTo(PAD + 130, fy + 7); g.lineTo(PAD + 152, fy + 7); g.stroke(); g.fillText('いま', PAD + 158, fy);
  if (wm) g.fillText('ミニゲームの黄色の枠の長さは目安です', PAD, fy + 22);
  return cv;
}
/* 共有：まず共有シート（LINEなど）。使えない・失敗した・閉じたときは、画像を重ねて出して保存できるようにする */
function ttPng(ttv) {
  for (const sc of [2, 1]) { /* 大きすぎて作れない端末では、1倍で作り直す */
    try { const u = ttCanvas(ttv, sc).toDataURL('image/png'); if (/^data:image\/png;base64,.{100,}/.test(u)) return u; } catch (e) { /* 次の倍率で */ }
  }
  return null;
}
function ttShare(btn) {
  const ttv = btn.closest('.ttv'); if (!ttv) return;
  const url = ttPng(ttv);
  if (!url) { toast('画像を作れませんでした。画面のスクリーンショットで共有してください', true); return; }
  const name = 'timetable-' + new Date(serverNow()).toISOString().slice(0, 16).replace(/[-:T]/g, '') + '.png';
  let file = null;
  try { const bin = atob(url.split(',')[1]), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); file = new File([u8], name, { type: 'image/png' }); } catch (e) { file = null; }
  const show = () => {
    let ov = document.getElementById('ttImgOv');
    if (!ov) { ov = document.createElement('div'); ov.id = 'ttImgOv'; ov.className = 'ttimgov'; document.body.appendChild(ov); }
    ov.innerHTML = `<div><p>画像を長押しして保存するか、「画像を保存」を押してください。</p><img alt="タイムスケジュールの画像" src="${url}"><div class="row"><a class="btn main" download="${name}" href="${url}">画像を保存</a><button type="button" class="btn sub" id="ttImgX">閉じる</button></div><p class="note">LINEの中で開いていて保存できないときは、右上のメニューから「ブラウザで開く」を選んでください。</p></div>`;
    ov.hidden = false; document.getElementById('ttImgX').onclick = () => { ov.hidden = true; };
  };
  /* 押した操作が切れないよう、ここまで await を挟まずに share を呼ぶ */
  if (file && typeof navigator.share === 'function' && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: 'タイムスケジュール' }).catch(show); /* 閉じた（AbortError）ときも、共有先がなかったときと区別できないので保存の画面を出す */
    return;
  }
  show();
}
if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('.ttv .ttshare'); if (b) ttShare(b); });
/* 時間割の「ミニゲーム」の列。時刻は「お知らせ・ミニゲーム」で決めたもの（試合の時刻を動かしても変わらない）。
   参加者に見せる終わりの時刻（fin）は、決まっているもの（はじめの予定のままのシークレットゲーム）だけ。枠の長さは絵の都合なので、時刻として出さない */
const MINI_DUR = { m1: 40, m2: 35, m3: 45 }, MINI_MIN = 35; /* MINI_MIN：1つぶんの名前と時刻が入る枠の長さ（分） */
const hmMin = (t) => { const x = /^(\d{1,2}):(\d{2})(?:ごろ|頃)?$/.exec(String(t || '').normalize('NFKC').replace(/\s/g, '')); return x && +x[1] < 24 && +x[2] < 60 ? +x[1] * 60 + +x[2] : null; };
function miniSlots(conf) {
  const src = conf && Array.isArray(conf.mini) ? conf.mini : MINI0, none = [], L = [], list = [];
  src.forEach((g) => {
    const at = hmMin(g.at), o = MINI0.find((x) => x.id === g.id), p = o ? hmMin(o.at) : null, dur = MINI_DUR[g.id] || 40;
    if (at == null) none.push(g); else L.push({ g, at, p, dur, fin: g.id === 'm3' && p === at ? at + dur : null });
  });
  L.sort((a, b) => a.at - b.at);
  /* 開始が近い（同じをふくむ）ものは1つの枠にまとめ、中に1つずつ名前と時刻を出す */
  L.forEach((x) => { const c = list[list.length - 1]; if (c && x.at < c.start + MINI_MIN * c.L.length) c.L.push(x); else list.push({ start: x.at, L: [x] }); });
  list.forEach((c, i) => { const e = Math.max(c.start + MINI_MIN * c.L.length, ...c.L.map((x) => x.at + x.dur)); c.end = i + 1 < list.length ? Math.min(e, list[i + 1].start) : e; });
  return { list, none };
}
function ganttHTML(conf, divs) {
  conf = conf || {};
  const d0 = dayStartOf(conf), now = (serverNow() - d0) / 60000, S = ENG.SLOT;
  const order = ['ex', 'bg'];
  const plan = {}, cur = {};
  order.forEach((d) => { plan[d] = ENG.times(d, {}, d0); cur[d] = slotsOf(d, conf); });
  const award = cur.ex.find((x) => x.key === 'award'), awardP = plan.ex.find((x) => x.key === 'award');
  const mini = miniSlots(conf);
  const all = order.flatMap((d) => cur[d].concat(plan[d])).concat(mini.list);
  const lo = Math.min(9 * 60, Math.floor(Math.min(S.recv.at, ...all.map((x) => x.start)) / 60) * 60);
  const hi = Math.max(18 * 60, Math.ceil(Math.max(...all.map((x) => x.end)) / 60) * 60);
  const PX = 1.7; // 1分あたりの高さ
  const y = (m) => ((m - lo) * PX).toFixed(1) + 'px', h = (a, b) => (Math.max(0, b - a) * PX).toFixed(1) + 'px';
  const hours = []; for (let t = lo; t <= hi; t += 60) hours.push(t);
  const block = (s, p, cls, label, lane, plane, clash) => {
    const diff = p ? Math.round(s.start - p.start) : 0, dl = p ? Math.round((s.end - s.start) - (p.end - p.start)) : 0;
    const on = now >= s.start && now < s.end && !s.ended, small = (s.end - s.start) * PX < 36;
    const note = (diff ? (diff < 0 ? Math.abs(diff) + '分早い' : diff + '分おそい') : '') + (dl ? (diff ? '・' : '') + '長さ' + (dl > 0 ? '+' : '') + dl + '分' : '');
    const ln = lane === 1 ? 'l1' : lane === 2 ? 'l2' : '';
    const pl = plane === 1 ? 'l1' : plane === 2 ? 'l2' : '';
    return (p && (diff || dl) ? `<u class="tplan ${pl}" style="top:${y(p.start)};height:${h(p.start, p.end)}"></u>` : '')
      + `<div data-k="${s.key || ''}" data-info="${esc(label + '　' + ENG.hm(s.start) + '〜' + ENG.hm(s.end) + (p && (diff || dl) ? '（はじめの予定 ' + ENG.hm(p.start) + '〜' + ENG.hm(p.end) + '。' + note + '）' : '') + (clash ? '　時間が重なっています' : ''))}" ${note ? `title="${note}"` : ''} class="tk ${cls} ${ln} ${clash ? 'kclash' : ''} ${on ? 'kon' : ''} ${s.ended ? 'kend' : ''} ${small ? 'sm' : ''}" style="top:${y(s.start)};height:${h(s.start, s.end)}"><b>${esc(label)}</b><span>${ENG.hm(s.start)}〜${ENG.hm(s.end)}</span>${note ? `<em>${note}</em>` : ''}${clash ? '<em>時間が重なっています</em>' : ''}</div>`;
  };
  /* 同じ時間に重なる枠は左右に分ける（下位・ビギナーの下位は右） */
  /* 重なる枠に左右のレーンを割り当てる（本戦などは左、下位は右を先に使う）。どれとも重ならない枠は幅いっぱい */
  const lanes = (L) => {
    const asg = {}, ov = (a, b) => a.start < b.end && b.start < a.end;
    const order = L.slice().sort((a, b) => (ttKind(a.key) === 'low') - (ttKind(b.key) === 'low') || a.start - b.start);
    order.forEach((x) => {
      if (!L.some((o) => o !== x && ov(o, x))) { asg[x.key] = 0; return; }
      const pref = ttKind(x.key) === 'low' ? [2, 1] : [1, 2];
      const free = pref.find((n) => !order.some((o) => o !== x && asg[o.key] === n && ov(o, x)));
      asg[x.key] = free || pref[0];
      if (!free) asg['!' + x.key] = 1; /* 3つ以上が同じ時間に重なった：枠を赤くして知らせる */
    });
    return asg;
  };
  const LC = {}, LP = {};
  order.forEach((d) => { const f = (A) => A.filter((x) => x.key !== 'award'); LC[d] = lanes(f(cur[d])); LP[d] = lanes(f(plan[d])); });
  const laneOf = (d, x) => LC[d][x.key] || 0;
  const col = (d) => {
    const L = cur[d].filter((x) => x.key !== 'award');
    let html = L.map((x) => block(x, plan[d].find((o) => o.key === x.key), 'k-' + d + ' t-' + ttKind(x.key), TT_SHORT[d][x.key] || x.label, laneOf(d, x), LP[d][x.key] || 0, LC[d]['!' + x.key])).join('');
    if (d === 'bg' && award) { const last = L[L.length - 1]; const free = (a, b, t) => { if (b - a >= 30) html += `<div class="tk t-free" style="top:${y(a)};height:${h(a, b)}"><b>${t.replace('・', '・<wbr>')}</b><span>${ENG.hm(a)}〜</span></div>`; };
      const r3 = L.find((x) => x.key === 'r3'), aw = L.find((x) => x.key === 'aw');
      if (r3 && aw) free(r3.end, aw.start, mini.list.some((c) => c.L.some((m) => m.at < aw.start && (m.at >= r3.end || (m.g.st !== 'done' && m.at + m.dur > r3.end)))) ? 'ミニゲーム・観戦' : '自由時間・観戦'); if (last) free(last.end, award.start, '決勝の観戦'); }
    return `<div class="tcol c-${d}">${html}</div>`;
  };
  const miniCol = () => `<div class="tcol c-mg">${mini.list.map((c) => {
    const one = c.L.map((x) => {
      const diff = x.p == null ? 0 : x.at - x.p, note = diff ? (diff < 0 ? -diff + '分早い' : diff + '分おそい') : '';
      const tm = ENG.hm(x.at) + (x.fin ? '〜' + ENG.hm(x.fin) : 'ごろ〜'), st = { call: '集合中', run: '進行中', done: '終わり' }[x.g.st] || '';
      const nm = esc(x.g.name).replace(/シークレットゲーム/g, 'シークレット<wbr>ゲーム').replace(/ドローショット王/g, 'ドロー<wbr>ショット王');
      return { info: '「' + x.g.name + '」　' + tm + (x.g.place ? '　' + x.g.place : '') + (st ? '　' + st : '') + (note ? '（はじめの予定 ' + ENG.hm(x.p) + '。' + note + '）' : ''),
        plan: note ? `<u class="tplan" style="top:${y(x.p)};height:${h(x.p, x.p + x.dur)}"></u>` : '',
        html: `<b>${nm}</b><span>${tm.replace('〜', '〜<wbr>')}</span>${note ? `<em>${note}</em>` : ''}` };
    });
    const on = c.L.some((x) => x.g.st === 'call' || x.g.st === 'run'), done = c.L.every((x) => x.g.st === 'done');
    return one.map((o) => o.plan).join('') + `<div data-k="${esc(c.L.map((x) => x.g.id).join(' '))}" data-info="${esc('ミニゲーム\n' + one.map((o) => o.info).join('\n') + '\n' + MINI_JOIN)}" class="tk k-mg ${on ? 'kon' : ''} ${done ? 'kend' : ''}" style="top:${y(c.start)};height:${h(c.start, c.end)}">${one.map((o) => o.html).join('')}</div>`;
  }).join('')}</div>`;
  const hasM = mini.list.length > 0;
  const span = (s, p, label, clash) => `<div class="tspan">${block(s, p, 't-cer', label, 0, 0, clash)}</div>`;
  const cer = [{ s: { start: S.recv.at, end: S.recv.at + S.recv.dur }, l: '受付' }, { s: { start: S.open.at, end: S.open.at + S.open.dur }, l: '開会式' }];
  const ordered = order.filter((d) => divs.includes(d));
  const awardHit = award && ordered.some((d) => cur[d].some((x) => x.key !== 'award' && x.start < award.end && award.start < x.end));
  /* 重なりは枠の外にも文で出す（短い枠では中の文字が切れるため） */
  /* 重なった回は、同じ時間のほかの回もふくめてボタンで選べる（枠が完全に隠れても、くわしい時刻を見られるように） */
  const ovr = (a, b) => a.start < b.end && b.start < a.end;
  const clashes = ordered.flatMap((d) => { const L = cur[d].filter((x) => x.key !== 'award'), hit = L.filter((x) => LC[d]['!' + x.key]); return L.filter((x) => hit.some((c) => c === x || ovr(c, x))).map((x) => ({ d, x })); });
  const infoOf = (d, x) => { const p = plan[d].find((o) => o.key === x.key), lb = TT_SHORT[d][x.key] || x.label, diff = p ? Math.round(x.start - p.start) : 0, dl = p ? Math.round((x.end - x.start) - (p.end - p.start)) : 0;
    return SHORT[d] + 'の' + lb + '　' + ENG.hm(x.start) + '〜' + ENG.hm(x.end) + (p && (diff || dl) ? '（はじめの予定 ' + ENG.hm(p.start) + '〜' + ENG.hm(p.end) + (diff ? '。' + (diff < 0 ? -diff + '分早い' : diff + '分おそい') : '') + (dl ? '。長さ' + (dl > 0 ? '+' : '') + dl + '分' : '') + '）' : ''); };
  return `<div class="ttv ${hasM ? 'wm' : ''}"><div class="tth"><span></span>${ordered.map((d) => `<b class="h-${d}">${SHORT[d]}</b>`).join('')}${hasM ? '<b class="h-mg">ミニゲーム</b>' : ''}</div>
    <div class="ttg" style="height:${h(lo, hi)}"><div class="ttime">${hours.map((t) => `<i style="top:${y(t)}">${t / 60}:00</i>`).join('')}</div>
    <div class="tcols n${ordered.length}">${hours.map((t) => `<hr style="top:${y(t)}">`).join('')}${ordered.map(col).join('')}${hasM ? miniCol() : ''}
    ${cer.map((c) => span(c.s, null, c.l)).join('')}${award ? span(award, awardP, '表彰式・閉会式', awardHit) : ''}
    ${now >= lo && now <= hi ? `<b class="tnow" style="top:${y(now)}"><span>いま</span></b>` : ''}</div></div>
    ${clashes.length || awardHit ? `<div class="tclash"><p>時間が重なっています。本部で時刻を直してください。${awardHit ? `<br>表彰式・閉会式（${ENG.hm(award.start)}〜）に試合が食い込んでいます。` : ''}</p>${clashes.length ? `<div class="row">${clashes.map(({ d, x }) => `<button type="button" class="tbtn tk-pick" data-info="${esc(infoOf(d, x))}">${esc(SHORT[d] + ' ' + (TT_SHORT[d][x.key] || x.label))}</button>`).join('')}</div>` : ''}</div>` : ''}
    ${mini.none.length ? `<p class="note" data-noimg>時刻が決まっていないミニゲーム：${mini.none.map((g) => esc(g.name)).join('、')}</p>` : ''}
    <p class="tsel" aria-live="polite">枠をタップすると、くわしい時刻が出ます</p>
    <button type="button" class="btn sub ttshare" data-noimg>画像で共有（LINEなどに送る）</button>
    <p class="note gleg"><u class="tplan"></u>はじめの予定　<b class="tnowl"></b>いま${hasM ? '<span class="mgl">黄色の枠の長さは目安です</span>' : ''}</p></div>`;
}
