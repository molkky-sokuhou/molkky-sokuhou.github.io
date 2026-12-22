import asyncio
from playwright.async_api import async_playwright
URL='http://localhost:8770/preview.html'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=await (await b.new_context(viewport={'width':375,'height':740})).new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(300)
    await pg.click('[data-dm="admin"]'); await pg.click('[data-act="create"]'); await pg.wait_for_timeout(900)
    # 全部の形式で、行き来と幅（特大）
    await pg.click('[data-act="fs"]'); await pg.click('[data-act="fs"]')
    for lg in ['rr','grp','rnd','ko']:
      await pg.click('.wzbar [data-s="fmt"]'); await pg.click('[data-k="v.lg"][data-v=\'"%s"\']'%lg)
      if lg!='ko': await pg.click('[data-k="v.ko"][data-v="true"]')
      if lg=='rnd': await pg.click('[data-k="lg.size"][data-v="3"]')
      for s in await pg.evaluate("wzSteps(A.W)"):
        await pg.click('.wzbar [data-s="%s"]'%s); await pg.wait_for_timeout(50)
        if s=='match': await pg.click('[data-k="v.ff"][data-v="true"]')
        if s=='lim': await pg.click('[data-k="v.time"][data-v="true"]')
        bad=await pg.evaluate("[document.documentElement.scrollWidth, ...[...document.querySelectorAll('.wz button,.wzbar button,.wznav button')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)]")
        if bad!=[375]: print(lg,s,bad)
        if lg=='rnd': await pg.screenshot(path='/tmp/x_%s.png'%s,full_page=True)
      print(lg, await pg.evaluate("[A.W.fmt,A.W.keys.join(),JSON.stringify(A.W.ff)]"))
    # 途中で公開できない
    await pg.click('[data-tab="home"]'); print(await pg.inner_text('.todo'))
    # 型
    await pg.click('[data-act="go-setup"]'); await pg.click('.wzbar [data-s="ok"]'); await pg.fill('#pname','いつもの'); await pg.click('[data-act="psave"]'); await pg.wait_for_timeout(700)
    await pg.click('[data-act="cfgsave"]'); await pg.wait_for_timeout(800)
    await pg.click('[data-tab="setup"]'); await pg.click('.wzbar [data-s="info"]'); await pg.click('[data-act="pload"]'); await pg.wait_for_timeout(100); print('step',await pg.evaluate("A.step"))
    # 時間切れ：2先を1セットで終える
    await pg.evaluate("A.dirty=false,B.staffTx('pub/t',cur=>{let d=OPS.create(null);d=OPS.saveCfg(d,Object.assign(defCfg(),{unit:1,f1:{k:'bo',n:2},lim:{turn:0,time:30,end:'this',r37:true}}),{name:'時間'});d=OPS.addPeople(d,['a','b','c']);d=OPS.start(d);d.pinOn=false;return d;})"); await pg.wait_for_timeout(800)
    await pg.click('[data-dm="view"]'); await pg.wait_for_timeout(300); await pg.click('[data-pick]'); await pg.click('[data-input]')
    ins=await pg.query_selector_all('[data-sp]'); await ins[0].type('50'); await ins[1].type('20'); await pg.wait_for_timeout(100)
    await pg.click('[data-act="cut"]'); await pg.wait_for_timeout(100); await pg.screenshot(path='/tmp/x_cut.png')
    await pg.click('[data-act="send"]'); await pg.wait_for_timeout(1500)
    print('cut done',await pg.evaluate("S.D.all.filter(m=>m.ev.done).map(m=>JSON.stringify(m.s))"))
    print('errors',errs); await b.close()
asyncio.run(main())
