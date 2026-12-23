/* 当日の計算の試験：node test/engine_test.js（torikera3 で） */
const E = require('../src/engine.js');
let n = 0;
function ok(c, label) { if (!c) { console.error('NG: ' + label); process.exit(1); } n++; }
const seeded = (s) => () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
const ids = (k, p) => Array.from({ length: k }, (_, i) => (p || 'T') + (i + 1));

/* 組分け：全部のチーム数で、組の大きさの差は1以内・大きさは要項どおり */
for (let t = 2; t <= 80; t++) {
  const s = E.groupSizes(t, 6); ok(Math.max(...s) - Math.min(...s) <= 1 && Math.max(...s) <= 6 && s.reduce((a, b) => a + b) === t, 'ex 組の大きさ ' + t);
  if (t >= 20) ok(Math.min(...s) >= 5, 'ex 20チーム以上は5か6 ' + t);
  const b = E.groupSizes(t, 5); ok(Math.max(...b) - Math.min(...b) <= 1 && Math.max(...b) <= 5, 'bg 組の大きさ ' + t);
}
ok(JSON.stringify(E.groupSizes(60, 6)) === '[6,6,6,6,6,6,6,6,6,6]', '60チームは6×10組');
ok(JSON.stringify(E.groupSizes(25, 5)) === '[5,5,5,5,5]', '25チームは5×5組');
ok(JSON.stringify(E.groupSizes(23, 5)) === '[5,5,5,4,4]', '23チームは5・5・5・4・4');

/* 総当たり：どのチームも全員と1回ずつ、同じ回に2試合しない */
[3, 4, 5, 6].forEach((k) => {
  const r = E.rrRounds(k), seen = new Set();
  ok(r.length === (k % 2 ? k : k - 1), '回の数 ' + k);
  r.forEach((pr) => { const inR = new Set(); pr.forEach(([a, b]) => { ok(!inR.has(a) && !inR.has(b), '同じ回に2試合しない ' + k); inR.add(a); inR.add(b); seen.add(Math.min(a, b) + '-' + Math.max(a, b)); }); });
  ok(seen.size === k * (k - 1) / 2, '全員と1回ずつ ' + k);
});
/* 予選の試合とコート：エキスパート60チーム → 150試合、1組3面（1〜30）。ビギナー25 → 50試合、31〜40 */
const g60 = E.drawGroups(ids(60), 'ex', seeded(1)), pre60 = E.buildPre('ex', g60, {});
ok(pre60.length === 150, 'エキスパート60チームの予選は150試合');
ok(Math.max(...pre60.map((m) => m.court)) === 30 && Math.min(...pre60.map((m) => m.court)) === 1, 'エキスパートのコートは1〜30');
const perSlot = {}; pre60.forEach((m) => { const k = m.slot + '/' + m.court; ok(!perSlot[k], '同じ回・同じコートに2試合しない'); perSlot[k] = 1; });
ok(new Set(pre60.map((m) => m.slot)).size === 5, '予選は5回');
/* ビギナー：組なし・抽選で4試合（2026-12-09）。24チーム → 48試合・1回12試合・コート31〜42・全チーム4試合・同じ相手と2回当たらない */
for (const nB of [24, 25, 20, 9, 6]) {
  const gB = E.drawGroups(ids(nB, 'B'), 'bg', seeded(nB)), pB = E.buildPre('bg', gB, {}, seeded(nB + 1));
  ok(gB.length === 1 && gB[0].length === nB, 'ビギナーは組なし（1つ） ' + nB);
  ok(new Set(pB.map((m) => m.slot)).size === Math.min(4, nB - (nB % 2 ? 0 : 1)), 'ビギナーの予選は4回 ' + nB);
  const seen = new Set(), cntB = {};
  pB.forEach((m) => { const k = m.teams.slice().sort().join('|'); ok(!seen.has(k), '同じ相手と2回当たらない ' + nB); seen.add(k); m.teams.forEach((t) => { cntB[t] = (cntB[t] || 0) + 1; }); ok(m.grp === E.ALL, '組の名前は「全」'); });
  const perSlot2 = {}; pB.forEach((m) => { const k = m.slot + '/' + m.court; ok(!perSlot2[k], '同じ回・同じコートに2試合しない ' + nB); perSlot2[k] = 1; ok(m.court >= 31, 'ビギナーは31番から'); });
  if (nB === 24) { ok(pB.length === 48 && Math.max(...pB.map((m) => m.court)) === 42 && Object.values(cntB).every((x) => x === 4), '24チーム：48試合・コート31〜42・全チーム4試合'); }
  if (nB === 25) ok(Object.values(cntB).every((x) => x === 3 || x === 4) && Object.keys(cntB).length === 25, '25チーム：休みが出るチームは3試合');
}

