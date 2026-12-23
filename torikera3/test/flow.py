"""トリケラスリー：参加者の1日を時系列でたどる（受付前→試合中→入力後→予選おわり→勝ち上がり待ち→負けたあと→大会おわり）と、
エントリーの選択ボタン・完了画面。python3 test/flow.py（torikera3 で）。画面の写しは test/shots/f_*.png"""
import asyncio, day as D
from day import check, serve, ent, click_ok, BASE, SHOT
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 375, 'height': 812}); await ctx.route('**/*', serve)
        await ctx.add_init_script("window.__FAKE_DELAY=5; window.__AUTO_WAIT=300;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append('adm ' + str(e)))
        pl = await ctx.new_page(); pl.on('pageerror', lambda e: errs.append('pl ' + str(e)))
        async def shot(pg, n, full=True): await pg.screenshot(path=str(SHOT / ('f_' + n + '.png')), full_page=full)
        async def upd(js): await adm.evaluate("(js) => window.__t3a.updConf(new Function('n', js), 't')", js); await adm.wait_for_timeout(500); await pl.wait_for_timeout(500)
        await adm.goto(BASE + 'taikai/admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        ents = [ent(i, 'ex', 'team') for i in range(1, 15)] + [ent(i, 'bg', 'team') for i in range(21, 33)]
        await adm.reload(); await adm.wait_for_timeout(1200)
        await adm.evaluate("""async (E) => { const w = [{op:'set', path:'t3staff/list', data:{emails:[], owner:'owner@example.com'}}]; E.forEach(([k,d]) => w.push({op:'set', path:'t3/test/ent/'+k, data:d})); await window.__t3a.B.batch(w); }""", ents)
        await adm.wait_for_timeout(400); await adm.click('#setupBtn'); await adm.wait_for_timeout(700)
        await adm.click('[data-tab=prep]'); await adm.wait_for_timeout(400); await adm.click('#draw'); await adm.wait_for_timeout(600)
        await adm.click('#pubDraft'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(800)
        # 運営：当日の朝の切り替えボタンは1つだけ
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300)
        check(await adm.locator('[data-act=phase]').count() == 1, '運営：「大会を始める」のボタンは1つだけ')
        await shot(adm, 'a1_pair')
        # 8:00 受付前
        await upd("n.day = Date.now() - 480*60000")
        await pl.goto(BASE + 'taikai/?fake=1&box=test'); await pl.wait_for_timeout(900)
        check('全組' not in await pl.inner_text('#pickBox'), 'チーム選び：ビギナーに「全組」と出さない')
        check('時間が変わりました' not in await pl.inner_text('#main'), '組み合わせを公開しただけで「時間が変わりました」と出さない')
        rows = await adm.evaluate("window.__t3a.A.teams.rows"); me = [r for r in rows if r['div'] == 'ex'][0]['id']; bg = [r for r in rows if r['div'] == 'bg'][0]['id']
        await pl.click('.pk[data-id="%s"]' % me); await pl.wait_for_timeout(500)
        t = await pl.inner_text('.guide'); check('当日の流れ' in t and '9:15〜9:45' in t and '最初の試合' in t, '受付前：当日の流れ（受付→開会式→最初の試合）')
        await shot(pl, 'p1_morning')
        # 10:20 第1試合
        await adm.evaluate("async () => { const B = window.__t3a.B, m = {}; window.__t3a.A.teams.rows.forEach(r => { m[r.id] = Date.now() - 86400e3; }); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:{t:m}}]); }")
        await upd("n.phase='live'; n.day = Date.now() - 620*60000; n.map = {hq: 11, wc: 7}")
        vis = await pl.locator('[data-in]:visible').count(); check(vis == 1, '試合中：見えている入力ボタンは「次の試合」の1つだけ（%d）' % vis)
        y = await pl.evaluate("document.querySelector('.mc.big [data-in]').getBoundingClientRect().bottom + scrollY"); check(y < 812, '次の試合の入力ボタンが、開いた画面の中に見える（%d）' % y)
        check(await pl.locator('.mc.big .court .here').count() == 1 and '本部' in await pl.inner_text('.mc.big .cmap'), 'コート図に自分のコート・本部・トイレ')
        await shot(pl, 'p2_live')
        pin = [e for k, e in ents if k == me][0]['pin']
        await pl.click('.mc.big [data-in]'); await pl.wait_for_timeout(200); await pl.fill('#pinI', pin); await pl.click('#pinOk'); await pl.wait_for_timeout(200)
        check(await pl.locator('#ovS .gh .jb-me').count() == 1, '入力の表に「自分」の印')
        async def fill(v):
            for i, x in enumerate(await pl.query_selector_all('#ovS input[data-k]')): await x.fill(str(v[i]))
        async def mine_first(): return await pl.evaluate("(me) => { const D = window.__t3d.D; const m = D.modal.base; return m.teams[0] === me; }", me)
        await fill([50, 20, 50, 30] if await mine_first() else [20, 50, 30, 50]); await shot(pl, 'p3_grid', False)
        await pl.click('#gOk'); await pl.wait_for_timeout(200)
        check('確かめ合って' in await pl.inner_text('#ovS'), '登録の前に、相手と点数を確かめる案内'); await shot(pl, 'p4_confirm', False)
        await pl.click('#send'); await pl.wait_for_timeout(900)
        check('登録完了' in await pl.inner_text('#ovS') and not await pl.locator('#toast.show').count(), '登録完了：同じ知らせを重ねて出さない'); await shot(pl, 'p5_done', False)
        await pl.click('[data-close]'); await pl.wait_for_timeout(400)
        t = await pl.inner_text('#paneMe'); check(t.index('次の試合') < t.index('このあとの試合') < t.index('終わった試合'), '登録のあと：次 → このあと → 終わった の順')
        check(await pl.evaluate('scrollY') == 0, '登録のあとは、次の試合が見える位置に戻る'); await shot(pl, 'p6_after')
        # 送れていない結果があっても、次の試合は見える
        nid = await pl.get_attribute('.mc.big [data-in]', 'data-in')
        await pl.evaluate("""([id, me]) => { const m = window.__t3d.D.grp.find(x => x.id === id); const q = {}; q[id] = {mid:id, team:me, teams:m.teams, res:{s:[[50,1],[50,1]]}, n:'q'.repeat(16), at:Date.now(), name:'予選 第2試合', court:m.court}; localStorage.setItem('t3d_q_test', JSON.stringify(q)); localStorage.removeItem('t3d_pin_test_' + me); }""", [nid, me])
        await pl.evaluate("window.dispatchEvent(new Event('online'))"); await pl.wait_for_timeout(900)
        t = await pl.inner_text('#paneMe'); check('まだ届いていない結果が1件' in t and '次の試合' in t and await pl.get_attribute('.mc.big [data-in]', 'data-in') != nid, '未送信があっても、その次の試合に進む'); await shot(pl, 'p7_queued')
        check(t.index('次の試合') < t.index('送信を待っている試合') < t.index('終わった試合'), '未送信の試合は「終わった試合」に混ぜず、折りたたまない')
        # 先の試合にも入れられる
        await pl.click('.early summary'); await pl.wait_for_timeout(200); check(await pl.locator('.early [data-in]:visible').count() >= 1, '順番が入れ替わったときは、先の試合にも入れられる')
        await pl.evaluate("localStorage.removeItem('t3d_q_test')")
        # 運営：別のタブでは進行状況を縮める
        h1 = await adm.evaluate("document.getElementById('statusBox').offsetHeight"); await shot(adm, 'a2_run'); await adm.click('[data-tab=recv]'); await adm.wait_for_timeout(400)
        h2 = await adm.evaluate("document.getElementById('statusBox').offsetHeight"); check(h2 < 230, '運営：「進行」以外では進行状況を縮める（%d→%d）' % (h1, h2)); await shot(adm, 'a3_recv')
        # 「時間が変わりました」：予定どおりに終えたら出さない・早く終えて後ろが動いたら出す
        for lab, mins, want in [('予定の時刻', 640, False), ('10分早く', 630, True)]:
            await upd("n.day = Date.now() - %d*60000; n.sch = {}; n.timeAt = 1" % mins)
            await adm.evaluate("window.__t3a.endSlot('ex', 'p1')"); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(600)
            got = await adm.evaluate("window.__t3a.A.conf.timeAt > 1"); check(got == want, '回を終える（%s）：「時間が変わりました」は %s' % (lab, '出る' if want else '出ない'))
        await upd("n.sch = {}; n.timeAt = 1")
        # 最後の1試合だけ未送信のとき、「全部終わりました」と言わない
        await adm.evaluate("(me) => { const A = window.__t3a.A, L = A.ms.filter(m => m.st==='pre' && !m.res && m.teams.includes(me)); return window.__t3a.B.batch(L.slice(0, -1).map(m => ({op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:[50,5]},{p:[50,6]}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat:Date.now()}}))); }", me); await pl.wait_for_timeout(600)
        lid = await pl.get_attribute('.mc.big [data-in]', 'data-in')
        await pl.evaluate("([id, me]) => { const m = window.__t3d.D.grp.find(x => x.id === id), q = {}; q[id] = {mid:id, team:me, teams:m.teams, res:{s:[[50,1],[50,1]]}, n:'q'.repeat(16), at:Date.now(), name:'x', court:1}; localStorage.setItem('t3d_q_test', JSON.stringify(q)); window.dispatchEvent(new Event('online')); }", [lid, me]); await pl.wait_for_timeout(700)
        g = await pl.inner_text('.guide'); check('まだ届いていない' in g and '全部終わりました' not in g, '最後の結果が未送信の間は、予選が終わったと言わない'); await pl.evaluate("localStorage.removeItem('t3d_q_test')")
        # 予選を全部入れる
        FILL = """async (st) => { const A = window.__t3a.A, w = []; let i = 0; for (const m of A.ms) { if ((st === 'pre') !== (m.st === 'pre') || m.res || m.none || m.bye || (m.teams||[]).length < 2) continue; i++;
          const s = m.teams.map((_, k) => k === 0 ? 50 : 1 + (i * 7 + k) % 40), e = m.teams.map((_, k) => k === 0 ? 50 : 1 + (i * 5 + k) % 40); w.push({op:'update', path:'t3/test/dm/'+m.id, data:{res:{s: st === 'pre' ? [{p:s},{p:e}] : [{p:s},{p:e},{p:s}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat: Date.now()}}); } if (w.length) await window.__t3a.B.batch(w); }"""
        await adm.evaluate(FILL, 'pre'); await adm.wait_for_timeout(700); await pl.wait_for_timeout(500)
        check('予選の試合は全部終わりました' in await pl.inner_text('.guide'), '予選おわり：本戦は昼休憩に出ると案内'); await shot(pl, 'p8_preend')
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300)
        await upd("n.day = Date.now() - 780*60000")
        for d in ['ex', 'bg']:
            await adm.click('[data-act=confirm][data-div=%s]' % d); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(900)
        # 同点があれば決着
        await adm.click('[data-tab=rank]'); await adm.wait_for_timeout(300); await D.order_all(adm, '.tie', 'data-key')
        for d in ['ex', 'bg']:
            if await adm.query_selector('[data-act=fixBr][data-div=%s]' % d): await adm.click('[data-act=fixBr][data-div=%s]' % d); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(900)
        # シード
        seed = await adm.evaluate("(window.__t3a.A.ms.find(m => m.div==='ex' && m.st==='top' && m.bye && !window.__t3a.A.ms.some(x => x.st==='top' && x.rnd===2 && (x.teams||[]).includes(m.teams[0]))) || {teams:[]}).teams[0] || ''")
        check(bool(seed), 'シードの試験の相手がいる')
        if seed:
            await pl.evaluate("(i) => localStorage.setItem('t3d_me_test', JSON.stringify(i))", seed); await pl.reload(); await pl.wait_for_timeout(1100)
            check('シード' in await pl.inner_text('.guide') and '勝ち上がりました' not in await pl.inner_text('.guide'), 'シード：「勝ち上がりました」と言わない')
        # 1回戦を1試合だけ：勝者は相手待ち、敗者は終わり
        top = await adm.evaluate("window.__t3a.A.ms.filter(m => m.div==='ex' && m.st==='top' && m.rnd===1 && !m.bye && m.teams.length===2)")
        # 次の相手がシードでない（まだ決まらない）試合を選ぶ
        r2 = await adm.evaluate("window.__t3a.A.ms.filter(m => m.div==='ex' && m.st==='top' && m.rnd===2).map(m => m.src.map(s => s.slice(2)))")
        ids = [x['id'] for x in top]; m = [x for x in top if any(x['id'] in p and all(q in ids for q in p) for p in r2)][0]
        await adm.evaluate("(m) => window.__t3a.B.batch([{op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:[50,10]},{p:[50,12]}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat:Date.now()}}])", m); await adm.wait_for_timeout(800)
        async def as_(i): await pl.evaluate("(i) => localStorage.setItem('t3d_me_test', JSON.stringify(i))", i); await pl.reload(); await pl.wait_for_timeout(1100)
        await as_(m['teams'][0]); check('勝ち上がりました' in await pl.inner_text('.guide'), '勝ち上がり：相手待ちの案内'); await shot(pl, 'p9_win')
        await as_(m['teams'][1]); t = await pl.inner_text('.guide'); check('全部です' in t and 'ミニゲーム' in t, '負けたあと：試合はおわり・ミニゲームの案内'); await shot(pl, 'p10_lose')
        # 最後まで → 公開 → 大会を終える
        for _ in range(14): await adm.evaluate(FILL, 'br'); await adm.wait_for_timeout(500)
        semi = await adm.evaluate("(() => { const m = window.__t3a.A.ms.find(m => m.div==='ex' && m.st==='top' && m.slot==='sf' && m.res); return m && m.teams[1]; })()")
        if semi: await as_(semi); check('じゃんけん' in await pl.inner_text('.guide'), '準決勝で負けた：じゃんけんの案内')
        # ミニゲームの時刻：読めない形は保存しない・全角はそろえる。集合の案内は、決勝・下位の決勝に勝ったチームにも出る
        await adm.click('[data-tab=news]'); await adm.wait_for_timeout(300)
        await adm.fill('[data-mg="2"] [data-f=at]', '15:200'); await adm.click('[data-mg="2"] [data-ms=save]'); await adm.wait_for_timeout(400)
        check(await adm.evaluate("window.__t3a.A.conf.mini[2].at") == '15:20', '運営：読めない時刻は保存しない')
        await adm.fill('[data-mg="2"] [data-f=at]', '１５：２０ごろ'); await adm.click('[data-mg="2"] [data-ms=call]'); await adm.wait_for_timeout(600)
        check(await adm.evaluate("(g => g.at + g.st)(window.__t3a.A.conf.mini[2])") == '15:20call', '運営：全角・「ごろ」つきの時刻はそろえて保存')
        for q, l in [("m.div==='bg' && m.st==='top' && m.final", 'ビギナー優勝'), ("m.div==='bg' && m.st==='low' && m.rnd===m.R", 'ビギナー下位の優勝')]:
            w = await adm.evaluate("(() => { const T = window.__t3a, m = T.A.ms.find(m => %s && m.res); return m && T.ENG.outcome(m, () => 0).order[0]; })()" % q)
            check(bool(w), l + 'のチームがいる'); await as_(w); check('の集合' in await pl.inner_text('#paneMe'), l + 'にも、ミニゲームの集合の案内が出る')
        await upd("n.mini[2].st = 'wait'")
        await adm.click('[data-tab=rank]'); await adm.wait_for_timeout(300); await D.order_all(adm, '[data-jk]', 'data-jk')
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(400)
        for d in ['ex', 'bg']: await adm.click('[data-act=pubFinal][data-div=%s]' % d); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(700)
        t = await adm.inner_text('#statusBox'); check('大会を終える' in t and '次にやること：結果を公開する' not in t, '運営：公開が済んだら、次は「大会を終える」'); await shot(adm, 'a4_end')
        # 公開のあとでミニゲームの王が変わったら、「大会を終える」を引っ込めて再公開を出す（レビュー104）
        await upd("n.mini[0].king = 'テスト王'")
        t = await adm.inner_text('#statusBox'); check('大会を終える' not in t and '再公開' in t and '結果を公開する' in t, '運営：公開後に王が変わったら、再公開が先')
        for d in ['ex', 'bg']:
            if await adm.query_selector('[data-act=pubFinal][data-div=%s]' % d): await adm.click('[data-act=pubFinal][data-div=%s]' % d); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(700)
        await adm.click('[data-act=phase]'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(600)
        check(await adm.evaluate("window.__t3a.A.conf.phase") == 'done' and '大会中に戻す' in await adm.inner_text('#statusBox'), '運営：大会を終える・戻せる'); await shot(adm, 'a5_done')
        await adm.click('[data-tab=conf]'); await adm.wait_for_timeout(300); await adm.click('[data-mpk=wc]'); await adm.wait_for_timeout(200); await adm.click('[data-mp="1"]'); await adm.wait_for_timeout(600)
        mp = await adm.evaluate("window.__t3a.A.conf.map"); check(mp == {'hq': 11, 'wc': 1}, '運営：会場図のトイレを動かせる %s' % mp); await shot(adm, 'a6_map')
        # 文字の大きさ：特大でも横にはみ出さない・別の画面でも覚えている
        await pl.click('#fsBtn'); await pl.click('#fsBtn'); await pl.wait_for_timeout(200)
        for u in ['taikai/?fake=1&box=test', '?fake=1&box=test']:
            await pl.goto(BASE + u); await pl.wait_for_timeout(1000)
            check('特大' in await pl.inner_text('#fsBtn') and await pl.evaluate("document.documentElement.scrollWidth") <= 375, '特大：覚えている・横にはみ出さない ' + u); await shot(pl, 'x_' + u[:3].strip('?'))
        await adm.reload(); await adm.wait_for_timeout(1000)
        for tab in ['run', 'recv', 'res', 'rank', 'time', 'news', 'conf', 'sys']:
            await adm.click('[data-tab=%s]' % tab); await adm.wait_for_timeout(250)
            check(await adm.evaluate("document.documentElement.scrollWidth") <= 377, '特大：運営「%s」がはみ出さない' % tab)
        # エントリー：選択ボタンの中に余計な枠が出ない（2026-12-22 に見つけた崩れ）・先行受付の案内
        ea = await ctx.new_page(); await ea.goto(BASE + 'admin/?fake=1&box=test')
        await ea.evaluate("sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))"); await ea.reload(); await ea.wait_for_timeout(1200)
        x = ea.get_by_text('受付の準備をする'); await x.first.click(); await ea.wait_for_timeout(700)
        await pl.click('#fsBtn'); await pl.goto(BASE + '?fake=1&box=test'); await pl.wait_for_timeout(1000)
        t = await pl.inner_text('#state'); check('県外の方' not in t and 'どなたでも' in t, 'エントリー：県外在住で県内に通勤・通学する人が迷わない書き方'); check('キャンセル待ち' not in t and '一般受付で' in t, 'エントリー：先行受付中は「キャンセル待ちで受け付けます」と言わない')
        await pl.click('#openForm'); await pl.wait_for_timeout(700)
        n = await pl.evaluate("[...document.querySelectorAll('.pick span span')].filter(x => parseFloat(getComputedStyle(x).borderTopWidth) > 0).length"); check(n == 0, 'エントリー：選択ボタンの中に余計な枠がない（%d）' % n)
        await shot(pl, 'e1_form')
        for w in [320, 390]:
            await pl.set_viewport_size({'width': w, 'height': 812}); await pl.evaluate("document.documentElement.dataset.fs = 2"); await pl.wait_for_timeout(200)
            check(await pl.evaluate("document.documentElement.scrollWidth <= innerWidth && document.querySelector('#sendBtn').offsetWidth > 0 && [...document.querySelectorAll('#ef .btn')].every(x => x.scrollWidth <= x.clientWidth + 2)"), 'エントリー：幅%d・特大で、申し込みボタンがはみ出さない' % w)
        check(not errs, '画面のエラーなし %s' % errs); print('ALL OK', D.n)
        await b.close()
if __name__ == '__main__': asyncio.run(main())
