/* エミュレーターに練習用の大会（box=test）のエントリーを入れる。本物の Firebase には触れない（FIRESTORE_EMULATOR_HOST を必ず付ける）
   使い方：エミュレーターを動かしたまま、別の窓で npm run seed */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
initializeApp({ projectId: 'demo-torikera3' });
const db = getFirestore();
const EX = Number(process.argv[2] || 60), BG = Number(process.argv[3] || 25);
const ent = (i, div, kind) => {
  const key = 'k' + String(i).padStart(3, '0') + 'x'.repeat(14);
  const d = { key, pool: div + '_' + kind, div, kind, no: (div === 'ex' ? 'E' : 'B') + i, seq: i, status: 'ok', wno: 0, rep: '代表' + i, phone: '0900000' + String(i).padStart(4, '0'), mail: 'p' + i + '@example.com', oc: 'oc' + i, pin: String(100000 + i), at: 1, sns: false, local: true };
  Object.assign(d, { name: (div === 'ex' ? '恐竜チーム' : 'はじめて') + i, kana: 'きょうりゅう' + String(i).padStart(3, '0'), nameKey: 'x' + i, m1: 'a', m2: 'b', m3: 'c' });
  return d;
};
const b = db.batch();
b.set(db.doc('t3staff/list'), { emails: ['staff2@example.com'], owner: 'owner@example.com' });
for (let i = 1; i <= EX; i++) { const d = ent(i, 'ex', 'team'); b.set(db.doc('t3/test/ent/' + d.key), d); }
for (let i = 1; i <= BG; i++) { const d = ent(100 + i, 'bg', 'team'); b.set(db.doc('t3/test/ent/' + d.key), d); }
await b.commit();
console.log('入れました：エキスパート', EX, '・ビギナー', BG, '（PINは 100000＋番号。例：恐竜チーム1 は 100001）');
