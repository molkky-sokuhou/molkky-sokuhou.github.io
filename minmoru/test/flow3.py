import asyncio
from playwright.async_api import async_playwright
URL='http://localhost:8770/preview.html'
async def shot(pg,name,full=False): await pg.screenshot(path=f'/tmp/h_{name}.png',full_page=full)
SETUP='''(o)=>B.staffTx('pub/t',cur=>{let d=OPS.create(null);const c=Object.assign(defCfg(),o.cfg);c.ko=Object.assign(defCfg().ko,o.cfg.ko||{});d=OPS.saveCfg(d,c,{name:o.name});d=OPS.addPeople(d,o.people);d=OPS.start(d);d.pinOn=false;
 const D=derive(d);const order=o.people;D.lg.forEach(m=>{const a=d.teams[m.t[0]].n,b=d.teams[m.t[1]].n;const w=o.win[a+b]!==undefined?o.win[a+b]:(o.win[b+a]!==undefined?1-o.win[b+a]:0);d=OPS.setResult(d,m.id,{ev:d.ev,op:'u'+ENG.rid(6),s:[{p:w===0?[50,20]:[20,50]}]},'',true)});return d;}).then(()=>B.setStaff('sec/pin',{pin:'',pinId:''}))'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=await (await b.new_context(viewport={'width':390,'height':844})).new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto(URL); await pg.evaluate("localStorage.clear()"); await pg.reload(); await pg.wait_for_timeout(300)
    # a>b, b>c, c>a, all beat d, ko top 2 -> cut tie among a,b,c (3-way for 1st)
    await pg.evaluate(SETUP,{'name':'同点の日','cfg':{'unit':1,'fmt':'rr_ko','ko':{'adv':2},'keys':['w','h2h']},'people':['a','b','c','d'],'win':{'ab':0,'bc':0,'ca':0,'ad':0,'bd':0,'cd':0}})
    await pg.wait_for_timeout(800)
    await pg.click('[data-dm="admin"]'); await pg.wait_for_timeout(500); await pg.click('[data-tab="home"]'); await shot(pg,'tiehome',True)
    await pg.click('[data-act="advance"]'); await pg.wait_for_timeout(300); await shot(pg,'tieadv')
    await pg.click('[data-ok]'); await pg.wait_for_timeout(1000)
    print('seeds',await pg.evaluate("S.D.s2.seeds.map(id=>S.D.teams[id].n)"))
    await pg.click('[data-tab="home"]'); await pg.wait_for_timeout(200)
    await pg.click('[data-act="tie"]'); await pg.wait_for_timeout(300)
    await pg.click('[data-td="0"]'); await pg.wait_for_timeout(100); await shot(pg,'tiedlg')
    await pg.click('#tieok'); await pg.wait_for_timeout(1200)
    print('seeds after',await pg.evaluate("S.D.s2.seeds.map(id=>S.D.teams[id].n)"))
    print('ties left',await pg.evaluate("openTies(S.D).length"))
    # map editor
    await pg.click('[data-tab="setup"]'); await pg.wait_for_timeout(100); await pg.click('[data-act="mapnew"]'); await pg.wait_for_timeout(200)
    for i in [3,4,5,0]: await pg.click('[data-cell="%d"]'%i)
    await pg.click('[data-act="mapmode"][data-v="hq"]'); await pg.click('[data-pt="t1"]')
    await pg.click('[data-act="mapmode"][data-v="wc"]'); await pg.click('[data-pt="r0"]')
    await pg.fill('#mapLabel','北公園 多目的広場')
    await shot(pg,'mapedit',True)
    await pg.click('[data-act="cfgsave"]'); await pg.wait_for_timeout(1000)
    await pg.click('[data-dm="view"]'); await pg.wait_for_timeout(300); await pg.click('[data-tab="venue"]'); await shot(pg,'venue',True)
    # new event
    await pg.click('[data-dm="admin"]'); await pg.wait_for_timeout(300); await pg.click('[data-tab="games"]'); await pg.wait_for_timeout(200)
    await pg.evaluate("B.staffTx('pub/t',cur=>OPS.finish(cur))"); await pg.wait_for_timeout(800)
    await pg.click('[data-tab="home"]'); await pg.click('[data-act="newev"]'); await pg.wait_for_timeout(300); await shot(pg,'newev')
    await pg.click('[data-ok]'); await pg.wait_for_timeout(1000); await shot(pg,'newhome',True)
    print('people kept',await pg.evaluate("S.doc.people.length"), await pg.evaluate("S.doc.status"))
    print('errors',errs)
    await b.close()
asyncio.run(main())
