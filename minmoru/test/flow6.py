import asyncio
from playwright.async_api import async_playwright
B='http://localhost:8770/'
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for perm in (['clipboard-read','clipboard-write'],[]):
      ctx=await b.new_context(viewport={'width':375,'height':740},permissions=perm); pg=await ctx.new_page(); errs=[]
      pg.on('pageerror',lambda e:errs.append(str(e)))
      await pg.goto(B+'admin/'); await pg.click('[data-act="create"]'); await pg.wait_for_timeout(900); await pg.click('[data-tab="home"]')
      if not perm: await pg.evaluate("Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>Promise.reject()}});document.execCommand=()=>false")
      await pg.click('[data-act="copylink"]'); await pg.wait_for_timeout(200); print(await pg.inner_text('#toast'))
      if perm: print(await pg.evaluate('navigator.clipboard.readText()'))
      await pg.screenshot(path='/tmp/link.png'); await pg.goto(B); await pg.wait_for_timeout(300); print((await pg.inner_text('#app')).replace('\n',' ')); print('errors',errs)
    await b.close()
asyncio.run(main())
