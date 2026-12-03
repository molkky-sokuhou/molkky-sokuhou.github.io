# 帳簿（徳モル出納帳・トリケラスリー精算）

- 徳モル出納帳：https://molkky-sokuhou.github.io/tokumol-choubo/
- トリケラスリー精算：https://molkky-sokuhou.github.io/torikera-seisan/
- 組み立て：`python3 choubo-src/build.py 版番号`（直すのは `choubo-src/template.html` と `build.py` の設定だけ。2つのフォルダはここから作られる）

## しくみ
- Firebase プロジェクト torikera3-afec3 に同居。保存先は `choubo/{tokumol|torikera}/entries/{id}` と `choubo/{book}/settings/main`
- Googleログイン。見る・記入するのは持ち主（maruokaken19871028@gmail.com）と `choubo_admin/members` の emails にある人だけ。追加と削除は持ち主がアプリの「まとめ・精算 → 設定」で行う（2つの帳簿で共通）
- ルールは torikera3 の `src/core.js` の RULES（版6から帳簿の分が入っている）。torikera3 の運営画面「システム」の「ルールを公開」で公開すると、帳簿の分も一緒に公開される。**RULES を書き換えるときは帳簿の分を消さないこと**
- 記入は電波がなくても端末にたまり、つながると送られる（「送信待ち」の印）
- 立て替え（支出で「〇〇が立て替えた」）と預かり（収入で「〇〇が預かった」）は、精算がすむまで「まとめ・精算」に出る
- 「記録をまとめて取り込む」：1行1件、`日付,区分,分類,内容,金額,お金,領収書,精算`（カンマかタブ）。「表計算ソフト用にコピー」の出力をそのまま戻せる
- 版：`version.json` を開いたとき・画面に戻ったとき・5分ごと・「最新にする」で確かめる
