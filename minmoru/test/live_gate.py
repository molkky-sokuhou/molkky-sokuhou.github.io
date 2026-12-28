"""本番の画面：ルール公開前は案内、公開後は使えること（保存先は差し替え）"""
import asyncio
from playwright.async_api import async_playwright
FAKE='''(()=>{const real=BK.fake({key:'gate',delay:20});let ok=false;window.__open=()=>{ok=true};const deny=()=>{const e=new Error('x');e.code='permission-denied';return e};
BK.fire=()=>Object.assign({},real,{kind:'fire',subDoc:(p,cb,er)=>{if(!ok){setTimeout(()=>er(deny()),20);return()=>{}}let n=0;const off=real.subDoc(p,d=>{cb(d,n++===0&&window.__second);window.__second=true});return off},fresh:p=>ok?real.fresh(p):Promise.reject(deny()),get:p=>ok?real.get(p):Promise.reject(deny()),rulesState:()=>Promise.resolve(ok?'ok':'old')});
useBackend(false);})()'''
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=await (await b.new_context(viewport={'width':375,'height':760})).new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.route('**/gstatic.com/**',lambda r:r.abort())
    await pg.goto('http://localhost:8770/index.html'); await pg.evaluate(FAKE); await pg.evaluate('subscribe()'); await pg.wait_for_timeout(200); print('参加者:',(await pg.inner_text('.box')).replace('\n',' '))
    await pg.goto('http://localhost:8770/admin/index.html'); await pg.wait_for_timeout(1500); await pg.evaluate(FAKE); await pg.evaluate('adminEnter()'); await pg.wait_for_timeout(300); print('運営・公開前:',(await pg.inner_text('.box')).replace('\n',' ')); await pg.screenshot(path='/tmp/s_gate.png',full_page=True)
    await pg.evaluate('__open();checkRules()'); await pg.wait_for_timeout(400); print('運営・公開後:',(await pg.inner_text('.box')).replace('\n',' ')); await pg.click('[data-act="create"]'); await pg.wait_for_timeout(400); print('名簿欄',await pg.is_visible('#pplOne'),errs)
    for i in range(2):
      await pg.click('[data-act="refresh"]'); await pg.wait_for_timeout(400); print('最新:',await pg.inner_text('#toast'))
    await b.close()
asyncio.run(main())
