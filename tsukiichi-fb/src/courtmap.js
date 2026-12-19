// 運営のプレビューと参加者画面で同じ配置を使う。slots の添字＋1が対戦表の番号。
const mapPositions = ['非表示','左上','上中央','右上','右側','右下','下中央','左下','左側'];
function cleanCourtMap(m, count) {
  if (!m || !Array.isArray(m.slots) ||
      !count || m.slots.length !== count || count > 6 ||
      new Set(m.slots).size !== count ||
      !m.slots.every(i => Number.isInteger(i) && i >= 0 && i < 6)) return null;
  const point = n => Number.isInteger(n) && n >= 0 && n < mapPositions.length ? n : 0;
  return { slots:m.slots.slice(), hq:point(m.hq), wc:point(m.wc) };
}
function courtDiagram(m, edit = false) {
  const marker = p => '<div class="cm-point cm-p' + p + '">' +
    (m.hq === p ? '<span class="cm-hq">本部</span>' : '') + (m.wc === p ? '<span class="cm-wc">トイレ</span>' : '') + '</div>';
  const field = () => {
    const cells = Array.from({ length:6 }, (_, i) => {
      const no = m.slots.indexOf(i)+1;
      const label = (i<3?'上段':'下段')+'左から'+(i%3+1)+'番目 '+(no?'コート'+no:'未使用');
      const attrs = ' class="cm-cell'+(no?' cm-on':'')+'" aria-label="'+label+'"';
      const content = '<span aria-hidden="true">'+(no ? (i<3?'↓':'↑') : '')+'</span><b>'+(no||'–')+'</b>';
      return edit ? '<button type="button" role="checkbox" aria-checked="'+!!no+'" data-slot="'+i+'"'+attrs+'>'+content+'</button>'
        : '<div role="img"'+attrs+'>'+content+'</div>';
    }).join('');
    return '<div class="cm-field"><div class="cm-grid">'+cells+'</div></div>';
  };
  return '<div class="cm-plan">'+[1,2,3,4,5,6,7,8].map(marker).join('')+
    '<div class="cm-fields">'+field()+'</div></div>'+
    '<div class="cm-caption">ゲートボール場 20 m × 15 m　– 未使用</div>';
}
