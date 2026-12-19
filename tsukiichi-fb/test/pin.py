# 版2026.12.20-1：当日PIN・回の名前・ページ内の確認・設定タブの並び
# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動
from playwright.sync_api import sync_playwright

res = []
def ok(c, label):
    res.append(bool(c)); print(('OK ' if c else 'NG ') + label)

with sync_playwright() as p:
    browser = p.chromium.launch()
    errors, dialogs = [], []
    def page(path, w=375):
        tab = browser.new_page(viewport={'width': w, 'height': 800})
        tab.on('pageerror', lambda e: errors.append(e.stack))
        tab.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
        tab.set_default_timeout(9000)
        tab.add_init_script("window.__FAKE_URL='http://localhost:8765';localStorage.setItem('tk_devName','test')")
        tab.goto('http://127.0.0.1:8766/' + path)
        return tab
    api = browser.new_context().request
    srv = 'http://localhost:8765/'
    api.get(srv + 'reset')
    path = 'staff/proto/events/e1'
    match = dict(a=1, b=2, c=1, r=1, k=1, ta=None, tb=None)
    event = dict(status='open', name='12/19 第4回', rev='v0', mt={'m1': match, 'm2': dict(match, r=2, b=3)},
                 assign={'p1': 1, 'p2': 2, 'p3': 3}, tm={'t1': {'name': '赤'}, 't2': {'name': '青'}, 't3': {'name': '白'}})
    api.post(srv + 'seed', data={'staff/proto': {'currentEvent': 'e1'}, path: event,
                                 'staff/proto/conf/info': {'開催日': '2027-01-31'},
                                 **{path + '/checkins/p' + str(i): {'name': n} for i, n in enumerate(['はる', 'ゆい', 'りく'], 1)}})
    def docs(): return api.get(srv + 'state').json()['docs']
    def attempt(**fields):
        w = dict(op='set', path=path + '/reports/m1', data=dict(dict(a=1, b=2, ta=50, tb=40, base=''), **fields))
        return api.post(srv + 'commit', data={'writes': [w]}).json()['ok']
    def pinok(pin, dev='abcdef0123456789'):
        w = dict(op='set', path=path + '/pinok/' + dev, data={'pin': pin, 'at': {'__ts': 1}})
        return api.post(srv + 'commit', data={'writes': [w]}).json()['ok']

    a = page('admin/')
    a.wait_for_function("window.__tk.S.events.e1 && window.__tk.S.cur==='e1'")
    # ---- 回の名前 ----
    a.click('.nb[data-ph=set]')
    a.wait_for_selector('#evNameAct .namehint')
    hint = a.inner_text('#evNameAct')
    ok('1/31 シーズン2 第' in hint, '開催日（1/31）から付けた名前を提案する：' + hint.split('「')[-1].split('」')[0])
    a.click('#evRename')
    a.click('#rnYes')
    a.wait_for_function("window.__tk.S.events.e1.name.startsWith('1/31 シーズン2 第')")
    ok(docs()[path]['name'].startswith('1/31 シーズン2 第'), '「回の名前を直す」でサーバーの名前が変わる')
    a.wait_for_timeout(400)
    ok(not a.locator('#evNameAct .namehint').count(), '直したあとは提案を出さない')
    # 抽選して発表した状態にする（名前はそのまま）
    cur = docs()[path]; cur.update(shown=True, drawId='d1', rev='vseed2')
    api.post(srv + 'seed', data={path: cur})
    a.wait_for_function("window.__tk.S.events.e1.shown===true && window.__tk.S.events.e1.rev==='vseed2'")
    # ---- 設定タブの並び・ボタン ----
    heads = a.eval_on_selector_all('#ph-set > .box > h2.h', 'es=>es.map(e=>e.textContent.trim())')
    ok(heads == ['次の大会', '会場', '大会を終える', '過去の結果'], '設定タブの並び ' + str(heads))
    ok(a.is_hidden('#evNew') and a.is_visible('#finishEvent'), '受付中は「次の回を始める」を出さず、「大会を終える」の枠に終了ボタン')
    ok(a.evaluate("document.documentElement.scrollWidth<=innerWidth"), '設定タブに横スクロールがない')
    hs = a.evaluate("[...document.querySelectorAll('#ph-set .actions.pair')].filter(x=>x.offsetParent).map(x=>[...x.children].map(b=>Math.round(b.getBoundingClientRect().height)))")
    ok(all(len(set(h)) == 1 for h in hs), '並んだボタンの高さがそろう ' + str(hs))
    # ---- 当日PIN ----
    a.click('.nb[data-ph=game]')
    ok(a.is_visible('#endGame') and a.is_visible('#finishGame'), '試合タブにも「大会を終える」の枠')
    a.wait_for_timeout(1500)  # 抽選の状態を書き込んだ直後の受信を待つ
    a.click('#reportToggle')
    a.wait_for_function("window.__tk.S.events.e1.reportOpen && /^[0-9]{4}$/.test(window.__tk.S.events.e1.pin||'')")
    a.wait_for_function("!window.__tk.unsent().length")
    for _ in range(40):
        pin = docs()[path].get('pin')
        if pin: break
        a.wait_for_timeout(250)
    a.wait_for_selector('#pinShow .pinnum >> text=' + pin)
    ok(True, '「参加者の入力を開始」でPINを自動で作り、大きく出す')
    # ---- ページ内の確認（ブラウザの確認窓を使わない） ----
    a.wait_for_function("document.querySelectorAll('#rotateFrom option').length>1")
    a.select_option('#rotateFrom', index=1)
    a.click('#rotateGo')
    a.wait_for_selector('#askYes')
    ok('コート' in a.inner_text('#sheet'), 'コート交代の確認はページ内に出る')
    a.click('#askNo')
    ok(not a.evaluate("__tk.S.events.e1.rotation"), '「やめる」でコートは変えない')
    a.wait_for_function("window.__tk.publicData().state.pinOn===true")
    a.wait_for_timeout(2500)
    body = docs()['public/tsukiichi_proto']['body']
    ok('"pinOn":true' in body and '"pin":' not in body, '公開データにはPINの数字を入れない')
    wrong = '0000' if pin != '0000' else '1111'
    ok(not attempt() and not attempt(pin=wrong), 'PINなし・違うPINの送信はサーバーで断る')
    ok(not pinok(wrong) and pinok(pin), 'PINの確かめ：合うときだけ書ける')

    v = page('')
    v.click('#t-team')
    v.wait_for_selector('.daypin')
    v.fill('#dayPin', wrong)
    v.click('#dayPinGo')
    v.wait_for_selector('#dayPinMsg >> text=違います')
    ok(True, '違うPINは「違います」')
    v.fill('#dayPin', pin)
    v.click('#dayPinGo')
    v.wait_for_selector('.daypin-ok')
    ok(not v.locator('.daypin').count(), '正しいPINで入力欄が消え、入れたことを出す')
    v.click('[data-pick="1"]')
    v.click('.next .row [data-report="m1"]')
    ok('対戦相手と点数を確認し合って' in v.inner_text('#sheet .sendwarn'), '送信画面に「対戦相手と点数を確認し合って」の警告')
    ok(not v.locator('#reportPin').count(), 'PINを入れた端末の送信画面にはPIN欄を出さない')
    v.fill('#reportA', '50'); v.fill('#reportB', '31')
    v.click('#reportSend')
    v.wait_for_selector('#reportSend', state='hidden')
    a.wait_for_function("window.__tk.S.events.e1.mt.m1.ta===50")
    ok(True, 'PIN付きの送信が順位に入る')
    v.click('#reportCancel')

    # PINを入れていない端末：送信画面でPINを入れる
    w2 = page('')
    w2.click('#t-team'); w2.click('[data-pick="3"]')
    w2.click('.next .row [data-report="m2"]')
    ok(w2.locator('#reportPin').count() == 1, 'PINを入れていない端末は、送信画面にPIN欄')
    w2.fill('#reportPin', wrong); w2.fill('#reportA', '20'); w2.fill('#reportB', '50')
    w2.click('#reportSend')
    w2.wait_for_selector('#reportMsg >> text=違います')
    ok(path + '/reports/m2' not in docs() and docs()[path]['mt']['m2']['ta'] is None, '違うPINでは送らない')
    w2.fill('#reportPin', pin)
    w2.click('#reportSend')
    w2.wait_for_selector('#reportSend', state='hidden')
    a.wait_for_function("window.__tk.S.events.e1.mt.m2.ta===20")
    ok(True, '送信画面でPINを入れても送れる')
    w2.click('#reportCancel')

    # 運営の端末が参加者画面のデータを書き直すまで待つ
    import json as _j
    for _ in range(60):
        _b = _j.loads(docs()['public/tsukiichi_proto']['body'])
        if all(m['totalA'] != '' for m in _b['state']['matches'] if m['id'] in ('m1', 'm2')): break
        a.wait_for_timeout(250)
    # 端末に保存できない（プライベートブラウズなど）ときも、正しいPINで送れる
    w3 = browser.new_page(viewport={'width': 375, 'height': 800})
    w3.on('pageerror', lambda e: errors.append(e.stack))
    w3.set_default_timeout(9000)
    w3.add_init_script("window.__FAKE_URL='http://localhost:8765';const _s=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='tk_pin')throw new Error('quota');return _s.call(this,k,v)}")
    w3.goto('http://127.0.0.1:8766/')
    w3.click('#t-team'); w3.wait_for_selector('.daypin')
    w3.fill('#dayPin', pin); w3.click('#dayPinGo'); w3.wait_for_selector('.daypin-ok')
    w3.click('[data-pick="2"]'); w3.click('#headReload'); w3.wait_for_timeout(800)
    w3.click('[data-report="m1"]')
    ok(not w3.locator('#reportPin').count(), '保存できない端末でも、入れたPINはページを閉じるまで使える')
    w3.fill('#reportA', '44'); w3.fill('#reportB', '30'); w3.click('#reportSend')
    w3.wait_for_selector('#reportSend', state='hidden')
    a.wait_for_function("window.__tk.S.events.e1.mt.m1.ta===44")
    ok(True, '保存できない端末からも、正しいPINで訂正を送れる')
    w3.click('#reportCancel')
    # 回の番号：開催日を含めて1日1回で数える
    n1, n2, n0 = a.evaluate("()=>[__tk.seasonNo('2027-01-31'),__tk.seasonNo('2027-02-28'),__tk.seasonNo('2025-11-22')]")
    ok(n1 == n2 == 2 and n0 == 1, '回の番号は、その日までに開いた日の数（記録のない先の日はどれも次の回：1/31→%d、2/28→%d、シーズン第1回の日→%d）' % (n1, n2, n0))
    # PINを作り直すと、古いPINの端末は入れ直し
    a.click('#pinMake')
    a.click('#askYes')
    a.wait_for_function("window.__tk.S.events.e1.pin && window.__tk.S.events.e1.pin!=='%s'" % pin)
    a.wait_for_function("window.__tk.publicData().state.pinId===window.__tk.S.events.e1.pinId")
    a.wait_for_timeout(2600)
    v.click('#headReload'); v.wait_for_timeout(800)
    ok(v.locator('.daypin').count() == 1, 'PINを作り直すと、参加者の端末にPIN欄が戻る')
    ok(not pinok(pin), '古いPINはもう通らない')
    # PINなしにする
    a.click('#pinOff'); a.click('#askYes')
    a.wait_for_function("!window.__tk.S.events.e1.pin")
    a.wait_for_timeout(2600)
    ok(attempt(ta=12, tb=34, base=docs()[path]['mt']['m1'].get('version', '')), 'PINなしにすると、PINなしの送信が通る')

    ok(not dialogs, 'ブラウザの確認窓を使っていない ' + str(dialogs))
    ok(not errors, 'ページのエラーなし ' + str(errors[:2]))
    browser.close()
print('合計', sum(res), '/', len(res))
