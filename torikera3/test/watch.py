"""トリケラスリー：見ている間だけ受け取る・まとめの印・まとめを書く間隔を、練習の模擬サーバーで試す。
python3 test/watch.py（torikera3 で）"""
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
AUTH = "sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))"
# 購読の数を数える（模擬サーバーの subDoc・subSince・subCol を包む）
SPY = """() => { const B = window.__t3.B; if (B.__spy) return; B.__spy = { doc: {}, since: 0, col: 0 };
  for (const k of ['subDoc', 'subSince', 'subCol']) { const f = B[k].bind(B); B[k] = (...a) => { const s = B.__spy; if (k === 'subDoc') { s.doc[a[0]] = (s.doc[a[0]] || 0) + 1; } else if (k === 'subSince') s.since++; else s.col++;
    const key = k + ':' + a[0] + ':' + (k === 'subSince' ? a[1] : ''); s.live = s.live || {}; s.live[key] = (s.live[key] || 0) + 1; const stop = f(...a); return () => { s.live[key]--; stop(); }; }; } }"""
LIVE = "(p) => { const s = window.__t3.B.__spy.live || {}; return Object.keys(s).filter(k => s[k] > 0 && k.indexOf(p) >= 0).length; }"

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 500})
        await ctx.route('**/*', serve)
        await ctx.add_init_script("window.__SUM_WAIT=200; window.__FAKE_DELAY=10; window.__UNWATCH_MS=300;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); " + AUTH); await adm.reload(); await adm.wait_for_timeout(1500)
        await adm.evaluate("""async () => { const B = window.__t3.B, w = [];
          for (const [p,c] of [['ex_team',40],['ex_solo',12],['bg_team',40],['bg_solo',12]]) w.push({op:'set', path:'t3/test/pools/'+p, data:{cap:c, localCap:99, seq:0, conf:0, wait:0, wseq:0, last:'', q:[]}});
          w.push({op:'set', path:'t3/test/conf/entry', data:{openAt:0, generalAt:0, closeAt:0, stopped:false}}); await B.batch(w); }""")
        await adm.reload(); await adm.wait_for_timeout(1200)
        pl = await ctx.new_page(); pl.on('pageerror', lambda e: errs.append(str(e)))
        await pl.goto(BASE + '?fake=1&box=test'); await pl.wait_for_timeout(800)
        for i in range(1, 9):
            await pl.evaluate("([f,i]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, 'k'+String(i).padStart(2,'0')+'xxxxxxxxxxxxxxxx', false))", [FORM(i), i])
        await adm.wait_for_timeout(1200)
        s1 = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        check(s1 and len(s1['rows']) == 8, 'まとめができる（8件）')

        # 1. 開いただけなら受け取らない。フォームを開いていなければ残りの枠も受け取らない
        p2 = await ctx.new_page(); p2.on('pageerror', lambda e: errs.append(str(e)))
        await p2.add_init_script("window.addEventListener('DOMContentLoaded', () => { const s = document.createElement('div'); s.style.height = '4000px'; s.id = 'spacer'; const st = document.getElementById('state'); st.parentNode.insertBefore(s, st.nextSibling); });")
        await p2.goto(BASE + '?fake=1&box=test')
        await p2.evaluate(SPY.replace('() =>', '() =>'))
        await p2.reload()
        await p2.wait_for_function("window.__t3 && window.__t3.B"); await p2.evaluate(SPY); await p2.wait_for_timeout(1200)
        w = await p2.evaluate("({watching: !!window.__t3.PS.watching, pools: window.__t3.SEE.pools, have: Object.keys(window.__t3.E.pools).length})")
        check(not w['watching'] and w['pools'] == '' and w['have'] == 4, '開いただけ：申込の一覧も枠も購読しない（枠は1回だけ読む）')
        await p2.evaluate("document.getElementById('doneBox').hidden = false"); await p2.wait_for_timeout(800)
        w = await p2.evaluate("({watching: !!window.__t3.PS.watching, n: window.__t3.E.pubs.length})")
        check(w['watching'] and w['n'] == 8, '完了の画面を見ている間は、自分の状態のために受け取る（8件）')
        await p2.evaluate("document.getElementById('doneBox').hidden = true"); await p2.wait_for_timeout(900)
        check(not await p2.evaluate("!!window.__t3.PS.watching") and not await p2.evaluate("!!window.__t3.E.fresh.pub"), '完了の画面を閉じたら、少し待って止める（止めた一覧は最新扱いしない）')
        await p2.evaluate("document.getElementById('openForm').click()"); await p2.wait_for_timeout(500)
        lv = await p2.evaluate(LIVE, 'subDoc:t3/test/pools/')
        check(lv == 2 and await p2.evaluate("window.__t3.SEE.pools") == 'team', 'フォームを開いたら、選んだ種類の枠2つだけを受け取る')
        await p2.evaluate("document.querySelector('input[name=kind][value=solo]').click()"); await p2.wait_for_timeout(400)
        lv = await p2.evaluate(LIVE, 'subDoc:t3/test/pools/')
        check(lv == 2 and await p2.evaluate("window.__t3.SEE.pools") == 'solo', '種類を変えたら、受け取る枠も切り替わる')

        # 2. まとめの印が先へ進んでも、見ている人は購読し直さない
        await p2.evaluate("document.getElementById('doneBox').hidden = false"); await p2.wait_for_timeout(800)
        before = await p2.evaluate("window.__t3.B.__spy.since")
        for i in range(9, 11):
            await pl.evaluate("([f,i]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, 'k'+String(i).padStart(2,'0')+'xxxxxxxxxxxxxxxx', false))", [FORM(i), i])
        await adm.wait_for_timeout(1200)
        s2 = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        await p2.wait_for_timeout(500)
        after = await p2.evaluate("window.__t3.B.__spy.since")
        check(s2['upto'] > s1['upto'] and after == before and await p2.evaluate("window.__t3.E.pubs.length") == 10, 'まとめの印が進んでも購読し直さず、一覧は10件')

        # 5. 非公開の項目だけを変えても、まとめは書き換わらない
        await adm.evaluate("""() => window.__t3.B.tx(async (t) => { t.update('t3/test/ent/k01xxxxxxxxxxxxxxxx', { club: 'かえた', editAt: {__ts:true} }); })""")
        await adm.wait_for_timeout(800)
        s3 = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        check(s3['upto'] == s2['upto'], '非公開の項目だけの変更では、まとめの印は進まない')
        await adm.evaluate("window.__t3.cancelEnt('k02xxxxxxxxxxxxxxxx')"); await adm.wait_for_timeout(800)
        s4 = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        await p2.wait_for_timeout(300)
        st = await p2.evaluate("window.__t3.E.pubs.find(x => x.no === 'E2').status")
        check(s4['upto'] > s3['upto'] and [x for x in s4['rows'] if x['no'] == 'E2'][0]['status'] == 'cancel' and st == 'cancel', '取り消しは、まとめにも見ている人にも出る')

        # 3. 申込が続いても、最長の間隔でまとめを書く
        await adm.evaluate("window.__SUM_WAIT = 1500; window.__SUM_MAX = 2500;")
        t0 = s4['at'] if isinstance(s4.get('at'), (int, float)) else 0
        for i in range(11, 18):
            await pl.evaluate("([f,i]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, 'k'+String(i).padStart(2,'0')+'xxxxxxxxxxxxxxxx', false))", [FORM(i), i])
            await pl.wait_for_timeout(600)
        s5 = await adm.evaluate("window.__t3.B.get('t3/test/conf/pubsum')")
        check(len(s5['rows']) > 10, '申込が続いている間でも、まとめが書かれる（%d件）' % len(s5['rows']))
        check(not errs, '画面のエラーなし ' + str(errs[:3]))
        print('ALL OK', n)
if __name__ == "__main__": asyncio.run(main())
