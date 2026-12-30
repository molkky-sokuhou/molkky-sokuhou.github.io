/* みんもる：共通（設定の既定値・大会の中身の読み解き・文言） */
'use strict';
var VER = '__VER__';
var RULES_NO = 2;
/* Firebase の設定（プロジェクトを作ったら入れる）。null のあいだは練習だけ */
var FIREBASE_CONFIG = __FBCONFIG__;

/* 参加者に送るリンク（いつも同じ。大会ごとに変わらない） */
var PUBLIC_URL = 'https://molkky-sokuhou.github.io/minmoru/';

var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
/* 名前の並び：・のところでだけ折り返す */
function escn(s) { return esc(s).replace(/・/g, '・<wbr>'); }
function num(v, d) { var n = Number(v); return isFinite(n) ? n : (d === undefined ? 0 : d); }
function clone(o) { return o == null ? o : JSON.parse(JSON.stringify(o)); }
function pad(n) { return (n < 10 ? '0' : '') + n; }
function hm(ms) { if (!ms) return ''; var d = new Date(ms); return d.getHours() + ':' + pad(d.getMinutes()); }
function todayStr() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function dateJa(s) {
  if (!s) return '';
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); if (!m) return s;
  var d = new Date(+m[1], +m[2] - 1, +m[3]);
  return (+m[2]) + '月' + (+m[3]) + '日（' + '日月火水木金土'[d.getDay()] + '）';
}
function letter(i) { var s = ''; i++; while (i > 0) { var r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; }
function circled(i) { return '①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯'.charAt(i - 1) || ('(' + i + ')'); }
/* 文節の切れ目（|）で <wbr>。長い文が単語の途中で折れないように */
function wb(s) { return String(s).split('|').map(esc).join('<wbr>'); }

/* ---------- 1ゲームの決まり（cfg） ----------
   unit 1チームの人数  fmt 総当たり rr・グループ分け grp・回数を決める rnd・トーナメントだけ ko
   f1 予選（リーグ）の試合の形  f2 トーナメントの試合の形（上位・中位・下位ごとに3つ）  ff 決勝だけ変えるとき  r100 新100点で届かなかったとき
   ko.k：none なし／later 予選のあとで決める／all 全チーム1つ／top 上位だけ／two 上位・下位／three 上位・中位・下位
   ko.n：それぞれに進む数（グループ分けでは1グループからの数）。最後の0は「残り全部」 */
function defCfg() {
  return {
    unit: 2, fmt: 'rr',
    lg: { times: 1, groups: 2, rounds: 4, size: 2 },
    ko: { k: 'none', n: [4, 0, 0], third: false },
    f1: { k: 'one' }, f2: [{ k: 'one' }, { k: 'one' }, { k: 'one' }], ff: null, r100: 'pts',
    input: 'pts', keys: ['w', 'sw', 'pt'], tie: 'mo', minG: 0, courts: 4,
    lim: { turn: 0, time: 0, end: 'this', r37: false }
  };
}
function fixCfg(c) {
  var d = defCfg(); c = Object.assign({}, d, c || {});
  c.lg = Object.assign({}, d.lg, c.lg || {}); c.ko = Object.assign({}, d.ko, c.ko || {});
  c.ko.n = [0, 1, 2].map(function (i) { return Math.max(0, num((c.ko.n || [])[i], 0)); });
  c.lim = Object.assign({}, d.lim, c.lim || {});
  c.f2 = [0, 1, 2].map(function (i) { return (Array.isArray(c.f2) && c.f2[i]) || d.f2[i]; });
  if (!Array.isArray(c.keys) || !c.keys.length) c.keys = d.keys.slice();
  c.unit = Math.max(1, Math.min(8, num(c.unit, 2)));
  c.courts = Math.max(1, Math.min(40, num(c.courts, 4)));
  c.minG = Math.max(0, Math.floor(num(c.minG, 0))); /* 順位に入る最低の試合数。0＝決めない */
  if (c.fmt === 'ko') c.ko.k = 'all';
  return c;
}
function hasLeague(c) { return c.fmt !== 'ko'; }
function hasKo(c) { return c.fmt === 'ko' || (c.ko.k !== 'none' && c.ko.k !== 'later'); }
function matchSize(c) { return c.fmt === 'rnd' && c.lg.size === 3 ? 3 : 2; }
function koParts(c) { return c.ko.k === 'two' ? 2 : c.ko.k === 'three' ? 3 : 1; }
function koNames(c) { return c.ko.k === 'two' ? ['上位', '下位'] : c.ko.k === 'three' ? ['上位', '中位', '下位'] : [hasLeague(c) ? '本戦' : '']; }
/* 新100点には、届かなかったときの決め方を付ける（試合ごとに持たせると、途中で変えても前の試合は変わらない） */
function full(c, f) { return f.k === 'n100' ? { k: 'n100', r: f.r || c.r100 || 'pts' } : f.k === 'bo' ? { k: 'bo', n: f.n || 2 } : { k: f.k }; }
/* その試合の形。途中で形を変えたとき、先に終わった試合は m.f に前の形が残る */
function formOf(c, m) {
  if (m.f) return m.f;
  if (m.st === 1) return full(c, c.f1);
  return full(c, m.fin && c.ff ? c.ff : c.f2[m.bi || 0] || c.f2[0]);
}
function formKey(f) { return f.k + (f.n || '') + (f.r || ''); }

/* 使える順位の決め方（入れ方・チーム数で使えないものを外す） */
function keyOptions(c) {
  var ks = ['w', 'wr', 'rp', 'sw', 'sd', 'pt', 'pd', 'h2h'];
  return ks.filter(function (k) {
    if (c.input === 'win' && (k === 'pt' || k === 'pd')) return false;
    if (matchSize(c) === 3 && (k === 'pd' || k === 'h2h')) return false;
    if (matchSize(c) !== 3 && k === 'rp') return false;
    return true;
  });
}
function effKeys(c) {
  var ok = keyOptions(c), three = matchSize(c) === 3;
  var k = (c.keys || []).map(function (x) { return three && x === 'w' ? 'rp' : !three && x === 'rp' ? 'w' : x; }).filter(function (x, i, a) { return ok.indexOf(x) >= 0 && a.indexOf(x) === i; });
  return k.length ? k.slice(0, 3) : [three ? 'rp' : 'w'];
}
var KEY_JA = { w: '勝ち数', wr: '勝率', rp: '順位点', sw: '取ったセット数', sd: 'セットの差', pt: '総得点', pd: '得失点差', h2h: '直接対決' };
function tieJa(c) { return c.tie === 'jk' ? 'ジャンケン' : 'モルックアウト'; }
function howRank(c) { return effKeys(c).map(function (k) { return KEY_JA[k]; }).join(' → ') + ' → 並んだら' + tieJa(c) + (c.minG ? '。' + c.minG + '試合以上で順位に入る' : ''); }
function pct(v) { var x = Math.round(v * 1000) / 10; return (x % 1 ? x.toFixed(1) : x) + '%'; }
/* 1チームの試合数の見込み（いちばん少ないチームと、いちばん多いチーム） */
function gamesEach(c, N) {
  if (N < 2 || !hasLeague(c)) return { min: 0, max: 0 };
  if (c.fmt === 'rnd') { var u = ENG.partsFor(N, matchSize(c)).reduce(function (a, b) { return a + b; }, 0) * c.lg.rounds / N; return { min: Math.floor(u), max: Math.ceil(u) }; }
  var g = c.fmt === 'grp' ? c.lg.groups : 1, t = c.lg.times || 1;
  return { min: Math.max(0, (Math.floor(N / g) - 1) * t), max: (Math.ceil(N / g) - 1) * t };
}

function unitName(u) { return u === 1 ? '個人戦' : u === 2 ? 'ペア戦' : u + '人チーム戦'; }
function leagueJa(c) {
  var k = c.fmt;
  if (k === 'rr') return '総当たり' + (c.lg.times === 2 ? '（2巡）' : '');
  if (k === 'grp') return c.lg.groups + 'グループに分けて総当たり' + (c.lg.times === 2 ? '（2巡）' : '');
  if (k === 'rnd') return '1チーム' + c.lg.rounds + '試合（' + (c.lg.size === 3 ? '3チーム戦' : '2チーム戦') + '）';
  return 'トーナメントだけ';
}
function koJa(c) {
  if (c.fmt === 'ko') return c.ko.third ? '3位決定戦あり' : '3位決定戦なし';
  var K = c.ko, per = c.fmt === 'grp' ? '各グループ' : '', nn = function (n, i) { return n ? per + (i ? '次の' : '上から') + n + 'チーム' : '残り全部'; };
  var s = K.k === 'none' ? 'なし（予選の順位で決まり）' : K.k === 'later' ? '予選のあとで決める' : K.k === 'all' ? '全チームで1つ（予選の順位でシード）' : K.k === 'top' ? nn(K.n[0], 0) + 'でトーナメント' :
    koNames(c).map(function (nm, i) { return nm + '＝' + nn(K.n[i], i); }).join('、');
  return s + (hasKo(c) && K.third ? '・3位決定戦あり' : '');
}
function fmtJa(c) { return leagueJa(c) + (hasLeague(c) && hasKo(c) ? ' → ' + (koParts(c) > 1 ? koNames(c).join('・') + 'トーナメント' : 'トーナメント') : ''); }
function r100Ja(r) { return r === 's50' ? '1セット目に50点を取ったほうの勝ち' : r === 'draw' ? '引き分け' : '持ち点の多いほうの勝ち'; }
function uses(c, k) { return (hasLeague(c) && c.f1.k === k) || (hasKo(c) && (c.f2.slice(0, koParts(c)).some(function (f) { return f.k === k; }) || (c.ff && c.ff.k === k))); }
function limJa(c) {
  var L = c.lim, o = [];
  if (L.turn) o.push('1セット' + L.turn + 'ターンまで');
  if (L.time) o.push('1試合' + L.time + '分（時間になったら' + (L.end === 'next' ? '次の' : 'その') + 'ターンで終わり）');
  if (L.r37) o.push('37点ルールあり');
  return o.join('・');
}
function matchJa(c) {
  var out = [], nm = koNames(c);
  if (hasLeague(c)) out.push((hasKo(c) ? '予選\u00a0' : '') + ENG.fmtName(c.f1));
  if (hasKo(c)) {
    var P = koParts(c), same = c.f2.slice(0, P).every(function (f) { return formKey(f) === formKey(c.f2[0]); });
    if (same) out.push((hasLeague(c) ? '本戦\u00a0' : '') + ENG.fmtName(c.f2[0]));
    else for (var i = 0; i < P; i++) out.push(nm[i] + '\u00a0' + ENG.fmtName(c.f2[i]));
    if (c.ff) out.push((P > 1 ? '上位の決勝\u00a0' : '決勝\u00a0') + ENG.fmtName(c.ff));
  }
  return out.join('・');
}
/* 形ごとの一言の説明 */
function formNote(f, r) {
  return f.k === 'one' ? '1セット取ったら|勝ちです。' : f.k === 'two' ? '必ず|2セット。|取った|セット数で|勝負。|1対1は|引き分けです|（トーナメントは|合計点）。' : f.k === 'sum' ? '先攻と|後攻を|入れ替えて|2セット。|合計点の|多いほうが|勝ちです。' :
    f.k === 'n100' ? '1セット目の|点数を|持ったまま|2セット目へ。|ちょうど|100点で|勝ち。|100点を|超えたら|75点に|戻ります。|届かずに|終わったら、|' + r100Ja(r) + 'です。' : (f.n || 2) + 'セット|先に|取ったら|勝ちです。';
}

/* ---------- ゲームの中身を読み解く ---------- */
function teamName(D, id) { var t = D && D.teams && D.teams[id]; return t ? t.n : '—'; }
/* 組の名前がメンバー名そのもの（ペアなど）なら、二重に出さない */
function memOf(D, id) { var t = D && D.teams && D.teams[id]; var m = t && t.mem && t.mem.length ? t.mem.join('・') : ''; return m === (t && t.n) ? '' : m; }

function derive(doc) {
  if (!doc) return null;
  var cfg = fixCfg(doc.cfg), teams = doc.teams || {};
  var tord = (doc.tord || Object.keys(teams)).filter(function (id) { return teams[id]; });
  var mAll = doc.m || {}, st = doc.st || {}, lg = [], ko = [], brs = [];
  var out = function (id) { return !!(teams[id] && teams[id].out); };
  var kod = !!(doc.br && doc.br.length);
  Object.keys(mAll).forEach(function (id) {
    var m = mAll[id]; if (m.st !== 1 || m.off) return;
    var o = Object.assign({ id: id }, m);
    o.k = o.t.length; o.f = formOf(cfg, m); o.ev = ENG.evalMatch(o, o.f, false, o.k);
    o.stage = hasKo(cfg) || kod ? '予選' : '';
    o.title = st.groups && st.groups.length > 1 ? letter(o.g || 0) + 'グループ' : '';
    o.ready = true; lg.push(o);
  });
  var groups = st.groups && st.groups.length ? st.groups.map(function (g) { return g.t.filter(function (id) { return teams[id]; }); }) : [tord];
  var keys = effKeys(cfg);
  var stand = !hasLeague(cfg) ? [] : groups.map(function (g, gi) {
    /* 途中で帰ったチームは、残っているチームの下に並べる */
    var ms = lg.filter(function (m) { return (m.g || 0) === gi && !m.xc; });
    var rows = ENG.rankTeams(g, ms, full(cfg, cfg.f1), keys, (st.order || {})[gi] || []);
    /* 最低の試合数に届いていないチームは、いちばん下に順位なしで並べる */
    var low = {}; rows.forEach(function (r) { if (r.row.pl < cfg.minG) low[r.id] = 1; });
    var skip = function (id) { return out(id) || !!low[id]; };
    if (!g.some(skip)) return rows;
    var act = rows.filter(function (r) { return !skip(r.id); }), gone = rows.filter(function (r) { return out(r.id) && !low[r.id]; }), few = rows.filter(function (r) { return low[r.id]; });
    act.forEach(function (r) { if (r.tie.length) { r.tie = r.tie.filter(function (x) { return !skip(x); }); if (r.tie.length < 2) r.tie = []; } });
    var seen = {}; act.forEach(function (r) { if (r.tie.length) { var k = r.tie.join(); seen[k] = seen[k] || r.tie; r.tie = seen[k]; } });
    act.forEach(function (r, i) { r.rank = i && r.tie.length && act[i - 1].tie === r.tie ? act[i - 1].rank : i + 1; });
    gone.forEach(function (r, i) { r.rank = act.length + i + 1; r.tie = []; r.gone = true; });
    few.forEach(function (r) { r.rank = null; r.tie = []; r.few = cfg.minG - r.row.pl; r.gone = out(r.id); });
    return act.concat(gone, few);
  });
  (doc.br || []).forEach(function (b, bi) {
    var fin = b.b.filter(function (x) { return !x.third; }).reduce(function (a, x) { return !a || x.kr > a.kr ? x : a; }, null);
    var fOf = function (x) { return formOf(cfg, mAll[x.id] || { st: 2, bi: bi }); };
    var res = ENG.resolveBracket(b.b, b.seeds, mAll, fOf, out), labels = {}, cnt = {}, idx = {}, ms = [];
    b.b.forEach(function (x) { cnt[x.title] = (cnt[x.title] || 0) + 1; });
    b.b.forEach(function (x) { idx[x.title] = (idx[x.title] || 0) + 1; labels[x.id] = x.title + (cnt[x.title] > 1 ? circled(idx[x.title]) : ''); });
    b.b.forEach(function (x) {
      var r = res[x.id], sm = mAll[x.id] || {};
      var o = { id: x.id, st: 2, bi: bi, n: sm.n, c: sm.c, k: 2, t: r.t, ev: r.ev, f: fOf(x), title: labels[x.id], stage: b.nm, bm: x, ready: r.ready, stale: !!r.ev.stale, final: !!fin && x.id === fin.id, third: !!x.third };
      o.s = r.ev.stale ? [] : (sm.s || []); o.pk = r.ev.stale ? undefined : sm.pk; o.v = sm.v || ''; o.by = sm.by; o.at = sm.at; o.x = sm.x;
      o.ph = [0, 1].map(function (i) { var s = x.src[i]; return typeof s.s === 'number' ? null : labels[s.m] + 'の' + (s.r === 'w' ? '勝者' : '敗者'); });
      ms.push(o); ko.push(o);
    });
    brs.push({ nm: b.nm, seeds: b.seeds, b: b.b, res: res, ms: ms, done: ms.every(function (m) { return m.ev.done; }) });
  });
  var all = lg.concat(ko).sort(function (a, b) { return (a.n || 0) - (b.n || 0) || (a.c || 0) - (b.c || 0); });
  var D = {
    doc: doc, cfg: cfg, teams: teams, tord: tord, lg: lg, ko: ko, brs: brs, all: all, groups: groups, stand: stand, keys: keys, isOut: out,
    lgDone: lg.length > 0 && lg.every(function (m) { return m.ev.done; }), koDone: kod && ko.every(function (m) { return m.ev.done; }),
    status: doc.status || 'prep', st: st, byId: {}
  };
  all.forEach(function (m) { D.byId[m.id] = m; });
  D.allDone = all.length > 0 && all.every(function (m) { return m.ev.done; });
  return D;
}
/* 勝率で決めるゲームで、その組の勝率（予選だけのゲームの成績に添える） */
function rateJa(D, id) {
  if (D.keys.indexOf('wr') < 0 || D.brs.length) return '';
  var t = ''; D.stand.forEach(function (s) { s.forEach(function (r) { if (r.id === id && r.row.pl) t = '勝率' + pct(r.row.wr); }); }); return t;
}
function kv(R, k) { return k === 'w' ? R.wins : k === 'wr' ? R.wr : k === 'rp' ? R.rp : k === 'sw' ? R.sw : k === 'sd' ? R.sd : k === 'pt' ? R.pt : k === 'pd' ? R.pd : 0; }

/* 予選の順番（全部のチーム）。グループが複数なら、グループの中の順位 → 決め方の順に比べる */
function leagueOrder(D) {
  if (D.stand.length <= 1) return (D.stand[0] || []).map(function (r) { return { id: r.id, place: r.rank, gone: r.gone }; });
  var keys = D.keys.filter(function (k) { return k !== 'h2h'; }), rows = [];
  D.stand.forEach(function (s, gi) { s.forEach(function (r, i) { rows.push({ id: r.id, gr: r.few ? 1000 : r.gone ? 999 : i, rk: r.rank, r: r.row, g: gi, gone: r.gone, few: r.few }); }); });
  rows.sort(function (a, b) { if (a.gr !== b.gr) return a.gr - b.gr; for (var i = 0; i < keys.length; i++) { var d = kv(b.r, keys[i]) - kv(a.r, keys[i]); if (d) return d; } return a.g - b.g; });
  var out = [];
  rows.forEach(function (x, i) {
    var p = rows[i - 1], same = p && p.rk === x.rk && !p.gone === !x.gone && keys.every(function (k) { return kv(p.r, k) === kv(x.r, k); });
    out.push({ id: x.id, place: x.few ? null : same ? out[i - 1].place : i + 1, gone: x.gone });
  });
  return out;
}
/* トーナメントに進む数。N：残っているチーム数 */
function koCounts(c, N) {
  if (!hasKo(c)) return [];
  if (c.fmt === 'ko' || c.ko.k === 'all') return [N];
  var g = c.fmt === 'grp' ? c.lg.groups : 1, left = N, P = koParts(c), out = [];
  for (var i = 0; i < P; i++) {
    var n = P > 1 && i === P - 1 && !c.ko.n[i] ? left : Math.min(left, (c.ko.n[i] || 0) * g);
    out.push(n); left -= n;
  }
  return out;
}
/* 進む数が成り立つか。成り立たなければ理由 */
function koProblem(c, N) {
  if (!hasKo(c)) return '';
  var nm = koNames(c), cs = koCounts(c, N);
  if (c.fmt === 'grp' && c.ko.k !== 'all') { var small = Math.floor(N / c.lg.groups), want = 0; for (var q = 0; q < koParts(c); q++) want += c.ko.n[q]; if (want > small) return '1グループから進む数が、いちばん少ないグループの' + small + 'チームより多いです'; }
  for (var i = 0; i < cs.length; i++) if (cs[i] < 2) return (nm[i] ? nm[i] + 'トーナメント' : 'トーナメント') + 'が' + cs[i] + 'チームになります。2チーム以上になるように決めてください';
  return '';
}
/* 予選から進むチーム [[id…],…]（並び順＝シード順）と、境目で並んでいる組 */
function qualifiers(D, cfg) {
  var c = cfg || D.cfg, ord = leagueOrder(D).filter(function (x) { return !x.gone; }), cs = koCounts(c, ord.length), pos = 0, cut = [];
  var lists = cs.map(function (n) { var l = ord.slice(pos, pos + n).map(function (x) { return x.id; }); pos += n; return l; });
  var where = {}; lists.forEach(function (l, i) { l.forEach(function (id) { where[id] = i; }); });
  openTies(D).forEach(function (t) { var w = t.ids.map(function (id) { return where[id] === undefined ? -1 : where[id]; }); if (w.some(function (x) { return x !== w[0]; })) cut.push(t); });
  return { lists: lists, cutTie: cut };
}
/* どこかで並んでいる（運営が順番を決めていない）組 */
function openTies(D) {
  var out = [];
  if (!D.lgDone) return out;
  D.stand.forEach(function (s, gi) { var seen = []; s.forEach(function (r) { if (r.tie.length && seen.indexOf(r.tie) < 0) { seen.push(r.tie); out.push({ g: gi, ids: r.tie.slice(), rank: r.rank }); } }); });
  return out;
}

/* 最終順位 [{id, place}]：上位トーナメント → 中位 → 下位 → 進まなかったチーム（予選の順） */
function finalPlaces(D) {
  var res = [], base = 0, inKo = {};
  D.brs.forEach(function (b) {
    var pl = ENG.bracketPlaces(b.b, b.res, b.seeds);
    b.seeds.forEach(function (id) { inKo[id] = 1; res.push({ id: id, place: pl[id] ? base + pl[id] : null }); });
    base += b.seeds.length;
  });
  if (hasLeague(D.cfg)) {
    var lo = leagueOrder(D).filter(function (x) { return !inKo[x.id]; });
    lo.forEach(function (x, i) { var p = x.place === null ? null : i > 0 && x.place === lo[i - 1].place ? lo[i - 1].out : base + i + 1; x.out = p; res.push({ id: x.id, place: p }); });
  }
  res.sort(function (a, b) { return (a.place || 999) - (b.place || 999); });
  return res;
}
function teamStats(D, id, skip) {
  var o = { w: 0, d: 0, l: 0, sw: 0, sl: 0, pt: 0, pl: 0 };
  D.all.forEach(function (m) {
    if (!m.ev.done || m.ev.wo || !m.t || m.t.indexOf(id) < 0 || (skip && skip(m))) return;
    var i = m.t.indexOf(id); o.pl++;
    o.sw += m.ev.sets[i]; o.sl += m.ev.sets.reduce(function (s, v) { return s + v; }, 0) - m.ev.sets[i]; o.pt += m.ev.pts[i];
    if (m.ev.draw && m.ev.place[i] === 1) o.d++; else if (m.ev.place[i] === 1) o.w++; else o.l++;
  });
  return o;
}

/* ---------- 1日の記録 ---------- */
/* 終わったゲームのまとめ（ずっと持つのはこれだけ。全試合は pub/g番号 に置く） */
function summarize(doc) {
  var D = derive(doc), pl = {}, ps = {};
  (doc.final || finalPlaces(D)).forEach(function (x) { pl[x.id] = x.place; });
  D.tord.forEach(function (id) {
    var T = D.teams[id];
    (T.pids || []).concat(Object.keys(T.lv || {})).forEach(function (pid) {
      var lv = T.lv && T.lv[pid] !== undefined ? T.lv[pid].split(',') : null, jn = T.jn && T.jn[pid] ? T.jn[pid].split(',') : null;
      var s = teamStats(D, id, function (m) { return (lv && lv.indexOf(m.id) < 0) || (jn && jn.indexOf(m.id) >= 0); });
      if (!s.pl && lv) return;
      ps[pid] = { w: s.w, d: s.d, l: s.l, pl: lv ? 0 : pl[id] || 0 };
    });
  });
  return {
    no: doc.gno || 1, ev: doc.ev, unit: D.cfg.unit, fmt: fmtJa(D.cfg), f: matchJa(D.cfg), n: D.tord.length, games: D.all.filter(function (m) { return m.ev.done; }).length,
    top: Object.keys(pl).filter(function (id) { return pl[id] && pl[id] <= 3; }).sort(function (a, b) { return pl[a] - pl[b]; }).map(function (id) { return { p: pl[id], n: teamName(D, id) }; }),
    tm: D.cfg.unit > 1 ? D.tord.map(function (id) { return (D.teams[id].pids || []).join(','); }) : [], ps: ps
  };
}
/* きょうのゲームの一覧（いまのゲームが終わっていれば、それも） */
function dayGames(doc) { return (doc.past || []).concat(doc.status === 'done' ? [summarize(doc)] : []); }
/* 個人の1日の通算：勝ち数 → 勝った割合 → 優勝の回数 の順 */
function dayTotals(doc) {
  var by = {};
  dayGames(doc).forEach(function (g) {
    Object.keys(g.ps).forEach(function (pid) {
      var s = g.ps[pid], o = by[pid] = by[pid] || { pid: pid, g: 0, w: 0, d: 0, l: 0, win: 0 };
      o.g++; o.w += s.w; o.d += s.d; o.l += s.l; if (s.pl === 1) o.win++;
    });
  });
  var rows = (doc.people || []).filter(function (p) { return by[p.id]; }).map(function (p) { return Object.assign({ n: p.n }, by[p.id]); });
  rows.forEach(function (r) { var t = r.w + r.d + r.l; r.t = t; r.rate = t ? (r.w + r.d / 2) / t : 0; });
  rows.sort(function (a, b) { return b.w - a.w || b.rate - a.rate || b.win - a.win; });
  rows.forEach(function (r, i) { var p = rows[i - 1]; r.rank = p && p.w === r.w && p.rate === r.rate && p.win === r.win ? p.rank : i + 1; });
  return rows;
}
/* 同じ組になった回数（前のゲームと同じ組を避けるため。新しいゲームほど重く） */
function metPairs(doc) {
  var met = {}, P = doc.past || [];
  P.forEach(function (g, gi) { (g.tm || []).forEach(function (s) { var a = s.split(',').filter(Boolean); for (var i = 0; i < a.length; i++) for (var j = i + 1; j < a.length; j++) { var k = ENG.pairKey(a[i], a[j]); met[k] = (met[k] || 0) + (gi === P.length - 1 ? 10 : 3); } }); });
  return met;
}
function lastTeams(doc, unit) {
  var P = (doc.past || []).filter(function (g) { return g.unit === unit && g.tm && g.tm.length; }), on = {};
  (doc.people || []).forEach(function (p) { if (!p.off) on[p.id] = 1; });
  return P.length ? P[P.length - 1].tm.map(function (s) { return s.split(',').filter(function (x) { return on[x]; }); }).filter(function (g) { return g.length; }) : [];
}
function active(doc) { return (doc.people || []).filter(function (p) { return !p.off; }); }
/* 人数からのチーム数の目安（1人だけの組をなるべく作らない） */
function guessTeams(P, unit) { if (unit === 1) return P; var T = Math.max(2, Math.round(P / unit)); while (T > 2 && Math.floor(P / T) < 2) T--; return T; }

/* 試合の点数の短い表し（セットの点数） */
function scoreLine(m) {
  if (!m.s || !m.s.length) return '';
  var useP = m.s.some(function (s) { return s && s.p; });
  if (!useP) return ENG.byTotal(m.f) ? '' : m.ev.sets.join('-');
  return m.s.filter(function (s) { return s && s.p; }).map(function (s) { return s.p.slice(0, m.k).join('-'); }).join('／');
}
function setsLine(m) { return m.ev.sets.slice(0, m.k).join('-'); }
function resultJa(D, m) {
  var ev = m.ev;
  if (!ev.done) return ev.needPick ? '同点です。勝ちを決めてください' : 'まだ決まっていません';
  var nm = function (i) { return m.t[i] ? teamName(D, m.t[i]) : '?'; };
  var s = '';
  if (m.k === 2) s = ev.draw ? '引き分け' : nm(ev.win) + 'の勝ち';
  else s = [0, 1, 2].map(function (i) { return ev.place[i] + '位 ' + nm(i); }).sort().join('　');
  var bits = [];
  if (ev.wo) return s + '（不戦勝）';
  if (m.f.k === 'two' || m.f.k === 'bo') bits.push('取ったセット ' + setsLine(m));
  if (ev.hasPts) bits.push((m.f.k === 'n100' ? '持ち点 ' : '合計 ') + ev.pts.slice(0, m.k).join('-') + '点');
  return s + (bits.length ? '（' + bits.join('・') + '）' : '');
}
