import json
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
    browser.new_context().request.get('http://localhost:8765/reset')
    a = page('admin/')
    for sel in ['#evGate [data-newev]','#evYes','.nb[data-ph=set]','#mapEdit summary']:
        a.click(sel)
    for width in [320,375]:
        a.set_viewport_size({'width':width,'height':800})
        assert a.evaluate("""() => {
          const rects = [...document.querySelectorAll('#mapPreview button')].map(b=>b.getBoundingClientRect());
          return rects.every((r,i)=> r.left>=0 && r.right<=innerWidth &&
            rects.slice(i+1).every(s=>r.right<=s.left || s.right<=r.left || r.bottom<=s.top || s.bottom<=r.top));
        }""")
    assert a.is_disabled('#mapSave')
    for i in [5,3,0,2,3,1]:
        a.click('[data-slot="%s"]'%i)
    assert a.locator('[data-point]').count()==12
    a.click('.cm-p9')
    a.click('.cm-p9')
    assert not a.locator('.cm-hq').count()
    a.click('.cm-p6')
    a.click('#mapwc')
    a.click('.cm-p6')
    assert a.locator('.cm-p6 span').count()==2
    a.click('.cm-p8')
    expected = ['2','4','3','–','–','1']
    assert a.locator('.cm-cell b').all_text_contents()==expected
    assert a.evaluate('document.documentElement.scrollWidth<=375')
    a.click('#mapSave')
    a.wait_for_function("window.__tk.publicData().state.courts===4 && window.__tk.unsent().length===0")
    a.wait_for_timeout(2500)
    v = page('')
    v.click('#t-team')
    v.wait_for_selector('#mineBody .cm-cell')
    assert v.locator('#mineBody .cm-cell b').all_text_contents()==expected
    v.click('#t-match')
    v.wait_for_selector('#gameMap .cm-cell')
    assert v.locator('#gameMap .cm-cell b').all_text_contents()==expected
    assert v.inner_text('#gameMap .cm-p6')=='本部' and v.inner_text('#gameMap .cm-p8')=='トイレ'
    assert v.evaluate('document.documentElement.scrollWidth<=375')
    v.click('#t-rules')
    assert v.locator('#venueMap .cm-on').count()==4
    a.click('#mapEdit summary')
    assert a.locator('.cm-cell b').all_text_contents()==expected
    a.click('#mapClear')
    assert a.is_disabled('#mapSave')
    a.click('.cm-p10')
    a.click('#mapwc')
    a.click('.cm-p11')
    a.click('#mapAll')
    a.click('#mapSave')
    a.wait_for_function("window.__tk.publicData().state.courts===6 && window.__tk.unsent().length===0")
    a.wait_for_timeout(2500)
    v.click('#headReload')
    v.wait_for_function("document.querySelectorAll('#venueMap .cm-on').length===6")
    assert v.inner_text('#venueMap .cm-p10')=='本部'
    assert v.inner_text('#venueMap .cm-p11')=='トイレ'
    assert v.locator('#mineBody .cm-on').count()==6
    def with_match(route):
        db = route.fetch().json()
        doc = db['docs']['public/tsukiichi_proto']
        data = json.loads(doc['body'])
        data['state'].update(teams=[dict(no=1,name='A'),dict(no=2,name='B')],
                             matches=[dict(id='m1',a=1,b=2,court=3,round=1,cycle=1)])
        doc['body'] = json.dumps(data)
        route.fulfill(json=db,headers={'Access-Control-Allow-Origin':'*'})
    v.route('**/state',with_match)
    v.reload()
    v.click('#t-team')
    v.click('[data-pick="1"]')
    v.wait_for_selector('#mineBody .next + h2 + .cm-note + .cm-plan')
    assert v.inner_text('#mineBody .cm-p10')=='本部'
    assert v.inner_text('#mineBody .cm-p11')=='トイレ'
    assert v.locator('#mineBody .cm-on').count()==6
    assert not errors, errors
    print('OK 4 / 6 courts, order, locations, public pages, mobile')
    browser.close()
