# エミュレーターでの試験（トリケラスリー2歩目）

本物の Firebase（torikera3-afec3）は使わず、Google公式の **Firebase Emulator Suite** を自分のパソコンで動かして試す。
本物の運営名簿・ルールはゆるめない（テスト用に運営へ入れるようにするのは、イタズラ対策の穴になるのでしない）。
エミュレーターのログインは偽アカウントなので、運営画面にも入って通しで確かめられる。

## 用意（1回だけ）
- Java 11 以上と Node 18 以上
- `cd torikera3/emu && npm install`
- ページ（`?emu=1`）・エミュレーター・練習データ・ルールの試験は、どれもプロジェクト名 `demo-torikera3` を使う（本物の torikera3-afec3 には触れない）

## 1. ルールの試験（自動）
```
cd torikera3/emu
npm run test:rules
```
`firestore.rules` は `torikera3/build.py` が書き出した本物と同じルール（持ち主だけ試験用の owner@example.com）。
ルール（src/dayrules.js・src/core.js の RULES）を直したら、先に `python3 build.py 版` を実行する。

## 2. 画面の通し試験（手で・ブラウザ）
窓を3つ使う。
1. `cd torikera3/emu && npm run emu`（Firestore 8080・Auth 9099・確認用の画面 http://127.0.0.1:4000）
2. `cd torikera3/emu && npm run seed`（練習用の大会 box=test に、エキスパート60・ビギナー24チームを入れる。数は `node seed.mjs 15 10` のように変えられる。PINはエキスパート 100000＋番号、ビギナー 100100＋番号。受付期間と枠の数も入るので、エントリーページ http://localhost:8000/torikera3/?emu=1&box=test からの申し込みも試せる。申し込みは運営にログインしていない窓（シークレット窓など）で）
3. リポジトリのいちばん上で `python3 -m http.server 8000`

開くページ（`?emu=1` は localhost で開いたときだけ効く。本番の URL では効かない）：
- 運営：http://localhost:8000/torikera3/taikai/admin/?emu=1&box=test
  - 「Googleでログイン」→ エミュレーターの画面で「Add new account」→ メール `owner@example.com`（持ち主）
  - 2台目の運営を試すときは、別のブラウザ（またはシークレット窓）で `staff2@example.com`
- 参加者：http://localhost:8000/torikera3/taikai/?emu=1&box=test

## 3. 画面の通し試験（自動）
運営2台・参加者3台を自動で動かして、下の「通しで確かめる順番」の1〜3と、練習データを消すまでを確かめる（23項目）。
- 用意：`npm pack firebase@13.2.0 && mkdir -p .fb && tar xzf firebase-13.2.0.tgz -C .fb`（ページが読む Firebase の部品。ネットにつながらない場所用）と Playwright
- `npm run emu` を動かし、リポジトリのいちばん上で `python3 -m http.server 8000 --bind 127.0.0.1`、ここで `node flow_test.mjs`
- 運営のログインは、localStorage の `t3_emu_email` に入れた偽アカウントで、エミュレーターの画面を通さずに入る（`?emu=1` で localhost のときだけ）

## 通しで確かめる順番
1. 運営：「当日の準備を始める」→ 準備タブ「抽選で組み合わせを作る」→「この組み合わせを公開する」→ 段階を「大会中」
2. 参加者：チームを選び、正しいPINで結果を入れる（登録完了）。違うPINでPINを聞き直す。2つの窓で同じ試合に違う結果 → 後の人に「別の結果」
3. 運営2台：片方で「予選を確定」の確認窓を開いたまま、もう片方で予選の結果を1つ直す → 確定が止まる（「確かめ直してください」）
4. 運営：受付・回を終える・本戦の結果・決着・結果の公開まで
5. 終わったら、エミュレーターを止めるだけで全部消える（本物には何も残らない）
