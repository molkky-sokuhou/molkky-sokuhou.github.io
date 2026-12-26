"""トリケラスリー：申込一覧のまとめ（conf/pubsum）を、練習の模擬サーバーで試す。
python3 test/pubsum.py（torikera3 で。模擬サーバー）"""
import asyncio, sys, pathlib, json
from playwright.async_api import async_playwright

ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2]
BASE = 'http://t3.test/torikera3/'
n = 0
def check(c, label):
    global n
    if not c: raise AssertionError('NG: ' + label)
    n += 1; print('ok', n, label)

async def serve(route):
    url = route.request.url
    if not url.startswith('http://t3.test/'): return await route.abort()
    p = url.split('http://t3.test/')[1].split('?')[0]
    if p.endswith('/') or p == '': p += 'index.html'
    f = ROOT / p
    if not f.exists(): return await route.fulfill(status=404, body='nf')
    await route.fulfill(status=200, body=f.read_bytes(), headers={'content-type': 'text/html' if f.suffix == '.html' else 'application/json'})

FORM = lambda i: {'div': 'ex', 'kind': 'team', 'name': 'チーム' + str(i), 'kana': 'ちーむ', 'm1': 'a', 'm2': 'b', 'm3': 'c', 'm4': '',
                  'rep': '代表' + str(i), 'phone': '0900000000' + str(i % 10), 'mail': 'p%d@example.com' % i, 'oc': 'oc' + str(i), 'club': '', 'pref': '徳島', 'sns': False, 'local': True}

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.route('**/*', serve)
        await ctx.add_init_script("window.__SUM_WAIT=200; window.__FAKE_DELAY=10;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        await adm.reload(); await adm.wait_for_timeout(1500)
        # 枠と受付を用意（プレビューは受付開始を見ない）
        await adm.evaluate("""async () => { const B = window.__t3.B, w = [];
          for (const [p,c] of [['ex_team',40],['ex_solo',12],['bg_team',40],['bg_solo',12]]) w.push({op:'set', path:'t3/test/pools/'+p, data:{cap:c, localCap:99, seq:0, conf:0, wait:0, wseq:0, last:'', q:[]}});
          w.push({op:'set', path:'t3/test/conf/entry', data:{openAt:0, generalAt:0, closeAt:0, stopped:false}}); await B.batch(w); }""")
        await adm.reload(); await adm.wait_for_timeout(1500)
        pl = await ctx.new_page(); pl.on('pageerror', lambda e: errs.append(str(e)))
        await pl.goto(BASE + '?fake=1&box=test'); await pl.wait_for_timeout(800)
        for i in range(1, 13):
            r = await pl.evaluate("([f,i]) => window.__t3.ready().then(B => submitEntry(B, f, 'k'+String(i).padStart(2,'0')+'xxxxxxxxxxxxxxxx', false)).then(x => x.status || 'ok', e => 'ERR '+(e.code||e.message))".replace('submitEntry', 'window.__t3.submitEntry'), [FORM(i), i])
            if i == 1: check(r in ('ok',), '申込できる ' + str(r))
        await adm.wait_for_timeout(1500)
        sum_ = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        check(sum_ and len(sum_['rows']) == 12 and sum_['upto'] > 0, '運営画面がまとめを書く（12件）')
        # 取り消し（運営）→ まとめに反映
        await adm.evaluate("window.__t3.A.ents.length")
        # 新しく開いた参加者：まとめ＋そのあとの分だけを読む
        p2 = await ctx.new_page(); p2.on('pageerror', lambda e: errs.append(str(e)))
        await p2.goto(BASE + '?fake=1&box=test'); await p2.evaluate("document.getElementById('doneBox').hidden = false"); await p2.wait_for_timeout(1200)
        got = await p2.evaluate("({n: window.__t3.E.pubs.length, upto: window.__t3.E.pubUpto})")
        check(got['n'] == 12 and got['upto'] == sum_['upto'], '新しく開いた参加者：まとめで12件、購読はまとめ以降だけ')
        part = await p2.evaluate("""() => new Promise(r => window.__t3.B.subSince('t3/test/pub', 'at', %d, rows => r(rows.length)))""" % sum_['upto'])
        check(part <= 1, 'まとめ以降の申込として読むのは%d件（全12件）' % part)
        # まとめのあとに申込が届く → 参加者にすぐ出る（運営のまとめを待たない）
        await adm.close()
        r = await pl.evaluate("([f]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, 'k13xxxxxxxxxxxxxxxx', false)).then(x => x.status)", [FORM(13)])
        await p2.wait_for_timeout(800)
        check(await p2.evaluate("window.__t3.E.pubs.length") == 13, 'まとめのあとの申込も、開いている参加者にすぐ出る（13件）')
        # 運営が取り消す（u が付く）→ 参加者に反映
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'admin/?fake=1&box=test')
        await adm.evaluate("sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        await adm.reload(); await adm.wait_for_timeout(1500)
        await adm.evaluate("""async () => { const B = window.__t3.B, ROOT='t3/test'; await B.tx(async (t) => {
            const e = await t.get(ROOT + '/ent/k01xxxxxxxxxxxxxxxx'); const p = await t.get(ROOT + '/pools/' + e.pool);
            t.update(ROOT + '/pools/' + e.pool, { conf: p.conf - 1 });
            t.update(ROOT + '/ent/k01xxxxxxxxxxxxxxxx', { status: 'cancel', cancelAt: {__ts:true} });
            t.update(ROOT + '/pub/k01xxxxxxxxxxxxxxxx', { status: 'cancel', u: {__ts:true} }); }); }""")
        await p2.wait_for_timeout(800)
        st = await p2.evaluate("window.__t3.E.pubs.find(x => x.no === 'E1').status")
        check(st == 'cancel', '運営の取り消しが、まとめの前でも参加者に出る')
        await adm.wait_for_timeout(1200)
        s2 = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        check(len(s2['rows']) == 13 and s2['upto'] > sum_['upto'] and [x for x in s2['rows'] if x['no'] == 'E1'][0]['status'] == 'cancel', 'まとめが新しくなる（13件・取り消しを含む）')
        # 前に開いた端末：覚えておいた upto ですぐ購読し、新しいまとめで1回だけ購読し直す
        p3 = await ctx.new_page(); p3.on('pageerror', lambda e: errs.append(str(e)))
        await p3.goto(BASE + '?fake=1&box=test'); await p3.evaluate("document.getElementById('doneBox').hidden = false"); await p3.wait_for_timeout(1200)
        got = await p3.evaluate("({n: window.__t3.E.pubs.length, c: window.__t3.E.pubs.filter(x=>x.status==='cancel').length, upto: window.__t3.E.pubUpto})")
        check(got['n'] == 13 and got['c'] == 1 and got['upto'] == s2['upto'], '開き直した端末も同じ一覧（13件・取り消し1件）')
        # まとめがない（古い置き場所）ときは全部を読む
        await adm.evaluate("window.__t3.B.batch([{op:'delete', path:'t3/test/conf/pubsum'}])")
        await adm.close()
        p4 = await ctx.new_page(); await p4.goto(BASE + '?fake=1&box=test')
        await p4.evaluate("localStorage.removeItem('t3_cache_test')"); await p4.reload(); await p4.evaluate("document.getElementById('doneBox').hidden = false"); await p4.wait_for_timeout(1200)
        check(await p4.evaluate("window.__t3.E.pubs.length") == 13, 'まとめがなければ、これまでどおり全部を読む')
        check(not errs, '画面のエラーなし ' + str(errs[:3]))
        print('ALL OK', n)
asyncio.run(main())
