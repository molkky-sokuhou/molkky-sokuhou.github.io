import asyncio
from playwright.async_api import async_playwright
URL='http://localhost:8770/preview.html'
SETUP='''(o)=>B.staffTx('pub/t',cur=>{let d=OPS.create(null);const c=Object.assign(defCfg(),{unit:1,fmt:'rr'});d=OPS.saveCfg(d,c,{name:'競合'});d=OPS.addPeople(d,['a','b','c','d']);d=OPS.start(d);d.pinOn=false;return d;}).then(()=>B.setStaff('sec/pin',{pin:'',pinId:''}))'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx=await b.new_context(viewport={'width':390,'height':844})
    p1=await ctx.new_page(); errs=[]
    p1.on('pageerror',lambda e:errs.append(str(e)))
    await p1.goto(URL); await p1.evaluate("localStorage.clear()"); await p1.reload(); await p1.wait_for_timeout(300)
    await p1.evaluate(SETUP); await p1.wait_for_timeout(800)
    p2=await ctx.new_page(); p2.on('pageerror',lambda e:errs.append(str(e))); await p2.goto(URL); await p2.wait_for_timeout(600)
    await p1.click('[data-pick]'); await p1.wait_for_timeout(200)
    await p2.wait_for_timeout(300); await p2.reload(); await p2.wait_for_timeout(600)
    mid=await p1.evaluate("myMatches(S.D,myTeam())[0].id")
    await p1.click('[data-input="%s"]'%mid); await p2.click('[data-input="%s"]'%mid); await p1.wait_for_timeout(300)
    for pg,v in [(p1,['50','10']),(p2,['10','50'])]:
      ins=await pg.query_selector_all('[data-sp]'); await ins[0].type(v[0]); await ins[1].type(v[1])
    await p1.click('[data-act="send"]'); await p1.wait_for_timeout(1500)
    await p2.click('[data-act="send"]'); await p2.wait_for_timeout(1500)
    print('p2:',await p2.inner_text('#sendst'))
    await p2.screenshot(path='/tmp/i_conflict.png')
    # same content resend from p2 page should be ok
    await p2.click('[data-x]')
    mid2=await p1.evaluate("myMatches(S.D,myTeam()).filter(m=>!m.ev.done)[0].id")
    await p1.evaluate("B.setDelay(17000)")
    await p1.click('[data-input="%s"]'%mid2); ins=await p1.query_selector_all('[data-sp]'); await ins[0].type('50'); await ins[1].type('5')
    await p1.click('[data-act="send"]'); await p1.wait_for_timeout(6000); print('slow:',await p1.inner_text('#sendst'))
    await p1.wait_for_timeout(10500); print('after timeout:',await p1.inner_text('#sendst'), await p1.evaluate("Object.keys(Q())"))
    await p1.evaluate("B.setDelay(300)"); await p1.wait_for_timeout(3000)
    await p1.click('[data-qsend]'); await p1.wait_for_timeout(1500)
    print('after resend queue', await p1.evaluate("Object.keys(Q())"), await p1.evaluate("S.D.byId['%s'].ev.done"%mid2))
    print('errors',errs)
    await b.close()
asyncio.run(main())
