"""トリケラスリー：版の切り替え。version.json で確かめ、切り替えの予告のあとに申し込みを送り始めたら移らずに待つ"""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2]
reqs = []
async def serve(route):
    url = route.request.url
    if not url.startswith('http://v.test/'): return await route.abort()
    p = url.split('http://v.test/')[1].split('?')[0]
    reqs.append(route.request.method + ' ' + p)
    if p.endswith('version.json'): return await route.fulfill(status=200, body='{"v":"2099.01.01-1"}', headers={'content-type': 'application/json', 'date': 'Mon, 01 Jan 2029 00:00:00 GMT'})
    if p.endswith('/'): p += 'index.html'
    f = ROOT / p
    if not f.exists(): return await route.fulfill(status=404, body='nf')
    await route.fulfill(status=200, body=f.read_bytes(), headers={'content-type': 'text/html'})
async def main():
    n = 0
    def check(c, l):
        nonlocal n
        if not c: raise AssertionError('NG ' + l)
        n += 1; print('ok', n, l)
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(); await ctx.route('**/*', serve)
        pg = await ctx.new_page(); await pg.goto('http://v.test/torikera3/?fake=1&box=test')
        await pg.wait_for_function("document.body.innerText.indexOf('切り替えます') >= 0", timeout=8000)
        await pg.evaluate("window.__t3.E.sending = true")
        await pg.wait_for_timeout(3000)
        check('v=2099' not in pg.url, '予告のあとに送り始めたら、送信中は移らない')
        await pg.evaluate("window.__t3.E.sending = false")
        await pg.wait_for_url('**v=2099.01.01-1**', timeout=15000)
        check(True, '送り終わったら新しい版へ移る')
        heads = [r for r in reqs if r.startswith('HEAD')]
        check(not heads, '開いたときの時刻合わせは version.json だけ（HEAD なし）')
        print('ALL OK', n)
asyncio.run(main())
