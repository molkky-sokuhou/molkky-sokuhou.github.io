#!/usr/bin/env python3
"""みんもるを組み立てる： python3 build.py 版番号 [出力先]
   src/ から 参加者画面（index.html）・運営画面（admin/index.html）・試し（preview.html）を作る"""
import sys, os, json
ver = sys.argv[1] if len(sys.argv) > 1 else 'dev'
out = sys.argv[2] if len(sys.argv) > 2 else 'out'
here = os.path.dirname(os.path.abspath(__file__))
src = lambda f: open(os.path.join(here, 'src', f), encoding='utf-8').read()
cfg_path = os.path.join(here, 'firebase-config.json')
fb = open(cfg_path, encoding='utf-8').read().strip() if os.path.exists(cfg_path) else 'null'
js = '\n'.join(src(f) for f in ['engine.js', 'backend.js', 'core.js', 'ops.js', 'ui.js', 'app.js', 'admin.js', 'cards.js'])
js = js.replace("'__VER__'", json.dumps(ver)).replace('__FBCONFIG__', fb)
js = '\n'.join(l for l in js.split('\n') if not l.startswith("if (typeof module !== 'undefined')"))
css = src('style.css')
def page(flag, title, meta=''):
    return f'''<!doctype html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="format-detection" content="telephone=no">
<title>{title}</title>
{meta}<style>{css}</style>
<script>try{{var t=JSON.parse(localStorage.getItem('mm_theme'));if(!t)t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';document.documentElement.dataset.theme=t;document.documentElement.dataset.fs=String(JSON.parse(localStorage.getItem('mm_fs'))||0);}}catch(e){{}}</script>
</head><body>
<div id="app"><div class="wrap" style="padding:40px 14px">読み込んでいます…</div></div>
<div id="toast" class="toast" role="status" aria-live="polite" hidden></div>
<script>{flag}
{js}
boot();</script>
</body></html>
'''
os.makedirs(os.path.join(out, 'admin'), exist_ok=True)
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(page('', 'みんもる'))
open(os.path.join(out, 'admin', 'index.html'), 'w', encoding='utf-8').write(page('window.__ADMIN=true;', 'みんもる 運営'))
open(os.path.join(out, 'preview.html'), 'w', encoding='utf-8').write(page('window.__PREVIEW=true;', 'みんもる（試し）', '<meta name="claude:search" content="週末に集まって遊ぶモルック大会の進行システムの試し版。運営が人数・形式（総当たり・組分け・ラウンド・トーナメント）・試合の形を選んで公開し、参加者は当日のPINで結果を入力して順位を見る。砂利コートの地に赤い極太見出しのスマホ画面。">\n'))
for p in ['', 'admin']:
    open(os.path.join(out, p, 'version.json'), 'w').write(json.dumps({'v': ver}))
print('built', ver, '->', out)
