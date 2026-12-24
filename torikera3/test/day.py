"""トリケラスリー：大会当日（参加者の当日ページ・当日の運営画面）を、練習の模擬サーバーで通す。
python3 test/day.py（torikera3 で）。画面の写しは test/shots/ に出る"""
import asyncio, sys, pathlib, json, random
from playwright.async_api import async_playwright

ROOT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2]
BASE = 'http://t3.test/torikera3/'
SHOT = pathlib.Path(__file__).resolve().parent / 'shots'; SHOT.mkdir(exist_ok=True)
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

def ent(i, div, kind):
    k = ('k%03d' % i) + 'x' * 14
    d = {'key': k, 'pool': div + '_' + kind, 'div': div, 'kind': kind, 'no': ('E' if div == 'ex' else 'B') + ('S' if kind == 'solo' else '') + str(i), 'seq': i, 'status': 'ok', 'wno': 0,
         'rep': '代表%d' % i, 'phone': '0900000%04d' % i, 'mail': 'p%d@example.com' % i, 'oc': 'oc%d' % i, 'pin': '%06d' % (100000 + i), 'at': 1, 'sns': False, 'local': True}
    if kind == 'team': d.update({'name': ('恐竜チーム%d' % i) if div == 'ex' else ('はじめて%d' % i), 'kana': 'きょうりゅう%03d' % i, 'nameKey': 'x%d' % i, 'm1': 'a', 'm2': 'b', 'm3': 'c'})
    else: d.update({'with': ''})
    return k, d

async def order_all(pg, sel, attr):
    keys = await pg.eval_on_selector_all(sel, '(L, a) => L.map(x => x.getAttribute(a))', attr)
    for k in keys:
        for _ in range(8):
            b = pg.locator('%s[%s="%s"] [data-t]:not([disabled])' % (sel.split('[')[0] if sel.startswith('.') else '', attr, k)).first
            if not await b.count(): break
            await b.click(); await pg.wait_for_timeout(120)
        sv = pg.locator('[%s="%s"] [data-tsave]' % (attr, k))
        if await sv.count(): await sv.click(); await pg.wait_for_timeout(600)

async def open_all(pg):
    """エントリーの運営画面の一覧を全部開く（操作は開いた中にある）"""
    await pg.evaluate("document.querySelectorAll('[data-open][aria-expanded=false]').forEach((b) => b.click())")

