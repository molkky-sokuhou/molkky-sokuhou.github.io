# 版2026.12.22-2：大会を終えたら NAS窓口（OpenList）へ自動でバックアップ
# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動（別のポートは FAKE_PORT / WEB_PORT）。NAS窓口はこの中のまねで確かめる
import json, os, threading, time, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

FP, WP = os.environ.get('FAKE_PORT', '8765'), os.environ.get('WEB_PORT', '8766')
srv, R, E = f'http://localhost:{FP}/', 'staff/proto', 'staff/proto/events/e1'
res, files, log, mode = [], {}, [], ['ok']
def ok(c, label):
    res.append(bool(c)); print(('OK ' if c else 'NG ') + label)
class Nas(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def out(self, d):
        b = json.dumps(d).encode(); self.send_response(200); self.cors(); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', 'Authorization, Content-Type, File-Path, As-Task'); self.send_header('Access-Control-Allow-Methods', '*')
    def do_OPTIONS(self): self.send_response(204); self.cors(); self.end_headers()
    def go(self):
        body = self.rfile.read(int(self.headers.get('Content-Length') or 0)); log.append(self.path)
        if mode[0] == 'down': self.connection.close(); return
        if self.path == '/api/auth/login':
            if mode[0] == 'sick': return self.out({'code': 500, 'message': 'internal'})
            good = json.loads(body) == {'username': 'claude', 'password': 'himitsu'}
            return self.out({'code': 200, 'data': {'token': 'T'}} if good else {'code': 400, 'message': 'password is incorrect'})
        if self.headers.get('Authorization') != 'T': return self.out({'code': 401, 'message': 'no'})
        if self.path == '/api/fs/put':
            if mode[0] == 'deny': return self.out({'code': 403, 'message': 'permission denied'})
            if mode[0] == 'slow': time.sleep(1.5)
            files[urllib.parse.unquote(self.headers['File-Path'])] = body
            if mode[0] == 'lost': self.connection.close(); return
        if self.path == '/api/fs/get':
            f = files.get(json.loads(body)['path']); return self.out({'code': 200, 'data': {'size': len(f)}} if f is not None else {'code': 500, 'message': 'object not found'})
        self.out({'code': 200, 'data': None})
    do_POST = do_PUT = go
nas = ThreadingHTTPServer(('127.0.0.1', 0), Nas); threading.Thread(target=nas.serve_forever, daemon=True).start()
NU = f'http://127.0.0.1:{nas.server_port}'

with sync_playwright() as p:
    b = p.chromium.launch(); errors = []; api = b.new_context().request
    def docs(): return api.get(srv + 'state').json()['docs']
    def seed(status='open', **k):
        for c in list(b.contexts): c.close() if c.pages else None   # 前の試験の端末が送らないように閉じる
        api.get(srv + 'reset'); files.clear(); log.clear(); mode[0] = 'ok'
        ev = dict(status=status, name='試験', date='2026-12-19', rev='v0', shown=True, assign={'p1': 1, 'p2': 2}, tm={'t1': {'name': 'A'}, 't2': {'name': 'B'}}, mt={'m1': dict(a=1, b=2, c=1, r=1, k=1, ta=90, tb=80)}, **k)
        api.post(srv + 'seed', data={R: {'currentEvent': 'e1'}, E: ev, R + '/roster/p1': {'name': 'はる'}, R + '/roster/p2': {'name': 'ゆい'}, E + '/checkins/p1': {'name': 'はる'}, E + '/checkins/p2': {'name': 'ゆい'}})
    def admin(pw=None, name='スマホ1'):
        c = b.new_context(viewport={'width': 375, 'height': 800}, accept_downloads=True); t = c.new_page()
        t.on('pageerror', lambda e: errors.append(e.stack)); t.set_default_timeout(9000)
        t.add_init_script(f"window.__FAKE_URL='http://localhost:{FP}';window.__NAS_URL='{NU}';if(!localStorage.getItem('tk_devName')){{localStorage.setItem('tk_devName','{name}');{f'''localStorage.setItem('tk_nas_pw','{pw}');''' if pw else ''}}}")
        t.goto(f'http://127.0.0.1:{WP}/admin/'); t.wait_for_function("window.__tk && __tk.S.events.e1 && __tk.S.cur==='e1' && __tk.NAS.loaded"); t.wait_for_timeout(900); return t
    def finish(t):
        t.click('.nb[data-ph=game]'); t.click('#finishGame')
        if t.locator('#evAck').is_visible(): t.check('#evAck')
        t.click('#evYes'); t.wait_for_function("__tk.S.events.e1.status==='closed'")
    def saved(): return (docs().get(R + '/conf/nas') or {}).get('has_e:e1')
    def wait(f, sec=9):
        for _ in range(sec * 5):
            if f(): return True
            t.wait_for_timeout(200)
        return False

    # 締めたら自動で送る
    seed(); t = admin('himitsu')
    ok(not files and not log, '受付中は送らない（NASにも触らない）')
    finish(t); ok(wait(saved), '大会を終えると、押さなくてもNASに保存する')
    name = list(files)[0]; d = json.loads(files[name])
    ok(name.startswith('/月いちバックアップ/tsukiichi_') and name.endswith('.json') and len(files) == 1, '「月いちバックアップ」に1件だけ ' + name)
    ok(d['docs'][E]['status'] == 'closed' and sum('/hist/' in k for k in d['docs']) == 2 and E + '/checkins/p1' in d['docs'], '締めた回・記録・受付が入っている')
    ok('himitsu' not in json.dumps(docs()) and 'himitsu' not in files[name].decode(), 'パスワードは、サーバーにもバックアップにも入らない')
    t.wait_for_timeout(500); ok('NASに保存済み' in t.inner_text('#endGame .nasLine') and t.is_hidden('#bd-rec'), '試合タブに、保存した日時と端末が出る：' + t.inner_text('#endGame .nasLine'))
    t2 = admin('himitsu', 'スマホ2'); t2.evaluate('__tk.nasAuto(true)'); t2.wait_for_timeout(1200)
    t2.click('.nb[data-ph=rec]'); ok(len(files) == 1 and 'スマホ1' in t2.inner_text('#bkBox .nasLine'), 'ほかの端末は重ねて送らず、保存した日時は見える')

    # 送れないとき
    seed(); t = admin('himitsu'); mode[0] = 'down'; finish(t); t.wait_for_function("__tk.NAS.err")
    ok('まだNASに保存できていません' in t.inner_text('#endGame .nasLine') and t.is_visible('#bd-rec') and not saved(), 'NASが止まっていたら、画面で知らせる')
    n = len(log); t.evaluate('__tk.nasAuto()'); t.wait_for_timeout(500); ok(len(log) == n, 'すぐには何度も試さない（間をあける）')
    mode[0] = 'ok'; t.evaluate('__tk.nasAuto(true)'); ok(wait(saved) and len(files) == 1, 'NASが戻ったら、自動でやり直して保存する')
    seed('closed', closedAt=1000); t = admin(); t.click('.nb[data-ph=game]')
    ok('パスワードを入れると' in t.inner_text('#endGame .nasLine') and t.is_visible('#bd-rec') and not log, '設定していない端末では、まだ保存していないと知らせる')
    t.click('.nb[data-ph=rec]'); t.evaluate("document.querySelector('#nasSet').open=true"); t.fill('#nasPw', 'chigau'); t.click('#nasSave'); t.wait_for_selector('#nasMsg >> text=違う')
    ok(t.evaluate("localStorage.getItem('tk_nas_pw')") is None and not files, '違うパスワードは覚えない')
    t.fill('#nasPw', 'himitsu'); t.click('#nasSave'); ok(wait(saved) and len(files) == 1, 'パスワードを入れると、前に締めた回をすぐに保存する')
    ok(t.evaluate('document.documentElement.scrollWidth<=innerWidth'), '横スクロールなし'); t.screenshot(path='/tmp/nas_box.png', full_page=True)
    t.click('#nasClear'); ok(t.evaluate("localStorage.getItem('tk_nas_pw')") == '' and 'まだ設定していません' in t.inner_text('#nasInfo'), 'この端末から消せる')
    seed('closed', closedAt=1000); t = admin('chigau'); t.evaluate('__tk.nasAuto(true)'); t.wait_for_function('__tk.NAS.err'); n = len(log); t.reload(); t.wait_for_function('window.__tk&&__tk.NAS.loaded'); t.wait_for_timeout(900); t.evaluate('__tk.nasAuto(true)'); t.wait_for_timeout(2000)
    ok(len(log) == n, 'パスワードが違うときは、開き直しても、入れ直すまで試さない（窓口に締め出されないように）')
    seed('closed', closedAt=1000); t = admin('himitsu'); mode[0] = 'lost'; t.evaluate('__tk.nasAuto(true)'); ok(wait(saved) and len(files) == 1, '届いたのに返事が消えたときは、ファイルを確かめて完了にする')
    seed('closed', closedAt=1000); t = admin('himitsu'); mode[0] = 'deny'; t.evaluate('__tk.nasAuto(true)'); t.wait_for_function('__tk.NAS.err'); ok('断りました' in t.evaluate('__tk.NAS.err') and not saved(), '窓口に断られたら、保存済みにしない')
    seed('closed', closedAt=int(time.time() * 1000)); t = admin('himitsu'); t.evaluate('__tk.nasAuto(true)'); t.wait_for_timeout(700); ok(not files, 'ほかの端末が締めた直後は、締めた端末にまかせる')

    # レビュー099
    seed('closed', closedAt=1000); t = admin('himitsu'); mode[0] = 'sick'; t.evaluate('__tk.nasAuto(true)'); t.wait_for_function('__tk.NAS.err'); mode[0] = 'ok'; t.evaluate('__tk.nasAuto(true)')
    ok(wait(saved), '窓口の一時的な不調はパスワード違いにせず、直ったら保存する')
    seed('closed', closedAt=1000); t = admin('himitsu'); t2 = admin('himitsu', 'スマホ2'); mode[0] = 'slow'; t.evaluate('void __tk.nasAuto(true)'); t2.evaluate('void __tk.nasAuto(true)'); wait(saved); t.wait_for_timeout(4000)
    ok(len(files) == 1, '2台が同時に気づいても、送るのは1台だけ ' + str(len(files)))
    seed('closed', closedAt=1000); t = admin('himitsu'); mode[0] = 'slow'; t.evaluate('void __tk.nasAuto(true)')
    for _ in range(60):
        if '/api/fs/put' in log: break
        t.wait_for_timeout(100)
    api.get(srv + 'fail?ms=60000'); t.wait_for_function("localStorage.getItem('tk_nas_done')"); n = len(files); c = t.context; t.close(); api.get(srv + 'fail?ms=0')   # 記録が届く前に画面を閉じた
    t = c.new_page(); t.add_init_script(f"window.__FAKE_URL='http://localhost:{FP}';window.__NAS_URL='{NU}'"); t.goto(f'http://127.0.0.1:{WP}/admin/'); t.wait_for_function('window.__tk&&__tk.NAS.loaded'); t.wait_for_timeout(900); t.evaluate('__tk.nasAuto(true)')
    ok(wait(saved) and n == 1 and len(files) == 1, 'NASには入り、記録だけ失敗したときは、記録だけやり直す（ファイルを増やさない）')
    seed('closed', closedAt=1000); t = admin('himitsu'); t.evaluate("__tk.NAS.loaded=false;__tk.S.sync.events.cache=true"); t.click('.nb[data-ph=rec]')
    ok(t.evaluate('__tk.nasDue()') is None and '保存済み' not in t.inner_text('#bkBox .nasLine'), 'サーバーの最新を確かめられないときは「保存済み」と言わない')
    seed('closed', closedAt=1000); t = admin('himitsu'); mode[0] = 'deny'
    for _ in range(5): t.evaluate('__tk.nasAuto(true)'); t.wait_for_timeout(300)
    ok(log.count('/api/fs/put') == 3 and '止めました' in t.evaluate("document.querySelector('#bkBox .nasLine').textContent"), '断られ続けたら3回で止める ' + str(log.count('/api/fs/put')))

    # レビュー100
    seed('closed', closedAt=1000); t = admin('himitsu'); api.post(srv + 'commit', data={'writes': [{'op': 'merge', 'path': R + '/conf/nas', 'data': {'has_e:e9': 1, 'name': 'x', 'at': {'__ts': 1}, 'by': 'スマホ9'}}]})
    t.wait_for_timeout(500); t.evaluate('__tk.nasAuto(true)'); wait(saved); ok(docs()[R + '/conf/nas'].get('has_e:e9') == 1, '記録は足すだけで、ほかの端末が付けた印を消さない')
    seed(); t = admin('himitsu'); t.click('.nb[data-ph=rec]'); api.get(srv + 'slow?ms=14000'); t.click('#bkSave')
    t.wait_for_selector('#bkMsg >> text=NASの「月いちバックアップ」に保存しました', timeout=20000)
    rec = lambda: (docs().get(R + '/conf/nas') or {}).get('name'); ok(not rec() and t.is_enabled('#bkSave') and '電波がつながりしだい' in t.inner_text('#bkBox .nasLine'), 'NASに入ったあと記録だけ待たされても、画面は止まらない')
    api.get(srv + 'slow?ms=0'); ok(wait(rec, 12) and len(files) == 1, '待たされた記録は、あとから届く')

    # 手動
    seed(); t = admin('himitsu'); t.click('.nb[data-ph=rec]'); t.click('#bkSave'); t.wait_for_selector('#bkMsg >> text=NASの「月いちバックアップ」に保存しました'); ok(len(files) == 1, '「いま保存する」でもNASに入る')
    mode[0] = 'down'
    with t.expect_download() as dl: t.click('#bkSave')
    t.wait_for_selector('#bkMsg >> text=代わりに'); ok(dl.value.suggested_filename.endswith('.json'), 'つながらないときの「いま保存する」は、ファイルで残す：' + t.inner_text('#bkMsg'))
    ok(not errors, 'エラーなし ' + str(errors[:1]))
print(f'{sum(res)}/{len(res)}')
raise SystemExit(0 if all(res) else 1)
