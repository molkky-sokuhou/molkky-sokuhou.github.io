"""トリケラスリー：参加者からの連絡先と、個人情報の削除。python3 test/purge.py"""
import asyncio, sys, pathlib, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from day import serve, ent, BASE, check, SHOT
import day as T
from playwright.async_api import async_playwright
AU = lambda m, p: "sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'%s',verified:true,uid:'%s',provider:'%s'}))" % (m, m, p)
OWN = AU('owner@example.com', 'google.com')
DAY = 86400000
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        for box in ('live', 'test'):
            q = '' if box == 'live' else '&box=test'; R = 't3/%s/' % box; errs = []
            ctx = await b.new_context(viewport={'width': 375, 'height': 812}); await ctx.route('**/*', serve)
            await ctx.add_init_script("window.__FAKE_DELAY=2; window.__SUM_WAIT=200; window.__FAKE_SKEW = Number(localStorage.getItem('skew')||0); window.__PURGE_READY = !!localStorage.getItem('ready');")
            a = await ctx.new_page(); a.on('pageerror', lambda e: errs.append(str(e)))
            await a.goto(BASE + 'admin/?fake=1' + q); await a.evaluate("localStorage.clear(); " + OWN); await a.reload(); await a.wait_for_timeout(800)
            E = [ent(i, 'ex', 'team') for i in range(1, 121)] + [ent(i, 'ex', 'solo') for i in range(140, 143)]
            E[1][1].update(status='wait', wno=1); E[2][1].update(status='cancel', cancelAt=1806130800000)  # 2027-03-27 ごろの取り消し＝全額
            await a.evaluate("""async ([E, R]) => { const B = window.__t3.B, w = [{op:'set', path:'t3staff/list', data:{emails:['staff@example.com'], owner:'owner@example.com'}}, {op:'set', path:R+'conf/entry', data:{openAt:1, generalAt:2, closeAt:0, stopped:false}}, {op:'set', path:R+'sec/oc', data:{url:'https://line.me/x'}}];
              E.forEach(([k,d]) => { w.push({op:'set', path:R+'ent/'+k, data:d}, {op:'set', path:R+'mail/'+d.mail, data:{key:k, at:1}}, {op:'set', path:R+'pub/'+k, data:{no:d.no, div:d.div, kind:d.kind, status:d.status, wno:d.wno||0, name:d.name||'', at:1}}, {op:'set', path:R+'dsec/'+k, data:{pin:'1'}}); if (d.nameKey) w.push({op:'set', path:R+'name/ex_'+d.nameKey, data:{key:k, at:1}}); });
              for (const p of ['ex_team','ex_solo','bg_team','bg_solo']) w.push({op:'set', path:R+'pools/'+p, data:{cap:200, localCap:27, waitCap:20, seq:150, conf:0, wait:0, wseq:0, last:'', q:[]}});
              w.push({op:'set', path:R+'dstaff/solo', data:{teams:[{id:'S1', name:'個人チーム1', div:'ex', pin:'9', members:E.slice(120).map(x=>x[0])}]}}, {op:'set', path:R+'dstaff/recv', data:{t:Object.fromEntries(E.map(x=>[x[0],1]).concat([['S1',1]]))}}, {op:'set', path:R+'dconf/main', data:{phase:'done', pub:true}}, {op:'set', path:R+'dconf/teams', data:{rows:[{id:E[0][0], name:'恐竜チーム1', div:'ex'}]}}, {op:'set', path:R+'dm/x1', data:{div:'ex', teams:[E[0][0]], res:{s:[{p:[50,1]}]}}}, {op:'set', path:R+'log/1', data:{by:'owner@example.com', at:1}}, {op:'set', path:R+'dproof/x1', data:{pin:'1', by:'a', n:'b'}}, {op:'set', path:R+'dstaff/bill', data:{rows:{}}}); await B.batch(w); }""", [E, R])
            await a.reload(); await a.wait_for_timeout(1200)
            G = lambda p: a.evaluate("(p) => window.__t3.B.get(p)", R + p)
            keys = lambda: a.evaluate("(R) => Object.keys(JSON.parse(localStorage.getItem('t3_fake_db')).docs).filter(k => k.startsWith(R)).map(k => k.slice(R.length))", R)
            # ---- 連絡先
            check('連絡先がまだ' in await a.inner_text('#statusBox'), box + '：連絡先が空なら運営に知らせる')
            await a.click('[data-tab=conf]')
            for bad in ('javascript:alert(1)', 'あいう', 'http://x.jp', 'https://?', 'https://a:b@x.jp/', '@a"onload=1'):
                await a.fill('#ctf [name=contact]', bad); await a.click('#ctf [type=submit]'); await a.wait_for_timeout(120)
            check(not (await G('conf/entry')).get('contact'), '形が違うものは保存しない')
            me = await ctx.new_page(); me.on('pageerror', lambda e: errs.append('me ' + str(e))); await me.goto(BASE + '?fake=1' + q); await me.evaluate(AU('p2@example.com', 'emailLink')); await me.reload(); await me.wait_for_timeout(1300)
            check('準備しています' in await me.inner_text('#check') and 'オープンチャットで' not in await me.inner_text('#check'), '待ちの人：入れないオープンチャットを案内しない')
            for v, href in (('ok@example.com', 'mailto:ok%40example.com'), ('https://ig.me/m/abc', 'https://ig.me/m/abc'), ('https://example.com/@account.jp', 'https://example.com/@account.jp'), ('＠abc.def_1', 'https://www.instagram.com/abc.def_1/')):
                await a.fill('#ctf [name=contact]', v); await a.click('#ctf [type=submit]'); await me.wait_for_timeout(500)
                check(await me.get_attribute('#check [data-ctc] a', 'href') == href and await me.get_attribute('.links [data-ctc] a', 'href') == href, '連絡先がすぐ出る ' + v)
            check('連絡先がまだ' not in await a.inner_text('#statusBox'), '入れたら知らせが消える'); check(await me.evaluate("document.documentElement.scrollWidth <= innerWidth"), '横にはみ出さない')
            await me.locator('#check [data-ctc]').scroll_into_view_if_needed(); await me.screenshot(path=str(SHOT / ('p1_%s.png' % box)))
            await a.click('#pf [type=submit]'); await a.wait_for_timeout(200); check((await G('conf/entry'))['contact'] == '@abc.def_1', '期間を保存しても連絡先は残る')
            # ---- 削除：時期の前
            await a.click('[data-tab=sys]')
            if box == 'live':
                check(await a.is_disabled('#pg1') and '4月27日' in await a.inner_text('#purgeBox'), '本番は4月27日まで押せない')
                r = await a.evaluate("window.__t3.purge([]).then(() => 'ok', e => e.message)"); check(r == 'まだ消せません' and len(await a.evaluate("window.__t3.A.ents")) == 123, '画面を通さず呼んでも消えない')
                skew = 1808751600000 + 3600000 - await a.evaluate("Date.now()")  # 2027-04-27 01:00 +
                await a.evaluate("(s) => localStorage.setItem('skew', s)", skew); await a.reload(); await a.wait_for_timeout(1200); await a.click('[data-tab=sys]'); check(await a.is_disabled('#pg1') and 'Claudeに頼んで' in await a.inner_text('#statusBox') and await a.evaluate("window.__t3.purge([]).then(() => 'ok', e => e.message)") == 'まだ消せません', '仕上がるまでは、時期が来ても本番は消せない')
                await a.evaluate("localStorage.setItem('ready', '1')"); await a.reload(); await a.wait_for_timeout(1200); check('約束どおり' in await a.inner_text('#statusBox'), '時期が来たら、いちばん上で知らせる'); await a.click('[data-tab=sys]')
                # 持ち主でない運営
                s = await ctx.new_page(); await s.goto(BASE + 'admin/?fake=1'); await s.evaluate(AU('staff@example.com', 'google.com')); await s.reload(); await s.wait_for_timeout(1000); check(await s.locator('#pg1').count() == 0, '持ち主でない運営には、消すボタンを出さない'); await s.close()
            await a.click('#pg1'); await a.wait_for_timeout(500); t = await a.inner_text('#ovIn'); check('1件あります' in t and '恐竜チーム3' in t and '123件' in t, '未払いの請求を名前つきで知らせる'); await a.screenshot(path=str(SHOT / ('p2_%s.png' % box)))
            await a.click('#ovOk'); await a.wait_for_timeout(150); await a.fill('#pgW', '消す'); await a.click('#ovOk'); await a.wait_for_timeout(200); check(len([k for k in await keys() if k.startswith('ent/')]) == 123, '「消す」の入力とチェックがそろうまで消えない')
            # 確かめている間に、未払いの人が入れ替わる（件数は同じ）→ 止まる
            await a.check('#pgUn'); await a.evaluate("([R, k0, k1]) => window.__t3.B.batch([{op:'update', path:R+'ent/'+k0, data:{cancelAt: Date.parse('2027-02-01T00:00:00+09:00')}}, {op:'update', path:R+'ent/'+k1, data:{status:'cancel', cancelAt: Date.parse('2027-03-27T00:00:00+09:00')}}])", [R, E[2][0], E[4][0]])
            await a.click('#ovOk'); await a.wait_for_timeout(500); check('変わりました' in await a.inner_text('#toast') and len([k for k in await keys() if k.startswith('ent/')]) == 123, '未払いの人が入れ替わったら、件数が同じでも止まる')
            await a.click('#ovNo'); await a.click('#pg1'); await a.wait_for_timeout(500); check('恐竜チーム5' in await a.inner_text('#ovIn'), '開き直すと新しい人の名前'); await a.fill('#pgW', '消す')
            # 途中で切れる → 続きから
            await a.check('#pgUn'); await a.evaluate("(() => { const B = window.__t3.B, f = B.batch; let n = 0; B.batch = (w) => ++n === 3 ? Promise.reject(Object.assign(new Error('x'), {code:'unavailable'})) : f.call(B, w); window.__back = () => { B.batch = f; }; })()"); await a.click('#ovOk'); await a.wait_for_timeout(1500)
            left = [k for k in await keys() if k.startswith('ent/')]; check(len(left) == 23 and '続きから' in await a.inner_text('#purgeBox') and '途中です' in await a.inner_text('#statusBox') and (await G('conf/entry'))['stopped'], '途中で切れたら、受付を止めたまま「途中」と出す')
            await a.evaluate("window.__back()"); await a.click('#ovNo'); await a.click('#pg1'); await a.wait_for_timeout(500); await a.fill('#pgW', '消す')
            if await a.locator('#pgUn').count(): await a.check('#pgUn')
            await a.click('#ovOk'); await a.wait_for_timeout(1500); K = await keys(); bad = [k for k in K if k.split('/')[0] in ('ent', 'mail', 'name', 'dsec', 'dproof', 'log') or k in ('dstaff/solo', 'dstaff/bill')]
            check(not bad, '申し込み・重複よけ・PIN・請求・記録が残っていない ' + str(bad[:3])); check('dm/x1' in K and 'dconf/teams' in K and 'dstaff/recv' in K and sum(k.startswith('pub/') for k in K) == 123, '結果・チーム名・受付の時刻は残る')
            await a.wait_for_timeout(500); ps = await G('conf/pubsum'); check(not ps or len(ps['rows']) == 123, '公開の一覧を、空の一覧で上書きしない')
            db = json.dumps(await a.evaluate("(R) => { const d = JSON.parse(localStorage.getItem('t3_fake_db')).docs; return Object.fromEntries(Object.entries(d).filter(([k]) => k.startsWith(R))); }", R), ensure_ascii=False); check('p5@example.com' not in db and '代表5' not in db, '残ったデータの中に、名前・アドレスがない')
            await me.reload(); await me.wait_for_timeout(1300); check('消しました' in await me.inner_text('#check'), '本人の画面：消したことが分かる')
            # 消したあとに別の端末が書いた分も、もう一度押せば消える
            await a.evaluate("(R) => window.__t3.B.batch([{op:'set', path:R+'log/9', data:{by:'x@example.com', at:1}}])", R); await a.click('#pg1'); await a.wait_for_timeout(400); await a.fill('#pgW', '消す'); await a.click('#ovOk'); await a.wait_for_timeout(700); check('log/9' not in await keys(), 'あとから入った記録も、もう一度押せば消える')
            check('約束どおり' not in await a.inner_text('#statusBox'), '終わったら知らせが消える')
            if box == 'live': check('まだ消せません' in await a.inner_text('#purgeBox'), 'ログインの記録がまだ消せないことを、正直に書く')
            await a.locator('#purgeBox').scroll_into_view_if_needed(); await a.screenshot(path=str(SHOT / ('p3_%s.png' % box))); check(await a.evaluate("document.documentElement.scrollWidth <= innerWidth"), '運営の画面が横にはみ出さない'); check(not errs, 'エラーなし ' + str(errs[:2])); await ctx.close()
        await b.close()
    print('ALL OK', T.n)
if __name__ == '__main__': asyncio.run(main())
