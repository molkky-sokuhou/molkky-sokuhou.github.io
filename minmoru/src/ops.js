/* みんもる：運営の操作（サーバーの今の中身を受け取り、新しい中身を返す。条件が合わなければ理由付きで止める）
   1日＝1つの文書。名簿（people）はその日ずっと持ち、ゲームを何回でも選び直す。終わったゲームは past にまとめ、全試合は pub/g番号 に置く */
'use strict';
function stop(msg) { var e = new Error(msg); e.code = 'stop'; throw e; }
function newRev() { return 'u' + ENG.rid(20); }
function hasRes(m) { return !!(m && m.s && m.s.length); }
function hasResults(doc, st) { return Object.keys(doc.m || {}).some(function (id) { return (!st || doc.m[id].st === st) && hasRes(doc.m[id]); }); }
function cleanName(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 30); }
/* 結果の入っている試合の並び。確認の窓を開いたときと、実行するときとで同じかを見る */
function resSig(doc, st) { return Object.keys(doc.m || {}).filter(function (id) { return (!st || doc.m[id].st === st) && hasRes(doc.m[id]); }).map(function (id) { return id + ':' + (doc.m[id].v || ''); }).sort().join(','); }
function chk(doc, seen, st) { if (seen !== undefined && seen !== null && resSig(doc, st) !== seen) stop('確かめている間に、新しい結果が入りました。もう一度開いて確かめてください'); }

