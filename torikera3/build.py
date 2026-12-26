"""トリケラスリー2歩目 エントリー：src/ から公開用のページを組み立てる。
使い方：python3 build.py 版番号（例：2026.11.30-1）
- index.html        参加者のエントリー画面
- admin/index.html  運営画面
直すのは src/ の中だけ。index.html と admin/index.html は直接直さない。
"""
import sys, pathlib, re
VER = sys.argv[1] if len(sys.argv) > 1 else '2026.11.30-1'
H = pathlib.Path(__file__).resolve().parent
S = H / 'src'
r = lambda n: (S / n).read_text(encoding='utf8')
# 文字（Webフォント）は画面を出したあとで読む。読み終わるまでは端末の文字で出し、届いたら差し替える（電波が弱くても白い画面で待たせない）
FONT_CSS = 'https://fonts.googleapis.com/css2?family=BIZ+UDPGothic:wght@400;700&family=M+PLUS+1p:wght@800;900&display=swap'
FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
         f'<link rel="preload" as="style" href="{FONT_CSS}" onload="this.onload=null;this.rel=\'stylesheet\'"><noscript><link rel="stylesheet" href="{FONT_CSS}"></noscript>')

# Firebase を早く読み込むための下準備（版は core.js の FB_VER に合わせる）
FB_VER = re.search(r"const FB_VER = '([^']+)'", r('core.js')).group(1)
FB = f'https://www.gstatic.com/firebasejs/{FB_VER}/'
PRE = ('<link rel="preconnect" href="https://www.gstatic.com" crossorigin><link rel="preconnect" href="https://firestore.googleapis.com" crossorigin>'
       f'<link rel="modulepreload" href="{FB}firebase-app.js"><link rel="modulepreload" href="{FB}firebase-firestore.js">')
if re.search(r"const APPCHECK_KEY = '[^']+'", r('core.js')): PRE += f'<link rel="modulepreload" href="{FB}firebase-app-check.js">'

def page(title, body, js, extra='', css=''):
    core = r('dayrules.js') + '\n' + r('jpbreak.js') + '\n' + r('core.js').replace('@@VER@@', VER)
    return f'''<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<meta name="theme-color" content="#fdf3c4">
<title>{title}</title>
<meta name="description" content="2027年3月27日（土）北島町 北公園で開くモルック大会「トリケラスリー2歩目」のエントリー">
<meta property="og:title" content="{title}">
<meta property="og:description" content="2027年3月27日（土）北島町 北公園。エキスパートの部・ビギナーの部">
{PRE}
{FONTS}
<script>try{{var t=localStorage.getItem('t3_theme');document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var z=Number(localStorage.getItem('t3_fs'));if(z)document.documentElement.dataset.fs=z}}catch(e){{}}</script>
<style>
{r('style.css')}
{css}
</style>
</head>
<body>
{body.replace('@@VER@@', VER)}
<script type="module">
{core}
{extra}
{js}
</script>
</body>
</html>
'''

# 版の確認用の小さなファイル（参加者の画面と運営画面のそれぞれの場所に置く）
(H / 'version.json').write_text('{"v":"%s"}\n' % VER, encoding='utf8')
(H / 'admin').mkdir(exist_ok=True)
(H / 'admin' / 'version.json').write_text('{"v":"%s"}\n' % VER, encoding='utf8')
(H / 'index.html').write_text(page('トリケラスリー2歩目 エントリー', r('entry.html'), r('entry.js')), encoding='utf8')
(H / 'admin').mkdir(exist_ok=True)
(H / 'admin' / 'index.html').write_text(page('トリケラスリー2歩目 エントリー 運営', r('admin.html'), r('admin.js'), r('xlsx.js')), encoding='utf8')
print('built', VER)

# 大会当日：参加者の当日ページ（taikai/）と当日の運営画面（taikai/admin/）
DAY = H / 'taikai'
(DAY / 'admin').mkdir(parents=True, exist_ok=True)
(DAY / 'version.json').write_text('{"v":"%s"}\n' % VER, encoding='utf8')
(DAY / 'admin' / 'version.json').write_text('{"v":"%s"}\n' % VER, encoding='utf8')
DC = r('engine.js') + '\n' + r('daycommon.js')
(DAY / 'index.html').write_text(page('トリケラスリー2歩目 大会ページ', r('day.html'), r('day.js'), DC, r('dstyle.css')), encoding='utf8')
(DAY / 'admin' / 'index.html').write_text(page('トリケラスリー2歩目 当日の運営', r('dadmin.html'), r('dadmin.js'), DC + '\n' + r('xlsx.js'), r('dstyle.css')), encoding='utf8')
print('built day', VER)

# エミュレーター用：ルールの全文（持ち主は試験用の owner@example.com）を emu/firestore.rules に書き出す
import re
_core = r('core.js'); _day = r('dayrules.js')
_rules = re.search(r"const RULES = `(.*?)`;", _core, re.S).group(1)
_dayr = re.search(r"const DAY_RULES = `(.*?)`;", _day, re.S).group(1)
_no = re.search(r"const RULES_NO = (\d+)", _core).group(1)
_gm = re.search(r"const GENERAL_MS_IN_RULES = (\d+)", _core).group(1)
_mu = re.search(r"const MEM_UNTIL = (\d+)", _core).group(1)
_rules = _rules.replace('${MEM_UNTIL}', _mu)
_rules = _rules.replace('${DAY_RULES}', _dayr).replace('${RULES_NO}', _no).replace('${GENERAL_MS_IN_RULES}', _gm).replace('__OWNER__', 'owner@example.com')
assert '${' not in _rules, 'ルールに埋め込みが残っています'
(H / 'emu').mkdir(exist_ok=True)
(H / 'emu' / 'firestore.rules').write_text(_rules, encoding='utf8')
print('built emu rules', _no)
