"""月いち参加者画面：前回の内容をすぐ出す・version.json で版を確かめる"""
import asyncio, json, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
n = 0
def check(c, l):
    global n
    if not c: raise AssertionError('NG ' + l)
    n += 1; print('ok', n, l)
def doc(upd, teams):
    st = {'settings': {'開催日': '2026-12-20'}, 'courts': 4, 'players': [{'name': '甲', 'team': 1}], 'teams': [{'no': i, 'name': t} for i, t in enumerate(teams, 1)], 'matches': [], 'standings': [], 'champions': []}
    body = json.dumps({'state': st, 'records': {}})
    return {'fields': {'body': {'stringValue': body}, 'updatedAt': {'stringValue': upd}, 'seq': {'integerValue': '5'}}}
state = {'delay': 0, 'doc': doc('12/08 10:00', ['チームA']), 'ver': None, 'vreq': 0, 'pagereq': 0}
async def serve(route):
    u = route.request.url
    if 'firestore.googleapis.com' in u:
        if state['delay']: await asyncio.sleep(state['delay'])
        return await route.fulfill(status=200, body=json.dumps(state['doc']), headers={'content-type': 'application/json'})
    if u.startswith('http://tk.test/'):
        p = u.split('http://tk.test/')[1].split('?')[0]
        if p.endswith('version.json'):
            state['vreq'] += 1
            return await route.fulfill(status=200, body=json.dumps({'v': state['ver']}) if state['ver'] else (ROOT / p).read_text(), headers={'content-type': 'application/json'})
        if p.endswith('/'): p += 'index.html'; state['pagereq'] += 1
        return await route.fulfill(status=200, body=(ROOT / p).read_bytes(), headers={'content-type': 'text/html'})
    return await route.abort()
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844}); await ctx.route('**/*', serve)
        errs = []
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('http://tk.test/tsukiichi/'); await pg.wait_for_timeout(1500)
        t = await pg.inner_text('body')
        check('チームA' in t, '初回：サーバーの内容が出る')
        # 2回目：サーバーの返事が遅い → 前回の内容がすぐ出て、届いたら差し替わる
        state['delay'] = 3; state['doc'] = doc('12/08 11:00', ['チームB'])
        pg2 = await ctx.new_page(); pg2.on('pageerror', lambda e: errs.append(str(e)))
        await pg2.goto('http://tk.test/tsukiichi/'); await pg2.wait_for_timeout(600)
        t = await pg2.inner_text('body'); s = await pg2.inner_text('#syncStatus')
        check('チームA' in t and '最新を読み込んでいます' in s, '2回目：電波を待たずに前回の内容が出る（' + s + '）')
        await pg2.wait_for_timeout(3500)
        t = await pg2.inner_text('body'); s = await pg2.inner_text('#syncStatus')
        check('チームB' in t and 'チームA' not in t and '11:00' in s, '最新が届いたら差し替わる（' + s + '）')
        # 版の確認：version.json を見て切り替わる。ページ全体は取り直さない
        state['delay'] = 0; state['ver'] = '2099.01.01-1'; before = state['pagereq']
        pg3 = await ctx.new_page(); pg3.on('pageerror', lambda e: errs.append(str(e)))
        await pg3.goto('http://tk.test/tsukiichi/'); await pg3.wait_for_timeout(7000)
        check('v=2099.01.01-1' in pg3.url and state['vreq'] >= 1, '版の確認は version.json で、新しい版へ切り替わる')
        check(state['pagereq'] - before == 2, '取り直したページは、開いたときと切り替えの2回だけ')
        # 公開データが消えたあとに開く：覚えた内容を出し続けない
        state['ver'] = None; state['doc'] = None
        async def gone(route):
            await route.fulfill(status=404, body='{}', headers={'content-type': 'application/json'})
        await ctx.route('**/firestore.googleapis.com/**', gone)
        pg4 = await ctx.new_page(); pg4.on('pageerror', lambda e: errs.append(str(e)))
        await pg4.goto('http://tk.test/tsukiichi/'); await pg4.wait_for_timeout(2500)
        t = await pg4.inner_text('body'); left = await pg4.evaluate("Object.keys(localStorage).filter(k => k.startsWith('tkv_cache_')).length")
        check('チームB' not in t and left == 0, '公開データが消えたら、覚えた内容を消して出さない')
        # サーバーから受け取って出している画面でも、消えたと分かったら出さない
        await pg2.evaluate("document.getElementById('syncRetry').click()"); await pg2.wait_for_timeout(2500)
        t = await pg2.inner_text('body')
        check('チームB' not in t, '受け取って出していた速報も、消えたと分かったら出さない')
        check(not errs, '画面のエラーなし ' + str(errs[:3]))
        print('ALL OK', n)
asyncio.run(main())
