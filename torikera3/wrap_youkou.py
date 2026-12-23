"""要項（youkou-ex.html・youkou-bg.html）の日本語の改行位置を整える。文を直したあとに python3 wrap_youkou.py を実行する（何度実行しても同じ）。
画面と同じ決まり（core.js の BudouX の処理）で、文節の切れ目に <wbr> を入れ、短い括弧はまとめる。"""
import asyncio, pathlib, re
from playwright.async_api import async_playwright
H = pathlib.Path(__file__).resolve().parent
core = (H / 'src/core.js').read_text(encoding='utf8'); a = core.index('(() => {\n  const M = BUDOUX_JA'); JS = (H / 'src/jpbreak.js').read_text(encoding='utf8') + core[a:core.index('})();', a) + 5]
CSS = 'main,header,footer{word-break:keep-all;overflow-wrap:anywhere}.nb{white-space:nowrap}'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page()
        for f in ('youkou-ex.html', 'youkou-bg.html'):
            s = (H / f).read_text(encoding='utf8').replace('<wbr>', '')
            while True:
                t = re.sub(r'<span class="(?:jb|nb)">([^<]*)</span>', r'\1', s)
                if t == s: break
                s = t
            i, j = s.index('<main>') + 6, s.index('</main>')
            await pg.set_content('<body><main>' + s[i:j] + '</main></body>')
            await pg.evaluate('() => { ' + JS + ' }')
            body = await pg.evaluate("document.querySelector('main').innerHTML")
            s = s[:i] + body + s[j:]
            if CSS not in s: s = s.replace('</style>', CSS + '\n</style>', 1)
            (H / f).write_text(s, encoding='utf8')
        await b.close()
asyncio.run(main())
