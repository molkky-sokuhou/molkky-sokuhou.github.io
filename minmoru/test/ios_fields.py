"""iPhone の日付・時刻欄のはみ出し検査。欄を iPhone と同じ数え方（content-box）にして、全部のタブで親の箱から出ないか見る。
   出ていたら終了コード1（公開の前に必ず動かす）"""
import asyncio,sys
from playwright.async_api import async_playwright
JS='''()=>[...document.querySelectorAll('input[type=date],input[type=time],input[type=datetime-local],input[type=month]')].filter(e=>e.offsetParent).map(e=>{const b=e.closest('.box,.sheet')||document.body;const p=b.getBoundingClientRect(),cs=getComputedStyle(b);let r=e.getBoundingClientRect().right;for(let q=e.parentElement;q&&q!==b;q=q.parentElement)if(getComputedStyle(q).overflowX==='hidden')r=Math.min(r,q.getBoundingClientRect().right);return {id:e.id,over:Math.round(r-(p.right-parseFloat(cs.paddingRight)))}})'''
async def main():
  bad=[];seen=0
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for w in (320,375,393):
      pg=await (await b.new_context(viewport={'width':w,'height':760})).new_page()
      await pg.goto('http://localhost:8770/preview.html'); await pg.click('[data-dm="admin"]'); await pg.click('[data-act="create"]'); await pg.wait_for_timeout(900)
      await pg.add_style_tag(content='input[type=date],input[type=time],input[type=datetime-local],input[type=month]{box-sizing:content-box!important}')
      for t in ['setup','people','home','games','day']:
        await pg.click(f'[data-tab="{t}"]'); r=await pg.evaluate(JS); seen+=len(r); bad+=[(w,t,x) for x in r if x['over']>1]
    await b.close()
  print('日付欄',seen,'か所を検査','NG '+str(bad) if bad else 'ok'); sys.exit(1 if bad or not seen else 0)
asyncio.run(main())
