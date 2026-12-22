/* みんもる：運営の操作（サーバーの今の中身を受け取り、新しい中身を返す。条件が合わなければ理由付きで止める） */
'use strict';
function stop(msg) { var e = new Error(msg); e.code = 'stop'; throw e; }
function newRev() { return 'u' + ENG.rid(20); }
function peopleBased(c) { return c.unit === 1 || c.make === 'draw'; }
function hasResults(doc, st) { return Object.keys(doc.m || {}).some(function (id) { var m = doc.m[id]; return (!st || m.st === st) && m.s && m.s.length; }); }

var OPS = {
  /* 大会を作る（前の大会の設定・会場・名前を引き継ぐ。参加者は keepPeople のときだけ） */
  create: function (prev, keepPeople) {
    var d = {
      sv: 1, ev: 'e' + ENG.rid(16), rev: newRev(), status: 'prep',
      name: prev && prev.name ? prev.name : 'みんもる', date: todayStr(), note: prev && prev.note || '',
      cfg: prev && prev.cfg ? clone(prev.cfg) : defCfg(), map: prev && prev.map ? clone(prev.map) : null,
      people: [], teams: {}, tord: [], m: {}, st: {}, pinOn: prev && prev.cfg ? prev.cfg.pinOn !== false : true, pinId: '', input: false
    };
    d.cfg.ok = !!(prev && prev.cfg && prev.cfg.ok);
    if (keepPeople && prev) {
      if (prev.people && prev.people.length) d.people = clone(prev.people);
      else if (fixCfg(prev.cfg).make === 'team' && prev.tord) { d.tord = prev.tord.slice(); d.teams = {}; prev.tord.forEach(function (id) { if (prev.teams[id]) d.teams[id] = { n: prev.teams[id].n, mem: (prev.teams[id].mem || []).slice() }; }); }
    }
    return d;
  },
  needPrep: function (doc) { if (!doc) stop('大会がありません'); if (doc.status !== 'prep') stop('もう組み合わせを公開しています。設定は変えられません'); },
  saveCfg: function (doc, cfg, info) {
    if (!doc) stop('大会がありません');
    var d = clone(doc);
    if (info) { if ('name' in info) d.name = String(info.name || '').slice(0, 40) || 'みんもる'; if ('date' in info) d.date = info.date || todayStr(); if ('note' in info) d.note = String(info.note || '').slice(0, 300); if ('map' in info) d.map = info.map; }
    if (cfg) {
      if (doc.status !== 'prep') {
        /* 公開したあとに変えられるのは、試合の進め方に関係しないものだけ */
        d.cfg.pinOn = cfg.pinOn;
      } else {
        var c = fixCfg(cfg); c.ok = true;
        var o = fixCfg(doc.cfg);
        d.cfg = c;
        if (o.unit !== c.unit || peopleBased(o) !== peopleBased(c)) {
          /* 人数・作り方が変わったら、作ったチームを外す（個人の名簿は残す） */
          if (peopleBased(o) || peopleBased(c)) { d.teams = {}; d.tord = []; }
        }
      }
    }
    d.rev = newRev();
    return d;
  },
  /* ---------- 参加者（個人） ---------- */
  addPeople: function (doc, names) {
    OPS.needPrep(doc);
    var d = clone(doc); d.people = d.people || [];
    var have = {}; d.people.forEach(function (p) { have[p.n] = 1; });
    var added = 0, dup = [];
    names.forEach(function (n) { n = String(n).trim().slice(0, 30); if (!n) return; if (have[n]) { dup.push(n); return; } have[n] = 1; d.people.push({ id: 'p' + ENG.rid(10), n: n }); added++; });
    if (!added && dup.length) stop('同じ名前の人がもういます（' + dup.join('、') + '）');
    d.teams = {}; d.tord = [];
    d.rev = newRev(); d._added = added; d._dup = dup;
    return d;
  },
  renamePerson: function (doc, id, name) {
    var d = clone(doc); name = String(name || '').trim().slice(0, 30); if (!name) stop('名前が空です');
    var p = (d.people || []).filter(function (x) { return x.id === id; })[0]; if (!p) stop('その人はもういません');
    if ((d.people || []).some(function (x) { return x.id !== id && x.n === name; })) stop('同じ名前の人がもういます');
    var old = p.n; p.n = name;
    /* チームのメンバー名も直す（公開後も直せる） */
    Object.keys(d.teams || {}).forEach(function (t) { var T = d.teams[t]; if (T.pid === id) T.n = name; if (T.mem) T.mem = T.mem.map(function (x) { return x === old ? name : x; }); });
    d.rev = newRev(); return d;
  },
  removePerson: function (doc, id) {
    OPS.needPrep(doc);
    var d = clone(doc); d.people = (d.people || []).filter(function (x) { return x.id !== id; });
    d.teams = {}; d.tord = [];
    d.rev = newRev(); return d;
  },
  clearPeople: function (doc) { OPS.needPrep(doc); var d = clone(doc); d.people = []; d.teams = {}; d.tord = []; d.rev = newRev(); return d; },
  /* ---------- チーム ---------- */
  /* 個人の名簿からチームを作る：個人戦はそのまま1人1チーム。チーム戦はくじ（人数の差は最大1人） */
  peopleTeams: function (doc, count) {
    OPS.needPrep(doc);
    var d = clone(doc), c = fixCfg(d.cfg), P = d.people || [];
    if (P.length < 2) stop('参加者が2人以上必要です');
    d.teams = {}; d.tord = [];
    if (c.unit === 1) {
      ENG.shuffle(P).forEach(function (p) { var id = 't' + ENG.rid(8); d.teams[id] = { n: p.n, mem: [], pid: p.id }; d.tord.push(id); });
    } else {
      var T = Math.max(2, Math.min(P.length, count || Math.round(P.length / c.unit) || 1));
      if (T < 2) stop('チームが2つ以上できる人数が必要です');
      var sh = ENG.shuffle(P), buckets = []; for (var i = 0; i < T; i++) buckets.push([]);
      sh.forEach(function (p, i) { buckets[i % T].push(p.n); });
      buckets = ENG.shuffle(buckets);
      buckets.sort(function (a, b) { return b.length - a.length; });
      buckets.forEach(function (mem, i) { var id = 't' + ENG.rid(8); d.teams[id] = { n: 'チーム' + letter(i), mem: mem }; d.tord.push(id); });
    }
    d.rev = newRev(); return d;
  },
  addTeam: function (doc, name, mem) {
    var d = clone(doc); name = String(name || '').trim().slice(0, 30);
    if (!name) stop('チーム名を入れてください');
    if (doc.status !== 'prep') stop('組み合わせを公開したあとは、チームを増やせません（作り直しは「試合」タブから）');
    if (Object.keys(d.teams || {}).some(function (t) { return d.teams[t].n === name; })) stop('同じ名前のチームがもうあります');
    var id = 't' + ENG.rid(8); d.teams = d.teams || {}; d.teams[id] = { n: name, mem: (mem || []).map(function (x) { return String(x).trim().slice(0, 30); }).filter(Boolean) };
    d.tord = (d.tord || []).concat([id]); d.rev = newRev(); return d;
  },
  editTeam: function (doc, id, name, mem, before) {
    var d = clone(doc); var T = d.teams && d.teams[id]; if (!T) stop('そのチームはもうありません');
    if (before && (T.n !== before.n || (T.mem || []).join('|') !== (before.mem || []).join('|'))) stop('ほかの端末でこのチームが直されました。開き直してください');
    name = String(name || '').trim().slice(0, 30); if (!name) stop('チーム名が空です');
    if (Object.keys(d.teams).some(function (t) { return t !== id && d.teams[t].n === name; })) stop('同じ名前のチームがもうあります');
    T.n = name; T.mem = (mem || []).map(function (x) { return String(x).trim().slice(0, 30); }).filter(Boolean);
    d.rev = newRev(); return d;
  },
  removeTeam: function (doc, id) {
    OPS.needPrep(doc); var d = clone(doc); if (!d.teams[id]) return d;
    delete d.teams[id]; d.tord = d.tord.filter(function (x) { return x !== id; }); d.rev = newRev(); return d;
  },
  /* ---------- 組み合わせ ---------- */
  checkStart: function (doc) {
    var c = fixCfg(doc.cfg), n = (doc.tord || []).filter(function (id) { return doc.teams[id]; }).length, k = lgKind(c);
    if (peopleBased(c) && !n) n = c.unit === 1 ? (doc.people || []).length : Math.max(2, Math.round((doc.people || []).length / c.unit));
    if (peopleBased(c) && (doc.people || []).length < 2) return '参加者を2人以上入れてください';
    if (!c.ok) return '先に大会の設定を保存してください';
    if (n < 2) return 'チームが2つ以上必要です（いま ' + n + '）';
    if (hasLeague(c)) {
      if (k === 'grp' && n < c.lg.groups * 2) return c.lg.groups + '組に分けるには、' + (c.lg.groups * 2) + 'チーム以上必要です（いま ' + n + '）';
      if (k === 'rnd' && c.lg.size === 3 && n < 3) return '3チーム戦には3チーム以上必要です';
    }
    if (hasKo(c) && hasLeague(c)) {
      if (k === 'grp') { var minG = Math.floor(n / c.lg.groups); if (c.ko.per > minG) return '各組から上位' + c.ko.per + 'が進むには、1組' + c.ko.per + 'チーム以上必要です（いちばん少ない組は ' + minG + '）'; if (c.ko.per * c.lg.groups < 2) return '本戦に2チーム以上進むようにしてください'; }
      else if (c.ko.adv > n) return '本戦に進む数（' + c.ko.adv + '）がチーム数（' + n + '）より多いです';
      else if (c.ko.adv < 2) return '本戦に2チーム以上進むようにしてください';
    }
    return '';
  },
  start: function (doc) {
    OPS.needPrep(doc);
    var why = OPS.checkStart(doc); if (why) stop(why);
    var d = clone(doc), c = fixCfg(d.cfg);
    if (peopleBased(c) && !(d.tord || []).length) d = OPS.peopleTeams(d);
    var ids = d.tord.filter(function (id) { return d.teams[id]; });
    d.m = {}; d.st = {}; delete d.bracket;
    if (hasLeague(c)) OPS._league(d, ids);
    else OPS._bracket(d, ENG.shuffle(ids), 0);
    d.status = 'run'; d.input = true; d.started = Date.now(); d.rev = newRev();
    return d;
  },
  _league: function (d, ids) {
    var c = fixCfg(d.cfg), k = lgKind(c);
    var L = ENG.buildLeague(ids, { kind: k, times: c.lg.times, groups: c.lg.groups, rounds: c.lg.rounds, size: c.lg.size }, c.courts, 0);
    d.m = {};
    L.matches.forEach(function (m, i) { d.m['m' + (i + 1)] = { st: 1, n: m.n, c: m.c, r: m.r, g: m.g || 0, t: m.t, s: [], v: '' }; });
    d.st = { s1: { teams: ids.slice(), groups: L.groups || [ids.slice()], order: {}, slots: L.last } };
  },
  _bracket: function (d, seeds, startSlot) {
    var c = fixCfg(d.cfg);
    var B = ENG.buildBracket(seeds.length, !!c.ko.third);
    d.bracket = B.matches;
    d.st = d.st || {}; d.st.s2 = { seeds: seeds.slice(), made: Date.now() };
    /* 第N試合とコート：前の試合の結果を待たずにできる試合は早い回へ（シードどうしの試合など）。3位決定戦は決勝と同じ回に */
    var slot = startSlot || 0, lv = {}, byL = {};
    B.matches.forEach(function (m) {
      var l = 1; m.src.forEach(function (s) { if (s && s.m) l = Math.max(l, (lv[s.m] || 1) + 1); });
      lv[m.id] = m.third ? null : l;
    });
    B.matches.forEach(function (m) { if (m.third) { var f = B.matches.filter(function (x) { return !x.third; }).reduce(function (a, b) { return !a || b.kr > a.kr ? b : a; }, null); lv[m.id] = lv[f.id]; } (byL[lv[m.id]] = byL[lv[m.id]] || []).push(m); });
    Object.keys(byL).map(Number).sort(function (a, b) { return a - b; }).forEach(function (l) {
      var list = byL[l].slice().sort(function (a, b) { return (a.third ? 0 : 1) - (b.third ? 0 : 1) || a.kr - b.kr; });
      for (var i = 0; i < list.length; i += c.courts) { slot++; list.slice(i, i + c.courts).forEach(function (m, j) { d.m[m.id] = { st: 2, n: slot, c: j + 1, s: [], v: '' }; }); }
    });
  },
  /* 予選の組み合わせを作り直す（予選に結果が入っていない間だけ） */
  rebuildLeague: function (doc) {
    if (!doc || doc.status !== 'run') stop('大会が進行中ではありません');
    if (hasResults(doc, 1)) stop('予選の結果がもう入っているので、作り直せません');
    if (doc.bracket) stop('本戦の組み合わせが出ています');
    var d = clone(doc), c = fixCfg(d.cfg);
    if (!hasLeague(c)) { if (hasResults(doc, 2)) stop('結果がもう入っているので、作り直せません'); d.m = {}; d.st = {}; delete d.bracket; OPS._bracket(d, ENG.shuffle(d.tord.filter(function (id) { return d.teams[id]; })), 0); d.rev = newRev(); return d; }
    OPS._league(d, d.tord.filter(function (id) { return d.teams[id]; }));
    d.rev = newRev(); return d;
  },
  /* 公開をやめて準備に戻す（結果が1つもない間だけ） */
  unpublish: function (doc) {
    if (!doc || doc.status !== 'run') stop('大会が進行中ではありません');
    if (hasResults(doc)) stop('結果がもう入っているので、準備には戻せません');
    var d = clone(doc); d.status = 'prep'; d.m = {}; d.st = {}; delete d.bracket; d.input = false; d.rev = newRev(); return d;
  },
  /* 本戦を出す。order：並んだチームの順番（運営が決めたもの）。seen：確認の窓を開いたときの進出チーム */
  advance: function (doc, seen) {
    if (!doc || doc.status !== 'run') stop('大会が進行中ではありません');
    var D = derive(doc);
    if (!hasKo(D.cfg) || !hasLeague(D.cfg)) stop('この大会には本戦がありません');
    if (doc.bracket && hasResults(doc, 2)) stop('本戦の結果がもう入っているので、出し直せません');
    if (!D.lgDone) stop('予選の結果がまだそろっていません');
    var q = qualifiers(D);
    if (seen && seen.join('|') !== q.ids.join('|')) stop('確認の間に順位が変わりました。もう一度確かめてください');
    var d = clone(doc);
    Object.keys(d.m).forEach(function (id) { if (d.m[id].st === 2) delete d.m[id]; });
    OPS._bracket(d, q.ids, (d.st.s1 && d.st.s1.slots) || 0);
    d.rev = newRev(); return d;
  },
  /* 並んだチームの順番（モルックアウト・ジャンケンの結果）。本戦の結果が入っていなければ本戦も出し直す */
  setOrder: function (doc, g, ids) {
    var d = clone(doc); d.st = d.st || {}; d.st.s1 = d.st.s1 || {}; d.st.s1.order = d.st.s1.order || {};
    var cur = (d.st.s1.order[g] || []).filter(function (x) { return ids.indexOf(x) < 0; });
    d.st.s1.order[g] = cur.concat(ids);
    var note = '';
    if (d.bracket) {
      if (hasResults(d, 2)) note = 'kept';
      else {
        var D = derive(d);
        if (D.lgDone) { Object.keys(d.m).forEach(function (id) { if (d.m[id].st === 2) delete d.m[id]; }); OPS._bracket(d, qualifiers(D).ids, (d.st.s1 && d.st.s1.slots) || 0); note = 'rebuilt'; }
      }
    }
    d.rev = newRev(); d._note = note; return d;
  },
  clearOrder: function (doc, g) { var d = clone(doc); if (d.st && d.st.s1 && d.st.s1.order) delete d.st.s1.order[g]; d.rev = newRev(); return d; },
  /* 結果を保存（運営）。base：開いたときの版。force：今の結果を見たうえで上書き */
  setResult: function (doc, id, item, base, force) {
    if (!doc || doc.ev !== item.ev) stop('大会が変わりました');
    var m = doc.m && doc.m[id]; if (!m) stop('この試合はもうありません');
    if (!force && (m.v || '') !== (base || '') && !BK.same({ s: m.s || [], pk: m.pk === undefined ? null : m.pk }, { s: item.s || [], pk: item.pk === undefined ? null : item.pk })) {
      var e = new Error('ほかの端末で結果が変わりました'); e.code = 'conflict'; e.current = clone(m); throw e;
    }
    var d = clone(doc);
    d.m[id] = BK.newMatch(m, item, 'u', Date.now());
    if (!item.s || !item.s.length) { d.m[id].s = []; delete d.m[id].pk; delete d.m[id].x; }
    d.rev = item.op; return d;
  },
  finish: function (doc) {
    if (!doc || doc.status !== 'run') stop('大会が進行中ではありません');
    var d = clone(doc), D = derive(doc);
    d.status = 'done'; d.input = false; d.ended = Date.now();
    d.final = finalPlaces(D);
    d.rev = newRev(); return d;
  },
  reopen: function (doc) { if (!doc || doc.status !== 'done') stop('大会は終わっていません'); var d = clone(doc); d.status = 'run'; d.input = true; delete d.final; d.rev = newRev(); return d; },
  setInput: function (doc, on) { if (!doc || doc.status !== 'run') stop('大会が進行中ではありません'); var d = clone(doc); d.input = !!on; d.rev = newRev(); return d; },
  setPin: function (doc, pinId, on) { var d = clone(doc); d.pinId = pinId; d.pinOn = !!on; d.cfg = d.cfg || {}; d.cfg.pinOn = !!on; d.rev = newRev(); return d; }
};
if (typeof module !== 'undefined') module.exports = OPS;
