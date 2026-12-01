# トリケラスリー2歩目 エントリー（Firebase）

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
- 開いた直後に速く出すため、auth（ログイン）はメールのリンク・「申し込みの確認」・前にログインした端末（localStorage の t3_authed）のときだけ読み込む。最後に受け取った枠・一覧・受付設定を t3_cache_{box} に覚えておき、開いた直後に出す（個人の情報は覚えない）
- 運営メンバーは t3staff/list（持ち主はルールの __OWNER__ に入る）

## 直したら必ず
1. `python3 build.py 新しい版番号`（ページの上と下に版が出る。ホーム画面に追加したアプリも自動で切り替わる）
2. ルールを変えたら `RULES_NO` を上げ、運営画面の「システム」で公開する
3. `?fake=1` で、最後の1枠に2台が同時に申し込む・送信の返事が届かない・同じメールの申し込み を試す
