# 版2026.12.20-3：名前の見分け（県の印・見分けメモ・似た名前の注意）。運営の画面だけ
# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動
from playwright.sync_api import sync_playwright
res = []
def ok(c, label):
    res.append(bool(c)); print(('OK ' if c else 'NG ') + label)
with sync_playwright() as p:
    b = p.chromium.launch(); errors = []
    api = b.new_context().request; srv = 'http://localhost:8765/'
    api.get(srv + 'reset')
    R = 'staff/proto'
    roster = {R + '/roster/r1': {'name': 'はると', 'norm': 'はると', 'pref': 'tokushima', 'memo': 'GODの友達'},
              R + '/roster/r2': {'name': 'ゆうき', 'norm': 'ゆうき'},
              R + '/roster/r3': {'name': 'コトリン', 'norm': 'ことりん', 'pref': 'kagawa'}}
    api.post(srv + 'seed', data={R: {'currentEvent': 'e1'}, R + '/events/e1': {'status': 'open', 'name': '試験', 'rev': 'v0'}, **roster})
    def docs(): return api.get(srv + 'state').json()['docs']
    a = b.new_page(viewport={'width': 375, 'height': 800}); a.on('pageerror', lambda e: errors.append(str(e)))
    a.add_init_script("window.__FAKE_URL='http://localhost:8765';localStorage.setItem('tk_devName','t')")
    a.goto('http://127.0.0.1:8766/admin/'); a.wait_for_function("window.__tk.S.roster.length===3")
    a.click('.nb[data-ph=entry]'); a.wait_for_timeout(300)
    t = a.inner_text('#rList')
    ok('徳' in t and 'GODの友達' in t and '香' in t, '受付の候補に県の印と見分けメモ')
    # 並び順（この端末に覚える）
    def order(): return a.eval_on_selector_all('#rList .rcn', 'es=>es.map(e=>e.textContent.replace(/^[香徳高愛岡他]/,""))')
    a.click('#rSort [data-rs=kana]'); a.wait_for_timeout(200)
    ok(order() == ['コトリン', 'はると', 'ゆうき'], '50音順 ' + str(order()))
    a.click('#rSort [data-rs=pref]'); a.wait_for_timeout(200)
    ok(order() == ['コトリン', 'はると', 'ゆうき'], '県順（香川→徳島→なし）' + str(order()))
    a.reload(); a.wait_for_function("window.__tk.S.roster.length===3"); a.click('.nb[data-ph=entry]'); a.wait_for_timeout(300)
    ok(a.get_attribute('#rSort [data-rs=pref]', 'aria-pressed') == 'true', '並び順を覚えている')
    a.click('#rSort [data-rs=count]'); a.wait_for_timeout(200)
    # 似た名前：ハルド（はると と1文字違い）、ゆーき（のばす音）
    a.fill('#eq', 'ハルド'); a.wait_for_timeout(200)
    ok(a.is_visible('#simBox') and 'はると' in a.inner_text('#simBox'), '「ハルド」で、似た名前の「はると」を出す')
    ok('別の人として' in a.inner_text('#newAdd'), '似た名前があるときは「別の人として」受付')
    a.click('#simBox [data-sim="r1"]'); a.wait_for_timeout(200)
    ok(a.evaluate("!!window.__tk.S.sel.r1") and a.input_value('#eq') == '', '似た名前の人を押すと、その人を受付の候補に選ぶ')
    a.fill('#eq', 'ゆーき'); a.wait_for_timeout(200)
    ok('ゆうき' in a.inner_text('#simBox'), '「ゆーき」で「ゆうき」を出す（のばす音をそろえる）')
    a.fill('#eq', 'たろう'); a.wait_for_timeout(200)
    ok(a.is_hidden('#simBox'), '似ていない名前では出さない')
    # はじめての人に県とメモ
    a.select_option('#pPref', 'kochi'); a.fill('#pMemo', '高知の大学生')
    a.click('#newAdd'); a.wait_for_timeout(2000)
    nr = [v for k, v in docs().items() if '/roster/' in k and v.get('name') == 'たろう'][0]
    ok(nr.get('pref') == 'kochi' and nr.get('memo') == '高知の大学生', 'はじめての人の県とメモが名簿に入る')
    ok('高' in a.inner_text('#plist') and '高知の大学生' in a.inner_text('#plist'), '受付済みの一覧にも県の印とメモ')
    # 記録タブで、すでにいる人に付ける
    a.click('.nb[data-ph=rec]'); a.wait_for_timeout(300)
    a.locator('#recList [data-pp="r2"]').click(); a.wait_for_timeout(200)
    a.select_option('#ppPref', 'ehime'); a.fill('#ppMemo', '松山')
    a.click('#ppSave'); a.wait_for_timeout(2000)
    ok(docs()[R + '/roster/r2'].get('pref') == 'ehime' and docs()[R + '/roster/r2'].get('memo') == '松山', '記録タブで県とメモを直せる')
    a.fill('#recQ', '松山'); a.wait_for_timeout(300)
    ok('ゆうき' in a.inner_text('#recList'), '記録の検索はメモでも探せる')
    ok(a.evaluate("document.documentElement.scrollWidth<=innerWidth"), '横スクロールなし')
    ok(not errors, 'ページのエラーなし ' + str(errors[:2]))
    b.close()
print('合計', sum(res), '/', len(res))
