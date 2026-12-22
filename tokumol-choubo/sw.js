/* 電波がなくても帳簿を開けるように、画面と部品を端末に置く。版 2026.12.22-2
   画面は端末の写しをすぐ出し、新しい版があれば画面の側（checkVer）が ?v= を付けて読み直す。記録のデータには触らない */
const PRE='choubo-tokumol-choubo-',NAME=PRE+'2026.12.22-2';
const FB=['app','auth','firestore'].map(x=>'https://www.gstatic.com/firebasejs/13.2.0/firebase-'+x+'.js');
const FILES=["./", "manifest.json", "icon-180.png", "icon-192.png", "logo.png"],ROOT=new URL('./',self.location).href;
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(NAME);
  await Promise.all([...FILES.map(f=>new Request(new URL(f,ROOT),{cache:'reload'})),...FB].map(async q=>{const r=await fetch(q);if(!r.ok)throw new Error('sw '+r.status);await c.put(typeof q==='string'?q:q.url,r)}));
  await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith(PRE)&&k!==NAME)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener('fetch',e=>{const q=e.request;if(q.method!=='GET')return;const u=new URL(q.url);
  if(q.mode==='navigate'){if(u.origin+u.pathname!==ROOT&&u.origin+u.pathname!==ROOT+'index.html')return;
    e.respondWith((async()=>{const c=await caches.open(NAME),hit=await c.match(ROOT);
      if(hit&&!u.searchParams.has('v'))return hit;
      try{const r=await fetch(ROOT,{cache:'reload'});if(r.ok){await c.put(ROOT,r.clone());return r}return hit||r}catch(err){if(hit)return hit;throw err}})());return}
  if(FB.includes(q.url)||FILES.some(f=>f!=='./'&&q.url===ROOT+f))e.respondWith(caches.open(NAME).then(async c=>await c.match(q.url)||fetch(q)));
});
