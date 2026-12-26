"""トリケラスリー：個人チームのPINの案内と、代理登録の案内メール。python3 test/guide.py"""
import asyncio, sys, pathlib, urllib.parse
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from day import open_all, serve, ent, click_ok, BASE, check, SHOT
from playwright.async_api import async_playwright
import day as T
AU = lambda m, p: "sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'%s',verified:true,uid:'%s',provider:'%s'}))" % (m, m, p)
OWN = AU('owner@example.com', 'google.com')
def parse(h):
    a, q = h[len('mailto:'):].split('?', 1); d = dict(x.split('=', 1) for x in q.split('&')); return a, {k: urllib.parse.unquote(v) for k, v in d.items()}
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844}); errs = []
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__FAKE_DELAY=2; window.__AUTO_WAIT=200;")
        adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append('adm ' + str(e)))
        await adm.goto(BASE + 'taikai/admin/?fake=1&box=test'); await adm.evaluate("localStorage.clear(); " + OWN); await adm.reload(); await adm.wait_for_timeout(1000)
        E = [ent(i, 'ex', 'team') for i in range(1, 13)] + [ent(i, 'bg', 'team') for i in range(21, 31)] + [ent(i, 'ex', 'solo') for i in range(40, 47)]
        await adm.evaluate("""async (E) => { const B = window.__t3a.B; const w = [{op:'set', path:'t3staff/list', data:{emails:[], owner:'owner@example.com'}}, {op:'set', path:'t3/test/sec/oc', data:{url:'https://line.me/ti/g2/abc'}}, {op:'set', path:'t3/test/conf/entry', data:{openAt:1, closeAt:0, stopped:false}}]; E.forEach(([k,d]) => { w.push({op:'set', path:'t3/test/ent/'+k, data:d}); w.push({op:'set', path:'t3/test/mail/'+d.mail, data:{key:k, at:1}}); w.push({op:'set', path:'t3/test/pub/'+k, data:{no:d.no, div:d.div, kind:d.kind, status:'ok', wno:0, name:d.name||'', at:1}}); });
          for (const p of ['ex_team','ex_solo','bg_team','bg_solo']) w.push({op:'set', path:'t3/test/pools/'+p, data:{cap:p === 'bg_solo' ? 1 : 40, localCap:27, seq:50, conf:p === 'bg_solo' ? 1 : 12, wait:0, wseq:0, last:'', q:[]}}); await B.batch(w); }""", E)
        S = [k for k, d in E if d['kind'] == 'solo']
        await adm.reload(); await adm.wait_for_timeout(900); await adm.click('#setupBtn'); await adm.wait_for_timeout(400)
        # 組む前の本人の画面
        me = await ctx.new_page(); me.on('pageerror', lambda e: errs.append('me ' + str(e)))
        await me.goto(BASE + '?fake=1&box=test'); await me.evaluate(AU('p40@example.com', 'emailLink')); await me.goto(BASE + '?fake=1&box=test#check'); await me.reload(); await me.wait_for_timeout(1500)
        t = await me.inner_text('#check'); check('チームが決まると' in t and '100040' not in t, '個人：組む前は、使えない番号を出さない')
        # 組む
        await adm.click('[data-tab=prep]'); await adm.wait_for_timeout(400)
        for k in S[:3]: await adm.check('[data-solo="%s"]' % k)
        await adm.click('[data-mk=ex]'); await adm.wait_for_timeout(600)
        team = (await adm.evaluate("window.__t3a.A.solo.teams"))[0]; pin = team['pin']
        check('案内まだ' in await adm.inner_text('#pane') and '1つあります' in await adm.inner_text('#pane'), '組むと「案内まだ」が出る')
        check(await adm.evaluate("document.documentElement.scrollWidth <= innerWidth"), '準備が横にはみ出さない')
        await adm.locator('[data-sml]').scroll_into_view_if_needed(); await adm.screenshot(path=str(SHOT / 'g1_prep.png'))
        await adm.click('[data-sml]'); await adm.wait_for_timeout(200); a, d = parse(await adm.get_attribute('#mOpen', 'href'))
        check(a == '' and d['bcc'].split(',') == ['p40@example.com', 'p41@example.com', 'p42@example.com'], '宛先は3人、BCC')
        check(pin in d['body'] and '個人チーム1' in d['subject'] and '代表41' in d['body'] and '/torikera3/?box=test#check' in d['body'] and '100040' not in d['body'], '本文にチームのPIN・名前・確認のページ')
        await adm.screenshot(path=str(SHOT / 'g2_mail.png')); await adm.click('#mSent'); await adm.wait_for_timeout(600)
        check(await adm.is_hidden('#ov') and '案内済み' in await adm.inner_text('#pane') and '案内がまだ' not in await adm.inner_text('#pane'), '送ったら案内済み')
        await me.reload(); await me.wait_for_timeout(1500); t = await me.inner_text('#check'); check(pin in t and '個人チーム1' in t and '代表42' in t and '100040' not in t, '本人の確認の画面に、チームのPIN')
        await me.locator('.rcpt').scroll_into_view_if_needed(); await me.screenshot(path=str(SHOT / 'g3_me.png'))
        # 名前を変える → 案内まだに戻り、本人の画面も変わる
        await adm.click('[data-srn]'); await adm.fill('#snI', 'トリオ'); await adm.click('#cOk'); await adm.wait_for_timeout(600)
        e = await adm.evaluate("(k) => window.__t3a.B.get('t3/test/ent/' + k)", S[0]); check(e['team']['name'] == 'トリオ' and e['team']['pin'] == pin and '案内まだ' in await adm.inner_text('#pane'), '名前を変えると、本人の側も変わり、案内まだに戻る')
        G = lambda pg, k: pg.evaluate("(k) => window.__t3a.B.get('t3/test/ent/' + k)", k)
        # 案内の窓を開いている間に、ほかの運営がアドレスを直す → 開けない・済みにならない
        await adm.click('[data-sml]'); await adm.wait_for_timeout(200)
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{mail:'new41@example.com'}}])", S[1]); await adm.wait_for_timeout(400)
        await adm.click('#mOpen'); await adm.wait_for_timeout(200); check(await adm.is_hidden('#ov') and '変わりました' in await adm.inner_text('#toast'), '窓を開いている間にアドレスが変わったら、前の宛先では開けない')
        await adm.click('[data-sml]'); await adm.wait_for_timeout(200); a, d = parse(await adm.get_attribute('#mOpen', 'href')); check('new41@example.com' in d['bcc'], '開き直すと新しい宛先'); await adm.click('#mSent'); await adm.wait_for_timeout(500); check('案内がまだ' not in await adm.inner_text('#pane'), '案内済み')
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{mail:'p41@example.com'}}])", S[1]); await adm.wait_for_timeout(400); check('案内がまだ' in await adm.inner_text('#pane'), '案内のあとにアドレスを直すと、案内まだに戻る')
        # 前の版で組んだチーム（本人の側に写しがない）・名前の直し → 自動でそろう
        await adm.evaluate("async (L) => { await window.__t3a.B.batch(L.map(k => ({op:'update', path:'t3/test/ent/'+k, data:{team:null}}))); }", S[:3]); await adm.wait_for_timeout(900)
        e = await G(adm, S[2]); check(e['team'] and e['team']['pin'] == pin, '前の版で組んだチームも、本人の側にPINが自動で入る'); await adm.wait_for_timeout(5000)
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{rep:'なおした名前'}}])", S[1]); await adm.wait_for_timeout(900); check('なおした名前' in (await G(adm, S[0]))['team']['mem'], '名前を直すと、ほかの2人の画面もそろう')
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{rep:'代表41'}}])", S[1]); await adm.wait_for_timeout(5200)
        # 1人が取り消し（エントリーの運営画面から）→ 本人の側から消え、残りの人の一覧からも消え、案内は組み直しを促す
        ec = await ctx.new_page(); ec.on('pageerror', lambda e: errs.append('ec ' + str(e))); await ec.goto(BASE + 'admin/?fake=1&box=test'); await ec.evaluate(OWN); await ec.reload(); await ec.wait_for_timeout(1500)
        await open_all(ec); await ec.locator('[data-guide="%s"]' % S[0]).click(); await ec.wait_for_timeout(500); check(pin in await ec.inner_text('.mbody'), 'エントリー側の案内メールにチームのPIN')
        await adm.evaluate("window.__t3a.A.soloBusy = true"); await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{status:'cancel'}}])", S[2]); await ec.wait_for_timeout(500)
        check((await G(adm, S[0]))['team']['pin'] == pin, '（写しはまだ前のまま）'); await ec.click('#mSent'); await ec.wait_for_timeout(400); check(await ec.is_hidden('#ov') and not (await G(adm, S[0])).get('contacted'), '窓を開いている間にチームの別の人が取り消したら、前のPINの案内はできない')
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{status:'ok'}}])", S[2]); await ec.wait_for_timeout(400)
        await open_all(ec); await ec.locator('[data-guide="%s"]' % S[0]).click(); await ec.wait_for_timeout(500); await ec.click('#mSent'); await ec.wait_for_timeout(500); check((await G(adm, S[0])).get('contacted') is True, '変わっていなければ、連絡済みにできる'); await adm.evaluate("window.__t3a.A.soloBusy = false")
        await ec.evaluate("(k) => window.__t3.cancelEnt(k)", S[2]); await ec.wait_for_timeout(900); await adm.wait_for_timeout(600)
        check((await G(adm, S[2]))['team'] is None and (await G(adm, S[0]))['team'] is None, '1人が取り消すと、取り消した人からも残りの人からも、前のPINが消える')
        await open_all(ec); await ec.locator('[data-guide="%s"]' % S[0]).click(); await ec.wait_for_timeout(500); a, d = parse(await ec.get_attribute('#mOpen', 'href')); check(pin not in d['body'] and 'チームは運営が3人ずつ' in d['body'], 'エントリー側の案内メールにも、前のPINを書かない')
        # 窓を開いたまま一覧から消えたら（照合できない）開けない
        await ec.evaluate("window.__t3.A.ents = window.__t3.A.ents.filter(x => x.key !== '%s')" % S[0]); await ec.click('#mOpen'); await ec.wait_for_timeout(200); check(await ec.is_hidden('#ov'), '照合できないときは開かせない')
        # 古い画面からの「連絡済み」
        await ec.evaluate("(k) => { const c = document.querySelector('[data-contact=\"' + k + '\"]'); c.dataset.seen = 'ok old@example.com'; c.click(); }", S[1]); await ec.wait_for_timeout(500); check(not (await G(adm, S[1])).get('contacted') and '変えています' in await ec.inner_text('#toast'), '前のアドレスを見ていた画面からは、連絡済みにできない')
        await ec.evaluate("window.__t3.B.get('t3/test/ent/x')"); await ec.close()
        await adm.click('[data-sml]'); await adm.wait_for_timeout(200); check(await adm.is_hidden('#ov') and '組み直して' in await adm.inner_text('#toast'), '取り消した人がいるチームは、組み直してから案内')
        await adm.evaluate("([k, d]) => window.__t3a.B.batch([{op:'set', path:'t3/test/ent/'+k, data:d}, {op:'update', path:'t3/test/pub/'+k, data:{status:'ok'}}])", [S[2], dict(E)[S[2]]]); await adm.wait_for_timeout(5500)
        # ばらす → 本人の画面から消える。残りを抽選（まだの7人 → 2チーム）
        await adm.click('[data-sdel]'); await adm.wait_for_timeout(600); check((await adm.evaluate("(k) => window.__t3a.B.get('t3/test/ent/' + k)", S[0]))['team'] is None, 'ばらすと、本人の側からも消える')
        await adm.click('[data-rand=ex]'); await adm.wait_for_timeout(200); await click_ok(adm)
        ts = await adm.evaluate("window.__t3a.A.solo.teams"); ok = len(ts) == 2
        for x in ts:
            for k in x['members']: ok = ok and (await adm.evaluate("(k) => window.__t3a.B.get('t3/test/ent/' + k)", k))['team']['pin'] == x['pin']
        check(ok, '抽選で組んでも、全員にチームのPINが入る')
        # 公開 → 結果入力の照合に使う番号と、本人に案内した番号が同じ
        await adm.click('#draw'); await adm.wait_for_timeout(300); t = await adm.inner_text('#ovS'); check('チームに入っていない個人が1人' in t and '試合に出られません' in t, '余った個人がいるまま組み合わせを作ろうとすると、名前を出して止める')
        await click_ok(adm); await adm.click('#pubDraft'); await adm.wait_for_timeout(200); check('チームに入っていない個人' in await adm.inner_text('#ovS'), '公開の前にも知らせる'); await click_ok(adm); await adm.wait_for_timeout(1000)
        t = await adm.inner_text('#statusBox'); check('エントリーが変わっています' not in t and 'チームに入っていない個人が1人' in t, '公開のあとも、チームに入っていない参加確定の個人を名前つきで知らせる')
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{status:'cancel', cancelAt: Date.parse('2027-03-25T12:00:00+09:00')}}])", E[0][0]); await adm.wait_for_timeout(500)
        t = await adm.inner_text('#statusBox'); check('エントリーが変わっています' in t and '恐竜チーム1' in t, '公開のあとの取り消し：運営画面のいちばん上で知らせる'); await adm.screenshot(path=str(SHOT / 'h1_drift.png'))
        await adm.evaluate("(k) => window.__t3a.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{status:'ok'}}])", E[0][0]); await adm.wait_for_timeout(400)
        # 受付：個人の名前で探せて、3人の名前と PIN が見える
        z = next(e for k_, e in E if k_ == ts[1]['members'][2])['rep']; await adm.click('[data-tab=recv]'); await adm.wait_for_timeout(300); await adm.fill('#rq', z); await adm.wait_for_timeout(600)
        check(await adm.locator('#pane .rx').count() == 1 and ts[1]['name'] in await adm.inner_text('#pane .rx') and z in await adm.inner_text('#pane .rx'), '受付：個人の名前で、入っているチームが見つかる')
        await adm.click('[data-rp]'); check(ts[1]['pin'] in await adm.inner_text('#pane .rx'), '受付でPINを確かめられる'); check(await adm.evaluate("document.documentElement.scrollWidth <= innerWidth"), '受付が横にはみ出さない'); await adm.locator('#pane .rx').scroll_into_view_if_needed(); await adm.screenshot(path=str(SHOT / 'h2_recv.png')); await adm.fill('#rq', ''); await adm.wait_for_timeout(400)
        f = await adm.evaluate("[{wno:3}, {wno:3, upAt:5}, {wno:0}].map(o => window.__t3a.cancelFee(Object.assign({ status:'cancel', kind:'team', cancelAt: Date.parse('2027-03-25T12:00:00+09:00') }, o)))"); check(f == [0, 3000, 3000], 'キャンセル料：待ちのまま取り消した人は0円、繰り上がった人と確定の人は対象 %s' % f)
        check(all([(await adm.evaluate("(k) => window.__t3a.B.get('t3/test/dsec/' + k)", x['id']))['pin'] == x['pin'] for x in ts]), '案内したPINと、結果入力で照合するPINが同じ')
        # 個人チームの本人が、確認の画面で見たPINで結果を入れる（はじめから終わりまで）
        x = ts[0]; k = x['members'][0]; em = dict(E)[k]['mail']
        await me.evaluate(AU(em, 'emailLink')); await me.reload(); await me.wait_for_timeout(1500); shown = (await me.inner_text('#check .pin')).strip(); check(shown == x['pin'], '本人に見えるPINがチームのPIN')
        await adm.evaluate("async () => { const B = window.__t3a.B, m = {}; window.__t3a.A.teams.rows.forEach(r => { m[r.id] = Date.now() - 86400e3; }); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:{t:m}}]); }")
        await adm.evaluate("window.__t3a.updConf(n => { n.phase = 'live'; n.day = Date.now() - 620*60000; }, '')"); await adm.wait_for_timeout(600)
        pl = await ctx.new_page(); pl.on('pageerror', lambda e: errs.append('pl ' + str(e))); await pl.goto(BASE + 'taikai/?fake=1&box=test'); await pl.wait_for_timeout(900)
        await pl.click('.pk[data-id="%s"]' % x['id']); await pl.wait_for_timeout(500); await pl.locator('[data-in]:visible').first.click(); await pl.wait_for_timeout(300)
        async def put(p):
            await pl.fill('#pinI', p); await pl.click('#pinOk'); await pl.wait_for_timeout(200)
            mine = await pl.evaluate("(me) => window.__t3d.D.modal.base.teams[0] === me", x['id'])
            for i, q in enumerate(await pl.query_selector_all('#ovS input[data-k]')): await q.fill(str(([50, 20, 50, 30] if mine else [20, 50, 30, 50])[i]))
            await pl.click('#gOk'); await pl.wait_for_timeout(200); await pl.click('#send'); await pl.wait_for_timeout(1500); return await pl.inner_text('#ovS')
        check('PINが違います' in await put(dict(E)[k]['pin']), '申し込みのときの番号では入らない（直す前の画面に出ていた番号）')
        check('登録完了' in await put(shown), '本人の確認の画面に出たPINで、結果を登録できる')
        # 参加者は team を書けない
        w = await me.evaluate("(k) => window.__t3.B.batch([{op:'update', path:'t3/test/ent/'+k, data:{team:{pin:'1'}}}]).then(() => 'ok', e => e.code)", k); check(w == 'permission-denied', '本人でもチームは書き換えられない')
        # ---- 代理登録
        ea = await ctx.new_page(); ea.on('pageerror', lambda e: errs.append('ent ' + str(e))); await ea.goto(BASE + 'admin/?fake=1&box=test'); await ea.evaluate(OWN); await ea.reload(); await ea.wait_for_timeout(1500)
        async def add(**f):
            await ea.click('[data-tab=add]'); await ea.select_option('#af [name=kind]', f.pop('kind')); await ea.select_option('#af [name=div]', f.pop('div'))
            for n, v in f.items(): await ea.fill('#af [name=%s]' % n, v)
            await ea.click('#af [type=submit]'); await ea.wait_for_timeout(200); await ea.click('#amOk'); await ea.wait_for_timeout(1000)
        LK = "localStorage.getItem('t3_fake_link')"; N = "window.__t3.A.ents.length"; n0 = await ea.evaluate(N); await ea.evaluate("localStorage.removeItem('t3_fake_link')")
        await ea.click('[data-tab=add]'); await ea.select_option('#af [name=kind]', 'solo')
        for n_, v_ in dict(rep='<b>まる', phone='1', mail='Typo@example.com', oc='ま').items(): await ea.fill('#af [name=%s]' % n_, v_)
        await ea.click('#af [type=submit]'); await ea.wait_for_timeout(400); t = await ea.inner_text('#ovIn'); check('typo@example.com' in t and '<b>まる' in t and await ea.evaluate(LK) is None and await ea.evaluate(N) == n0, '代理登録：宛先を見せて聞くまで、登録も送信もしない'); await ea.screenshot(path=str(SHOT / 'a1_ask.png'))
        await ea.click('#amNo'); await ea.wait_for_timeout(500); check(await ea.is_hidden('#ov') and await ea.input_value('#af [name=mail]') == 'Typo@example.com' and await ea.is_enabled('#af [type=submit]') and await ea.evaluate(LK) is None and await ea.evaluate(N) == n0, '戻ると、入力はそのまま。登録も送信もしていない')
        # 通信を待っている間：次の人を入れられない。失敗したら入力が残る
        await ea.evaluate("(() => { const B = window.__t3.B, f = B.tx; B.tx = () => new Promise((r, j) => setTimeout(() => j(Object.assign(new Error('x'), {code:'permission-denied'})), 700)); window.__tx = () => { B.tx = f; }; })()")
        await ea.click('#af [type=submit]'); await ea.wait_for_timeout(150); await ea.click('#amOk'); await ea.wait_for_timeout(200); check(await ea.evaluate("document.getElementById('af').inert") and '登録しています' in await ea.inner_text('#af [type=submit]'), '登録を待っている間は入力できない')
        await ea.wait_for_function("!document.getElementById('af').inert", timeout=20000); check(await ea.input_value('#af [name=mail]') == 'Typo@example.com' and await ea.is_enabled('#af [type=submit]') and await ea.evaluate(LK) is None, '失敗したら入力が残り、メールは送らない'); await ea.evaluate("window.__tx()")
        await add(kind='team', div='ex', name='ロッホ&ノース', kana='ろっほ', m1='あ', m2='い', m3='う', rep='あ', phone='090', mail='Roch@example.com', oc='あ（ロッホ）')
        t = await ea.inner_text('#ovIn'); lk = await ea.evaluate("JSON.parse(localStorage.getItem('t3_fake_link'))")
        check('登録しました' in t and 'E51' in t and '自動で送りました' in t and lk['email'] == 'roch@example.com', '代理登録：確認のメールを自動で送る')
        check('/torikera3/?box=test' in lk['url'] and '/admin' not in lk['url'] and '#check' in lk['url'], '本人が開くのは、運営でなくエントリーのページ ' + lk['url'])
        await ea.screenshot(path=str(SHOT / 'g4_added.png')); await ea.click('#addGuide'); await ea.wait_for_timeout(500)
        a, d = parse(await ea.get_attribute('#mOpen', 'href')); en = await ea.evaluate("window.__t3.A.ents.find(x => x.mail === 'roch@example.com')")
        check(urllib.parse.unquote(a) == 'roch@example.com' and en['pin'] in d['body'] and 'E51' in d['subject'] and 'ロッホ&ノース' in d['body'] and 'line.me' in d['body'] and 'youkou-ex.html' in d['body'], '案内メールに受付番号・PIN・オープンチャット・要項'); print(d['body'].replace('\r', ''))
        await ea.screenshot(path=str(SHOT / 'g5_guide.png')); check(await ea.evaluate("document.querySelector('#ovIn').scrollWidth <= document.querySelector('#ovIn').clientWidth"), '窓が横にはみ出さない')
        await ea.click('#mSent'); await ea.wait_for_timeout(500); check(await ea.evaluate("window.__t3.A.ents.find(x => x.mail === 'roch@example.com').contacted") is True, '送ったら連絡済み')
        # 本人が別のスマホでリンクを開く
        await me.evaluate("sessionStorage.removeItem('t3_fake_auth')"); await me.goto(lk['url'].replace('?box', '?fake=1&box')); await me.wait_for_timeout(1200); await me.fill('#lf [name=lm]', 'roch@example.com'); await me.click('#lf [type=submit]'); await me.wait_for_timeout(1200)
        t = await me.inner_text('#check'); check(en['pin'] in t and 'ロッホ&ノース' in t, '本人が別のスマホで開いて、内容とPINを見られる')
        # メールアドレスの直し：番号・PIN・順番はそのまま、新しいアドレスへ送り、前のアドレスはまた使える
        await ea.evaluate("window.__t3.B.batch([{op:'set', path:'t3/test/mail/p2@example.com', data:{key:'a1', keys:['a1','a2','a3','a4','a5','a6','a7','a8'], at:1}}])"); await ea.click('[data-tab=list]'); await open_all(ea); await ea.locator('[data-edit="%s"]' % en['key']).click(); await ea.fill('#edf [name=mail]', 'p2@example.com'); await ea.click('#ovOk'); await ea.wait_for_timeout(150); await ea.click('#amOk'); await ea.wait_for_timeout(500); check('8件の申し込みがあります' in await ea.inner_text('#toast'), '8件あるアドレスには直せない')
        await ea.fill('#edf [name=mail]', 'Loch2@example.com'); await ea.fill('#edf [name=name]', 'ロッホ改'); await ea.click('#ovOk'); await ea.wait_for_timeout(200); t = await ea.inner_text('#ovIn'); check('loch2@example.com' in t and 'roch@example.com' in t and not await ea.is_visible('#edf'), 'アドレスの直し：前と新しいアドレスを見せて聞く'); await ea.screenshot(path=str(SHOT / 'a2_ask.png'))
        await ea.click('#amNo'); await ea.wait_for_timeout(400); check(await ea.is_visible('#edf') and await ea.input_value('#edf [name=name]') == 'ロッホ改' and (await ea.evaluate("(k) => window.__t3.B.get('t3/test/ent/' + k)", en['key']))['mail'] == 'roch@example.com', '戻ると直す画面のまま。保存も送信もしていない')
        await ea.evaluate("(() => { const B = window.__t3.B, f = B.tx; B.tx = (g) => new Promise((r) => setTimeout(r, 600)).then(() => { B.tx = f; return f.call(B, g); }); })()")
        await ea.click('#ovOk'); await ea.wait_for_timeout(200); await ea.click('#amOk'); await ea.wait_for_timeout(200); check(await ea.is_disabled('#ovNo') and await ea.is_disabled('#ovOk'), '保存を待っている間は「やめる」も押せない'); await ea.wait_for_timeout(1500); t = await ea.inner_text('#ovIn'); lk = await ea.evaluate("JSON.parse(localStorage.getItem('t3_fake_link'))")
        e2 = await ea.evaluate("(k) => window.__t3.B.get('t3/test/ent/' + k)", en['key']); m1, m2 = await ea.evaluate("async () => [await window.__t3.B.get('t3/test/mail/roch@example.com'), await window.__t3.B.get('t3/test/mail/loch2@example.com')]")
        check('メールアドレスを直しました' in t and lk['email'] == 'loch2@example.com' and e2['mail'] == 'loch2@example.com' and e2['pin'] == en['pin'] and e2['no'] == en['no'] and not m1 and m2['key'] == en['key'], 'アドレスを直すと、新しいほうへ確認のメール。番号とPINはそのまま'); check(e2['contacted'] is True and e2['name'] == 'ロッホ改' and e2['nameKey'] == 'ロッホ改', 'チーム名も一緒に直せる。新しいアドレスへ自動メールが出たので連絡済み'); await ea.click('#ovNo')
        await me.evaluate("sessionStorage.removeItem('t3_fake_auth')"); await me.goto(BASE + '?fake=1&box=test'); await me.wait_for_timeout(1000); await me.fill('#cf [name=cm]', 'p46@example.com'); await me.click('#cf [type=submit]'); await me.wait_for_timeout(800); t = await me.inner_text('#check .msg'); check('いまの状態' in t and 'PIN' not in t and 'オープンチャット' not in t, '確認のメールの送り直し：出ないかもしれないPINやオープンチャットを約束しない')
        await open_all(ea); await ea.locator('[data-edit="%s"]' % en['key']).click(); await ea.fill('#edf [name=phone]', '0901'); await ea.click('#ovOk'); await ea.wait_for_timeout(500); check(await ea.is_hidden('#ov') and (await ea.evaluate("(k) => window.__t3.B.get('t3/test/ent/' + k)", en['key']))['phone'] == '0901', 'アドレスを変えていないときは、聞かずに保存（メールは送らない）')
        # キャンセル待ち・個人・送信の失敗
        await ea.evaluate("window.__t3.B.sendLink = async () => { throw new Error('x'); }; 0")
        await add(kind='solo', div='bg', rep='そろ', phone='1', mail='solo@example.com', oc='そろ'); t = await ea.inner_text('#ovIn'); check('保存はできています' in t and 'キャンセル待ち' in t, 'メールが失敗しても、登録は済んだと分かる')
        await ea.click('#addGuide'); await ea.wait_for_timeout(500); a, d = parse(await ea.get_attribute('#mOpen', 'href')); check('キャンセル待ち' in d['subject'] and 'line.me' not in d['body'] and 'PIN' not in d['body'], '待ちの案内に、PINとオープンチャットを出さない'); await ea.click('#mNo')
        await ea.click('[data-tab=list]'); await ea.wait_for_timeout(300); check(await ea.evaluate("document.documentElement.scrollWidth <= innerWidth"), '一覧が横にはみ出さない'); await ea.screenshot(path=str(SHOT / 'g6_list.png'))
        await ea.evaluate("document.documentElement.dataset.theme='dark'"); await open_all(ea); await ea.locator('[data-guide]').first.click(); await ea.wait_for_timeout(400); await ea.screenshot(path=str(SHOT / 'g7_dark.png'))
        check(not errs, 'エラーなし ' + str(errs[:2])); await b.close()
    print('ALL OK', T.n)
if __name__ == '__main__': asyncio.run(main())
