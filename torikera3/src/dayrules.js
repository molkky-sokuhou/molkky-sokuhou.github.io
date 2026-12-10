/* ===== 大会当日のデータを守るルール（エントリーのルール RULES の中に入る。公開はエントリーの運営画面の「システム」）=====
   t3/{box}/ の下：
   dconf/main   当日ページの段階・お知らせ・時刻・ミニゲーム（だれでも読める）
   dconf/teams  チーム一覧（チーム名・部門・組）、dconf/ties 同点の決着、dconf/final 表彰、dconf/board_ex・board_bg 試合一覧のまとめ
   dm/{試合}    試合（対戦・コート・結果）。参加者は結果（res・rat）だけを、まだ結果がないときに1回だけ書ける
   dproof/{試合} 結果を入れたチームのPINの照合用（運営だけ読める）。dm と同時にだけ作れる
   dsec/{チーム} チームのPIN（運営だけ）
   dstaff/{…}   受付・下書き・個人チーム・請求・時刻の元に戻す（運営だけ）
   公開待ち（phase が wait）の間は、dconf/main 以外は参加者に読ませない */
const DAY_RULES = `
    // ===== 大会当日 =====
    function dayPhase(box) { return get(P(box, 'dconf', 'main')).data.get('phase', 'wait'); }
    function dayPub(box) { return exists(P(box, 'dconf', 'main')) && dayPhase(box) in ['pair', 'live', 'done']; }
    // 得点：0〜50の整数。セットは { p:[チームごとの得点], d:[失格したチームの番号] }（Firestore は配列の直下に配列を置けない）
    function iv(v) { return v is int && v >= 0 && v <= 50; }
    function pOk(p, n) { return p is list && p.size() == n && iv(p[0]) && iv(p[1]) && (n < 3 || iv(p[2])); }
    function ti(v, n) { return v is int && v >= 0 && v < n; }
    function dOk(d, n) { return d is list && d.size() < n && (d.size() < 1 || ti(d[0], n)) && (d.size() < 2 || (ti(d[1], n) && d[1] != d[0])); }
    function no2(p, n) { return !(p[0] == 50 && p[1] == 50) && (n < 3 || (!(p[0] == 50 && p[2] == 50) && !(p[1] == 50 && p[2] == 50))); }
    function sOk(s, i, n) { return i >= s.size() || (s[i] is map && s[i].keys().hasOnly(['p', 'd']) && pOk(s[i].p, n) && no2(s[i].p, n) && (!('d' in s[i]) || dOk(s[i].d, n))); }
    function setsOk(s, n) { return s is list && s.size() >= 1 && s.size() <= 8 && sOk(s, 0, n) && sOk(s, 1, n) && sOk(s, 2, n) && sOk(s, 3, n) && sOk(s, 4, n) && sOk(s, 5, n) && sOk(s, 6, n) && sOk(s, 7, n); }
    function resOk(box, id) {
      let b = resource.data;
      let a = request.resource.data;
      let r = a.res;
      let pf = getAfter(P(box, 'dproof', id)).data;
      return dayPhase(box) == 'live'
        && b.get('res', null) == null && b.get('lock', false) != true && b.get('none', false) != true
        && a.diff(b).affectedKeys().hasOnly(['res', 'rat'])
        && r is map && r.keys().hasOnly(['s', 'p', 'end', 'by', 'teams', 'n'])
        && r.keys().hasAll(['s', 'by', 'teams', 'n'])
        && r.teams == b.teams && r.by in b.teams
        && b.teams.size() >= 2 && b.teams.size() <= 3 && setsOk(r.s, b.teams.size())
        && (b.get('fmt', '') != 'pre' || r.s.size() == 2) && (!(b.get('fmt', '') in ['f2', 't3f2']) || r.s.size() == 2 || (r.s.size() == 1 && r.get('end', false) == true))
        && (!(b.get('fmt', '') in ['k2', 't3k2']) || r.s.size() >= 2 || r.get('p', false) == true || r.get('end', false) == true)
        && (b.get('fmt', '') != 'k3' || r.s.size() >= 3 || r.get('p', false) == true || r.get('end', false) == true)
        && (!('p' in r) || r.p is bool) && (!('end' in r) || r.end is bool) && !(r.get('p', false) == true && r.get('end', false) == true)
        && r.n is string && r.n.size() >= 8 && r.n.size() <= 40
        && a.rat == request.time
        && !exists(P(box, 'dproof', id))
        && pf.by == r.by && pf.n == r.n
        && pf.pin == get(P(box, 'dsec', r.by)).data.pin;
    }
    match /t3/{box}/dconf/{d} { allow read: if d == 'main' || isStaff() || dayPub(box); allow write: if isStaff(); }
    match /t3/{box}/dm/{id} {
      allow read: if isStaff() || dayPub(box);
      allow create, delete: if isStaff();
      allow update: if isStaff() || resOk(box, id);
    }
    match /t3/{box}/dproof/{id} {
      allow read, update, delete: if isStaff();
      allow create: if isStaff() || (request.resource.data.keys().hasOnly(['pin', 'by', 'n'])
        && request.resource.data.pin is string && request.resource.data.pin.size() <= 10
        && get(P(box, 'dm', id)).data.get('res', null) == null
        && getAfter(P(box, 'dm', id)).data.res.by == request.resource.data.by);
    }
    match /t3/{box}/dsec/{t} { allow read, write: if isStaff(); }
    match /t3/{box}/dstaff/{d} { allow read, write: if isStaff(); }
`;