/* 1セットの勝ち */
ok(E.setWin([50, 30]) === 0 && E.setWin([12, 50]) === 1, '50点が勝ち');
ok(E.setWin([30, 30]) === null, '同点は引き分け');
ok(E.setWin([50, 50]) === 'bad', '50点が2つは誤り');
ok(E.setWin([40, 20], [0]) === 1, '1対1：失格したチームの負け');
ok(E.setWin([40, 20, 33], [0]) === 2, '3チーム：失格を外した残りの高いほう');
ok(E.setWin([12, 30, 30]) === null, '3チーム：最高点が並べば引き分け');

ok(E.dqFix([30, 22], [0]).join() === '0,50' && E.dqFix([30, 22, 8], [0]).join() === '0,22,8' && E.dqFix([30, 22, 8], [0, 2]).join() === '0,50,0' && E.dqFix([30, 22], []).join() === '30,22', '失格は0点、1チームだけ残れば50点');
/* 試合の結果 */
const M = (fmt, teams, res) => ({ fmt, teams, res });
let o = E.outcome(M('pre', ['a', 'b'], { s: [[50, 20], [33, 33]] }));
ok(o.done && o.wins[0] === 1 && o.wins[1] === 0 && o.pts[0] === 83 && o.against[0] === 53 && o.order[0] === 'a', '予選：1勝1分け');
o = E.outcome(M('pre', ['a', 'b'], { s: [[50, 20], [20, 50]] })); ok(o.done && o.order === null, '予選：1-1は引き分け');
o = E.outcome(M('k2', ['a', 'b'], { s: [[50, 20], [30, 30], [12, 50], [50, 1]] })); ok(o.done && o.order[0] === 'a' && o.wins[0] === 2, '2先：同点のセットは数えない');
o = E.outcome(M('k2', ['a', 'b'], { s: [[50, 20], [40, 41]], p: true }), (id) => ({ a: 5, b: 2 }[id]));
ok(o.done && o.order[0] === 'a', '本戦の時間切れ：1-0なら途中の得点に関係なく1-0のチーム');
o = E.outcome(M('k2', ['a', 'b'], { s: [[50, 20], [20, 50], [10, 30]], p: true }), (id) => ({ a: 5, b: 2 }[id])); ok(o.order[0] === 'b', '1-1の時間切れ：途中のセットの得点');
o = E.outcome(M('k2', ['a', 'b'], { s: [[50, 20], [20, 50], [30, 30]], p: true }), (id) => ({ a: 5, b: 2 }[id])); ok(o.order[0] === 'b', '途中も同点：予選の全体順位が上');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 2, 3], [10, 50, 1], [1, 50, 2]] })); ok(o.done && o.order[0] === 'b', '3チーム2先');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 2, 3], [10, 50, 1], [30, 30, 5]], p: true })); ok(o.done && o.order[0] === 'a', '3チーム時間切れ：途中も含めた総得点');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 2, 3], [10, 50, 1], [5, 1, 50]] })); ok(o.done && o.order[0] === 'a', '3チーム2先：1-1-1は4セット目をせず総得点（65・53・54）');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 40, 35], [10, 45, 45], [10, 45, 45]] })); ok(o.done && o.order[0] === 'a', '3チーム2先：引き分けがまざっても、勝ったセットの数が先');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 2, 3], [2, 50, 3]] })); ok(!o.done, '3チーム2先：2セットで1-1ならまだ続く');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 2, 3], [2, 50, 3], [5, 5, 50]] })); ok(o.done && o.tie && o.tie.length === 2, '3チーム2先：総得点も並べば決着待ち');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 20, 3], [40, 41, 30]], p: true })); ok(o.order[0] === 'a', '3チーム時間切れ：途中のセットは勝ちに数えない');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 10, 20], [45, 50, 20], [5, 20, 10]], p: true })); ok(o.order[0] === 'a', '3チーム時間切れ：途中の得点ではなく総得点（100・80・50）');
o = E.outcome(M('t3f2', ['a', 'b', 'c'], { s: [[50, 2, 3], [10, 50, 1]] })); ok(o.done && o.order[0] === 'a' && o.order[1] === 'b', '3チーム2セット：勝ちセット→総得点');
o = E.outcome(M('t3f2', ['a', 'b', 'c'], { s: [[50, 2, 3], [2, 50, 3]] })); ok(o.done && o.tie && o.tie.length === 2, '3チーム2セット：勝ちも得点も並べば決着待ち');
o = E.outcome(M('t3f2', ['a', 'b', 'c'], { s: [[50, 2, 3], [2, 50, 3]], w: ['b', 'a', 'c'] })); ok(o.order[0] === 'b', '決着（モルックアウト）を入れると決まる');
o = E.outcome(M('t3f2', ['a', 'b', 'c'], { s: [[50, 2, 3], [50, 3, 2]] })); ok(o.order[0] === 'a' && o.tieLow, 'ビギナー決勝：2位と3位が並ぶと印');

