/* ===== トリケラスリー2歩目 当日：計算（組分け・対戦順・勝ち負け・順位・本戦と下位の表・時刻）
   参加者の画面・運営画面・試験（node）で同じものを使う。画面やデータの読み書きはしない。
   決まりの出典：大会要項（youkou-ex.html・youkou-bg.html）と仕様書（11/24 の決定）。 ===== */
const ENG = (() => {
  const DIVN = { ex: 'エキスパート', bg: 'ビギナー' };
  /* 試合の形
     pre ：予選。1対1で2セットを最後まで（引き分けのセットあり）
     k2/k3：1対1の先取（引き分けのセットは数えず、もう1セット）。時間切れあり
     f2  ：1対1の2セット（ビギナー下位の2チーム戦）。勝ったセット → 総得点 → モルックアウト
     t3k2：3チーム戦の2セット先取・最大3セット（エキスパート下位。4セット目はしない）
     t3f2：3チーム戦の2セット（ビギナーの本戦・下位）。勝ったセット → 総得点 → モルックアウト */
  const FMT = {
    pre: { n: 2, label: '2セット', first: 0 },
    k2: { n: 2, label: '2セット先取', first: 2 },
    k3: { n: 2, label: '3セット先取', first: 3 },
    f2: { n: 2, label: '2セット', first: 0 },
    t3k2: { n: 3, label: '3チーム戦・2セット先取', first: 2 },
    t3f2: { n: 3, label: '3チーム戦・2セット', first: 0 }
  };
  const GROUP_SIZE = { ex: 6, bg: 5 };
  const COURT = { ex: { base: 1, per: 3 }, bg: { base: 31, per: 2 } };
  const GL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  /* ビギナーの予選は組なし（2026-12-09）：全チームで1つの「組」（名前は ALL）として扱い、抽選で4試合（同じ相手とは当たらない） */
  const POOL = { bg: true }, ALL = '全', POOL_ROUNDS = 4;
  const grpName = (div, gi) => (POOL[div] ? ALL : GL[gi]);

  /* ---- 組分け ---- */
  /* n チームを、大きさ size（割り切れないときは size-1 も）の組に分ける。組の大きさの差は1以内 */
  function groupSizes(n, size) {
    if (n <= 0) return [];
    const g = Math.ceil(n / size), base = Math.floor(n / g), extra = n % g;
    return Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0));
  }
  function shuffle(a, rnd) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  /* 抽選で組を作る。ids は参加するチーム。返り値は組ごとの id の並び（並び＝組の中の番号） */
  function drawGroups(ids, div, rnd) {
    if (POOL[div]) return ids.length ? [shuffle(ids, rnd || Math.random)] : [];
    const sz = groupSizes(ids.length, GROUP_SIZE[div]), s = shuffle(ids, rnd || Math.random), out = [];
    let k = 0; sz.forEach((n) => { out.push(s.slice(k, k + n)); k += n; });
    return out;
  }
  /* 総当たりの回ごとの対戦（円の回し方）。k チーム。返り値は回ごとの [i,j] の並び（奇数なら1チーム休み） */
  function rrRounds(k) {
    const a = Array.from({ length: k }, (_, i) => i); if (k % 2) a.push(-1);
    const m = a.length, rounds = [];
    for (let r = 0; r < m - 1; r++) {
      const pr = [];
      for (let i = 0; i < m / 2; i++) { const x = a[i], y = a[m - 1 - i]; if (x >= 0 && y >= 0) pr.push(r % 2 ? [y, x] : [x, y]); }
      rounds.push(pr);
      a.splice(1, 0, a.pop());
    }
    return rounds;
  }
  /* 組 gi（0から）のコート。設定で始めの番号と1組の面数を変えられる */
  function groupCourts(div, gi, size, conf) {
    const c = Object.assign({}, COURT[div], (conf && conf.court && conf.court[div]) || {});
    const per = div === 'ex' ? (size >= 6 ? 3 : 2) : (size >= 4 ? 2 : 1);
    return Array.from({ length: per }, (_, i) => c.base + gi * c.per + i);
  }
  /* 予選の試合を作る */
  function buildPre(div, groups, conf, rnd) {
    const out = [];
    if (POOL[div]) {
      /* 組なし：円の回し方の総当たり（同じ相手とは当たらない）から、POOL_ROUNDS 回をくじで選ぶ。コートは回ごとに始めの番号から順に */
      const ids = groups[0] || [], all = rrRounds(ids.length), pick = shuffle(all.map((_, i) => i), rnd || Math.random).slice(0, Math.min(POOL_ROUNDS, all.length));
      const c = Object.assign({}, COURT[div], (conf && conf.court && conf.court[div]) || {});
      pick.forEach((ri, r) => {
        shuffle(all[ri], rnd || Math.random).forEach(([x, y], k) => out.push({ id: div + '-p-' + (r + 1) + '-' + (k + 1), div, st: 'pre', grp: ALL, rnd: r + 1, slot: 'p' + (r + 1), court: c.base + k, teams: [ids[x], ids[y]], fmt: 'pre', ord: k }));
      });
      return out;
    }
    groups.forEach((ids, gi) => {
      const g = GL[gi], courts = groupCourts(div, gi, ids.length, conf);
      rrRounds(ids.length).forEach((pr, ri) => {
        pr.forEach(([x, y], k) => out.push({ id: div + '-p-' + g + '-' + (ri + 1) + '-' + (k + 1), div, st: 'pre', grp: g, rnd: ri + 1, slot: 'p' + (ri + 1), court: courts[k % courts.length], teams: [ids[x], ids[y]], fmt: 'pre', ord: gi * 100 + k }));
      });
    });
    return out;
  }

  /* ---- 1セットの勝ち ----
     s：チームごとの得点、dq：失格したチームの番号の並び
     返り値：勝ったチームの番号。null は引き分け（同点）。'bad' は入力の誤り（50点が2チームなど） */
  /* 3回続けてミスして失格したチームの、そのセットの得点は0点（2026-12-23 丸岡さん）。
     ほかのチームが全部失格して1チームだけ残ったら、そのチームは50点（日本モルック協会の公式ルール） */
  function dqFix(s, dq) {
    if (!Array.isArray(s) || !Array.isArray(dq) || !dq.length || dq.length >= s.length || new Set(dq).size !== dq.length || dq.some((k) => !Number.isInteger(k) || k < 0 || k >= s.length)) return s;
    return s.map((v, k) => (dq.includes(k) ? 0 : dq.length === s.length - 1 ? 50 : v));
  }
  function setWin(s, dq) {
    dq = Array.isArray(dq) ? dq : [];
    if (!Array.isArray(s) || s.some((v) => !Number.isInteger(v) || v < 0 || v > 50)) return 'bad';
    const alive = s.map((_, i) => i).filter((i) => !dq.includes(i));
    const fifty = alive.filter((i) => s[i] === 50);
    if (fifty.length > 1) return 'bad';
    if (fifty.length === 1) return fifty[0];
    if (alive.length === 1) return alive[0];
    if (alive.length === 0) return 'bad';
    const mx = Math.max(...alive.map((i) => s[i])), top = alive.filter((i) => s[i] === mx);
    return top.length === 1 ? top[0] : null;
  }
  /* 試合の中身をまとめる。res：{ s:[[..],..], dq:[[..],..], p:最後のセットが時間切れで途中か, w:本部が決めた順番（チームid） }
     rankOf(id)：予選の全体順位（本戦の時間切れの決め方で使う。小さいほど上）
     返り値：{ ok, bad, done, order（上から。決まらなければ null）, tie（決着待ちのチーム）, wins, pts, against, sets（各セットの勝ち） } */
  function outcome(m, rankOf) {
    const f = FMT[m.fmt] || FMT.pre, T = m.teams || [], n = T.length, r = m.res;
    const z = () => T.map(() => 0);
    const o = { ok: false, bad: '', done: false, order: null, tie: null, wins: z(), pts: z(), against: z(), full: z(), sets: [], none: false };
    if (m.none) { o.none = true; o.done = true; return o; }
    if (!r || !Array.isArray(r.s)) return o;
    if (r.s.some((x) => !Array.isArray(x) || x.length !== n)) { o.bad = '得点の数がチーム数と合いません'; return o; }
    o.ok = true;
    const last = r.s.length - 1;
    /* 「途中」の印があっても、最後のセットがもう決まっている（だれかが50点・失格で1チームだけ残った）なら、終わったセットとして数える */
    const rp = !!r.p && !(Array.isArray(r.s[last]) && dqFix(r.s[last], (r.dq || [])[last]).includes(50));
    r.s.forEach((s0, i) => {
      const s = dqFix(s0, (r.dq || [])[i]), w = setWin(s, (r.dq || [])[i]);
      if (w === 'bad') { o.bad = (i + 1) + 'セット目：50点のチームが2つあります'; return; }
      const partial = rp && i === last;
      o.sets.push(partial ? 'p' : w);
      s.forEach((v, k) => { o.pts[k] += v; });
      if (n === 2) { o.against[0] += s[1]; o.against[1] += s[0]; } else s.forEach((v, k) => { o.against[k] += s.reduce((a, b) => a + b, 0) - v; });
      if (!partial && w !== null) o.wins[w]++;
      if (!partial) s.forEach((v, k) => { o.full[k] += v; });
    });
    if (o.bad) { o.ok = false; return o; }
    const ids = T.slice();
    /* 本部が決めた順番（モルックアウト）。同点で並んだチームの中だけを並べ替える（ほかのチームの順番は計算のまま） */
    const byW = (w, tie, base) => {
      if (!Array.isArray(w) || w.length !== n || !w.every((x) => ids.includes(x)) || new Set(w).size !== n) return null;
      if (!tie || !base) return w.slice();
      const pos = base.map((id, i) => (tie.includes(id) ? i : -1)).filter((i) => i >= 0), sub = w.filter((id) => tie.includes(id)), out = base.slice();
      pos.forEach((p, i) => { out[p] = sub[i]; });
      return out;
    };
    if (m.fmt === 'pre') {
      o.done = r.s.length === 2;
      if (o.wins[0] !== o.wins[1]) o.order = o.wins[0] > o.wins[1] ? [T[0], T[1]] : [T[1], T[0]];
      return o; // 予選は引き分けもある（order が null）
    }
    if (f.first) {
      const champ = o.wins.findIndex((x) => x >= f.first);
      if (champ >= 0 && !rp) {
        o.done = true;
        const rest = ids.filter((_, k) => k !== champ).map((id) => ids.indexOf(id)).sort((a, b) => o.wins[b] - o.wins[a] || o.pts[b] - o.pts[a]);
        o.order = [T[champ]].concat(rest.map((k) => T[k]));
        if (n === 3 && rest.length === 2 && o.wins[rest[0]] === o.wins[rest[1]] && o.pts[rest[0]] === o.pts[rest[1]]) o.tieLow = [T[rest[0]], T[rest[1]]];
        return o;
      }
      if (!r.p && !r.end && !(n === 3 && r.s.length >= 3)) return o; // まだ途中
      /* 1対1の時間切れ：終わったセットの勝ち数 → 途中のセットの得点 → 予選の全体順位 → モルックアウト
         3チーム戦（3セットで決まらないとき・時間切れのとき、どちらも同じ）：終わったセットの勝ち数 → 途中のセットも含めた総得点 → モルックアウト（2026-12-23） */
      o.done = true;
      const ps = rp ? dqFix(r.s[last], (r.dq || [])[last]) : T.map(() => 0);
      const keyOf = (k) => (n === 3 ? [o.wins[k], o.pts[k], 0] : [o.wins[k], ps[k], -((rankOf && rankOf(T[k])) || 9999)]);
      const ks = ids.map((_, k) => k).sort((a, b) => { const x = keyOf(a), y = keyOf(b); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i]; return 0; });
      const same = (a, b) => JSON.stringify(keyOf(a)) === JSON.stringify(keyOf(b));
      if (same(ks[0], ks[1])) { const tie = ks.filter((k) => same(k, ks[0])).map((k) => T[k]); const w = byW(r.w, tie, ks.map((k) => T[k])); if (w) { o.order = w; return o; } o.tie = tie; return o; }
      o.order = ks.map((k) => T[k]);
      return o;
    }
    /* 決まった数のセット（f2・t3f2）：勝ったセット → 総得点 → モルックアウト */
    o.done = r.s.length >= 2 || !!r.end;
    if (!o.done) return o;
    const ks = ids.map((_, k) => k).sort((a, b) => o.wins[b] - o.wins[a] || o.pts[b] - o.pts[a]);
    const eq = (a, b) => o.wins[a] === o.wins[b] && o.pts[a] === o.pts[b];
    const base = ks.map((k) => T[k]);
    if (eq(ks[0], ks[1])) { const tie = ks.filter((k) => eq(k, ks[0])).map((k) => T[k]); const w = byW(r.w, tie, base); if (w) { o.order = w; return o; } o.tie = tie; return o; }
    o.order = base;
    if (n === 3 && eq(ks[1], ks[2])) { const tie = [T[ks[1]], T[ks[2]]], w = byW(r.w, tie, base); if (w) o.order = w; else o.tieLow = tie; }
    return o;
  }

  /* ---- 予選の組の順位 ----
     matches：その組の試合、ids：組のチーム、ties：モルックアウトの結果 { key: [id順] }、out：大会欠席のチーム
     勝ったセットの数 → 総得点 → 2チームなら直接対決 → モルックアウト（3チーム以上はすぐモルックアウト） */
  function tieKey(kind, div, grp, ids) { return kind + ':' + div + ':' + grp + ':' + ids.slice().sort().join(','); }
  function groupTable(div, grp, ids, matches, ties, out, noOf) {
    const row = {}; ids.forEach((id) => { row[id] = { id, played: 0, sw: 0, pf: 0, pa: 0, left: 0, out: !!(out && out[id]) }; });
    const h2h = {};
    matches.forEach((m) => {
      if (m.none) return;
      const oc = outcome(m);
      if (!oc.ok || !oc.done) { m.teams.forEach((t) => { if (row[t]) row[t].left++; }); return; }
      m.teams.forEach((t, k) => { const x = row[t]; if (!x) return; x.played++; x.sw += oc.wins[k]; x.pf += oc.pts[k]; x.pa += oc.against[k]; });
      h2h[m.teams[0] + '|' + m.teams[1]] = [oc.wins[0], oc.wins[1]]; h2h[m.teams[1] + '|' + m.teams[0]] = [oc.wins[1], oc.wins[0]];
    });
    const done = ids.every((id) => row[id].left === 0);
    const pool = grp === ALL;
    const av = (x, k) => (x.played ? x[k] / x.played : 0);
    /* 組でも1試合あたりで比べる（「試合なし」で試合数がちがうときに不利にならないように。全員同じ試合数なら合計と同じ順。2026-12-23） */
    const base = (a, b) => (a.out - b.out) || (av(b, 'sw') - av(a, 'sw')) || (av(b, 'pf') - av(a, 'pf'));
    const NTOP = pool ? topSize(div, 1, ids.filter((id) => !row[id].out).length) : 0;
    const list = ids.map((id) => row[id]).sort((a, b) => base(a, b) || ((noOf ? noOf(a.id) : 0) - (noOf ? noOf(b.id) : 0)));
    const pend = [];
    let i = 0;
    while (i < list.length) {
      let j = i + 1; while (j < list.length && base(list[i], list[j]) === 0) j++;
      if (j - i > 1 && !list[i].out) {
        const blk = list.slice(i, j);
        let ordered = null;
        if (pool && i >= NTOP) {
          /* 組なしで本戦に関わらない同点（下位トーナメントの並びだけ）：1試合あたりの失点の少ない順 → 抽選の番号順。モルックアウトはしない */
          ordered = blk.slice().sort((a, b) => (av(a, 'pa') - av(b, 'pa')) || ((noOf ? noOf(a.id) : 0) - (noOf ? noOf(b.id) : 0)));
        }
        if (!ordered && !pool && blk.length === 2) {
          const h = h2h[blk[0].id + '|' + blk[1].id];
          if (h && h[0] !== h[1]) ordered = h[0] > h[1] ? blk : [blk[1], blk[0]];
        }
        if (!ordered) {
          const k = tieKey('g', div, grp, blk.map((x) => x.id)), t = ties && ties[k];
          if (Array.isArray(t) && t.length === blk.length && blk.every((x) => t.includes(x.id))) ordered = t.map((id) => row[id]);
          else { pend.push({ key: k, ids: blk.map((x) => x.id), grp, need: done }); blk.forEach((x) => { x.pend = true; }); ordered = blk; }
        }
        list.splice(i, j - i, ...ordered);
      }
      i = j;
    }
    /* 運営が手で決めた順位（もしものとき）。同じチームがそろっているときだけ、計算と決着より優先する */
    const fo = ties && ties['f:' + div + ':' + grp];
    const forced = Array.isArray(fo) && fo.length === list.length && list.every((x) => fo.includes(x.id));
    if (forced) { list.sort((a, b) => fo.indexOf(a.id) - fo.indexOf(b.id)); pend.length = 0; list.forEach((x) => { x.pend = false; }); }
    list.forEach((x, k) => { x.rank = k + 1; });
    return { rows: list, done, pend, forced };
  }

  /* ---- 組をまたぐ全体の順位 ----
     組の順位 → 1試合あたり勝ちセット → 1試合あたりの得点 → 1試合あたりの失点の少なさ → モルックアウト */
  function overall(div, tables, ties) {
    const all = [];
    Object.keys(tables).forEach((g) => tables[g].rows.forEach((r) => { if (!r.out) all.push(Object.assign({ grp: g }, r)); }));
    const av = (x, k) => (x.played ? x[k] / x.played : 0);
    const cmp = (a, b) => (a.rank - b.rank) || (av(b, 'sw') - av(a, 'sw')) || (av(b, 'pf') - av(a, 'pf')) || (av(a, 'pa') - av(b, 'pa'));
    all.sort((a, b) => cmp(a, b) || (a.grp < b.grp ? -1 : a.grp > b.grp ? 1 : 0));
    const pend = [];
    let i = 0;
    while (i < all.length) {
      let j = i + 1; while (j < all.length && cmp(all[i], all[j]) === 0) j++;
      if (j - i > 1) {
        const blk = all.slice(i, j), k = tieKey('x', div, 'all', blk.map((x) => x.id)), t = ties && ties[k];
        if (Array.isArray(t) && t.length === blk.length && blk.every((x) => t.includes(x.id))) all.splice(i, j - i, ...t.map((id) => blk.find((x) => x.id === id)));
        else { pend.push({ key: k, ids: blk.map((x) => x.id), grp: 'all', rankInGroup: blk[0].rank }); blk.forEach((x) => { x.xpend = true; }); }
      }
      i = j;
    }
    all.forEach((x, k) => { x.orank = k + 1; });
    return { rows: all, pend };
  }
  /* 本戦に進む数。エキスパート：組が8つ以上で32、7つ以下で16。ビギナー：9（8チーム以下なら3） */
  function topSize(div, nGroups, nTeams) {
    if (div === 'ex') return Math.min(nGroups >= 8 ? 32 : 16, nTeams);
    return nTeams <= 8 ? Math.min(3, nTeams) : 9;
  }
  /* 本戦に進むチーム：組の順位の段ごとに、入りきれば全部、入りきらなければ全体順位の上から */
  function qualify(div, ov, nGroups) {
    const N = topSize(div, nGroups, ov.rows.length), top = [];
    const tiers = {}; ov.rows.forEach((r) => { (tiers[r.rank] = tiers[r.rank] || []).push(r); });
    Object.keys(tiers).map(Number).sort((a, b) => a - b).forEach((t) => { tiers[t].forEach((r) => { if (top.length < N) top.push(r); }); });
    /* 本戦に入るかどうかの境目に、決着待ちがあるか */
    const cut = ov.pend.filter((p) => { const idx = p.ids.map((id) => ov.rows.findIndex((r) => r.id === id)); return Math.min(...idx) < N && Math.max(...idx) >= N; });
    const seeds = top.slice().sort((a, b) => a.orank - b.orank);
    const low = ov.rows.filter((r) => !top.includes(r));
    return { N, top: seeds.map((r) => r.id), low: low.map((r) => r.id), cut };
  }

  /* ---- 本戦（1対1のトーナメント）の表 ---- */
  function seedOrder(P) { let a = [1]; while (a.length < P) { const n = a.length * 2 + 1; a = a.flatMap((x) => [x, n - x]); } return a; }
  /* seeds：全体順位の順の id。grpOf：組。1回戦で同じ組が当たるときは、順位の近いチームと入れ替える */
  function topPairs(seeds, grpOf) {
    let P = 1; while (P < seeds.length) P *= 2;
    const ord = seedOrder(P), slot = ord.map((s) => seeds[s - 1] || null);
    const pairs = []; for (let i = 0; i < P; i += 2) pairs.push([slot[i], slot[i + 1]]);
    const g = (id) => (id ? grpOf(id) : null);
    const rk = (id) => seeds.indexOf(id);
    for (let guard = 0; guard < 64; guard++) {
      const bi = pairs.findIndex(([a, b]) => a && b && g(a) === g(b));
      if (bi < 0) break;
      const [a, b] = pairs[bi];
      let best = null;
      pairs.forEach((pp, pj) => {
        if (pj === bi) return;
        [0, 1].forEach((side) => {
          const c = pp[side], other = pp[1 - side];
          if (!c || rk(c) < rk(a)) return; // 上のシードは動かさない（下側どうしで入れ替える）
          if (g(c) === g(a) || (other && g(other) === g(b))) return;
          const d = Math.abs(rk(c) - rk(b));
          if (!best || d < best.d) best = { d, pj, side };
        });
      });
      if (!best) break;
      const c = pairs[best.pj][best.side];
      pairs[bi] = [a, c]; pairs[best.pj][best.side] = b;
    }
    return pairs;
  }
  function roundName(div, st, i, R) {
    const left = R - i; // 残りの回戦（決勝なら1）
    if (st === 'top') {
      if (div === 'bg') return left === 1 ? '決勝' : '準決勝';
      return left === 1 ? '決勝' : left === 2 ? '準決勝' : left === 3 ? '準々決勝' : (i + 1) + '回戦';
    }
    return left === 1 ? '下位 決勝' : left === 2 ? '下位 準決勝' : '下位 ' + (i + 1) + '回戦';
  }
  /* 時刻の枠（slot）に当てる */
  function slotOf(div, st, i, R) {
    const left = R - i;
    if (div === 'ex') {
      if (st === 'top') return left === 1 ? 'fin' : left === 2 ? 'sf' : left === 3 ? 'qf' : (i === 0 ? 'r1' : 'r2');
      return left === 1 ? 'lfin' : left === 2 ? 'lsf' : (i === 0 ? 'r1' : 'r2');
    }
    if (st === 'top') return left === 1 ? 'r2' : 'r1';
    return left === 1 ? 'r3' : left === 2 ? 'r2' : 'r1';
  }
  /* エキスパート本戦：1対1のトーナメント。src は「どの試合の勝者か」 */
  function buildTopEx(seeds, grpOf) {
    const pairs = topPairs(seeds, grpOf), out = [];
    let P = pairs.length * 2, R = Math.log2(P), cur = [];
    pairs.forEach((pr, k) => {
      const id = 'ex-t-1-' + (k + 1);
      out.push({ id, div: 'ex', st: 'top', rnd: 1, k: k + 1, teams: pr.filter(Boolean), src: pr.map((x) => (x ? 't:' + x : 'bye')), fmt: 'k2', bye: pr.filter(Boolean).length < 2 });
      cur.push(id);
    });
    for (let i = 1; i < R; i++) {
      const nx = [];
      for (let k = 0; k < cur.length; k += 2) {
        const id = 'ex-t-' + (i + 1) + '-' + (k / 2 + 1);
        out.push({ id, div: 'ex', st: 'top', rnd: i + 1, k: k / 2 + 1, teams: [], src: ['w:' + cur[k], 'w:' + cur[k + 1]], fmt: R - i <= 2 ? 'k3' : 'k2' });
        nx.push(id);
      }
      cur = nx;
    }
    out.forEach((m) => { m.R = R; m.name = roundName('ex', 'top', m.rnd - 1, R); m.slot = slotOf('ex', 'top', m.rnd - 1, R); if (m.rnd === R) { m.ref = true; m.final = true; } });
    return out;
  }
  /* ビギナー本戦：3チーム戦。9チームなら 3試合 → 決勝、3チームなら決勝だけ。並びは蛇行（1・6・7／2・5・8／3・4・9） */
  function buildTopBg(seeds) {
    const out = [];
    if (seeds.length <= 3) {
      out.push({ id: 'bg-t-1-1', div: 'bg', st: 'top', rnd: 1, k: 1, teams: seeds.slice(), src: seeds.map((x) => 't:' + x), fmt: 't3f2', R: 1, final: true });
    } else {
      const m = Math.ceil(seeds.length / 3), grp = Array.from({ length: m }, () => []);
      seeds.forEach((id, i) => { const row = Math.floor(i / m), col = i % m; grp[row % 2 ? m - 1 - col : col].push(id); });
      grp.forEach((g, k) => out.push({ id: 'bg-t-1-' + (k + 1), div: 'bg', st: 'top', rnd: 1, k: k + 1, teams: g, src: g.map((x) => 't:' + x), fmt: g.length === 3 ? 't3f2' : 'f2', R: 2 }));
      out.push({ id: 'bg-t-2-1', div: 'bg', st: 'top', rnd: 2, k: 1, teams: [], src: grp.map((_, k) => 'w:bg-t-1-' + (k + 1)), fmt: grp.length === 3 ? 't3f2' : 'f2', R: 2, final: true });
    }
    out.forEach((m) => { m.name = roundName('bg', 'top', m.rnd - 1, m.R); m.slot = slotOf('bg', 'top', m.rnd - 1, m.R); });
    return out;
  }
  /* 下位トーナメント（3チーム戦）：回ごとの試合の大きさ。シードは作らない（2026-12-23）。
     3で割って2余れば2チーム戦を1つ、1余れば3チーム戦を1つ減らして2チーム戦を2つ */
  function lowShape(n) {
    const rounds = [];
    while (n > 1) {
      const rem = n % 3, m3 = Math.floor(n / 3) - (rem === 1 ? 1 : 0), units = [];
      for (let i = 0; i < m3; i++) units.push(3);
      if (rem === 2) units.push(2);
      if (rem === 1) units.push(2, 2);
      rounds.push(units);
      n = units.length;
    }
    return rounds;
  }
  /* 回に出るチーム（全体順位の順）を各試合に分ける。2チーム戦には、2チーム戦をした回数（exp）が少ないチームから、同じ回数なら順位の順に入れる。
     2チーム戦が2つのときは、その4チームの1番と4番・2番と3番。3チーム戦は残りを蛇行で配る */
  function lowFill(ids, units, exp) {
    const res = units.map(() => []), e = exp || {}, two = units.map((u, i) => (u === 2 ? i : null)).filter((x) => x !== null);
    const pick = ids.map((id, i) => ({ id, i })).sort((a, b) => ((e[a.id] || 0) - (e[b.id] || 0)) || (a.i - b.i)).slice(0, two.length * 2).sort((a, b) => a.i - b.i).map((x) => x.id);
    two.forEach((u, k) => { res[u] = [pick[k], pick[pick.length - 1 - k]].filter(Boolean); });
    const rest = ids.filter((id) => !pick.includes(id)), slots = units.map((u, i) => (u === 3 ? i : null)).filter((x) => x !== null);
    rest.forEach((id, i) => { const row = Math.floor(i / slots.length), col = i % slots.length; res[slots[row % 2 ? slots.length - 1 - col : col]].push(id); });
    return res;
  }
  /* 回 i より前に、2チーム戦を何回したか */
  function twoExp(low, i, cur) {
    const e = {}; low.filter((m) => m.rnd < i && m.size === 2).forEach((m) => cur(m).forEach((t) => { e[t] = (e[t] || 0) + 1; })); return e;
  }
  function buildLow(div, ids) {
    const shape = lowShape(ids.length), out = [], R = shape.length;
    shape.forEach((units, i) => {
      const fill = i === 0 ? lowFill(ids, units) : null;
      units.forEach((u, k) => {
        const id = div + '-l-' + (i + 1) + '-' + (k + 1);
        const fmt = u === 1 ? 'bye' : u === 3 ? (div === 'ex' ? 't3k2' : 't3f2') : (div === 'ex' ? 'k2' : 'f2');
        out.push({ id, div, st: 'low', rnd: i + 1, k: k + 1, size: u, teams: fill ? fill[k] : [], src: i === 0 ? ['seed'] : ['round:' + i], fmt, R, name: roundName(div, 'low', i, R), slot: slotOf(div, 'low', i, R), bye: u === 1 });
      });
    });
    return out;
  }
  /* 勝ち上がり：試合の勝者（決まっていなければ null） */
  function winnerOf(m, rankOf) {
    if (!m) return null;
    if (m.bye || m.fmt === 'bye') return m.teams && m.teams.length === 1 ? m.teams[0] : null;
    if (m.teams && m.teams.length === 1 && !m.res) return m.teams[0]; // 相手がいない（シードの空き）
    const oc = outcome(m, rankOf);
    return oc.done && oc.order ? oc.order[0] : null;
  }
  /* 本戦・下位のこれからの試合に入るチームを決める。変わる試合だけ { id: teams } で返す（結果が入った試合は変えない） */
  function advance(all, rankOf) {
    const byId = {}; all.forEach((m) => { byId[m.id] = m; });
    const ch = {};
    const cur = (m) => (ch[m.id] || m.teams || []);
    all.filter((m) => m.st === 'top' && m.rnd > 1).sort((a, b) => a.rnd - b.rnd).forEach((m) => {
      if (m.res) return;
      const t = m.src.map((s) => { const x = byId[s.slice(2)]; return x ? winnerOf(Object.assign({}, x, { teams: cur(x) }), rankOf) : null; });
      if (t.every(Boolean)) { if (JSON.stringify(t) !== JSON.stringify(m.teams || [])) ch[m.id] = t; }
      else if ((m.teams || []).length) ch[m.id] = []; // 前の試合の結果が消えた・決まらなくなった → 次の試合を空に戻す
    });
    ['ex', 'bg'].forEach((div) => {
      const low = all.filter((m) => m.div === div && m.st === 'low');
      const R = low.length ? low[0].R : 0;
      for (let i = 2; i <= R; i++) {
        const prev = low.filter((m) => m.rnd === i - 1), here = low.filter((m) => m.rnd === i).sort((a, b) => a.k - b.k);
        const ws = prev.map((m) => winnerOf(Object.assign({}, m, { teams: cur(m) }), rankOf));
        if (here.some((m) => m.res)) continue;
        if (!ws.every(Boolean)) { here.forEach((m) => { if ((m.teams || []).length) ch[m.id] = []; }); continue; }
        const ids = ws.slice().sort((a, b) => (rankOf(a) || 9999) - (rankOf(b) || 9999));
        const fill = lowFill(ids, here.map((m) => m.size), twoExp(low, i, cur));
        here.forEach((m, k) => { if (JSON.stringify(fill[k]) !== JSON.stringify(m.teams || [])) ch[m.id] = fill[k]; });
      }
    });
    return ch;
  }

  /* 結果が入っているのに、前の試合の勝者と対戦が合わない試合（前の試合を直したとき）。自動では直さず、本部に知らせる */
  function conflicts(all, rankOf) {
    const byId = {}; all.forEach((m) => { byId[m.id] = m; });
    const out = [];
    all.filter((m) => m.st === 'top' && m.rnd > 1 && m.res).forEach((m) => {
      const t = m.src.map((s) => winnerOf(byId[s.slice(2)], rankOf));
      if (JSON.stringify(t) !== JSON.stringify(m.teams || [])) out.push(m.id);
    });
    ['ex', 'bg'].forEach((div) => {
      const low = all.filter((m) => m.div === div && m.st === 'low'), R = low.length ? low[0].R : 0;
      for (let i = 2; i <= R; i++) {
        const prev = low.filter((m) => m.rnd === i - 1), here = low.filter((m) => m.rnd === i).sort((a, b) => a.k - b.k);
        if (!here.some((m) => m.res)) continue;
        const ws = prev.map((m) => winnerOf(m, rankOf));
        if (!ws.every(Boolean)) { here.filter((m) => m.res).forEach((m) => out.push(m.id)); continue; }
        const fill = lowFill(ws.slice().sort((a, b) => (rankOf(a) || 9999) - (rankOf(b) || 9999)), here.map((m) => m.size), twoExp(low, i, (m) => m.teams || []));
        here.forEach((m, k) => { if (m.res && JSON.stringify(fill[k]) !== JSON.stringify(m.teams || [])) out.push(m.id); });
      }
    });
    return out;
  }

  /* ---- 時刻 ----
     枠ごとに「どの枠のあと・何分あけて・何分間」。実際に始めた・終えた時刻があればそれを使う。固定した枠はその時刻。
     分（0時からの分）で計算する */
  const SLOT = {
    recv: { at: 555, dur: 30, label: '受付' },
    open: { at: 590, dur: 25, label: '開会式' },
    ex: {
      p1: { g: 'pre', after: 'open', gap: 0, dur: 25, label: '予選 第1試合' }, p2: { g: 'pre', after: 'p1', gap: 5, dur: 25, label: '予選 第2試合' }, p3: { g: 'pre', after: 'p2', gap: 5, dur: 25, label: '予選 第3試合' },
      p4: { g: 'pre', after: 'p3', gap: 5, dur: 25, label: '予選 第4試合' }, p5: { g: 'pre', after: 'p4', gap: 5, dur: 25, label: '予選 第5試合' },
      lunch: { after: 'p5', gap: 0, dur: 30, label: '昼休憩・本戦の組み合わせ発表' },
      r1: { g: 'k40', after: 'lunch', gap: 0, dur: 40, label: '本戦 1回戦／下位 1回戦' }, r2: { g: 'k40', after: 'r1', gap: 5, dur: 40, label: '本戦 2回戦／下位 2回戦' },
      qf: { after: 'r2', gap: 5, dur: 35, label: '本戦 準々決勝' }, lsf: { g: 'k40', after: 'r2', gap: 5, dur: 40, label: '下位 準決勝' },
      sf: { after: 'qf', gap: 5, dur: 50, label: '本戦 準決勝' }, lfin: { g: 'k40', after: 'lsf', gap: 5, dur: 40, label: '下位 決勝' },
      bgaw: { after: 'sf', gap: 0, dur: 10, label: 'ビギナーの表彰（1番コート）' },
      fin: { after: 'bgaw', gap: 0, dur: 65, label: '本戦 決勝（時間制限なし）' }, award: { after: 'fin', gap: 5, dur: 20, label: '表彰式・閉会式' }
    },
    bg: {
      lec: { after: 'open', gap: 0, dur: 30, label: 'ルールとマナーのレクチャー' },
      p1: { g: 'pre', after: 'lec', gap: 0, dur: 25, label: '予選 第1回' }, p2: { g: 'pre', after: 'p1', gap: 5, dur: 25, label: '予選 第2回' }, p3: { g: 'pre', after: 'p2', gap: 5, dur: 25, label: '予選 第3回' },
      p4: { g: 'pre', after: 'p3', gap: 5, dur: 25, label: '予選 第4回' },
      lunch: { after: 'p4', gap: 0, dur: 30, label: '昼休憩・本戦の組み合わせ発表' },
      r1: { g: 't30', after: 'lunch', gap: 0, dur: 40, label: '本戦 準決勝／下位 1回戦' }, r2: { g: 't30', after: 'r1', gap: 5, dur: 40, label: '本戦 決勝／下位 準決勝' },
      r3: { g: 't30', after: 'r2', gap: 5, dur: 40, label: '下位 決勝' },
      aw: { after: 'r3', gap: 0, dur: 10, label: 'ビギナーの表彰（1番コート）' }
    }
  };
  /* 同じ試合形式でまとめて長さを変えられる回（入れ替え・昼休みは回ごとに変える） */
  const GRP = {
    ex: { pre: '予選（第1〜5試合）', k40: '40分の回（本戦1・2回戦、下位トーナメント）' },
    bg: { pre: '予選（第1〜4回）', t30: '本戦・下位トーナメント（3つの回）' }
  };
  /* 予選と昼休みの終わり（本戦の開始）までは、ビギナーもエキスパートと同じ時間軸で動く（2026-12-10 丸岡さん）。
     ビギナーのこれらの回は、エキスパートの回の時刻をそのまま使う（レクチャーは予選1の開始から予選2の開始まで）。
     ビギナーの表彰（aw）も、エキスパートの準決勝のあと・決勝の前（bgaw）と同じ時刻で動く（2026-12-23）。
     ビギナーの回に「始めた・終えた」の記録があるときだけ、その時刻を使う（実際の進み方が優先） */
  const LINK = { bg: { lec: ['p1', 'p2'], p1: 'p2', p2: 'p3', p3: 'p4', p4: 'p5', lunch: 'lunch', aw: 'bgaw' } };
  const linkOf = (div, k) => (LINK[div] || {})[k] || null;
  /* sch：{ gap:{'ex.p2':分}, dur:{'ex.p2':分}, fix:{'ex.p2':分}, act:{'ex.p2':{s:ミリ秒, e:ミリ秒}} }。dayStart：大会当日0時（日本時間）のミリ秒 */
  function times(div, sch, dayStart) {
    sch = sch || {};
    const defs = SLOT[div], out = {}, keys = Object.keys(defs);
    const toMin = (ms) => (ms - dayStart) / 60000;
    let exT = null;
    const ex = (k) => { if (!exT) { exT = {}; times('ex', sch, dayStart).forEach((x) => { exT[x.key] = x; }); } return exT[k]; };
    /* つながった回の、エキスパート側の始まりと終わり */
    const mirror = (k) => { const L = linkOf(div, k); if (!L) return null; return Array.isArray(L) ? { s: ex(L[0]).start, e: ex(L[1]).start, of: L[0] } : { s: ex(L).start, e: ex(L).end, of: L }; };
    const get = (k) => {
      if (out[k]) return out[k];
      const d = defs[k] || SLOT[k], full = (defs[k] ? div + '.' : '') + k;
      const mr = defs[k] ? mirror(k) : null;
      /* つながった回の「みなし」の記録（inf）は使わない：エキスパート側の回が止まっていれば、同じ時刻のまま。
         エキスパート側を動かしたときに、ビギナーだけ古い時刻に取り残されないようにする */
      const act0 = (sch.act || {})[full] || {}, act = mr && act0.inf ? {} : act0;
      if (mr) {
        /* 前の回（ビギナー）が遅れたときだけ、その分うしろへ。あいだの入れ替えはエキスパートと同じ。最初の回（レクチャー）はエキスパートの開始そのまま */
        const pm = defs[d.after] ? mirror(d.after) : null, p = pm ? get(d.after) : null, gap = pm ? mr.s - pm.e : 0;
        /* ビギナーが始めた回は、始めたときに決めた長さ（sch.dur。なければエキスパートの予定の長さ）で見込む。
           エキスパート側が先に終えても・延びても、進んでいるビギナーの回の見込みは変えない */
        const plan = Array.isArray(linkOf(div, k)) ? ex(linkOf(div, k)[1]).start - ex(linkOf(div, k)[0]).start : ex(mr.of).dur;
        const dur = act.s ? ((sch.dur || {})[full] != null ? sch.dur[full] : plan) : mr.e - mr.s;
        const start = act.s ? toMin(act.s) : pm ? Math.max(mr.s, p.end + gap) : mr.s;
        const end = act.e ? toMin(act.e) : act.s ? start + dur : Math.max(mr.e, start + dur);
        out[k] = { key: k, full, g: d.g || '', label: d.label, start, end, dur: Math.round(end - start), plan, started: !!act.s, ended: !!act.e, fixed: false, link: 'ex.' + mr.of };
        return out[k];
      }
      const dur = (sch.dur || {})[full] != null ? sch.dur[full] : d.dur;
      let start;
      if (act.s) start = toMin(act.s);
      else if ((sch.fix || {})[full] != null) start = sch.fix[full];
      else if (d.at != null) start = d.at;
      else { const p = get(d.after); start = p.end + ((sch.gap || {})[full] != null ? sch.gap[full] : d.gap); }
      const end = act.e ? toMin(act.e) : start + dur;
      out[k] = { key: k, full, g: d.g || '', label: d.label, start, end, dur, started: !!act.s, ended: !!act.e, fixed: (sch.fix || {})[full] != null };
      return out[k];
    };
    ['recv', 'open'].concat(keys).forEach(get);
    return keys.map((k) => out[k]);
  }
  function hm(min) { min = Math.round(min); return Math.floor(min / 60) + ':' + String(((min % 60) + 60) % 60).padStart(2, '0'); }

  return { DIVN, FMT, GL, POOL, ALL, POOL_ROUNDS, grpName, GROUP_SIZE, groupSizes, shuffle, drawGroups, rrRounds, groupCourts, buildPre, dqFix, setWin, outcome, tieKey, groupTable, overall, topSize, qualify, seedOrder, topPairs, buildTopEx, buildTopBg, lowShape, lowFill, buildLow, winnerOf, advance, conflicts, SLOT, GRP, LINK, linkOf, times, hm, roundName };
})();
if (typeof module !== 'undefined') module.exports = ENG;
