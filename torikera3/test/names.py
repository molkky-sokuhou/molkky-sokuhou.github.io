"""トリケラスリー：だれでも読めるデータにチーム名が無いこと。python3 test/names.py"""
import asyncio, json
from playwright.async_api import async_playwright
from watch import serve, FORM, AUTH, BASE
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
        p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(str(e)))
        await p.goto(BASE + '?fake=1&box=test'); await p.evaluate("localStorage.clear()")
        a = await ctx.new_page(); a.on('pageerror', lambda e: errs.append(str(e)))
        await a.goto(BASE + 'admin/?fake=1&box=test'); await a.evaluate(AUTH); await a.reload(); await a.wait_for_timeout(900)
        await a.evaluate("""() => window.__t3.B.batch(['ex_team','ex_solo','bg_team','bg_solo'].map(p => ({op:'set', path:'t3/test/pools/'+p, data:{cap:60, localCap:27, seq:0, conf:0, wait:0, wseq:0, last:'', q:[]}})).concat([{op:'set', path:'t3/test/conf/entry', data:{openAt:0, generalAt:1, closeAt:0, stopped:false, rules:11}}]))""")
        await a.close(); await p.evaluate("() => { const k = Object.keys(localStorage).find(k => (localStorage.getItem(k)||'').includes('t3/test/conf/entry')); const d = JSON.parse(localStorage.getItem(k)); d.docs['t3/test/conf/entry'].rules = 11; localStorage.setItem(k, JSON.stringify(d)); }")
        await p.reload(); await p.wait_for_timeout(700)
        async def sub(i, k): return await p.evaluate("([f,k]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, k, false)).then(x => x.no + x.status, e => e.code)", [FORM(i), k.ljust(20, 'x')])
        pub = lambda: p.evaluate("window.__t3.ready().then(B => B.list('t3/test/pub')).then(r => r.map(x => x.name || ''))")
        await p.evaluate("localStorage.setItem('t3_fake_rules_no','11')")
        check(await sub(1, 'n1') == 'E1ok', '前のルール（版11）のままでも申し込める'); check(await pub() == ['チーム1'], '前のルールの間は、求められるので名前が入る')
        await p.evaluate("localStorage.removeItem('t3_fake_rules_no')")
        check(await sub(2, 'n2') == 'E2ok', 'ルールだけ先に新しくなっても申し込める')
        a = await ctx.new_page(); a.on('pageerror', lambda e: errs.append(str(e))); await a.goto(BASE + 'admin/?fake=1&box=test'); await a.wait_for_timeout(200)
        if not await a.is_visible('#appBox'): await a.evaluate(AUTH); await a.reload()
        await a.wait_for_timeout(2000)
        check(await pub() == ['', ''], '運営画面を開くと、残っていた名前が消える')
        check(await a.evaluate("window.__t3.B.get('t3/test/conf/entry').then(x => x.rules)") == 13, '新しい版を受付設定に書く')
        check('チーム1' in await a.inner_text('body'), '運営の一覧には名前が出る')
        await p.reload(); await p.wait_for_timeout(600)
        check(await sub(3, 'n3') == 'E3ok', '版12で申し込める'); check(await pub() == ['', '', ''], '新しい申し込みは最初から名前を書かない')
        check(await sub(3, 'n4') != 'E4ok', '同じチーム名は、これまでどおり断る')
        # 開いたままの古い画面から名前つきで届いた分
        await p.evaluate("() => { const k = Object.keys(localStorage).find(k => (localStorage.getItem(k)||'').includes('t3/test/conf/entry')); const d = JSON.parse(localStorage.getItem(k)); d.docs['t3/test/conf/entry'].rules = 11; localStorage.setItem(k, JSON.stringify(d)); }")
        check(await sub(5, 'n5') in ('E4ok', 'E5ok'), '古い画面の形（名前つき）でも申し込める'); await a.wait_for_timeout(1500)
        check(not any(await pub()), 'あとから届いた名前も、開いている運営画面が消す')
        s = await a.evaluate("window.__t3.B.get('t3/test/conf/pubsum')"); check(len(s['rows']) == 4 and 'チーム' not in json.dumps(s, ensure_ascii=False), 'まとめにも名前が無い')
        nm = await p.evaluate("(async () => { const B = await window.__t3.ready(); let o = []; for (const c of ['pools','pub','conf']) o.push(await B.list('t3/test/' + c)); return JSON.stringify(o); })()"); check('チーム' not in nm, 'だれでも読める3か所のどこにもチーム名が無い')
        # 開いたままの古い運営画面の書き方（名前入りのまとめ・公開の一覧の名前の直し）は通らない。取り消しなどは通る
        W = lambda w: a.evaluate("(w) => window.__t3.B.batch([w]).then(() => 'ok', e => e.code)", w)
        k1 = 'n1'.ljust(20, 'x')
        check(await W({'op': 'set', 'path': 't3/test/conf/pubsum', 'data': {'rows': [{'name': 'チーム1'}], 'upto': 1}}) == 'permission-denied', '名前入りのまとめは書けない')
        check(await W({'op': 'update', 'path': 't3/test/pub/' + k1, 'data': {'name': 'チーム1'}}) == 'permission-denied' and await W({'op': 'update', 'path': 't3/test/pub/' + k1, 'data': {'u': 5}}) == 'ok', '公開の一覧に名前は書けず、ほかの項目は変えられる')
        # 消している最中に、名前つきの申し込みが届く
        await a.evaluate("() => { const B = window.__t3.B, o = B.batch.bind(B); window.__n = 0; B.batch = async (w) => { if (w.some(x => x.path.includes('/pub/'))) { window.__n++; if (window.__n === 1) await new Promise(r => setTimeout(r, 1500)); } return o(w); }; }")
        old = "() => { const k = Object.keys(localStorage).find(k => (localStorage.getItem(k)||'').includes('t3/test/conf/entry')); const d = JSON.parse(localStorage.getItem(k)); d.docs['t3/test/conf/entry'].rules = 11; localStorage.setItem(k, JSON.stringify(d)); }"
        await p.evaluate(old); await sub(6, 'n6'); await p.wait_for_timeout(700); await p.evaluate(old); await sub(7, 'n7'); await a.wait_for_timeout(4000)
        check(len(await pub()) == 6 and not any(await pub()), '消している最中に届いた分も、続けて消える')
        # まとめの書き込みが1回失敗しても、何も操作せずに名前が消える。申し込みが0件でも、残った名前は消える
        RAW = "(f) => { const k = Object.keys(localStorage).find(k => (localStorage.getItem(k)||'').includes('t3/test/conf/entry')); const d = JSON.parse(localStorage.getItem(k)); (new Function('D', f))(d.docs); localStorage.setItem(k, JSON.stringify(d)); }"
        await a.close(); await p.evaluate(RAW, "D['t3/test/conf/pubsum'].rows.forEach(r => { r.name = 'チーム残り'; }); delete D['t3/test/conf/pubsum'].nn;")
        a = await ctx.new_page(); a.on('pageerror', lambda e: errs.append(str(e)))
        await a.add_init_script("window.__RETRY_MS=600; window.__SUM_WAIT=1200;"); await a.goto(BASE + 'admin/?fake=1&box=test'); await a.evaluate(AUTH); await a.reload(); await a.wait_for_timeout(300)
        await a.evaluate("() => { const B = window.__t3.B, o = B.batch.bind(B); window.__f = 0; B.batch = async (w) => { if (w.some(x => x.path.endsWith('conf/pubsum')) && !window.__f++) throw new Error('x'); return o(w); }; }"); await a.wait_for_timeout(4000)
        s = json.dumps(await a.evaluate("window.__t3.B.get('t3/test/conf/pubsum')"), ensure_ascii=False); check(await a.evaluate('window.__f') >= 2 and 'チーム' not in s, 'まとめの書き込みが失敗しても、もう一度書いて消す')
        await a.close(); await p.evaluate(RAW, "D['t3/test/conf/pubsum'].rows.forEach(r => { r.name = 'チーム残り'; }); delete D['t3/test/conf/pubsum'].nn;")
        for code, lo, hi, l in (('unavailable', 11, 11, '失敗が続いたら10回でやめる'), ('permission-denied', 1, 1, '権限がないときは、くり返さない')):
            a = await ctx.new_page(); await a.add_init_script("window.__RETRY_MS=60; window.__SUM_WAIT=1200;"); await a.goto(BASE + 'admin/?fake=1&box=test'); await a.evaluate(AUTH); await a.reload(); await a.wait_for_timeout(300)
            await a.evaluate("(c) => { const B = window.__t3.B, o = B.batch.bind(B); window.__f = 0; B.batch = async (w) => { if (w.some(x => x.path.endsWith('conf/pubsum'))) { window.__f++; throw Object.assign(new Error('x'), { code: c }); } return o(w); }; }", code); await a.wait_for_timeout(4500)
            c = await a.evaluate('window.__f'); check(lo <= c <= hi, l + ' ' + str(c)); await a.close()
        await p.evaluate(RAW, "Object.keys(D).filter(k => k.startsWith('t3/test/ent/')).forEach(k => delete D[k]); D['t3/test/pub/' + 'n1'.padEnd(20, 'x')].name = 'チーム残り';")
        a = await ctx.new_page(); a.on('pageerror', lambda e: errs.append(str(e))); await a.goto(BASE + 'admin/?fake=1&box=test'); await a.evaluate(AUTH); await a.reload(); await a.wait_for_timeout(2500)
        check(not any(await pub()), '申し込みが0件でも、残った名前が消える')
        # 完了の画面：開き直してもチーム名が出る。個人の名前は端末に残さない
        await p.evaluate("localStorage.setItem('t3_done_test', JSON.stringify({no:'E3',div:'ex',kind:'team',status:'ok',mail:'a…',name:'チーム3'}))"); await p.reload(); await p.wait_for_timeout(700)
        check('チーム3' in await p.inner_text('#doneBox'), '完了の画面を開き直してもチーム名が出る')
        await p.evaluate("localStorage.setItem('t3_done_test', JSON.stringify({no:'ES1',div:'ex',kind:'solo',status:'ok',mail:'a…',name:'山田太郎'}))"); await p.reload(); await p.wait_for_timeout(700)
        check('山田太郎' not in await p.evaluate("localStorage.getItem('t3_done_test')"), '個人の名前は端末に残さない')
        check(not errs, '画面のエラーなし ' + str(errs)); await b.close(); print('合格', n)
asyncio.run(main())
