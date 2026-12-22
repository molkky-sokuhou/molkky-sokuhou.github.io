# 版2026.12.22-1：参加者画面を時系列に（受付中→チーム発表→送信→終了）と、届かなかった点数の保存・送り直し
# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動（別のポートは FAKE_PORT / WEB_PORT）
import json, os, datetime
from playwright.sync_api import sync_playwright

FP, WP = os.environ.get('FAKE_PORT', '8765'), os.environ.get('WEB_PORT', '8766')
srv = f'http://localhost:{FP}/'
res = []
def ok(c, label):
    res.append(bool(c)); print(('OK ' if c else 'NG ') + label)
jst = datetime.datetime.utcnow() + datetime.timedelta(hours=9)
TODAY = jst.strftime('%Y-%m-%d')
EV, PUB = 'staff/proto/events/e1', 'public/tsukiichi_proto'

with sync_playwright() as p:
    b = p.chromium.launch()
    errors = []
    api = b.new_context().request
    seq = [0]
    def docs(): return api.get(srv + 'state').json()['docs']
    def seed(w): api.post(srv + 'seed', data=w)
    T = [(1, 'A', 'はる・ゆい'), (2, 'B', 'りく・そら'), (3, 'C', 'あお・れん'), (4, 'D', 'めい・ひな')]
    BASE = {'m1': (1, 4, 1, 1), 'm2': (2, 3, 1, 2), 'm3': (4, 3, 2, 1), 'm4': (1, 2, 2, 2), 'm5': (2, 4, 3, 1), 'm6': (3, 1, 3, 2)}
    def put(teams=True, scores=None, pin='4821', pinId='abcdef12', direct=False, finished=False, paused=False, day=TODAY, prev=None, event='e1', reported=False):
        """公開データと開催回をそろえて置く。scores: {id:(ta,tb,version)}"""
        scores = scores or {}
        seq[0] += 1
        ms = [dict(id=i, base=scores.get(i, (0, 0, ''))[2], cycle=1, round=r, a=a, b=c, totalA=scores[i][0] if i in scores else '', totalB=scores[i][1] if i in scores else '', court=k, wave=1) for i, (a, c, r, k) in BASE.items()] if teams else []
        if reported: ms[0]['reported'] = True
        st = []
        for no, n, mem in T if teams else []:
            own = [(m['totalA'] if m['a'] == no else m['totalB']) for m in ms if no in (m['a'], m['b']) and m['totalA'] != '']
            st.append(dict(no=no, name=n, members=mem, played=len(own), total=sum(own), avg=0, rank=1))
        st.sort(key=lambda x: -x['total'])
        for i, x in enumerate(st): x['rank'] = i + 1
        live = teams and not finished and not paused
        state = dict(settings={'開催日': day, '時間': '9時〜16時', '大会名': '月いちモルック'}, courts=2, courtMap=dict(slots=[0, 1], hq=6, wc=7, label='体育館'),
                     players=[dict(name=x, team=no) for no, n, mem in T for x in mem.split('・')] if teams else [], teams=[dict(no=no, name=n) for no, n, m in T] if teams else [],
                     matches=ms, standings=st, champions=[], previousResult=prev, finished=finished,
                     **(dict(reportEvent=event, autoScore=True, allowResend=True, directScore=direct, pinOn=True, pinId=pinId) if live else {}))
        mt = {i: dict(a=a, b=c, c=1, r=r, k=k, ta=scores[i][0] if i in scores else None, tb=scores[i][1] if i in scores else None, version=scores.get(i, (0, 0, ''))[2]) for i, (a, c, r, k) in BASE.items()}
        seed({'staff/proto': {'currentEvent': event}, EV: dict(status='closed' if finished else 'open', shown=teams, reportOpen=live, pin=pin, pinId=pinId, mt=mt, rev='r%d' % seq[0]),
              PUB: dict(body=json.dumps(dict(state=state, records=dict(rows=[], roster=[], haoh=[]))), updatedAt=TODAY.replace('-', '/') + ' 10:00', seq=seq[0])})
    def page(init=''):
        c = b.new_context(viewport={'width': 375, 'height': 740}, has_touch=True, is_mobile=True)
        t = c.new_page(); t.on('pageerror', lambda e: errors.append(e.stack)); t.set_default_timeout(9000)
        t.add_init_script(f"window.__FAKE_URL='http://localhost:{FP}';" + init)
        t.goto(f'http://127.0.0.1:{WP}/'); t.wait_for_timeout(500); return t
    def sync(t): t.evaluate("document.querySelector('#headReload').click()"); t.wait_for_timeout(500)
    def tab(t): return t.evaluate("document.querySelector('#tabs [aria-selected=true]').dataset.tab")
    def held(t): return t.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('tk_outbox_proto:')).map(k=>JSON.parse(localStorage.getItem(k)))")
    def reports(): return {k.split('/')[-1]: v for k, v in docs().items() if '/reports/' in k}
    def ready(no, **k):
        for c in list(b.contexts): c.close() if c.pages else None   # 前の試験の画面が送り直さないように閉じる
        api.get(srv + 'reset'); put(**k); t = page()
        t.click('#t-team'); t.click(f'[data-pick="{no}"]')
        t.fill('#dayPin', '4821'); t.click('#dayPinGo'); t.wait_for_selector('.daypin-ok')
        return t
    def send(t, own, opp):
        t.click('.next [data-report]'); box = t.locator('#sheet .side input')
        box.nth(0).fill(str(own)); box.nth(1).fill(str(opp)); t.click('#reportSend')
    prev = dict(date='2026-01-10', standings=[dict(no=1, name='A', total=90, members='前の人', rank=1, played=1), dict(no=2, name='B', total=80, members='前の人2', rank=2, played=1)], matches=[dict(c=1, r=1, a=1, b=2, ta=90, tb=80)])

    # ---- 時系列 ----
    api.get(srv + 'reset'); put(teams=False, prev=prev)
    t = page("if(!localStorage.getItem('x')){localStorage.setItem('x',1);localStorage.setItem('mk_myTeam','3');localStorage.setItem('mk_myTeamDay','2026-01-10')}")
    ok(tab(t) == 'team' and '今日は大会の日です' in t.inner_text('#mineBody').replace('\n', '') and '抽選待ち' in t.inner_text('#progressLine'), '開催日の受付中に開くと「自分の試合」に受付の案内')
    ok(t.is_hidden('#pickBox'), 'チームが出る前は、チーム選びの欄を出さない')
    t.click('#t-rank'); put(); sync(t)
    ok(tab(t) == 'team' and t.is_visible('#pickBox'), 'チームが出たら、開いたままの画面が「自分の試合」へ移る')
    ok(t.evaluate("localStorage.getItem('mk_myTeam')") == '0', '前の回に選んだチームは持ち越さない')
    t.click('#t-rank'); put(scores={'m2': (50, 60, 'x1')}); sync(t)
    ok(tab(t) == 'rank', 'そのあとの更新では、見ているタブを動かさない')
    t.reload(); t.wait_for_timeout(500); t.click('#t-team'); t.click('[data-pick="3"]'); t.reload(); t.wait_for_timeout(500)
    ok(t.is_hidden('#pickBox'), '同じ回のあいだは、選んだチームを覚えている')
    api.get(srv + 'reset'); put(teams=False, prev=dict(prev, date=TODAY)); t = page()
    ok(tab(t) == 'rank', '同じ日の大会を終えて次の回を始めたあとは、受付中と出さない')
    ahead = (jst + datetime.timedelta(days=9)).strftime('%Y-%m-%d')
    api.get(srv + 'reset'); put(teams=False, prev=prev, day=ahead); t = page(); t.click('#t-team')
    ok(tab(t) == 'team' and '次の大会' in t.inner_text('#mineBody') and '今日は' not in t.inner_text('#mineBody'), '開催日の前は、次の大会の日を出す')

    # ---- 送信画面 ----
    t = ready(4)
    ok(t.locator('#mineBody .btn.primary[data-report]').count() == 1, '赤い入力ボタンは「次の試合」の1つだけ')
    ok(t.evaluate("document.querySelector('.cm-me b').textContent") == '1', 'コート図で次に行くコートに色が付く')
    t.click('.next [data-report]')
    ok(t.locator('#sheet .side').nth(0).inner_text().startswith('自分') and 'めい' in t.locator('#sheet .side').nth(0).inner_text(), '組み合わせの後ろ側のチームでも、自分が上')
    std = t.locator('#reportA').bounding_box()['height']; t.click('#reportCancel')
    t.click('#fontSwitch'); t.click('.next [data-report]')
    ok(t.locator('#reportA').bounding_box()['height'] > std * 1.1, '「文字を大きく」で送信画面も大きくなる')
    ok(t.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('#sheet').scrollWidth<=document.querySelector('#sheet').clientWidth+1"), '大きい文字でも横にはみ出さない')
    ok(t.evaluate("document.querySelector('#sheet').getBoundingClientRect().top>=0"), '大きい文字でも送信画面の上が切れない')
    t.click('#reportCancel'); t.locator('.plan [data-report]').nth(0).click()
    ok('別の試合' in t.inner_text('#sheet .other').replace('\n', ''), '先の試合を入れようとすると、別の試合だと知らせる'); t.click('#reportCancel')
    send(t, 40, 90); t.wait_for_selector('#reportMsg.good')
    r = reports().get('m1', {}); ok((r.get('ta'), r.get('tb')) == (90, 40), '自分40・相手90が、正しい側に入る ' + str(r))
    ok(not held(t), '届いたら、端末に残した点数は消える')

    # ---- 電波なし → 戻る ----
    t = ready(4); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad')
    ok('まだ届いていません' in t.inner_text('#reportMsg') and len(held(t)) == 1, '電波なし：「まだ届いていません」と出し、端末に残す')
    t.click('#reportCancel')
    ok('自分 50点 ／ 相手 32点' in t.inner_text('#pendBar') and '第2ラウンド' in t.inner_text('.next'), '閉じても点数が見え、次の試合も出る')
    t.click('#t-rank'); ok(t.is_visible('#pendBar') and t.is_hidden('#netBar') and '更新できていません' in t.inner_text('#syncStatus'), 'どのタブでも、届いていない点数が見える（電波なしの帯は重ねない）')
    ok(not reports(), 'この時点でサーバーには届いていない')
    t.context.set_offline(False); t.wait_for_function("!Object.keys(localStorage).some(k=>k.startsWith('tk_outbox_proto:'))"); t.wait_for_timeout(200)
    r = reports()['m1']; ok((r['ta'], r['tb']) == (32, 50), '電波が戻ると自動で送る'); ok(t.is_hidden('#pendBar'), '届いたら案内が消える')
    t = ready(4); api.get(srv + 'fail?ms=60000'); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.reload(); t.wait_for_timeout(900)
    ok(len(held(t)) == 1 and '相手 32点' in t.inner_text('#pendBar'), '混雑で失敗して開き直しても、点数が残る')
    api.get(srv + 'fail?ms=0'); t.click('[data-out=send]'); t.wait_for_function("document.querySelector('#pendBar').hidden")
    ok(reports()['m1']['tb'] == 50, '「今すぐ送る」で届く')

    # ---- 残している間に状況が変わる ----
    t = ready(4); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    put(scores={'m1': (60, 50, 'v9')}); t.context.set_offline(False); t.wait_for_selector('#pendBar >> text=違う点数が先に入っています'); t.wait_for_timeout(600)
    ok('自分 50点 ／ 相手 60点' in t.inner_text('#pendBar') and not reports(), '先に違う点数が入っていたら、上書きせず両方を見せる')
    t.click('[data-out=edit]')
    ok(t.input_value('#reportA') == '32' and '相手 60点' in t.inner_text('#sheet') and '訂正' in t.inner_text('#reportSend'), '「見直す」で、いまの点数と自分の点数を並べて訂正できる')
    t.click('#reportCancel'); t.click('[data-out=drop]'); n = len(held(t)); t.click('[data-out=drop]')
    ok(n == 1 and not held(t), '「消す」は2回押して消える')
    t = ready(4); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    put(scores={'m1': (32, 50, 'v9')}); t.context.set_offline(False); t.wait_for_function("document.querySelector('#pendBar').hidden")
    ok(not reports(), '相手が同じ点数を先に入れていたら、送らずに終わる')
    t = ready(4); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    put(finished=True); t.context.set_offline(False); t.wait_for_selector('#pendBar >> text=この点数は送れません')
    ok(len(held(t)) == 1, '大会が終わっていたら、黙って消さずに本部へ案内する')
    t = ready(4); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    put(paused=True); t.context.set_offline(False); t.wait_for_selector('#pendBar >> text=本部が結果の入力を止めています'); put(); sync(t); t.wait_for_function("document.querySelector('#pendBar').hidden")
    ok(reports()['m1']['tb'] == 50, '本部が止めている間は待ち、再開したら送る')
    t = ready(4); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    put(pin='7777', pinId='zzzzzz99'); t.context.set_offline(False); t.wait_for_selector('.daypin')
    ok('今日のPINを入れると' in t.inner_text('#pendBar') and not reports(), 'PINが作り直されていたら、入れ直しを頼む')
    t.fill('#dayPin', '7777'); t.click('#dayPinGo'); t.wait_for_function("document.querySelector('#pendBar').hidden")
    ok(reports()['m1']['pin'] == '7777', '新しいPINを入れると、残した点数を送る')

    # ---- 送信の途中で閉じる・別の試合を開く ----
    t = ready(4); api.get(srv + 'slow?ms=1500'); send(t, 50, 32); t.wait_for_timeout(200); t.click('#reportCancel')
    t.locator('.plan [data-report]').last.click(); before = t.inner_text('#sheet'); t.fill('#reportA', '11'); t.wait_for_timeout(2200)
    ok(t.is_visible('#sheet') and t.inner_text('#sheet') == before and t.input_value('#reportA') == '11', '前の送信の返事で、いま開いている別の試合の画面を書き換えない')
    ok(reports()['m1']['tb'] == 50 and not held(t), '閉じても送信は届く'); api.get(srv + 'slow?ms=0')

    # ---- 直接確定（本番の経路）。Firestore への書き込みを試験の中で受ける ----
    mode, calls, pins = ['ok'], [], [0]
    def fire(route):
        w = json.loads(route.request.post_data)['writes']
        s = w[1]['update']['fields']['scores']['mapValue']['fields']; mid = list(s)[0]; f = s[mid]['mapValue']['fields']
        calls.append((mid, int(f['ta']['integerValue']), int(f['tb']['integerValue'])))
        if mode[0] == 'net': return route.abort()
        if mode[0] == 'hold': t.wait_for_timeout(1200); return route.abort()
        if mode[0] == '403': return route.fulfill(status=403, body='{}')
        put(direct=True, scores={mid: (calls[-1][1], calls[-1][2], f['version']['stringValue'])})
        if mode[0] == 'lost': return route.abort()   # 届いたのに、返事だけ消えた
        route.fulfill(status=200, body='{}')
    def direct(m):
        t = ready(4, direct=True); mode[0] = m; calls.clear(); t.context.route('https://firestore.googleapis.com/**', fire); return t
    t = direct('ok'); send(t, 50, 32); t.wait_for_selector('#reportMsg.good'); t.click('#reportCancel')
    ok(calls == [('m1', 32, 50)] and '自分 50点' in t.inner_text('.last-result') and '第2ラウンド' in t.inner_text('.next'), '直接確定：返事のあと、すぐ次の試合が出る')
    t = direct('lost'); send(t, 50, 32); t.wait_for_selector('#reportMsg.good')
    ok(len(calls) == 1 and not held(t), '届いたのに返事が消えたとき：届いていると分かり、二重に送らない')
    t = direct('net'); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel'); mode[0] = 'ok'
    t.evaluate("dispatchEvent(new Event('online'))"); t.wait_for_function("document.querySelector('#pendBar').hidden")
    ok(calls == [('m1', 32, 50)] * 2, '直接確定：失敗のあと、戻ったら送り直す')
    t = direct('403'); pins[0] = 0; t.on('request', lambda q: pins.__setitem__(0, pins[0] + ('pinok' in (q.post_data or '')))); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    for _ in range(6): t.evaluate("dispatchEvent(new Event('online'))"); t.wait_for_timeout(500)
    n = len(calls); t.reload(); t.wait_for_timeout(900); t.evaluate("dispatchEvent(new Event('online'))"); t.wait_for_timeout(500)
    ok(n == 4 and len(calls) == 4 and '受け付けられませんでした' in t.inner_text('#pendBar'), '断られ続けるときは4回で止めて本部へ案内し、開き直しても増えない ' + str(len(calls)))
    ok(pins[0] == 1, 'PINの確かめ直しは1回まで ' + str(pins[0]))
    # ---- レビュー096：ほかの人の点数・2つのタブ・取り消し ----
    def off(no=4, **k):
        t = ready(no, **k); t.context.set_offline(True); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel'); return t
    t = off(); seed({EV + '/reports/m1': dict(a=1, b=4, ta=75, tb=80, base='', pin='4821')}); t.context.set_offline(False); t.wait_for_timeout(1500)
    ok(reports()['m1']['ta'] == 75 and len(held(t)) == 1, '確認待ちの別の点数を、自動の送り直しで上書きしない')
    t = ready(4); t2 = t.context.new_page(); t2.add_init_script(f"window.__FAKE_URL='http://localhost:{FP}'"); t2.goto(f'http://127.0.0.1:{WP}/'); t2.wait_for_timeout(500)
    api.get(srv + 'fail?ms=60000'); send(t, 50, 32); t2.locator('.plan [data-report]').last.click(); t2.fill('#reportA', '10'); t2.fill('#reportB', '20'); t2.click('#reportSend')
    t.wait_for_selector('#reportMsg.bad'); t2.wait_for_selector('#reportMsg.bad')
    ok(len(held(t)) == 2, '2つのタブで別々の試合を残しても、どちらも消えない'); api.get(srv + 'fail?ms=0')
    t = direct('net'); mode[0] = 'hold'; send(t, 50, 32); t.wait_for_timeout(300)
    t.evaluate("for(const k of Object.keys(localStorage))if(k.startsWith('tk_outbox_proto:')){const x=JSON.parse(localStorage.getItem(k));localStorage.removeItem(k);x.id='other';x.at++;x.tb=77;localStorage.setItem('tk_outbox_proto:'+x.k+'#other',JSON.stringify(x))}")
    t.wait_for_selector('#reportMsg.bad', timeout=9000)
    ok('別の画面で変わりました' in t.inner_text('#reportMsg') and held(t)[0]['tb'] == 77, '送信中に別の画面で点数を変えたとき、「確定しました」と出さず、新しい点数を残す')
    t = ready(4, direct=True, scores={'m1': (30, 50, 'v1')}); mode[0] = 'net'; calls.clear(); t.context.route('https://firestore.googleapis.com/**', fire)
    t.locator('.plan [data-report]').first.click(); t.fill('#reportA', '31'); t.click('#reportSend'); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel'); mode[0] = 'ok'
    put(direct=True, scores={'m1': ('', '', 'v2')}); n = len(calls); t.evaluate("dispatchEvent(new Event('online'))"); t.wait_for_selector('#pendBar >> text=結果が取り消されています')
    ok(len(calls) == n and len(held(t)) == 1, '訂正を残したあとに本部が取り消したら、古い点数を戻さない')
    t = off(); put(); t.context.set_offline(False); t.wait_for_function("document.querySelector('#pendBar').hidden"); t.click('#t-team')
    t = off(); t.click('[data-change]'); t.click('[data-pick="2"]')
    ok('D 50点 ／ A 32点' in t.inner_text('#pendBar'), 'チームを選び直したら、残した点数はチーム名で出す')
    # ---- レビュー097 ----
    t = off(); t.evaluate("Storage.prototype.removeItem=function(){};Storage.prototype.setItem=function(){throw Error('full')};0"); t.click('[data-out=drop]'); t.click('[data-out=drop]')
    ok('消せませんでした' in t.inner_text('#toast'), '端末から消せなかったときは「消しました」と出さない')
    t = off(); t.evaluate("Storage.prototype.setItem=function(){throw Error('full')};0"); t.click('[data-out=edit]'); t.locator('#sheet .side input').nth(0).fill('49'); t.click('#reportSend'); t.wait_for_selector('#reportMsg.bad')
    ok(not held(t), '直した点数を保存できないとき、前の点数を端末に残さない（開き直しても古い点数を送らない）')
    t = direct('net'); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.fill('#reportB', '49')
    put(direct=True, scores={'m1': (32, 50, 'late')}); sync(t)
    ok('前に送った点数' in t.inner_text('#reportMsg') and t.is_hidden('#reportSend'), '直している途中で前の送信が届いたら、直した点数まで確定したように見せない')
    t = direct('403'); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    pins[0] = 0; n = len(calls); t.evaluate("for(let i=0;i<5;i++)dispatchEvent(new Event('online'))"); t.wait_for_timeout(900)
    ok(len(calls) == n + 1, '電波の合図が続けて来ても、同時に何度も送らない')
    for _ in range(4): t.evaluate("dispatchEvent(new Event('online'))"); t.wait_for_timeout(400)
    reads = [0]; t.on('request', lambda q: reads.__setitem__(0, reads[0] + (q.url.endswith('/state')))); t.wait_for_timeout(11500)
    ok(reads[0] == 0, '止めたあとは、送り直しのための読み取りもしない')
    api.get(srv + 'reset'); put(reported=True); t = page(); t.click('#t-team'); t.click('[data-pick="4"]')
    ok('第2ラウンド' in t.inner_text('.next'), '送信済み・確認待ちの試合の次へ進める')
    # ---- レビュー098 ----
    t = direct('net'); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    raw = t.evaluate("(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('tk_outbox_proto:'));return [k,localStorage.getItem(k)]})()")
    t.click('[data-out=edit]'); t.fill('#reportB', '49'); t.click('#reportSend'); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    t.evaluate("([k,v])=>localStorage.setItem(k,v)", raw)   # 別のタブが、前の点数を書き戻した
    ok('自分 49点' in t.inner_text('#pendBar') and len(held(t)) == 2, '前の点数が書き戻っても、新しい点数だけを使う')
    t.click('[data-out=drop]'); t.click('[data-out=drop]'); mode[0] = 'ok'; calls.clear(); t.reload(); t.wait_for_timeout(900); t.evaluate("dispatchEvent(new Event('online'))"); t.wait_for_timeout(700)
    ok(not calls and t.is_hidden('#pendBar'), '新しい点数を消したあと、書き戻った前の点数が送られない')
    t = off(); t.evaluate("Storage.prototype.setItem=function(){throw Error('full')};Storage.prototype.removeItem=function(){};0"); t.click('[data-out=edit]'); t.fill('#reportB', '49'); t.click('#reportSend'); t.wait_for_selector('#reportMsg.bad')
    ok('前に入れた点数も消せていない' in t.inner_text('#reportMsg'), '保存も削除もできないときは、前の点数が残っていると知らせる')
    # ---- 端末に保存できない ----
    t = ready(4); t.evaluate("Storage.prototype.setItem=function(){throw Error('full')};0"); api.get(srv + 'fail?ms=60000'); send(t, 50, 32); t.wait_for_selector('#reportMsg.bad'); t.click('#reportCancel')
    ok('この画面を閉じると消えます' in t.inner_text('#pendBar').replace('\n', ''), '端末に保存できないときは、そう知らせる')
    # ---- 終わり ----
    every = {i: (50, 40, 'v' + i) for i in BASE}
    t = ready(4, scores={k: v for k, v in every.items() if k in ('m1', 'm3', 'm5')})
    ok('すべて' in t.inner_text('.next') and '位' in t.inner_text('.next') and t.is_visible('.next [data-go=rank]'), '自分の試合が全部終わったら、順位と「順位を見る」')
    put(scores=every, finished=True); sync(t)
    ok('最終' in t.inner_text('.next') and not t.locator('#mineBody .cm-plan').count(), '大会が終わったら最終順位を出し、コート図はしまう')
    ok(not errors, 'エラーなし ' + str(errors[:1]))
print(f'{sum(res)}/{len(res)}')
raise SystemExit(0 if all(res) else 1)