o = E.outcome(M('pre', ['a', 'b'], { s: [[38, 20], [10, 50]], dq: [[0], []] })); ok(o.wins.join() === '0,2' && o.pts.join() === '10,100' && o.against[0] === 100, '予選：失格のセットは0-50で数える');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 2, 3], [44, 50, 1], [5, 6, 50]], dq: [[], [0], []] })); ok(o.done && o.order[0] === 'b' && o.pts.join() === '55,58,54', '3チーム：失格したセットの点は総得点に入らない');
o = E.outcome(M('k2', ['a', 'b'], { s: [[50, 9], [30, 12]], dq: [[], [1]], p: true })); ok(o.done && o.wins.join() === '2,0' && o.order[0] === 'a', '失格で決まったセットは「途中」の印があっても勝ちに数える');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 9, 9], [30, 12, 20]], dq: [[], [1]], p: true })); ok(o.done && o.wins.join() === '1,0,0' && o.pts.join() === '80,9,29', '3チーム：1チーム失格で時間切れなら、途中のまま（失格は0点）');
o = E.outcome(M('t3k2', ['a', 'b', 'c'], { s: [[50, 9, 9], [30, 12, 20]], dq: [[], [0, 1]], p: true })); ok(o.done && o.wins.join() === '1,0,1', '3チーム：2チーム失格なら残りがそのセットを取る');
ok(E.dqFix([12, 23, 34], [0, 0]).join() === '12,23,34' && E.dqFix([12, 23], [2]).join() === '12,23', '失格の番号がおかしいときは点を変えない');
/* 組の順位：勝ちセット → 総得点 → 2チームは直接対決 → 3チーム以上はモルックアウト */
function grpMatches(list) { return list.map(([a, b, s]) => ({ fmt: 'pre', teams: [a, b], res: { s } })); }
let t = E.groupTable('ex', 'A', ['a', 'b', 'c'], grpMatches([['a', 'b', [[50, 10], [10, 50]]], ['a', 'c', [[50, 10], [10, 50]]], ['b', 'c', [[50, 10], [10, 50]]]]), {}, {});
ok(t.done && t.pend.length === 1 && t.pend[0].ids.length === 3, '3チームが並ぶとモルックアウト待ち');
const key = t.pend[0].key; t = E.groupTable('ex', 'A', ['a', 'b', 'c'], grpMatches([['a', 'b', [[50, 10], [10, 50]]], ['a', 'c', [[50, 10], [10, 50]]], ['b', 'c', [[50, 10], [10, 50]]]]), { [key]: ['c', 'a', 'b'] }, {});
ok(t.pend.length === 0 && t.rows[0].id === 'c', 'モルックアウトの結果で順位が決まる');
t = E.groupTable('ex', 'A', ['a', 'b', 'c'], grpMatches([['a', 'b', [[50, 40], [40, 50]]], ['a', 'c', [[50, 10], [30, 30]]], ['b', 'c', [[50, 10], [30, 30]]]]), {}, {});
ok(t.pend.length === 1 && t.pend[0].ids.length === 2, '2チームで直接対決も引き分け → モルックアウト');
t = E.groupTable('ex', 'A', ['a', 'b', 'c'], grpMatches([['a', 'b', [[50, 40], [30, 30]]], ['a', 'c', [[10, 50], [30, 30]]], ['b', 'c', [[50, 10], [32, 30]]]]), {}, {});
const x = t.rows.map((r) => r.id).join(''); ok(t.pend.length === 0, '直接対決で決まる ' + x);
/* 試合なし（欠場）は数えない */
t = E.groupTable('ex', 'A', ['a', 'b'], [{ fmt: 'pre', teams: ['a', 'b'], none: true }], {}, {}); ok(t.done && t.rows[0].played === 0, '試合なしは数えない');

