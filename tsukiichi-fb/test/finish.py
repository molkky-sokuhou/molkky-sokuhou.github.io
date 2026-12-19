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
    event=dict(date='2026-12-19',reportOpen=True,status='open',name='試験',shown=True,mt={'m1':match,'m0':dict(match,b=3,r=1,ta=50,tb=60)},assign={'p1':1,'p2':2,'p3':3},tm={'t1':{'name':'赤'},'t2':{'name':'青'},'t3':{'name':'白'}})
    api.post(srv+'seed',data={'staff/proto':{'currentEvent':'e1'},path:event,**{path+'/checkins/p'+str(i):{'name':n} for i,n in enumerate(['はる','ゆい','りく'],1)}})
    def docs(): return api.get(srv+'state').json()['docs']
    def attempt(**fields):
        w=dict(op='set',path=path+'/reports/m1',data=dict(dict(a=1,b=2,ta=50,tb=40,base=''),**fields))
        return api.post(srv+'commit',data={'writes':[w]}).json()['ok']
    a=page('admin/')
    a.wait_for_function("window.__tk.S.events.e1 && window.__tk.S.cur==='e1'")
    a.click('[data-ph=game]')
    a.wait_for_timeout(1800)
    v=page('')
    v.click('#t-team')
    v.click('[data-pick="1"]')
    v.locator('[data-report="m1"]').first.click()
    assert not a.locator('.makeCard:visible').count()
    a.click('#finishGame')
    assert not a.locator('#evNameIn').count()
    a.click('#evNo')
    assert docs()[path]['status']=='open'
    a.click('#finishGame')
    a.click('#evYes')
    a.wait_for_function("document.querySelector('#evErr').textContent.length>0")
    assert docs()[path]['status']=='open'
    a.check('#evAck')
    a.click('#evYes')
    a.wait_for_function("window.__tk.S.events.e1.status==='closed'")
    a.wait_for_function("document.querySelector('.finishSync').textContent.includes('反映しました')")
    d=docs()
    assert d['staff/proto']['currentEvent']=='e1' and not d[path]['reportOpen']
    assert d[path]['final']['standings'][0]['total']==60
    hist={k:t for k,t in d.items() if '/hist/' in k}
    assert len(hist)==3 and not attempt()
    # 模擬環境の60秒間隔の更新を待たず、開いた入力画面のまま最新情報を取得
    v.evaluate("document.querySelector('#headReload').click()")
    v.wait_for_function("document.querySelector('#progressLine').textContent.includes('大会終了')")
    assert not v.locator('#ov').is_visible() and not v.locator('[data-report]').count()
    assert '次の試合' not in v.inner_text('#mineBody')
    v.reload()
    v.locator('#rankBody h3').wait_for()
    assert '最終順位' in v.inner_text('#rankBody') and 'りく' in v.inner_text('#rankBody')
    a.reload()
    a.click('[data-ph=game]')
    a.wait_for_function("document.querySelector('#rankHeading').textContent==='最終順位'")
    assert not a.locator('#finishGame').is_visible()
    # 共有が使える端末（iPhone など）：「写真に保存・LINEに送る」で共有のメニューを開く
    a.evaluate("navigator.canShare=()=>true; navigator.share=async ({files})=>{window.sent=files[0].size; window.sentName=files[0].name}; true")
    a.locator('.makeCard:visible').click()
    a.wait_for_function("!document.querySelector('#cardSave').disabled")
    assert '写真に保存' in a.inner_text('#cardSave')
    a.click('#cardSave')
    a.wait_for_function('window.sent>0')
    assert a.evaluate('window.sentName').endswith('.png')
    assert a.evaluate("document.querySelector('#sheet').scrollWidth<=document.querySelector('#sheet').clientWidth")
    a.click('#cardClose')
    a.locator('[data-ph]').filter(has_text='設定').first.click()
    a.click('#evNew')
    a.fill('#evNameIn','次回')
    a.click('#evYes')
    a.wait_for_function("window.__tk.S.cur && window.__tk.S.cur!=='e1'")
    assert hist=={k:t for k,t in docs().items() if '/hist/' in k}
    assert a.evaluate("window.__tk.publicData().state.previousResult.standings[0].total")==60
    assert a.input_value('#cardEvent')=='e1'
    assert '2026/12/19' in a.inner_text('#cardEvent')
    a.evaluate("delete navigator.canShare; delete navigator.share; Object.defineProperty(navigator,'canShare',{value:undefined,configurable:true}); true")
    a.click('#pastCard')
    a.wait_for_function("!document.querySelector('#cardSave').disabled")
    with a.expect_download() as saved:
        a.click('#cardSave')
    assert saved.value.path().read_bytes().startswith(b'\x89PNG')
    for kind in ['grid','round','team','league']:
        a.select_option('#cardType',kind)
        a.wait_for_function("!document.querySelector('#cardSave').disabled && document.querySelector('#cardPreview').naturalWidth>=1080")
        assert a.locator('#cardSave').is_visible()
        with a.expect_download() as export:
            a.click('#cardSave')
        assert export.value.path().read_bytes().startswith(b'\x89PNG')
    assert a.locator('#cardTeam option').count()==2
    a.select_option('#cardType','team')
    a.select_option('#cardTeam','3')
    a.wait_for_function("!document.querySelector('#cardSave').disabled")
    assert a.evaluate("document.querySelector('#sheet').scrollWidth<=document.querySelector('#sheet').clientWidth")
    a.click('#cardClose')
    a.evaluate('''()=>{
      const tk=window.__tk, numbers=Array.from({length:12},(_,i)=>i+1);
      const teams=numbers.map(no=>({no,name:String.fromCharCode(64+no)}));
      const games=tk.buildMatches(numbers,1).filter(m=>m.r<=8);
      games.forEach((m,i)=>{m.ta=i===0?0:100-i%31; m.tb=i===0?100:86+i%15});
      const ev={mt:Object.fromEntries(games.map(m=>[m.id,m])),final:{date:'2026-12-19',standings:tk.standings(teams,games,[])}};
      tk.S.events.fixture={...ev,status:'closed'};
      document.querySelector('#cardEvent').add(new Option('test','fixture'));
      document.querySelector('#cardEvent').value='fixture';
      document.querySelector('#pastCard').click();
      delete tk.S.events.fixture;
    }''')
    for kind in ['round','team','grid','league']:
        a.select_option('#cardType',kind)
        a.wait_for_function("!document.querySelector('#cardSave').disabled")
        with a.expect_download() as image:
            a.click('#cardSave')
        image.value.save_as('/tmp/fixture-'+kind+'.png')
    a.click('#cardClose')
    assert docs()[path]==d[path]
    a.click('#finishEvent')
    a.click('#evYes')
    a.wait_for_function("document.querySelector('.finishSync').textContent.includes('反映しました')")
    v.reload()
    v.wait_for_function("document.querySelector('#rankBody').textContent.includes('試合結果はありません')")
    assert hist=={k:t for k,t in docs().items() if '/hist/' in k}
    assert not errors, errors
    print('finish OK')
    browser.close()
