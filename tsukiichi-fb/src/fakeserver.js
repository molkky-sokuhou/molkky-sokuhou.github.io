/* ===== 模擬サーバー（練習モードと自動試験用）。Firestore のルールと同じ判定をここでも行う ===== */
/* 書き込みをそのまま当てはめる（端末の画面に先に出す分。ルールはここでは見ない） */
function fakeApply(docs, writes, now) {
  const after = Object.assign({}, docs);
  const TS = (v) => (v && typeof v === 'object' && v.__ts) ? now : v;
  const fill = (o) => { const r = {}; Object.keys(o || {}).forEach((k) => { r[k] = TS(o[k]); }); return r; };
  for (const w of writes) {
    if (w.op === 'delete') { delete after[w.path]; continue; }
    if (w.op === 'set') { after[w.path] = fill(w.data); continue; }
    if (w.op === 'merge') { after[w.path] = Object.assign({}, after[w.path] || {}, fill(w.data)); continue; }
    if (w.op === 'update') {
      if (!after[w.path]) return null;
      const d = JSON.parse(JSON.stringify(after[w.path]));
      Object.keys(w.data).forEach((k) => { const ks = k.split('.'); let o = d; for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] || {}; o = o[ks[i]]; } o[ks[ks.length - 1]] = TS(w.data[k]); });
      after[w.path] = d;
    }
  }
  return after;
}
/* サーバー側：ルールで判定してから書く（まとめて全部通るか、全部断るか）。
   ルールの参照回数の上限（1回のまとめ書きで20回、1つの書き込みで10回）も、キャッシュなしとして数える */
