"""トリケラスリー：枠の3段階の表示・チーム名と数を出さないこと・同じチーム名のお知らせ。python3 test/stage.py"""
import asyncio, re, pathlib
from playwright.async_api import async_playwright
from watch import serve, FORM, AUTH, BASE
SH = pathlib.Path(__file__).parent / 'shots'; SH.mkdir(exist_ok=True)
n = 0
def check(c, l):
    global n
    if not c: raise AssertionError('NG: ' + l)
    n += 1; print('ok', n, l)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 375, 'height': 812})
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__SUM_WAIT=200; window.__FAKE_DELAY=5;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'admin/?fake=1&box=test'); await adm.evaluate("localStorage.clear(); " + AUTH); await adm.reload(); await adm.wait_for_timeout(1000)
        async def pool(p, **d): await adm.evaluate("([p,d]) => window.__t3.B.batch([{op:'update', path:'t3/test/pools/'+p, data:d}])", [p, d]); await adm.wait_for_timeout(250)
        async def gen(v): await adm.evaluate("(g) => window.__t3.B.batch([{op:'set', path:'t3/test/conf/entry', data:{openAt:0, generalAt:g, closeAt:0, stopped:false}}])", v); await adm.wait_for_timeout(300)
        await adm.evaluate("(ps) => window.__t3.B.batch(ps.map(p => ({op:'set', path:'t3/test/pools/'+p, data:{cap:60, localCap:27, seq:0, conf:0, wait:0, wseq:0, last:'', q:[]}})))", ['ex_team','ex_solo','bg_team','bg_solo'])
        await gen(1)
        p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(str(e)))
        await p.goto(BASE + '?fake=1&box=test'); await p.wait_for_timeout(700)
        r = await p.evaluate("([f,k]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, k, false)).then(x => x.status)", [FORM(1), 'k01xxxxxxxxxxxxxxxxx'])
        check(r == 'ok', '1チーム申し込み済みにする')
        await p.reload(); await p.wait_for_timeout(700); await p.click('#openForm'); await p.wait_for_timeout(300)
        async def left(i='leftEx'): return re.sub(r'\s|\u200b', '', await p.inner_text('#' + i))
        async def st(pre, conf, wait, want, cap=60, lc=27):
            await pool('ex_team', cap=cap, localCap=lc, conf=conf, wait=wait, waitCap=20); t = await left()
            check(t == want and not re.search(r'\d', t), f'{"先行" if pre else "一般"} 確定{conf} 待ち{wait} → {t}')
        await st(0, 0, 0, '受付中'); await st(0, 47, 0, '受付中'); await st(0, 48, 0, '残りわずか'); await st(0, 59, 0, '残りわずか')
        await st(0, 60, 0, '満枠（キャンセル待ちで受け付けます）'); await st(0, 58, 2, '満枠（キャンセル待ちで受け付けます）'); await st(0, 60, 20, '満枠（キャンセル待ちもいっぱいです）')
        await st(0, 3, 0, '受付中', cap=5); await st(0, 4, 0, '残りわずか', cap=5)
        await gen(4102444800000)
        await st(1, 21, 0, '先行受付中'); await st(1, 22, 0, '先行枠残りわずか'); await st(1, 27, 0, '先行の枠は埋まりました')
        await gen(1); await pool('ex_team', cap=60, conf=48, wait=0)
        # 同じ名前
        vis = lambda: p.is_visible('#dupName')
        async def name(v): await p.fill('[name=name]', v); await p.dispatch_event('[name=name]', 'change'); await p.wait_for_timeout(300)
        await name('チーム1'); check(not await vis(), '部門を選ぶ前は出さない')
        await p.check('[name=div][value=ex]', force=True); await p.wait_for_timeout(300); check(await vis(), '同じ部門に同じ名前があると知らせる')
        for th in ('light', 'dark'):
            if th == 'dark': await p.click('#themeBtn')
            await p.evaluate("document.querySelector('#ef .seg2').scrollIntoView()"); await p.screenshot(path=str(SH / f'stage-{th}.png'))
        await p.evaluate("document.getElementById('dupName').scrollIntoView({block:'center'})"); await p.screenshot(path=str(SH / 'dup.png'))
        check(await p.evaluate("document.documentElement.scrollWidth <= innerWidth"), '横にはみ出さない')
        await p.check('[name=div][value=bg]', force=True); await p.wait_for_timeout(300); check(not await vis(), '別の部門なら出さない')
        await p.check('[name=div][value=ex]', force=True); await name('チー ム1'); check(await vis(), '空白だけの違いも同じ名前')
        await p.type('[name=name]', 'あ'); check(not await vis(), '直し始めたら消える')
        await name('a/b'); check(not await vis(), '「/」入りでもエラーにならない')
        # どこにも出ない・覚えない
        await p.wait_for_timeout(700); await p.evaluate("localStorage.removeItem('t3_draft_test')"); await p.reload(); await p.wait_for_timeout(900)
        t = await p.inner_text('body'); check('チーム1' not in t and '申し込んだチーム' not in t and '48' not in t, 'ほかのチームの名前も数も画面に出ない')
        c = await p.evaluate("localStorage.getItem('t3_cache_test')"); check(c and 'チーム1' not in c, '開いた直後用の情報は残り、チーム名は入っていない')
        check(not await p.evaluate("!!window.__t3.PS.watching"), '開いただけでは、申込の一覧を受け取らない')
        check(not errs, '画面のエラーなし ' + str(errs[:3])); print('ALL OK', n)
asyncio.run(main())
