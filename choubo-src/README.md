# 帳簿（徳モル出納帳・トリケラスリー精算）

- 徳モル出納帳：https://molkky-sokuhou.github.io/tokumol-choubo/
- 大会精算：https://molkky-sokuhou.github.io/taikai-seisan/（上で大会を切り替える。`?t=大会のid` で開く大会を指定。旧 `torikera-seisan/` はここへ移る）
- 組み立て：`python3 choubo-src/build.py 版番号`（直すのは `choubo-src/template.html` と `build.py` の設定だけ。2つのフォルダはここから作られる）

## しくみ
- Firebase プロジェクト torikera3-afec3 の、帳簿専用のデータベース `choubo`（トリケラスリーのエントリーの (default) とは別。ルールも別）。保存先は `choubo/{tokumol|大会のid}/entries/{id}`（トリケラスリー2歩目の id は torikera）。大会の一覧は `choubo/_index` の taikai（id・name・done） と `choubo/{book}/settings/main`
- Googleログイン。見る・記入するのは持ち主（maruokaken19871028@gmail.com）と `choubo_admin/members` の emails にある人だけ。追加と削除は持ち主がアプリの「まとめ・精算 → 設定」で行う（2つの帳簿で共通）
- ルールは `template.html` の RULES と RULES_NO。持ち主がログインしたとき本番のルールが古ければ（rulesVer/版 が読めない）「ルールを公開」の画面が出て、押すと Firebase Rules API で `releases/cloud.firestore/choubo` に公開する（トリケラの運営画面と同じ仕組み。公開ボタンのクライアントIDは choubo_admin/deploy、なければトリケラの t3/live/conf/deploy から読む）。ルールを変えたら RULES_NO を上げる
- 記入は電波がなくても端末にたまり、つながると送られる（「送信待ち」の印）
- 立て替え（支出で「〇〇が立て替えた」）と預かり（収入で「〇〇が預かった」）は、精算がすむまで「まとめ・精算」に出る
- 「記録をまとめて取り込む」：1行1件、`日付,区分,分類,内容,金額,お金,領収書,精算`（カンマかタブ）。「表計算ソフト用にコピー」の出力を戻せる。ただし受け渡し・金庫から払った分・金庫で精算した分は、もう一方の帳簿と組になっているので取り込まない（理由つきで飛ばす）
- 版：`version.json` を開いたとき・画面に戻ったとき・5分ごと・「最新にする」で確かめる
- デモ：URLに `?demo=1` を付けると、Firebaseにつながず、サンプルの記録入りで開く（保存されない）
- 帳簿どうしの連動：徳モルの「大会との受け渡し」（どの大会かを選ぶ）と大会精算の「会との受け渡し」は、同じ id で両方の帳簿に反対向き（支出⇔収入）に入る（`link` に相手の帳簿の id）。直す・消すも両方まとめて行う（writeBatch）。トリケラの「まとめ」では、受け渡しを除いた「大会そのものの収支」も出す
- お金の置き場所（版 2026.12.03-9〜）：大会精算の「払った元」は、大会の封筒（fund、旧名「大会のお金」も封筒として読む）／徳モルの金庫（kinko）／人（立替・預かり）。金庫を選んだ記録は、同じ id で徳モル出納帳に同じ向きで写す（`mirror` に大会の id。徳モル側では直せない）
- 大会の精算で「受け渡しが済んだ」を押すと、封筒から返したか金庫から返したかを選ぶ（`settledFrom`・`settleId`）。金庫なら差し引きの額を徳モル出納帳に `settleId` の id で入れる。「精算を取り消す」は同じ settleId をまとめて戻し、徳モル側の記録も消す
- 予算は大会の文書（choubo/_index/taikai/{id}）の budget。まとめに「大会そのものの収支」「予算・使った額・残り」「封筒にあるはずの額」「徳モルの金庫から出した額」を出す
- 置き場所（版 2026.12.03-11〜）：徳モル出納帳のお金は「金庫（現金）」と「銀行口座」（`CFG.places`。旧名「会のお金」は金庫として読む）。区分「移動」（type: move、who＝元・to＝先）で置き場所を変える。まとめに置き場所ごとの「あるはずの額」（はじめの残高 openings＋出入り＋移動＋そこで精算した分）。精算では金庫か口座かを選ぶ（settledFrom に置き場所の名前）
- 大会精算の払った元に「徳モルの口座」も（`CFG.kinkos` で徳モル側の置き場所に対応。settledFrom は kinko／bank）