function fakeServerCommit(db, writes, now) {
  const docs = db.docs;
  const after = fakeApply(docs, writes, now);
  if (!after) return { ok: false, code: 'not-found' };
  let calls = 0;
  const getAfter = (path) => { calls++; return after[path]; };
  const getBefore = (path) => { calls++; return docs[path]; };
  const revBumped = (box, e) => { const p2 = 'staff/' + box + '/events/' + e; return ((getAfter(p2) || {}).rev || '') !== ((getBefore(p2) || {}).rev || ''); };
  function scoreUpdate(before, next) {
    const c = next.scoreCheck;
    if (!c || same(c, before.scoreCheck)) return false;
    const old = before.mt?.[c.id], m = next.mt?.[c.id];
    if (!old || !m || old.a !== c.a || old.b !== c.b || old.ta !== c.ta || old.tb !== c.tb ||
        (old.version || '') !== c.base || !c.op || m.version !== c.op || c.op === c.base) return false;
    const unchanged = (a,b,allowed) => [...new Set([...Object.keys(a), ...Object.keys(b)])]
      .every(k => allowed.includes(k) || (Object.hasOwn(a,k) === Object.hasOwn(b,k) && same(a[k], b[k])));
    const valid = v => Number.isInteger(v) && v >= 0 && v <= 100;
    return unchanged(before.mt, next.mt, [c.id]) &&
      unchanged(old,m,['ta','tb','at','by','version','previous']) &&
      ((m.ta === null && m.tb === null) || (valid(m.ta) && valid(m.tb)));
  }
  const same = (x, y) => JSON.stringify(x === undefined ? null : x) === JSON.stringify(y === undefined ? null : y);
  const isOpen = (box, e) => { const ev = getAfter('staff/' + box + '/events/' + e); return !!ev && ev.status === 'open'; };
  const notMerged = (box, rid) => { const r = getAfter('staff/' + box + '/roster/' + rid); return !!r && !r.mergedInto; };
  for (const w of writes) {
    const p = w.path.split('/'), del = w.op === 'delete', before = docs[w.path], next = after[w.path];
    const c0 = calls;
    let ok = false;
    if (p[0] === 'public' && !del) {
      const box = 'staff/' + next.box, event = docs[box + '/events/' + next.event];
      ok = p.length === 2 && p[1] === 'tsukiichi_' + next.box
        && Object.keys(next).every(k => ['body', 'updatedAt', 'at', 'box', 'event', 'rev', 'seq'].includes(k))
        && next.at === now && next.seq === ((before && before.seq) || 0) + 1
        && docs[box]?.currentEvent === next.event && !!event && next.rev === (event.rev || '');
    }
    else if (p[0] === 'staff' && p.length === 2) {
      const previous = before?.currentEvent || '';
      ok = !del && next.prevEvent === previous && next.currentEvent !== previous &&
        isOpen(p[1], next.currentEvent) &&
        (!previous || getAfter(w.path + '/events/' + previous)?.status === 'closed');
    }
    else if (p[0] === 'staff' && p.length === 4 && p[2] === 'roster') {
      const box = p[1], id = p[3];
      if (del) ok = false;
      else if (!before) ok = !(next && next.mergedInto);
      else if (!before.mergedInto) ok = (!next.mergedInto || (next.mergedInto !== id && notMerged(box, next.mergedInto)))
        && (same(before.nameChk, next.nameChk) || (next.nameChk && next.nameChk.v === (before.name || '')));
      else {
        /* まとめを元に戻す：mergedInto を空にして unmergedAt（サーバー時刻）を書く。ほかの項目は変えない */
        const keys = new Set(Object.keys(before).concat(Object.keys(next))), changed = [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k]));
        ok = !next.mergedInto && next.unmergedAt === now && (next.unmergeOf || '') === (before.mergeId || '') && changed.every((k) => k === 'mergedInto' || k === 'unmergedAt' || k === 'unmergeOf');
      }
    }
    else if (p[0] === 'staff' && p.length === 4 && (p[2] === 'metrics' || p[2] === 'ping')) ok = true;
    else if (p[0] === 'staff' && p.length === 4 && p[2] === 'hide') ok = del ? !!before : ['r', 'h', 'e'].includes(next.kind) && p[3] === next.kind + '_' + next.ref;
    else if (p[0] === 'staff' && p.length === 4 && p[2] === 'conf') {
      const key = (docs['staff/' + p[1] + '/conf/sysKey'] || {}).hash;
      const legacy = docs['staff/' + p[1] + '/conf/sys'], keyAfter = (after['staff/' + p[1] + '/conf/sysKey'] || {}).hash;
      if (p[3] === 'sysKey') ok = !del && typeof next.hash === 'string' && next.hash.length === 64 && (before ? (next.old || '') === before.hash : !legacy);
      else if (p[3] === 'sysMeta') ok = !del && ((!key && !!keyAfter) || (!!key && keyAfter !== key));
      else if (p[3] === 'sys') ok = false; // 版20までの置き場所は、コンソールで消すだけ
      else if (p[3] === 'sysCheck') ok = !del && !!key && next.key === key;
      else if (p[3] === 'cleanup') ok = false; // 版28までの片付けの時間。もう使わない
      else ok = true;
    }
    else if (p[0] === 'staff' && p.length === 4 && p[2] === 'hist') {
      if (del) ok = false;
      else if (!before) ok = true;
      else {
        const keys = new Set(Object.keys(before).concat(Object.keys(next))), changed = [...keys].filter((k) => JSON.stringify(before[k]) !== JSON.stringify(next[k]));
        ok = next.movedFrom === before.rid && next.rid !== before.rid && (next.mv || 0) === (before.mv || 0) + 1 && changed.every((k) => k === 'rid' || k === 'movedFrom' || k === 'movedAt' || k === 'mv') && notMerged(p[1], next.rid)
          || (before.kind === 'haoh' && next.kind === 'haoh' && next.no === before.no && (next.editOf || '') === (before.ver || ''));
      }
    }
    else if (p[0] === 'staff' && p.length === 4 && p[2] === 'events') {
      if (del) ok = false;
      else if (!before) { const bx = getAfter('staff/' + p[1]); ok = next.status === 'open' && !!bx && bx.currentEvent === p[3]; }
      else ok = before.status === 'open' && ((next.status === 'open' && (next.rev || '') !== (before.rev || '')
        && (same(before.mt, next.mt) || !same(before.chk, next.chk) || scoreUpdate(before, next))
        && (same(before.drawnAt, next.drawnAt) || (!same(before.drawId, next.drawId) && !same(before.chk, next.chk)))
        && (same(before.chk, next.chk) || (next.chk && next.chk.base === (before.rev || '')))
        && (same(before.shown, next.shown) || next.shown !== true || (next.shownDraw || '') === (before.drawId || ''))
        && (same(before.pin, next.pin) || !next.pin || /^[0-9]{4}$/.test(next.pin)))
        || (next.status === 'closed' && (next.closeRev || '') === (before.rev || '')));
    }
    else if (p[0] === 'staff' && p.length === 6 && p[2] === 'events') {
      const box = p[1], e = p[3], kind = p[4], id = p[5];
      if (kind === 'checkins') ok = del ? (isOpen(box, e) && revBumped(box, e)) : isOpen(box, e) && notMerged(box, id) && revBumped(box, e);
      else if (kind === 'ops') ok = !del && !before && isOpen(box, e);
      else if (kind === 'reports') {
        const ev = docs['staff/'+box+'/events/'+e], m = ev?.mt?.[id];
        const total = n => Number.isInteger(n) && n >= 0 && n <= 100;
        const check = after['staff/'+box+'/events/'+e]?.scoreCheck;
        ok = del ? (!before || (check?.id===id && same(check.report,before))) : (ev?.status === 'open' && ev.shown === true && ev.reportOpen === true &&
          docs['staff/'+box]?.currentEvent === e && m && (m.ta !== next.ta || m.tb !== next.tb) &&
          next.a === m.a && next.b === m.b && next.base === (m.version || '') &&
          Object.keys(next).every(k => ['a','b','ta','tb','base','pin'].includes(k)) && total(next.ta) && total(next.tb) &&
          (!ev.pin || next.pin === ev.pin));
      }
      /* 当日PINの確かめ（版31）：合っていれば書ける */
      else if (kind === 'pinok') {
        const ev = docs['staff/'+box+'/events/'+e];
        ok = !del && /^[a-z0-9]{8,40}$/.test(id) && !!ev && ev.status === 'open' && !!ev.pin && next.pin === ev.pin && next.at === now &&
          Object.keys(next).every(k => ['pin','at'].includes(k));
      }
      else if (kind === 'devices') ok = !del;
    }
    if (calls - c0 > 10 || calls > 20) return { ok: false, code: 'permission-denied', path: w.path, why: 'too-many-calls' };
    if (!ok) return { ok: false, code: 'permission-denied', path: w.path };
  }
  db.docs = after; db.ver = (db.ver || 0) + 1;
  return { ok: true };
}
/* 読み取りの判定（本物のルールと同じ）：パスワードの置き場所は読めない。rulesVer/N は、サーバーのルールの版（rulesNo。なければ画面と同じ版）以下だけ読める */
function fakeReadOk(path, st, pageNo) {
  if (/^staff\/[^/]+\/conf\/(sysKey|sysCheck|cleanup|sys)$/.test(path)) return false;
  const m = /^rulesVer\/(.+)$/.exec(path);
  if (m) return /^[0-9]+$/.test(m[1]) && +m[1] <= (st && st.rulesNo != null ? st.rulesNo : pageNo);
  return true;
}
if (typeof module !== 'undefined') module.exports = { fakeServerCommit, fakeApply, fakeReadOk };