/* 全体の順位と本戦の32チーム（10組 → 各組上位3＋4位の上位2） */
function fullDiv(div, nTeams, seed) {
  const rnd = seeded(seed), g = E.drawGroups(ids(nTeams, div), div, rnd), pre = E.buildPre(div, g, {});
  pre.forEach((m) => { const a = Math.floor(rnd() * 51), b = Math.floor(rnd() * 50); m.res = { s: [[50, b], [a === 50 ? 49 : a, 50]] }; if (rnd() < 0.5) m.res.s[1] = [50, a === 50 ? 49 : a]; });
  const tables = {}; g.forEach((ids_, gi) => { const L = E.grpName(div, gi); tables[L] = E.groupTable(div, L, ids_, pre.filter((m) => m.grp === L), {}, {}); });
  return { g, pre, tables };
}
for (let nT = 12; nT <= 70; nT++) {
  const d = fullDiv('ex', nT, nT), ov = E.overall('ex', d.tables, {}), q = E.qualify('ex', ov, d.g.length);
  const N = d.g.length >= 8 ? 32 : 16;
  ok(q.top.length === Math.min(N, nT), 'ex 本戦の数 ' + nT);
  ok(q.top.length + q.low.length === nT, 'ex 本戦＋下位で全チーム ' + nT);
  if (nT === 60) {
    const rk = {}; ov.rows.forEach((r) => { rk[r.id] = r.rank; });
    ok(q.top.filter((id) => rk[id] <= 3).length === 30 && q.top.filter((id) => rk[id] === 4).length === 2, '60チーム：上位3×10組＋4位の上位2');
  }
  const grpOf = (id) => ov.rows.find((r) => r.id === id).grp;
  const top = E.buildTopEx(q.top, grpOf);
  const r1 = top.filter((m) => m.rnd === 1);
  ok(r1.every((m) => m.teams.length < 2 || grpOf(m.teams[0]) !== grpOf(m.teams[1])), 'ex 1回戦で同じ組が当たらない ' + nT);
  ok(top.filter((m) => m.final).length === 1 && top.find((m) => m.final).ref, '決勝は1試合で審判つき ' + nT);
  const low = E.buildLow('ex', q.low);
  const allIn = new Set(); low.filter((m) => m.rnd === 1).forEach((m) => m.teams.forEach((x) => allIn.add(x)));
  ok(q.low.length < 2 || allIn.size === q.low.length, '下位1回戦に全員 ' + nT);
  /* 勝ち上がりを最後まで流す */
  const all = top.concat(low), rankOf = (id) => (ov.rows.find((r) => r.id === id) || {}).orank;
  for (let step = 0; step < 20; step++) {
    const ch = E.advance(all, rankOf); Object.keys(ch).forEach((id) => { all.find((m) => m.id === id).teams = ch[id]; });
    all.forEach((m) => { if (!m.res && !m.bye && m.teams.length >= 2) { const s = m.teams.map((_, k) => (k === 0 ? 50 : 10)); m.res = { s: [s, s, s] }; } });
  }
  const fin = all.find((m) => m.final); ok(fin.res && E.winnerOf(fin, rankOf), '本戦の決勝まで進む ' + nT);
  const lowLast = all.filter((m) => m.st === 'low' && m.rnd === (low[0] ? low[0].R : 0));
  if (low.length) ok(lowLast.length === 1 && E.winnerOf(lowLast[0], rankOf), '下位の決勝まで進む ' + nT);
}
ok(JSON.stringify(E.lowShape(28)) === '[[3,3,3,3,3,3,3,3,2,2],[3,3,2,2],[2,2],[2]]', '下位28チーム：シードなしで 28→10→4→2');
for (let n = 2; n <= 80; n++) {
  const sh = E.lowShape(n); let k = n;
  sh.forEach((u) => { ok(u.every((x) => x === 2 || x === 3) && u.reduce((a, b) => a + b, 0) === k, '下位' + n + '：シードなし・全員に試合'); k = u.length; });
  ok(k === 1 && sh.length <= 4, '下位' + n + '：最後は1チーム・4回まで');
}
{
  /* 2チーム戦の割り当て：1回目は順位の上から（1番と4番・2番と3番）。次からは2チーム戦の少ないチームが先 */
  const f = E.lowFill(ids(10, 'q'), [3, 3, 2, 2], {}); ok(f[2].join() === 'q1,q4' && f[3].join() === 'q2,q3' && f[0].length === 3 && f[1].length === 3 && new Set(f.flat()).size === 10, '2チーム戦：上の4チーム');
  const g = E.lowFill(ids(10, 'q'), [3, 3, 2, 2], { q1: 1, q2: 1 }); ok(g[2].join() === 'q3,q6' && g[3].join() === 'q4,q5', '2チーム戦をしたチームは後まわし');
  const h = E.lowFill(ids(4, 'q'), [2, 2], { q1: 1 }); ok(h.flat().sort().join() === 'q1,q2,q3,q4', '全部2チーム戦なら全員入る');
}
{
  /* 相手が来なくて1試合少ないチームが、合計で不利にならない */
  const mm = grpMatches([['a', 'b', [[50, 10], [50, 10]]], ['b', 'c', [[50, 10], [50, 10]]]]).concat([{ fmt: 'pre', teams: ['a', 'c'], none: true }]);
  const tt = E.groupTable('ex', 'A', ['a', 'b', 'c'], mm, {}, {}); ok(tt.rows[0].id === 'a' && tt.rows[0].sw === 2 && tt.rows[1].sw === 2, '組でも1試合あたりで比べる');
}
ok(E.lowShape(16).length === 3, 'ビギナー下位16チームは3回');
for (let nT = 6; nT <= 36; nT++) {
  const d = fullDiv('bg', nT, 100 + nT), ov = E.overall('bg', d.tables, {}), q = E.qualify('bg', ov, d.g.length);
  ok(q.top.length === (nT <= 8 ? 3 : 9), 'bg 本戦の数 ' + nT);
  const top = E.buildTopBg(q.top), low = E.buildLow('bg', q.low), all = top.concat(low), rankOf = (id) => (ov.rows.find((r) => r.id === id) || {}).orank;
  for (let step = 0; step < 20; step++) {
    const ch = E.advance(all, rankOf); Object.keys(ch).forEach((id) => { all.find((m) => m.id === id).teams = ch[id]; });
    all.forEach((m) => { if (!m.res && !m.bye && m.teams.length >= 2) m.res = { s: [m.teams.map((_, k) => (k === 0 ? 50 : 10 + k)), m.teams.map((_, k) => (k === 0 ? 50 : 10 + k))] }; });
  }
  ok(E.winnerOf(all.find((m) => m.final), rankOf), 'bg 決勝まで進む ' + nT);
}
const b9 = E.buildTopBg(ids(9, 's')); ok(b9[0].teams.join() === 's1,s6,s7' && b9[1].teams.join() === 's2,s5,s8' && b9[2].teams.join() === 's3,s4,s9', 'ビギナー本戦の蛇行');

