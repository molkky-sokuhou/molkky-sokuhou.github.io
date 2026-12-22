import asyncio,sys,json
from playwright.async_api import async_playwright
URL='http://localhost:8770/preview.html'
async def shot(pg,name,full=False): await pg.screenshot(path=f'/tmp/g_{name}.png',full_page=full)
SETUP='''(o)=>B.staffTx('pub/t',cur=>{let d=OPS.create(null);const c=Object.assign(defCfg(),o.cfg);c.lg=Object.assign(defCfg().lg,o.cfg.lg||{});c.ko=Object.assign(defCfg().ko,o.cfg.ko||{});d=OPS.saveCfg(d,c,{name:o.name});if(o.teams){o.teams.forEach(t=>{d=OPS.addTeam(d,t[0],t[1])});}else d=OPS.addPeople(d,o.people);d=OPS.start(d);d.pinOn=false;return d;}).then(()=>B.setStaff('sec/pin',{pin:'',pinId:''}))'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ctx=await b.new_context(viewport={'width':390,'height':844})
    pg=await ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(300)
    # A: 3-team rounds, win only
    await pg.evaluate(SETUP,{'name':'3チーム戦の日','cfg':{'unit':1,'fmt':'rnd','lg':{'rounds':3,'size':3},'input':'win','keys':['rp','sw']},'people':['あ','い','う','え','お','か','き','く','け','こ']})
    await pg.wait_for_timeout(900)
    await pg.click('[data-pick]'); await pg.wait_for_timeout(300)
    await pg.click('[data-input]'); await pg.wait_for_timeout(300); await shot(pg,'win3')
    await pg.click('[data-sw="0:1"]'); await pg.wait_for_timeout(200); await shot(pg,'win3b')
    await pg.click('[data-act="send"]'); await pg.wait_for_timeout(1500)
    await pg.click('[data-tab="games"]'); await shot(pg,'games3',True)
    await pg.click('[data-tab="stand"]'); await shot(pg,'stand3',True)
    # B: KO only 5 teams, team mode, final 3-sakidori, two-format ko
    await pg.evaluate(SETUP,{'name':'トーナメントの日','cfg':{'unit':3,'make':'team','fmt':'ko','f2':{'k':'two'},'ff':{'k':'bo','n':3},'ko':{'third':True}},'teams':[['赤組',['a','b','c']],['青組',['d','e','f']],['黄組',['g','h']],['緑組',['i','j','k']],['白組',['l','m','n']]]})
    await pg.wait_for_timeout(900)
    await pg.click('[data-tab="stand"]'); await shot(pg,'ko5',True)
    # open first ready KO match (admin) and enter tie 1-1 same totals
    await pg.click('[data-dm="admin"]'); await pg.wait_for_timeout(500); await pg.click('[data-tab="games"]'); await pg.wait_for_timeout(200)
    mid=await pg.evaluate("S.D.ko.filter(m=>m.ready)[0].id")
    await pg.click('[data-m="%s"]'%mid); await pg.wait_for_timeout(300)
    ins=await pg.query_selector_all('[data-sp]')
    for el,v in zip(ins,['50','30','30','50']): await el.type(v)
    await pg.wait_for_timeout(300); await shot(pg,'kotie')
    await pg.click('[data-pk="1"]'); await pg.wait_for_timeout(200); await shot(pg,'kotie2')
    await pg.click('[data-act="save"]'); await pg.wait_for_timeout(1200)
    await shot(pg,'kogames',True)
    # dark + big font screens
    await pg.click('[data-act="theme"]'); await pg.click('[data-act="fs"]'); await pg.click('[data-act="fs"]'); await pg.wait_for_timeout(200)
    for t in ['home','people','games','setup','sys']:
      await pg.click('[data-tab="%s"]'%t); await pg.wait_for_timeout(200); await shot(pg,'dk_a_'+t,True)
      w=await pg.evaluate("document.documentElement.scrollWidth"); print(t,'scrollW',w)
    await pg.click('[data-dm="view"]'); await pg.wait_for_timeout(400)
    for t in ['me','games','stand','venue']:
      await pg.click('[data-tab="%s"]'%t); await pg.wait_for_timeout(200); await shot(pg,'dk_v_'+t,True)
      w=await pg.evaluate("document.documentElement.scrollWidth"); print(t,'scrollW',w)
    print('errors',errs)
    await b.close()
asyncio.run(main())
