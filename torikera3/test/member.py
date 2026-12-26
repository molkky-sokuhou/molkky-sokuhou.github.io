"""トリケラスリー：メンバーの変更（受付番号とPIN・メールで確かめた本人）。python3 test/member.py"""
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
        c = await adm.evaluate("window.__t3.B.get('t3/test/conf/entry')"); check(c.get('rules') == 12, '運営画面が、公開済みの版を受付設定に書く')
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
        await p.click('#memOpen'); await p.click('#memGo'); t = await p.inner_text('#memMsg'); check('受付番号' in t and 'PIN' in t and '1人目' in t, '足りない欄をまとめて知らせる')
        async def fill(no, pin, *m):
            await p.fill('#memF [name=no]', no); await p.fill('#memF [name=pin]', pin)
            for i, v in enumerate(m): await p.fill(f'#memF [name=m{i+1}]', v)
            await p.click('#memGo'); await p.wait_for_timeout(500)
        await fill('E1', '000000', '新A', '新B', '新C'); await p.wait_for_timeout(200)
        check('違います' in await p.inner_text('#memMsg') and (await ent())['m1'] == 'a', 'PINが違うと変わらない'); check(await p.input_value('#memF [name=m1]') == '新A', '断られても入力は残る')
        await fill('E99', '123456', '新A', '新B', '新C'); check('違います' in await p.inner_text('#memMsg'), 'ない番号も同じ文言（どちらが違うかは教えない）')
        await p.screenshot(path=str(SH / 'mem_ng.png'))
        await fill('ＥＳ1', '123456', '新A', '新B', '新C'); check('チームの申し込みだけ' in (await p.inner_text('#memMsg')).replace('\n', ''), '個人の番号は断る')
        await fill('ｅ１', '１２３４５６', '新A', '新B', '新C'); e = await ent()
        check([e['m1'], e['m2'], e['m3'], e['m4']] == ['新A', '新B', '新C', ''], '番号とPINで変わる（全角・小文字でもよい。空けた補欠は消える）')
        check(e['pin'] == '123456' and e['name'] == 'チーム1' and e['rep'] == '代表1' and e['status'] == 'ok', 'ほかの項目は変わらない')
        check('新A' in await p.inner_text('#mem') and not await p.is_visible('#memF'), '変わった内容を出して閉じる')
        await p.screenshot(path=str(SH / 'mem_ok.png'))
        await adm.wait_for_timeout(300); check('新A' in await adm.inner_text('#alist') and 'メンバーを本人が変更' in await adm.locator('#alist').evaluate("e => e.textContent"), '運営の一覧にすぐ出て、本人の変更だと分かる')
        # 画面を通さない書き込み
        W = "([k,d]) => window.__t3.B.batch([{op:'update', path:'t3/test/ent/'+k.padEnd(20,'x'), data:Object.assign({m1:'悪',m2:'b',m3:'c',m4:'',memAt:{__ts:true}}, d)}]).then(()=>'ok', e=>e.code)"
        no = 'permission-denied'
        check(await p.evaluate(W, ['k1', {}]) == no, 'PINを省いた書き込みは断る（前に一度変えたあとでも）')
        check(await p.evaluate(W, ['k1', {'memK': 'zzzzzzzzzzzz', 'memP': '000000_zzzzzzzzzzzz'}]) == no, '違うPINは断る')
        check(await p.evaluate(W, ['k1', {'memK': e['memK'], 'memP': e['memP']}]) == no, '前の書き込みの使い回しは断る')
        for bad in ({'pin': '999999'}, {'name': '別'}, {'status': 'cancel'}, {'mail': 'x@example.com'}, {'inv': True}, {'m1': ''}, {'m1': 'あ' * 41}, {'m1': 5}):
            check(await p.evaluate(W, ['k1', dict({'memK': 'yyyyyyyyyyyy', 'memP': '123456_yyyyyyyyyyyy'}, **bad)]) == no, 'メンバー以外・形の違いは断る ' + str(list(bad)) )
        # 通信
        await p.click('#memOpen'); await p.evaluate("window.__FAKE_DROP_REPLY = true"); await fill('E1', '123456', '新A', '新B', '再送')
        check('もう一度' in (await p.inner_text('#memMsg')).replace('\n', ''), '返事が届かないときは「変えました」と出さない'); await p.click('#memGo'); await p.wait_for_timeout(400)
        check((await ent())['m3'] == '再送' and not await p.is_visible('#memF'), 'もう一度押すと完了する')
        # 本人（メール）
        await p.evaluate("sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'p3@example.com',verified:true,uid:'u3',provider:'emailLink'}))"); await p.reload(); await p.wait_for_timeout(1000)
        await p.evaluate("window.__t3.B.loadAuth()"); await p.wait_for_timeout(300); await p.click('#check [data-mem]'); check(await p.input_value('#memF [name=m1]') == 'a' and await p.locator('#memF [name=pin]').count() == 0, 'メールで確かめた本人は、いまの名前が入っていてPINは要らない（待ちのチームも）')
        await p.fill('#memF [name=m2]', '入れ替え'); await p.screenshot(path=str(SH / 'mem_mine.png')); await p.click('#memGo'); await p.wait_for_timeout(600)
        check((await ent('k3'))['m2'] == '入れ替え' and '入れ替え' in await p.inner_text('#check'), '1人だけ直して変わる。確認の内容にも出る')
        check(await p.evaluate(W, ['k1', {}]) == no, 'ほかのチームは変えられない')
        for th in range(2): await p.click('#fsBtn')
        await p.click('#memOpen'); check(await p.evaluate("document.documentElement.scrollWidth <= innerWidth"), '文字が特大でもはみ出さない')
        # ログアウトで残さない
        await p.click('#check [data-mem]'); await p.fill('#memF [name=m1]', '残る名前'); await p.click('#logoutA'); await p.wait_for_timeout(300)
        check(not await p.is_visible('#memF') and '入れ替え' not in await p.locator('#mem').evaluate("e => e.innerHTML") and await p.evaluate("window.__t3.MEM.ent === null"), '確認を終えたら、変更の欄の名前も消える')
        # 番号を調べるのが遅くて打ち切ったあと、直して送った内容が残る
        await p.evaluate("() => { const B = window.__t3.B, o = B.list; let first = true; window.__MEM_WAIT = 300; B.list = async (...a) => { if (first && a[1] === 'no') { first = false; await new Promise(r => setTimeout(r, 1500)); } return o.apply(B, a); }; }")
        await p.click('#memOpen'); await fill('B2', '333333', '古い', 'b', 'c'); check('まだ変わっていません' in (await p.inner_text('#memMsg')).replace('\n', ''), '調べるのが遅いときは打ち切り、変わっていないと伝える')
        await fill('B2', '333333', '新しい', 'b', 'c'); await p.wait_for_timeout(1700); check((await ent('k3'))['m1'] == '新しい', '遅れた古い処理は、あとの内容を上書きしない')
        # 書き始めたあとは、結果が出るまで直せない・完了と出さない
        await p.evaluate("() => { const B = window.__t3.B, o = B.batch; B.batch = async (w) => { await new Promise(r => setTimeout(r, 1200)); return o.call(B, w); }; }")
        await p.click('#memOpen'); await fill('B2', '333333', '待つ', 'b', 'c')
        check(await p.is_disabled('#memF [name=m1]') and await p.is_disabled('#memGo') and '待っています' in (await p.inner_text('#memMsg')).replace('\n', ''), '返事待ちの間は、欄を直せず、待っていると出る')
        await p.wait_for_timeout(1200); check('待つ' in await p.inner_text('#mem') and not await p.is_visible('#memF'), '返事が来たら完了と出る')
        # 送信中にログインが切り替わったら、前の人の結果を出さない
        await p.evaluate("sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'p3@example.com',verified:true,uid:'u3',provider:'emailLink'}))"); await p.reload(); await p.wait_for_timeout(900)
        await p.evaluate("() => { const B = window.__t3.B, o = B.batch; B.loadAuth(); B.batch = async (w) => { await new Promise(r => setTimeout(r, 900)); return o.call(B, w); }; }"); await p.wait_for_timeout(200)
        await p.click('#check [data-mem]'); await p.click('#memGo'); await p.wait_for_timeout(150); await p.evaluate("window.__t3.B.logout()"); await p.wait_for_timeout(200)
        await p.click('#memOpen'); await fill('B2', '333333', '追い越し', 'b', 'c'); check('前の変更の返事' in (await p.inner_text('#memMsg')).replace('\n', ''), '書き始めた変更の返事が来るまで、次を送らせない'); await p.click('#memNo'); await p.wait_for_timeout(1300)
        check('変えました' not in await p.inner_text('#mem') and '待つ' not in await p.inner_text('#mem'), '送信中に確認を終えたら、結果の名前を出さない')
        await p.evaluate("sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'p3@example.com',verified:true,uid:'u3',provider:'emailLink'}))"); await p.reload(); await p.wait_for_timeout(900); await p.evaluate("window.__t3.B.loadAuth()"); await p.click('#check [data-mem]')
        # 期限・取り消し
        await adm.evaluate("window.__t3.cancelEnt('k1'.padEnd(20,'x'))"); await adm.wait_for_timeout(300)
        check(await p.evaluate(W, ['k1', {'memK': 'yyyyyyyyyyyy', 'memP': '123456_yyyyyyyyyyyy'}]) == no, '取り消したチームは変えられない')
        await adm.evaluate("window.__t3.B.batch([{op:'merge', path:'t3/test/conf/entry', data:{memUntil:Date.now()+1500}}])"); await p.wait_for_timeout(300); check(await p.is_visible('#memF'), '期限の前は開いている'); await p.wait_for_timeout(2600)
        check(not await p.is_visible('#memBox') and await p.locator('#check [data-mem]').count() == 0 and await p.evaluate(W, ['k3', {}]) == no, '開いたまま期限をまたぐと欄が消え、書き込みも断る')
        await adm.evaluate("window.__t3.B.batch([{op:'merge', path:'t3/test/conf/entry', data:{memUntil:Date.now()+3000}}])"); await p.wait_for_timeout(400)
        await p.evaluate("() => { const B = window.__t3.B, o = B.list, w = B.batch; window.__MEM_WAIT = 9000; window.__wrote = 0; B.batch = (...a) => { window.__wrote++; return w.apply(B, a); }; B.list = async (...a) => { if (a[1] === 'no') await new Promise(r => setTimeout(r, 4500)); return o.apply(B, a); }; }")
        await p.click('#memOpen'); 
        if await p.locator('#memF [name=no]').count() == 0: raise AssertionError('番号の欄がない')
        await fill('B2', '333333', '期限後', 'b', 'c'); await p.wait_for_timeout(5500)
        check(await p.evaluate("window.__wrote") == 0 and not await p.is_visible('#memBox') and await p.locator('#memF').count() == 0, '調べている間に期限を過ぎたら、書かずに欄も捨てる')
        check(not errs, '画面のエラーなし ' + str(errs[:3])); print('ALL OK', n)
if __name__ == '__main__': asyncio.run(main())
