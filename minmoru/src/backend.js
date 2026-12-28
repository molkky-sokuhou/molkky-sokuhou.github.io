/* みんもる：保存先。練習（この端末の中だけ・タブ間で共有）と本番（Firebase）を同じ形で使う */
var BK = (function () {
  'use strict';
  var FB_VER = '13.2.0';
  var STAFF_EMAIL = 'unei@minmoru.example';

  function deep(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
  function same(a, b) { return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b); }
  function err(code, msg) { var e = new Error(msg || code); e.code = code; return e; }

  /* 参加者の送信：サーバーで読み直してから書く。同じ中身ならそのまま成功（送り直しの安全）
     item = { op, ev, id, base, s, pk, x, pin, pinId } 戻り値 'ok' | 'same'。断るときは code 付きの例外 */
  function judgeSubmit(doc, item) {
    if (!doc || doc.ev !== item.ev) throw err('event', 'ゲームが変わりました');
    if (doc.status !== 'run' || !doc.input) throw err('closed', '結果の入力は締め切られています');
    var m = doc.m && doc.m[item.id];
    if (!m || m.off) throw err('nomatch', 'この試合はもうありません');
    if (item.t && m.t && !same(item.t, m.t)) throw err('nomatch', 'この試合の組み合わせが変わりました');
    var cur = { s: m.s || [], pk: m.pk === undefined ? null : m.pk };
    var mine = { s: item.s || [], pk: item.pk === undefined ? null : item.pk };
    if (m.v === item.op) return 'same';
    if (same(cur, mine) && (cur.s.length > 0)) return 'same';
    if (item.fk && formKey(formOf(fixCfg(doc.cfg), m)) !== item.fk) throw err('nomatch', '運営が試合の形を変えました。画面を確かめて入れ直してください');
    if ((m.v || '') !== (item.base || '')) { var e = err('conflict', 'ほかの人が先に別の結果を入れています'); e.current = deep(m); throw e; }
    return 'ok';
  }
  function newMatch(m, item, by, at) {
    var n = deep(m); n.s = deep(item.s || []);
    if (item.pk === null || item.pk === undefined) delete n.pk; else n.pk = item.pk;
    if (item.x) n.x = item.x.slice(); else delete n.x;
    n.v = item.op; n.by = by; n.at = at;
    return n;
  }

  /* Firestore は「配列の直下の配列」を保存できない。練習でも同じように断る */
  function noNest(v, inArr) { if (Array.isArray(v)) { if (inArr) throw err('invalid-argument', '保存できない形です（配列の中の配列）'); v.forEach(function (x) { noNest(x, true); }); } else if (v && typeof v === 'object') Object.keys(v).forEach(function (k) { noNest(v[k], false); }); }
  /* 一緒に書くもの（_also）・消すもの（_del）と、画面へ返すだけの覚え書き（_ で始まるもの）を分ける */
  function split(next) { var also = next._also || {}, del = next._del || [], note = {}, d = {}; Object.keys(next).forEach(function (k) { if (k.charAt(0) === '_') { if (k !== '_also' && k !== '_del') note[k] = next[k]; } else d[k] = next[k]; }); noNest(d); Object.keys(also).forEach(function (k) { noNest(also[k]); }); return { d: d, also: also, del: del, note: note }; }

  /* ================= 練習（この端末の中だけ） ================= */
  function fakeBackend(opts) {
    opts = opts || {};
    var KEY = opts.key || 'minmoru_demo_v2';
    var ch = null; try { ch = new BroadcastChannel(KEY); } catch (e) {}
    var subs = [], online = true, delay = opts.delay == null ? 350 : opts.delay;
    function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
    function save(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
    var DB = load();
    function notify() { subs.forEach(function (s) { s.cb(deep(DB[s.path]) || null, false); }); }
    function changed() { save(DB); notify(); if (ch) ch.postMessage('x'); }
    if (ch) ch.onmessage = function () { DB = load(); notify(); };
    window.addEventListener('storage', function (e) { if (e.key === KEY) { DB = load(); notify(); } });
    function wait(fn) {
      return new Promise(function (res, rej) {
        setTimeout(function () {
          if (!online) { rej(err('unavailable', '電波なし（練習）')); return; }
          try { res(fn()); } catch (e) { rej(e); }
        }, delay * (0.6 + Math.random() * 0.8));
      });
    }
    return {
      kind: 'fake',
      setOnline: function (v) { online = !!v; if (online) { DB = load(); notify(); } },
      isOnline: function () { return online; },
      setDelay: function (d) { delay = d; },
      wipe: function () { DB = {}; changed(); },
      waitUser: function () { return Promise.resolve({ uid: 'demo-staff' }); },
      login: function () { return Promise.resolve({ uid: 'demo-staff' }); },
      logout: function () { return Promise.resolve(); },
      uid: function () { return 'demo-staff'; },
      subDoc: function (path, cb) {
        var s = { path: path, cb: cb }; subs.push(s);
        setTimeout(function () { if (online) cb(deep(DB[path]) || null, false); }, 30);
        return function () { subs = subs.filter(function (x) { return x !== s; }); };
      },
      fresh: function (path) { return wait(function () { return deep(DB[path]) || null; }); },
      get: function (path) { return wait(function () { return deep(DB[path]) || null; }); },
      /* 運営の書き込み：fn(今のサーバーの中身) が新しい中身を返す。null を返したら書かない。例外で止める */
      staffTx: function (path, fn) {
        return wait(function () {
          var cur = deep(DB[path]) || null;
          var next = fn(cur, Date.now());
          if (next === null || next === undefined) return cur;
          var x = split(next); x.d.at = Date.now();
          DB[path] = deep(x.d); Object.keys(x.also).forEach(function (k) { DB[k] = deep(x.also[k]); }); x.del.forEach(function (k) { delete DB[k]; });
          changed(); return Object.assign(deep(x.d), x.note);
        });
      },
      setStaff: function (path, data) { return wait(function () { DB[path] = deep(data); changed(); }); },
      checkPin: function (pin, pinId) {
        return wait(function () {
          var sp = DB['sec/pin'] || {};
          if (!sp.pin) return true;
          if (sp.pinId !== pinId) throw err('pinid', 'PINが新しくなりました');
          if (String(pin) !== String(sp.pin)) throw err('permission-denied', 'PINが違います');
          return true;
        });
      },
      submit: function (item) {
        return wait(function () {
          var sp = DB['sec/pin'] || {};
          if (sp.pin && String(item.pin || '') !== String(sp.pin)) throw err('permission-denied', 'PINが違います');
          var doc = DB['pub/t'];
          var r = judgeSubmit(doc, item);
          if (r === 'same') return 'same';
          doc.m[item.id] = newMatch(doc.m[item.id], item, 'p', Date.now());
          doc.rev = item.op; doc.at = Date.now();
          DB['log/' + item.op] = { ev: item.ev, id: item.id, base: item.base, s: item.s, at: Date.now() };
          changed(); return 'ok';
        });
      },
      clearLogs: function () { return wait(function () { Object.keys(DB).forEach(function (k) { if (/^(log|pk)\//.test(k)) delete DB[k]; }); changed(); }); },
      rulesState: function () { return Promise.resolve('demo'); }
    };
  }

  /* ================= 本番（Firebase） ================= */
  function fireBackend(config) {
    var P = null, user = null;
    function init() {
      if (P) return P;
      var base = 'https://www.gstatic.com/firebasejs/' + FB_VER + '/';
      P = Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')]).then(function (mods) {
        var A = mods[0], F = mods[1], U = mods[2];
        var app = A.initializeApp(config);
        var db; try { db = F.initializeFirestore(app, { localCache: F.memoryLocalCache() }); } catch (e) { db = F.getFirestore(app); }
        var auth = U.getAuth(app);
        U.onAuthStateChanged(auth, function (u) { user = u; });
        return { A: A, F: F, U: U, app: app, db: db, auth: auth };
      }).catch(function (e) { P = null; throw e; });
      return P;
    }
    function plain(v) {
      if (v && typeof v.toMillis === 'function') return v.toMillis();
      if (Array.isArray(v)) return v.map(plain);
      if (v && typeof v === 'object') { var o = {}; Object.keys(v).forEach(function (k) { o[k] = plain(v[k]); }); return o; }
      return v;
    }
    function timeout(p, ms) {
      return Promise.race([p, new Promise(function (_, rej) { setTimeout(function () { rej(err('timeout', '返事がありません')); }, ms); })]);
    }
    return {
      kind: 'fire',
      init: init,
      uid: function () { return user ? user.uid : null; },
      waitUser: function () { return init().then(function (X) { return new Promise(function (res) { var off = X.U.onAuthStateChanged(X.auth, function (u) { off(); user = u; res(u); }); }); }); },
      login: function (pass) { return init().then(function (X) { return X.U.signInWithEmailAndPassword(X.auth, STAFF_EMAIL, pass); }).then(function (c) { user = c.user; return c.user; }); },
      logout: function () { return init().then(function (X) { return X.U.signOut(X.auth); }); },
      changePass: function (cur, next) {
        return init().then(function (X) {
          var u = X.auth.currentUser; if (!u) throw err('no-user');
          return X.U.reauthenticateWithCredential(u, X.U.EmailAuthProvider.credential(STAFF_EMAIL, cur)).then(function () { return X.U.updatePassword(u, next); });
        });
      },
      subDoc: function (path, cb, onErr) {
        var off = null, dead = false;
        init().then(function (X) {
          if (dead) return;
          off = X.F.onSnapshot(X.F.doc(X.db, path), { includeMetadataChanges: false }, function (d) {
            cb(d.exists() ? plain(d.data({ serverTimestamps: 'estimate' })) : null, d.metadata.fromCache);
          }, function (e) { if (onErr) onErr(e); });
        }, function (e) { if (onErr) onErr(e); });
        return function () { dead = true; if (off) off(); };
      },
      fresh: function (path) {
        return timeout(init().then(function (X) { return X.F.getDocFromServer(X.F.doc(X.db, path)); }), 12000).then(function (d) { return d.exists() ? plain(d.data()) : null; });
      },
      get: function (path) {
        return init().then(function (X) { return X.F.getDoc(X.F.doc(X.db, path)); }).then(function (d) { return d.exists() ? plain(d.data({ serverTimestamps: 'estimate' })) : null; });
      },
      staffTx: function (path, fn) {
        return init().then(function (X) {
          var ref = X.F.doc(X.db, path), out = null;
          return X.F.runTransaction(X.db, function (tx) {
            return tx.get(ref).then(function (d) {
              var cur = d.exists() ? plain(d.data()) : null;
              var next = fn(cur, Date.now());
              if (next === null || next === undefined) { out = cur; return; }
              var x = split(next), w = deep(x.d); w.at = X.F.serverTimestamp();
              tx.set(ref, w); Object.keys(x.also).forEach(function (k) { tx.set(X.F.doc(X.db, k), deep(x.also[k])); }); x.del.forEach(function (k) { tx.delete(X.F.doc(X.db, k)); });
              out = Object.assign({}, w, x.note);
            });
          }).then(function () { return out; });
        });
      },
      setStaff: function (path, data) { return init().then(function (X) { return X.F.setDoc(X.F.doc(X.db, path), data); }); },
      checkPin: function (pin, pinId) {
        return init().then(function (X) {
          var id = 'k' + ENG.rid(24);
          return timeout(X.F.setDoc(X.F.doc(X.db, 'pk/' + id), { pin: String(pin), pinId: pinId, at: X.F.serverTimestamp() }), 12000).then(function () { return true; });
        });
      },
      submit: function (item) {
        return init().then(function (X) {
          var ref = X.F.doc(X.db, 'pub/t'), res = 'ok';
          var run = X.F.runTransaction(X.db, function (tx) {
            return tx.get(ref).then(function (d) {
              var doc = d.exists() ? plain(d.data()) : null;
              res = judgeSubmit(doc, item);
              if (res === 'same') return;
              var nm = newMatch(doc.m[item.id], item, 'p', 0);
              nm.at = X.F.serverTimestamp();
              var log = { ev: item.ev, id: item.id, base: item.base || '', pin: String(item.pin || ''), pinId: item.pinId || '', at: X.F.serverTimestamp(), s: item.s || [] };
              if (item.pk !== null && item.pk !== undefined) log.pk = item.pk;
              if (item.x) log.x = item.x;
              tx.set(X.F.doc(X.db, 'log/' + item.op), log);
              var upd = { rev: item.op, at: X.F.serverTimestamp() }; upd['m.' + item.id] = nm;
              tx.update(ref, upd);
            });
          }, { maxAttempts: 4 });
          return timeout(run, 12000).then(function () { return res; });
        });
      },
      clearLogs: function () {
        return init().then(function (X) {
          var F = X.F;
          var del = function (coll) {
            return F.getDocs(F.query(F.collection(X.db, coll), F.limit(400))).then(function (s) {
              if (s.empty) return 0;
              var b = F.writeBatch(X.db); s.docs.forEach(function (d) { b.delete(d.ref); });
              return b.commit().then(function () { return s.size; });
            });
          };
          return del('log').then(function () { return del('pk'); });
        });
      },
      rulesState: function (no) {
        return init().then(function (X) {
          var probe = function (n) { return X.F.getDoc(X.F.doc(X.db, 'rulesVer/' + n)).then(function () { return true; }, function (e) { if (e && e.code === 'permission-denied') return false; throw e; }); };
          return probe(no).then(function (ok) {
            if (!ok) return 'old';
            return probe(no + 1).then(function (nx) { return nx ? 'newer' : 'ok'; });
          });
        });
      }
    };
  }

  return { fake: fakeBackend, fire: fireBackend, judgeSubmit: judgeSubmit, newMatch: newMatch, deep: deep, same: same, STAFF_EMAIL: STAFF_EMAIL };
})();
if (typeof module !== 'undefined') module.exports = BK;
