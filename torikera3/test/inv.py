"""トリケラスリー：招待（参加費なし）の印。エントリーの運営画面で付け、当日の受付・請求に効くか。python3 test/inv.py"""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from day import open_all, serve, ent, click_ok, BASE, check, SHOT
from playwright.async_api import async_playwright
import day as T

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__FAKE_DELAY=2; window.__AUTO_WAIT=200;")
        errs = []; adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'taikai/admin/?fake=1&box=test')
        AUTH = "sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))"
        await adm.evaluate("localStorage.clear(); " + AUTH); await adm.reload(); await adm.wait_for_timeout(1000)
        E = [ent(i, 'ex', 'team') for i in range(1, 13)] + [ent(i, 'bg', 'team') for i in range(21, 31)] + [ent(40, 'ex', 'solo')]
        await adm.evaluate("""async (E) => { const B = window.__t3a.B; const w = [{op:'set', path:'t3staff/list', data:{emails:[], owner:'owner@example.com'}}]; E.forEach(([k,d]) => { w.push({op:'set', path:'t3/test/ent/'+k, data:d}); w.push({op:'set', path:'t3/test/pub/'+k, data:{no:d.no, div:d.div, kind:d.kind, status:'ok', wno:0, name:d.name||'', at:1}}); });
          for (const p of ['ex_team','ex_solo','bg_team','bg_solo']) w.push({op:'set', path:'t3/test/pools/'+p, data:{cap:40, localCap:27, seq:50, conf:12, wait:0, wseq:0, last:'', q:[]}}); await B.batch(w); }""", E)
        K, K2 = E[0][0], E[1][0]
        ea = await ctx.new_page(); ea.on('pageerror', lambda e: errs.append('ent ' + str(e)))
        await ea.goto(BASE + 'admin/?fake=1&box=test'); await ea.evaluate(AUTH); await ea.reload(); await ea.wait_for_timeout(1500)
        check(await ea.locator('[data-inv]').count() == 22 and await ea.locator('[data-inv="%s"]' % E[-1][0]).count() == 0, '招待の印はチームだけに付けられる')
        await open_all(ea); await ea.locator('[data-inv="%s"]' % K).click(); await ea.wait_for_timeout(200)
        check(not await ea.is_checked('[data-inv="%s"]' % K) and '招待（参加費なし）にしますか' in await ea.inner_text('#ovIn'), '押すと確認が出て、まだ付かない')
        await ea.click('#ovNo'); check(not await ea.evaluate("(k) => window.__t3.A.ents.find(x => x.key === k).inv", K), 'やめると付かない')
        await open_all(ea); await ea.locator('[data-inv="%s"]' % K).click(); await ea.wait_for_timeout(200); await ea.click('#ovOk'); await ea.wait_for_timeout(600)
        check(await ea.is_checked('[data-inv="%s"]' % K) and await ea.locator('.tag.inv').count() == 1, '招待の印が付く')
        check(await ea.evaluate("document.documentElement.scrollWidth <= innerWidth"), '一覧が横にはみ出さない')
        await ea.locator('.tag.inv').scroll_into_view_if_needed(); await ea.wait_for_timeout(3600); await ea.screenshot(path=str(SHOT / 'i1_list.png'))
        pub = await ea.evaluate("(k) => window.__t3.B.get('t3/test/pub/' + k)", K); check(not pub or 'inv' not in pub, '参加者に見える一覧には、招待の印を出さない')
        # 当日の受付
        await adm.reload(); await adm.wait_for_timeout(900); await adm.click('#setupBtn'); await adm.wait_for_timeout(500)
        await adm.click('[data-tab=prep]'); await adm.wait_for_timeout(500); await adm.click('#draw'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.click('#pubDraft'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(1000)
        await adm.click('[data-tab=recv]'); await adm.wait_for_timeout(400)
        row = adm.locator('.rx', has=adm.locator('[data-rv="%s"]' % K))
        check('招待・参加費なし' in await row.inner_text() and await adm.locator('.chip.inv').count() == 1, '受付：招待のチームだけに「招待・参加費なし」')
        check(await adm.evaluate("document.documentElement.scrollWidth <= innerWidth"), '受付が横にはみ出さない')
        await row.scroll_into_view_if_needed(); await adm.screenshot(path=str(SHOT / 'i2_recv.png'))
        await adm.evaluate("(k) => window.__t3a.updConf(n => { n.day = Date.now() - 570 * 60000; }, '')", K); await adm.wait_for_timeout(300)
        await adm.click('[data-rv="%s"]' % K); await adm.wait_for_timeout(400); check('参加費なし' in await adm.inner_text('#toast'), '受付したときも「参加費なし」と知らせる')
        # 請求：中止・取り消し・無断欠場のどれも出さない。ほかのチームの額は変わらない
        await adm.click('[data-tab=bill]'); await adm.wait_for_timeout(300); await adm.check('#stOn'); await adm.fill('#stT', '67000'); await adm.click('#stSave'); await adm.wait_for_timeout(500)
        bl = lambda: adm.eval_on_selector_all('[data-bk]', "L => L.map(x => [x.dataset.bk, x.querySelector('[data-b=amt]').value])")
        L = dict(await bl()); check(not any(k.startswith(K + '|') for k in L) and L[K2 + '|天候で中止'] == '3000', '中止の請求：招待は0、ほかは変わらず（22チーム＋個人1人で割って3,000円）%s' % L.get(K2 + '|天候で中止'))
        await adm.uncheck('#stOn'); await adm.click('#stSave'); await adm.wait_for_timeout(300)
        f = await adm.evaluate("[true, false].map(inv => window.__t3a.cancelFee({ status: 'cancel', kind: 'team', inv, cancelAt: Date.parse('2027-03-25T12:00:00+09:00') }))"); check(f == [0, 3000], 'キャンセル料：招待は0円')
        await adm.evaluate("(k) => window.__t3a.toggleRecv(k)", K); await adm.wait_for_timeout(300)
        await adm.evaluate("window.__t3a.updConf(n => { n.phase = 'done'; }, '')"); await adm.wait_for_timeout(300); await adm.click('[data-tab=bill]'); await adm.wait_for_timeout(300)
        L = dict(await bl()); check(K + '|無断欠場' not in L and K2 + '|無断欠場' in L, '無断欠場：招待には請求しない'); check('招待（請求しない）' in await adm.inner_text('#pane'), '請求の画面に、招待のチーム名を出す')
        # 招待をやめる
        await open_all(ea); await ea.locator('[data-inv="%s"]' % K).click(); await ea.wait_for_timeout(200); await ea.click('#ovOk'); await ea.wait_for_timeout(600)
        check(await ea.locator('.tag.inv').count() == 0, '招待をやめられる')
        # 取り消したあとでも、印を直せる（請求が変わることを知らせる）
        await ea.evaluate("(k) => window.__t3.cancelEnt(k)", K); await ea.wait_for_timeout(500); await ea.select_option('#fSt', 'cancel'); await ea.wait_for_timeout(300)
        await open_all(ea); await ea.locator('[data-inv="%s"]' % K).click(); await ea.wait_for_timeout(200); check('請求するかどうかが変わります' in await ea.inner_text('#ovIn'), '取り消し済み：請求が変わると知らせる'); await ea.click('#ovOk'); await ea.wait_for_timeout(600)
        check(await ea.evaluate("(k) => window.__t3.A.ents.find(x => x.key === k).inv", K) is True, '取り消し済みでも招待の印を直せる')
        # 参加者は、申し込みに招待の印を入れられない（ルールの hasOnly）
        rl = await ea.evaluate("fetch('?fake=1').then(r => r.text()).then(t => { const m = t.match(/d\\.keys\\(\\)\\.hasOnly\\(\\['key','pool'[^\\]]*\\]/); return m && m[0]; })"); check(rl and "'inv'" not in rl, '申し込みのルールは招待の項目を受け付けない')
        check(not errs, 'エラーなし ' + str(errs[:2])); await b.close()
    print('ALL OK', T.n)
if __name__ == "__main__": asyncio.run(main())
