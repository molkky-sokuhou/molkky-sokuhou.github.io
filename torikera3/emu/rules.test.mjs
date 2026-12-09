/* 本物のルール（emu/firestore.rules。build.py が書き出す）を、Google公式のエミュレーターで確かめる
   npm run test:rules（エミュレーターを自動で起こして、終わったら止める） */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, setDoc, getDoc, writeBatch, serverTimestamp } from 'firebase/firestore';

const env = await initializeTestEnvironment({
  projectId: 'demo-torikera3',
  firestore: { rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8080 }
});
const R = 't3/test/';
const OWNER = { email: 'owner@example.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } };
async function seed(fmt, teams, phase = 'live', extra = {}) {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const db = c.firestore();
    await setDoc(doc(db, R + 'dconf/main'), { phase });
    await setDoc(doc(db, R + 'dm/m1'), Object.assign({ fmt, teams, res: null }, extra));
    await setDoc(doc(db, R + 'dsec/a'), { pin: '111111' });
    await setDoc(doc(db, R + 'dsec/b'), { pin: '222222' });
    await setDoc(doc(db, R + 'dsec/c'), { pin: '333333' });
  });
}
/* 参加者（ログインなし）の送信：試合の結果と、PINの照合用の文書を同時に書く */
function send(res, { pin = '111111', by = 'a', teams, n = 'nnnnnnnnnn' } = {}) {
  const db = env.unauthenticatedContext().firestore(), b = writeBatch(db);
  const r = Object.assign({ by, teams, n }, res);
  b.update(doc(db, R + 'dm/m1'), { res: r, rat: serverTimestamp() });
  b.set(doc(db, R + 'dproof/m1'), { pin, by, n });
  return b.commit();
}
const S = (...a) => a.map((p) => ({ p }));
const AB = ['a', 'b'], ABC = ['a', 'b', 'c'];

test('予選：正しい結果は入る', async () => { await seed('pre', AB); await assertSucceeds(send({ s: S([50, 1], [3, 50]) }, { teams: AB })); });
test('違うPIN', async () => { await seed('pre', AB); await assertFails(send({ s: S([50, 1], [3, 50]) }, { teams: AB, pin: '000000' })); });
test('対戦していないチーム', async () => { await seed('pre', AB); await assertFails(send({ s: S([50, 1], [3, 50]) }, { teams: AB, by: 'c', pin: '333333' })); });
test('上書きできない（2回目）', async () => {
  await seed('pre', AB); await assertSucceeds(send({ s: S([50, 1], [3, 50]) }, { teams: AB }));
  await assertFails(send({ s: S([0, 50], [0, 50]) }, { teams: AB, by: 'b', pin: '222222', n: 'mmmmmmmmmm' }));
});
test('予選の1セット・3セット', async () => { await seed('pre', AB); await assertFails(send({ s: S([50, 1]) }, { teams: AB })); await assertFails(send({ s: S([50, 1], [3, 50], [50, 0]) }, { teams: AB })); });
test('2チームが50点', async () => { await seed('pre', AB); await assertFails(send({ s: S([50, 50], [3, 50]) }, { teams: AB })); });
test('51点', async () => { await seed('pre', AB); await assertFails(send({ s: S([51, 1], [3, 50]) }, { teams: AB })); });
test('全チーム失格・範囲外の失格', async () => {
  await seed('pre', AB);
  await assertFails(send({ s: [{ p: [50, 1], d: [0, 1] }, { p: [3, 50] }] }, { teams: AB }));
  await assertFails(send({ s: [{ p: [50, 1], d: [2] }, { p: [3, 50] }] }, { teams: AB }));
  await assertSucceeds(send({ s: [{ p: [40, 1], d: [1] }, { p: [3, 50] }] }, { teams: AB }));
});
test('2セット戦', async () => {
  await seed('f2', AB); await assertFails(send({ s: S([50, 1]) }, { teams: AB }));
  await seed('f2', AB); await assertSucceeds(send({ s: S([50, 1]), end: true }, { teams: AB }));
  await seed('f2', AB); await assertFails(send({ s: S([50, 1], [1, 50], [50, 2]) }, { teams: AB }));
});
test('3セット先取', async () => {
  await seed('k3', AB); await assertFails(send({ s: S([50, 1], [50, 2]) }, { teams: AB }));
  await seed('k3', AB); await assertSucceeds(send({ s: S([50, 1], [50, 2]), p: true }, { teams: AB }));
  await seed('k3', AB); await assertFails(send({ s: S([50, 1], [50, 2]), p: true, end: true }, { teams: AB }));
});
test('3チーム戦', async () => {
  await seed('t3f2', ABC); await assertSucceeds(send({ s: S([50, 1, 2], [3, 50, 1]) }, { teams: ABC }));
  await seed('t3f2', ABC); await assertFails(send({ s: S([50, 1], [3, 50]) }, { teams: ABC }));
});
test('決着の欄・対戦の並び・大会中でない・入力止め', async () => {
  await seed('pre', AB); await assertFails(send({ s: S([50, 1], [3, 50]), w: ['a', 'b'] }, { teams: AB }));
  await seed('pre', AB); await assertFails(send({ s: S([50, 1], [3, 50]) }, { teams: ['b', 'a'] }));
  await seed('pre', AB, 'pair'); await assertFails(send({ s: S([50, 1], [3, 50]) }, { teams: AB }));
  await seed('pre', AB, 'live', { lock: true }); await assertFails(send({ s: S([50, 1], [3, 50]) }, { teams: AB }));
});
test('参加者が読めるもの・読めないもの', async () => {
  await seed('pre', AB, 'wait');
  const pub = env.unauthenticatedContext().firestore();
  await assertSucceeds(getDoc(doc(pub, R + 'dconf/main')));
  await assertFails(getDoc(doc(pub, R + 'dm/m1')));
  await assertFails(getDoc(doc(pub, R + 'dconf/teams')));
  await seed('pre', AB, 'live');
  await assertSucceeds(getDoc(doc(pub, R + 'dm/m1')));
  await assertFails(getDoc(doc(pub, R + 'dsec/a')));
  await assertFails(getDoc(doc(pub, R + 'dproof/m1')));
  await assertFails(getDoc(doc(pub, R + 'dstaff/recv')));
  await assertFails(setDoc(doc(pub, R + 'dconf/main'), { phase: 'live' }));
});
test('運営（持ち主）は読み書きできる', async () => {
  await seed('pre', AB);
  const st = env.authenticatedContext('owner', OWNER).firestore();
  await assertSucceeds(getDoc(doc(st, R + 'dsec/a')));
  await assertSucceeds(setDoc(doc(st, R + 'dstaff/recv'), { t: { a: 1 } }));
});
test('配列の直下の配列は保存できない（運営でも）', async () => {
  await seed('pre', AB);
  const st = env.authenticatedContext('owner', OWNER).firestore();
  await assert.rejects(async () => setDoc(doc(st, R + 'dstaff/draft'), { g: { ex: [['a', 'b']] } }));
});
test.after(async () => { await env.cleanup(); });