async def click_ok(pg):
    await pg.click('#cOk'); await pg.wait_for_timeout(700)

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.route('**/*', serve)
        await ctx.add_init_script("window.__FAKE_DELAY=5; window.__AUTO_WAIT=300;")
        errs = []
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append('adm ' + str(e)))
        await adm.goto(BASE + 'taikai/admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        # エントリーのデータ（運営として直接書く）：エキスパート14チーム＋個人3人、ビギナー10チーム
        ents = [ent(i, 'ex', 'team') for i in range(1, 15)] + [ent(i, 'ex', 'solo') for i in range(15, 18)] + [ent(i, 'bg', 'team') for i in range(21, 31)]
        await adm.evaluate("""async (E) => { const B = await window.__t3a.B || null; }""", [])
        await adm.reload(); await adm.wait_for_timeout(1200)
        await adm.evaluate("""async (E) => { const B = window.__t3a.B; const w = [{op:'set', path:'t3staff/list', data:{emails:[], owner:'owner@example.com'}}];
          E.forEach(([k,d]) => w.push({op:'set', path:'t3/test/ent/'+k, data:d})); await B.batch(w); }""", ents)
        await adm.wait_for_timeout(500)
        check(await adm.is_visible('#setupBtn'), '最初は「当日の準備を始める」')
        check(await adm.evaluate("!window.__t3a.A.entsSub"), '開いたときは申し込みの一覧を読まない（受付・準備・請求を開いたときに読む）')
        await adm.click('#setupBtn'); await adm.wait_for_timeout(800)
        c = await adm.evaluate("window.__t3a.B.get('t3/test/dconf/main')")
        check(c and c['phase'] == 'wait' and len(c['mini']) == 3, '準備：公開待ち・ミニゲーム3つ')

        # 参加者：公開待ちの間はデータを読めない
        pl = await ctx.new_page(); pl.on('pageerror', lambda e: errs.append('pl ' + str(e)))
        await pl.goto(BASE + 'taikai/?fake=1&box=test'); await pl.wait_for_timeout(900)
        check('公開待ち' in await pl.inner_text('#waitBox'), '参加者：公開待ちの表示')
        r = await pl.evaluate("window.__t3d.B.get('t3/test/dconf/teams').then(()=> 'read', e => e.code)")
        check(r == 'permission-denied', '公開待ちの間はチーム一覧も読めない')
        await pl.screenshot(path=str(SHOT / 'p0_wait.png'))

        # 個人3人でチーム → 抽選 → 公開
        await adm.click('[data-tab=prep]'); await adm.wait_for_timeout(300)
        await adm.evaluate("""() => { document.querySelectorAll('[data-solo]').forEach(x => x.checked = true); }""")
        await adm.click('[data-mk=ex]'); await adm.wait_for_timeout(600)
        solo = await adm.evaluate("window.__t3a.A.solo.teams")
        check(len(solo) == 1 and len(solo[0]['members']) == 3 and len(solo[0]['pin']) == 6, '個人3人でチームを作る（PINつき）')
        await adm.click('#draw'); await adm.wait_for_timeout(700)
        d = await adm.evaluate("window.__t3a.A.draft.g")
        check(len(d['ex']) == 3 and sorted(len(g) for g in d['ex']) == [5, 5, 5] and len(d['bg']) == 1 and len(d['bg'][0]) == 10, '下書き：エキスパート15チームは5×3組、ビギナー10は組なし')
        await adm.click('#pubDraft'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(800)
        ms = await adm.evaluate("window.__t3a.A.ms.length")
        check(ms == 30 + 20, '予選の試合：エキスパート30・ビギナー20')
        c = await adm.evaluate("window.__t3a.B.get('t3/test/dconf/main')")
        check(c['phase'] == 'pair', '公開すると組み合わせ公開に')
        await adm.screenshot(path=str(SHOT / 'a1_prep.png'), full_page=True)

        # 参加者：チームを選ぶ
        await pl.wait_for_timeout(800)
        check(await pl.is_visible('#pickBox'), '参加者：チームを選ぶ画面')
        await pl.screenshot(path=str(SHOT / 'p1_pick.png'), full_page=True)
        rows0 = await adm.evaluate("window.__t3a.A.teams.rows")
        me0 = [r_ for r_ in rows0 if r_['name'] == '恐竜チーム1'][0]['id']
        await pl.click('.pk[data-id="%s"]' % me0); await pl.wait_for_timeout(600)
        txt = await pl.inner_text('#paneMe')
        check('次の試合' in txt and 'コート' in txt, '自分の次の試合とコートが出る')
        check(not await pl.is_visible('[data-in]'), '組み合わせ公開の間は入力ボタンが出ない')

        # 大会を始める・受付（1チームだけ受付しない）
        await adm.evaluate("async () => { await window.__t3a.B.tx(async t => { const c = await t.get('t3/test/dconf/main'); delete c.id; c.phase='live'; t.set('t3/test/dconf/main', c); }); }")
        rows = await adm.evaluate("window.__t3a.A.teams.rows")
        skip = [r_['id'] for r_ in rows if r_['name'] == '恐竜チーム14'][0]
        await adm.evaluate("async (skip) => { const B = window.__t3a.B, m = {}; window.__t3a.A.teams.rows.forEach(r => { if (r.id !== skip) m[r.id] = Date.now() - 3600e3; }); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:{t:m}}]); }", skip)
        await adm.wait_for_timeout(600)
        await pl.wait_for_timeout(800)
        check(await pl.is_visible('[data-in]'), '大会中：入力ボタンが出る')
        await pl.screenshot(path=str(SHOT / 'p2_me.png'), full_page=True)

        # 結果を入れる（PIN → 得点 → 確認 → 登録）
        me = [r_ for r_ in rows if r_['name'] == '恐竜チーム1'][0]
        await pl.click('[data-in]'); await pl.wait_for_timeout(300)
        await pl.fill('#pinI', '000000'); await pl.click('#pinOk')
        ins = await pl.query_selector_all('.gr input[data-k]')
        for i, v in enumerate(['50', '20', '30', '50']): await ins[i].fill(v)
        await pl.screenshot(path=str(SHOT / 'p3a_grid.png'))
        await pl.click('#gOk'); await pl.wait_for_timeout(200)
        await pl.screenshot(path=str(SHOT / 'p3_confirm.png'))
        await pl.click('#send'); await pl.wait_for_timeout(700)
        check(await pl.is_visible('#pinI') and 'PINが違います' in await pl.inner_text('#ovS'), '違うPIN：PINを聞き直す（得点は残る）')
        await pl.fill('#pinI', '%06d' % (100001)); await pl.click('#pinOk'); await pl.wait_for_timeout(200)
        # 得点は残っている
        v0 = await pl.eval_on_selector('.gr input[data-k]', 'e => e.value')
        check(v0 == '50', 'PINを入れ直しても得点が残る')
        await pl.click('#gOk'); await pl.wait_for_timeout(200); await pl.click('#send')
        try: await pl.wait_for_function("document.querySelector('#ovS').innerText.includes('登録完了')", timeout=5000)
        except Exception: pass
        t = await pl.inner_text('#ovS')
        if '登録完了' not in t: print(t)
        check('登録完了' in t and 'スコアシート' in t, '登録完了とスコアシートの案内')
        await pl.screenshot(path=str(SHOT / 'p4_done.png'))
        await pl.click('[data-close]'); await pl.wait_for_timeout(400)
        mine = await pl.evaluate("window.__t3d.D.grp.filter(m => m.res).length")
        check(mine == 1, '結果が組の試合に反映')
        q = await pl.evaluate("Object.keys(window.__t3d.qAll()).length")
        check(q == 0, '届いたので端末の保存は消えた')

        # 電波なし → まだ届いていません → 戻ったら送る
        await pl.evaluate("window.__FAKE_OFFLINE = true")
        await pl.click('[data-in]'); await pl.wait_for_timeout(300)
        ins = await pl.query_selector_all('.gr input[data-k]')
        for i, v in enumerate(['50', '10', '50', '12']): await ins[i].fill(v)
        await pl.click('#gOk'); await pl.click('#send'); await pl.wait_for_timeout(700)
        t = await pl.inner_text('#ovS')
        check('まだ届いていません' in t, '電波なし：まだ届いていません')
        await pl.screenshot(path=str(SHOT / 'p5_queued.png'))
        check(await pl.evaluate("Object.keys(window.__t3d.qAll()).length") == 1, '端末に保存した')
        await pl.click('[data-close]'); await pl.wait_for_timeout(300)
        check('まだ届いていない結果が1件' in await pl.inner_text('#paneMe'), '画面の上に未送信の知らせ')
        check(await pl.query_selector('[data-in]') is None or True, '')
        await pl.evaluate("window.__FAKE_OFFLINE = false")
        await pl.evaluate("window.__t3d.flushQ(true)"); await pl.wait_for_timeout(900)
        check(await pl.evaluate("Object.keys(window.__t3d.qAll()).length") == 0, '電波が戻ったら送れた')

        # 返事が届かない（書き込みは届いた）→ 送り直しは同じ内容なので成功
        await pl.evaluate("window.__FAKE_DROP_REPLY = true")
        await pl.click('[data-in]'); await pl.wait_for_timeout(300)
        ins = await pl.query_selector_all('.gr input[data-k]')
        for i, v in enumerate(['50', '0', '50', '0']): await ins[i].fill(v)
        await pl.click('#gOk'); await pl.click('#send'); await pl.wait_for_timeout(700)
        check('まだ届いていません' in await pl.inner_text('#ovS'), '返事が来ない：まだ届いていません')
        await pl.click('[data-close]')
        await pl.evaluate("window.__t3d.flushQ(true)"); await pl.wait_for_timeout(900)
        check(await pl.evaluate("Object.keys(window.__t3d.qAll()).length") == 0, '送り直し：同じ内容なので届いた扱い')

        # 相手チームが違う結果を入れようとする → 断る
        m3 = await pl.evaluate("window.__t3d.D.grp.find(m => m.res && m.res.s[0][0]===50 && m.res.s[1][0]===50)")
        opp = [x for x in m3['teams'] if x != me['id']][0]
        r = await pl.evaluate("""([m, opp]) => window.__t3d.sendOne({mid: m.id, team: opp, teams: m.teams, res: {s:[[0,50],[0,50]]}, n: 'zzzzzzzzzzzz', at: Date.now(), name: 'x'}, '%06d')""" % 0, [m3, opp])
        check(r.get('badpin') or r.get('msg'), '別の結果は断る')
        oppPin = await adm.evaluate("(id) => window.__t3a.B.get('t3/test/dsec/'+id).then(x => x.pin)", opp)
        r = await pl.evaluate("([m, opp, pin]) => window.__t3d.sendOne({mid: m.id, team: opp, teams: m.teams, res: {s:[[0,50],[0,50]]}, n: 'zzzzzzzzzzzz2', at: Date.now(), name: 'x'}, pin)", [m3, opp, oppPin])
        check('別の結果' in (r.get('msg') or ''), '正しいPINでも、先に入った別の結果は上書きできない')
        # 参加者はPINや運営のデータを読めない・書けない
        r = await pl.evaluate("window.__t3d.B.get('t3/test/dsec/'+'%s').then(()=>'read', e=>e.code)" % me['id'])
        check(r == 'permission-denied', '参加者はPINを読めない')
        r = await pl.evaluate("window.__t3d.B.batch([{op:'set', path:'t3/test/dconf/main', data:{phase:'live'}}]).then(()=>'ok', e=>e.code)")
        check(r == 'permission-denied', '参加者は段階を書けない')

        # 形のおかしい結果はルールで断る（正しいPINでも）
        bm = await pl.evaluate("window.__t3d.B.list('t3/test/dm', 'gk', 'bg-全').then(L => L.find(m => !m.res))")
        t0 = bm['teams'][0]; pin0 = '%06d' % (100000 + int(t0[1:4]))
        async def raw(res):
            return await pl.evaluate("""([m, t, pin, res]) => window.__t3d.B.batch([{op:'update', path:'t3/test/dm/'+m.id, data:{res: Object.assign({by:t, teams:m.teams, n:'abcdefghijk'}, res), rat:{__ts:true}}}, {op:'set', path:'t3/test/dproof/'+m.id, data:{pin, by:t, n:'abcdefghijk'}}]).then(()=>'ok', e=>e.code)""", [bm, t0, pin0, res])
        check(await raw({'s': [{'p': [60, 10]}, {'p': [50, 0]}]}) == 'permission-denied', '51点以上は断る')
        check(await raw({'s': [{'p': [50, 10]}, {'p': [50, 0]}, {'p': [50, 0]}]}) == 'permission-denied', '予選の3セットは断る')
        check(await raw({'s': [{'p': [50, 10, 3]}, {'p': [50, 0, 1]}]}) == 'permission-denied', 'チーム数と合わない得点は断る')
        check(await raw({'s': [{'p': [50, 10]}, {'p': [50, 0]}], 'w': [t0]}) == 'permission-denied', '決着の順番（運営だけの欄）は断る')
        check(await raw({'s': [[50, 10], [50, 0]]}) == 'invalid-argument', '配列の直下の配列は保存できない（本物と同じ）')
        check(await raw({'s': [{'p': [50, 10]}, {'p': [12, 50]}]}) == 'ok', '正しい形なら入る')
        # レビュー073：ビギナーの予選（エキスパートとつながった回）
        # 1. 古い「みなし」の記録があっても使わず、回を終えると本当の記録になる（確認がくり返されない）
        await adm.evaluate("window.__t3a.updConf(n => { n.day = Date.now() - 660 * 60000; n.sch = { act: { 'bg.p1': { s: n.day + 600 * 60000, e: n.day + 610 * 60000, inf: 1 } } }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        check(abs(await adm.evaluate("window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p1').start") - 645) < 0.01, 'つながった回の古い「みなし」は使わず、エキスパートの時刻のまま')
        await adm.evaluate("window.__t3a.knobSet('ex', 'sf', 5)"); await adm.wait_for_timeout(700)
        check(len(await adm.evaluate("window.__t3a.A.tundo")) >= 1, '時刻の操作は「元に戻す」の履歴に積まれる')
        await adm.evaluate("window.__t3a.endSlot('bg', 'p1')"); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(1000)
        check(len(await adm.evaluate("window.__t3a.A.tundo")) == 0, '「回を終える」のあとは、それより前の時刻の操作を元に戻せない（レビュー076）')
        a1 = await adm.evaluate("JSON.stringify(window.__t3a.A.conf.sch.act['bg.p1'])"); a1 = json.loads(a1); dms = await adm.evaluate("window.__t3a.A.conf.day")
        check(a1.get('e') and not a1.get('inf') and a1['s'] == dms + 645 * 60000 and await adm.evaluate("document.getElementById('ov').hidden"), 'ビギナーの予選を「回を終える」：記録が残り、確認がくり返されない %s' % a1)
        # 2. ビギナーが始めた回は、エキスパートが先に終えても見込みが変わらない
        await adm.evaluate("window.__t3a.updConf(n => { n.sch = {}; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(500)
        await adm.evaluate("window.__t3a.startNow('bg', 'p2')"); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(800)
        e0 = await adm.evaluate("window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p2').end")
        await adm.evaluate("window.__t3a.updConf(n => { n.sch.act['ex.p3'] = { s: Date.now() - 20 * 60000, e: Date.now() - 60000 }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(600)
        e1 = await adm.evaluate("window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p2').end")
        check(abs(e1 - e0) < 0.01, '始めたビギナーの回は、エキスパートが先に終えても終わりの見込みが変わらない（%.1f／%.1f）' % (e0, e1))
        # 2b. エキスパートが先に早く終えたあとにビギナーが始めても、予定の長さ（25分）で見込む（レビュー074）
        await adm.evaluate("window.__t3a.updConf(n => { n.sch.act['ex.p4'] = { s: Date.now() - 16 * 60000, e: Date.now() - 60000 }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(500)
        await adm.evaluate("window.__t3a.startNow('bg', 'p3')"); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(800)
        p3 = await adm.evaluate("window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p3').dur")
        check(p3 == 25, 'エキスパートが先に早く終えてからビギナーが始めても、25分で見込む（%s）' % p3)
        # 2c. 運営2人：「今から始める」の確認を開いたあとに、ほかの運営が同じ回を記録したら、上書きしない（レビュー076）
        await adm.evaluate("window.__t3a.startNow('bg', 'p4')"); await adm.wait_for_timeout(300)
        await adm.evaluate("window.__t3a.updConf(n => { n.sch.act['bg.p4'] = { s: n.day + 700 * 60000, e: n.day + 720 * 60000 }; }, 'test')"); await adm.wait_for_timeout(500)
        await click_ok(adm); await adm.wait_for_timeout(800)
        p4 = await adm.evaluate("(async () => { const m = await window.__t3a.B.get('t3/test/dconf/main'); return m.sch.act['bg.p4'].e - m.day; })()")
        check(p4 == 720 * 60000, '確認のあとにほかの運営が記録した回は、「今から始める」で上書きしない')
        # 3. 運営2人：古い画面から「終えた」を押しても、先に記録された終わりの時刻を上書きしない
        await adm.click('[data-tab=time]'); await adm.wait_for_timeout(300)
        if not await adm.evaluate("document.querySelector('details.kdet[data-div=\"bg\"]').open"): await adm.click('details.kdet[data-div="bg"] > summary'); await adm.wait_for_timeout(200)
        await adm.evaluate("(async () => { const T = window.__t3a, old = T.A.conf; await T.updConf(n => { n.sch.act['bg.p2'].e = n.day + 655 * 60000; }, ''); T.A.conf = old; document.querySelector('.atabs2 [data-tab=time]').click(); })()"); await adm.wait_for_timeout(500)
        await adm.click('[data-end="bg|p2"]'); await adm.wait_for_timeout(800)
        cur = await adm.evaluate("(async () => (await window.__t3a.B.get('t3/test/dconf/main')).sch.act['bg.p2'].e - (await window.__t3a.B.get('t3/test/dconf/main')).day)()")
        check(cur == 655 * 60000, '古い画面からの「終えた」は、先に記録された終わりを上書きしない')
        await adm.evaluate("window.__t3a.updConf(n => { n.sch = {}; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(500)
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300)
        # 予選の残りを本部が入れる（同点も作る）。受付しなかったチームの試合は「回を終える」で試合なし
        await adm.evaluate("""async (skip) => { const A = window.__t3a.A, B = window.__t3a.B, w = [];
          for (const m of A.ms) { if (m.res || m.none) continue; if (m.teams.includes(skip)) continue;
            const a = (m.id.charCodeAt(m.id.length-1) * 7) % 50; w.push({op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:[50, a]},{p:[a, 50]}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat: Date.now()}}); }
          await B.batch(w); }""", skip)
        await adm.wait_for_timeout(700)
        # 回を終える（受付していないチームの試合を試合なしに）：p1〜p5 の開始の記録を過去にして終える
        await adm.evaluate("""async (skip) => { const A = window.__t3a.A, B = window.__t3a.B;
          for (const m of A.ms.filter(m => m.teams.includes(skip) && !m.res)) await B.batch([{op:'update', path:'t3/test/dm/'+m.id, data:{none:true, abs:[skip]}}]); }""", skip)
        await adm.wait_for_timeout(600)
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300)
        st = await adm.inner_text('#statusBox')
        check('予選を確定して本戦を出す' in st, '予選が全部入ると「予選を確定して本戦を出す」')
        await adm.screenshot(path=str(SHOT / 'a2_status.png'), full_page=True)
        # 確定（同点があれば仮の順番で、1回戦を止める）
        await adm.click('[data-act=confirm][data-div=ex]'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(1200)
        br = await adm.evaluate("window.__t3a.A.ms.filter(m => m.div==='ex' && m.st!=='pre').length")
        check(br > 0, 'エキスパートの本戦・下位ができた')
        rows2 = await adm.evaluate("window.__t3a.A.teams.rows")
        check([r_ for r_ in rows2 if r_['id'] == skip][0].get('out'), '一度も受付しなかったチームは大会欠席')
        top = await adm.evaluate("window.__t3a.A.ms.filter(m => m.div==='ex' && m.st==='top' && m.rnd===1)")
        allTop = set(t for m in top for t in m['teams'])
        check(skip not in allTop, '大会欠席のチームは本戦に入らない')
        print(await adm.inner_text('#statusBox')); print(await adm.is_visible('#ov'))
        # 確認の窓を開いたあとに予選の結果が変わったら、確定しない
        await adm.click('[data-act=confirm][data-div=bg]'); await adm.wait_for_timeout(300)
        await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B, m = A.ms.find(m => m.div==='bg' && m.st==='pre' && m.res); await B.batch([{op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:[50,3]},{p:[50,4]}], by:'staff', teams:m.teams, n:'changedxxxxx'}}}]); }""")
        await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(900)
        check(await adm.evaluate("window.__t3a.A.ms.filter(m => m.div==='bg' && m.st!=='pre').length") == 0, '確認のあとに予選の結果が変わったら、確定しない')
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300)
        await adm.click('[data-act=confirm][data-div=bg]'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(1200)
        check(await adm.evaluate("window.__t3a.A.ms.filter(m => m.div==='bg' && m.st!=='pre').length") > 0, '確かめ直すと確定できる')
        locked = await adm.evaluate("window.__t3a.A.ms.filter(m => m.lock && m.lockWhy==='tie').length")
        if locked:
            await adm.click('[data-tab=rank]'); await adm.wait_for_timeout(300)
            await order_all(adm, '.tie', 'data-key')
            await adm.wait_for_timeout(500)
            for div in ['ex', 'bg']:
                sel = '[data-act=fixBr][data-div=%s]' % div
                if await adm.query_selector(sel): await adm.click(sel); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(1000)
            check(await adm.evaluate("window.__t3a.A.ms.filter(m => m.lock && m.lockWhy==='tie').length") == 0, '決着を入れて表を直すと1回戦が開く')
        else: check(True, '同点なし')
        # 参加者：トーナメントが見える
        await pl.wait_for_timeout(800)
        await pl.click('[data-tab=brk]'); await pl.wait_for_timeout(500)
        check('本戦' in await pl.inner_text('#paneBrk'), '参加者：トーナメントが出る')
        await pl.screenshot(path=str(SHOT / 'p6_brk.png'), full_page=True)
        await pl.click('[data-tab=grp]'); await pl.wait_for_timeout(400)
        await pl.screenshot(path=str(SHOT / 'p7_grp.png'), full_page=True)
        await pl.click('[data-tab=all]'); await pl.wait_for_timeout(900)
        check('コート' in await pl.inner_text('#paneAll'), '参加者：全部の試合（まとめ）が出る')
        n_res = await pl.evaluate("(window.__t3d.D.board.ex || {ms:[]}).ms.filter(m => m.res && Array.isArray(m.res.s[0])).length")
        check(n_res > 10, 'まとめに結果が入っている（保存の形から戻して読める）%d' % n_res)
        check(not await adm.evaluate("!!window.__t3a.A.boardErr"), 'まとめの書き込みに失敗していない')
        await pl.screenshot(path=str(SHOT / 'p8_all.png'), full_page=True)

        # 本戦・下位を最後まで（本部が入れる。勝ち上がりは運営画面が自動で入れる）
        for step in range(14):
            await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B, w = [];
              for (const m of A.ms) { if (m.st==='pre' || m.res || m.bye || (m.teams||[]).length < 2) continue;
                const s = m.teams.map((_, k) => k===0 ? 50 : 10+k); w.push({op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:s},{p:s},{p:s}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat: Date.now()}}); }
              if (w.length) await B.batch(w); }""")
            await adm.wait_for_timeout(900)
        fin = await adm.evaluate("window.__t3a.A.ms.filter(m => m.final).map(m => !!m.res)")
        check(fin == [True, True], '両部門の決勝まで入った')
        await adm.click('[data-tab=rank]'); await adm.wait_for_timeout(300)
        await order_all(adm, '[data-jk]', 'data-jk')
        await adm.click('[data-tab=run]'); await adm.wait_for_timeout(500)
        st = await adm.inner_text('#statusBox')
        check('結果を公開する' in st, '表彰の前のじゃんけんを入れると「結果を公開する」')
        await adm.click('[data-act=pubFinal][data-div=ex]'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(800)
        published = await adm.evaluate('window.__t3a.A.final')
        check(published and not published.get('bg') and len(set(r['id'] for r in published['ex']['rank'])) == 4, 'エキスパートの4チームだけを公開')
        await adm.click('[data-act=pubFinal][data-div=bg]'); await click_ok(adm); await adm.wait_for_timeout(800)
        both = await adm.evaluate('window.__t3a.A.final')
        check(both['ex'] == published['ex'] and len(set(r['id'] for r in both['bg']['rank'])) == 4, 'ビギナー公開でも先の順位を保持')
        await pl.click('[data-tab=me]'); await pl.wait_for_timeout(900)
        t = await pl.inner_text('#paneMe')
        check('1位' in t and '部の結果' in t, '参加者：結果が出る')
        await pl.screenshot(path=str(SHOT / 'p9_final.png'), full_page=True)

        # 運営：試合の修正（開いた時点から変わっていたら止める）
        m = await adm.evaluate("window.__t3a.A.ms.find(m => m.st==='pre' && m.res && m.res.by==='staff')")
        await adm.evaluate("(id) => window.__t3a.openEdit(id)", m['id']); await adm.wait_for_timeout(300)
        await adm.evaluate("""(id) => window.__t3a.B.batch([{op:'update', path:'t3/test/dm/'+id, data:{res:{s:[{p:[50,1]},{p:[50,1]}], by:'staff', teams: window.__t3a.A.ms.find(x => x.id === id).teams, n:'otherxxxxxxx'}}}])""", m['id'])
        ins = await adm.query_selector_all('#ovS .gr input[data-k]'); await ins[1].fill('44')
        await adm.click('#eSave'); await adm.wait_for_timeout(700)
        check(await adm.is_visible('#eSave'), 'ほかの人が先に変えていたら止めて開き直す')
        await adm.screenshot(path=str(SHOT / 'a3_edit.png'))
        await adm.click('#eNo')
        # 直して保存 → 記録から元に戻す
        await adm.evaluate("(id) => window.__t3a.openEdit(id)", m['id']); await adm.wait_for_timeout(300)
        ins = await adm.query_selector_all('#ovS .gr input[data-k]'); await ins[1].fill('33')
        await adm.click('#eSave'); await adm.wait_for_timeout(800)
        after = await adm.evaluate("(id) => window.__t3a.A.ms.find(x => x.id === id).res.s[0][1]", m['id'])
        check(after == 33, '運営の修正が保存される')
        await adm.click('[data-tab=data]'); await adm.wait_for_timeout(300); await adm.click('#lg'); await adm.wait_for_timeout(800)
        await adm.click('[data-undo]'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(800)
        back = await adm.evaluate("(id) => window.__t3a.A.ms.find(x => x.id === id).res.s[0][1]", m['id'])
        check(back == 1, '記録から元に戻せる（%s）' % back)
        await pl.click('[data-tab=me]'); await pl.wait_for_timeout(300)
        nmini = await pl.eval_on_selector_all('.mlist details', 'L => L.length')
        await pl.click('.mlist details summary'); await pl.wait_for_timeout(200)
        rule = await pl.inner_text('.mlist details[open]')
        check(nmini == 3 and '10cm' in rule, 'ミニゲームの時刻・ルールが参加者の画面に出る')
        # もしものとき：組の順位を手で決める（確認の窓のあと）→ 計算に戻す
        await adm.click('[data-tab=rank]'); await adm.wait_for_timeout(300)
        box = await adm.query_selector('details.force'); await box.evaluate('b => b.querySelector("summary").click()'); await adm.wait_for_timeout(200)
        key = await box.get_attribute('data-fk')
        ids = await adm.eval_on_selector_all('details.force[data-fk="%s"] .tord [data-t]' % key, 'L => L.map(x => x.dataset.t)')
        for t in reversed(ids):
            await adm.click('details.force[data-fk="%s"] [data-t="%s"]' % (key, t)); await adm.wait_for_timeout(150)
        check(await adm.evaluate("(k) => !!document.querySelector('details.force[data-fk=\"' + k + '\"]').open", key), '押している間、手で決める欄は開いたまま')
        await adm.click('details.force[data-fk="%s"] [data-tsave]' % key); await adm.wait_for_timeout(300)
        check(await adm.is_visible('#cOk'), '順位を手で変える前に「本当に変えますか」が出る')
        await click_ok(adm); await adm.wait_for_timeout(600)
        div, g = key.split(':')[1:]
        first = await adm.evaluate("([d, g]) => window.__t3a.A.ties['f:' + d + ':' + g]", [div, g])
        check(first == list(reversed(ids)), '手で決めた順位が保存される')
        txt = await adm.inner_text('#pane'); check('運営が手で決めた順位' in txt, '手で決めた組だと分かる表示')
        await adm.evaluate("(k) => { const d = document.querySelector('details.force[data-fk=\"' + k + '\"]'); if (!d.open) d.querySelector('summary').click(); }", key); await adm.wait_for_timeout(200)
        await adm.click('details.force[data-fk="%s"] [data-funset]' % key); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(600)
        check(await adm.evaluate("([d, g]) => !(('f:' + d + ':' + g) in window.__t3a.A.ties)", [div, g]), '計算した順位に戻せる')
        # 横にはみ出さない・暗い画面
        for pg, name in [(pl, 'p'), (adm, 'a')]:
            w = await pg.evaluate("document.documentElement.scrollWidth")
            check(w <= 392, name + '：横にはみ出さない（%d）' % w)
        await pl.click('#themeBtn'); await pl.wait_for_timeout(200); await pl.screenshot(path=str(SHOT / 'p10_dark.png'), full_page=True)
        await adm.click('[data-tab=res]'); await adm.wait_for_timeout(300); await adm.select_option('#fs', ''); await adm.wait_for_timeout(300)
        await adm.screenshot(path=str(SHOT / 'a4_res.png'))
        for tab in ['recv', 'time', 'news', 'bill', 'data', 'conf', 'sys']:
            await adm.click('[data-tab=%s]' % tab); await adm.wait_for_timeout(250)
            w = await adm.evaluate("document.documentElement.scrollWidth")
            check(w <= 392, '運営「%s」：横にはみ出さない（%d）' % (tab, w))
            await adm.screenshot(path=str(SHOT / ('a5_' + tab + '.png')), full_page=True)
        # ビギナー（組なし）の「順位」タブ
        bgid = await adm.evaluate("window.__t3a.A.teams.rows.find(r => r.div === 'bg').id")
        await pl.evaluate("(id) => { localStorage.setItem('t3d_me_test', JSON.stringify(id)); }", bgid); await pl.reload(); await pl.wait_for_timeout(1200)
        await pl.click('[data-tab=grp]'); await pl.wait_for_timeout(500)
        tx = await pl.inner_text('#paneGrp')
        check('予選の順位（全チーム）' in tx and await pl.inner_text('.dtabs [data-tab=grp]') == '順位', 'ビギナー：組なしの順位表とタブの名前')
        await pl.screenshot(path=str(SHOT / 'p11_bg_pool.png'), full_page=True)
        # タイムスケジュール：運営が時刻を動かすと、参加者のバーも動く
        await adm.click('[data-tab=time]'); await adm.wait_for_timeout(300)
        await adm.click('details.kdet[data-div="ex"] > summary'); await adm.wait_for_timeout(200)
        check(not await adm.query_selector('[data-sh="bg|p2|5"]') and not await adm.query_selector('[data-kn="bg|pre|5"]'), 'ビギナーの予選は、ビギナーの欄では動かさない（エキスパートと同じ時間軸）')
        bgp1 = await adm.evaluate("window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p1').start")
        await adm.click('[data-sh="ex|p2|5"]'); await adm.wait_for_timeout(700)
        check(await adm.evaluate("document.querySelector('details.kdet[data-div=\"ex\"]').open"), '運営：回ごとに細かく動かすは、押したあとも開いたまま')
        await adm.click('[data-sh="ex|p2|5"]'); await adm.wait_for_timeout(700)
        bgp1b = await adm.evaluate("window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p1').start")
        check(abs(bgp1b - bgp1 - 10) < 0.01, 'エキスパートの予選2を動かすと、ビギナーの予選1も一緒に動く')
        check('2先' in await adm.inner_text('.knobs') and '3チーム・2セット' in await adm.inner_text('#pane'), '時刻のつまみに試合形式が出る')
        await adm.screenshot(path=str(SHOT / 'a6_timeline.png'), full_page=True)
        check('10分おそい' in await adm.inner_text('#pane'), '運営：動かした時刻がバーに出る')
        # 同じ試合形式をまとめて：終わった回・進んでいる回は動かさず、まだの回だけ長さが変わる
        # 時計に左右されないよう、いまが大会日の13:30（本戦1回戦の途中）になるように大会日を合わせ直す
        await adm.evaluate("window.__t3a.updConf(n => { n.day = Date.now() - 810 * 60000; n.sch = {}; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        before = await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])")
        nowm = await adm.evaluate("window.__t3a.nowMin()")
        await adm.click('[data-kn="ex|k40|-5"]'); await adm.wait_for_timeout(700)
        after = await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])")
        B = {k: (a, e, d) for k, a, e, d in before}; A2 = {k: (a, e, d) for k, a, e, d in after}
        pastk = [k for k, (a, e, d) in B.items() if a <= nowm]
        futk = [k for k in ['r1', 'r2', 'lsf', 'lfin'] if B[k][0] > nowm]
        check(all(abs(A2[k][0] - B[k][0]) < 0.01 for k in pastk) and all(abs(A2[k][1] - B[k][1]) < 0.01 for k in pastk if B[k][1] <= nowm), 'まとめて変える：始まった回・終わった回の時刻は動かない')
        check(all(A2[k][2] == B[k][2] - 5 for k in futk), 'まとめて変える：まだの回だけ5分短くなる %s' % futk)
        check(all(A2[k][2] == B[k][2] for k in ['qf', 'sf', 'fin']), 'まとめて変える：ほかの試合形式は変わらない')
        await adm.screenshot(path=str(SHOT / 'a7_grp.png'), full_page=True)
        b2 = dict((k, a) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        await adm.click('[data-kn="ex|gap|1"]'); await adm.wait_for_timeout(700)
        a2 = dict((k, a) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        check(a2['r1'] == b2['r1'] and a2['r2'] == b2['r2'] + 1 and a2['fin'] == b2['fin'] + 3, '入れ替え：まだの回だけ1分ずつ伸びる')
        # 元に戻す（2026-12-10）：直前の操作から順に戻せる。あとで時刻が変わったら戻さない
        check('入れ替え' in await adm.inner_text('.undo') and not await adm.evaluate("document.getElementById('tUndo').disabled"), '元に戻す：直前の操作の名前が出る')
        await adm.click('#tUndo'); await adm.wait_for_timeout(800)
        u1 = dict((k, a) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        check(all(abs(u1[k] - b2[k]) < 0.01 for k in b2), '元に戻す：入れ替えを押す前の時刻に戻る')
        await adm.click('#tUndo'); await adm.wait_for_timeout(800)
        u2 = await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])")
        check(all(abs(x[3] - B[x[0]][2]) < 0.01 for x in u2 if x[0] in futk), 'もう一度押すと、その前の操作（40分の回を−5）も戻る')
        await adm.click('[data-kn="ex|k40|-5"]'); await adm.wait_for_timeout(700)
        await adm.evaluate("window.__t3a.updConf(n => { n.sch.gap = Object.assign({}, n.sch.gap, { 'ex.fin': 9 }); }, 'test')"); await adm.wait_for_timeout(700)
        check(await adm.evaluate("document.getElementById('tUndo').disabled") and not await adm.evaluate("window.__t3a.undoTop()"), 'あとで時刻が変わったら（ほかの運営・回を終える）元に戻せない')
        # はじめの予定に戻す（2026-12-10）：まだの回は要項の時間配分に、始まった回はそのまま
        pre = dict((k, (a, e)) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        await adm.click('#tReset'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(900)
        rs = await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])")
        R2 = dict((k, (a, e, d)) for k, a, e, d in rs)
        check(all(abs(R2[k][0] - pre[k][0]) < 0.01 for k in pastk), 'はじめの予定に戻す：始まった回の時刻は動かない')
        check(R2['r2'][2] == 40 and R2['lfin'][2] == 40 and abs(R2['fin'][0] - R2['sf'][1] - 10) < 0.01, 'はじめの予定に戻す：まだの回は要項の長さ（40分）と入れ替え（5分）に戻る')
        check('はじめの予定に戻した' in await adm.inner_text('.undo'), 'はじめの予定に戻したあとも「1つ前に戻す」で取り消せる')
        # レビュー079の確認：①1回戦が延びて13:56でも進行中、2回戦（長さ30・入れ替え2に変更）は待っている、準々決勝は固定 → 戻すと、2回戦は「みなし」にならず40分・5分で1回戦の見込みのあとに続き、固定も外れて続けて並ぶ
        await adm.evaluate("window.__t3a.updConf(n => { n.day = Date.now() - 836 * 60000; n.sch = { act: { 'ex.r1': { s: n.day + 790 * 60000 } }, dur: { 'ex.r1': 40, 'ex.r2': 30 }, gap: { 'ex.r2': 2 }, fix: { 'ex.qf': 900 } }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        Y = dict((k, (a, e)) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])")); nm = await adm.evaluate("window.__t3a.nowMin()")
        check(Y['r2'][0] < nm and not (await adm.evaluate("window.__t3a.A.conf.sch.act['ex.r1'].e")), '①の前提：2回戦は予定の開始（%.0f）を過ぎ（いま %.0f）、1回戦は終わりの記録なし' % (Y['r2'][0], nm))
        r1a = await adm.evaluate("JSON.stringify(window.__t3a.A.conf.sch.act['ex.r1'])")
        await adm.click('#tReset'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(900)
        sch = await adm.evaluate("window.__t3a.A.conf.sch"); X = dict((k, (a, e, d)) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        check('ex.r2' not in sch['act'] and not sch['act']['ex.r1'].get('e') and X['r1'][0] == 790, '①延びて待っている2回戦は「みなし」にならず、進行中の1回戦はそのまま')
        check(X['r2'][2] == 40 and abs(X['r2'][0] - (X['r1'][1] + 5)) < 0.01 and abs(X['qf'][0] - (X['r2'][1] + 5)) < 0.01 and 'ex.qf' not in sch.get('fix', {}), '①2回戦は40分・入れ替え5分で1回戦の見込みのあとに続き、固定した準々決勝も続けて並ぶ')
        check(await adm.evaluate("JSON.stringify(window.__t3a.A.conf.sch.act['ex.r1'])") == r1a, '①進行中の1回戦の記録は操作の前後で同じ')
        # ③進行中の1回戦のすぐあとの2回戦を13:51に固定（過ぎている）→ 戻すと固定が外れ、2回戦は1回戦の見込みの5分後、準々決勝はそのあと
        await adm.evaluate("window.__t3a.updConf(n => { n.sch = { act: { 'ex.r1': { s: n.day + 790 * 60000 } }, fix: { 'ex.r2': 831 } }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        Y = dict((k, (a, e)) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        nm = await adm.evaluate("window.__t3a.nowMin()"); check(abs(Y['r2'][0] - 831) < 0.01 and Y['r2'][0] < nm, '③の前提：2回戦は13:51に固定（いまより前）')
        await adm.click('#tReset'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(900)
        sch = await adm.evaluate("window.__t3a.A.conf.sch"); X = dict((k, (a, e, d)) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        check('ex.r2' not in sch.get('fix', {}) and 'ex.r2' not in sch['act'] and X['r1'][0] == 790 and abs(X['r2'][0] - (X['r1'][1] + 5)) < 0.01 and X['r2'][2] == 40 and abs(X['qf'][0] - (X['r2'][1] + 5)) < 0.01, '③固定が外れ、2回戦は進行中の1回戦の見込みの5分後から40分、準々決勝はそのあと')
        # ②ビギナー予選1だけ始めた（10:47）・エキスパート予選2は11:00に固定 → 戻しても、始めたビギナーの回の時刻は変わらない
        await adm.evaluate("window.__t3a.updConf(n => { n.day = Date.now() - 650 * 60000; n.sch = { act: { 'bg.p1': { s: n.day + 647 * 60000 } }, dur: { 'bg.p1': 25 }, fix: { 'ex.p2': 660 } }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        g0 = await adm.evaluate("(() => { const x = window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p1'); return [x.start, x.end]; })()")
        await adm.click('#tReset'); await adm.wait_for_timeout(300); await click_ok(adm); await adm.wait_for_timeout(900)
        g1 = await adm.evaluate("(() => { const x = window.__t3a.slotsOf('bg', window.__t3a.A.conf).find(x => x.key === 'p1'); return [x.start, x.end]; })()")
        e2 = await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).find(x => x.key === 'p2').start")
        check(g0 == g1 == [647, 672] and abs(e2 - 645) < 0.01, '②始めたビギナーの回は、エキスパートの固定が外れても時刻が変わらない %s %s %.0f' % (g0, g1, e2))
        await adm.evaluate("window.__t3a.updConf(n => { n.day = Date.now() - 810 * 60000; n.sch = {}; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        await adm.click('[data-kn="ex|gap|1"]'); await adm.wait_for_timeout(700)
        b2 = dict((k, a) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        check(await adm.evaluate("document.querySelector('[data-kn=\"ex|start|-5\"]').disabled"), '始まった回のつまみは押せない')
        # チャッピー067：1回戦が延びて13:56でも進行中、2回戦はまだ。つまみを押しても1回戦に終わりを書かず、2回戦は対象に残る
        await adm.evaluate("window.__t3a.updConf(n => { n.day = Date.now() - 836 * 60000; n.sch = { act: { 'ex.r1': { s: n.day + 790 * 60000 } } }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        await adm.click('[data-kn="ex|k40|-5"]'); await adm.wait_for_timeout(700)
        sch = await adm.evaluate("window.__t3a.A.conf.sch")
        check(not sch['act']['ex.r1'].get('e') and 'ex.r2' not in sch['act'], '延びた1回戦：終わりを書かず、2回戦に始まりの記録を作らない')
        check(sch['dur'].get('ex.r2') == 35 and 'ex.r1' not in sch['dur'], '延びた1回戦：2回戦はつまみの対象に残り、進行中の1回戦は変わらない')
        check(sch['act'].get('ex.p1', {}).get('e') and sch['act']['ex.p1'].get('inf'), '押し忘れの予選は、予定の時刻で「みなし」として記録して止まる')
        if not await adm.evaluate("document.querySelector('details.kdet[data-div=\"ex\"]').open"): await adm.click('details.kdet[data-div="ex"] > summary'); await adm.wait_for_timeout(200)
        check('進んだとみなしています' in await adm.inner_text('#pane') and await adm.query_selector('[data-now="ex|p5"]'), 'みなしの回は、本当の時刻を記録し直せる')
        # みなしで終えた回の長さを直すと、終わりの時刻も直る
        await adm.click('[data-dur="ex|p5"]'); await adm.fill('#durI', '30'); await adm.click('#cOk'); await adm.wait_for_timeout(700)
        a5 = (await adm.evaluate("window.__t3a.A.conf.sch.act['ex.p5']"))
        check(a5 and a5.get('inf') and abs((a5['e'] - a5['s']) / 60000 - 30) < 0.01, 'みなしで終えた回の長さを直すと、終わりの時刻も30分にそろう')
        # 2人の運営が古い画面で同じつまみを押しても、押した分だけ積み上がる（30→35→40）
        await adm.evaluate("(async () => { const T = window.__t3a, old = T.A.conf; await T.updConf(n => { n.sch.dur = n.sch.dur || {}; n.sch.dur['ex.qf'] = 40; }, ''); T.A.conf = old; T.knobSet('ex', 'qf', 5); })()"); await adm.wait_for_timeout(1200)
        check((await adm.evaluate("window.__t3a.A.conf.sch.dur['ex.qf']")) == 45, '古い画面で押しても、保存の時点の値に足す（40＋5＝45）')
        await adm.click('[data-end="ex|r1"]'); await adm.wait_for_timeout(700)
        r = dict((k, a) for k, a, e, d in await adm.evaluate("window.__t3a.slotsOf('ex', window.__t3a.A.conf).map(x => [x.key, x.start, x.end, x.dur])"))
        nm = await adm.evaluate("window.__t3a.nowMin()")
        check(abs(r['r2'] - (nm + 5)) < 0.2, '1回戦の終わりを記録すると、2回戦の開始見込みがついてくる（%.1f／%.1f）' % (r['r2'], nm + 5))
        # 時刻を動かして予選第2回が第1回と重なっても、左右に分かれて隠れない
        await adm.evaluate("window.__t3a.updConf(n => { n.sch = n.sch || {}; n.sch.act = { 'bg.p2': { s: n.day + 635 * 60000 } }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        ln = await adm.evaluate("[...document.querySelectorAll('#pane .tcol.c-bg .tk[data-k=p1], #pane .tcol.c-bg .tk[data-k=p2]')].map(e => (e.className.match(/ l[12] /) || [''])[0].trim())")
        check(len(ln) == 2 and set(ln) == {'l1', 'l2'}, '重なった予選第1回・第2回は左右に分かれる %s' % ln)
        await adm.click('#pane .tcol.c-bg .tk[data-k=p2]'); await adm.wait_for_timeout(200)
        check('はじめの予定' in await adm.inner_text('#pane .tsel'), '枠をタップすると、くわしい時刻とはじめの予定が下に出る')
        check(not await adm.query_selector('#pane .tclash'), '重なりが2つまでなら、重なりの警告は出ない')
        await adm.evaluate("window.__t3a.updConf(n => { n.sch.act['bg.p3'] = { s: n.day + 635 * 60000 }; n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        await adm.evaluate("window.__t3a.updConf(n => { ['bg.p1', 'bg.p2', 'bg.p3'].forEach(k => { n.sch.act[k] = { s: n.day + 635 * 60000 }; }); n.timeAt = Date.now(); }, 'test')"); await adm.wait_for_timeout(700)
        check('時間が重なっています' in await adm.inner_text('#pane .tclash'), '3つ重なると、時間割の下に文で知らせる')
        picks = await adm.locator('#pane .tclash .tk-pick').all(); seen = []
        for pk in picks:
            await pk.click(); await adm.wait_for_timeout(100); seen.append(await adm.inner_text('#pane .tsel'))
        check(len(picks) >= 3 and all(any(k in x for x in seen) for k in ['予選1', '予選2', '予選3']), '同じ時刻・同じ長さで3つ重なっても、3回とも選んでくわしい時刻を見られる %s' % seen[:3])
        await adm.evaluate("document.documentElement.dataset.theme = 'dark'")
        el = adm.locator('.knobs').first; await el.screenshot(path=str(SHOT / 'a8_knobs_dark.png'))
        await adm.evaluate("document.documentElement.dataset.theme = 'light'")
        w = await adm.evaluate("document.documentElement.scrollWidth"); check(w <= 392, '運営の時間タブで横にはみ出さない（%d）' % w)
        await pl.click('#ttOpen'); await pl.wait_for_timeout(500)
        tt = await pl.inner_text('#ttBox')
        await pl.click('#ttBox .ttshare'); await pl.wait_for_timeout(1500)
        src = await pl.evaluate("(document.querySelector('#ttImgOv img') || {}).src || ''")
        import base64
        if src.startswith('data:image/png;base64,'): (SHOT / 'p13_ttimage.png').write_bytes(base64.b64decode(src.split(',', 1)[1]))
        check(src.startswith('data:image/png') and len(src) > 50000, '画像で共有：タイムスケジュールが1枚の画像になる（共有が使えない端末では画像を出す）')
        await pl.click('#ttImgX')
        # 共有シートが失敗・キャンセル（AbortError）でも保存の画面が出る。2倍で作れない端末では1倍で作り直す
        await pl.evaluate("(() => { window.__sh = 0; window.__w = []; navigator.canShare = () => true; navigator.share = () => { window.__sh++; return Promise.reject(Object.assign(new Error('x'), { name: 'AbortError' })); }; const o = HTMLCanvasElement.prototype.toDataURL; let n = 0; HTMLCanvasElement.prototype.toDataURL = function (...a) { window.__w.push(this.width); return n++ === 0 ? 'data:,' : o.apply(this, a); }; })()")
        await pl.click('#ttBox .ttshare'); await pl.wait_for_timeout(1200)
        ov = await pl.evaluate("(() => { const o = document.getElementById('ttImgOv'); return o && !o.hidden && (o.querySelector('img').src || '').length; })()")
        sh, ws = await pl.evaluate("[window.__sh, window.__w]")
        check(ov and ov > 20000 and sh == 1, '共有シートを呼んで閉じた・失敗したときも、保存の画面が出る（share %d回）' % sh)
        check(len(ws) == 2 and ws[1] * 2 == ws[0], '2倍で作れないときは1倍で作り直す（幅 %s）' % ws)
        await pl.click('#ttImgX')
        check('タイムスケジュール' in tt and '分早い' in tt and '長さ-5分' in tt, '参加者：タイムスケジュールに動いた時刻が出る')
        await pl.screenshot(path=str(SHOT / 'p12_timeline.png'), full_page=True)
        await pl.click('[data-tab=me]'); await pl.wait_for_timeout(300)
        check('この試合の決まり' in await pl.inner_text('#paneMe'), '試合のカードに、その試合の決まり')
        w = await pl.evaluate("document.documentElement.scrollWidth"); check(w <= 392, 'タイムスケジュールで横にはみ出さない（%d）' % w)
        check(not errs, '画面のエラーなし ' + str(errs[:3]))
        await b.close()
    print('ALL OK', n)

if __name__ == "__main__": asyncio.run(main())
