"""押したときに画面が拡大しないかの検査：全部の要素が touch-action: manipulation、入力欄が16px以上。NG なら終了コード1"""
import asyncio,sys
from playwright.async_api import async_playwright
JS='''()=>{const v=[...document.body.querySelectorAll('*')].filter(e=>e.getClientRects().length);return {n:v.length,ta:v.filter(e=>getComputedStyle(e).touchAction!=='manipulation').map(e=>e.tagName+'.'+e.className),inp:v.filter(e=>/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&!/checkbox|radio/.test(e.type)).map(e=>[e.id||e.className,parseFloat(getComputedStyle(e).fontSize)])}}'''
async def main():
  bad=[];n=0;inp=set()
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg=await (await b.new_context(viewport={'width':375,'height':760},has_touch=True)).new_page()
    async def ck(w):
      nonlocal n
      r=await pg.evaluate(JS);n+=r['n'];inp.update(map(tuple,r['inp']));bad.extend((w,x) for x in r['ta']);bad.extend((w,x) for x in r['inp'] if x[1]<16)
    await pg.goto('http://localhost:8770/preview.html');await ck('参加者')
    await pg.click('[data-dm="admin"]');await ck('運営の入口');await pg.click('[data-act="create"]');await pg.wait_for_timeout(900)
    for t in ['setup','people','home','games','day']: await pg.click(f'[data-tab="{t}"]');await ck(t)
    # 送信の窓（得点・PIN）
    await pg.click('[data-tab="people"]');await pg.click('[data-act="sample"]');await pg.wait_for_timeout(1200)
    await pg.click('.pchip >> nth=0');await ck('人の窓')
    await b.close()
  print('要素',n,'入力欄',sorted(inp),'NG '+str(bad[:20]) if bad else 'ok');sys.exit(1 if bad or not n else 0)
asyncio.run(main())