/* 模擬サーバー用（上と同じ判定。上を変えたら必ずここも） */
function fakeDayRules(before, after, w, now) {
  const G = (p) => before[p] || null, A = (p) => after[p] || null;
  const seg = w.path.split('/'), box = seg[1], col = seg[2], id = seg[3];
  const P = (c, i) => 't3/' + box + '/' + c + '/' + i;
  const phase = (G(P('dconf', 'main')) || {}).phase || 'wait';
  /* キーの順番に左右されない比べ方（本物の Firestore と同じ） */
  const norm = (v) => (Array.isArray(v) ? v.map(norm) : v && typeof v === 'object' ? Object.keys(v).sort().reduce((o, k) => { o[k] = norm(v[k]); return o; }, {}) : v);
  const same = (x, y) => JSON.stringify(norm(x)) === JSON.stringify(norm(y));
  const iv = (v) => Number.isInteger(v) && v >= 0 && v <= 50;
  const ti = (v, n) => Number.isInteger(v) && v >= 0 && v < n;
  const dOk = (d, n) => Array.isArray(d) && d.length < n && d.every((v) => ti(v, n)) && new Set(d).size === d.length;
  const no2 = (p) => p.filter((v) => v === 50).length < 2;
  const setsOk = (S, n) => Array.isArray(S) && S.length >= 1 && S.length <= 8 && S.every((x) => x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).every((k) => k === 'p' || k === 'd')
    && Array.isArray(x.p) && x.p.length === n && x.p.every(iv) && no2(x.p) && (!('d' in x) || dOk(x.d, n)));
  if (w.op === 'delete') return 'permission-denied';
  if (col === 'dm') {
    const b = G(w.path), a = A(w.path);
    if (!b || !a) return 'permission-denied';
    const ks = Object.keys(Object.assign({}, b, a)).filter((k) => !same(b[k], a[k]));
    const r = a.res, pf = A(P('dproof', id)) || {};
    const ok = phase === 'live' && (b.res == null) && b.lock !== true && b.none !== true
      && ks.every((k) => k === 'res' || k === 'rat')
      && r && typeof r === 'object' && Object.keys(r).every((k) => ['s', 'p', 'end', 'by', 'teams', 'n'].includes(k))
      && ['s', 'by', 'teams', 'n'].every((k) => k in r)
      && same(r.teams, b.teams) && (b.teams || []).includes(r.by)
      && (b.teams || []).length >= 2 && (b.teams || []).length <= 3 && setsOk(r.s, (b.teams || []).length)
      && (b.fmt !== 'pre' || r.s.length === 2) && (!['f2', 't3f2'].includes(b.fmt) || r.s.length === 2 || (r.s.length === 1 && r.end === true))
      && (!['k2', 't3k2'].includes(b.fmt) || r.s.length >= 2 || r.p === true || r.end === true)
      && (b.fmt !== 'k3' || r.s.length >= 3 || r.p === true || r.end === true)
      && (!('p' in r) || typeof r.p === 'boolean') && (!('end' in r) || typeof r.end === 'boolean') && !(r.p === true && r.end === true)
      && typeof r.n === 'string' && r.n.length >= 8 && r.n.length <= 40
      && a.rat === now
      && !G(P('dproof', id))
      && pf.by === r.by && pf.n === r.n
      && pf.pin === (G(P('dsec', r.by)) || {}).pin;
    return ok ? '' : 'permission-denied';
  }
  if (col === 'dproof') {
    const d = A(w.path), m0 = G(P('dm', id)), m1 = A(P('dm', id));
    const ok = !G(w.path) && d && Object.keys(d).every((k) => ['pin', 'by', 'n'].includes(k)) && typeof d.pin === 'string' && d.pin.length <= 10
      && m0 && m0.res == null && m1 && m1.res && m1.res.by === d.by;
    return ok ? '' : 'permission-denied';
  }
  return 'permission-denied';
}
function fakeDayCanRead(path, docs) {
  const seg = path.split('/'), box = seg[1], col = seg[2], id = seg[3];
  const m = docs && docs['t3/' + box + '/dconf/main'], pub = !!m && ['pair', 'live', 'done'].includes(m.phase || 'wait');
  if (col === 'dconf') return id === 'main' || pub;
  if (col === 'dm') return pub;
  return false;
}
