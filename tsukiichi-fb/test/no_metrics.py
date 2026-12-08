"""月いち運営：計測の記録はなくした。受付しても計測の記録を書かず、システムタブに「計測」が出ない"""
import asyncio, os, json, urllib.request
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.abspath(__file__))
ADMIN = 'file://' + os.path.join(HERE, '..', 'admin', 'index.html'); SRV = 'http://localhost:8765'
def get(p): return urllib.request.urlopen(SRV + p).read()
async def main():
    get('/reset'); errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(); ctx = await b.new_context(viewport={'width': 375, 'height': 800})
        await ctx.add_init_script(f"window.__FAKE_URL='{SRV}';window.__SYS_GATE=1;window.__RULES_UID='UID9';localStorage.setItem('tk_devName','x');")
        A = await ctx.new_page(); A.on('pageerror', lambda e: errs.append(str(e)))
        posts = []
        A.on('request', lambda r: posts.append(r.post_data or '') if r.method == 'POST' else None)
        await A.goto(ADMIN); await A.wait_for_timeout(2500)
        await A.evaluate("document.querySelector('.nb[data-ph=sys]').click()"); await A.wait_for_timeout(800)
        txt = await A.inner_text('#ph-sys')
        await A.evaluate("document.querySelector('.nb[data-ph=entry]').click()"); await A.wait_for_timeout(500)
        wrote = [x for x in posts if '/metrics/' in x]
        print('sys has 計測:', '計測' in txt, 'metric writes:', len(wrote), 'errors:', errs)
        assert '計測結果' not in txt and not wrote and not errs, 'NG'
        print('ALL OK')
asyncio.run(main())
