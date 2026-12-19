# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    errors = []
    def page(path):
        tab = browser.new_page(viewport={'width':375,'height':800})
        tab.on('pageerror', lambda e: errors.append(str(e)))
        tab.set_default_timeout(9000)
        tab.add_init_script("window.__FAKE_URL='http://localhost:8765';localStorage.setItem('tk_devName','test')")
        tab.goto('http://127.0.0.1:8766/'+path)
        return tab
    api=browser.new_context().request
    srv='http://localhost:8765/'
    api.get(srv+'reset')
    path='staff/proto/events/e1'
    match=dict(a=1,b=2,c=1,r=1,k=1,ta=None,tb=None)
    event=dict(status='open',name='試験',shown=True,mt={'m1':match},tm={'t1':{'name':'赤'},'t2':{'name':'青'}})
    api.post(srv+'seed',data={'staff/proto':{'currentEvent':'e1'},path:event})
    def docs(): return api.get(srv+'state').json()['docs']
    def attempt(**fields):
        w=dict(op='set',path=path+'/reports/m1',data=dict(dict(a=1,b=2,ta=50,tb=40,base=''),**fields))
        return api.post(srv+'commit',data={'writes':[w]}).json()['ok']
    assert not attempt()
    a=page('admin/')
    a.wait_for_function("window.__tk.S.events.e1 && window.__tk.S.cur==='e1'")
    a.click('[data-ph=game]')
    a.click('#reportToggle')
    a.wait_for_function("window.__tk.publicData().state.reportEvent==='e1'")
    a.wait_for_timeout(2200)
    assert not attempt(ta=101) and not attempt(a=3) and not attempt(base='old')
    v=page('')
    v.click('#t-team')
    v.click('[data-pick="1"]')
    v.click('[data-report="m1"]')
    v.fill('#reportA','101')
    v.fill('#reportB','0')
    v.click('#reportSend')
    assert '整数' in v.inner_text('#reportMsg')
    v.fill('#reportA','１００')
    v.click('#reportSend')
    assert path+'/reports/m1' not in docs()
    v.click('#reportSend')
    v.wait_for_selector('#reportSend',state='hidden')
    assert not attempt()
    assert docs()[path]['mt']['m1']['ta'] is None
    other=page('')
    other.click('#t-team')
    other.click('[data-pick="2"]')
    a.wait_for_timeout(2000)
    other.click('#headReload')
    other.wait_for_selector('text=送信済み・運営の確認待ち')
    assert other.locator('[data-report]').count()==0
    a.click('[data-review="m1"]')
    assert a.input_value('#sc_a')=='100' and a.input_value('#sc_b')=='0'
    a.click('#scSave')
    a.wait_for_function("window.__tk.S.events.e1.mt.m1.ta===100 && !window.__tk.unsent().length")
    assert not attempt() and path+'/reports/m1' not in docs()
    v.click('#reportCancel')
    a.wait_for_timeout(2200)
    v.click('#headReload')
    v.wait_for_selector('#mineBody .plan >> text=100点')
    assert '100点' in v.inner_text('#mineBody')
    assert not errors, errors
    print('OK: opt-in, limits, duplicate, review, 100-0, public result')
    browser.close()
