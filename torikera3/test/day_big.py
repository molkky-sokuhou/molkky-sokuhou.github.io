"""トリケラスリー：大会当日を本番の規模（エキスパート60・ビギナー25）で通す。python3 test/day_big.py"""
import asyncio, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from day import serve, ent, click_ok, BASE, check
from playwright.async_api import async_playwright
import day as T

async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(); ctx = await b.new_context(viewport={'width': 390, 'height': 844})
        await ctx.route('**/*', serve); await ctx.add_init_script("window.__FAKE_DELAY=2; window.__AUTO_WAIT=200;")
        errs = []; adm = await ctx.new_page(); adm.on('pageerror', lambda e: errs.append(str(e)))
        await adm.goto(BASE + 'taikai/admin/?fake=1&box=test')
        await adm.evaluate("localStorage.clear(); sessionStorage.setItem('t3_fake_auth', JSON.stringify({email:'owner@example.com',verified:true,uid:'o',provider:'google.com'}))")
        await adm.reload(); await adm.wait_for_timeout(1000)
        E = [ent(i, 'ex', 'team') for i in range(1, 61)] + [ent(i, 'bg', 'team') for i in range(101, 125)]
        await adm.evaluate("""async (E) => { const B = window.__t3a.B; const w = [{op:'set', path:'t3staff/list', data:{emails:[], owner:'owner@example.com'}}]; E.forEach(([k,d]) => w.push({op:'set', path:'t3/test/ent/'+k, data:d})); await B.batch(w); }""", E)
        await adm.wait_for_timeout(400); await adm.click('#setupBtn'); await adm.wait_for_timeout(600)
        await adm.click('[data-tab=prep]'); await adm.click('#draw'); await adm.wait_for_timeout(600)
        await adm.click('#pubDraft'); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(1500)
        ms = await adm.evaluate("window.__t3a.A.ms")
        check(len(ms) == 198, '予選198試合（エキスパート150・ビギナー48）（%d）' % len(ms))
        bgp = [m for m in ms if m['div'] == 'bg']
        check(sorted(set(m['court'] for m in bgp)) == list(range(31, 43)) and len(set(m['slot'] for m in bgp)) == 4, 'ビギナー：コート31〜42・4回')
        await adm.evaluate("async () => { const A = window.__t3a.A, B = window.__t3a.B, m = {}; A.teams.rows.forEach(r => m[r.id] = 1); await B.batch([{op:'set', path:'t3/test/dstaff/recv', data:{t:m}}]); await B.tx(async t => { const c = await t.get('t3/test/dconf/main'); delete c.id; c.phase='live'; t.set('t3/test/dconf/main', c); }); }")
        await adm.evaluate("""async () => { const A = window.__t3a.A, B = window.__t3a.B, w = []; let i = 0;
          for (const m of A.ms) { i++; const a = (i * 7) % 49, c = (i * 13) % 49; w.push({op:'update', path:'t3/test/dm/'+m.id, data:{res:{s:[{p:[50, a]},{p:[c, 50]}], by:'staff', teams:m.teams, n:'staffxxxxxxx'}, rat: Date.now()}}); }
          await B.batch(w); }""")
        await adm.wait_for_timeout(1500)
        for div in ['ex', 'bg']:
            await adm.click('[data-tab=run]'); await adm.wait_for_timeout(300)
            await adm.click('[data-act=confirm][data-div=%s]' % div); await adm.wait_for_timeout(200); await click_ok(adm); await adm.wait_for_timeout(1500)
        br = await adm.evaluate("window.__t3a.A.ms.filter(m => m.st !== 'pre')")
        ex1 = [m for m in br if m['div'] == 'ex' and m['st'] == 'top' and m['rnd'] == 1]
        check(len(ex1) == 16 and sorted(m['court'] for m in ex1) == list(range(1, 17)), '本戦1回戦16試合は1〜16コート')
        l1 = [m for m in br if m['div'] == 'ex' and m['st'] == 'low' and m['rnd'] == 1 and not m.get('bye')]
        check(len(l1) == 10 and min(m['court'] for m in l1) == 17 and max(m['court'] for m in l1) == 26, '下位1回戦10試合は17〜26コート（シードなし）')
        bg1 = [m for m in br if m['div'] == 'bg' and m['rnd'] == 1 and not m.get('bye')]
        check(all(31 <= m['court'] <= 40 for m in bg1), 'ビギナーの午後は31〜40コート %s' % sorted(m['court'] for m in bg1))
        slots = {}
        for m in br:
            if m.get('bye'): continue
            k = (m['div'], m['slot'], m['court']); check(k not in slots, '同じ回の同じコートに2試合入らない %s' % (k,)); slots[k] = 1
        check(not errs, 'エラーなし ' + str(errs[:2]))
        await b.close()
    print('ALL OK', T.n)
if __name__ == "__main__": asyncio.run(main())
