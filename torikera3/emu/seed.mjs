/* エミュレーターに練習用の大会（box=test）のエントリーを入れる。本物の Firebase には触れない（FIRESTORE_EMULATOR_HOST を必ず付ける）
   使い方：エミュレーターを動かしたまま、別の窓で npm run seed */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
if (!/^(127\.0\.0\.1|localhost):/.test(process.env.FIRESTORE_EMULATOR_HOST)) throw new Error('エミュレーター（127.0.0.1）以外には書きません');
/* ページ（?emu=1）・エミュレーター・ルールの試験と同じ demo-torikera3 に入れる */
initializeApp({ projectId: 'demo-torikera3' });
const db = getFirestore();
const EX = Number(process.argv[2] || 60), BG = Number(process.argv[3] || 25);
const ent = (i, div, kind) => {
  const key = 'k' + div + String(i).padStart(3, '0') + 'x'.repeat(14);
  const d = { key, pool: div + '_' + kind, div, kind, no: (div === 'ex' ? 'E' : 'B') + i, seq: i, status: 'ok', wno: 0, rep: '代表' + i, phone: '0900000' + String(i).padStart(4, '0'), mail: div + i + '@example.com', oc: 'oc' + i, pin: String(100000 + i), at: 1, sns: false, local: true };
  Object.assign(d, { name: (div === 'ex' ? '恐竜チーム' : 'はじめて') + i, kana: 'きょうりゅう' + String(i).padStart(3, '0'), nameKey: div + i, m1: 'a', m2: 'b', m3: 'c' });
  return d;
};
const b = db.batch();
b.set(db.doc('t3staff/list'), { emails: ['staff2@example.com'], owner: 'owner@example.com' });
for (let i = 1; i <= EX; i++) { const d = ent(i, 'ex', 'team'); b.set(db.doc('t3/test/ent/' + d.key), d); }
for (let i = 1; i <= BG; i++) { const d = ent(i, 'bg', 'team'); d.pin = String(100100 + i); b.set(db.doc('t3/test/ent/' + d.key), d); }
/* エントリーページからの申し込みも試せるように、受付期間（一般受付まで始まっている）と枠の数を、入れたチームの数に合わせる */
b.set(db.doc('t3/test/conf/entry'), { openAt: 1, closeAt: 0, generalAt: 1, stopped: false }, { merge: true });
const pool = (n, cap) => ({ cap: Math.max(cap, n + 10), conf: n, wait: 0, seq: n, wseq: 0, last: '', q: [] });
b.set(db.doc('t3/test/pools/ex_team'), pool(EX, 54)); b.set(db.doc('t3/test/pools/bg_team'), pool(BG, 22));
b.set(db.doc('t3/test/pools/ex_solo'), pool(0, 18)); b.set(db.doc('t3/test/pools/bg_solo'), pool(0, 9));
await b.commit();
console.log('入れました：エキスパート', EX, '・ビギナー', BG, '（PINはエキスパート 100000＋番号、ビギナー 100100＋番号。例：恐竜チーム1 は 100001、はじめて1 は 100101）');
