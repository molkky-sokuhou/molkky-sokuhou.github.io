# 参加者画面「順位・全試合」（大会中）。12チーム・8ラウンド。表示・いまのラウンド・開いた行・終了への切り替わり・幅
import json, shutil, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
OUT=sys.argv[1] if len(sys.argv)>1 else ''
res=[]
def ok(c,l): res.append(bool(c)); print(('OK ' if c else 'NG ')+l)
N=12; names=['マルック','ありえす','けんじ','さくら','たろう','ゆうと','りくちゃん','あおい','ひなた','そら','みお','だいちゃん','かずま','なお','ともや','しょうた','まな','ゆい','こうじ','えみ','けいすけ','ちひろ','のぶ','あやか','てつ','まさ','ふみ','れん','はるか','じゅん','さとし','みき','ごう','くみ','よしお','あき']
teams=[dict(no=i+1,name=chr(65+i)) for i in range(N)]
players=[dict(name=n,team=i%N+1) for i,n in enumerate(names)]
def pairs(r):
    a=list(range(1,N+1))
    for _ in range(r-1): a.insert(1,a.pop())
    return [(a[i],a[N-1-i]) for i in range(N//2)]
def matches(done):
    out=[];k=0
    for r in range(1,9):
        for c,(a,b) in enumerate(pairs(r),1):
            k+=1; h=k<=done
            out.append(dict(id='m%d'%k,cycle=1,round=r,wave=1,court=c,a=a,b=b,totalA=(k*7)%60+30 if h else '',totalB=(k*11)%60+25 if h else ''))
    return out
def table(ms):
    s={t['no']:dict(no=t['no'],name=t['name'],played=0,total=0,members='・'.join(p['name'] for p in players if p['team']==t['no'])) for t in teams}
    for m in ms:
        if m['totalA']!='':
            for n,v in ((m['a'],m['totalA']),(m['b'],m['totalB'])): s[n]['played']+=1; s[n]['total']+=v
    rows=sorted(s.values(),key=lambda x:(-(x['played']>0),-x['total'],x['no']))
    for i,x in enumerate(rows): x['avg']=round(x['total']/x['played'],1) if x['played'] else 0; x['rank']=(rows[i-1]['rank'] if i and rows[i-1]['total']==x['total'] else i+1) if x['played'] else None
    return rows
state={}
def put(done,**k):
    ms=matches(done); state.clear(); state.update(teams=teams,players=players,matches=ms,standings=table(ms),settings={'開催日':'2027-01-31'},**k)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=shutil.which('chromium')); errs=[]
    html=Path(__file__).resolve().parents[1]/'index.html'
    def mk(path='',w=375):
        v=b.new_context(viewport=dict(width=w,height=812)).new_page(); v.set_default_timeout(5000); v.on('pageerror',lambda e:errs.append(str(e)))
        v.add_init_script("window.__FAKE_URL='http://localhost:8765'")
        v.route('**/*',lambda r:r.abort()); v.route('http://localhost:8765/',lambda r:r.fulfill(path=html)); v.route('http://localhost:8765/?*',lambda r:r.fulfill(path=html))
        v.route('**/state',lambda r:r.fulfill(json=dict(docs={'public/tsukiichi_proto':dict(body=json.dumps(dict(state=state)))})))
        v.goto('http://localhost:8765/'+path); v.wait_for_function("document.querySelector('#rankBody').textContent.length>5"); v.wait_for_timeout(400); return v
    def again(v): v.click('#headReload'); v.wait_for_timeout(500)
    put(15); v=mk()
    ok(v.locator('#tabs button').all_inner_texts()==['自分の\n試合','順位・\n全試合','会場・\nルール'],'下のメニューは3つ')
    v.locator('[data-pick="3"]').click(); v.click('#t-rank')
    ok(v.locator('.rlist>li').count()==12 and '首位' in v.inner_text('#rankBody'),'大会中の順位に12チームと首位との差')
    ok(v.locator('.rlist li.mine').count()==1,'自分のチームに印')
    v.click('[data-lo="3"]'); g=v.locator('.rlist .g')
    ok(g.count()==8 and v.locator('.rlist .g.yet').count()==len([m for m in state['matches'][15:] if 3 in (m['a'],m['b'])]),'チームを押すと8試合。まだの試合はコート番号')
    own=[(m['totalA'],m['totalB']) if m['a']==3 else (m['totalB'],m['totalA']) for m in state['matches'][:15] if 3 in (m['a'],m['b'])]
    ok(v.locator('.rlist .g:not(.yet) .p').all_inner_texts()==['%d - %d'%x for x in own],'点数は、開いたチームが左')
    if OUT: v.screenshot(path=OUT+'/rank.png',full_page=True)
    v.click('[data-rv=round]')
    ok('第3ラウンド' in v.inner_text('.rhead') and '3 / 6試合終了' in v.inner_text('.rhead'),'ラウンド別は、いまのラウンド（3）から開く')
    ok(v.locator('.mlist>li').count()==6 and v.locator('.mlist .cn').all_inner_texts()==list('123456'),'6試合とコート番号')
    if OUT: v.screenshot(path=OUT+'/round.png',full_page=True)
    v.click('[data-lr="1-3"]'); put(18); again(v)
    ok('第4ラウンド' in v.inner_text('.rhead'),'いまのラウンドを見ている人は、終わると次のラウンドへ進む')
    v.click('[data-lr="1-1"]'); put(19); again(v)
    ok('第1ラウンド' in v.inner_text('.rhead'),'前のラウンドを選んだ人は、更新が来ても動かない')
    v.click('#t-team'); v.click('#t-rank')
    ok('第4ラウンド' in v.inner_text('.rhead'),'タブを開き直すと、いまのラウンドに戻る')
    v.click('[data-rv=rank]'); ok(v.locator('.rlist .g').count()==8,'更新のあとも、開いたチームは開いたまま')
    for w in (320,375,430):
        v.set_viewport_size(dict(width=w,height=812))
        for big in (False,True):
            v.evaluate("b=>document.documentElement.classList.toggle('bigtext',b)",big)
            for view in ('rank','round'):
                v.click('[data-rv=%s]'%view)
                ok(v.evaluate("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('#rankBody *')].every(e=>e.getBoundingClientRect().right<=innerWidth+1)"),f'はみ出さない 幅{w} 大きい文字{big} {view}')
                if OUT and w==320 and big: v.screenshot(path=OUT+f'/big_{view}.png')
    v.evaluate("document.documentElement.classList.remove('bigtext')"); v.set_viewport_size(dict(width=375,height=812))
    v.click('[data-rv=round]'); v.evaluate("document.documentElement.setAttribute('data-theme','dark')")
    if OUT: v.screenshot(path=OUT+'/dark.png')
    # 全試合終了→結果確定
    put(48); again(v); v.click('#t-team'); v.click('#mineBody [data-go=rank]')
    ok(v.locator('[data-rv=rank]').get_attribute('aria-pressed')=='true','「順位を見る」からは順位が開く')
    put(48,finished=True); again(v)
    ok('最終順位' in v.inner_text('#rankBody') and v.locator('[data-ro]').count()==12,'大会終了で最終順位に切り替わる')
    v.click('[data-rv=round]'); ok(v.locator('.rm').count()==6,'終了後のラウンド別も今までどおり')
    # 抽選前・対戦表なし・前のリンク
    state.clear(); state.update(teams=[],players=[],matches=[],standings=[],settings={}); again(v)
    ok('抽選後に' in v.inner_text('#rankBody'),'抽選前は案内だけ')
    put(0); state['matches']=[]; again(v); v.click('#t-rank')
    ok(v.locator('[data-rv]').count()==0 and v.locator('.rlist>li').count()==12,'対戦表がまだのときは切り替えを出さない')
    put(15); w=mk('?tab=match')
    ok(w.is_visible('#p-rank') and '第3ラウンド' in w.inner_text('.rhead'),'前の「試合・コート」へのリンクは、ラウンド別が開く')
    for m in state['matches'][24:]: m['cycle']=2; m['round']-=4
    again(w); ok('2巡1' in w.inner_text('.rchips') and w.locator('.rchips button').count()==8,'2巡目があるときは巡も出る')
    # チャッピー114：チームを開いたまま確定
    z=mk(); z.click('#t-rank'); z.click('[data-lo="3"]'); put(48,finished=True); again(z)
    c=z.locator('[data-ro="3"]').get_attribute('aria-expanded')=='true'; z.click('[data-ro="5"]')
    ok(c and z.locator('[data-ro="5"]').get_attribute('aria-expanded')=='true' and z.locator('.rlist .rg').count()==1,'チームを開いたまま確定しても開いたまま。別のチームにも変えられる')
    # チャッピー113：回の切り替わり・結果確定への引き継ぎ
    def day(d,ev): state['settings']={'開催日':d}; state['reportEvent']=ev
    def opened(): return v.locator('.rlist .rg').count()
    put(15); day('2027-01-31','ev1'); again(v); v.click('#t-rank'); v.click('[data-rv=rank]')
    if not opened(): v.click('[data-lo="3"]')
    v.click('[data-rv=round]'); v.click('[data-lr="1-1"]')
    ok('いまの第3ラウンドに戻る' in v.inner_text('.rhead'),'ほかのラウンドを見ているときは、いまのラウンドへ戻るボタン')
    v.set_viewport_size(dict(width=320,height=812)); v.evaluate("document.documentElement.classList.add('bigtext')")
    ok(v.evaluate("(()=>{const a=document.querySelector('.rhead .btn').getBoundingClientRect();return [...document.querySelectorAll('.rhead .t,.rhead .cnt,.rhead small')].every(e=>{const g=document.createRange();g.selectNodeContents(e);return [...g.getClientRects()].every(r=>r.right<=a.left||r.bottom<=a.top||r.left>=a.right||r.top>=a.bottom)}) && a.right<=innerWidth})()"),'戻るボタンが文字に重ならない（幅320・大きい文字）')
    if OUT: v.screenshot(path=OUT+'/away.png')
    v.evaluate("document.documentElement.classList.remove('bigtext')"); v.set_viewport_size(dict(width=375,height=812))
    v.click('.rhead [data-lr]'); ok('第3ラウンド' in v.inner_text('.rhead .t') and not v.locator('.rhead [data-lr]').count(),'押すと、いまのラウンドに戻る')
    put(20); day('2027-01-31','ev1'); again(v); ok('第4ラウンド' in v.inner_text('.rhead .t'),'戻ったあとは、また自動で進む')
    v.click('[data-lr="1-1"]')
    put(9); day('2027-01-31','ev2'); again(v); v.click('#t-rank')
    ok(v.locator('[data-rv=rank]').get_attribute('aria-pressed')=='true' and opened()==0,'同じ日の別の回へ直接変わっても、開いたチームを持ち越さない')
    v.click('[data-rv=round]'); ok('第2ラウンド' in v.inner_text('.rhead .t'),'同じく、選んだラウンドも持ち越さない')
    v.click('[data-lr="1-6"]'); put(33); day('2027-01-31','ev2'); again(v); a=v.inner_text('.rhead .t'); put(37); day('2027-01-31','ev2'); again(v)
    ok(a=='第6ラウンド'==v.inner_text('.rhead .t'),'選んだ第6ラウンドは、第6・第7へ進んでもそのまま')
    v.click('#t-team'); v.click('#t-rank'); ok('第7ラウンド' in v.inner_text('.rhead .t'),'開き直すと第7ラウンド')
    v.click('[data-lr="1-8"]'); put(30); day('2027-01-31','ev2'); state['matches']=state['matches'][:36]; again(v)
    ok('第6ラウンド' in v.inner_text('.rhead .t'),'組み替えで選んだラウンドがなくなったら、いまのラウンド')
    put(48); day('2027-01-31','ev2'); again(v); ok('第8ラウンド' in v.inner_text('.rhead .t') and not v.locator('.rhead [data-lr]').count(),'全試合が終わっても第8ラウンドのまま')
    put(48,finished=True); day('2027-01-31',''); again(v)
    ok(v.locator('[data-rr="1-8"]').get_attribute('aria-pressed')=='true' and v.locator('.rm').count()==6,'ラウンド別を開いたまま結果が確定しても、第8ラウンドのまま')
    v.click('#t-team'); v.click('#mineBody [data-go=rank]'); ok(v.locator('[data-ro]').count()==12,'「大会結果を見る」からは最終順位')
    v.click('[data-ro="3"]'); v.click('[data-rv=round]'); v.click('[data-rr="1-6"]')
    fin=dict(date='2027-01-31',standings=[dict(x) for x in state['standings']],matches=[dict(c=m['cycle'],r=m['round'],a=m['a'],b=m['b'],ta=m['totalA'],tb=m['totalB']) for m in state['matches']])
    state.clear(); state.update(teams=[],players=[],matches=[],standings=[],settings={'開催日':'2027-02-28'},previousResult=fin); again(v); v.click('#t-rank')
    ok('前回の大会結果' in v.inner_text('#rankBody') and v.locator('[data-ro]').count()==12 and opened()==0,'次の回の受付中は、前回の結果を順位から')
    v.click('[data-ro="3"]'); v.click('[data-rv=round]'); v.click('[data-rr="1-6"]')
    put(3); day('2027-02-28','ev3'); again(v); v.click('#t-rank')
    ok(v.locator('[data-lo]').count()==12 and opened()==0,'次の回の抽選後は、順位から。前回開いたチームは閉じている')
    v.click('[data-rv=round]'); ok('第1ラウンド' in v.inner_text('.rhead .t'),'次の回は第1ラウンドから')
    put(48,finished=True); day('2027-02-28',''); x=mk('?tab=match'); ok(x.locator('.rm').count()==6,'結果確定後の前のリンクもラウンド別')
    put(15); y=mk('#match'); ok('第3ラウンド' in y.inner_text('.rhead'),'#match でもラウンド別')
    ok(not errs,'エラーなし '+str(errs)); print('合計',sum(res),'/',len(res)); b.close()
