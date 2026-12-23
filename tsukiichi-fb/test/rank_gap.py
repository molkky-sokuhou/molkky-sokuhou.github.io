import json
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    tab=browser.new_page()
    tab.set_default_timeout(4000)
    tab.add_init_script("window.__FAKE_URL='http://localhost:8765'")
    teams=[dict(no=i,name=n) for i,n in enumerate('HGDB',1)]
    state=dict(teams=teams,players=[dict(team=2,name='マルック・アリエス')])
    def mock(route):
        doc=dict(body=json.dumps(dict(state=state)))
        route.fulfill(json=dict(docs={'public/tsukiichi_proto':doc}))
    tab.route('**/*',lambda route:route.abort())
    tab.route('http://localhost:8765/',lambda r:r.fulfill(path=Path(__file__).resolve().parents[1]/'index.html'))
    tab.route('**/state',mock)
    state['standings']=[dict(no=i,played=5 if x else 0,rank=i if x else None,total=x,avg=x/5) for i,x in enumerate([483,466,465,0],1)]
    tab.goto('http://localhost:8765/')
    tab.click('#t-rank')
    tab.wait_for_selector('#rankBody .gap')
    assert tab.locator('#rankBody .gap').all_text_contents()==['首位','首位と17点差','首位と18点差']
    for w in [320,375,390,430]:
        tab.set_viewport_size(dict(width=w,height=800))
        for big in [False,True]:
            tab.evaluate("b=>document.documentElement.classList.toggle('bigtext',b)",big)
            assert tab.evaluate("document.querySelector('#rankBody .rlist').getBoundingClientRect().right<=innerWidth+1 && [...document.querySelectorAll('#rankBody .rlist button *')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)"),(w,big)
    state['standings'][1].update(total=483,avg=96.6,rank=1)
    tab.click('#headReload')
    tab.wait_for_selector('#rankBody .leader:has-text("同率首位")')
    assert tab.locator('#rankBody .leader').count()==2
    print('OK: gaps, ties, unplayed, update, phone widths')
    browser.close()
