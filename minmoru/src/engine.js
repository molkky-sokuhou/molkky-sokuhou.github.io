/* みんもる：大会の形式（組み合わせ・試合の勝ち負け・順位・トーナメント）。画面や保存先を知らない計算だけ */
var ENG = (function () {
  'use strict';

  /* ---------- 乱数 ---------- */
  var rnd = function () {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) { var a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; }
    return Math.random();
  };
  function setRandom(f) { rnd = f; }
  function shuffle(arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rid(n) { var s = ''; var c = '0123456789abcdef'; for (var i = 0; i < (n || 20); i++) s += c[Math.floor(rnd() * 16)]; return s; }

  /* ---------- 試合の形 ---------- */
  /* f = { k, n }  one=1セット勝負  two=2セット（取ったセット数）  bo=nセット先取
     sum=裏表100点（2セットの合計点で勝負）  n100=新100点（1セット目の点を持ち越し、2セット目でちょうど100点をめざす。r=届かなかったときの決め方） */
  function maxSets(f) { return f.k === 'one' ? 1 : f.k === 'bo' ? 2 * (f.n || 2) - 1 : 2; }
  function byTotal(f) { return f.k === 'sum' || f.k === 'n100'; }
  function maxPt(f, j) { return f.k === 'n100' && j === 1 ? 100 : 50; }
  function fmtName(f) {
    if (!f) return '';
    if (f.k === 'one') return '1セットマッチ';
    if (f.k === 'two') return '2セットマッチ';
    if (f.k === 'sum') return '裏表100点';
    if (f.k === 'n100') return '新100点';
    return (f.n || 2) + 'セット先取';
  }
  function fmtShort(f) { return !f ? '' : f.k === 'one' ? '1セット' : f.k === 'two' ? '2セット' : f.k === 'sum' ? '裏表100' : f.k === 'n100' ? '新100' : (f.n || 2) + '先'; }

  /* セットの勝者（添字）。得点入力 {p:[..]}：最高点が1チームだけならそのチーム。同点なら w で決める。勝敗だけの入力 {w:i} */
  function setWinner(s, k) {
    if (!s) return -1;
    if (s.p && s.p.length) {
      var p = s.p, mx = -1, who = [], i;
      for (i = 0; i < k; i++) { var v = typeof p[i] === 'number' ? p[i] : null; if (v === null) return -1; }
      for (i = 0; i < k; i++) { if (p[i] > mx) { mx = p[i]; who = [i]; } else if (p[i] === mx) who.push(i); }
      if (who.length === 1) return who[0];
      return typeof s.w === 'number' && who.indexOf(s.w) >= 0 ? s.w : -1;
    }
    return typeof s.w === 'number' && s.w >= 0 && s.w < k ? s.w : -1;
  }
  function setNeedsPick(s, k) {
    if (!s || !s.p) return false;
    var mx = Math.max.apply(null, s.p.slice(0, k)); var c = 0;
    for (var i = 0; i < k; i++) if (s.p[i] === mx) c++;
    return c > 1;
  }

  /* 点数で決める形（裏表100点・新100点）。勝ち負けだけの入力なら {w:i} 1つで決まり */
  function evalTotal(m, f, ko, k) {
    var r = { done: false, sets: [], pts: [], place: null, win: -1, draw: false, needPick: false, played: 0, hasPts: false }, i, j;
    for (i = 0; i < k; i++) { r.sets.push(0); r.pts.push(0); }
    var S = (m && m.s) || [], P = [];
    if (S[0] && !S[0].p && typeof S[0].w === 'number') {
      r.played = 1; r.done = true; r.win = S[0].w; r.sets[r.win] = 1; r.place = r.sets.map(function (v) { return v ? 1 : 2; }); return r;
    }
    for (j = 0; j < S.length && j < 2; j++) {
      var s = S[j], ok = s && s.p; for (i = 0; ok && i < k; i++) if (typeof s.p[i] !== 'number') ok = false;
      if (!ok) break;
      P.push(s.p); r.played++; r.hasPts = true;
      if (s.z) { r.cut = true; break; }
    }
    if (!P.length) return r;
    var last = P[P.length - 1];
    for (i = 0; i < k; i++) {
      r.pts[i] = f.k === 'n100' ? last[i] : P.reduce(function (a, p) { return a + p[i]; }, 0);
      r.sets[i] = P.reduce(function (a, p, x) { return a + (p[i] === maxPt(f, x) ? 1 : 0); }, 0);
    }
    if (r.played < 2 && !r.cut) return r;
    var val = r.pts.map(function (v) { return [v]; });
    if (f.k === 'n100' && r.played === 2 && last.indexOf(100) < 0) {
      if (f.r === 'draw') val = val.map(function () { return [0]; });
      else if (f.r === 's50') val = val.map(function (v, x) { return [P[0][x] === 50 ? 1 : 0, v[0]]; });
    }
    var cmp = function (a, b) { for (var q = 0; q < val[a].length; q++) if (val[a][q] !== val[b][q]) return val[b][q] - val[a][q]; return 0; };
    return settle(r, cmp, m, ko, k);
  }
  /* 並び順から順位と勝ちを決める。1位が並んだら pk（モルックアウトなどの勝者） */
  function settle(r, cmp, m, ko, k) {
    var idx = [], place = [], i;
    for (i = 0; i < k; i++) { idx.push(i); place.push(0); }
    idx.sort(function (a, b) { return cmp(a, b) || a - b; });
    for (i = 0; i < k; i++) { var a = idx[i]; place[a] = (i > 0 && cmp(idx[i - 1], a) === 0) ? place[idx[i - 1]] : i + 1; }
    var firsts = idx.filter(function (x) { return place[x] === 1; });
    if (firsts.length > 1 && typeof m.pk === 'number' && firsts.indexOf(m.pk) >= 0) {
      firsts.forEach(function (x) { if (x !== m.pk) place[x] = 2; });
      firsts = [m.pk];
    }
    r.place = place;
    if (firsts.length === 1) { r.win = firsts[0]; r.done = true; }
    else if (ko) { r.needPick = true; r.done = false; }
    else { r.draw = true; r.done = true; }
    return r;
  }

  /* 試合の評価。k=チーム数。ko=トーナメント（必ず1チームが勝ち上がる）
     戻り値 {done, sets:[取ったセット数], pts:[合計点], place:[1..k], win:勝者の添字(-1=なし), draw, needPick, played:セット数} */
  function evalMatch(m, f, ko, k) {
    k = k || (m && m.t ? m.t.length : 2);
    if (byTotal(f)) return evalTotal(m, f, ko, k);
    var r = { done: false, sets: [], pts: [], place: null, win: -1, draw: false, needPick: false, played: 0, hasPts: false };
    for (var i = 0; i < k; i++) { r.sets.push(0); r.pts.push(0); }
    var S = (m && m.s) || [], max = maxSets(f), need = f.k === 'bo' ? (f.n || 2) : 0;
    var decided = false;
    for (var j = 0; j < S.length && j < max; j++) {
      var s = S[j]; if (!s) break;
      var w = setWinner(s, k);
      if (w < 0) { if (s.p || typeof s.w === 'number') r.needPick = r.needPick || setNeedsPick(s, k); break; }
      r.played++; r.sets[w]++;
      if (s.p) { r.hasPts = true; for (var q = 0; q < k; q++) r.pts[q] += s.p[q] || 0; }
      if (need && r.sets[w] >= need) { decided = true; break; }
      if (s.z) { decided = r.cut = true; break; } /* 時間切れでここまで */
    }
    if (f.k === 'one') decided = decided || r.played >= 1;
    if (f.k === 'two') decided = decided || r.played >= 2;
    if (!decided) return r;
    /* 順位：取ったセット数 → （トーナメントか3チーム戦なら）合計点 → 運営・参加者が選んだ勝者（pk） */
    var usePts = ko || k > 2 || r.cut;
    return settle(r, function (a, b) { if (r.sets[b] !== r.sets[a]) return r.sets[b] - r.sets[a]; if (usePts && r.hasPts && r.pts[b] !== r.pts[a]) return r.pts[b] - r.pts[a]; return 0; }, m, ko, k);
  }

  /* ---------- 総当たり（サークル方式） ---------- */
  function roundRobin(ids, times) {
    var a = ids.slice(); if (a.length < 2) return [];
    if (a.length % 2) a.push(null);
    var n = a.length, rounds = [];
    for (var t = 0; t < (times || 1); t++) {
      var arr = a.slice();
      for (var r = 0; r < n - 1; r++) {
        var pairs = [];
        for (var i = 0; i < n / 2; i++) {
          var x = arr[i], y = arr[n - 1 - i];
          if (x !== null && y !== null) pairs.push((r + t) % 2 ? [y, x] : [x, y]);
        }
        rounds.push(pairs);
        arr = [arr[0]].concat([arr[n - 1]], arr.slice(1, n - 1));
      }
    }
    return rounds;
  }

  /* グループ分け：並び順をジグザグに配る（A,B,C,C,B,A…）。人数差は最大1 */
  function splitGroups(ids, k) {
    var g = []; for (var i = 0; i < k; i++) g.push([]);
    for (i = 0; i < ids.length; i++) { var row = Math.floor(i / k), col = i % k; g[row % 2 ? k - 1 - col : col].push(ids[i]); }
    return g;
  }

  /* ---------- ラウンド数を決めて組む（まだ当たっていない相手を優先。2チーム戦・3チーム戦） ---------- */
  function partsFor(n, size) {
    if (size === 2) { var p = []; for (var i = 0; i + 1 < n; i += 2) p.push(2); return p; }
    if (n < 2) return [];
    if (n === 2) return [2];
    if (n === 4) return [2, 2];
    var r = n % 3, t = Math.floor(n / 3), out = [];
    if (r === 0) { for (i = 0; i < t; i++) out.push(3); }
    else if (r === 1) { for (i = 0; i < t - 1; i++) out.push(3); out.push(2, 2); }
    else { for (i = 0; i < t; i++) out.push(3); out.push(2); }
    return out;
  }
  function pairKey(a, b) { return a < b ? a + '|' + b : b + '|' + a; }
  /* init：途中から組み直すとき、これまでに当たった回数（met）と休んだ回数（byes） */
  function roundsMatch(ids, R, size, init) {
    var met = Object.assign({}, init && init.met), byes = {}, rounds = [];
    var key = function (a, b) { return a < b ? a + '|' + b : b + '|' + a; };
    ids.forEach(function (x) { byes[x] = (init && init.byes && init.byes[x]) || 0; });
    var parts = partsFor(ids.length, size);
    var used = parts.reduce(function (s, v) { return s + v; }, 0);
    for (var r = 0; r < R; r++) {
      var best = null, bestCost = Infinity;
      for (var att = 0; att < 300; att++) {
        /* お休みは、まだ休んでいない人から */
        var order = shuffle(ids);
        if (used < ids.length) order.sort(function (a, b) { return byes[b] - byes[a]; });
        var rest = order.slice(used), play = shuffle(order.slice(0, used));
        var groups = [], pos = 0, cost = 0;
        for (var p = 0; p < parts.length; p++) { var g = play.slice(pos, pos + parts[p]); pos += parts[p]; groups.push(g);
          for (var i = 0; i < g.length; i++) for (var j = i + 1; j < g.length; j++) cost += (met[key(g[i], g[j])] || 0) * 10 + 0; }
        if (cost < bestCost) { bestCost = cost; best = { groups: groups, rest: rest }; if (cost === 0) break; }
      }
      best.groups.forEach(function (g) { for (var i = 0; i < g.length; i++) for (var j = i + 1; j < g.length; j++) met[key(g[i], g[j])] = (met[key(g[i], g[j])] || 0) + 1; });
      best.rest.forEach(function (x) { byes[x]++; });
      rounds.push(best.groups);
    }
    return rounds;
  }

  /* 残っている対戦（[a,b] の並び）を、同じ回に同じチームが出ないように回へ分ける。残りの多いチームから */
  function packPairs(pairs) {
    var left = pairs.slice(), rounds = [];
    while (left.length) {
      var deg = {}; left.forEach(function (p) { deg[p[0]] = (deg[p[0]] || 0) + 1; deg[p[1]] = (deg[p[1]] || 0) + 1; });
      var best = null;
      for (var a = 0; a < 40; a++) {
        var ord = shuffle(left).sort(function (x, y) { return (deg[y[0]] + deg[y[1]]) - (deg[x[0]] + deg[x[1]]); });
        if (a % 2) ord = shuffle(left);
        var used = {}, rd = [];
        ord.forEach(function (p) { if (used[p[0]] || used[p[1]]) return; used[p[0]] = used[p[1]] = 1; rd.push(p); });
        if (!best || rd.length > best.length) best = rd;
      }
      rounds.push(best); left = left.filter(function (p) { return best.indexOf(p) < 0; });
    }
    return rounds;
  }

  /* ---------- チームを組む ---------- */
  /* ids：出る人  T：チーム数  fixed：先に決めた組（途中までの組もよい）  met：同じ組になった回数
     人数の差は最大1（決めた組がそれより多いときは、その組はそのまま）。戻り値 [[id..]..] または理由の文字 */
  function makeTeams(ids, T, fixed, met) {
    fixed = (fixed || []).map(function (g) { return g.filter(function (x) { return ids.indexOf(x) >= 0; }); }).filter(function (g) { return g.length; });
    met = met || {};
    if (fixed.length > T) return '決めた組が ' + fixed.length + ' あります。チーム数（' + T + '）を増やしてください';
    var inFix = {}; fixed.forEach(function (g) { g.forEach(function (x) { inFix[x] = 1; }); });
    var free = ids.filter(function (x) { return !inFix[x]; });
    /* 少ないところから1人ずつ足して、人数をそろえる */
    var size = []; for (var i = 0; i < T; i++) size.push(fixed[i] ? fixed[i].length : 0);
    var add = size.map(function () { return 0; });
    free.forEach(function () { var m = 0; size.forEach(function (v, j) { if (v <= size[m]) m = j; }); size[m]++; add[m]++; });
    if (size.some(function (v) { return !v; })) return '1人もいないチームができます。チーム数を減らしてください';
    var best = null, bc = Infinity;
    for (var a = 0; a < 400 && bc > 0; a++) {
      var sh = shuffle(free), pos = 0, cost = 0;
      var g = size.map(function (_, j) { var x = (fixed[j] || []).slice(), f0 = x.length; x = x.concat(sh.slice(pos, pos + add[j])); pos += add[j];
        for (var p = 0; p < x.length; p++) for (var q = Math.max(p + 1, f0); q < x.length; q++) cost += met[pairKey(x[p], x[q])] || 0; return x; });
      if (cost < bc) { bc = cost; best = g; }
    }
    return best;
  }

  /* ---------- コートと第N試合 ---------- */
  /* rounds：[[ {t:[..], g:組}... ], ...]  コート数ごとに区切って第N試合とコートを付ける */
  function assignSlots(rounds, courts, startSlot, startR) {
    var out = [], slot = startSlot || 0;
    rounds.forEach(function (rd, ri) {
      for (var i = 0; i < rd.length; i += courts) {
        slot++;
        rd.slice(i, i + courts).forEach(function (m, j) { m.r = (startR || 0) + ri + 1; m.n = slot; m.c = j + 1; out.push(m); });
      }
    });
    return { list: out, last: slot };
  }

  /* ---------- 予選（リーグ）を作る ---------- */
  /* cfg.lg = { kind:'rr'|'grp'|'rnd', times, groups, rounds, size } */
  function buildLeague(teamIds, lg, courts, startSlot) {
    var rounds = [], groups = null;
    if (lg.kind === 'grp') {
      groups = splitGroups(teamIds, Math.max(2, lg.groups || 2));
      var per = groups.map(function (g) { return roundRobin(g, lg.times || 1); });
      var maxR = Math.max.apply(null, per.map(function (x) { return x.length; }));
      for (var r = 0; r < maxR; r++) {
        var rd = [];
        per.forEach(function (gr, gi) { (gr[r] || []).forEach(function (p) { rd.push({ t: p.slice(), g: gi }); }); });
        rounds.push(rd);
      }
    } else if (lg.kind === 'rnd') {
      roundsMatch(teamIds, Math.max(1, lg.rounds || 3), lg.size === 3 ? 3 : 2).forEach(function (rd) {
        rounds.push(rd.map(function (t) { return { t: t.slice(), g: 0 }; }));
      });
    } else {
      roundRobin(teamIds, lg.times || 1).forEach(function (rd) { rounds.push(rd.map(function (p) { return { t: p.slice(), g: 0 }; })); });
    }
    var a = assignSlots(rounds, Math.max(1, courts), startSlot);
    var gmap = {};
    if (groups) groups.forEach(function (g, gi) { g.forEach(function (x) { gmap[x] = gi; }); });
    return { matches: a.list, groups: groups, gmap: gmap, last: a.last, rounds: rounds.length };
  }

  /* ---------- 順位 ---------- */
  var KEYS = {
    w: '勝ち数', wr: '勝率', rp: '順位点', sw: '取ったセット数', sd: 'セットの差', pt: '総得点', pd: '得失点差', h2h: '直接対決'
  };
  /* matches：このリーグの試合（{t, s, pk}）。f：試合の形 */
  function tableRows(teamIds, matches, f) {
    var rows = {};
    teamIds.forEach(function (id) { rows[id] = { id: id, pl: 0, w: 0, d: 0, l: 0, wins: 0, sw: 0, sl: 0, pt: 0, pa: 0, rp: 0, first: 0, rest: 0 }; });
    matches.forEach(function (m) {
      if (!m.t || m.t.some(function (x) { return !rows[x]; })) return;
      var k = m.t.length, ev = evalMatch(m, m.f || f, false, k);
      if (!ev.done) return;
      var setsAll = ev.sets.reduce(function (s, v) { return s + v; }, 0);
      var ptsAll = ev.pts.reduce(function (s, v) { return s + v; }, 0);
      m.t.forEach(function (id, i) {
        var R = rows[id]; R.pl++;
        R.sw += ev.sets[i]; R.sl += setsAll - ev.sets[i];
        R.pt += ev.pts[i]; R.pa += (k === 2 ? ptsAll - ev.pts[i] : 0);
        var pl = ev.place[i];
        if (k === 2) { if (ev.draw) { R.d++; R.rp += 1; } else if (pl === 1) { R.w++; R.rp += 2; } else R.l++; }
        else { if (pl === 1) R.w++; else R.l++; R.rp += pl === 1 ? 2 : pl === 2 ? 1 : 0; }
      });
    });
    Object.keys(rows).forEach(function (id) { var R = rows[id]; R.wins = R.w + R.d / 2; R.wr = R.pl ? R.wins / R.pl : 0; R.sd = R.sw - R.sl; R.pd = R.pt - R.pa; });
    return rows;
  }
  function keyVal(R, k) { return k === 'w' ? R.wins : k === 'wr' ? R.wr : k === 'rp' ? R.rp : k === 'sw' ? R.sw : k === 'sd' ? R.sd : k === 'pt' ? R.pt : k === 'pd' ? R.pd : 0; }

  /* 並べる：keys の順に比べ、並んだら次のキー。h2h は並んだチームどうしの試合だけで勝ち数を比べる。
     最後まで並んだら manual（運営が決めた順）。manual にもなければ同順位（tied:true） */
  function rankTeams(teamIds, matches, f, keys, manual) {
    var rows = tableRows(teamIds, matches, f);
    manual = manual || [];
    var out = [];
    function walk(bucket, ki) {
      if (bucket.length <= 1) { bucket.forEach(function (id) { out.push({ id: id, tie: [] }); }); return; }
      if (ki >= keys.length) {
        var inM = bucket.filter(function (id) { return manual.indexOf(id) >= 0; }).sort(function (a, b) { return manual.indexOf(a) - manual.indexOf(b); });
        var rest = bucket.filter(function (id) { return manual.indexOf(id) < 0; });
        if (inM.length === bucket.length || (rest.length === 0)) { inM.forEach(function (id) { out.push({ id: id, tie: [], manual: true }); }); return; }
        /* 決め方の残っていない並び：運営が並べた分を先に、残りは同順位 */
        inM.forEach(function (id) { out.push({ id: id, tie: [], manual: true }); });
        var tg = rest.slice();
        if (inM.length && rest.length === 1) { out.push({ id: rest[0], tie: [], manual: true }); return; }
        rest.forEach(function (id) { out.push({ id: id, tie: tg }); });
        return;
      }
      var k = keys[ki], vals = {};
      if (k === 'h2h') {
        var sub = matches.filter(function (m) { return m.t && m.t.length === 2 && bucket.indexOf(m.t[0]) >= 0 && bucket.indexOf(m.t[1]) >= 0; });
        var mini = tableRows(bucket, sub, f);
        bucket.forEach(function (id) { vals[id] = mini[id].wins; });
      } else bucket.forEach(function (id) { vals[id] = keyVal(rows[id], k); });
      var sorted = bucket.slice().sort(function (a, b) { return vals[b] - vals[a]; });
      var i = 0;
      while (i < sorted.length) {
        var j = i; while (j + 1 < sorted.length && vals[sorted[j + 1]] === vals[sorted[i]]) j++;
        walk(sorted.slice(i, j + 1), ki + 1);
        i = j + 1;
      }
    }
    /* 並びの初期順（同順位の中の表示順）は渡された順 */
    walk(teamIds.slice(), 0);
    /* 順位番号：tie がある行は同じ番号 */
    var rank = 0;
    for (var x = 0; x < out.length; x++) {
      var o = out[x];
      if (x > 0 && o.tie.length && out[x - 1].tie.length && out[x - 1].tie === o.tie) o.rank = out[x - 1].rank;
      else o.rank = x + 1;
      o.row = rows[o.id];
    }
    return out;
  }

  /* ---------- トーナメント ---------- */
  function seedOrder(P) { var a = [1]; while (a.length < P) { var n = a.length * 2 + 1, b = []; a.forEach(function (x) { b.push(x, n - x); }); a = b; } return a; }
  function roundTitle(remain) { return remain === 2 ? '決勝' : remain === 4 ? '準決勝' : remain === 8 ? '準々決勝' : null; }
  /* N チーム（シード順の添字 0..N-1）。戻り値 { matches:[{id, kr, src:[..], title, third?}], rounds } */
  function buildBracket(N, third) {
    var res = { matches: [], rounds: 0 };
    if (N < 2) return res;
    var P = 1; while (P < N) P *= 2;
    var order = seedOrder(P).map(function (s) { return s <= N ? { s: s - 1 } : null; });
    var cur = order, round = 0, remain = P, totalR = Math.log2(P);
    while (cur.length > 1) {
      round++;
      var next = [], idx = 0;
      for (var i = 0; i < cur.length; i += 2) {
        var a = cur[i], b = cur[i + 1];
        if (a && b) {
          idx++;
          var id = 'k' + round + '_' + idx;
          res.matches.push({ id: id, kr: round, src: [a, b], title: roundTitle(remain) || (round + '回戦') });
          next.push({ m: id, r: 'w' });
        } else next.push(a || b);
      }
      cur = next; remain /= 2;
    }
    res.rounds = round;
    if (third) {
      var semis = res.matches.filter(function (m) { return m.kr === totalR - 1; });
      if (totalR >= 2 && semis.length === 2) res.matches.push({ id: 'k' + totalR + '_3rd', kr: totalR, src: [{ m: semis[0].id, r: 'l' }, { m: semis[1].id, r: 'l' }], title: '3位決定戦', third: true });
    }
    /* 1回戦がシードだけで飛ばされた回は、回の番号を詰めない（表示は title） */
    return res;
  }
  /* 試合の中身から、トーナメントの各試合のチームを決める。seeds：シード順のチームID。get(id)：保存された試合（s,pk）。f(match)：その試合の形 */
  function resolveBracket(bracket, seeds, saved, fOf, isOut) {
    isOut = isOut || function () { return false; };
    var memo = {}, byId = {};
    bracket.forEach(function (m) { byId[m.id] = m; });
    function team(src) {
      if (!src) return null;
      if (typeof src.s === 'number') return seeds[src.s] || null;
      var r = info(src.m); if (!r || !r.ev.done) return null;
      var w = r.ev.win; if (w < 0) return null;
      return src.r === 'w' ? r.t[w] : r.t[1 - w];
    }
    function info(id) {
      if (memo[id]) return memo[id];
      var bm = byId[id]; if (!bm) return null;
      var t = [team(bm.src[0]), team(bm.src[1])];
      var sv = saved[id] || {};
      var ready = !!(t[0] && t[1]);
      var ev = ready ? evalMatch({ t: t, s: sv.s, pk: sv.pk }, fOf(bm), true, 2) : evalMatch({ t: [null, null], s: [] }, fOf(bm), true, 2);
      /* 保存された結果の対戦チームが今のチームと違うとき（前の試合を直した）は、結果を使わない */
      if (ready && sv.x && (sv.x[0] !== t[0] || sv.x[1] !== t[1])) { ev = evalMatch({ t: t, s: [] }, fOf(bm), true, 2); ev.stale = true; }
      /* 途中で帰ったチーム：結果のない試合は相手の不戦勝 */
      if (ready && !ev.done && !(sv.s && sv.s.length && !ev.stale) && (isOut(t[0]) || isOut(t[1]))) { var wi = isOut(t[0]) ? 1 : 0; ev = { done: true, wo: true, sets: [0, 0], pts: [0, 0], place: wi ? [2, 1] : [1, 2], win: wi, draw: false, needPick: false, played: 0, hasPts: false }; }
      memo[id] = { t: t, ev: ev, ready: ready, bm: bm };
      return memo[id];
    }
    var out = {};
    bracket.forEach(function (m) { out[m.id] = info(m.id); });
    return out;
  }
  /* トーナメントの最終順位：優勝・準優勝・3位（決定戦があれば4位も）・以下は負けた回ごとに同順位 */
  function bracketPlaces(bracket, res, seeds) {
    var places = {}, lostAt = {};
    var finalM = bracket.filter(function (m) { return !m.third; }).sort(function (a, b) { return b.kr - a.kr; })[0];
    if (!finalM) { if (seeds.length === 1) places[seeds[0]] = 1; return places; }
    var maxR = finalM.kr;
    bracket.forEach(function (m) {
      if (m.third) return;
      var r = res[m.id]; if (!r || !r.ev.done) return;
      lostAt[r.t[1 - r.ev.win]] = m.kr;
    });
    var fr = res[finalM.id];
    if (fr && fr.ev.done) { places[fr.t[fr.ev.win]] = 1; places[fr.t[1 - fr.ev.win]] = 2; }
    var th = bracket.filter(function (m) { return m.third; })[0];
    var thr = th && res[th.id];
    if (thr && thr.ev.done) { places[thr.t[thr.ev.win]] = 3; places[thr.t[1 - thr.ev.win]] = 4; }
    /* 負けた回ごと：同じ回で負けた人は同順位。上の回で負けたほうが上 */
    var counted = Object.keys(places).length;
    for (var r = maxR - (th ? 1 : 0); r >= 1; r--) {
      var lost = Object.keys(lostAt).filter(function (id) { return lostAt[id] === r && !places[id]; });
      if (!lost.length) continue;
      var pl = counted + 1;
      lost.forEach(function (id) { places[id] = pl; });
      counted += lost.length;
    }
    return places;
  }

  return {
    setRandom: setRandom, shuffle: shuffle, rid: rid,
    maxSets: maxSets, byTotal: byTotal, maxPt: maxPt, pairKey: pairKey, packPairs: packPairs, makeTeams: makeTeams, fmtName: fmtName, fmtShort: fmtShort, setWinner: setWinner, setNeedsPick: setNeedsPick, evalMatch: evalMatch,
    roundRobin: roundRobin, splitGroups: splitGroups, partsFor: partsFor, roundsMatch: roundsMatch, assignSlots: assignSlots, buildLeague: buildLeague,
    KEYS: KEYS, tableRows: tableRows, rankTeams: rankTeams,
    seedOrder: seedOrder, buildBracket: buildBracket, resolveBracket: resolveBracket, bracketPlaces: bracketPlaces
  };
})();
if (typeof module !== 'undefined') module.exports = ENG;
