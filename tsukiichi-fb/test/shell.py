# 版2026.12.22-3：画面の骨組み（下のメニューが浮かない）と、運営タブの並び（準備→受付→チーム→試合→記録→システム）
# node test/server.js と python3 -m http.server 8766 を tsukiichi-fb から起動（別のポートは FAKE_PORT / WEB_PORT）
import os, pathlib, re
from playwright.sync_api import sync_playwright
FP, WP = os.environ.get('FAKE_PORT', '8765'), os.environ.get('WEB_PORT', '8766')
srv, R, E = f'http://localhost:{FP}/', 'staff/proto', 'staff/proto/events/e1'
res = []
def ok(c, label): res.append(bool(c)); print(('OK ' if c else 'NG ') + label)
src = pathlib.Path(__file__).resolve().parent.parent / 'src'
bad = [f.name for f in src.iterdir() if f.suffix in ('.css', '.html', '.js') and re.search(r'position:\s*fixed', re.sub(r'/\*.*?\*/', '', f.read_text(encoding='utf8'), flags=re.S))]
ok(not bad, '画面の下に fixed で固定したものがない ' + str(bad))
BOT = "(s=>Math.round(document.querySelector(s).getBoundingClientRect().bottom))"
with sync_playwright() as p:
    b = p.chromium.launch(); errors = []; api = b.new_context().request
    def seed(status='open'):
        api.get(srv + 'reset')
        fin = dict(final=dict(date='2026-12-19', standings=[dict(no=1, name='A', members=['はる'], total=90, played=1, rank=1), dict(no=2, name='B', members=['ゆい'], total=80, played=1, rank=2)])) if status == 'closed' else {}
        ros = {R + '/roster/p%d' % i: {'name': '名前%d' % i} for i in range(1, 31)}
        api.post(srv + 'seed', data={R: {'currentEvent': 'e1'}, E: dict(status=status, name='試験', date='2026-12-19', rev='v0', shown=True, closedAt=1000, assign={'p1': 1, 'p2': 2}, tm={'t1': {'name': 'A'}, 't2': {'name': 'B'}}, mt={'m1': dict(a=1, b=2, c=1, r=1, k=1, ta=90, tb=80)}, **fin), E + '/checkins/p1': {'name': '名前1'}, E + '/checkins/p2': {'name': '名前2'}, **ros})
    def page(path, w=390, h=812, touch=True, init=''):
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); t = c.new_page()
        t.on('pageerror', lambda e: errors.append(e.stack)); t.set_default_timeout(9000)
        t.add_init_script(f"window.__FAKE_URL='http://localhost:{FP}';localStorage.setItem('tk_devName','t');" + init); t.goto(f'http://127.0.0.1:{WP}/{path}')
        if path: t.wait_for_function("window.__tk && __tk.S.events.e1 && __tk.S.cur==='e1'")
        t.wait_for_timeout(900); return t
    seed(); a = page('admin/')
    ok([x.split()[0] for x in a.locator('.nb').all_inner_texts()] == ['準備', '受付', 'チーム', '試合', '記録', 'システム'], '運営タブは使う順')
    for ph in ['set', 'entry', 'team', 'game', 'rec', 'sys']:
        a.click(f'.nb[data-ph={ph}]'); a.wait_for_timeout(80)
        a.evaluate("document.querySelector('#scroller').scrollTop=1e6"); a.wait_for_timeout(60)
        r = a.evaluate(f"({{nav:{BOT}('#bnav'),h:innerHeight,x:document.querySelector('#scroller').scrollWidth-document.querySelector('#scroller').clientWidth,last:document.querySelector('[data-vercheck]:not(#lock *)').getBoundingClientRect().bottom,top:document.querySelector('#bnav').getBoundingClientRect().top}})")
        ok(r['nav'] == r['h'] and r['x'] <= 0 and r['last'] <= r['top'], f'{ph}：メニューは画面の下・横にはみ出さない・最後まで読める {r}')
    a.click('.nb[data-ph=rec]'); ok(a.evaluate("document.querySelector('#scroller').scrollTop") == 0, 'タブを変えると上から')
    # iPhone で起きること：画面の高さ（812）が本当の画面（874）より62短いまま。body は 100lvh（874）になる
    a.add_style_tag(content='body{height:874px !important}')
    ok(a.evaluate(BOT + "('#bnav')") == 874, '高さが短く伝わっても、メニューは本当の画面の下まで届く')
    a.evaluate("document.querySelector('#ov').hidden=false;document.querySelector('#sheet').innerHTML='<h2>x</h2>'"); ok(a.evaluate(BOT + "('#sheet')") == 874, '確認の画面も下まで届く')
    a.evaluate("document.querySelector('#ov').hidden=true"); a.focus('#recQ'); a.wait_for_timeout(200); ok(a.is_hidden('#bnav'), '文字を入れている間はメニューをしまう')
    a.evaluate("window.scrollTo(0,62)"); a.evaluate("document.activeElement.blur()"); a.wait_for_timeout(800)
    ok(a.is_visible('#bnav') and a.evaluate('window.pageYOffset') == 0 and a.evaluate(BOT + "('#bnav')") == 874, '閉じたらメニューが戻り、ずれたページの位置も戻る')
    s = page('admin/', init="Object.defineProperty(navigator,'standalone',{value:true});"); ok(s.evaluate("document.documentElement.classList.contains('app')"), 'ホーム画面から開いたら分かる')
    # 中身の置き場所
    a = page('admin/')
    a.click('.nb[data-ph=game]'); ok(a.is_visible('#finishGame') and a.locator('text=大会終了・結果確定').count() == 1, '「大会を終える」は試合タブだけ')
    ok(a.is_hidden('#goPrep'), '受付中は「次の大会の準備へ」を出さない')
    seed('closed'); a = page('admin/'); a.click('.nb[data-ph=game]'); a.click('#goPrep')
    ok(a.get_attribute('.nb[data-ph=set]', 'aria-current') == 'page' and a.is_visible('#evNew'), '終わったら「次の大会の準備へ」→ 準備タブで次の回を始められる')
    a.click('.nb[data-ph=rec]'); ok(a.locator('#ph-other .box h2').first.inner_text() == '過去の結果' and a.locator('#cardEvent option').count() == 1 and a.is_visible('#pastCard'), '過去の結果は記録タブのいちばん上。終わったばかりの回も選べる')
    # 参加者画面
    seed(); a = page('admin/'); a.wait_for_function("__tk.S.pub"); v = page('')
    for w, h in [(320, 568), (390, 812), (430, 932)]:
        v.set_viewport_size({'width': w, 'height': h})
        for t in ['team', 'match', 'rank', 'rules']:
            v.click('#t-' + t); v.evaluate("document.querySelector('#scroller').scrollTop=1e6"); v.wait_for_timeout(50)
            r = v.evaluate(f"({{nav:{BOT}('#tabs'),h:innerHeight,x:document.querySelector('#scroller').scrollWidth-document.querySelector('#scroller').clientWidth,hd:Math.round(document.querySelector('header').getBoundingClientRect().top),ver:document.querySelector('.mk-ver').getBoundingClientRect().bottom,top:document.querySelector('#tabs').getBoundingClientRect().top}})")
            if not (r['nav'] == h and r['x'] <= 0 and r['hd'] == 0 and r['ver'] <= r['top']): ok(False, f'参加者 {w} {t} {r}')
    ok(True, '参加者画面：3つの大きさ・4つのタブで、メニューは下、帯は上のまま')
    v.click('#t-rules'); v.click('.toc a[href="#r-faq"]'); v.wait_for_timeout(900)
    r = v.evaluate("[document.querySelector('#r-faq').getBoundingClientRect().top,document.querySelector('header').getBoundingClientRect().bottom]"); ok(r[0] >= r[1] - 1 and v.evaluate("document.querySelector('#scroller').scrollTop") > 100, '目次から飛ぶと、見出しが帯の下に出る ' + str(r))
    d = page('', 1200, 800, False); ok(d.evaluate(BOT + "('#tabs')") == 800, 'パソコンでも下')
    ok(not errors, 'エラーなし ' + str(errors[:1]))
print(f'{sum(res)}/{len(res)}')
raise SystemExit(0 if all(res) else 1)
