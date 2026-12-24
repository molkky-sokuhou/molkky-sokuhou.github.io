"""トリケラスリー：申込の一覧（1件2行。押すと詳細と操作が開く）。python3 test/list.py"""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from day import serve, ent, BASE, check, SHOT
from playwright.async_api import async_playwright
import day as T
NAMES = ['ロッホノース', '渦潮の向こう側', 'とくしま木こり倶楽部', 'スキットル', '吉野川リバーサイドモルッククラブ北島支部', 'すだち']
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__FAKE_DELAY=2;")
        errs = []; p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(str(e)))
        await p.goto(BASE + 'admin/?fake=1&box=test')
        await p.evaluate("localStorage.clear(); localStorage.setItem('t3_theme','light'); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))"); await p.reload(); await p.wait_for_timeout(900)
        E = [ent(i, 'ex', 'team') for i in range(1, 91)] + [ent(100, 'ex', 'solo')]
        for i, (k, d) in enumerate(E[:-1]):
            d.update(name=NAMES[i % 6], m1='だい', m2='タカ', m3='もりもり', local=False, club='ロッホノース', pref='兵庫')
            if i % 6 == 0: d['m4'] = 'フジコ'
        E[0][1].update(dev='staff', inv=True, contacted=True, memo='連絡は夕方'); E[1][1].update(dev='staff')
        E[2][1].update(status='wait', wno=1); E[3][1].update(status='wait', wno=2); E[4][1].update(inv=True, dev='staff', memo='あ')
        await p.evaluate("""async (E) => { const w = E.map(([k,d]) => ({op:'set', path:'t3/test/ent/'+k, data:d}));
          for (const q of ['ex_team','ex_solo','bg_team','bg_solo']) w.push({op:'set', path:'t3/test/pools/'+q, data:{cap:95, localCap:27, seq:100, conf:88, wait:2, wseq:2, last:'', q:q==='ex_team'?[E[2][0],E[3][0]]:[]}}); await window.__t3.B.batch(w); }""", E)
        await p.wait_for_timeout(700); K = E[0][0]; row = p.locator('.ent', has=p.locator('[data-open="%s"]' % K))
        hs = await p.eval_on_selector_all('.ent', 'L => L.map(x => x.getBoundingClientRect().height)')
        check(len(hs) == 91 and max(hs) <= 66, '閉じた1件は66px以下（最大 %d、全部で %dpx）' % (max(hs), sum(hs)))
        check(await p.locator('.edet:visible').count() == 0, '最初は全部閉じている')
        t = await row.inner_text(); check('招待' in t and 'メモ' in t and '未連絡' not in t and '0900' not in t, '閉じた行：招待・メモの印。電話は出ない')
        check('未連絡' in await p.locator('.ent', has=p.locator('[data-open="%s"]' % E[1][0])).inner_text(), '代理登録で連絡がまだなら「未連絡」')
        W = p.locator('.ent.wait'); check('待ち1番目' in await W.nth(0).inner_text() and '繰り上げ可' in await W.nth(0).inner_text() and '繰り上げ可' not in await W.nth(1).inner_text(), '繰り上げできるのは先頭だけ、と閉じたまま分かる')
        await p.locator('#alist').evaluate('e => e.scrollIntoView()'); await p.wait_for_timeout(200); await p.screenshot(path=str(SHOT / 'l1_closed.png'))
        await p.click('[data-open="%s"]' % K); check(await p.locator('.edet:visible').count() == 1 and '09000000001' in await row.inner_text(), '押すと、その1件だけ開いて電話番号が出る'); await p.screenshot(path=str(SHOT / 'l2_open.png'))
        # 開いて、メモを打っている間にほかの申し込みが届く
        m = p.locator('[data-memo="%s"]' % K); await m.fill(''); await m.type('とちゅう')
        await p.evaluate("(k) => window.__t3.B.batch([{op:'update',path:'t3/test/ent/'+k,data:{name:'新しい名前'}}])", E[5][0]); await p.wait_for_timeout(700)
        check(await m.input_value() == 'とちゅう' and await m.evaluate('e => e === document.activeElement'), '打っている間に一覧が変わっても、文字と入力の位置が残る')
        await p.click('[data-edit="%s"]' % K); check(await p.is_visible('#edf'), 'メモのすぐあとに「直す」を1回押すだけで開く'); await p.click('#ovNo'); await p.wait_for_timeout(1000)
        check((await p.evaluate("(k) => window.__t3.B.get('t3/test/ent/'+k)", K))['memo'] == 'とちゅう', 'メモは保存されている')
        check('新しい名前' in await p.inner_text('#alist') and await p.locator('.edet:visible').count() == 1, '打ち終わると一覧が新しくなり、開いた1件は開いたまま')
        await p.click('[data-open="%s"]' % K); check(await p.locator('.edet:visible').count() == 0, 'もう一度押すと閉じる')
        await p.click('#selBtn'); await p.wait_for_timeout(100); c = p.locator('[data-sel="%s"]' % K); await c.click(); check(await c.is_checked() and await p.locator('.edet:visible').count() == 0, '選ぶときは、行を開かずチェックだけ付く')
        await p.locator('#alist').evaluate('e => e.scrollIntoView()'); await p.screenshot(path=str(SHOT / 'l3_sel.png')); await p.click('#selBtn')
        for w in (320, 390):
            await p.set_viewport_size({'width': w, 'height': 844})
            for fs in range(3):
                await p.click('#fsBtn'); await p.click('[data-open="%s"]' % E[4][0]); await p.wait_for_timeout(80)
                check(await p.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.ebtn')].every(x => x.scrollWidth <= x.clientWidth + 1)"), '横にはみ出さない（幅%d %s）' % (w, await p.inner_text('#fsBtn')))
                if '特大' in await p.inner_text('#fsBtn'): await p.locator('#alist').evaluate('e => e.scrollIntoView()'); await p.screenshot(path=str(SHOT / ('l4_big%d.png' % w)))
                await p.click('[data-open="%s"]' % E[4][0])
        await p.click('#themeBtn'); await p.click('[data-open="%s"]' % K); await p.locator('#alist').evaluate('e => e.scrollIntoView()'); await p.screenshot(path=str(SHOT / 'l5_dark.png'))
        check(not errs, 'エラーなし ' + str(errs[:2])); await b.close()
    print('ALL OK', T.n)
asyncio.run(main())
