/* トリケラスリー 大会当日：エミュレーターで、運営・参加者の画面を自動で通す（emu/README.md の「3. 画面の通し試験（自動）」）
   ページは http://127.0.0.1:8000（リポジトリの一番上で python3 -m http.server 8000）。Firebase の部品（www.gstatic.com）は
   ネットにつながらない場所でも動くように .fb/package/（npm pack firebase@13.2.0 を展開したもの）から出す */
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const __dirname = path.dirname(fileURLToPath(import.meta.url)); const { chromium } = createRequire(import.meta.url)('playwright');
const FB = __dirname + '/.fb/package/', SITE = 'http://127.0.0.1:8000/torikera3/';
let n = 0, ng = 0; const T0 = Date.now(); const check = (c, l) => { l = '[' + Math.round((Date.now() - T0) / 1000) + 's] ' + l; if (c) { n++; console.log('ok', l); } else { ng++; console.log('NG', l); } };
const serve = async (route) => {
  const u = new URL(route.request().url());
  if (u.host === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/')) { const f = FB + path.basename(u.pathname); if (fs.existsSync(f)) return route.fulfill({ status: 200, body: fs.readFileSync(f), headers: { 'content-type': 'text/javascript', 'access-control-allow-origin': '*' } }); }
  if (u.hostname === '127.0.0.1') return route.continue();
  return route.abort();
};
const wait = (pg, ms) => pg.waitForTimeout(ms);
const rk = () => Math.random().toString(36).slice(2, 14).padEnd(12, 'x');
(async () => {
  const b = await chromium.launch({ args: ['--proxy-bypass-list=127.0.0.1'] }); const errs = [];
  const newPage = async (tag) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); await ctx.route('**/*', serve); const pg = await ctx.newPage(); pg.on('pageerror', e => errs.push(tag + ' ' + e)); return pg; };
  const admin = async (email) => { const pg = await newPage(email); await pg.goto(SITE + 'taikai/admin/?box=test&emu=1'); await pg.evaluate((e) => localStorage.setItem('t3_emu_email', e), email);
    await pg.waitForSelector('#login', { timeout: 30000 }); await pg.click('#login'); await pg.waitForFunction(() => window.__t3a && window.__t3a.A.staff === true, null, { timeout: 30000 }).catch(() => {}); return pg; };
  const okBtn = async (pg) => { await pg.click('#cOk'); await wait(pg, 1500); };

  // ---- 運営（持ち主）・名簿・枠 ----
  const a1 = await admin('owner@example.com');
  check(await a1.evaluate(() => window.__t3a.A.staff === true), '持ち主のGoogleアカウント（試験用）で運営に入れる');
  const pools = { ex_team: 54, ex_solo: 18, bg_team: 22, bg_solo: 9 };
  await a1.evaluate(async (pools) => { const B = window.__t3a.B; await B.batch([{ op: 'set', path: 't3staff/list', data: { emails: ['staff2@example.com'] } }, { op: 'set', path: 't3/test/conf/entry', data: { openAt: 1798232400000, closeAt: 0, stopped: false } }].concat(Object.entries(pools).map(([k, cap]) => ({ op: 'set', path: 't3/test/pools/' + k, data: { cap, conf: 0, wait: 0, seq: 0, wseq: 0, last: '', q: {} } })))); }, pools);

  // 名簿にない人は入れない
  const a0 = await admin('nobody@example.com');
  check(await a0.evaluate(() => window.__t3a.A.staff === false), '名簿にない人は運営に入れない');

  // ---- 申し込み12件（運営として直接書く。day.py と同じ形） ----
  const ent = (i, div) => { const k = ('k%03d'.replace('%03d', String(i).padStart(3, '0'))) + 'x'.repeat(14);
    const d = { key: k, pool: div + '_team', div, kind: 'team', no: (div === 'ex' ? 'E' : 'B') + i, seq: i, status: 'ok', wno: 0, rep: '代表' + i, phone: '090000' + String(i).padStart(5, '0'), mail: 't3test' + i + '@example.com', oc: 'oc' + i, pin: String(100000 + i), at: 1, sns: false, local: true,
      name: div === 'ex' ? '試験エキスパート' + i : '試験ビギナー' + (i - 20), kana: 'しけん' + i, nameKey: 'x' + i, m1: 'a', m2: 'b', m3: 'c' }; return [k, d]; };
  const E = [1, 2, 3, 4, 5, 6, 7, 8].map(i => ent(i, 'ex')).concat([21, 22, 23, 24].map(i => ent(i, 'bg')));
  await a1.evaluate(async (E) => { await window.__t3a.B.batch(E.map(([k, d]) => ({ op: 'set', path: 't3/test/ent/' + k, data: d }))); }, E);
  check(await a1.evaluate(() => window.__t3a.B.list('t3/test/ent').then(L => L.length)) === 12, '申し込み12件（運営として直接）');

  // ---- 1. 当日の準備 → 抽選・公開 → 大会中 ----
  await a1.reload(); await a1.waitForFunction(() => window.__t3a && window.__t3a.A.staff === true && window.__t3a.A.ents.length === 12, null, { timeout: 30000 }).catch(() => {});
  await a1.waitForSelector('#setupBtn', { timeout: 15000 }); await a1.click('#setupBtn'); await wait(a1, 1500);
  check(await a1.evaluate(() => window.__t3a.B.get('t3/test/dconf/main').then(c => c && c.phase)) === 'wait', '当日の準備：公開待ちで作られた');
  await a1.click('[data-tab=prep]'); await wait(a1, 500); await a1.click('#draw'); await wait(a1, 1500);
  await a1.click('#pubDraft'); await wait(a1, 500); await okBtn(a1); await wait(a1, 1500);
  const nms = await a1.evaluate(() => window.__t3a.A.ms.length);
  check(nms === 18, '抽選・公開で予選18試合 ' + nms);
  await a1.click('[data-tab=run]'); await wait(a1, 500);
  await a1.click('[data-act=phase][data-arg=live]'); await wait(a1, 500); if (await a1.$('#cOk')) await okBtn(a1); await wait(a1, 1500);
  check(await a1.evaluate(() => window.__t3a.B.get('t3/test/dconf/main').then(c => c.phase)) === 'live', '段階が「大会中」');
  // 受付（全チーム）
  await a1.evaluate(async () => { const B = window.__t3a.B, m = {}; window.__t3a.A.teams.rows.forEach(r => { m[r.id] = Date.now() - 60e3; }); await B.batch([{ op: 'set', path: 't3/test/dstaff/recv', data: { t: m } }]); });
  const info = await a1.evaluate(async () => { const A = window.__t3a.A, B = window.__t3a.B, pin = {}; for (const r of A.teams.rows) pin[r.id] = (await B.get('t3/test/dsec/' + r.id)).pin; return { rows: A.teams.rows.map(r => ({ id: r.id, name: r.name, div: r.div })), ms: A.ms.map(m => ({ id: m.id, div: m.div, teams: m.teams })), pin }; });
  const nm = Object.fromEntries(info.rows.map(r => [r.id, r.name]));

  // ---- 2. 参加者：PIN と結果の形 ----
  const p1 = await newPage('p1'); await p1.goto(SITE + 'taikai/?box=test&emu=1'); await p1.waitForFunction(() => window.__t3d && window.__t3d.B, null, { timeout: 30000 }); await wait(p1, 1500);
  const exM = info.ms.find(m => m.div === 'ex'), [ta, tb] = exM.teams, tc = info.rows.find(r => r.div === 'ex' && !exM.teams.includes(r.id)).id;
  const raw = (by, pin, s) => p1.evaluate(async ([mid, by, pin, s, teams, n]) => { try { await window.__t3d.B.batch([{ op: 'update', path: 't3/test/dm/' + mid, data: { res: { s: s.map(p => ({ p })), by, teams, n }, rat: { __ts: true } } }, { op: 'set', path: 't3/test/dproof/' + mid, data: { pin, by, n } }]); return 'saved'; } catch (e) { return e.code || String(e); } }, [exM.id, by, pin, s, exM.teams, rk()]);
  const wrong = info.pin[ta] === '000000' ? '000001' : '000000';
  check(await raw(ta, wrong, [[50, 1], [3, 50]]) === 'permission-denied', '違うPINは断る');
  check(await raw(tc, info.pin[tc], [[50, 1], [3, 50]]) === 'permission-denied', '他チーム（自分の正しいPIN）は断る');
  check(await raw(ta, info.pin[ta], [[50, 50], [3, 50]]) === 'permission-denied', '2チームが50点は断る');
  check(await raw(ta, info.pin[ta], [[50, 1], [3, 50], [50, 2]]) === 'permission-denied', '予選3セットは断る');
  const r2 = await p1.evaluate(([mid, a, teams, pin, n]) => window.__t3d.sendOne({ mid, team: a, teams, n, name: 'a', res: { s: [[50, 1], [3, 50]] } }, pin), [exM.id, ta, exM.teams, info.pin[ta], rk()]);
  check(r2.ok, '正しいPINで保存できる ' + JSON.stringify(r2));
  // 画面からも1件（PIN → 得点 → 確認 → 登録）
  const bgM = info.ms.filter(m => m.div === 'bg'), uiM = bgM[1], me = uiM.teams[0];
  await p1.evaluate((id) => { localStorage.clear(); }, me); await p1.reload(); await wait(p1, 2000);
  await p1.click('.pk[data-id="' + me + '"]').catch(() => {}); await wait(p1, 1000);
  await p1.click('[data-in]'); await wait(p1, 400); await p1.fill('#pinI', info.pin[me]); await p1.click('#pinOk');
  const ins = await p1.$$('.gr input[data-k]'); for (const [i, v] of ['50', '20', '30', '50'].entries()) await ins[i].fill(v);
  await p1.click('#gOk'); await wait(p1, 300); await p1.click('#send');
  await p1.waitForFunction(() => document.querySelector('#ovS').innerText.includes('登録完了'), null, { timeout: 10000 }).catch(() => {});
  check((await p1.innerText('#ovS')).includes('登録完了'), '参加者画面から結果を登録できる（' + nm[me] + '）');
  await p1.click('[data-close]').catch(() => {});

  // ---- 3. 2台で同時に同じ試合 ----
  const x1 = await newPage('x1'), x2 = await newPage('x2');
  for (const pg of [x1, x2]) { await pg.goto(SITE + 'taikai/?box=test&emu=1'); await pg.waitForFunction(() => window.__t3d && window.__t3d.B, null, { timeout: 30000 }); await wait(pg, 1000); }
  const m3 = bgM[0], [u, v] = m3.teams;
  const go = (pg, t, s) => pg.evaluate(([mid, t, teams, pin, n, s]) => window.__t3d.sendOne({ mid, team: t, teams, n, name: t, res: { s } }, pin), [m3.id, t, m3.teams, info.pin[t], rk(), s]);
  const [q1, q2] = await Promise.all([go(x1, u, [[50, 10], [50, 20]]), go(x2, v, [[50, 30], [20, 50]])]);
  const saved = await a1.evaluate((id) => window.__t3a.B.get('t3/test/dm/' + id).then(m => m.res), m3.id);
  const okOne = (q1.ok ? 1 : 0) + (q2.ok ? 1 : 0), loser = q1.ok ? q2 : q1, winT = q1.ok ? u : v;
  check(okOne === 1 && saved.by === winT, '同時入力：先の1件だけ残る（' + nm[saved.by] + '）');
  check((loser.msg || '').includes('別の結果'), '後の人に「別の結果」 ' + (loser.msg || JSON.stringify(loser)).slice(0, 60));

  // 残りの予選を参加者として入れる
  let k = 0;
  for (const m of info.ms) { const cur = await a1.evaluate((id) => window.__t3a.B.get('t3/test/dm/' + id).then(m => !!m.res), m.id); if (cur) continue; k++;
    const s = k % 2 ? [[50, 10 + k], [50, 20]] : [[50, 12], [30 + (k % 9), 50]];
    const r = await p1.evaluate(([mid, t, teams, pin, n, s]) => window.__t3d.sendOne({ mid, team: t, teams, n, name: t, res: { s } }, pin), [m.id, m.teams[0], m.teams, info.pin[m.teams[0]], rk(), s]); if (!r.ok) console.log('fill NG', m.id, JSON.stringify(r)); }
  await wait(a1, 2000);

  // ---- 4. 運営2台：確定の窓を開いたまま、もう1台が予選を直す ----
  const a2 = await admin('staff2@example.com');
  check(await a2.evaluate(() => window.__t3a.A.staff === true), '名簿に足した2人目（staff2）で運営に入れる');
  await a1.click('[data-tab=run]'); await wait(a1, 800);
  check(!!(await a1.$('[data-act=confirm][data-div=ex]')), '予選が全部入ると「予選を確定して本戦を出す」');
  await a1.click('[data-act=confirm][data-div=ex]'); await wait(a1, 600);
  check(await a1.isVisible('#cOk'), '1台目：確認の窓が開いた');
  await wait(a2, 1500); const fixId = info.ms.find(m => m.div === 'ex' && m.id !== exM.id).id;
  await a2.evaluate((id) => window.__t3a.openEdit(id), fixId); await wait(a2, 500);
  const e2 = await a2.$$('#ovS .gr input[data-k]'); await e2[1].fill('44'); await a2.click('#eSave'); await wait(a2, 1500);
  check(await a1.evaluate((id) => window.__t3a.B.get('t3/test/dm/' + id).then(m => m.res.s[0].p[1]), fixId) === 44, '2台目：予選の結果を1つ直せた');
  await okBtn(a1); await wait(a1, 1500);
  const brN = await a1.evaluate(() => window.__t3a.B.list('t3/test/dm', 'div', 'ex').then(L => L.filter(m => m.st !== 'pre').length));
  check(brN === 0, '1台目の確定は止まった（本戦は作られていない）');
  const toastTxt = await a1.evaluate(() => (document.getElementById('toast') || {}).textContent || '');
  console.log('  知らせ：', toastTxt);
  await a1.click('[data-tab=run]'); await wait(a1, 600); await a1.click('[data-act=confirm][data-div=ex]'); await wait(a1, 600); await okBtn(a1); await wait(a1, 1500);
  check(await a1.evaluate(() => window.__t3a.B.list('t3/test/dm', 'div', 'ex').then(L => L.filter(m => m.st !== 'pre').length)) > 0, '確認し直すと確定できる');
  await a1.click('[data-tab=run]'); await wait(a1, 600); await a1.click('[data-act=confirm][data-div=bg]'); await wait(a1, 600); await okBtn(a1); await wait(a1, 1500);
  await a1.click('[data-tab=run]'); await wait(a1, 800);
  const st = await a1.innerText('#statusBox');
  check(!/予選 第\d試合を今から始める/.test(st), '本戦のあとに「予選 第○試合を今から始める」が出ない（今回の修正）');

  // ---- 5. 練習データを消す ----
  await a1.click('[data-tab=sys]'); await wait(a1, 600); await a1.click('#wipe'); await wait(a1, 400); await okBtn(a1); await wait(a1, 2500);
  const left = await a1.evaluate(async () => { const B = window.__t3a.B; return { dm: (await B.list('t3/test/dm')).length, main: !!(await B.get('t3/test/dconf/main')), teams: !!(await B.get('t3/test/dconf/teams')), recv: !!(await B.get('t3/test/dstaff/recv')), dsec: (await B.list('t3/test/dsec')).length, dproof: (await B.list('t3/test/dproof')).length, ent: (await B.list('t3/test/ent')).length }; });
  console.log('  消したあと：', JSON.stringify(left));
  check(left.dm === 0 && !left.main && !left.teams && !left.recv, '練習の当日データ（試合・設定・チーム・受付）が消えた');
  check(!errs.length, '画面のエラーなし ' + errs.slice(0, 3).join(' / '));
  console.log(ng ? 'NG ' + ng : 'ALL OK', n); await b.close();
})();
