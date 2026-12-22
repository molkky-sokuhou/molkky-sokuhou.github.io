/* みんもる：共通（設定の既定値・大会の中身の読み解き・文言） */
'use strict';
var VER = '__VER__';
var RULES_NO = 1;
/* Firebase の設定（プロジェクトを作ったら入れる）。null のあいだは練習だけ */
var FIREBASE_CONFIG = __FBCONFIG__;

/* 参加者に送るリンク（いつも同じ。大会ごとに変わらない） */
var PUBLIC_URL = 'https://molkky-sokuhou.github.io/minmoru/';

var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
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

function defCfg() {
  return {
    unit: 2, make: 'draw', fmt: 'rr',
    lg: { times: 1, groups: 2, rounds: 4, size: 2 },
    ko: { adv: 4, per: 2, third: false },
    f1: { k: 'one' }, f2: { k: 'bo', n: 2 }, ff: null,
    input: 'pts', keys: ['w', 'sw', 'pt'], tie: 'mo', courts: 4, pinOn: true,
    lim: { turn: 0, time: 0, end: 'this', r37: false }
  };
}
function fixCfg(c) {
  var d = defCfg(); c = Object.assign({}, d, c || {});
  c.lg = Object.assign({}, d.lg, c.lg || {}); c.ko = Object.assign({}, d.ko, c.ko || {});
  c.lim = Object.assign({}, d.lim, c.lim || {});
  c.f1 = c.f1 || d.f1; c.f2 = c.f2 || d.f2;
  if (!Array.isArray(c.keys) || !c.keys.length) c.keys = d.keys.slice();
  c.unit = Math.max(1, Math.min(8, num(c.unit, 2)));
  c.courts = Math.max(1, Math.min(40, num(c.courts, 4)));
  return c;
}
function hasLeague(c) { return c.fmt !== 'ko'; }
function hasKo(c) { return /ko/.test(c.fmt); }
function lgKind(c) { return c.fmt.replace('_ko', ''); }
function matchSize(c) { return lgKind(c) === 'rnd' && c.lg.size === 3 ? 3 : 2; }
/* 使える順位の決め方（入れ方・チーム数で使えないものを外す） */
function keyOptions(c) {
  var ks = ['w', 'rp', 'sw', 'sd', 'pt', 'pd', 'h2h'];
  return ks.filter(function (k) {
    if (c.input === 'win' && (k === 'pt' || k === 'pd')) return false;
    if (matchSize(c) === 3 && (k === 'pd' || k === 'h2h')) return false;
    if (matchSize(c) !== 3 && k === 'rp') return false;
    return true;
  });
}
function effKeys(c) {
  var ok = keyOptions(c);
  var k = (c.keys || []).filter(function (x) { return ok.indexOf(x) >= 0; });
  return k.length ? k.slice(0, 3) : [matchSize(c) === 3 ? 'rp' : 'w'];
}
var KEY_JA = { w: '勝ち数', rp: '順位点（1位2点・2位1点）', sw: '取ったセット数', sd: 'セットの差', pt: '総得点', pd: '得失点差', h2h: '直接対決' };
var KEY_SHORT = { w: '勝ち数', rp: '順位点', sw: '取ったセット数', sd: 'セットの差', pt: '総得点', pd: '得失点差', h2h: '直接対決' };
function tieJa(c) { return c.tie === 'jk' ? 'ジャンケン' : 'モルックアウト'; }
function howRank(c) { return effKeys(c).map(function (k) { return KEY_SHORT[k]; }).join(' → ') + ' → 並んだら' + tieJa(c); }

