# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動
import shutil
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    errors = []
    def page(path):
        tab = browser.new_page(viewport={'width':375,'height':800})
        tab.on('pageerror', lambda e: errors.append(e.stack))
        tab.set_default_timeout(9000)
        tab.add_init_script("window.__FAKE_URL='http://localhost:8765';localStorage.setItem('tk_devName','test')")
        tab.goto('http://127.0.0.1:8766/'+path)
        return tab
    api=browser.new_context().request
    srv='http://localhost:8765/'
    api.get(srv+'reset')
    path='staff/proto/events/e1'
    match=dict(a=1,b=2,c=1,r=3,k=1,ta=None,tb=None)
    event=dict(status='open',name='試験',shown=True,mt={'m1':match,'m0':dict(match,b=3,r=1,ta=50,tb=60)},assign={'p1':1,'p2':2,'p3':2},tm={'t1':{'name':'赤'},'t2':{'name':'青'},'t3':{'name':'白'}})
    api.post(srv+'seed',data={'staff/proto':{'currentEvent':'e1'},path:event,**{path+'/checkins/p'+str(i):{'name':n} for i,n in enumerate(['はる','ゆい','りく'],1)}})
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
    # この試験はPINなしの流れを見る（PINは test/pin.py）
    a.click('#pinOff'); a.click('#askYes')
    a.wait_for_function("!window.__tk.S.events.e1.pin && !window.__tk.unsent().length")
    a.wait_for_timeout(2200)
    assert not attempt(ta=101) and not attempt(a=3) and not attempt(base='old')
    v=page('')
    v.click('#t-team')
    v.click('[data-pick="1"]')
    button=v.locator('.next .row [data-report="m1"]')
    assert button.text_content()=='結果を入力'
    assert '前の試合' in v.inner_text('.last-result') and '第1ラウンド' in v.inner_text('.last-result')
    assert '次の試合' in v.inner_text('.next') and '結果入力済み' not in v.inner_text('.next')
    for width in [320,375,390,430]:
        v.set_viewport_size({'width':width,'height':800})
        for big in [False,True]:
            v.evaluate("big=>document.documentElement.classList.toggle('bigtext',big)",big)
            previous=v.locator('.last-result').bounding_box()
            upcoming=v.locator('.next').bounding_box()
            assert previous['y']+previous['height']<upcoming['y']
            assert v.evaluate("['.last-result','.next'].every(s=>{const e=document.querySelector(s);return parseFloat(getComputedStyle(e).borderWidth)>0 && e.scrollWidth<=e.clientWidth})")
            box=button.bounding_box()
            info=v.locator('.next .when').bounding_box()
            assert box['x']+box['width']<=width and box['height']>=44
            if width>=375 and not big:
                assert box['x']>=info['x']+info['width'] and box['y']<info['y']+info['height']
    v.click('#fontSwitch')
    button.click()
    assert '対戦相手と点数を確認し合って' in v.inner_text('#sheet .sendwarn')
    assert '2試合目' in v.inner_text('#sheetTitle') and '第3ラウンド' in v.inner_text('#sheet')
    assert v.locator('#sheet .memberline').all_text_contents()==['はる','ゆい・りく']
    v.fill('#reportA','101')
    v.fill('#reportB','0')
    v.click('#reportSend')
    assert '整数' in v.inner_text('#reportMsg')
    other=page('')
    other.click('#t-team')
    other.click('[data-pick="2"]')
    other.click('[data-report="m1"]')
    assert not other.locator('.last-result').count()
    v.fill('#reportA','１００')
    assert v.inner_text('#reportSend')=='結果を送信'
    assert path+'/reports/m1' not in docs()
    v.click('#reportSend')
    v.wait_for_selector('#reportSend',state='hidden')
    assert not attempt(ta=101)
    v.click('#reportCancel')
    a.wait_for_function("window.__tk.S.events.e1.mt.m1.ta===100")
    a.wait_for_timeout(2400)
    v.click('#headReload')
    v.wait_for_selector('#mineBody .plan >> text=100点')
    assert '自分 100点 ／ 相手 0点' in v.inner_text('.last-result')
    other.evaluate("document.getElementById('headReload').click()")
    other.wait_for_selector('#reportMsg >> text=結果入力済み')
    assert other.is_hidden('#reportSend')
    other.click('#reportCancel')
    assert '自分 0点 ／ 相手 100点' in other.inner_text('.last-result')
    for tab in [v,other]:
        assert '結果入力済み' in tab.inner_text('.last-result')
        assert '結果入力済み' in tab.inner_text('.plan li:last-child')
    assert not attempt()
    v.click('[data-report="m1"]')
    v.fill('#reportA','42')
    v.fill('#reportB','89')
    assert v.inner_text('#reportSend')=='訂正を送信'
    v.click('#reportSend')
    a.wait_for_function("window.__tk.S.events.e1.mt.m1.ta===42")
    a.wait_for_timeout(2400)
    assert docs()[path]['mt']['m1']['previous']=={'ta':100,'tb':0}
    assert path+'/reports/m1' not in docs()
    assert a.evaluate("window.__tk.publicData().state.standings[0].total")==92
    assert a.evaluate("""()=>{
        const t=__tk;
        for (const n of [6,8,10,12,14,16]) for(const courts of [4,6]){
          const ms=t.buildMatches(Array.from({length:n},(_,i)=>i+1),1);
          const before=t.assignCourts(ms,courts), after=t.assignCourts(ms,courts,{c:1,r:3});
          const seen=new Set(),last={};
          for(const m of ms){
            const p=after[m.id], key=[m.r,p.court,p.wave].join('/');
            if(seen.has(key)||p.court>courts||before[m.id].wave!==p.wave)return false;
            seen.add(key);
            if(m.r<3 && p.court!==before[m.id].court)return false;
            for(const no of [m.a,m.b]){
              if(m.r>=3 && last[no]===p.court)return false;
              last[no]=p.court;
            }
          }
        }
        return true;
    }"""
    )
    print('OK: initial score, auto correction, history, rankings, 4/6 courts, round boundaries')
    ms=a.evaluate("window.__tk.buildMatches(Array.from({length:12},(_,i)=>i+1),1)")
    event.update(courts=6,tm={'t'+str(i):{'name':str(i)} for i in range(1,13)},mt={})
    for m in ms:
        if m['r']==1 or m['r']==2 and m['k']<6: m.update(ta=60,tb=80)
        event['mt'][m.pop('id')]=m
    api.post(srv+'seed',data={path:event})
    a.wait_for_function("window.__tk.publicData().state.matches.length===66")
    before=a.evaluate("window.__tk.publicData().state.matches")
    a.on('dialog',lambda d:d.accept())
    assert a.locator('#rotateFrom option').nth(1).get_attribute('value')=='1-3'
    a.select_option('#rotateFrom','1-3')
    a.click('#rotateGo')
    a.click('#askYes')
    a.wait_for_function("window.__tk.S.events.e1.rotation && !window.__tk.unsent().length")
    after=a.evaluate("window.__tk.publicData().state.matches")
    assert before[:12]==after[:12] and before!=after
    assert docs()[path]['mt']==event['mt']
    print('OK: 12 teams, 11 results kept, round 3 rotation')
    assert not errors, errors
    browser.close()
