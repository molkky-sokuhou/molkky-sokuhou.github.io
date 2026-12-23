"""トリケラスリー：タイムスケジュールの「ミニゲーム」の列（3列の時間割）。使い方：python3 test/mini_tt.py [画像の置き場所]"""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
SHOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
async def serve(route):
    u = route.request.url
    if not u.startswith('http://v.test/'): return await route.abort()
    p = u.split('http://v.test/')[1].split('?')[0]
    if p.endswith('/'): p += 'index.html'
    f = ROOT / p
    await (route.fulfill(status=200, body=f.read_bytes(), headers={'content-type': 'application/json' if p.endswith('.json') else 'text/html'}) if f.exists() else route.fulfill(status=404, body='nf'))
CARDS = "L => L.map(e => [e.dataset.k, e.innerText.replace(/\\s+/g, ' ').trim(), parseFloat(e.style.top), parseFloat(e.style.height), e.className.includes('kon'), e.className.includes('kend')])"
async def main():
    n = 0; errs = []
    def check(c, l):
        nonlocal n
        if not c: raise AssertionError('NG ' + l)
        n += 1; print('ok', n, l)
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        for w, fs in [(375, 16), (320, 16), (375, 20), (430, 16)]:
            for dark in ([False, True] if w == 375 and fs == 16 else [False]):
                ctx = await b.new_context(viewport={'width': w, 'height': 800}, device_scale_factor=2, timezone_id='Asia/Tokyo', color_scheme='dark' if dark else 'light'); await ctx.route('**/*', serve)
                pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
                await pg.goto('http://v.test/torikera3/taikai/?fake=1'); await pg.wait_for_selector('details.reg .ttv', state='attached')
                await pg.evaluate("(f) => { document.querySelectorAll('details.reg').forEach(d => d.open = true); if (f !== 16) document.documentElement.style.fontSize = f + 'px'; }", fs); await pg.wait_for_timeout(200)
                t = '%dpx・文字%d%s' % (w, fs, '・暗い' if dark else '')
                check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), t + '：横にはみ出さない')
                c = await pg.eval_on_selector_all('.tcol.c-mg .tk', CARDS)
                check([x[0] for x in c] == ['m1', 'm2', 'm3'] and '13:55ごろ〜' in c[0][1] and '14:40ごろ〜' in c[1][1] and '16:05' in c[2][1], t + '：3つのミニゲームが出る')
                cut = await pg.eval_on_selector_all('.ttv .tk:not(.sm)', "L => L.filter(e => e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1).map(e => e.innerText)")
                check(not cut, t + '：枠の中の文字が切れない %s' % cut)
                hd = await pg.eval_on_selector_all('.tth b', "L => L.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.innerText)"); check(not hd, t + '：見出しが切れない %s' % hd)
                if SHOT: await pg.locator('.ttv').first.screenshot(path=str(SHOT / ('mini_%d_%d_%d.png' % (w, fs, dark))))
                if w == 375 and fs == 16 and not dark:
                    await pg.click('.tcol.c-mg .tk[data-k=m1]'); s = await pg.inner_text('.tsel'); check('ドローショット王' in s and '29・30番コート' in s and '自分の試合が全部終わった人' in s, '押すと、場所と参加できる人が出る')
                    if SHOT:
                        import base64
                        u = await pg.evaluate("window.__t3d.ttPng(document.querySelector('.ttv'))"); (SHOT / 'mini_share.png').write_bytes(base64.b64decode(u.split(',')[1]))
                    async def draw(conf):
                        await pg.evaluate("(c) => { const d = document.createElement('div'); d.innerHTML = window.__t3d.ganttHTML(c, ['ex', 'bg']); document.querySelector('.ttv').replaceWith(d.firstElementChild); }", conf); return await pg.eval_on_selector_all('.tcol.c-mg .tk', CARDS)
                    M = lambda **k: [dict(id='m1', name='ドローショット王', at='13:55', place='A', st='wait'), dict(id='m2', name='籠棒王', at='14:40', place='A', st='wait'), dict(id='m3', name='シークレットゲーム', at='15:20', place='B', st='wait')]
                    base = await draw({'mini': M()})
                    m = M(); m[0].update(at='１４：０５', st='run'); m[2].update(at='15:30'); m[1].update(st='done')
                    c = await draw({'mini': m}); check('10分おそい' in c[0][1] and abs(c[0][2] - base[0][2] - 17) < .2 and c[0][4] and c[1][5], '時刻を直すと枠が動き、進行中・終わりも分かる（全角の数字でもよい）')
                    check('16:15' not in c[2][1] and '15:30ごろ〜' in c[2][1], '時刻を動かしたシークレットゲームは、決まっていない終わりの時刻を出さない')
                    if SHOT: await pg.locator('.ttv').first.screenshot(path=str(SHOT / 'mini_moved.png'))
                    c = await draw({'mini': M(), 'sch': {'ex': {'r1': {'dur': 60}}}}); check([x[2] for x in c] == [x[2] for x in base], '試合の時刻が動いても、ミニゲームは決めた時刻のまま')
                    m = M(); m[0]['at'] = ''; m[1]['at'] = '15:20'; c = await draw({'mini': m}); check(len(c) == 1 and '籠棒王 15:20ごろ〜' in c[0][1] and '16:05' in c[0][1] and 'ドローショット王' in await pg.inner_text('.ttv > p.note'), '同じ時刻は1つの枠に1つずつ時刻つきで、時刻なしは下に名前を出す')
                    await pg.click('.tcol.c-mg .tk'); s = await pg.inner_text('.tsel'); check('「籠棒王」　15:20ごろ〜　A' in s and '「シークレットゲーム」　15:20〜16:05　B' in s, 'まとめた枠を押すと、ゲームごとに時刻と場所が出る')
                    CUT = "L => L.filter(e => e.scrollHeight > e.clientHeight + 1).map(e => e.innerText)"
                    async def fits(): return not await pg.eval_on_selector_all('.tcol.c-mg .tk', CUT)
                    m = M(); m[1]['at'] = '15:40'; c = await draw({'mini': m}); check('16:05' in ' '.join(x[1] for x in c) and '〜 15:40' not in ' '.join(x[1] for x in c) and '〜15:40' not in ' '.join(x[1] for x in c) and await fits(), '籠棒王を15:40にしても、シークレットゲームの終わりは16:05のまま')
                    if SHOT: await pg.locator('.ttv').first.screenshot(path=str(SHOT / 'mini_group.png'))
                    m = M(); m[1]['at'] = '13:56'; c = await draw({'mini': m}); check(len(c) == 2 and '13:55' in c[0][1] and '13:56' in c[0][1] and await fits(), '1分ちがいでも、両方の名前と時刻が読める')
                    m = M(); m[0]['at'], m[1]['at'] = '14:40', '13:55'; c = await draw({'mini': m}); check([x[0] for x in c] == ['m2', 'm1', 'm3'] and '45分早い' in c[0][1] and '45分おそい' in c[1][1] and await fits(), '順番を入れ替えても、差は元の予定から数える')
                    m = M() + [dict(id='m4', name='追加ゲーム', at='16:30', place='', st='wait')]; c = await draw({'mini': m}); check(len(c) == 4 and '16:30ごろ〜' in c[3][1], '4つ目を足しても出る')
                    for bad in ['14:400', '13:55→14:05', '24:00', '9:5', 'あとで']:
                        m = M(); m[0]['at'] = bad; c = await draw({'mini': m}); check(len(c) == 2, '読めない時刻（%s）は、時間割に出さない' % bad)
                    m = M(); m[2]['at'] = '14:00'; m[0]['at'] = m[1]['at'] = '13:20'; await draw({'mini': m}); check('自由時間・観戦' in await pg.inner_text('.tcol.c-bg'), 'その時間にミニゲームがなければ、ビギナーの空き時間に「ミニゲーム」と出さない')
                    m[1]['at'] = '15:00'; await draw({'mini': m}); x = 'ミニゲーム・観戦' in await pg.inner_text('.tcol.c-bg'); m[1]['st'] = 'done'; await draw({'mini': m}); check(x and '自由時間・観戦' in await pg.inner_text('.tcol.c-bg'), '空き時間の前に始まって、もう終わったミニゲームは案内しない')
                    m = M(); m[0]['name'] = '<img src=x onerror=alert(1)>'; m[0]['place'] = '<img src=x>'; await draw({'mini': m}); await pg.click('.tcol.c-mg .tk'); check(await pg.locator('.ttv img').count() == 0 and '<img src=x>' in await pg.inner_text('.tsel'), '名前は文字として出す')
                    await draw({'mini': []}); check(await pg.locator('.ttv.wm').count() == 0 and await pg.locator('.tth b').count() == 2, 'ミニゲームがなければ2列のまま')
                await ctx.close()
        check(not errs, 'エラーなし %s' % errs); await b.close()
    print('ALL OK', n)
asyncio.run(main())
