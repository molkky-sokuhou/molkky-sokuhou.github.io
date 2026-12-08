/* 当日のルール（模擬）の試験：node test/rules_test.js。本物のルール（DAY_RULES）と同じ判定を確かめる */
const fs = require('fs'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(__dirname + '/../src/dayrules.js', 'utf8') + ';this.f=fakeDayRules;', ctx);
let n = 0; const ok = (c, l) => { if (!c) { console.error('NG: ' + l); process.exit(1); } n++; };
const now = 1000, R = 't3/test/';
function base(fmt, teams) {
  return { [R + 'dconf/main']: { phase: 'live' }, [R + 'dm/m1']: { fmt, teams, res: null }, [R + 'dsec/a']: { pin: '111111' }, [R + 'dsec/b']: { pin: '222222' } };
}
function tryRes(fmt, teams, res, pin, over) {
  const before = Object.assign(base(fmt, teams), over || {}), after = Object.assign({}, before);
  const r = Object.assign({ by: 'a', teams, n: 'nnnnnnnnnn' }, res);
  after[R + 'dm/m1'] = Object.assign({}, before[R + 'dm/m1'], { res: r, rat: now });
  after[R + 'dproof/m1'] = { pin: pin || '111111', by: r.by, n: r.n };
  const w1 = { op: 'update', path: R + 'dm/m1' }, w2 = { op: 'set', path: R + 'dproof/m1' };
  return ctx.f(before, after, w1, now) || ctx.f(before, after, w2, now) || 'ok';
}
const S = (...a) => a.map((p) => ({ p }));
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]) }) === 'ok', '予選の正しい結果');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]) }, '000000') !== 'ok', '違うPIN');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]), by: 'c' }) !== 'ok', '対戦していないチーム');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1]) }) !== 'ok', '予選の1セット');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 50], [3, 50]) }) !== 'ok', '2チームが50点');
ok(tryRes('pre', ['a', 'b'], { s: [{ p: [50, 1], d: [0, 1] }, { p: [3, 50] }] }) !== 'ok', '全チーム失格');
ok(tryRes('pre', ['a', 'b'], { s: [{ p: [50, 1], d: [2] }, { p: [3, 50] }] }) !== 'ok', '失格の番号が範囲外');
ok(tryRes('pre', ['a', 'b'], { s: [{ p: [40, 1], d: [1] }, { p: [3, 50] }] }) === 'ok', '正しい失格');
ok(tryRes('f2', ['a', 'b'], { s: S([50, 1]) }) !== 'ok', '2セット戦の1セット');
ok(tryRes('f2', ['a', 'b'], { s: S([50, 1]), end: true }) === 'ok', '2セット戦：セットの間で時間切れなら1セット');
ok(tryRes('f2', ['a', 'b'], { s: S([50, 1], [1, 50], [50, 2]) }) !== 'ok', '2セット戦の3セット');
ok(tryRes('k3', ['a', 'b'], { s: S([50, 1], [50, 2]) }) !== 'ok', '3先で2セットだけ');
ok(tryRes('k3', ['a', 'b'], { s: S([50, 1], [50, 2], [20, 30]), p: true }) === 'ok', '3先の時間切れ');
ok(tryRes('k2', ['a', 'b'], { s: S([50, 1], [50, 2]), p: true, end: true }) !== 'ok', '途中とセット間の両方');
ok(tryRes('pre', ['a', 'b'], { s: S([51, 1], [3, 50]) }) !== 'ok', '51点');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]), w: ['a', 'b'] }) !== 'ok', '決着の欄は参加者は書けない');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]) }, null, { [R + 'dconf/main']: { phase: 'pair' } }) !== 'ok', '大会中でなければ書けない');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]) }, null, { [R + 'dm/m1']: { fmt: 'pre', teams: ['a', 'b'], res: null, lock: true } }) !== 'ok', '入力止め');
ok(tryRes('t3f2', ['a', 'b', 'c'], { s: S([50, 1, 2], [3, 50, 1]) }) === 'ok', '3チーム戦');
ok(tryRes('t3f2', ['a', 'b', 'c'], { s: S([50, 1], [3, 50]) }) !== 'ok', '3チーム戦で2チーム分');
ok(tryRes('pre', ['a', 'b'], { s: S([50, 1], [3, 50]), teams: ['b', 'a'] }) !== 'ok', '対戦の並びが今と違う');
console.log('rules ok', n);