function unitJa(c) { return c.unit === 1 ? '個人戦' : c.unit + '人チーム（' + (c.make === 'draw' ? '当日くじでチームを作る' : 'チームで参加') + '）'; }
function leagueJa(c) {
  var k = lgKind(c);
  if (k === 'rr') return '総当たり' + (c.lg.times === 2 ? '（2巡）' : '');
  if (k === 'grp') return c.lg.groups + '組に分けて総当たり' + (c.lg.times === 2 ? '（2巡）' : '');
  if (k === 'rnd') return c.lg.rounds + 'ラウンド（' + (c.lg.size === 3 ? '3チーム戦' : '2チーム戦') + '・なるべく別の相手と）';
  return '';
}
function fmtJa(c) {
  if (c.fmt === 'ko') return 'トーナメント' + (c.ko.third ? '（3位決定戦あり）' : '');
  var s = leagueJa(c);
  if (hasKo(c)) s += ' → ' + (lgKind(c) === 'grp' ? '各組上位' + c.ko.per + '（' + (c.ko.per * c.lg.groups) + 'チーム）' : '上位' + c.ko.adv) + 'でトーナメント' + (c.ko.third ? '（3位決定戦あり）' : '');
  return s;
}
function limJa(c) {
  var L = c.lim, o = [];
  if (L.turn) o.push('1セット' + L.turn + 'ターンまで');
  if (L.time) o.push('1試合' + L.time + '分（時間になったら' + (L.end === 'next' ? '次の' : 'その') + 'ターンで終わり）');
  if (L.r37) o.push('37点ルールあり');
  return o.join('・');
}
function matchJa(c) {
  var out = [];
  if (hasLeague(c)) out.push((hasKo(c) ? '予選 ' : '') + ENG.fmtName(c.f1));
  if (hasKo(c)) { out.push((hasLeague(c) ? '本戦 ' : 'トーナメント ') + ENG.fmtName(c.f2)); if (c.ff) out.push('決勝 ' + ENG.fmtName(c.ff)); }
  return out.join('・');
}

/* ---------- 大会の中身を読み解く ---------- */
function teamName(D, id) { var t = D && D.teams && D.teams[id]; return t ? t.n : '—'; }
function memOf(D, id) { var t = D && D.teams && D.teams[id]; return t && t.mem && t.mem.length ? t.mem.join('・') : ''; }