var OPS = {
  /* ---------- 1日 ---------- */
  newDay: function (prev, keepPeople) {
    var d = {
      sv: 2, dy: 'd' + ENG.rid(12), ev: 'e' + ENG.rid(16), rev: newRev(), status: 'prep', gno: 1, seq: 0,
      name: prev && prev.name ? prev.name : 'みんもる', date: todayStr(), note: '', cfg: prev && prev.cfg ? fixCfg(prev.cfg) : defCfg(), map: prev && prev.map ? clone(prev.map) : null,
      people: keepPeople && prev ? (prev.people || []).map(function (p) { return { id: p.id, n: p.n }; }) : [], teams: {}, tord: [], m: {}, st: {}, br: [], past: [],
      pinOn: prev ? prev.pinOn !== false : true, pinId: '', input: false
    };
    if (prev && prev.past && prev.past.length) d._del = prev.past.map(function (g) { return 'pub/g' + g.no; });
    return d;
  },
  need: function (doc, st, msg) { if (!doc) stop('まだ始めていません'); if (doc.status !== st) stop(msg || (st === 'prep' ? 'もうゲームが始まっています' : 'ゲームが進行中ではありません')); },
  setInfo: function (doc, info) {
    if (!doc) stop('まだ始めていません'); var d = clone(doc);
    if ('name' in info) d.name = cleanName(info.name) || 'みんもる'; if ('date' in info) d.date = info.date || todayStr();
    if ('note' in info) d.note = String(info.note || '').slice(0, 300); if ('map' in info) d.map = info.map;
    d.rev = newRev(); return d;
  },

  /* ---------- 名簿 ---------- */
  addPeople: function (doc, names) {
    if (!doc) stop('まだ始めていません');
    var d = clone(doc), have = {}, added = 0, dup = []; d.people = d.people || [];
    d.people.forEach(function (p) { have[p.n] = 1; });
    names.forEach(function (n) { n = cleanName(n); if (!n) return; if (have[n]) { dup.push(n); return; } have[n] = 1; d.people.push({ id: 'p' + ENG.rid(10), n: n }); added++; });
    if (!added) { if (dup.length) stop('同じ名前の人がもういます（' + dup.join('、') + '）'); return null; }
    if (doc.status === 'prep') { d._cleared = d.tord.length > 0; d.teams = {}; d.tord = []; }
    d.rev = newRev(); d._dup = dup; return d;
  },
  renamePerson: function (doc, id, name) {
    var d = clone(doc); name = cleanName(name); if (!name) stop('名前が空です');
    var p = (d.people || []).filter(function (x) { return x.id === id; })[0]; if (!p) stop('その人はもういません');
    if (d.people.some(function (x) { return x.id !== id && x.n === name; })) stop('同じ名前の人がもういます');
    p.n = name; OPS._names(d); d.rev = newRev(); return d;
  },
  /* 名簿の名前を、組の名前とメンバーに写す */
  _names: function (d) {
    var nm = {}; (d.people || []).forEach(function (p) { nm[p.id] = p.n; });
    Object.keys(d.teams || {}).forEach(function (t) {
      var T = d.teams[t]; if (!T.pids) return;
      if (T.pids.length) T.mem = T.pids.map(function (x) { return nm[x] || '？'; });
      if (T.auto && T.pids.length) T.n = T.mem.join('・');
    });
  },
  removePerson: function (doc, id) {
    OPS.need(doc, 'prep', 'ゲーム中は外せません。「休み」にしてください');
    if ((doc.past || []).some(function (g) { return g.ps && g.ps[id]; })) stop('きょうのゲームに出た人なので外せません。「休み」にすると、次から組に入りません');
    var d = clone(doc); d.people = d.people.filter(function (x) { return x.id !== id; }); d.teams = {}; d.tord = []; d.rev = newRev(); return d;
  },
  /* 出る／休み（準備中）。ゲーム中は leave / join を使う */
  setOff: function (doc, id, off) {
    var d = clone(doc), p = (d.people || []).filter(function (x) { return x.id === id; })[0]; if (!p) stop('その人はもういません');
    if (doc.status === 'run' && OPS.teamOf(doc, id)) stop('いまのゲームに出ています');
    if (off) p.off = 1; else delete p.off;
    if (doc.status === 'prep') { d.teams = {}; d.tord = []; }
    d.rev = newRev(); return d;
  },
  teamOf: function (doc, pid) { return Object.keys(doc.teams || {}).filter(function (t) { return (doc.teams[t].pids || []).indexOf(pid) >= 0 && !doc.teams[t].out; })[0] || null; },

  /* ---------- 組 ---------- */
  _team: function (d, pids, i, unit) {
    var id = 't' + ENG.rid(8), auto = unit <= 2 && pids.length <= 2;
    d.teams[id] = { n: auto ? '' : 'チーム' + letter(i), mem: [], pids: pids.slice() }; if (auto) d.teams[id].auto = 1;
    d.tord.push(id); return id;
  },
  /* fixed：決めた組  T：チーム数  avoid：前のゲームと同じ組を避ける */
  makeTeams: function (doc, unit, fixed, T, avoid) {
    OPS.need(doc, 'prep'); var d = clone(doc), ids = active(d).map(function (p) { return p.id; });
    if (ids.length < 2) stop('出る人が2人以上必要です');
    d.cfg = fixCfg(d.cfg); d.cfg.unit = unit; d.teams = {}; d.tord = [];
    if (unit === 1) ENG.shuffle(ids).forEach(function (x, i) { OPS._team(d, [x], i, 1); });
    else {
      var g = ENG.makeTeams(ids, T || guessTeams(ids.length, unit), fixed, avoid ? metPairs(doc) : null);
      if (typeof g === 'string') stop(g);
      g.forEach(function (x, i) { OPS._team(d, x, i, unit); });
    }
    OPS._names(d); d.rev = newRev(); return d;
  },
  editTeam: function (doc, id, name, before) {
    var d = clone(doc), T = d.teams && d.teams[id]; if (!T) stop('そのチームはもうありません');
    if (before !== undefined && T.n !== before) stop('ほかの端末でこのチームが直されました。開き直してください');
    name = cleanName(name); if (!name) stop('チーム名が空です');
    if (Object.keys(d.teams).some(function (t) { return t !== id && d.teams[t].n === name; })) stop('同じ名前のチームがもうあります');
    T.n = name; delete T.auto; d.rev = newRev(); return d;
  },

  /* ---------- 始める ---------- */
  checkStart: function (doc, cfg) {
    var c = fixCfg(cfg || doc.cfg), P = active(doc).length, n = c.unit === 1 ? P : (doc.tord || []).length;
    if (P < 2) return '出る人を2人以上入れてください';
    if (c.unit > 1 && (!n || fixCfg(doc.cfg).unit !== c.unit)) return 'まだ組ができていません。「組」で組んでください';
    if (n < 2) return 'チームが2つ以上必要です';
    if (c.fmt === 'grp' && n < c.lg.groups * 2) return c.lg.groups + 'グループに分けるには、' + (c.lg.groups * 2) + 'チーム以上必要です（いま ' + n + '）';
    if (c.fmt === 'rnd' && c.lg.size === 3 && n < 3) return '3チーム戦には3チーム以上必要です';
    var ge = gamesEach(c, n); if (hasLeague(c) && c.minG > ge.min) return '順位に入る最低の試合数が' + c.minG + '試合です。この形式だと' + ge.min + '試合までのチームが出るので、' + ge.min + '以下にしてください';
    return koProblem(c, n);
  },
  start: function (doc, cfg, seenRev) {
    OPS.need(doc, 'prep');
    if (seenRev && doc.rev !== seenRev) stop('ほかの端末で名簿か組が変わりました。確かめてから、もう一度押してください');
    var why = OPS.checkStart(doc, cfg); if (why) stop(why);
    var d = clone(doc); if (cfg) d.cfg = fixCfg(cfg); d.cfg.keys = effKeys(d.cfg);
    if (d.cfg.unit === 1) { d = OPS.makeTeams(Object.assign(d, { status: 'prep' }), 1); }
    d.m = {}; d.st = {}; d.br = [];
    if (hasLeague(d.cfg)) OPS._league(d, d.tord.slice()); else OPS._brackets(d, [ENG.shuffle(d.tord)], 0);
    d.status = 'run'; d.input = true; d.started = Date.now(); delete d.ended; delete d.final; d.rev = newRev();
    return d;
  },
  _mid: function (d) { d.seq = (d.seq || 0) + 1; return 'm' + d.seq; }, /* 試合の番号は使い回さない（届いていない結果が別の試合に入らないように） */
  _putLeague: function (d, list) { list.forEach(function (m) { d.m[OPS._mid(d)] = { st: 1, n: m.n, c: m.c, r: m.r, g: m.g || 0, t: m.t, s: [], v: '' }; }); },
  _league: function (d, ids) {
    var c = d.cfg, L = ENG.buildLeague(ids, { kind: c.fmt, times: c.lg.times, groups: c.lg.groups, rounds: c.lg.rounds, size: c.lg.size }, c.courts, 0);
    d.m = {}; OPS._putLeague(d, L.matches);
    d.st = { groups: (L.groups || [ids]).map(function (g) { return { t: g.slice() }; }), order: {} };
  },
  /* lists：トーナメントごとのシード順。上位・下位は同じ時間に並べて進める */
  _brackets: function (d, lists, start) {
    var c = d.cfg, nm = koNames(c), slotIn = [];
    d.br = []; d.bgen = (d.bgen || 0) + 1;
    lists.forEach(function (seeds, bi) {
      var B = ENG.buildBracket(seeds.length, !!c.ko.third).matches, pre = 'b' + d.seq + '_' + d.bgen + '_' + bi + '_';
      B.forEach(function (m) { m.id = pre + m.id; m.src.forEach(function (s) { if (s.m) s.m = pre + s.m; }); });
      d.br.push({ nm: nm[bi] || '', seeds: seeds.slice(), b: B });
      var fin = B.filter(function (x) { return !x.third; }).reduce(function (a, x) { return !a || x.kr > a.kr ? x : a; }, null);
      B.forEach(function (m) { d.m[m.id] = { st: 2, bi: bi, s: [], v: '' }; if (bi === 0 && m === fin) d.m[m.id].fin = 1; });
    });
    OPS._slotKo(d, start, function () { return true; });
  },
  /* トーナメントの第N試合とコート。前の試合を待たずにできる試合は早い回へ。3位決定戦は決勝と同じ回に */
  _slotKo: function (d, start, pick) {
    var lv = {}, byL = {}, slot = start || 0, c = d.cfg;
    d.br.forEach(function (b, bi) {
      b.b.forEach(function (m) { if (m.third) return; var l = 1; m.src.forEach(function (s) { if (s.m) l = Math.max(l, lv[s.m] + 1); }); lv[m.id] = l; });
      var top = Math.max.apply(null, b.b.filter(function (m) { return !m.third; }).map(function (m) { return lv[m.id]; }).concat([1]));
      b.b.forEach(function (m) { if (m.third) lv[m.id] = top; if (pick(m.id)) (byL[lv[m.id]] = byL[lv[m.id]] || []).push({ id: m.id, third: !!m.third, kr: m.kr, bi: bi }); });
    });
    Object.keys(byL).map(Number).sort(function (a, b) { return a - b; }).forEach(function (l) {
      var list = byL[l].sort(function (a, b) { return a.bi - b.bi || (a.third ? 1 : 0) - (b.third ? 1 : 0) || a.kr - b.kr; });
      for (var i = 0; i < list.length; i += c.courts) { slot++; list.slice(i, i + c.courts).forEach(function (m, j) { d.m[m.id].n = slot; d.m[m.id].c = j + 1; }); }
    });
  },
  /* 組み合わせを全部作り直す・準備に戻す（結果が1つもない間だけ） */
  unpublish: function (doc) {
    OPS.need(doc, 'run'); if (hasResults(doc)) stop('結果がもう入っているので、準備には戻せません');
    if ((doc.tord || []).some(function (t) { return doc.teams[t].out; })) stop('途中で帰ったチームがあるので、準備には戻せません');
    var d = clone(doc); d.status = 'prep'; d.m = {}; d.st = {}; d.br = []; d.input = false; d.rev = newRev(); return d;
  },

  /* ---------- 途中で変える（入っている結果は残し、これからの試合だけ変える） ---------- */
  /* いまの回（結果待ちの中でいちばん早い第N試合）。みんなが投げている回なので動かさない */
  _cur: function (d, st) { var n = null; Object.keys(d.m).forEach(function (id) { var m = d.m[id]; if (m.st === st && !m.off && !hasRes(m) && (n === null || m.n < n)) n = m.n; }); return n; },
  changeMatch: function (doc, W) {
    OPS.need(doc, 'run'); var d = clone(doc), old = fixCfg(doc.cfg), c = fixCfg(Object.assign({}, old, { f1: W.f1, f2: W.f2, ff: W.ff, r100: W.r100 }));
    Object.keys(d.m).forEach(function (id) {
      var m = d.m[id]; if (!hasRes(m)) { delete m.f; return; }
      var o = formOf(old, m); m.f = o; if (formKey(formOf(c, Object.assign({}, m, { f: null }))) === formKey(o)) delete m.f;
    });
    d.cfg = c; d.rev = newRev(); return d;
  },
  changeRules: function (doc, W) { /* 制限・順位の決め方 */
    OPS.need(doc, 'run'); var d = clone(doc); d.cfg = fixCfg(d.cfg);
    var k = effKeys(Object.assign({}, d.cfg, { keys: W.keys }));
    var mg = Math.max(0, num(W.minG, 0)), diff = k.join() !== effKeys(d.cfg).join() || (hasLeague(d.cfg) && mg !== d.cfg.minG);
    if (d.br.length && diff) { if (hasResults(d, 2)) stop('本戦の結果が入っているので、順位の決め方は変えられません'); }
    var was = effKeys(d.cfg).join(); d.cfg.keys = k; d.cfg.tie = W.tie; d.cfg.minG = mg; d.cfg.lim = clone(W.lim);
    if (was !== k.join()) d.st.order = {};
    if (diff && d.br.length && hasLeague(d.cfg)) OPS._dropKo(d);
    d.rev = newRev(); return d;
  },
  changeCourts: function (doc, n) {
    if (!doc) stop('まだ始めていません'); var d = clone(doc); d.cfg = fixCfg(Object.assign({}, d.cfg, { courts: n }));
    if (doc.status === 'run') {
      var c1 = OPS._cur(d, 1), c2 = OPS._cur(d, 2);
      if (c1 !== null) {
        var by = {}, later = Object.keys(d.m).filter(function (id) { var m = d.m[id]; return m.st === 1 && !m.off && !hasRes(m) && m.n > c1; });
        later.sort(function (a, b) { return d.m[a].n - d.m[b].n || d.m[a].c - d.m[b].c; }).forEach(function (id) { (by[d.m[id].r] = by[d.m[id].r] || []).push(id); });
        var slot = OPS._lastKept(d, 1, later);
        Object.keys(by).map(Number).sort(function (a, b) { return a - b; }).forEach(function (r) { for (var i = 0; i < by[r].length; i += d.cfg.courts) { slot++; by[r].slice(i, i + d.cfg.courts).forEach(function (id, j) { d.m[id].n = slot; d.m[id].c = j + 1; }); } });
      } else if (c2 !== null) {
        var lt = Object.keys(d.m).filter(function (id) { var m = d.m[id]; return m.st === 2 && !hasRes(m) && m.n > c2; });
        OPS._slotKo(d, OPS._lastKept(d, 2, lt), function (id) { return lt.indexOf(id) >= 0; });
      }
    }
    d.rev = newRev(); return d;
  },
  _lastKept: function (d, st, moving) { var n = 0; Object.keys(d.m).forEach(function (id) { var m = d.m[id]; if (m.off || moving.indexOf(id) >= 0) return; if (m.st <= st && m.n > n) n = m.n; }); return n; },
  /* 残りの予選を組み直す。結果の入った試合と、いまの回の試合はそのまま */
  _replan: function (d) {
    var c = d.cfg, on = function (id) { return d.teams[id] && !d.teams[id].out; }, cur = OPS._cur(d, 1), maxR = 0, last = 0, met = {}, byes = {}, cnt = {};
    Object.keys(d.m).forEach(function (id) {
      var m = d.m[id]; if (m.st !== 1) return;
      if (!hasRes(m) && (!m.t.every(on) || m.off || cur === null || m.n > cur)) { delete d.m[id]; return; }
      maxR = Math.max(maxR, m.r); last = Math.max(last, m.n);
      for (var i = 0; i < m.t.length; i++) { cnt[m.t[i]] = (cnt[m.t[i]] || 0) + 1; for (var j = i + 1; j < m.t.length; j++) { var k = ENG.pairKey(m.t[i], m.t[j]); met[k] = (met[k] || 0) + 1; } }
    });
    var rounds = [];
    if (c.fmt === 'rnd') {
      /* 回の途中なら、その回の分は数えない。残りの回だけ、当たっていない相手と組む */
      var ids = d.st.groups[0].t.filter(on), R = c.lg.rounds - maxR;
      /* いまの回に入っていない試合が消えた分も、ここで埋まる */
      var most = Math.max.apply(null, ids.map(function (x) { return cnt[x] || 0; }).concat([0])); ids.forEach(function (x) { byes[x] = most - (cnt[x] || 0); });
      if (ids.length >= 2 && R > 0) rounds = ENG.roundsMatch(ids, R, c.lg.size === 3 ? 3 : 2, { met: met, byes: Object.keys(byes).reduce(function (o, x) { o[x] = byes[x]; return o; }, {}) }).map(function (rd) { return rd.map(function (t) { return { t: t.slice(), g: 0 }; }); });
    } else {
      d.st.groups.forEach(function (G, gi) {
        var a = G.t.filter(on), pairs = [];
        for (var i = 0; i < a.length; i++) for (var j = i + 1; j < a.length; j++) for (var q = met[ENG.pairKey(a[i], a[j])] || 0; q < (c.lg.times || 1); q++) pairs.push([a[i], a[j]]);
        ENG.packPairs(pairs).forEach(function (rd, ri) { rounds[ri] = (rounds[ri] || []).concat(rd.map(function (t) { return { t: t.slice(), g: gi }; })); });
      });
    }
    OPS._putLeague(d, ENG.assignSlots(rounds, c.courts, last, maxR).list);
  },
  _doneIds: function (d) { return Object.keys(d.m).filter(function (id) { return hasRes(d.m[id]); }).join(','); },
  _noKo: function (d) { if (d.br && d.br.length) { if (hasResults(d, 2)) return false; } return true; },
  _dropKo: function (d) { Object.keys(d.m).forEach(function (id) { if (d.m[id].st === 2) delete d.m[id]; }); d.br = []; },
  /* 途中で帰る：チームに人が残ればそのまま続け、いなくなればチームごと抜ける */
  leave: function (doc, pid) {
    OPS.need(doc, 'run'); var d = clone(doc); d.cfg = fixCfg(d.cfg);
    var t = OPS.teamOf(d, pid), p = d.people.filter(function (x) { return x.id === pid; })[0]; if (!p) stop('その人はもういません');
    p.off = 1; d._note = '';
    if (t) {
      var T = d.teams[t], done = OPS._doneIds(d);
      if (T.pids.length > 1) { T.pids = T.pids.filter(function (x) { return x !== pid; }); T.lv = T.lv || {}; T.lv[pid] = done; OPS._names(d); d._note = 'mem'; }
      else {
        if (d.tord.filter(function (x) { return !d.teams[x].out; }).length <= 2) stop('残りが1チームになります。ゲームを終えてください');
        T.out = 1; d._note = 'team';
        if (!(d.br && d.br.length) && !d.st.cut) OPS._replan(d); /* トーナメント中は、相手の不戦勝になる */
      }
    }
    d.rev = newRev(); return d;
  },
  /* 途中参加：to が今のチームなら加わる。無ければ pids で新しいチームとして入る */
  join: function (doc, pids, to) {
    OPS.need(doc, 'run'); var d = clone(doc); d.cfg = fixCfg(d.cfg);
    pids.forEach(function (x) { if (OPS.teamOf(d, x)) stop('もうチームに入っています'); var p = d.people.filter(function (q) { return q.id === x; })[0]; if (!p) stop('その人はもういません'); delete p.off; });
    var done = OPS._doneIds(d);
    if (to) {
      var T = d.teams[to]; if (!T || T.out) stop('そのチームはもうありません');
      pids.forEach(function (x) { T.pids.push(x); if (T.lv) delete T.lv[x]; T.jn = T.jn || {}; T.jn[x] = done; }); if (T.auto && T.pids.length > 2) { delete T.auto; }
    } else {
      if (!hasLeague(d.cfg)) stop('トーナメントの途中からは入れません。次のゲームから入れてください');
      if (d.br && d.br.length) stop('本戦が始まっています。次のゲームから入れてください');
      if (d.st.cut) stop('予選を切り上げています。先に「切り上げをやめる」を押してください');
      /* 1人のチームで一度帰った人は、同じチームで戻る */
      var back = pids.length === 1 && d.tord.filter(function (t) { var X = d.teams[t]; return X.out && X.pids.length === 1 && X.pids[0] === pids[0]; })[0];
      if (back) delete d.teams[back].out;
      else {
        var id = OPS._team(d, pids, d.tord.length, d.cfg.unit), g = 0;
        d.st.groups.forEach(function (G, i) { var n = function (x) { return x.t.filter(function (y) { return !d.teams[y].out; }).length; }; if (n(G) < n(d.st.groups[g])) g = i; });
        d.st.groups[g].t.push(id);
      }
      OPS._names(d); OPS._replan(d);
    }
    OPS._names(d); d.rev = newRev(); return d;
  },
  /* 予選をここまでにする。mode：all＝入っている結果を全部使う／even＝全部そろった回までを使う */
  evenRound: function (doc) {
    var bad = Infinity, max = 0; Object.keys(doc.m).forEach(function (id) { var m = doc.m[id]; if (m.st !== 1) return; if (!hasRes(m)) bad = Math.min(bad, m.r); max = Math.max(max, m.r); });
    return bad === Infinity ? max : bad - 1;
  },
  cutLeague: function (doc, mode, seen) {
    OPS.need(doc, 'run'); if (doc.br && doc.br.length) stop('本戦の組み合わせが出ています');
    chk(doc, seen, 1); if (!hasResults(doc, 1)) stop('まだ結果が1つも入っていません');
    var D = derive(doc); if (D.lg.some(function (m) { return hasRes(m) && !m.ev.done; })) stop('途中まで入っている試合があります。その試合の結果を入れるか、消してからにしてください');
    var d = clone(doc), R = OPS.evenRound(doc);
    if (mode === 'even' && R < 1) stop('全部そろった回がまだありません');
    Object.keys(d.m).forEach(function (id) { var m = d.m[id]; if (m.st !== 1) return; if (!hasRes(m)) m.off = 1; else if (mode === 'even' && m.r > R) m.xc = 1; });
    d.st.cut = mode === 'even' ? R : -1; d.st.order = {}; d.rev = newRev(); return d;
  },
  uncut: function (doc) {
    OPS.need(doc, 'run'); if (hasResults(doc, 2)) stop('本戦の結果が入っているので、戻せません');
    var d = clone(doc); OPS._dropKo(d); Object.keys(d.m).forEach(function (id) { delete d.m[id].off; delete d.m[id].xc; }); delete d.st.cut; d.st.order = {};
    Object.keys(d.m).forEach(function (id) { var m = d.m[id]; if (m.st === 1 && !hasRes(m) && m.t.some(function (t) { return d.teams[t].out; })) delete d.m[id]; });
    d.rev = newRev(); return d;
  },
  /* 本戦を決めて出す。W：決めた設定（進む数・分け方・試合の形）。seen：確認したときの進出チーム */
  advance: function (doc, W, seen) {
    OPS.need(doc, 'run'); var d = clone(doc); d.cfg = fixCfg(d.cfg);
    if (W) { d.cfg.ko = clone(W.ko); d.cfg.f2 = clone(W.f2); d.cfg.ff = clone(W.ff); d.cfg.r100 = W.r100; d.cfg = fixCfg(d.cfg); OPS._freeze(d, doc); }
    if (!hasLeague(d.cfg)) stop('このゲームは初めからトーナメントです');
    if (hasResults(doc, 2)) stop('本戦の結果がもう入っているので、出し直せません');
    var D = derive(Object.assign({}, d, { br: [] })); if (!D.lgDone) stop('予選の結果がまだそろっていません');
    var N = d.tord.filter(function (t) { return !d.teams[t].out; }).length, why = koProblem(d.cfg, N); if (why) stop(why);
    if (!hasKo(d.cfg)) stop('トーナメントの分け方を選んでください');
    var q = qualifiers(D); if (seen && JSON.stringify(q.lists) !== seen) stop('確かめている間に順位が変わりました。もう一度確かめてください');
    OPS._dropKo(d); OPS._brackets(d, q.lists, OPS._lastKept(d, 1, [])); d.input = true;
    d.rev = newRev(); return d;
  },
  /* r100 を変えたとき、予選の終わった試合は前の決め方のまま */
  _freeze: function (d, doc) { var old = fixCfg(doc.cfg); Object.keys(d.m).forEach(function (id) { var m = d.m[id]; if (m.st === 1 && hasRes(m) && !m.f && formKey(formOf(old, m)) !== formKey(formOf(d.cfg, m))) m.f = formOf(old, m); }); },
  /* 本戦の予定だけ変える（予選の途中） */
  setKo: function (doc, W) {
    OPS.need(doc, 'run'); if (doc.br && doc.br.length) stop('本戦の組み合わせが出ています');
    var d = clone(doc); d.cfg = fixCfg(d.cfg); if (!hasLeague(d.cfg)) stop('このゲームは初めからトーナメントです');
    d.cfg.ko = clone(W.ko); d.cfg.f2 = clone(W.f2); d.cfg.ff = clone(W.ff); d.cfg.r100 = W.r100; d.cfg = fixCfg(d.cfg); OPS._freeze(d, doc); d.rev = newRev(); return d;
  },
  /* 本戦を取りやめて予選の結果に戻す（本戦の結果が入る前だけ） */
  dropKo: function (doc) { OPS.need(doc, 'run'); if (!hasLeague(fixCfg(doc.cfg))) stop('このゲームは初めからトーナメントです'); if (hasResults(doc, 2)) stop('本戦の結果がもう入っているので、取りやめられません'); var d = clone(doc); OPS._dropKo(d); d.rev = newRev(); return d; },
  /* 並んだチームの順番（モルックアウト・ジャンケンの結果）。本戦の結果が入っていなければ本戦も出し直す */
  setOrder: function (doc, g, ids) {
    var d = clone(doc); d.st = d.st || {}; d.st.order = d.st.order || {};
    d.st.order[g] = (d.st.order[g] || []).filter(function (x) { return ids.indexOf(x) < 0; }).concat(ids);
    var note = '';
    if (d.br && d.br.length && doc.status === 'run') { if (hasResults(d, 2)) note = 'kept'; else { d = OPS.advance(d, null); note = 'rebuilt'; } }
    if (d.status === 'done') d.final = finalPlaces(derive(d));
    d.rev = newRev(); d._note = note; return d;
  },
  /* 結果を保存（運営）。base：開いたときの版。force：今の結果を見たうえで上書き */
  setResult: function (doc, id, item, base, force) {
    if (!doc || doc.ev !== item.ev) stop('ゲームが変わりました');
    var m = doc.m && doc.m[id]; if (!m || m.off) stop('この試合はもうありません');
    if (item.fk && formKey(formOf(fixCfg(doc.cfg), m)) !== item.fk) stop('この試合の形が変わりました。開き直して入れてください');
    if (!force && (m.v || '') !== (base || '') && !BK.same({ s: m.s || [], pk: m.pk === undefined ? null : m.pk }, { s: item.s || [], pk: item.pk === undefined ? null : item.pk })) {
      var e = new Error('ほかの端末で結果が変わりました'); e.code = 'conflict'; e.current = clone(m); throw e;
    }
    var d = clone(doc); d.m[id] = BK.newMatch(m, item, 'u', Date.now());
    if (!item.s || !item.s.length) { d.m[id].s = []; delete d.m[id].pk; delete d.m[id].x; }
    d.rev = item.op; return d;
  },

  /* ---------- ゲームを終える・次のゲーム ---------- */
  finish: function (doc, seen) {
    OPS.need(doc, 'run'); chk(doc, seen); if (!hasResults(doc)) stop('まだ結果が1つも入っていません。やめるときは「準備に戻す」を使ってください');
    var d = clone(doc); d.status = 'done'; d.input = false; d.ended = Date.now(); d.final = finalPlaces(derive(doc)); d.rev = newRev(); return d;
  },
  reopen: function (doc) { OPS.need(doc, 'done', 'ゲームは終わっていません'); var d = clone(doc); d.status = 'run'; d.input = true; delete d.final; d.rev = newRev(); return d; },
  /* 終わったゲームを記録に入れ、名簿はそのままで次のゲームの準備へ */
  nextGame: function (doc) {
    OPS.need(doc, 'done', '先にいまのゲームを終えてください');
    var d = clone(doc), no = doc.gno || 1, full0 = clone(doc); delete full0.past; delete full0.people; full0.arch = 1;
    d.past = (d.past || []).concat([summarize(doc)]); d.gno = no + 1; d.ev = 'e' + ENG.rid(16);
    d.status = 'prep'; d.teams = {}; d.tord = []; d.m = {}; d.st = {}; d.br = []; d.input = false; delete d.final; delete d.started; delete d.ended;
    d.rev = newRev(); d._also = {}; d._also['pub/g' + no] = full0; return d;
  },
  setInput: function (doc, on) { OPS.need(doc, 'run'); var d = clone(doc); d.input = !!on; d.rev = newRev(); return d; },
  setPin: function (doc, pinId, on) { var d = clone(doc); d.pinId = pinId; d.pinOn = !!on; d.rev = newRev(); return d; }
};
if (typeof module !== 'undefined') module.exports = OPS;
