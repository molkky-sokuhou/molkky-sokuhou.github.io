"""トリケラスリー：いたずら対策（キャンセル待ちの上限・まとめて取り消す）を、練習の模擬サーバーで試す。
python3 test/guard.py（torikera3 で。模擬サーバー）"""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = 'http://t3.test/torikera3/'
SHOT = sys.argv[1] if len(sys.argv) > 1 else ''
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
FORM = lambda i, div='ex': {'div': div, 'kind': 'team', 'name': 'チーム' + str(i), 'kana': 'ちーむ', 'm1': 'a', 'm2': 'b', 'm3': 'c', 'm4': '', 'rep': '代表' + str(i), 'phone': '09000000000', 'mail': 'p%d@example.com' % i, 'oc': 'oc' + str(i), 'club': '', 'pref': '徳島', 'sns': False, 'local': True}
SEND = "([f,k]) => window.__t3.ready().then(B => window.__t3.submitEntry(B, f, k.padEnd(20,'x'), false)).then(x => x.status, e => 'ERR '+(e.code||e.message))"
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 375, 'height': 812})
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__SUM_WAIT=200; window.__FAKE_DELAY=2;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        await adm.reload(); await adm.wait_for_timeout(1000)
        await adm.evaluate("""async () => { const B = window.__t3.B, w = [];
          for (const [p,c] of [['ex_team',25],['ex_solo',2],['bg_team',2],['bg_solo',2]]) w.push({op:'set', path:'t3/test/pools/'+p, data:Object.assign({cap:c, localCap:c, seq:0, conf:0, wait:0, wseq:0, last:'', q:[]}, p==='ex_team'?{waitCap:3}:{})});
          w.push({op:'set', path:'t3/test/conf/entry', data:{openAt:0, generalAt:1, closeAt:0, stopped:false}}); await B.batch(w); }""")
        await adm.reload(); await adm.wait_for_timeout(1000)
        pl = await ctx.new_page(); pl.on('pageerror', lambda e: errs.append(str(e)))
        await pl.goto(BASE + '?fake=1&box=test'); await pl.wait_for_timeout(600)
        R = [await pl.evaluate(SEND, [FORM(i), 'k%02d' % i]) for i in range(29)]
        check(R[:25] == ['ok'] * 25 and R[25:28] == ['wait'] * 3, '枠25まで確定、そのあと3件は待ち')
        check(R[28] == 'ERR wait-full', '待ちの上限3を超えた申し込みは断る ' + R[28])
        # 画面を通さず直接書いても、ルールで断る（枠・申込・公開用・メール・名前をそろえた正しい形）
        direct = """async () => { const B = window.__t3.B, r='t3/test/', key='direct'.padEnd(20,'x'), TS={__ts:true};
          const go = () => B.tx(async t => { const p = await t.get(r+'pools/ex_team'); const seq=p.seq+1, wno=p.wseq+1, no='E'+seq;
            t.update(r+'pools/ex_team', {seq, wait:p.wait+1, wseq:wno, last:key, q:p.q.concat([key])});
            t.set(r+'ent/'+key, {key,pool:'ex_team',div:'ex',kind:'team',no,seq,status:'wait',wno,rep:'x',phone:'1',mail:'d@example.com',oc:'x',sns:false,local:true,pin:'123456',at:TS,name:'直接',kana:'a',nameKey:'直接',m1:'a',m2:'b',m3:'c'});
            t.set(r+'pub/'+key, {no,div:'ex',kind:'team',status:'wait',wno,name:'直接',at:TS}); t.set(r+'mail/d@example.com',{key,at:TS}); t.set(r+'name/ex_直接',{key,at:TS}); });
          return go().then(()=> 'ok', e => e.code); }"""
        check(await pl.evaluate(direct) == 'permission-denied', '直接書いてもルールで断る')
        await adm.evaluate("window.__t3.B.batch([{op:'update',path:'t3/test/pools/ex_team',data:{waitCap:4}}])")
        check(await pl.evaluate(direct) == 'ok', '上限を4に上げると、同じ書き込みが通る（断った理由は上限）')
        await pl.evaluate("document.getElementById('openForm').click()"); await pl.wait_for_timeout(400)
        t = await pl.inner_text('#leftEx'); check('いっぱい' in t.replace('\n', ''), '申し込み画面に「いっぱい」と出る')
        t = await pl.inner_text('#leftBg'); check('受付中' in t or '残りわずか' in t, 'ほかの部門はそのまま受け付ける（数は出さない）')
        # 上限がない枠は決まった数
        await adm.evaluate("window.__t3.B.batch([{op:'update',path:'t3/test/pools/bg_team',data:{conf:2,wait:10}}])")
        check(await pl.evaluate(SEND, [FORM(90, 'bg'), 'b90']) == 'ERR wait-full', 'waitCap がない枠は決まった数（10）で止まる')
        await adm.evaluate("window.__t3.B.batch([{op:'update',path:'t3/test/pools/bg_team',data:{conf:0,wait:0}}])")
        # まとめて取り消す
        await adm.wait_for_timeout(500)
        await adm.click('#selBtn'); check(await adm.is_disabled('#selGo'), '何も選んでいないときは押せない')
        await adm.fill('#fQ', 'チーム1'); await adm.wait_for_timeout(200)
        await adm.click('#selAll'); s = await adm.evaluate("window.__t3.A.sel.size"); check(s == 11, 'さがした分だけ全部選ぶ（チーム1・10〜19）')
        await adm.fill('#fQ', 'チーム12'); await adm.wait_for_timeout(200)
        check(await adm.evaluate("window.__t3.A.sel.size") == 1, '見えなくなったものは選択から外れる')
        await adm.fill('#fQ', ''); await adm.click('#selAll'); check(await adm.evaluate("window.__t3.A.sel.size") == 29, '全部選ぶ（29件）')
        if SHOT: await adm.screenshot(path=SHOT + '/sel.png')
        await adm.uncheck('[data-sel^="k03"]'); check('28件を取り消す' in await adm.inner_text('#selGo'), '1件だけ外せる')
        await adm.click('#selGo')
        if SHOT: await adm.screenshot(path=SHOT + '/dlg.png')
        # 窓を開いている間に、ほかの運営が1件取り消した
        await adm.evaluate("window.__t3.cancelEnt('k05'.padEnd(20,'x'))")
        await adm.evaluate("window.__t3.B.batch([{op:'update',path:'t3/test/ent/'+'k08'.padEnd(20,'x'),data:{contacted:true}}])")
        await adm.click('#ovOk'); await adm.wait_for_function("document.getElementById('ov').hidden", timeout=15000); await adm.wait_for_timeout(400)
        P = await adm.evaluate("window.__t3.B.get('t3/test/pools/ex_team')")
        check(P['conf'] == 2 and P['wait'] == 0 and P['q'] == [], '枠の数え直しが合う（確定2・待ち0・列は空）')
        live = await adm.evaluate("window.__t3.A.ents.filter(x=>x.status!=='cancel').map(x=>x.name)"); check(sorted(live) == ['チーム3', 'チーム8'], '外した1件と、窓を開いたあとに「連絡済み」になった1件だけ残る')
        D = await adm.evaluate("Object.keys(JSON.parse(localStorage.getItem('t3_fake_db')).docs)")
        check(len([x for x in D if '/mail/' in x]) == 2 and len([x for x in D if '/name/' in x]) == 2, 'メールと名前の重複よけも消えて、同じ人が申し込み直せる')
        check(len([x for x in D if '/log/' in x]) == 27, '記録が1件ずつ残る（重なりなし）')
        check(await pl.evaluate(SEND, [FORM(7), 'again7']) == 'ok', '取り消された人が申し込み直せる')
        # 状態が変わったものは取り消さない
        r = await adm.evaluate("(() => { const e = window.__t3.A.ents.find(x => x.name === 'チーム3'); return window.__t3.cancelMany([{ key: e.key, sig: window.__t3.cancelSig(Object.assign({}, e, { status: 'wait' })) }]); })()"); check(r['done'] == 0 and len(r['skip']) == 1, '窓を開いたときと状態が違うものは残す')
        # 参加者には取り消しの権限がない
        x = await pl.evaluate("window.__t3.B.batch([{op:'update',path:'t3/test/ent/'+'k03'.padEnd(20,'x'),data:{status:'cancel'}}]).then(()=>'ok',e=>e.code)"); check(x == 'permission-denied', '参加者は取り消せない')
        # 同時の申し込み：最後の確定1枠・最後の待ち1枠・待ちの上限0
        # （1つの画面から2件を同時に送る。別の画面どうしだと、ブラウザの localStorage の写しが遅れて、模擬サーバーが古い枠を読む。本物の Firestore にはない）
        BOTH = "(L) => window.__t3.ready().then(B => Promise.all(L.map(([f,k]) => window.__t3.submitEntry(B, f, k.padEnd(20,'x'), false).then(x => x.status, e => 'ERR '+(e.code||e.message)))))"
        for k, (st, want) in enumerate([({'conf': 1, 'wait': 0, 'waitCap': 5}, ['ok', 'wait']), ({'conf': 2, 'wait': 4, 'waitCap': 5}, ['ERR wait-full', 'wait']), ({'conf': 1, 'wait': 0, 'waitCap': 0}, ['ERR wait-full', 'ok'])]):
            await adm.evaluate("d=>window.__t3.B.batch([{op:'update',path:'t3/test/pools/bg_team',data:d}])", st)
            await pl.wait_for_timeout(300); r = sorted(await pl.evaluate(BOTH, [[FORM(200 + k * 2, 'bg'), 'c%da' % k], [FORM(201 + k * 2, 'bg'), 'c%db' % k]]))
            P = await pl.evaluate("window.__t3.B.get('t3/test/pools/bg_team')"); check((P['conf'], P['wait']) == [(2, 1), (2, 5), (2, 0)][k], '枠と待ちの数が合う ' + str((P['conf'], P['wait'])))
            check(r == want, '同時に2件 ' + str(st) + ' → ' + str(r))
        # ルールがまだ版8のままでも、参加者の申し込みは通る。先行受付（一般受付の前）も通る
        await adm.evaluate("window.__t3.B.batch([{op:'update',path:'t3/test/pools/bg_team',data:{conf:0,wait:0,q:[],waitCap:10}},{op:'update',path:'t3/test/conf/entry',data:{generalAt:Date.now()+864e5}}])")
        back = adm.url; await adm.goto('about:blank') # 開いている運営画面は、版を書き直すので閉じておく
        await pl.evaluate("localStorage.setItem('t3_fake_rules_no','8')"); await pl.evaluate("() => { const k = Object.keys(localStorage).find(k => (localStorage.getItem(k)||'').includes('/conf/entry')); const d = JSON.parse(localStorage.getItem(k)); Object.keys(d.docs).filter(x => x.endsWith('/conf/entry')).forEach(x => { d.docs[x].rules = 8; }); localStorage.setItem(k, JSON.stringify(d)); }"); # 版8が公開されている間は、受付設定の rules も8まで await pl.reload(); await pl.wait_for_timeout(700)
        r = [await pl.evaluate(SEND, [FORM(300 + i, 'bg'), 'v8%d' % i]) for i in range(3)]; check(r == ['ok', 'ok', 'ERR local-full'], '先行受付（版8のまま）：上限の2件まで通り、3件目は先行の案内 ' + str(r))
        await pl.evaluate("localStorage.removeItem('t3_fake_rules_no')")
        await adm.goto(back); await adm.wait_for_timeout(1000)
        # 設定の上限
        await adm.click('[data-tab="conf"]') if await adm.query_selector('[data-tab="conf"]') else await adm.evaluate("[...document.querySelectorAll('[data-tab]')].find(b=>b.textContent.includes('設定')).click()")
        check(await adm.input_value('[name="ex_team_w"]') == '4' and await adm.input_value('[name="bg_team_w"]') == '10', '設定に上限が出る')
        await adm.fill('[name="bg_team_w"]', ''); await adm.click('#capf button[type=submit]'); await adm.wait_for_timeout(400)
        check((await adm.evaluate("window.__t3.B.get('t3/test/pools/bg_team')"))['waitCap'] == 10, '空欄のままでは保存しない（0にならない）')
        await adm.fill('[name="bg_team_w"]', '7'); await adm.click('#capf button[type=submit]'); await adm.wait_for_timeout(400)
        q = await adm.evaluate("window.__t3.B.get('t3/test/pools/bg_team')"); check(q['waitCap'] == 7 and q['cap'] == 2 and q['localCap'] == 2, '上限だけ保存される')
        for w in ('0', '2'):
            await adm.evaluate("v=>document.documentElement.dataset.fs=v", w)
            check(await adm.evaluate("document.documentElement.scrollWidth<=innerWidth"), '横にはみ出さない 設定 文字' + w)
        if SHOT: await (await adm.query_selector('#capf')).screenshot(path=SHOT + '/cap.png')
        check(not errs, 'ページのエラーなし ' + str(errs[:2])); await b.close()
asyncio.run(main()); print('guard ok', n)