function derive(doc) {
  if (!doc) return null;
  var cfg = fixCfg(doc.cfg);
  var teams = doc.teams || {};
  var tord = (doc.tord || Object.keys(teams)).filter(function (id) { return teams[id]; });
  var mAll = doc.m || {};
  var st = doc.st || {};
  var s1 = st.s1 || {}, s2 = st.s2 || {};
  var lg = [], ko = [];
  Object.keys(mAll).forEach(function (id) {
    var m = mAll[id];
    if (m.st !== 1) return;
    var o = Object.assign({ id: id }, m);
    o.k = o.t.length; o.f = cfg.f1; o.ev = ENG.evalMatch(o, cfg.f1, false, o.k);
    o.stage = hasKo(cfg) ? '予選' : '';
    o.title = (s1.groups && s1.groups.length > 1 ? letter(o.g) + '組' : '');
    o.ready = true;
    lg.push(o);
  });
  var groups = s1.groups && s1.groups.length ? s1.groups : [s1.teams || tord];
  var keys = effKeys(cfg);
  var stand = groups.map(function (g, gi) {
    return ENG.rankTeams(g, lg.filter(function (m) { return (m.g || 0) === gi; }), cfg.f1, keys, (s1.order || {})[gi] || []);
  });
  var koRes = null, finalId = null, labels = {};
  if (doc.bracket && doc.bracket.length) {
    var nonThird = doc.bracket.filter(function (b) { return !b.third; });
    finalId = nonThird.reduce(function (a, b) { return !a || b.kr > a.kr ? b : a; }, null).id;
    var fOf = function (bm) { return bm.id === finalId && cfg.ff ? cfg.ff : cfg.f2; };
    koRes = ENG.resolveBracket(doc.bracket, s2.seeds || [], mAll, fOf);
    /* 試合の呼び名：同じ回が2試合以上なら①② */
    var cnt = {}, idx = {};
    doc.bracket.forEach(function (b) { cnt[b.title] = (cnt[b.title] || 0) + 1; });
    doc.bracket.forEach(function (b) { idx[b.title] = (idx[b.title] || 0) + 1; labels[b.id] = b.title + (cnt[b.title] > 1 ? circled(idx[b.title]) : ''); });
    doc.bracket.forEach(function (b) {
      var r = koRes[b.id], sm = mAll[b.id] || {};
      var o = { id: b.id, st: 2, n: sm.n, c: sm.c, k: 2, t: r.t, ev: r.ev, f: fOf(b), title: labels[b.id], stage: hasLeague(cfg) ? '本戦' : '', bm: b, ready: r.ready, stale: !!r.ev.stale, final: b.id === finalId, third: !!b.third };
      o.s = r.ev.stale ? [] : (sm.s || []); o.pk = r.ev.stale ? undefined : sm.pk; o.v = sm.v || ''; o.by = sm.by; o.at = sm.at; o.x = sm.x;
      o.ph = [0, 1].map(function (i) { var s = b.src[i]; return typeof s.s === 'number' ? null : labels[s.m] + 'の' + (s.r === 'w' ? '勝者' : '敗者'); });
      ko.push(o);
    });
  }
  var all = lg.concat(ko).sort(function (a, b) { return (a.n || 0) - (b.n || 0) || (a.c || 0) - (b.c || 0); });
  var lgDone = lg.length > 0 && lg.every(function (m) { return m.ev.done; });
  var koDone = ko.length > 0 && ko.every(function (m) { return m.ev.done; });
  var D = {
    doc: doc, cfg: cfg, teams: teams, tord: tord, lg: lg, ko: ko, all: all, groups: groups, stand: stand, keys: keys,
    koRes: koRes, finalId: finalId, labels: labels, lgDone: lgDone, koDone: koDone,
    status: doc.status || 'prep', s1: s1, s2: s2, byId: {}
  };
  all.forEach(function (m) { D.byId[m.id] = m; });
  D.allDone = all.length > 0 && all.every(function (m) { return m.ev.done; }) && (!hasKo(cfg) || (ko.length > 0 || (s2.seeds && s2.seeds.length < 2)));
  D.stage = !hasLeague(cfg) ? 2 : (doc.bracket ? 2 : 1);
  return D;
}

/* 予選から本戦に進むチーム（並び順＝シード順）と、境目で並んでいるかどうか */
function qualifiers(D) {
  var c = D.cfg, out = [], cutTie = [];
  if (lgKind(c) === 'grp') {
    var per = Math.max(1, c.ko.per);
    var keys = D.keys.filter(function (k) { return k !== 'h2h'; });
    for (var p = 0; p < per; p++) {
      var row = [];
      D.stand.forEach(function (s, gi) { if (s[p]) row.push({ id: s[p].id, r: s[p].row, g: gi }); });
      row.sort(function (a, b) {
        for (var i = 0; i < keys.length; i++) { var k = keys[i]; var va = kv(a.r, k), vb = kv(b.r, k); if (vb !== va) return vb - va; }
        return a.g - b.g;
      });
      row.forEach(function (x) { out.push(x.id); });
    }
    D.stand.forEach(function (s, gi) { if (s[per - 1] && s[per] && s[per - 1].tie.length && s[per - 1].tie === s[per].tie) cutTie.push({ g: gi, ids: s[per].tie.slice() }); });
  } else {
    var s0 = D.stand[0] || [], adv = Math.max(2, c.ko.adv);
    out = s0.slice(0, adv).map(function (r) { return r.id; });
    if (s0[adv - 1] && s0[adv] && s0[adv - 1].tie.length && s0[adv - 1].tie === s0[adv].tie) cutTie.push({ g: 0, ids: s0[adv].tie.slice() });
  }
  return { ids: out, cutTie: cutTie };
}
function kv(R, k) { return k === 'w' ? R.wins : k === 'rp' ? R.rp : k === 'sw' ? R.sw : k === 'sd' ? R.sd : k === 'pt' ? R.pt : k === 'pd' ? R.pd : 0; }
/* どこかで並んでいる（運営が順番を決めていない）組 */
function openTies(D) {
  var out = [];
  if (!D.lgDone) return out;
  D.stand.forEach(function (s, gi) { var seen = []; s.forEach(function (r) { if (r.tie.length && seen.indexOf(r.tie) < 0) { seen.push(r.tie); out.push({ g: gi, ids: r.tie.slice(), rank: r.rank }); } }); });
  return out;
}

