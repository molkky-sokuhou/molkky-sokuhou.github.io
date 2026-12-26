"""トリケラスリー：書きかけの自動保存とキャンセル料の確認。python3 test/draft.py（先に python3 -m http.server 8765）"""
import asyncio, json, sys
from playwright.async_api import async_playwright
U = 'http://localhost:8765/?fake=1&box=test'
SEED = """async()=>{const B=await __t3.ready();const w=[{op:'set',path:'t3/test/conf/entry',data:{openAt:1,closeAt:0,stopped:false}}];for(const p of ['ex_team','ex_solo','bg_team','bg_solo'])w.push({op:'set',path:'t3/test/pools/'+p,data:{cap:20,localCap:10,seq:0,conf:0,wait:0,wseq:0,last:'',q:[]}});await B.batch(w);sessionStorage.removeItem('t3_fake_auth')}"""
n = [0, 0]
def ck(ok, t): n[0 if ok else 1] += 1; print(('OK ' if ok else 'NG ') + t)
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); c = await b.new_context(viewport={'width': 390, 'height': 664}, has_touch=True, is_mobile=True, device_scale_factor=2); p = await c.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)))
        ev = p.evaluate; D = "localStorage.getItem('t3_draft_test')"
        async def load(): await p.goto(U); await p.wait_for_timeout(1300)
        await load(); await ev("sessionStorage.setItem('t3_fake_auth',JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))"); await load(); await ev(SEED); await load()
        ck('続きから' not in await p.inner_text('#openForm'), '書きかけがなければ「申し込む」')
        await p.tap('#openForm'); ck('7日間' in await p.inner_text('#draftBox'), '残ることを先に知らせる'); await p.screenshot(path='/tmp/w/d1.png')
        await p.tap('.pick.bg'); await p.check('[name=local]')
        for k, v in dict(name='書きかけ', kana='かきかけ', m1='甲', phone='09012345678', mail='secret@example.com', mail2='secret@example.com', oc='丙').items(): await p.fill(f'#ef [name={k}]', v)
        await p.check('[name=cxok]'); await p.check('[name=agree]')
        d = await ev(D); ck('書きかけ' in d and '0901' not in d and 'secret' not in d and 'agree' not in d and 'cxok' not in d, '電話・メール・同意は残さない')
        ck(not await ev("Object.values(localStorage).some(x=>x.includes('secret@')||x.includes('09012345678'))"), '端末のどこにも連絡先がない')
        await p.tap('#cancelForm'); ck('続きから' in await p.inner_text('#openForm'), 'やめると「続きから申し込む」')
        await p.tap('#openForm'); ck(await p.input_value('[name=phone]') == '09012345678', '閉じただけなら電話も画面に残る')
        await load(); ck('続きから' in await p.inner_text('#openForm'), '開き直しても「続きから申し込む」'); await p.tap('#openForm'); await p.wait_for_timeout(400)
        s = await ev("(()=>{const e=ef.elements;return [e.name.value,e.m1.value,e.div.value,e.local.checked,e.phone.value,e.mail.value,e.agree.checked,e.cxok.checked,draftBox.innerText.slice(0,8)]})()"); print(s)
        ck(s[:8] == ['書きかけ', '甲', 'bg', True, '', '', False, False] and s[8].startswith('前回の続き'), '続きが戻り、連絡先と同意は空'); await p.screenshot(path='/tmp/w/d2.png')
        for k, v in dict(m2='乙', m3='丁', rep='甲', phone='09012345678', mail='secret@example.com', mail2='secret@example.com').items(): await p.fill(f'#ef [name={k}]', v)
        await p.check('[name=agree]'); await p.tap('#sendBtn'); await p.wait_for_timeout(400)
        ck(await ev("[...document.querySelectorAll('[data-go]')].map(x=>x.dataset.go).join()") == 'cxok', 'キャンセル料のチェックだけ抜けると、理由にそれだけ出る')
        await p.locator('.cx').screenshot(path='/tmp/w/d3.png')
        await p.check('[name=cxok]'); await p.tap('#sendBtn'); await p.wait_for_timeout(2500)
        ck('受け付けました' in await p.inner_text('#doneBox') and await ev(D) is None, '申し込むと書きかけは消える')
        ck(not await ev("JSON.stringify(JSON.parse(localStorage.getItem('t3_fake')||'{}')).includes('cxok')"), 'cxok は保存先に送らない')
        await p.tap('#again'); await p.wait_for_timeout(300); ck(await p.input_value('[name=name]') == '' and '7日間' in await p.inner_text('#draftBox'), '2件目は空から')
        await p.tap('.pick:has([value=solo])'); await p.fill('#ef [name=with]', '丸'); await load(); 
        if await p.locator('#again').is_visible(): await p.tap('#again')
        else: await p.tap('#openForm')
        await p.wait_for_timeout(300); print('solo', await ev("[document.querySelector('[name=kind]:checked').value, ef.elements.with.value, teamF.hidden, localStorage.getItem('t3_draft_test')]"))
        ck(await ev("document.querySelector('[name=kind]:checked').value==='solo'&&ef.elements.with.value==='丸'&&teamF.hidden"), '個人の書きかけも戻る')
        await p.tap('#draftClear'); ck(await ev(D) is None and await p.input_value('[name=with]') == '', '最初から入れ直す')
        await p.fill('#ef [name=rep]', '古'); await ev("(()=>{const d=JSON.parse(localStorage.t3_draft_test);d.at-=8*86400e3;localStorage.t3_draft_test=JSON.stringify(d);localStorage.removeItem('t3_done_test')})()"); await load(); ck('続きから' not in await p.inner_text('#openForm') and await ev(D) is None, '7日で消える')
        await ev("localStorage.setItem('t3_draft_test','こわれた')"); await load(); await p.tap('#openForm'); ck(await p.is_visible('#ef'), 'こわれた記録でも開ける')
        await p.add_init_script("if(sessionStorage.ng)Storage.prototype.setItem=()=>{throw new Error('x')}"); await ev("sessionStorage.ng=1"); await load(); await p.tap('#openForm'); await p.fill('#ef [name=rep]', 'あ'); ck('残せません' in await p.inner_text('#draftBox'), '残せない端末では知らせる')
        ck(await ev("document.documentElement.scrollWidth<=innerWidth"), '横にはみ出さない'); ck(not errs, 'エラーなし ' + str(errs))
        print('ALL OK' if not n[1] else 'NG あり', n)
asyncio.run(main())
