"""トリケラスリー：メンバーの変更（申し込みのメールで確かめた本人だけ。同じアドレスで何チームでも）。python3 test/member.py"""
import asyncio, pathlib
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
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__SUM_WAIT=200; window.__FAKE_DELAY=5; window.__FAKE_PUBLISH_DELAY=0;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'admin/?fake=1&box=test'); await adm.evaluate("localStorage.clear(); localStorage.setItem('t3_fake_rules_no','10'); " + AUTH)
        p = await ctx.new_page(); p.on('pageerror', lambda e: errs.append(str(e)))
        # 運営の道具として、ログインなしの別の窓から準備はできないので、版を一度上げて枠を作る
        await adm.evaluate("localStorage.removeItem('t3_fake_rules_no')"); await adm.reload(); await adm.wait_for_timeout(1000)
        await adm.evaluate("""() => window.__t3.B.batch(['ex_team','ex_solo','bg_team','bg_solo'].map(p => ({op:'set', path:'t3/test/pools/'+p, data:{cap:p==='bg_team'?1:60, localCap:27, seq:0, conf:0, wait:0, wseq:0, last:'', q:[]}})).concat([{op:'set', path:'t3/test/conf/entry', data:{openAt:0, generalAt:1, closeAt:0, stopped:false}}]))""")
        await adm.wait_for_timeout(500)
        c = await adm.evaluate("window.__t3.B.get('t3/test/conf/entry')"); check(c.get('rules') == 13, '運営画面が、公開済みの版を受付設定に書く')
        await p.goto(BASE + '?fake=1&box=test'); await p.wait_for_timeout(700)
        async def sub(f, k): return await p.evaluate("([f,k]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, k, false)).then(x => x.no + x.status)", [f, k.ljust(20, 'x')])
        F1 = dict(FORM(1), pin='123456', m4='補欠さん'); check(await sub(F1, 'k1') == 'E1ok', '申し込み済みにする')
        await sub(dict(FORM(2), pin='222222', div='bg'), 'k2'); check(await sub(dict(FORM(3), pin='333333', div='bg'), 'k3') == 'B2wait', '待ちのチームも作る')
        ent = lambda k='k1': adm.evaluate("(k) => window.__t3.B.get('t3/test/ent/' + k)", k.ljust(20, 'x'))
        # 版11の前は出さない
        await adm.close(); await p.evaluate("() => { const k = Object.keys(localStorage).find(k => (localStorage.getItem(k) || '').includes('t3/test/conf/entry')); const d = JSON.parse(localStorage.getItem(k)); d.docs['t3/test/conf/entry'].rules = 10; localStorage.setItem(k, JSON.stringify(d)); }")
        await p.reload(); await p.wait_for_timeout(800)
        check(not await p.is_visible('#memBox'), '新しいルールの公開前は欄を出さない')
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e))); await adm.goto(BASE + 'admin/?fake=1&box=test'); await adm.evaluate(AUTH); await adm.reload(); await adm.wait_for_timeout(1200)
        await p.reload(); await p.wait_for_timeout(800); check(await p.is_visible('#memBox'), '公開が済むと欄が出る')
        LOGIN = lambda m: "sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'%s',verified:true,uid:'u',provider:'emailLink'}))" % m
        async def login(m): await p.evaluate(LOGIN(m)); await p.reload(); await p.wait_for_timeout(900); await p.evaluate("window.__t3.B.loadAuth()"); await p.wait_for_timeout(400)
        flat = lambda t: t.replace('\n', '')
        W = "([k,d]) => window.__t3.B.batch([{op:'update', path:'t3/test/ent/'+k.padEnd(20,'x'), data:Object.assign({m1:'悪',m2:'b',m3:'c',m4:'',memAt:{__ts:true}}, d)}]).then(()=>'ok', e=>e.code)"
        no = 'permission-denied'
        # ログインなし：PINの入り口はない
        check(await p.locator('#mem input').count() == 0 and 'PIN' not in await p.inner_text('#mem') and 'メールアドレス' in flat(await p.inner_text('#mem')), 'ログインなしでは、メールで確かめる案内だけ')
        await p.click('#memOpen'); check(await p.is_visible('#cf'), 'ボタンで「申し込みの確認」へ')
        check(await p.evaluate(W, ['k1', {}]) == no, 'ログインなしの書き込みは断る')
        check(await p.evaluate(W, ['k1', {'memK': 'yyyyyyyyyyyy', 'memP': '123456_yyyyyyyyyyyy'}]) == no, '正しいPINを付けても断る（前の版の書き方）')
        # 同じアドレスで3チーム（エキスパート2・ビギナーの待ち1）
        sub2 = "([f,k]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, Object.assign(f, {again:true}), k, false)).then(x => x.no + x.status, e => e.code)"
        r = [await p.evaluate(sub2, [dict(FORM(10 + i), mail='many@example.com', div=d, pin='44444%d' % i), ('m%d' % i).ljust(20, 'x')]) for i, d in enumerate(['ex', 'ex', 'bg'])]; check(r == ['E2ok', 'E3ok', 'B3wait'], '同じアドレスで3チーム申し込む ' + str(r))
        await login('many@example.com')
        check(await p.locator('#check [data-mem]').count() == 3, '3チームそれぞれに「メンバーを変える」が出る')
        await p.screenshot(path=str(SH / 'mem_many.png'), full_page=True)
        for i, nm in enumerate(['チーム10', 'チーム11', 'チーム12']):
            k = 'm%d' % i; await p.click(f'#check [data-mem="{k.ljust(20, "x")}"]')
            check(nm in await p.inner_text('#memF') and await p.input_value('#memF [name=m1]') == 'a' and await p.locator('#memF [name=pin]').count() == 0, nm + ' の欄が、いまの名前入りで開く')
            await p.fill('#memF [name=m2]', '交代%d' % i); await p.click('#memGo'); await p.wait_for_timeout(700)
            check([(await ent('m%d' % q))['m2'] for q in range(3)] == ['交代%d' % q if q <= i else 'b' for q in range(3)], nm + ' だけが変わる（ほかの2チームはそのまま）')
        e = await ent('m0'); check(e['pin'] == '444440' and e['name'] == 'チーム10' and e['status'] == 'ok' and 'memP' not in e, 'ほかの項目は変わらない')
        t = await p.inner_text('#check'); check(all('交代%d' % i in t for i in range(3)), '確認の内容にも出る')
        check('交代0' in await adm.inner_text('#alist') and 'メンバーを本人が変更' in await adm.locator('#alist').evaluate("e => e.textContent"), '運営の一覧にも出る')
        # 画面を通さない書き込み
        check(await p.evaluate(W, ['k1', {}]) == no, 'ほかの人のチームは変えられない')
        for bad in ({'pin': '999999'}, {'name': '別'}, {'status': 'cancel'}, {'mail': 'x@example.com'}, {'inv': True}, {'memP': 'x'}, {'m1': ''}, {'m1': 'あ' * 41}, {'m1': 5}):
            check(await p.evaluate(W, ['m0', bad]) == no, 'メンバー以外・形の違いは断る ' + str(list(bad)))
        # 足りない・通信
        B0 = '#check [data-mem="' + 'm0'.ljust(20, 'x') + '"]'
        await p.click(B0); await p.fill('#memF [name=m1]', ''); await p.click('#memGo'); check('1人目' in flat(await p.inner_text('#memMsg')), '足りない欄を知らせる')
        await p.fill('#memF [name=m1]', '再送'); await p.evaluate("window.__FAKE_DROP_REPLY = true"); await p.click('#memGo'); await p.wait_for_timeout(500)
        check('もう一度' in flat(await p.inner_text('#memMsg')), '返事が届かないときは「変えました」と出さない'); await p.click('#memGo'); await p.wait_for_timeout(500); check((await ent('m0'))['m1'] == '再送' and not await p.is_visible('#memF'), 'もう一度押すと完了する')
        for th in range(2): await p.click('#fsBtn')
        await p.click(B0); check(await p.evaluate("document.documentElement.scrollWidth <= innerWidth"), '文字が特大でもはみ出さない')
        # ログアウトで残さない
        await p.fill('#memF [name=m1]', '残る名前'); await p.click('#logoutA'); await p.wait_for_timeout(300)
        check(not await p.is_visible('#memF') and '再送' not in await p.locator('#mem').evaluate("e => e.innerHTML") and await p.evaluate("window.__t3.MEM.ent === null") and 'メールアドレス' in flat(await p.inner_text('#mem')), '確認を終えたら、変更の欄の名前も消え、案内に戻る')
        # 返事待ち・送信中のログアウト
        await login('p3@example.com'); SLOW = "() => { const B = window.__t3.B, o = B.batch; window.__MEM_WAIT = 300; B.batch = async (w) => { await new Promise(r => setTimeout(r, 1200)); return o.call(B, w); }; }"
        await p.evaluate(SLOW); await p.click('#check [data-mem]'); await p.fill('#memF [name=m1]', '待つ'); await p.click('#memGo'); await p.wait_for_timeout(500)
        check(await p.is_disabled('#memF [name=m1]') and await p.is_disabled('#memGo') and '待っています' in flat(await p.inner_text('#memMsg')), '返事待ちの間は、欄を直せず、待っていると出る')
        await p.wait_for_timeout(1300); check('待つ' in await p.inner_text('#mem') and not await p.is_visible('#memF') and (await ent('k3'))['m1'] == '待つ', '返事が来たら完了と出る（待ちのチームも変えられる）')
        await p.click('#check [data-mem]'); await p.click('#memGo'); await p.wait_for_timeout(150); await p.evaluate("window.__t3.B.logout()"); await p.wait_for_timeout(1700)
        check('変えました' not in await p.inner_text('#mem') and '待つ' not in await p.inner_text('#mem'), '送信中に確認を終えたら、結果の名前を出さない')
        # 期限・取り消し
        await adm.evaluate("window.__t3.cancelEnt('m1'.padEnd(20,'x'))"); await adm.wait_for_timeout(300); await login('many@example.com')
        check(await p.locator('#check [data-mem]').count() == 2 and await p.evaluate(W, ['m1', {}]) == no, '取り消したチームは変えられない。ほかの2チームは変えられる')
        await p.click('#check [data-mem]'); await adm.evaluate("window.__t3.B.batch([{op:'merge', path:'t3/test/conf/entry', data:{memUntil:Date.now()+1500}}])"); await p.wait_for_timeout(300); check(await p.is_visible('#memF'), '期限の前は開いている'); await p.wait_for_timeout(2600)
        check(not await p.is_visible('#memBox') and await p.locator('#check [data-mem]').count() == 0 and await p.evaluate(W, ['m0', {}]) == no, '開いたまま期限をまたぐと欄が消え、書き込みも断る')
        check(not errs, '画面のエラーなし ' + str(errs[:3])); print('ALL OK', n)
if __name__ == '__main__': asyncio.run(main())
