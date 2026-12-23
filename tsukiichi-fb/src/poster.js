// ===== 案内ポスター（運営だけ）。開催日・時間・場所・参加費は「大会の案内」から、下の文は conf/info の「ポスター文」「ポスター申込」から。端末の中で描く。形は2つ：SNS用（3:4。インスタは縦長の画像を3:4に切るので、A4だと題字の上とQRの下が欠ける）と、印刷用（A4・300dpi） =====
const PO_TEXT = { 'ポスター文': '小島うどんチームと合同開催/ミニ大会開催予定\n指導員6名在籍してるので初心者の方も大歓迎！！\n小学生もガンガン投げてますよ。家族で参加大歓迎。', 'ポスター申込': '参加希望の方はインスタのDMください。\n県内の方も県外の方もお待ちしております！' };
const PO_R = '"M PLUS Rounded 1c","Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif', PO_P = '"Mochiy Pop One","Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif', PO_G = '"Noto Sans JP","Noto Sans CJK JP","Hiragino Sans",sans-serif';
const PO_QR = 'izumi_molkky'; // poster/qr.png の飛び先
let poImgs = null, poCss = null;
const poWait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
function poImages() {
  const one = (n) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(n)); i.src = '../poster/' + n + '?v=2'; });
  if (!poImgs) { poImgs = Promise.all([one('bg.jpg'), one('qr.png')]); poImgs.catch(() => { poImgs = null; }); }
  return poImgs;
}
/* 書体はポスターを開いたときだけ読む。使う文字の分がそろってから描く */
function poFonts(text) {
  if (!poCss) {
    poCss = new Promise((ok, no) => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.onload = ok; l.onerror = () => { l.remove(); no(new Error('font')); }; l.href = 'https://fonts.googleapis.com/css2?family=M+PLUS+Rounded+1c:wght@700&family=Mochiy+Pop+One&family=Noto+Sans+JP:wght@900&display=swap'; document.head.appendChild(l); });
    poCss.catch(() => { poCss = null; });
  }
  return poCss.then(() => Promise.all(['700 72px "M PLUS Rounded 1c"', '400 72px "Mochiy Pop One"', '900 72px "Noto Sans JP"'].map((f) => document.fonts.load(f, text)))).then((r) => { if (r.some((x) => !x.length)) throw new Error('font'); });
}
const poNow = () => { const o = { ...PO_TEXT }; Object.keys(o).forEach((k) => { if (S.info && S.info[k] != null) o[k] = String(S.info[k]); }); return o; };
/* 1行目は「県・市・地区」、2行目は会場名。会場名に県が入っていなければ住所から取る */
function poPlace(o) {
  const v = o['場所'].trim(), m = /^(\S*?[都道府県]\S*)[\s　]+(.+)$/.exec(v);
  if (m) return [m[1], m[2]];
  const a = /^(.*?[都道府県].*?[市郡区].*?)(?:[町村]|[0-9０-９]|$)/.exec(o['住所'].trim());
  return a ? [a[1], v] : [v];
}
function poDate(d) { const [y, m, dd] = String(d).split('-').map(Number); return y ? m + '月' + dd + '日(' + '日月火水木金土'[new Date(y, m - 1, dd).getDay()] + ')' : ''; }
const poLines = (s) => String(s).split('\n').map((x) => x.trim()).filter(Boolean);
function posterWords(tx) {
  const o = infoNow(), wide = (s) => s.replace(/&/g, '＆').replace(/〜/g, '～');
  return { title: o['大会名'], when: wide(poDate(o['開催日']) + o['時間']), place: poPlace(o).map(wide), addr: wide(o['住所']), fee: o['参加費'], notes: poLines(tx['ポスター文']), ask: poLines(tx['ポスター申込']) };
}
/* 中身の座標は A4 の幅（1624）で決め、3:4 では左右に 50 ずつ地面と白い枠を広げる。bg.jpg は 1724×2297 */
function posterDraw(w, bg, qr, a4) {
  const cv = document.createElement('canvas'), ex = a4 ? 0 : 49.375, k = a4 ? 2480 / 1624 : 2160 / (1624 + ex * 2); cv.width = a4 ? 2480 : 2160; cv.height = a4 ? 3508 : 2880;
  const c = cv.getContext('2d'); c.scale(k, k); c.translate(ex, 0); c.lineJoin = 'round'; c.textBaseline = 'alphabetic';
  /* 幅 max を超えたら横だけ縮める。base はふだんの横幅の割合。縁取りと影は元のポスターに合わせる */
  const T = (t, x, top, size, fam, wt, col, max, q = {}) => {
    c.save(); c.font = wt + ' ' + size + 'px ' + fam;
    const m = c.measureText(t), A = m.fontBoundingBoxAscent ?? size * .88, D = m.fontBoundingBoxDescent ?? size * .12;
    c.translate(x, top + (size + A - D) / 2); c.transform(1, 0, q.skew || 0, 1, 0, 0); c.scale(Math.min(q.base || 1, max / m.width), 1);
    const put = (dx, dy, f, s) => { if (s) { c.lineWidth = q.lw; c.strokeStyle = s; } if (s && q.under) c.strokeText(t, dx, dy); c.fillStyle = f; c.fillText(t, dx, dy); if (s && !q.under) c.strokeText(t, dx, dy); };
    if (q.sh) put(q.sh[0], q.sh[1], q.sh[2], q.lw && q.sh[2]);
    put(0, 0, col, q.lw && q.line); c.restore();
  };
  const blue = { base: .92, lw: 1.5, line: '#17506b', sh: [3, 3, '#3d5a66'] }, yel = { base: .92, lw: 7, line: '#3d5358', under: true, sh: [2, 3, '#3d5358'] };
  c.fillStyle = '#fff'; c.fillRect(-ex, 0, 1624 + ex * 2, 2300);
  c.drawImage(bg, -50, 0, 1724, 2298);
  T(w.title, 42, 36, 196, PO_G, 900, '#f00', 1348, { lw: 5, line: '#f00', sh: [7, 7, '#3f5558'] });
  T('開催', 1338, 240, 102, PO_G, 900, '#000', 204, { sh: [5, 5, '#5a7074'] });
  T('場所：', 56, 280, 72, PO_R, 700, '#12a5e6', 216, { ...blue, base: 1 });
  T(w.place[0], 272, 280, 72, PO_R, 700, '#12a5e6', 1040, { ...blue, base: .985 });
  if (w.place[1]) T(w.place[1], 272, 357, 72, PO_R, 700, '#12a5e6', 1296, { ...blue, base: .985 });
  T('住所：', 56, 434, 72, PO_R, 700, '#12a5e6', 216, { ...blue, base: 1 });
  T(w.addr, 272, 434, 72, PO_R, 700, '#12a5e6', 1296, { ...blue, base: .985 });
  T(w.when, 180, 566, 99, PO_P, 400, '#f00', 1245, { skew: -.105, sh: [5, 5, '#3f5558'] });
  c.save(); c.translate(940, 1380);
  const cl = new Path2D('M65 85C70 30 150 10 215 38C250 0 330 0 365 22C410-8 480 0 505 18C560-2 620 15 610 45C670 55 685 110 650 130C690 165 640 205 585 195C575 245 480 255 435 240C390 285 270 275 240 245C190 260 110 245 95 212C30 220-5 175 25 150C-20 125 10 80 65 85Z');
  c.fillStyle = '#ffc000'; c.fill(cl); c.strokeStyle = '#a9b35c'; c.lineWidth = 4; c.stroke(cl); c.restore();
  T('参加費', 1100, 1436, 70, PO_P, 400, '#000', 420); T(w.fee, 1112, 1530, 70, PO_P, 400, '#000', 420);
  c.fillStyle = '#fff'; c.fillRect(8 - ex, 1675, 1608 + ex * 2, 616); c.strokeStyle = '#6b6634'; c.lineWidth = 6; c.strokeRect(11 - ex, 1678, 1602 + ex * 2, 610);
  const list = (a, x, top, h, max, col, st) => { const pt = Math.min(76, h / a.length); a.forEach((t, i) => T(t, x, top + i * pt, Math.min(72, pt * .95), PO_R, 700, col, max, st)); };
  list(w.notes, 42, 1700, 240, 1548, '#12a5e6', blue);
  c.drawImage(qr, 54, 1968, 236, 236 * qr.height / qr.width);
  list(w.ask, 306, 1960, 164, 1290, '#fff21a', yel);
  T('泉鋼業㈱モルック部', 872, 2146, 74, PO_G, 900, '#ffb400', 663, { lw: 1.5, line: '#7a5a10', sh: [3, 3, '#6b5a30'] });
  return cv;
}
/* 投稿文（X・インスタ）：その年にまだ回がなければ「○年最初の」。タグは間を空けないと、Xで2つ目からリンクにならない */
function poPost(o) {
  const [y, m, d] = String(o['開催日']).split('-').map(Number); if (!y) return '';
  const past = Object.values(S.events).some((e) => e.status === 'closed' && e.final && String(e.final.date).startsWith(y + '-'));
  return (past ? '次の' : y + '年最初の') + o['大会名'] + 'は' + m + '/' + d + '日月火水木金土'[new Date(y, m - 1, d).getDay()] + '曜日に開催します。ご参加お待ちしてます♪\n#モルック #香川県高松市 #泉鋼業 #KAGAWA大会 #月いちモルック';
}
let poUrl = '';
function openPoster() {
  let base = poNow(), file = null, gen = 0, tm = 0;
  const o = infoNow(), keys = Object.keys(PO_TEXT), warn = [];
  if (INFO_KEYS.some(([k]) => { const el = $('if_' + k); return el && el.value.trim() !== (INFO_BASE[k] || '').trim(); })) warn.push('大会の案内に、まだ保存していない直しがあります。ポスターには保存した内容だけが入ります。');
  if (dateStale()) warn.push('開催日が、次の大会の日になっていません。先に大会の案内で直してください。');
  if (o['インスタ'].trim().replace(/^@/, '') !== PO_QR) warn.push('ポスターのQRコードは ' + PO_QR + ' に飛びます。大会の案内のインスタ（' + (o['インスタ'] || '空') + '）とちがいます。');
  $('sheet').innerHTML = '<h2 id="sheetTitle">案内ポスター</h2>' + warn.map((x) => '<p class="err">' + esc(x) + '</p>').join('') +
    '<label>画像の形<select class="input" id="poShape"><option value="sns">インスタ・X・LINE用（3:4）</option><option value="a4">印刷用（A4）</option></select></label>' +
    '<img id="poPreview" alt="案内ポスターの見本" hidden style="-webkit-touch-callout:default;-webkit-user-select:auto;user-select:auto;display:block;width:100%;height:auto;border:1px solid var(--line)">' +
    '<div class="actions"><button class="btn primary" type="button" id="poSave" disabled></button><button class="btn ghost" type="button" id="poClose">閉じる</button></div>' +
    '<p class="muted" id="poHelp" aria-live="polite"></p>' +
    '<div class="field"><label for="poPost">投稿の文（X・インスタ用。直してからコピーできます）</label><textarea class="input" id="poPost" rows="6"></textarea></div>' +
    '<div class="actions"><button class="btn" type="button" id="poCopy">投稿の文をコピー</button></div><p class="muted" id="poCopied" aria-live="polite"></p>' +
    '<h3 class="s">ポスターの文を直す</h3><div class="field"><label for="po_0">お知らせ（青い文字。1行ずつ改行）</label><textarea class="input" id="po_0" rows="6" maxlength="200"></textarea></div>' +
    '<div class="field" style="margin-top:10px"><label for="po_1">申し込みの案内（黄色い文字）</label><textarea class="input" id="po_1" rows="4" maxlength="120"></textarea></div>' +
    '<div class="actions"><button class="btn" type="button" id="poKeep" disabled>この文を次回も使う</button></div><p class="muted" id="poMsg" aria-live="polite"></p>' +
    '<p class="muted">開催日・時間・場所・住所・参加費は、「大会の案内」で直して保存すると変わります。</p>';
  const els = keys.map((k, i) => $('po_' + i)), save = $('poSave'), help = $('poHelp'), pre = $('poPreview'), keep = $('poKeep');
  els.forEach((el, i) => { el.value = base[keys[i]]; });
  $('poPost').value = poPost(o);
  $('poCopy').onclick = () => {
    const el = $('poPost'), say = (ok) => { if (el.isConnected) $('poCopied').textContent = ok ? 'コピーしました。投稿の画面に貼り付けてください' : 'コピーできませんでした。文を長押しして、すべて選んでコピーしてください'; };
    const old = () => { el.focus(); el.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (e) { /* 下で伝える */ } say(ok); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(() => say(true), old); else old();
  };
  const now = () => Object.fromEntries(keys.map((k, i) => [k, els[i].value.trim()]));
  const canShare = (f) => { try { return !!(navigator.share && navigator.canShare && navigator.canShare({ files: [f] })); } catch (e) { return false; } };
  const open = () => save.isConnected && !$('ov').hidden;
  const busy = () => { gen++; file = null; save.disabled = true; save.textContent = 'ポスターをつくっています…'; };
  async function draw() {
    busy(); const my = gen, w = posterWords(now()), a4 = $('poShape').value === 'a4';
    const fail = () => { save.textContent = 'もう一度つくる'; save.disabled = false; save.onclick = draw; help.textContent = 'ポスターを作れませんでした。電波を確かめて、もう一度押してください。'; };
    let imgs, plain = false;
    try { imgs = await poWait(poImages(), 20000); } catch (e) { if (my === gen && open()) fail(); return; }
    try { await poWait(poFonts(JSON.stringify(w) + '開催場所住所：参加費泉鋼業㈱モルック部'), 15000); } catch (e) { plain = true; }
    if (my !== gen || !open()) return;
    let cv; try { cv = posterDraw(w, ...imgs, a4); } catch (e) { return fail(); }
    cv.toBlob((blob) => {
      cv.width = cv.height = 0;
      if (my !== gen || !open()) return;
      if (!blob) return fail();
      const name = '月いちモルック_ポスター_' + (o['開催日'] || '') + (a4 ? '_A4' : '') + '.jpg';
      if (poUrl) URL.revokeObjectURL(poUrl);
      poUrl = URL.createObjectURL(blob); pre.src = poUrl; pre.hidden = false;
      const f = file = new File([blob], name, { type: 'image/jpeg' }), share = canShare(f);
      save.disabled = false; save.textContent = share ? '写真に保存・LINEに送る' : '画像を保存';
      help.textContent = (plain ? 'ポスター用の書体を読めなかったので、端末の書体で作りました。電波のよい所で開き直すと、いつもの書体になります。' : '') + (share ? '「画像を保存」で写真に入ります。LINEやインスタを選ぶとそのまま送れます。' : 'うまく保存できないときは、上の画像を長押しして保存してください。');
      save.onclick = () => {
        if (file !== f) return;
        if (share) { navigator.share({ files: [f] }).catch((e) => { if (e && e.name !== 'AbortError') help.textContent = '共有を開けませんでした。上の画像を長押しして保存してください。'; }); return; }
        const a = document.createElement('a'); a.href = poUrl; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      };
    }, 'image/jpeg', .92);
  }
  const changed = () => keys.filter((k) => now()[k] !== base[k]);
  els.forEach((el) => { el.oninput = () => { busy(); keep.disabled = !changed().length; $('poMsg').textContent = ''; clearTimeout(tm); tm = setTimeout(() => { if (open()) draw(); }, 700); }; });
  keep.onclick = () => {
    const v = now(), data = Object.fromEntries(changed().map((k) => [k, v[k]])); if (!Object.keys(data).length) return;
    keep.disabled = true; $('poMsg').textContent = '保存しています…';
    B.commit([{ op: 'merge', path: INFO, data: { ...data, updatedAt: TS, by: devName } }]).then(() => { base = { ...base, ...data }; if (!keep.isConnected) return; keep.disabled = !changed().length; $('poMsg').textContent = '保存しました。次に開いたときも、この文が入ります'; },
      () => { if (!keep.isConnected) { toast('ポスターの文を保存できませんでした', true); return; } keep.disabled = false; $('poMsg').textContent = '保存できませんでした。電波を確かめて、もう一度押してください'; });
  };
  $('poShape').onchange = () => { clearTimeout(tm); draw(); };
  $('poClose').onclick = () => { clearTimeout(tm); gen++; closeSheet(); };
  $('ov').hidden = false; $('sheet').scrollTop = 0;
  draw();
}
$('posterOpen').onclick = openPoster;
