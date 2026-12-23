# 案内ポスター。node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動。書体は FONTS（@fontsource の置き場）があれば本物、なければ端末の書体
import os, re, shutil, pathlib
from playwright.sync_api import sync_playwright
F=os.environ.get('FONTS'); OUT=os.environ.get('OUT','/tmp')
CSS=''.join("@font-face{font-family:'%s';font-weight:%s;src:url(https://fonts.gstatic.com/%s-%s-%s-normal.woff2)%s}"%(n,w,f,u,w,';unicode-range:U+20-7E' if u=='latin' else '') for n,f,w in [('M PLUS Rounded 1c','m-plus-rounded-1c',700),('Mochiy Pop One','mochiy-pop-one',400),('Noto Sans JP','noto-sans-jp',900)] for u in ('japanese','latin'))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome')); errors=[]
    H={'Access-Control-Allow-Origin':'*'}
    def css(r): r.fulfill(body=CSS if F and 'Mochiy' in r.request.url else '',content_type='text/css',headers=H) if F else r.abort()
    def font(r):
        n=r.request.url.split('/')[-1]; r.fulfill(body=(pathlib.Path(F)/re.sub(r'-(japanese|latin)-.*','',n)/'files'/n).read_bytes(),headers=H)
    b.new_context().request.get('http://localhost:8765/reset')
    def page():
        t=b.new_page(viewport={'width':375,'height':800}); t.on('pageerror',lambda e:errors.append(e.stack)); t.set_default_timeout(20000)
        t.route('https://fonts.googleapis.com/**',css); t.route('https://fonts.gstatic.com/**',font)
        t.add_init_script("window.__FAKE_URL='http://localhost:8765';localStorage.setItem('tk_devName','test')")
        t.goto('http://127.0.0.1:8766/admin/'); return t
    ready=lambda t:t.wait_for_function("document.getElementById('poSave')&&!document.getElementById('poSave').disabled")
    a=page()
    for s in ['#evGate [data-newev]','#evYes','.nb[data-ph=set]']: a.click(s)
    a.fill('#if_開催日','2027-01-31'); a.click('#posterOpen'); ready(a)
    assert 'まだ保存していない' in a.inner_text('#sheet')
    a.click('#poClose'); a.click('#infoSave'); a.wait_for_function("window.__tk.S.info && window.__tk.S.info['開催日']==='2027-01-31' && !document.getElementById('infoSave').disabled")
    a.click('#posterOpen'); ready(a)
    assert '保存していない' not in a.inner_text('#sheet')
    assert ('端末の書体' in a.inner_text('#poHelp'))==(not F), a.inner_text('#poHelp')
    assert a.evaluate("poPreview.decode().then(()=>poPreview.naturalWidth+'x'+poPreview.naturalHeight)")=='2160x2880'
    a.select_option('#poShape','a4'); assert a.is_disabled('#poSave'); ready(a)
    assert a.evaluate("poPreview.decode().then(()=>poPreview.naturalWidth+'x'+poPreview.naturalHeight)")=='2480x3508'
    with a.expect_download() as d: a.click('#poSave')
    d.value.save_as(OUT+'/poster-a4.jpg'); assert d.value.suggested_filename.endswith('_A4.jpg')
    a.select_option('#poShape','sns'); ready(a)
    assert a.evaluate('document.documentElement.scrollWidth<=375')
    assert a.input_value('#poPost').startswith('2027年最初の月いちモルックは1/31日曜日に開催します。'), a.input_value('#poPost')
    a.click('#poCopy'); a.wait_for_function("document.getElementById('poCopied').textContent.startsWith('コピーしました')")
    a.evaluate("sheet.scrollTop=0"); a.screenshot(path=OUT+'/poster-sheet.png')
    a.locator('#poCopy').scroll_into_view_if_needed(); a.screenshot(path=OUT+'/poster-sheet2.png')
    with a.expect_download() as d: a.click('#poSave')
    d.value.save_as(OUT+'/poster.jpg'); assert d.value.suggested_filename=='月いちモルック_ポスター_2027-01-31.jpg'
    # 長い文・行を増やしても描ける。覚えた文は別の端末でも出る。案内のほかの欄は変わらない
    a.fill('#po_0','2月はバレンタイン大会\n'+'とても長いお知らせの文です。'*4+'\n三行目\n四行目'); assert a.is_disabled('#poSave'); ready(a)
    with a.expect_download() as d: a.click('#poSave')
    d.value.save_as(OUT+'/poster-long.jpg')
    a.click('#poKeep'); a.wait_for_function("document.getElementById('poMsg').textContent.startsWith('保存しました')")
    c=page(); c.click('.nb[data-ph=set]'); c.wait_for_function("window.__tk.infoNow()['開催日']==='2027-01-31'")
    c.click('#posterOpen'); ready(c); assert c.input_value('#po_0').startswith('2月はバレンタイン')
    assert 'ポスター' not in c.evaluate('JSON.stringify(window.__tk.publicData())')
    c.click('#poClose'); c.screenshot(path=OUT+'/poster-tab.png',full_page=True)
    assert not errors, errors
    print('OK poster')