/* 最終順位 [{id, place}] */
function finalPlaces(D) {
  var c = D.cfg, res = [];
  var leagueOrder = function () {
    if (D.stand.length <= 1) return (D.stand[0] || []).map(function (r) { return { id: r.id, place: r.rank }; });
    /* 組が複数：組の順位ごとに、組をまたいで比べる */
    var keys = D.keys.filter(function (k) { return k !== 'h2h'; }), rows = [];
    D.stand.forEach(function (s, gi) { s.forEach(function (r) { rows.push({ id: r.id, gr: r.rank, r: r.row, g: gi }); }); });
    rows.sort(function (a, b) { if (a.gr !== b.gr) return a.gr - b.gr; for (var i = 0; i < keys.length; i++) { var va = kv(a.r, keys[i]), vb = kv(b.r, keys[i]); if (va !== vb) return vb - va; } return 0; });
    var out = [];
    rows.forEach(function (x, i) {
      var prev = rows[i - 1], same = prev && prev.gr === x.gr && keys.every(function (k) { return kv(prev.r, k) === kv(x.r, k); });
      out.push({ id: x.id, place: same ? out[i - 1].place : i + 1 });
    });
    return out;
  };
  if (hasKo(c) && D.doc.bracket) {
    var seeds = D.s2.seeds || [];
    var pl = ENG.bracketPlaces(D.doc.bracket, D.koRes, seeds);
    var inKo = {}; seeds.forEach(function (id) { inKo[id] = 1; });
    Object.keys(pl).forEach(function (id) { res.push({ id: id, place: pl[id] }); });
    seeds.forEach(function (id) { if (!pl[id]) res.push({ id: id, place: null }); });
    if (hasLeague(c)) {
      var base = seeds.length, lo = leagueOrder().filter(function (x) { return !inKo[x.id]; });
      var prevP = null, prevOut = 0;
      lo.forEach(function (x, i) { var p = (i > 0 && x.place === lo[i - 1].place) ? prevOut : base + i + 1; prevOut = p; res.push({ id: x.id, place: p }); });
    }
  } else res = leagueOrder();
  res.sort(function (a, b) { return (a.place || 999) - (b.place || 999); });
  return res;
}
function teamStats(D, id) {
  var w = 0, d = 0, l = 0, sw = 0, sl = 0, pt = 0, pl = 0;
  D.all.forEach(function (m) {
    if (!m.ev.done || !m.t || m.t.indexOf(id) < 0) return;
    var i = m.t.indexOf(id); pl++;
    sw += m.ev.sets[i]; sl += m.ev.sets.reduce(function (s, v) { return s + v; }, 0) - m.ev.sets[i]; pt += m.ev.pts[i];
    if (m.ev.draw) d++; else if (m.ev.place[i] === 1) w++; else l++;
  });
  return { w: w, d: d, l: l, sw: sw, sl: sl, pt: pt, pl: pl };
}
/* 試合の点数の短い表し（セットの点数） */
function scoreLine(m, cfg) {
  if (!m.s || !m.s.length) return '';
  var useP = m.s.some(function (s) { return s && s.p; });
  if (!useP) return m.ev.sets.join('-');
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
  if (m.f.k !== 'one') bits.push('取ったセット ' + setsLine(m));
  if (ev.hasPts) bits.push('合計 ' + ev.pts.slice(0, m.k).join('-') + '点');
  return s + (bits.length ? '（' + bits.join('・') + '）' : '');
}
