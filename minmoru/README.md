# みんもる（週末の汎用モルック大会システム）

- 1日の流れ：名簿に人を登録 → 人数（個人・ペア・チーム）→ 組（ランダム／決めて組む）→ 形式 → 試合の形 → 本戦 → 確認。ゲームは何回でも選び直せる。途中の変更は「これからの試合だけ」に効く
- 参加者画面 `index.html`・運営画面 `admin/index.html`・試し `preview.html`（練習モード固定、参加者⇔運営の切り替えと「電波を切る」つき）
- 組み立て：このフォルダで `python3 build.py 版番号 .`（公開するファイルをここに作る）。直すのは `src/` だけ
  - `engine.js` 組み合わせ（総当たり・組分け・ラウンド数指定の2/3チーム戦・トーナメント）、試合の勝ち負け、順位
  - `core.js` 設定の既定値・大会の読み解き（derive）・本戦進出・最終順位
  - `ops.js` 運営の操作（サーバーの今の中身から新しい中身を作る。条件が合わなければ止める）
  - `backend.js` 保存先（練習＝この端末の localStorage／本番＝Firebase）
  - `app.js` 参加者画面・結果の入力と送信（端末にとっておき、届くまで送り直す）
  - `admin.js` 運営画面・Firestore のルール（rulesText）とルールの公開ボタン
  - `cards.js` 結果の画像（成績表・全試合・リーグ表）
- `firebase-config.json` があれば本番の設定として埋め込む（なければ参加者画面は「準備中」、運営画面は練習だけ）
- 公開の前に必ず：`python3 test/ios_fields.py`（iPhoneの日付欄のはみ出し）と `python3 test/live_gate.py`（本番の画面・「最新にする」）
- 順位は勝率（勝ち＋引き分け半分 ÷ 試合数）でも決められる。`cfg.minG`＝順位に入る最低の試合数（届かないチームは rank・place が null で最後に並ぶ。画面は「—」）
- 画面は続けて押しても拡大しない（`touch-action: manipulation`）。入力欄は16px以上を保つ（小さいとiPhoneが拡大する）。`python3 test/no_zoom.py` で確かめる
- 試験：`node test/engine.test.js`、`node test/ops.test.js`（形式×試合の形×本戦の分け方×人数の通しと、途中変更400通り）、`out/` を http で出してから `python3 test/flow.py`

## データ（Firestore）
- `pub/t`：その日の名簿といまのゲーム、終わったゲームのまとめ（past）。`pub/g番号`：終わったゲームの全試合（見たいときだけ1回読む）。運営は丸ごと書く。参加者は1試合分だけ、`log/{op}` と一緒に、開いたときの版（v）から
- `sec/pin`：今日のPIN（運営だけ）。`sec/presets`：型
- `log/{op}`：参加者の送信の記録（PINをルールで照合）。`pk/{id}`：PINの確かめ
- 1日分だけ持つ。「新しい日を始める」で前の日の記録は消える

## Firebase の準備（1回だけ）
1. Firebase で新しいプロジェクト（無料の Spark のまま）
2. Firestore Database を作る（本番モード・asia-northeast1）
3. Authentication でメール/パスワードを有効にし、ユーザー `unei@minmoru.example` を作る（パスワード＝運営パスコード）
4. ウェブアプリを登録して firebaseConfig を `firebase-config.json` に
5. Google Cloud で OAuth の同意画面（外部・テスト中・テストユーザーに持ち主）とウェブのクライアントID（JavaScript 生成元 https://molkky-sokuhou.github.io）→ 運営画面のシステムタブで保存して「ルールを公開」