/* 時刻：要項のタイムテーブルどおり */
const ex = E.times('ex', {}, 0), bg = E.times('bg', {}, 0);
const at = (L, k) => E.hm(L.find((s) => s.key === k).start) + '-' + E.hm(L.find((s) => s.key === k).end);
ok(at(ex, 'p1') === '10:15-10:40' && at(ex, 'p5') === '12:15-12:40' && at(ex, 'r1') === '13:10-13:50' && at(ex, 'qf') === '14:40-15:15' && at(ex, 'lsf') === '14:40-15:20' && at(ex, 'sf') === '15:20-16:10' && at(ex, 'lfin') === '15:25-16:05' && at(ex, 'bgaw') === '16:10-16:20' && at(ex, 'fin') === '16:20-17:25' && at(ex, 'award') === '17:30-17:50', 'エキスパートの時刻が要項どおり');
ok(at(bg, 'p1') === '10:45-11:10' && at(bg, 'p4') === '12:15-12:40' && at(bg, 'lunch') === '12:40-13:10' && at(bg, 'r1') === '13:10-13:50' && at(bg, 'r2') === '13:55-14:35' && at(bg, 'r3') === '14:40-15:20' && at(bg, 'aw') === '16:10-16:20' && at(ex, 'lunch') === '12:40-13:10', 'ビギナーの時刻：お昼がエキスパートとそろう');
const early = E.times('ex', { act: { 'ex.p1': { s: 615 * 60000, e: 635 * 60000 } } }, 0);
ok(at(early, 'p2') === '10:40-11:05', '早く終わると後ろが詰まる');
const fx = E.times('ex', { act: { 'ex.p1': { s: 615 * 60000, e: 635 * 60000 } }, fix: { 'ex.award': 1050 } }, 0); ok(at(fx, 'award') === '17:30-17:50', '固定した時刻は動かない');
const sh = E.times('ex', { gap: { 'ex.p3': 15 } }, 0); ok(at(sh, 'p3') === '11:25-11:50' && at(sh, 'p4') === '11:55-12:20', '＋10分ずらすとそのあとも');
/* 予選と昼休みまでは、ビギナーもエキスパートと同じ時間軸（2026-12-10） */
{
  const S1 = { gap: { 'ex.p3': 15 }, dur: { 'ex.lunch': 40 } }, e1 = E.times('ex', S1, 0), b1 = E.times('bg', S1, 0);
  ok(at(b1, 'lec') === '10:15-10:45' && at(b1, 'p1') === '10:45-11:10' && at(b1, 'p2') === '11:25-11:50' && at(b1, 'p4') === '12:25-12:50' && at(b1, 'lunch') === at(e1, 'lunch') && at(b1, 'r1') === at(e1, 'r1').slice(0, 5) + '-14:10', 'エキスパートの予選・昼休みを動かすと、ビギナーも一緒に動く');
  const S2 = { fix: { 'ex.p1': 600 }, dur: { 'ex.p1': 30, 'ex.p2': 30, 'ex.p3': 30, 'ex.p4': 30, 'ex.p5': 30 } }, b2 = E.times('bg', S2, 0);
  ok(at(b2, 'lec') === '10:00-10:35' && at(b2, 'p1') === '10:35-11:05' && at(b2, 'lunch') === '12:50-13:20', '開始と予選の長さも、ビギナーが同じ時刻で動く');
  const S3 = { act: { 'ex.p2': { s: 645 * 60000, e: 665 * 60000 } } }, e3 = E.times('ex', S3, 0), b3 = E.times('bg', S3, 0);
  ok(at(b3, 'p1') === '10:45-11:05' && at(b3, 'p2') === at(e3, 'p3'), 'エキスパートが早く終えると、ビギナーの見込みも詰まる');
  const S4 = { act: { 'bg.p2': { s: 680 * 60000, e: 720 * 60000 } } }, e4 = E.times('ex', S4, 0), b4 = E.times('bg', S4, 0);
  ok(at(b4, 'p2') === '11:20-12:00' && at(b4, 'p3') === '12:05-12:30' && at(e4, 'p4') === '11:45-12:10', 'ビギナーだけ遅れたときは、ビギナーのうしろだけ動く（エキスパートは動かない）');
  const S5 = { act: { 'bg.p1': { s: 645 * 60000 }, 'ex.p2': { s: 645 * 60000, e: 660 * 60000 } } }, b5 = E.times('bg', S5, 0);
  ok(at(b5, 'p1') === '10:45-11:10', '始めたビギナーの回は、エキスパートが先に終えても見込みが変わらない');
  const S6 = { act: { 'bg.p4': { s: 735 * 60000, e: 780 * 60000, inf: 1 }, 'ex.p5': { s: 735 * 60000, e: 755 * 60000, inf: 1 } } }, b6 = E.times('bg', S6, 0);
  ok(at(b6, 'p4') === '12:15-12:35' && at(b6, 'lunch') === '12:35-13:05', 'つながった回の古い「みなし」は使わず、エキスパート側の直した時刻に合わせる');
  const S7 = { act: { 'bg.lec': { s: 615 * 60000, e: 640 * 60000, inf: 1 } }, gap: { 'ex.p2': 10 } }, b7 = E.times('bg', S7, 0);
  ok(at(b7, 'lec') === '10:15-10:50' && at(b7, 'p1') === '10:50-11:15', 'レクチャーも、エキスパート予選2の開始に合わせて終わりが動く');
  ok(b1.find((x) => x.key === 'p1').link === 'ex.p2' && !b1.find((x) => x.key === 'r1').link, 'つながった回には印がある');
}
/* 少ないとき：エキスパート6組は16（各組2位まで＋3位の上位4）、ビギナー2組10チームは9（4位まで全部＋5位の上位1） */
{
  const d = fullDiv('ex', 36, 7), ov = E.overall('ex', d.tables, {}), q = E.qualify('ex', ov, d.g.length), rk = {}; ov.rows.forEach((r) => { rk[r.id] = r.rank; });
  ok(q.top.length === 16 && q.top.filter((id) => rk[id] <= 2).length === 12 && q.top.filter((id) => rk[id] === 3).length === 4, 'ex 6組：各組2位まで＋3位の上位4');
  const b = fullDiv('bg', 10, 9), ob = E.overall('bg', b.tables, {}), qb = E.qualify('bg', ob, b.g.length);
  ok(qb.top.length === 9 && qb.top.every((id, k) => ob.rows[k].id === id), 'bg 組なし：全体の上から9チーム');
  const b8 = fullDiv('bg', 8, 3), q8 = E.qualify('bg', E.overall('bg', b8.tables, {}), b8.g.length); ok(q8.top.length === 3, 'bg 8チーム：決勝3チームだけ');
}
/* 前の試合の結果が消えたら、次の試合は空に戻る */
{
  const top = E.buildTopEx(ids(16, 'q'), () => 'x');
  top.filter((m) => m.rnd === 1).forEach((m) => { m.res = { s: [[50, 0], [50, 0]] }; });
  let ch = E.advance(top, () => 1); Object.keys(ch).forEach((id) => { top.find((m) => m.id === id).teams = ch[id]; });
  ok(top.find((m) => m.rnd === 2).teams.length === 2, '勝ち上がりが入る');
  top.find((m) => m.rnd === 1).res = null; ch = E.advance(top, () => 1);
  ok(Array.isArray(ch['ex-t-2-1']) && ch['ex-t-2-1'].length === 0, '前の試合の結果を消すと次の試合が空に戻る');
}
/* 決着の順番は、同点のチームの中だけを並べ替える */
o = E.outcome(M('t3f2', ['a', 'b', 'c'], { s: [[50, 2, 3], [50, 3, 2]], w: ['c', 'b', 'a'] })); ok(o.order[0] === 'a' && o.order[1] === 'c', '同点でないチームの順番は動かない');
/* 組なしの同点：本戦の境目・本戦の並びに関わるものだけモルックアウト待ち。下位だけの同点は失点の少ない順 */
{
  const T8 = ids(12, 'z'), ms = [];
  for (let i = 0; i < 12; i += 2) ms.push({ fmt: 'pre', teams: [T8[i], T8[i + 1]], res: { s: [[50, 10], [10, 50]] } }); // 全員 1勝1敗・60点
  const tb = E.groupTable('bg', E.ALL, T8, ms, {}, {}, (id) => T8.indexOf(id));
  ok(tb.pend.length === 1 && tb.pend[0].ids.length === 12, '全員並ぶと、本戦に関わるのでモルックアウト待ち');
  const T20 = ids(20, 'y'), ms2 = [];
  for (let i = 0; i < 10; i++) { const l = Math.max(0, i - 1); ms2.push({ fmt: 'pre', teams: [T20[2 * i], T20[2 * i + 1]], res: { s: [[50, l], [50, l]] } }); } // 勝者10チームは並ぶ、負けの下の2チームが0点で並ぶ
  const tb2 = E.groupTable('bg', E.ALL, T20, ms2, {}, {}, (id) => T20.indexOf(id));
  ok(tb2.pend.length === 1 && tb2.pend[0].ids.length === 10, '本戦に関わる同点だけモルックアウト待ち、下位だけの同点（19・20位）はなし ' + JSON.stringify(tb2.pend.map((x) => x.ids.length)));
  ok(tb2.rows[18].id === 'y2' && tb2.rows[19].id === 'y4', '下位だけの同点：失点も並べば抽選の番号順');
  /* 失点の比べ方は1試合あたり：抽選の番号・総失点の順と逆になるデータ。aは2試合で失点120（1試合60）、bは1試合で失点70。勝ちセット0・得点0で並ぶ */
  const P = ['a', 'b', 'x1', 'x2', 'x3', ...ids(10, 'w')];
  const ms3 = [
    { fmt: 'pre', teams: ['a', 'x1'], res: { s: [[0, 50], [0, 10]] } }, { fmt: 'pre', teams: ['a', 'x2'], res: { s: [[0, 50], [0, 10]] } },
    { fmt: 'pre', teams: ['x3', 'b'], res: { s: [[50, 0], [20, 0]] } }
  ].concat(ids(10, 'w').map((w, k) => ({ fmt: 'pre', teams: [w, 'x3'], res: { s: [[50, 0], [50, 0]] } })));
  const tb3 = E.groupTable('bg', E.ALL, P, ms3, {}, {}, (id) => ({ b: 1, a: 2 }[id] || 9));
  const ra = tb3.rows.findIndex((r) => r.id === 'a'), rb = tb3.rows.findIndex((r) => r.id === 'b');
  ok(ra >= 9 && rb >= 9 && ra < rb && !tb3.pend.some((x) => x.ids.includes('a')), '下位だけの同点：1試合あたりの失点が少ない順（総失点・番号の順とは逆）' + ra + ',' + rb);
  /* 9位と10位にかかる同点は決着待ち、10位と11位だけの同点は決着待ちなし（全員1勝1敗、得点だけで並べる） */
  const tieAt = (k) => {
    const pf = Array.from({ length: 20 }, (_, i) => 99 - i); pf[k + 1] = pf[k]; // k番目（0から）と次が同点
    const T20b = ids(20, 'u'), m5 = [];
    for (let i = 0; i < 10; i++) m5.push({ fmt: 'pre', teams: [T20b[i], T20b[i + 10]], res: { s: [[50, pf[i + 10] - 50], [pf[i] - 50, 50]] } });
    return E.groupTable('bg', E.ALL, T20b, m5, {}, {}, () => 0);
  };
  ok(tieAt(8).pend.length === 1 && tieAt(8).pend[0].ids.length === 2, '9位と10位にかかる同点は決着待ち');
  ok(tieAt(9).pend.length === 0, '10位と11位だけの同点は決着待ちなし');
}
console.log('engine ok', n);
