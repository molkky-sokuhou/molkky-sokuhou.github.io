# 大会結果の画像（4種類）と、参加者画面の前回結果（順位｜ラウンド別）
# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動
import shutil, json, base64, subprocess, sys
from playwright.sync_api import sync_playwright
sys.path.insert(0,'test')
data=json.loads(subprocess.check_output(['node','-e',open('test/cards_data.js').read()+';console.log(JSON.stringify({T:TEAMS,M:MATCHES}))']))
T,M=data['T'],data['M']
OUT='/tmp/cards_out/'
import os; os.makedirs(OUT,exist_ok=True)
st=sorted(T,key=lambda t:-t['total'])
for i,t in enumerate(st): t['rank']=st[i-1]['rank'] if i and st[i-1]['total']==t['total'] else i+1
final=dict(date='2026-12-19',teams=12,standings=[dict(no=t['no'],rank=t['rank'],name=t['name'],members=t['members'],played=8,total=t['total'],avg=round(t['total']/8,1)) for t in st])
mt={f'm{i}':dict(a=m['a'],b=m['b'],c=1,r=m['r'],k=i,ta=m['ta'],tb=m['tb']) for i,m in enumerate(M)}
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=shutil.which('chromium'))
    errors=[]
    def page(path,w=390):
        tab=browser.new_page(viewport={'width':w,'height':844})
        tab.on('pageerror',lambda e:errors.append(e.stack))
        tab.set_default_timeout(9000)
        tab.add_init_script("window.__FAKE_URL='http://localhost:8765';localStorage.setItem('tk_devName','test')")
        tab.goto('http://127.0.0.1:8766/'+path); return tab
    api=browser.new_context().request; srv='http://localhost:8765/'
    api.get(srv+'reset')
    api.post(srv+'seed',data={'staff/proto':{'currentEvent':'e2'},
      'staff/proto/events/e1':dict(date='2026-12-19',status='closed',closedAt=1,name='12月',mt=mt,final=final),
      'staff/proto/events/e2':dict(date='2027-01-31',status='open',name='1月')})
    a=page('admin/')
    a.wait_for_function("window.__tk.S.events.e1 && window.__tk.S.cur==='e2'")
    a.wait_for_timeout(2500)
    a.click('[data-ph=rec]') if a.locator('[data-ph=rec]').count() else None
    a.wait_for_timeout(300)
    a.evaluate("document.getElementById('pastCard').click()")
    a.wait_for_function("document.getElementById('cardSave') && !document.getElementById('cardSave').disabled")
    assert a.locator('#cardType option').count()==4
    def grab(name):
        a.wait_for_function("!document.getElementById('cardSave').disabled")
        b64=a.evaluate("""async()=>{const r=await fetch(document.getElementById('cardPreview').src);const b=await r.blob();return await new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.readAsDataURL(b);});}""")
        open(OUT+name+'.png','wb').write(base64.b64decode(b64))
    grab('grid')
    for k in ['round','league','team']:
        a.select_option('#cardType',k); a.wait_for_timeout(200); grab(k)
    print('save label:',a.inner_text('#cardSave'))
    a.screenshot(path=OUT+'admin_sheet.png')
    # 参加者画面
    pub=json.loads(api.get(srv+'state').json()['docs']['public/tsukiichi_proto']['body'])
    pr=pub['state']['previousResult']
    assert len(pr['matches'])==48 and pr['standings'][0]['no']==4, pr.keys()
    v=page('')
    v.click('#t-rank'); v.wait_for_selector('.rseg')
    v.click('[data-ro="7"]'); v.wait_for_timeout(100)
    assert v.locator('.rlist .g').count()==8
    v.screenshot(path=OUT+'view_rank.png',full_page=True)
    v.click('[data-rv="round"]'); v.click('[data-rr="1-3"]')
    assert v.locator('.rm').count()==6
    v.evaluate("document.documentElement.setAttribute('data-theme','dark')")
    v.screenshot(path=OUT+'view_round_dark.png',full_page=True)
    sw=v.evaluate("document.documentElement.scrollWidth"); assert sw<=390, sw
    print('errors',errors); assert not errors
    print('OK')
