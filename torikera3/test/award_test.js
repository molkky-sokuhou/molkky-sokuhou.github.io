// node test/award_test.js — 画面の状態と保存先を別にして、確認中の別端末の訂正を再現。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ENG = require('../src/engine');
const read = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const db = {};
const tx = {
  get: async key => structuredClone(db[key] || null),
  set: (key, data) => { db[key] = { id: key.split('/').pop(), ...structuredClone(data) }; }
};
let confirm, error;
const app = new Function('ENG', 'tx', 'ask', 'warn', `
  const ROOT = 'test', esc = String;
  ${read('daycommon.js')}
  ${read('dadmin.js').split("$('ov').addEventListener")[0]}
  B = { tx: fn => fn(tx) };
  paint = log = () => {};
  confirmBox = (title, summary, fn) => ask(fn);
  run = async (_, fn) => { await fn(); return true; };
  const toast = warn;
  return { A, sfLosers, awardInputs, awardNeeds, saveAward, pubFinal, setSlotFixed, slotOfKey };
`)(ENG, tx, fn => { confirm = fn; }, message => { error = message; });
const { A, sfLosers, awardInputs, awardNeeds, saveAward, pubFinal, setSlotFixed, slotOfKey } = app;
const key = id => 'test/dconf/' + id;
const match = id => 'test/dm/' + id;
const sync = () => {
  for (const [name, doc] of Object.entries({ conf:'main', teams:'teams', ties:'ties', final:'final' }))
    A[name] = structuredClone(db[key(doc)] || (name === 'ties' ? {} : null));
  A.ms = Object.keys(db).filter(k => k.startsWith('test/dm/')).map(k => structuredClone(db[k]));
};
function seed() {
  tx.set(key('main'), {mver:1});
  tx.set(key('teams'), {rows:[]});
  const ms = [...ENG.buildTopEx(['A','B','C','D'], () => null), ...ENG.buildTopBg('123456789'.split(''))];
  for (const m of ms) {
    if (m.final) m.teams = m.src.map(s => db[match(s.slice(2))].teams[0]);
    m.res = { s: Array(3).fill(m.div === 'ex' ? [50,20] : [50,20,10]) };
    tx.set(match(m.id), m);
  }
  sync();
}
async function test() {
  seed();
  const ex = sfLosers('ex'), bg = sfLosers('bg');
  assert.equal(ex.length, 2);
  assert.equal(bg.length, 6);
  tx.set(key('ties'), {'j:ex3':[ex[0]], 'j:bg4':[bg[0]]});
  sync();
  assert.ok(awardNeeds('ex').length && awardNeeds('bg').length);
  awardInputs('ex');
  await saveAward('ex', [ex[0]], ex);
  sync();
  assert.deepEqual(A.ties['j:ex3'], ex);
  assert.deepEqual(awardNeeds('ex'), []);
  assert.ok(awardInputs('ex').includes('4位'));
  pubFinal('ex');
  const fin = db[match('ex-t-2-1')];
  fin.res.s = Array(3).fill([20,50]);
  await assert.rejects(confirm(), /変わりました/);
  assert.equal(db[key('final')], undefined);
  sync();
  pubFinal('ex');
  await confirm();
  sync();
  const published = A.final.ex;
  assert.equal(new Set(published.rank.map(r => r.id)).size, 4);
  assert.equal(published.rank[0].id, fin.teams[1]);
  assert.equal(A.final.bg, undefined);
  pubFinal('bg');
  assert.match(error, /じゃんけん/);
  await saveAward('bg', [bg[0]], bg);
  sync();
  pubFinal('bg');
  await confirm();
  sync();
  assert.deepEqual(A.final.ex, published);
  assert.equal(A.final.bg.rank[3].id, bg[0]);
  pubFinal('ex');
  db[key('final')].at++;
  await assert.rejects(confirm(), /変わりました/);
  const sf = db[match('ex-t-1-1')];
  sf.res.s = Array(3).fill([10,50]);
  fin.teams[0] = sf.teams[1];
  fin.res.s = Array(3).fill([50,10]);
  sync();
  assert.ok(awardNeeds('ex').some(x => x.includes('じゃんけん')));
  const losers = sfLosers('ex');
  await saveAward('ex', [losers[0]], losers);
  sync();
  pubFinal('ex');
  await confirm();
  sync();
  assert.equal(new Set(A.final.ex.rank.map(r => r.id)).size, 4);
  const semifinal = db[match('bg-t-1-3')];
  semifinal.res.s = Array(2).fill([20,50,10]);
  db[match('bg-t-2-1')].teams[2] = semifinal.teams[1];
  sync();
  assert.ok(sfLosers('bg').includes(bg[0]));
  assert.ok(awardNeeds('bg').some(x => x.includes('じゃんけん')));
  const c = { day: 1000000 };
  const shown = () => slotOfKey('ex', 'r2', c);
  const apply = s => setSlotFixed(c, 'ex', 'r2', s);
  const before = shown();
  apply(before);
  assert.throws(() => apply(before), /変わりました/);
  const fixed = shown();
  assert.ok(fixed.fixed);
  apply(fixed);
  assert.throws(() => apply(fixed), /変わりました/);
  assert.equal(shown().fixed, false);
  c.sch.gap = {'ex.r2': 30};
  assert.throws(() => apply(before), /変わりました/);
  console.log('award and schedule checks OK');
}
test().catch(e => { console.error(e); process.exitCode = 1; });
