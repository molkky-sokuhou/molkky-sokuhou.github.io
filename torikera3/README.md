# トリケラスリー2歩目 エントリー・大会当日（Firebase）

- 参加者の画面：`index.html`（https://molkky-sokuhou.github.io/torikera3/）
- 運営画面：`admin/index.html`（運営メンバーのGoogleアカウントでログイン）
- プレビュー：`?box=test`（本番とは別の置き場所 t3/test。受付前でも申し込める）
- 練習（Firebaseにつながない模擬サーバー）：`?fake=1`（このブラウザの中だけ）
- 組み立て：`python3 build.py 版番号`（直すのは `src/` だけ。`index.html` と `admin/index.html` は組み立てでできる）
- 大会要項：`youkou-ex.html`・`youkou-bg.html`

## しくみ
- Firebase プロジェクト torikera3-afec3（Blaze）。Cloud Functions は使わない。守りは Firestore のルール（`src/core.js` の RULES）
- 申し込みは1回のトランザクションで、枠（t3/{box}/pools/{部門_種類}）の数え直しと、申込（ent）・公開用（pub）・メールの重複よけ（mail）・チーム名の重複よけ（name）を書く。ルールで、枠の数と申込の状態がそろっていない書き込みは断る
- 枠に空きがあり、キャンセル待ちがいないときだけ「確定」。それ以外は「キャンセル待ち」（追い越しなし）。繰り上げは運営が先頭から行う
- 申込の key は端末で作る。通信が切れて送り直したときは、同じ key の公開用データがあれば最初の受付を返す
- 申込の内容・PIN・オープンチャットの案内は、登録メールに届くリンク（Firebase Authentication のメールリンク）で開く。オープンチャットのリンク（t3/{box}/sec/oc）は参加が確定した人だけ読める
- 受付開始・締め切り・停止は t3/{box}/conf/entry。判定はサーバーの時刻（ルールの request.time）
- 徳島県民の先行受付：受付開始（openAt）から一般受付（generalAt。なければ 2027-01-26 6:00）までは、県民の条件にチェックした申し込み（ent の local が true）だけ。ルールの localOk で止める。プレビュー（box=test）も、受付開始は見ないが、この区切りは本番と同じ。枠は分けない
- 先行受付の上限（ルールの版5）：一般受付の前は、各枠の確定が先行の上限（pools の localCap。なければ 27・9・11・5）に届くまで。届いたらキャンセル待ちにもせず止める（ルールの preOk）。一般受付のあとは使わない。運営画面の「設定」の枠の欄で変える
- ルールが古くて運営メンバーの名簿が読めないとき：この端末で前に運営画面へ入れた持ち主（アドレスの指紋 t3_owner_fp が同じ）なら、「システム」の「ルールを公開」だけを出す。模擬サーバーでは localStorage の t3_fake_rules_no で公開済みの版を変えて試せる
- 開いた直後に速く出すため、auth（ログイン）はメールのリンク・「申し込みの確認」・前にログインした端末（localStorage の t3_authed）のときだけ読み込む。最後に受け取った枠・一覧・受付設定を t3_cache_{box} に覚えておき、開いた直後に出す（個人の情報は覚えない）
- 申込の一覧の読み取りを減らす（2026-12-08）：運営画面を開いている間、申込（ent）の一覧から公開一覧のまとめ t3/{box}/conf/pubsum（rows と upto）を自動で書く（変化から10秒後）。参加者はまとめ1件と、pub のうち at か u（運営の取り消し・繰り上げ・名前の変更で付ける時刻）が upto 以降の文書だけを購読する。まとめがなければ従来どおり全部。試験 `python3 test/pubsum.py`
- 版の確認は version.json（build.py が index.html と admin/ の両方に書く）。文字（Webフォント）は画面を出したあとに読む
- 運営メンバーは t3staff/list（持ち主はルールの __OWNER__ に入る）

- 帳簿（徳モル出納帳・トリケラスリー精算）は同じプロジェクトの別のデータベース `choubo` にあり、ルールも別（帳簿アプリから公開）。版6で一時的に帳簿のルールをここに入れたが、版7で外した

## 直したら必ず
1. `python3 build.py 新しい版番号`（ページの上と下に版が出る。ホーム画面に追加したアプリも自動で切り替わる）
2. ルールを変えたら `RULES_NO` を上げ、運営画面の「システム」で公開する
3. `?fake=1` で、最後の1枠に2台が同時に申し込む・送信の返事が届かない・同じメールの申し込み を試す

## 大会当日（2026-12-08〜）
- 参加者の当日ページ：`taikai/`（https://molkky-sokuhou.github.io/torikera3/taikai/ 。エントリーのページとはお互いにリンクしない）
- 当日の運営画面：`taikai/admin/`（エントリーと同じ運営メンバーの名簿）
- 練習：`?box=test`（練習用の大会。運営画面の「システム」で練習データを消せる）、模擬サーバー：`?fake=1`
- 直すのは `src/` の `engine.js`（計算）・`daycommon.js`（共通の部品）・`day.*`（参加者）・`dadmin.*`（運営）・`dstyle.css`・`dayrules.js`（ルール）。`build.py` で組み立てる
- データ（t3/{box}/ の下）：`dconf/main`（段階・お知らせ・時刻・ミニゲーム・試合表の版 mver）、`dconf/teams`・`ties`・`final`・`board_ex`・`board_bg`、`dm/{試合}`、`dproof/{試合}`・`dsec/{チーム}`・`dstaff/{…}`（運営だけ）
- 結果の保存の形：`res.s = [{ p:[得点…], d:[失格…] }…]`（Firestore は配列の直下に配列を置けない）。画面と計算は `decRes`／`encRes` で `s:[[…]]`・`dq` の形に変える
- 参加者の結果の守りはルール（DAY_RULES）だけ：大会中・まだ結果がない・入力止めでない・今の対戦と同じ・PIN（dproof と dsec の照合）・得点の形。サーバーの処理（Cloud Functions）は使わない
- 運営画面が開いている間、勝ち上がりと試合一覧のまとめを自動で書く（トランザクション）
- ルールの版8（大会当日を足した）。公開はエントリーの運営画面の「システム」で
- 試験：`node test/engine_test.js`（計算）・`node test/rules_test.js`（ルールの模擬）・`python3 test/day.py`（通し）・`python3 test/day_big.py`（60・25チーム）。画面の写しは test/shots/（git に入れない）
- チャッピーのレビュー：html-studio の 057〜062

## エミュレーターで通す（本物の Firebase に書かずに、本物のルールで試す）
- `?emu=1` を付けると、この端末の Firebase エミュレーター（127.0.0.1 の 8080・9099）につなぐ。運営のログインは試験用のアドレス（localStorage の `t3_emu_email`。なければ owner@example.com）
- 手順（`test/emu/` で）：`npm i firebase-tools@13` → `npm pack firebase@13.2.0 && mkdir .fb && tar xzf firebase-13.2.0.tgz -C .fb`（`.fb/package/`）→ `node mkrules.js` → `npx firebase emulators:start --only firestore,auth --project torikera3-afec3`。別の窓で、リポジトリの一番上で `python3 -m http.server 5005 --bind 127.0.0.1`、`node emu_test.js`
- 確かめること：運営の名簿・当日の準備→抽選・公開→大会中・参加者のPINと結果の形・2台の同時入力・運営2台の確定の止まり方・練習データを消す（23項目）
- 申し込み（エントリーページから）はエミュレーターでは通らなかったので、運営として直接書いている（本物では通る。理由は未確認）
