"""トリケラスリー：2026-12-23 の決まりの見直し（遅刻は相手の50-0・下位シードなし・3セットまで・準決勝の短縮・ビギナー表彰）。python3 test/reg1223.py"""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from day import serve, ent, click_ok, BASE, check, SHOT
from playwright.async_api import async_playwright
import day as T

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__FAKE_DELAY=2; window.__AUTO_WAIT=200;")
        errs = []; adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'taikai/admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        await adm.reload(); await adm.wait_for_timeout(1000)
        E = [ent(i, 'ex', 'team') for i in range(1, 61)] + [ent(i, 'bg', 'team') for i in range(101, 125)]
        await adm.evaluate("""async (E) => { const B = window.__t3a.B; const w = [{op:'set', path:'t3staff/list', data:{emails:[], owner:'owner@example.com'}}]; E.forEach(([k,d]) => w.push({op:'set', path:'t3/test/ent/'+k, data:d})); await B.batch(w); }""", E)
        await adm.wait_for_timeout(400); await adm.click('#setupBtn'); await adm.wait_for_timeout(600)
        await adm.click('[data-tab=prep]'); await adm.click('#draw'); await adm.wait_for_timeout(600)
        await adm.click('#pubDraft'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(1500)
        # A組：t0＝遅れる連絡、B組：t1＝連絡なし。C組の1試合は両方とも遅刻。ほかは受付済み（大会日は今から見て予選1の途中）
        P = await adm.evaluate("""async () => { const T = window.__t3a, A = T.A, B = T.B; await T.updConf(n => { n.phase = 'live'; n.day = Date.now() - 630 * 60000; n.sch = {}; }, '');
          const p1 = A.ms.filter(m => m.div === 'ex' && m.slot === 'p1'), g = (x) => p1.find(m => m.grp === x), a = g('A'), b = g('B'), c = g('C'), m = {};
          A.teams.rows.forEach(r => { m[r.id] = n0(); }); function n0() { return Date.now() - 60 * 60000; }
          [a.teams[1], b.teams[0], c.teams[0], c.teams[1]].forEach(x => delete m[x]); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:{t:m}}]);
          return { a: a.id, b: b.id, c: c.id, late: a.teams[1], no: b.teams[0], c0: c.teams[0], c1: c.teams[1] }; }""")
        await adm.wait_for_timeout(500)
        await adm.click('[data-tab=recv]'); await adm.wait_for_timeout(300); await adm.check('#rOnly'); await adm.wait_for_timeout(300)
        for k in ['late', 'c0', 'c1']:
            await adm.click('[data-lt="%s"]' % P[k]); await adm.wait_for_timeout(200)
            if k == 'late': check('10:15までに' in await adm.inner_text('#ovS'), '10:15を過ぎた「遅れる連絡」は、締め切りまでの連絡かを確かめる')
            await click_ok(adm)
        check(await adm.get_attribute('[data-lt="%s"]' % P['late'], 'aria-pressed') == 'true', '「遅れる連絡あり」が付く')
        check(await adm.evaluate("document.documentElement.scrollWidth <= innerWidth"), '受付の画面が横にはみ出さない')
        await adm.screenshot(path=str(SHOT / 'r1_late.png'))
        await adm.evaluate("window.__t3a.endSlot('ex', 'p1')"); await adm.wait_for_timeout(300)
        tx = await adm.inner_text('#ovS'); check('遅刻：待っていたチームの勝ち' in tx and '欠場：「試合なし」' in tx, '回を終える確認に、遅刻と欠場を分けて出す')
        await adm.screenshot(path=str(SHOT / 'r2_end.png')); await click_ok(adm); await adm.wait_for_timeout(600)
        R = await adm.evaluate("(P) => ['a','b','c'].map(k => { const m = window.__t3a.A.ms.find(x => x.id === P[k]); return { none: !!m.none, res: m.res ? m.res.s : null, late: m.res && m.res.late }; })", P)
        check(R[0]['res'] == [[50, 0], [50, 0]] and R[0]['late'] == P['late'] and not R[0]['none'], '遅刻：待っていたチームが50-0を2セット')
        check(R[1]['none'] and not R[1]['res'], '連絡なし：試合なし'); check(R[2]['none'] and not R[2]['res'], '両方いない：試合なし')
        # あとから受付しても、決まった結果は変わらず、「遅れる連絡」の印も残る
        await adm.click('[data-tab=recv]'); await adm.wait_for_timeout(200); await adm.click('[data-rv="%s"]' % P['late']); await adm.wait_for_timeout(600)
        x = await adm.evaluate("(P) => ({ r: window.__t3a.A.ms.find(x => x.id === P.a).res.s, l: !!window.__t3a.A.late[P.late], t: !!window.__t3a.A.recv[P.late] })", P)
        check(x['r'] == [[50, 0], [50, 0]] and x['l'] and x['t'], 'あとから受付しても結果は変わらない')
        # 連絡なし＝大会欠席に決まり、あとから来ても受付できない。運営が取り消したときだけ「遅れる連絡あり」に直る
        check(await adm.evaluate("(P) => !!window.__t3a.A.nx[P.no]", P) and await adm.is_disabled('[data-rv="%s"]' % P['no']), '連絡も受付もないチームは、回を終えると大会欠席に決まる')
        await adm.evaluate("(P) => window.__t3a.toggleRecv(P.no)", P); await adm.wait_for_timeout(300)
        check(not await adm.evaluate("(P) => window.__t3a.A.recv[P.no]", P), '大会欠席のチームは受付できない')
        # 10:15を過ぎた受付は、連絡があったかを聞く（ビギナーで試す：第1回は10:45なので、まだ始まっていない）
        G = await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B, L = A.teams.rows.filter(r => r.div === 'bg').slice(0, 3).map(r => r.id), d = await B.get('t3/test/dstaff/recv'); delete d.id; L.forEach(x => delete d.t[x]); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:d}]); return L; }""")
        await adm.wait_for_timeout(400); await adm.evaluate("(x) => window.__t3a.toggleRecv(x)", G[0]); await adm.wait_for_timeout(200)
        check('連絡がありましたか' in await adm.inner_text('#ovS'), '10:15を過ぎた受付は、連絡があったかを聞く'); await adm.screenshot(path=str(SHOT / 'r4_ask.png'))
        await adm.click('[data-ch="1"]'); await adm.wait_for_timeout(500)
        check(await adm.evaluate("(x) => !!window.__t3a.A.nx[x] && !window.__t3a.A.recv[x]", G[0]), '連絡なし：大会欠席（10:45の第1回にも出られない）')
        k = await adm.evaluate("(x) => { const T = window.__t3a, A = T.A, m = A.ms.find(m => m.div === 'bg' && m.slot === 'p1' && m.teams.includes(x)); return T.absOf(m, Object.assign({}, A.recv, {[x]: Date.now()}), {[x]: 1}, A.nx, Date.now() + 9e6).late; }", G[0])
        check(k is False, '大会欠席は、ほかの記録があっても遅刻あつかいにしない')
        await adm.evaluate("(x) => window.__t3a.toggleRecv(x)", G[1]); await adm.wait_for_timeout(200); await adm.click('[data-ch="0"]'); await adm.wait_for_timeout(500)
        check(await adm.evaluate("(x) => !!window.__t3a.A.late[x] && !!window.__t3a.A.recv[x]", G[1]), '連絡あり：受付できる')
        # 2台の操作：ほかの運営が先に受付していたら、時刻を上書きしない
        await adm.evaluate("(x) => window.__t3a.toggleLate(x)", G[2]); await adm.wait_for_timeout(200); await click_ok(adm)
        c = await adm.evaluate("async (x) => { const T = window.__t3a, B = T.B; const d = await B.get('t3/test/dstaff/recv'); delete d.id; d.t[x] = 12345; const keep = T.A.recv; await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:d}]); T.A.recv = Object.assign({}, keep); delete T.A.recv[x]; await T.toggleRecv(x); return (await B.get('t3/test/dstaff/recv')).t[x]; }", G[2])
        check(c == 12345, '2台で受付しても、先に押した時刻を守る')
        # 受付の取り消しを、元の時刻に戻せる
        await adm.wait_for_timeout(400); await adm.evaluate("window.__t3a.B.get('t3/test/dstaff/recv').then(d => { window.__t3a.A.recv = d.t; })"); await adm.wait_for_timeout(200)
        await adm.evaluate("(x) => window.__t3a.toggleRecv(x)", G[2]); await adm.wait_for_timeout(200); await click_ok(adm)
        await adm.evaluate("(x) => window.__t3a.toggleRecv(x)", G[2]); await adm.wait_for_timeout(200); await adm.click('[data-ch="0"]'); await adm.wait_for_timeout(500)
        check(await adm.evaluate("(x) => window.__t3a.A.recv[x]", G[2]) == 12345, '間違えて取り消しても、元の受付時刻に戻せる')
        # 確認の窓を開いているあいだに、ほかの運営の受付が届いた：古い窓の「連絡はなかった」では書かない
        z = await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B, x = A.teams.rows.filter(r => r.div === 'bg')[4].id, d = await B.get('t3/test/dstaff/recv'); delete d.id; delete d.t[x]; await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:d}]); return x; }"""); await adm.wait_for_timeout(400)
        await adm.evaluate("(x) => window.__t3a.toggleRecv(x)", z); await adm.wait_for_timeout(200)
        await adm.evaluate("async (x) => { const B = window.__t3a.B, d = await B.get('t3/test/dstaff/recv'); delete d.id; d.t[x] = 777; d.l = Object.assign({}, d.l, {[x]: 777}); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:d}]); }", z); await adm.wait_for_timeout(500)
        await adm.click('[data-ch="1"]'); await adm.wait_for_timeout(600)
        check(await adm.evaluate("async (x) => { const d = await window.__t3a.B.get('t3/test/dstaff/recv'); return d.t[x] === 777 && !(d.n || {})[x]; }", z), '確認中にほかの運営が受付したら、大会欠席にしない')
        f = await adm.evaluate("['2027-02-27T23:59', '2027-02-28T00:01', '2027-03-19T23:59', '2027-03-20T00:01'].map(d => window.__t3a.cancelFee({ status: 'cancel', kind: 'team', cancelAt: Date.parse(d + ':00+09:00') }))")
        check(f == [0, 1500, 1500, 3000], 'キャンセル料の境目が要項の日付どおり %s' % f)
        # 参加者の画面
        pg = await ctx.new_page(); pg.on('pageerror', lambda e: errs.append('day ' + str(e)))
        win = await adm.evaluate("(P) => window.__t3a.A.ms.find(x => x.id === P.a).teams[0]", P)
        await pg.goto(BASE + 'taikai/?fake=1&box=test'); await pg.evaluate("(w) => { for (const k of ['t3d_me_test','t3d_me']) localStorage.setItem(k, w); }", win)
        # 残りの予選を入れて確定
        await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B, w = []; let i = 0;
          for (const m of A.ms) { i++; if (m.res || m.none) continue; const a = (i * 7) % 49, c = (i * 13) % 49; w.push({op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:[50, a]},{p:[c, 50]}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat: Date.now()}}); }
          for (let k = 0; k < w.length; k += 100) await B.batch(w.slice(k, k + 100)); }"""); await adm.wait_for_timeout(1200)
        for div in ['ex', 'bg']:
            await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300); await adm.click('[data-act=confirm][data-div=%s]' % div); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(1500)
        await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B; await B.batch(A.ms.filter(m => m.lockWhy === 'tie').map(m => ({op:'update', path:'t3/test/dm/'+m.id, data:{lock:false, lockWhy:''}}))); }"""); await adm.wait_for_timeout(500)
        low = await adm.evaluate("window.__t3a.A.ms.filter(m => m.div === 'ex' && m.st === 'low').map(m => [m.rnd, m.size, !!m.bye])")
        check([sum(1 for r in low if r[0] == k) for k in (1, 2, 3, 4)] == [9, 3, 1, 0] and not any(r[2] for r in low), '下位：大会欠席1で 27→9→3→1、シードなし')
        check(await adm.evaluate("window.__t3a.A.teams.rows.find(r => r.id === '%s').out" % P['no']) is True, '連絡も受付もないチームは大会欠席')
        # 下位の3チーム戦は3セットまで
        mid = await adm.evaluate("window.__t3a.A.ms.find(m => m.fmt === 't3k2' && m.teams.length === 3).id")
        await adm.evaluate("(i) => window.__t3a.openEdit(i)", mid); await adm.wait_for_timeout(200)
        g = '#ovS .gr[data-i="0"] '
        await adm.fill(g + 'input[data-k="0"]', '33'); await adm.fill(g + 'input[data-k="1"]', '20'); await adm.check(g + 'input[data-dq="0"]')
        val = lambda: adm.eval_on_selector_all(g + 'input[data-k]', 'L => L.map(x => x.value)')
        check((await val())[:2] == ['0', '20'], '3チーム戦で失格を押すと0点、ほかはそのまま')
        await adm.check(g + 'input[data-dq="2"]'); check(await val() == ['0', '50', '0'], '2チーム失格なら残りが50点')
        await adm.screenshot(path=str(SHOT / 'r5_dq.png'))
        z = await adm.evaluate("(() => { const d = document.createElement('div'); d.innerHTML = [[50, 30, 20], [0, 0, 0]].map((v, i) => `<div class='gr'>${v.map((x, k) => `<input data-k='${k}' value='${x}'><input type='checkbox' data-dq='${k}' ${i === 1 && k === 0 ? 'checked' : ''}>`).join('')}</div>`).join(''); return window.__t3a.readGridLoose(d); })()")
        check(z['s'] == [[50, 30, 20], [0, 0, 0]] and z['dq'] == [[], [0]], '決着の入力：全員0点でも、失格のあるセットは落とさない')
        await adm.uncheck(g + 'input[data-dq="0"]'); await adm.uncheck(g + 'input[data-dq="2"]'); check(await val() == ['', '', ''], '失格を外すと、自動で入れた点は空に戻る')
        await adm.click('[data-add]'); await adm.click('[data-add]'); check(await adm.locator('#ovS .gr').count() == 3, '下位の3チーム戦は3セットまでしか足せない')
        v = [[50, 20, 10], [10, 50, 30], [5, 6, 50]]
        for i in range(3):
            for k in range(3): await adm.fill('#ovS .gr[data-i="%d"] input[data-k="%d"]' % (i, k), str(v[i][k]))
        await adm.click('#eSave'); await adm.wait_for_timeout(600)
        w = await adm.evaluate("(i) => { const T = window.__t3a, m = T.A.ms.find(m => m.id === i); return [T.ENG.outcome(m, () => 0).order[0], m.teams]; }", mid); check(w[0] == w[1][2], '1-1-1は総得点（65・76・90）で決まる')
        # 準決勝の短縮
        for g, want in [(5, True), (25, True), (26, False)]:
            await adm.evaluate("(g) => window.__t3a.updConf(n => { n.sch = { gap: { 'ex.sf': g }, fix: { 'ex.p2': 645 } }; }, '')", g); await adm.wait_for_timeout(400)
            await adm.click('[data-tab=time]'); await adm.wait_for_timeout(300)
            check(await adm.is_disabled('#sfS') is want, '準決勝が%d分おそい：短縮は%s' % (g - 5, 'できない' if want else 'できる'))
        await adm.click('#sfS'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(500)
        S = await adm.evaluate("(() => { const T = window.__t3a, s = T.slotsOf('ex', T.A.conf), f = (k) => s.find(x => x.key === k); return [f('sf').dur, T.A.ms.filter(m => m.div === 'ex' && m.slot === 'sf' && m.st === 'top').map(m => m.fmt).join(), f('fin').start - f('sf').end, T.slotsOf('bg', T.A.conf).find(x => x.key === 'aw').start - f('sf').end]; })()")
        check(S == [35, 'k2,k2', 10, 0], '準決勝の短縮：2先・35分、ビギナー表彰と決勝も前に動く %s' % S)
        await adm.evaluate("window.__t3a.resetPlan()"); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(400)
        check(await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).find(x => x.key === 'sf').dur") == 35, '「はじめの予定に戻す」でも、短縮中は35分のまま')
        w = await adm.evaluate("async () => { const T = window.__t3a; await T.updConf(n => { n.sch.dur = Object.assign({}, n.sch.dur, { 'bg.r3': 120 }); }, ''); }"); await adm.wait_for_timeout(400)
        await adm.click('[data-tab=time]'); await adm.wait_for_timeout(300); check('表彰の時刻より遅くまで' in await adm.inner_text('#pane'), 'ビギナーが表彰より遅くなりそうなら知らせる'); await adm.screenshot(path=str(SHOT / 'r3_time.png'), full_page=True)
        await adm.click('#sfS'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(500)
        check(await adm.evaluate("window.__t3a.A.ms.filter(m => m.div === 'ex' && m.slot === 'sf' && m.st === 'top').map(m => m.fmt).join()") == 'k3,k3', '3先・50分に戻せる')
        check(await adm.evaluate("document.documentElement.scrollWidth <= innerWidth"), '時間の画面が横にはみ出さない')
        # 要項
        for f in ['ex', 'bg']:
            for sch in ['light', 'dark']:
                await pg.emulate_media(color_scheme=sch); await pg.goto(BASE + 'youkou-%s.html' % f); await pg.wait_for_timeout(300)
                check(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), '要項が横にはみ出さない %s %s' % (f, sch)); await pg.screenshot(path=str(SHOT / ('y_%s_%s.png' % (f, sch))), full_page=True)
        check(not errs, 'エラーなし ' + str(errs[:2])); await b.close()
    print('ALL OK', T.n)
if __name__ == "__main__": asyncio.run(main())
