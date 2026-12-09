# 引き継ぎメモ（molkky-sokuhou の速報ページ）

このリポジトリは、丸岡さん（マルック）が、他の主催者のモルック大会スプレッドシートを
参加者向けに見やすくした「非公式の速報ページ」を置く場所です。GitHub Pages で公開しています。

- 公開URL：https://molkky-sokuhou.github.io/（大会ごとのフォルダ）
- 香川大会：`kagawa4/`（2026-11-22 開催。翌日の11/23に削除済み。中身はGitHubの履歴に残っているので、スポンサー帯などの作りを参考にするときは履歴から見る）
- 玉野大会：`tamano4/`（2026-11-23 開催。翌日の11/24に削除済み。作りは履歴から見る）
- えひめ大会：`ehime6/`（2026-11-28・29 開催。翌日の11/30に削除済み。シートの読み方（空の列を飛ばす対策など）は履歴から見る）
- 月いちモルック 受付の試作（Firebase）：`tsukiichi-fb/index.html`（2026-11-24〜。新システムのテスト。Firebaseプロジェクト tsukiichi-molkky の staff/proto に保存。名簿は架空の24人。トップの index.html には載せない。月いち専用の置き場所ができたら移す）
- 帳簿（徳モル出納帳 `tokumol-choubo/`・大会精算 `taikai-seisan/`。旧 `torikera-seisan/` は大会精算へ移すだけのページ）：2026-12-03〜。大会のフォルダではないので消さない。作りは `choubo-src/README.md`
- 渦潮 エントリー・当日（Firebase）：`uzushio/`（2026-12-05〜。テスト中。元のソースは非公開の html-studio の uzushio-firebase/。ここで直接直さず、そちらで `node build.js 版番号` して出力をここに置く。トップの index.html には載せない。練習は `?fake=1`）
- 渦ノ極の日程調整：`uzushio/nittei/`（2026-12-09〜。出場者に行ける日を○△×で聞く別ページ。元のソースは html-studio の uzushio-firebase/nittei/src.html。`node nittei/build.js 版番号`。決定後もしばらく消さない）
- トリケラスリー2歩目（Firebase）：`torikera3/`（エントリー＋大会当日。当日ページは `torikera3/taikai/`、運営は `taikai/admin/`。作りは `torikera3/README.md`。2027-03-27 の大会のあとも、記録のためすぐには消さない。トップの index.html には載せない）
- 汎用ビューア：`viewer/index.html`（どのシートでもURLを貼れば表になる試作）
- 大会の翌日に、その大会のフォルダとトップ `index.html` のリンクを消す決まり

## しくみ
- 1ファイルのHTML（CSS・JSも中に全部ある）。サーバーなし・ログインなし。
- ブラウザが Google スプレッドシートを直接読む（gviz：`/gviz/tq?tqx=out:json&headers=0&sheet=タブ名&range=…`）。
  シートは「リンクを知っている全員が閲覧可」。1分ごとに自動更新、「最新にする」ボタンあり。
- シートのIDは `SHEET_ID` に、そのまま見えない形（逆順＋base64）で入れてある。画面に元のシートのURLを出さない決まり。
- タブ名は完全一致が必要。違うと最初のタブが返ってくるので、中身に目印の言葉があるかで確かめている（`TABS` の `sign`）。

## よくある編集
### スポンサー（香川大会で使った作り。香川のページは削除済み）を増やす・減らす・並べ替える
1. ロゴ画像を `kagawa4/sponsors/` に入れる（横480px程度のJPG/PNG。ロゴは加工しない）
2. `kagawa4/index.html` の `var SPONSORS = [ ... ]` に1行足す（`file` はファイル名、`name` は会社名）
3. ロゴは、画面下のタブの上にある「協賛」の帯（右から左へずっと流れる）と、「会場・ルール」の協賛一覧に自動で出る

### 文言を変える
- 結果の出し方（香川）：`function submitBox`
- 結果送信フォーム（玉野）：`FORM_URL` と `FORM_ROUND`、`function sendBox`
- 時間割（玉野）：`var SCHEDULE`／香川はシートの「タイムスケジュール」タブから読む
- 大会日：`var TOUR_DAY`（「いまの試合」と進み具合の帯に使う）

## 直したら必ず
1. `var VERSION = '…'` を新しくする（ページのいちばん下に出る。古い版が出ていないか確かめるため）
2. JavaScript の書きまちがいがないか確かめる（1か所でも壊れると、ページが真っ白になる）
   `node -e "const s=require('fs').readFileSync('kagawa4/index.html','utf8');new Function(s.slice(s.indexOf('<script>')+8,s.lastIndexOf('</script>')));console.log('ok')"`
3. スマホ幅（375px）で開いて、横にはみ出さないか、明るい画面・暗い画面の両方で読めるかを見る
4. 公開は main に push。反映まで数分かかる

## 守っている決まり（丸岡さんの希望）
- 明るい画面・暗い画面の切り替えボタンを、いちばん上のいつも見える所に置く
- 「非公式の速報」であることを出す。正式な案内は大会本部
- 日本語が単語の途中で改行されないように（`word-break: keep-all` と `<wbr>`）
- 文字は16px以上が基本。屋外で読めるように
- 検索に出さない（`noindex`）
- 結果の出し方は大会のレギュレーションに合わせる（フォーム／本部へシート提出 など）
