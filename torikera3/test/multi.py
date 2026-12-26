"""トリケラスリー：同じメールアドレスで2件以上、連絡済み（自動メール）。python3 test/multi.py（先に python3 -m http.server 8765）"""
import asyncio
from playwright.async_api import async_playwright
U = 'http://localhost:8765/?fake=1&box=test'; AD = 'http://localhost:8765/admin/?fake=1&box=test'
OWN = "sessionStorage.setItem('t3_fake_auth',JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))"
SEED = """async()=>{const B=await __t3.ready();const w=[{op:'set',path:'t3staff/list',data:{emails:[],owner:'owner@example.com'}},{op:'set',path:'t3/test/sec/oc',data:{url:'https://line.me/ti/g2/abc'}},{op:'set',path:'t3/test/conf/entry',data:{openAt:1,closeAt:0,stopped:false}}];for(const p of ['ex_team','ex_solo','bg_team','bg_solo'])w.push({op:'set',path:'t3/test/pools/'+p,data:{cap:20,localCap:10,seq:0,conf:0,wait:0,wseq:0,last:'',q:[]}});await B.batch(w);sessionStorage.removeItem('t3_fake_auth')}"""
n = [0, 0]
def ck(ok, t): n[0 if ok else 1] += 1; print(('OK ' if ok else 'NG ') + t)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); c = await b.new_context(viewport={'width': 390, 'height': 664}, has_touch=True, is_mobile=True, device_scale_factor=2); await c.add_init_script("window.__FAKE_DELAY=5"); p = await c.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        ev = p.evaluate
        async def load(u=U): await p.goto('about:blank'); await p.goto(u); await p.wait_for_timeout(1300)
        async def fill(name, mail='one@example.com', kind='team'):
            await p.tap('.pick:has([value=%s])' % kind); await p.tap('.pick.ex')
            d = dict(rep=name, oc=name, phone='09012345678')
            if kind == 'team': d.update(name=name, kana='て', m1='a', m2='b', m3='c')
            for k, v in d.items(): await p.fill(f'#ef [name={k}]', v)
            if mail: await p.fill('#ef [name=mail]', mail); await p.fill('#ef [name=mail2]', mail)
            for k in ('local', 'cxok', 'agree'): await p.check(f'[name={k}]')
            await p.tap('#sendBtn'); await p.wait_for_timeout(900)
        M = lambda m: ev("(m)=>__t3.B.get('t3/test/mail/'+m)", m)
        await load(); await ev(OWN); await load(); await ev(SEED); await load(); await p.tap('#openForm')
        await fill('いち'); ck('E1' in await p.inner_text('#doneBox'), '1件目'); k1 = (await M('one@example.com'))['key']
        pin = await ev("(k)=>JSON.parse(localStorage.t3_fake||'{}').docs?.['t3/test/ent/'+k]?.pin", k1) or await ev("(k)=>{for(const v of Object.values(localStorage)){try{const d=JSON.parse(v).docs;if(d)return d['t3/test/ent/'+k].pin}catch(e){}}}", k1)
        ck(pin and await p.inner_text('#doneBox .pin') == pin, '完了の画面に、保存されたものと同じPIN'); await p.locator('#doneBox').screenshot(path='/tmp/w/p1.png')
        ck(pin not in await ev("localStorage.getItem('t3_done_test')") and await ev("localStorage.getItem('t3_pending_test')") is None, 'PINは端末に残さない')
        await load(); ck(await p.locator('#doneBox .pin').count() == 0 and 'E1' in await p.inner_text('#doneBox'), '開き直すとPINは出ない'); await ev("localStorage.removeItem('t3_done_test')"); await load(); await p.tap('#openForm')
        await ev("window.__FAKE_DROP_REPLY=true"); await fill('とぎれ', 'cut@example.com'); await p.wait_for_timeout(300)
        if await p.locator('#resend').count(): await p.tap('#resend'); await p.wait_for_timeout(900)
        kc = (await M('cut@example.com'))['key']; pc = await ev("(k)=>{for(const v of Object.values(localStorage)){try{const d=JSON.parse(v).docs;if(d)return d['t3/test/ent/'+k].pin}catch(e){}}}", kc)
        ck(await p.inner_text('#doneBox .pin') == pc, '返事が途切れて確かめ直しても、同じPIN')
        await ev("__t3.E.last={phone:'09012345678',mail:'one@example.com'}"); await p.tap('#again'); await p.wait_for_timeout(300)
        ck(await ev("ef.elements.mail.value+ef.elements.mail2.value+ef.elements.phone.value") == 'one@example.comone@example.com09012345678' and await p.input_value('[name=name]') == '', '続けて2件目：電話とメールは入ったまま、チームは空')
        ck(not await ev("Object.entries(localStorage).some(([k,v])=>k!=='t3_fake'&&!/fake/.test(k)&&k!=='t3_linkmail'&&(v.includes('one@')||v.includes('0901')))"), '端末には残さない')
        await fill('に', None); ck('E3' in await p.inner_text('#doneBox'), '同じメールで2件目（聞き直さない）'); m = await M('one@example.com'); ck(m['key'] == k1 and len(m['keys']) == 2, '1件目の記録はそのまま')
        await ev("localStorage.removeItem('t3_done_test')"); await load(); await p.tap('#openForm'); await fill('さん', kind='solo')
        ck('別の' in await p.inner_text('#sendBox') and await p.is_visible('#againYes'), '後日：別の申し込みかを確かめる'); await p.screenshot(path='/tmp/w/m1.png')
        await p.tap('#againNo'); ck(await p.is_hidden('#sendBox') and len((await M('one@example.com'))['keys']) == 2, '送らない')
        await p.tap('#sendBtn'); await p.wait_for_timeout(600); await p.tap('#againYes'); await p.wait_for_timeout(900); ck('ES1' in await p.inner_text('#doneBox') and len((await M('one@example.com'))['keys']) == 3, '別の申し込みとして3件目'); ck(await p.locator('#doneBox .pin').count() == 0, '個人にはPINを出さない')
        # 確認の画面
        await ev("sessionStorage.setItem('t3_fake_auth',JSON.stringify({email:'one@example.com',verified:true,uid:'1',provider:'emailLink'}))"); await load(); t = await p.inner_text('#check')
        ck('3件' in t and all(x in t for x in ('E1', 'E3', 'ES1', '「いち」「に」「さん」')) and t.count('オープンチャットに入る') == 1, '申し込みの確認に3件とも出る'); await p.locator('#check').screenshot(path='/tmp/w/m2.png')
        await ev("localStorage.removeItem('t3_done_test')"); await load(); await p.tap('#openForm'); ck(await ev("ef.elements.mail.readOnly&&ef.elements.mail.value==='one@example.com'"), '確認済みの端末：同じアドレスが入ったまま')
        await fill('よん', None); await p.tap('#againYes'); await p.wait_for_timeout(900); ck('E4' in await p.inner_text('#doneBox'), '確認済みのまま4件目')
        await p.tap('#again'); await p.wait_for_timeout(300); ck(await ev("ef.elements.mail.value") == 'one@example.com', '消えて入力できなくならない')
        # 運営：連絡済み・取り消し
        a = await c.new_page(); a.on('pageerror', lambda e: errs.append('adm ' + str(e))); await a.goto(AD); await a.evaluate(OWN); await a.reload(); await a.wait_for_timeout(1800)
        ck(await a.evaluate("[...document.querySelectorAll('[data-contact]')].length===5&&[...document.querySelectorAll('[data-contact]')].every(x=>x.checked)&&!document.querySelector('.tag.nc')"), '本人の申し込みは「連絡済み（自動メール）」'); 
        await a.evaluate("document.querySelector('[data-open]').click()"); await a.wait_for_timeout(200); ck('自動メール' in await a.inner_text('.ctl >> nth=0'), '自動メールと出る'); await a.screenshot(path='/tmp/w/m3.png')
        await a.evaluate("(k)=>__t3.cancelEnt(k)", k1); await a.wait_for_timeout(400); m = await M('one@example.com'); ck(k1 not in m.get('keys', []) and m['key'] != k1 and len(m['keys']) == 3, '1件目だけ取り消しても、ほかは残る')
        await p.bring_to_front(); await ev("sessionStorage.setItem('t3_fake_auth',JSON.stringify({email:'one@example.com',verified:true,uid:'1',provider:'emailLink'}))"); await load(); t = await p.inner_text('#check'); ck('オープンチャットに入る' in t and '取り消し' in t, '1件目が取り消しでも、2件目のオープンチャットの案内が出る')
        r = await a.evaluate("""async()=>{const L=__t3.A.ents.filter(x=>x.status!=='cancel').map(x=>({key:x.key,sig:__t3.cancelSig(x)}));const r=await __t3.cancelMany(L);return r.done}"""); ck(r == 4 and await M('one@example.com') is None, 'まとめて取り消すと、アドレスの記録も消える')
        # 上限と、ルールがまだ古いとき
        sub = """async([m,i,o])=>{const {submitEntry}=__t3;try{const r=await submitEntry(__t3.B,{div:'bg',kind:'solo',rep:'x'+i,phone:'1',mail:m,oc:'a',local:true,sns:false,again:o},'k'.repeat(18)+String(i).padStart(2,'0'));return r.no}catch(e){return e.code}}"""
        await ev("sessionStorage.removeItem('t3_fake_auth')"); await load(); await ev(OWN); await load(); await ev("()=>__t3.B.batch([{op:'update',path:'t3/test/pools/bg_solo',data:{localCap:20}}])"); await ev("sessionStorage.removeItem('t3_fake_auth')"); await load()
        r = [await ev(sub, ['m@example.com', i, True]) for i in range(9)]; ck(r[7] == 'BS8' and r[8] == 'mail-full', '8件まで ' + str(r[-2:]))
        await ev("localStorage.setItem('t3_fake_rules_no','9')"); ck([await ev(sub, ['z@example.com', 20, True]), await ev(sub, ['z@example.com', 21, True])] == ['BS9', 'dup-mail'], '古いルールの間は、1件目は通り、2件目は案内を出す')
        ck(not errs, 'エラーなし ' + str(errs)); print('ALL OK' if not n[1] else 'NG あり', n)
asyncio.run(main())
