"""画面の通し試験： out を http で出してから python3 test/flow.py [URL]  画面は /tmp/s_*.png"""
import asyncio,sys
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8770/preview.html'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx=await b.new_context(viewport={'width':375,'height':760},device_scale_factor=1)
    pg=await ctx.new_page(); errs=[]; pg.set_default_timeout(6000)
    pg.on('pageerror',lambda e:errs.append(str(e)))
    async def shot(n,full=True):
      await pg.wait_for_timeout(60); w=await pg.evaluate('document.documentElement.scrollWidth'); 
      if w>375: print('横はみ出し',n,w)
      await pg.screenshot(path=f'/tmp/s_{n}.png',full_page=full)
    async def c(sel,w=60): await pg.click(sel); await pg.wait_for_timeout(w)
    async def op(sel): await c(sel,900)
    nx='.wznav .primary'
    try:
      await pg.goto(URL); await pg.evaluate('localStorage.clear()'); await pg.reload(); await pg.wait_for_timeout(300)
      await c('[data-dm="admin"]',300); await shot('00'); await op('[data-act="create"]')
      for n in ['やまだ','さとう','すずき','たなか']: await pg.fill('#pplOne',n); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(60)
      print('打った直後', await pg.evaluate("document.querySelectorAll('.pchip').length"), 'focus', await pg.evaluate("document.activeElement.id")); await pg.wait_for_timeout(1500)
      await c('[data-act="sample"]',1200); await pg.fill('#pplOne','さいとう'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900)
      print('人数',await pg.evaluate('S.doc.people.length')); await shot('01')
      # 休み
      await c('.pchip >> nth=8'); await shot('02',False); await op('[data-p="off"]')
      await c(nx); await c('[data-k="unit"][data-v="2"]'); await shot('03'); await c(nx)
      await c('[data-k="v.how"][data-v=\'"fix"\']'); await c('.pchips [data-act="fixadd"] >> nth=0'); await c('.pchips [data-act="fixadd"] >> nth=0'); await c('.pchips [data-act="fixadd"] >> nth=2'); await shot('04')
      await op('[data-act="draw"]'); await shot('05'); await c(nx)
      await shot('06'); await c('[data-k="fmt"][data-v=\'"grp"\']'); await shot('07'); await c('[data-k="fmt"][data-v=\'"rr"\']'); await c(nx)
      await c('[data-k="f1"] >> nth=3'); await shot('08'); await c('[data-k="f1"] >> nth=2'); await c(nx)
      await c('[data-k="ko.k"][data-v=\'"two"\']'); await shot('09'); await c(nx); await shot('10')
      await c('[data-s="lim"] >> nth=0'); await shot('11'); await c(nx)
      await pg.click('[data-act="start"]'); await pg.wait_for_timeout(1500); print('状態',await pg.evaluate('S.doc.status'),'PIN',await pg.evaluate('A.sec.pin')); await shot('12')
      pin=await pg.evaluate('A.sec.pin')
      # 参加者
      await c('[data-dm="view"]',400); await shot('20'); await c('[data-pick] >> nth=0',200); await shot('21')
      await pg.fill('#pinIn',pin); await op('[data-act="pin"]')
      await c('[data-input]',200); ins=await pg.query_selector_all('[data-sp]'); print('入力欄',len(ins))
      await ins[0].type('50'); await pg.keyboard.type('31'); await pg.keyboard.type('22'); await pg.keyboard.type('50'); await pg.wait_for_timeout(100); await shot('22',False)
      print(await pg.inner_text('#sum')); await c('[data-act="send"]',2700); await shot('23')
      # 電波なし
      await c('[data-dm="net"]'); await c('[data-input]',200); ins=await pg.query_selector_all('[data-sp]')
      for el,v in zip(ins,['12','50','40','50']): await el.fill(v)
      await c('[data-act="send"]',900); await c('.sheet [data-x]'); print('とっておき',await pg.evaluate('Object.keys(Q()).length')); await c('[data-dm="net"]',1800); print('復帰後',await pg.evaluate('Object.keys(Q()).length'))
      # 途中変更：形・途中参加・帰る・コート・切り上げ
      await c('[data-dm="admin"]',500); await c('[data-tab="home"]'); await c('[data-act="edit"][data-e="match"]'); await c('[data-k="f1"] >> nth=0'); await shot('30'); await op('[data-act="editok"]')
      print('変更後',await pg.evaluate("S.D.lg.filter(m=>m.ev.done).map(m=>m.f.k).join()+' / '+S.D.lg.filter(m=>!m.ev.done).map(m=>m.f.k).filter((x,i,a)=>a.indexOf(x)==i).join()"))
      await c('[data-act="go-people"]'); await pg.fill('#pplOne','おそい人'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900); await shot('31')
      await c('.pchip.wait'); await c('[data-p="join"]',150); await shot('32',False); await op('[data-new]'); print('組',await pg.evaluate('S.D.tord.length'))
      await c('.pchip >> nth=2'); await c('[data-p="leave"]',150); await shot('33',False); await op('[data-ok]')
      await c('[data-tab="home"]'); await c('[data-act="edit"][data-e="courts"]'); await c('[data-k="courts"] >> nth=0'); await op('[data-act="editok"]'); print('コート',await pg.evaluate("Math.max(...S.D.all.filter(m=>m.n>currentSlot(S.D)).map(m=>m.c))"))
      await c('[data-act="cutlg"]',150); await shot('34',False); await op('[data-c] >> nth=0'); await shot('35')
      await c('[data-act="edit"][data-e="after"]'); await shot('36'); await c('[data-act="editno"]'); await c('[data-act="advance"]',200); await shot('37',False); await op('[data-ok]'); await shot('38')
      await c('[data-tab="games"]'); await shot('39'); await c('[data-tab="home"]'); await op('[data-act="demofill"]'); await op('[data-act="finish"]'); await op('[data-ok]'); await shot('40')
      await c('[data-dm="view"]',400); await shot('41'); await c('[data-tab="stand"]'); await shot('42')
      await c('[data-dm="admin"]',400); await c('[data-tab="home"]'); await op('[data-act="next"]'); await shot('50')
      # 第2ゲーム：3人チーム・新100点・トーナメントだけ
      await c(nx); await c('[data-k="unit"][data-v="3"]'); await c(nx); await op('[data-act="draw"]'); await c(nx); await c('[data-k="fmt"][data-v=\'"ko"\']'); await c(nx); await c('[data-k="f2.0"] >> nth=3'); await shot('51'); await c(nx); await pg.click('[data-act="start"]'); await pg.wait_for_timeout(1500)
      print('PIN同じ',pin==await pg.evaluate('A.sec.pin')); await c('[data-tab="games"]'); await c('button.mrow >> nth=0',200); ins=await pg.query_selector_all('[data-sp]')
      await ins[0].click(); await pg.keyboard.type('50'); await pg.keyboard.type('30'); await pg.keyboard.type('88'); await pg.keyboard.type('100'); await pg.wait_for_timeout(100); await shot('52',False); print(await pg.inner_text('#sum')); await op('[data-act="save"]')
      await c('[data-tab="home"]'); await op('[data-act="demofill"]'); await op('[data-act="finish"]'); await op('[data-ok]')
      await c('[data-tab="day"]'); await shot('53'); await c('[data-act="img"][data-k="day"]',900); await c('[data-act="arch"] >> nth=1',900); await shot('54',False)
      for k in ['rank','games','league']:
        await pg.evaluate("document.querySelector('[data-out]').innerHTML=''"); await c(f'.sheet [data-k="{k}"]'); await pg.wait_for_selector('[data-out] img')
        d=await pg.evaluate("async()=>{const r=await fetch(document.querySelector('[data-out] img').src);const b=await r.blob();return await new Promise(res=>{const f=new FileReader();f.onload=()=>res(f.result);f.readAsDataURL(b)})}")
        import base64; open(f'/tmp/i_{k}.png','wb').write(base64.b64decode(d.split(',')[1]))
      await c('.sheet [data-x]'); await c('[data-tab="setup"]'); await shot('55')
      await c('[data-dm="view"]',400); print('PIN入れ直しなし',await pg.evaluate('pinOk()'),'自分',await pg.evaluate("personName(myPid())"))
      # 暗い・特大
      await c('[data-act="theme"]'); await c('[data-act="fs"]'); await c('[data-act="fs"]')
      for t in ['me','stand','day','venue']: await c(f'[data-tab="{t}"]'); await shot('dv_'+t)
      await c('[data-dm="admin"]',400)
      for t in ['people','games','day','setup','home']: await c(f'[data-tab="{t}"]'); await shot('da_'+t)
      await op('[data-act="next"]')
      for i in range(6):
        await shot(f'dw_{i}'); s=await pg.evaluate('A.step')
        if s=='team' : await op('[data-act="draw"]')
        await c(nx)
        if s=='unit': pass
    except Exception as e:
      print('止まった',repr(e)[:400]); await pg.screenshot(path='/tmp/s_err.png')
    print('errors',errs); await b.close()
asyncio.run(main())
