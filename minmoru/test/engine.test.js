const E=require('../src/engine.js');const assert=require('assert');
let seed=1;E.setRandom(()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;});
const one={k:'one'},two={k:'two'},bo2={k:'bo',n:2},bo3={k:'bo',n:3};
// evalMatch
let e=E.evalMatch({t:['a','b'],s:[{p:[50,30]}]},one,false);assert(e.done&&e.win===0);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[20,50]}]},two,false);assert(e.done&&e.draw&&e.win===-1);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[20,50]}]},two,true);assert(e.done&&e.win===1,'ko two uses pts');
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[30,50]}]},two,true);assert(!e.done&&e.needPick);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[30,50]}],pk:1},two,true);assert(e.done&&e.win===1);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[50,30]}]},bo2,false);assert(e.done&&e.win===0&&e.played===2);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[30,50]}]},bo2,false);assert(!e.done);
e=E.evalMatch({t:['a','b'],s:[{p:[40,40]}]},one,false);assert(!e.done&&e.needPick);
e=E.evalMatch({t:['a','b'],s:[{p:[40,40],w:1}]},one,false);assert(e.done&&e.win===1);
e=E.evalMatch({t:['a','b','c'],s:[{p:[50,10,20]}]},one,false,3);assert(e.done&&e.place.join()==='1,3,2');
e=E.evalMatch({t:['a','b'],s:[{w:1}]},one,false);assert(e.done&&e.win===1&&!e.hasPts);
// round robin all counts
for(let n=2;n<=30;n++){const ids=[...Array(n)].map((_,i)=>'t'+i);for(const times of [1,2]){const rr=E.roundRobin(ids,times);const seen={};rr.forEach(rd=>{const inr=new Set();rd.forEach(([a,b])=>{assert(!inr.has(a)&&!inr.has(b));inr.add(a);inr.add(b);const k=[a,b].sort().join();seen[k]=(seen[k]||0)+1;});});assert.strictEqual(Object.keys(seen).length,n*(n-1)/2,'rr pairs '+n);Object.values(seen).forEach(v=>assert.strictEqual(v,times));}}
// groups
for(let n=4;n<=30;n++)for(let k=2;k<=Math.min(6,Math.floor(n/2));k++){const g=E.splitGroups([...Array(n)].map((_,i)=>i),k);const s=g.map(x=>x.length);assert(Math.max(...s)-Math.min(...s)<=1);assert.strictEqual(s.reduce((a,b)=>a+b),n);}
// rounds matching
for(let n=2;n<=30;n++)for(const size of [2,3]){if(size===3&&n<3)continue;const R=E.roundsMatch([...Array(n)].map((_,i)=>'t'+i),4,size);R.forEach(rd=>{const all=rd.flat();assert.strictEqual(new Set(all).size,all.length);rd.forEach(g=>assert(g.length>=2&&g.length<=size));const sum=all.length;if(size===2)assert.strictEqual(sum,n-(n%2));else assert.strictEqual(sum,n);});}
// league build + slots
let L=E.buildLeague([...Array(7)].map((_,i)=>'t'+i),{kind:'rr',times:1},3,0);assert.strictEqual(L.matches.length,21);
L.matches.forEach(m=>assert(m.c>=1&&m.c<=3));
// per slot a team appears once
const bySlot={};L.matches.forEach(m=>{(bySlot[m.n]=bySlot[m.n]||[]).push(...m.t)});Object.values(bySlot).forEach(a=>assert.strictEqual(new Set(a).size,a.length));
L=E.buildLeague([...Array(10)].map((_,i)=>'t'+i),{kind:'grp',groups:3},4,0);assert.strictEqual(L.groups.length,3);
// ranking
const ids=['a','b','c','d'];
const ms=[{t:['a','b'],s:[{p:[50,10]}]},{t:['c','d'],s:[{p:[50,20]}]},{t:['a','c'],s:[{p:[10,50]}]},{t:['b','d'],s:[{p:[50,40]}]},{t:['a','d'],s:[{p:[50,0]}]},{t:['b','c'],s:[{p:[50,49]}]}];
let rk=E.rankTeams(ids,ms,one,['w','sw','pt']);
console.log(rk.map(r=>r.id+':'+r.rank+':'+r.row.wins+':'+r.row.pt).join(' '));
// a:2w pts110, b:2w pts 110? compute
rk=E.rankTeams(ids,ms,one,['w','h2h','pt']);console.log('h2h',rk.map(r=>r.id+':'+r.rank).join(' '));
// full tie
const ms2=[{t:['a','b'],s:[{p:[50,10]}]},{t:['b','c'],s:[{p:[50,10]}]},{t:['c','a'],s:[{p:[50,10]}]}];
rk=E.rankTeams(['a','b','c'],ms2,one,['w','sw','pt']);assert(rk.every(r=>r.rank===1&&r.tie.length===3),'3way tie');
rk=E.rankTeams(['a','b','c'],ms2,one,['w','sw','pt'],['c','a','b']);assert.strictEqual(rk.map(r=>r.id).join(),'c,a,b');assert(rk.every(r=>!r.tie.length));
rk=E.rankTeams(['a','b','c'],ms2,one,['w','sw','pt'],['b']);console.log('partial',rk.map(r=>r.id+':'+r.rank+':'+r.tie.length).join(' '));
// bracket
for(let N=2;N<=32;N++){for(const th of [false,true]){const B=E.buildBracket(N,th);const real=B.matches.filter(m=>!m.third).length;assert.strictEqual(real,N-1,'ko matches '+N);
 const seeds=[...Array(N)].map((_,i)=>'s'+i);const saved={};
 // play: lower seed index wins
 for(let it=0;it<10;it++){const res=E.resolveBracket(B.matches,seeds,saved,()=>one);B.matches.forEach(m=>{const r=res[m.id];if(r.ready&&!saved[m.id]){const w=seeds.indexOf(r.t[0])<seeds.indexOf(r.t[1])?0:1;saved[m.id]={s:[{p:w===0?[50,20]:[20,50]}],x:r.t.slice()};}});}
 const res=E.resolveBracket(B.matches,seeds,saved,()=>one);const pl=E.bracketPlaces(B.matches,res,seeds);
 assert.strictEqual(pl['s0'],1);if(N>=2)assert.strictEqual(pl['s1'],2,'N'+N+' runnerup '+JSON.stringify(pl));
 assert.strictEqual(Object.keys(pl).length,N,'all placed '+N);
 if(th&&N>=4){assert.strictEqual(pl['s2'],3);assert.strictEqual(pl['s3'],4);}
}}
console.log(E.buildBracket(5,true).matches.map(m=>m.id+' '+m.title+' '+JSON.stringify(m.src)).join('\n'));
console.log('ALL OK');
// 時間切れ
e=E.evalMatch({t:['a','b'],s:[{p:[50,30],z:1}]},bo2,false);assert(e.done&&e.win===0);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[10,50],z:1}]},bo2,false);assert(e.done&&e.win===1);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[30,50],z:1}]},bo2,false);assert(e.done&&e.draw);
e=E.evalMatch({t:['a','b'],s:[{p:[50,30]},{p:[30,50],z:1}]},bo2,true);assert(!e.done&&e.needPick);
console.log('CUT OK');
