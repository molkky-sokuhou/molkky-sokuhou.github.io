const C=require('./load')();const assert=require('assert');
const {OPS,ENG,BK}=C;
const names=n=>[...Array(n)].map((_,i)=>'人'+i);
const strip=d=>{const o={};for(const k in d)if(k[0]!=='_')o[k]=d[k];noNest(o);return o;};
function noNest(v,a){if(Array.isArray(v)){assert(!a,'配列の中の配列');v.forEach(x=>noNest(x,true));}else if(v&&typeof v==='object')Object.values(v).forEach(x=>noNest(x,false));}
const op=(d,k,...a)=>strip(OPS[k](d,...a));
function setsFor(m,w){const k=m.k,f=m.f,mk=(a,b)=>{const p=[];for(let j=0;j<k;j++)p.push(j===w?a:Math.floor(Math.random()*b));return {p};};
 if(f.k==='n100')return [mk(50,49),mk(100,99)];if(f.k==='sum')return [mk(50,49),mk(50,49)];
 const n=f.k==='one'?1:f.k==='two'?2:f.n;return [...Array(n)].map(()=>mk(50,49));}
function play(d,lim=1e9,st){let c=0;for(let it=0;it<30;it++){const D=C.derive(d);let any=false;for(const m of D.all){if(c>=lim)return d;if(m.ev.done||!m.ready||(st&&m.st!==st))continue;
  d=op(d,'setResult',m.id,{ev:d.ev,op:'u'+ENG.rid(8),s:setsFor(m,Math.floor(Math.random()*m.k)),x:m.st===2?m.t.slice():null,fk:C.formKey(m.f)},m.v||'',false);any=true;c++;}if(!any)break;}return d;}
const cfgOf=(o)=>{const c=C.defCfg();return C.fixCfg(Object.assign(c,o,{lg:Object.assign(c.lg,o.lg||{}),ko:Object.assign(c.ko,o.ko||{})}));};
function begin(n,o,fixed){let d=strip(OPS.newDay(null));d=op(d,'addPeople',names(n));const c=cfgOf(o);if(c.unit>1)d=op(d,'makeTeams',c.unit,fixed,0,true);if(OPS.checkStart(d,c))return null;return op(d,'start',c);}
function okSlots(d,msg){ // 同じ回に同じチーム・同じコートが重ならない
  const by={};Object.values(d.m).filter(m=>!m.off).forEach(m=>(by[m.n]=by[m.n]||[]).push(m));
  for(const n in by){const cs=by[n].map(m=>m.c);assert.strictEqual(new Set(cs).size,cs.length,msg+' コート重なり');const t=by[n].flatMap(m=>m.t||[]);assert.strictEqual(new Set(t).size,t.length,msg+' チーム重なり 第'+n);}}
const forms=[{k:'one'},{k:'two'},{k:'bo',n:2},{k:'bo',n:3},{k:'sum'},{k:'n100'}];
const lgs=[['rr',{}],['rr',{times:2}],['grp',{groups:2}],['grp',{groups:3}],['rnd',{rounds:4,size:2}],['rnd',{rounds:3,size:3}],['ko',{}]];
const kos=[{k:'none'},{k:'later'},{k:'all'},{k:'top',n:[4,0,0]},{k:'top',n:[2,0,0]},{k:'two',n:[4,0,0]},{k:'two',n:[2,2,0]},{k:'three',n:[2,2,0],third:true}];
let count=0,skip=0;
for(const [fmt,lg] of lgs)for(const ko of (fmt==='ko'?[{third:true},{}]:kos))for(const f of forms)for(const unit of [1,2,3])for(const n of [5,9,14]){
  let d=begin(n,{fmt,lg,ko,unit,f1:f,f2:[f,{k:'one'},{k:'one'}],ff:{k:'bo',n:2},courts:4});if(!d){skip++;continue;}
  const tag=[fmt,JSON.stringify(lg),JSON.stringify(ko),f.k,unit,n].join(' ');okSlots(d,tag);
  d=play(d);let D=C.derive(d);
  if(C.hasLeague(D.cfg)&&C.hasKo(D.cfg)){assert(D.lgDone,tag);const q=C.qualifiers(D);d=op(d,'advance',null,JSON.stringify(q.lists));okSlots(d,tag);d=play(d);D=C.derive(d);}
  assert(D.allDone,'終わらない '+tag);
  d=op(d,'finish');const T=D.tord.length;assert.strictEqual(d.final.length,T,tag);assert(d.final.every(x=>x.place>=1&&x.place<=T),tag+JSON.stringify(d.final));
  assert.strictEqual(d.final.filter(x=>x.place===1).length>=1,true);
  if(unit>1){const s=Object.values(d.teams).map(t=>t.pids.length);assert(Math.max(...s)-Math.min(...s)<=1,tag);}
  const S=C.summarize(d);noNest(S);assert.strictEqual(Object.keys(S.ps).length,n,tag);count++;}
console.log('通し',count,'（人数が足りず始められない組み合わせ',skip,'）');

// 試合の形
const ev=(f,s,ko,pk,k=2)=>ENG.evalMatch({t:['a','b','c'].slice(0,k),s,pk},f,ko,k);
assert.strictEqual(ev({k:'sum'},[{p:[50,30]},{p:[20,50]}]).win,1);assert(ev({k:'sum'},[{p:[50,30]},{p:[30,50]}]).draw);assert(ev({k:'sum'},[{p:[50,30]},{p:[30,50]}],true).needPick);
assert.strictEqual(ev({k:'sum'},[{p:[50,30]},{p:[30,50]}],true,1).win,1);assert(!ev({k:'sum'},[{p:[50,30]}]).done);assert.strictEqual(ev({k:'sum'},[{p:[20,30],z:1}]).win,1);
assert(ev({k:'sum'},[{p:[30,30]},{p:[20,50]}]).done);
const n1={k:'n100',r:'pts'};assert.strictEqual(ev(n1,[{p:[50,30]},{p:[88,100]}]).win,1);assert.strictEqual(ev(n1,[{p:[50,30]},{p:[70,90]}]).win,1);
assert.strictEqual(ev({k:'n100',r:'s50'},[{p:[50,30]},{p:[70,90]}]).win,0);assert(ev({k:'n100',r:'draw'},[{p:[50,30]},{p:[70,90]}]).draw);assert(ev({k:'n100',r:'draw'},[{p:[50,30]},{p:[70,90]}],true).needPick);
assert.strictEqual(ev(n1,[{p:[50,30]},{p:[88,100]}]).pts[1],100);assert.strictEqual(ev({k:'sum'},[{w:1}]).win,1);
assert.deepStrictEqual([...ev(n1,[{p:[50,30,10]},{p:[70,90,100]}],false,undefined,3).place],[3,2,1]);
console.log('試合の形 ok');

// 組：決めた組＋残りランダム、前と同じ組を避ける
{let d=strip(OPS.newDay(null));d=op(d,'addPeople',names(12));const id=i=>d.people[i].id;
 const has=(d,a,b)=>Object.values(d.teams).some(t=>t.pids.includes(a)&&t.pids.includes(b));
 for(let i=0;i<30;i++){let e=op(d,'makeTeams',2,[[id(0),id(1)]],0,true);assert(has(e,id(0),id(1)));e=op(d,'makeTeams',3,[[id(0),id(1)],[id(5)]],0,true);assert(has(e,id(0),id(1)));assert(Object.values(e.teams).every(t=>t.pids.length===3));}
 assert.throws(()=>OPS.makeTeams(d,2,[[id(0)],[id(1)],[id(2)]],2),/チーム数/);
 let g=op(op(d,'makeTeams',2,[],0,true),'start',cfgOf({unit:2}));g=op(op(play(g),'finish'),'nextGame');
 const old=g.past[0].tm;for(let i=0;i<20;i++){const e=op(g,'makeTeams',2,[],0,true);old.forEach(s=>{const[a,b]=s.split(',');assert(!has(e,a,b),'前と同じ組');});}
 assert.strictEqual(C.lastTeams(g,2).length,6);assert.strictEqual(C.dayTotals(g).length,12);assert.strictEqual(g.people.length,12);
 // 休みの人は組に入らない
 let h=op(g,'setOff',g.people[3].id,true);h=op(h,'makeTeams',2,[],0,true);assert(!Object.values(h.teams).some(t=>t.pids.includes(g.people[3].id)));
 assert.throws(()=>OPS.removePerson(g,g.people[0].id),/休み/);console.log('組 ok');}

// 途中変更
const some=(a)=>a[Math.floor(Math.random()*a.length)];
for(let i=0;i<400;i++){
  const [fmt,lg]=some(lgs.slice(0,6)),unit=some([1,2,3]),n=some([8,11,16]);let d=begin(n,{fmt,lg,unit,f1:{k:'bo',n:2},courts:some([2,3,5])});if(!d)continue;
  d=play(d,some([0,1,3,6]));const tag=fmt+unit+'/'+n;
  for(let s=0;s<5;s++){
    const before=Object.entries(d.m).filter(([,m])=>m.s.length).map(([id,m])=>id+JSON.stringify(m.s)),a=some(['form','court','leave','join','play']);
    const D0=C.derive(d),wins=JSON.stringify(D0.lg.filter(m=>m.ev.done).map(m=>[m.id,m.ev.win]).sort());
    if(a==='form')d=op(d,'changeMatch',Object.assign({},D0.cfg,{f1:some(forms)}));
    if(a==='court')d=op(d,'changeCourts',some([1,2,4,6]));
    if(a==='leave'){const p=some(d.people.filter(p=>!p.off));const live=D0.tord.filter(t=>!d.teams[t].out).length;if(live>3)d=op(d,'leave',p.id);}
    if(a==='join'){d=op(d,'addPeople',['途中'+i+'_'+s]);const p=d.people[d.people.length-1];d=op(d,'join',[p.id],unit>1&&Math.random()<.5?D0.tord.find(t=>!d.teams[t].out):null);}
    const D=C.derive(d);
    if(a!=='play'){for(const b of before){const id=b.match(/^m\d+/)[0];assert.strictEqual(id+JSON.stringify(d.m[id].s),b,'結果が消えた '+tag+a);}
      assert.strictEqual(JSON.stringify(D.lg.filter(m=>m.ev.done).map(m=>[m.id,m.ev.win]).sort()),wins,'勝ちが変わった '+a);}
    okSlots(d,tag+' '+a);
    D.lg.filter(m=>!m.ev.done).forEach(m=>assert(m.t.every(t=>!d.teams[t].out),'帰ったチームの試合'));
    d=play(d,some([0,2,4]));
  }
  let D=C.derive(d);
  if(Math.random()<.5&&!D.lgDone&&D.lg.some(m=>m.ev.done)){const mode=OPS.evenRound(d)>0?some(['even','all']):'all';d=op(d,'cutLeague',mode,C.resSig(d,1));if(Math.random()<.3){d=op(d,'uncut');d=play(d);}}else d=play(d);
  D=C.derive(d);assert(D.lgDone,'予選が終わらない '+tag);
  if(fmt==='rr'&&d.st.cut===undefined){const act=D.tord.filter(t=>!d.teams[t].out),tm=lg.times||1;for(let x=0;x<act.length;x++)for(let y=x+1;y<act.length;y++)assert.strictEqual(D.lg.filter(m=>m.t.includes(act[x])&&m.t.includes(act[y])).length,tm,'総当たりの抜け');}
  const live=D.tord.filter(t=>!d.teams[t].out).length,W=Object.assign({},D.cfg,{ko:some([{k:'all',n:[0,0,0]},{k:'two',n:[2,0,0]},{k:'top',n:[2,0,0]}]),f2:[{k:'n100'},{k:'one'},{k:'one'}]});
  if(!C.koProblem(C.fixCfg(W),live)){d=op(d,'advance',W);okSlots(d,tag+' 本戦');d=play(d,1);const alive=C.derive(d);const team=some(alive.tord.filter(t=>!d.teams[t].out));if(d.teams[team].pids.length===1&&live>2)d=op(d,'leave',d.teams[team].pids[0]);d=op(d,'changeCourts',some([1,3]));okSlots(d,tag+' 本戦コート');d=play(d);D=C.derive(d);assert(D.koDone,'本戦が終わらない '+tag);}
  d=op(d,'finish');assert.strictEqual(d.final.length,d.tord.length);assert(d.final.every(x=>x.place),'順位なし');d=op(d,'nextGame');assert(d.past.length===1);
}
console.log('途中変更 400通り ok');

// 送信
{let d=begin(4,{unit:1});const id=Object.keys(d.m)[0],fk='one',t=d.m[id].t;const it={ev:d.ev,op:'p1',id,base:'',s:[{p:[50,3]}],fk,t};
 assert.strictEqual(BK.judgeSubmit(d,it),'ok');d.m[id]=BK.newMatch(d.m[id],it,'p',1);
 assert.strictEqual(BK.judgeSubmit(d,Object.assign({},it,{op:'p2'})),'same');
 assert.throws(()=>BK.judgeSubmit(d,Object.assign({},it,{op:'p3',s:[{p:[3,50]}]})),/先に/);
 const id2=Object.keys(d.m)[1],i2=Object.assign({},it,{id:id2,t:d.m[id2].t});const e=op(d,'changeMatch',Object.assign({},d.cfg,{f1:{k:'bo',n:2}}));
 assert.throws(()=>BK.judgeSubmit(e,i2),/形を変え/);assert.strictEqual(BK.judgeSubmit(e,Object.assign({},it,{op:'p4',base:'p1',s:[{p:[3,50]}]})),'ok');
 const c=op(d,'cutLeague','all',C.resSig(d,1));assert.throws(()=>BK.judgeSubmit(c,i2),/もうありません/);
 assert.throws(()=>OPS.cutLeague(d,'all','x'),/新しい結果/);console.log('送信 ok');}

// 勝率と最低試合数
{let d=begin(6,{unit:1,fmt:'rr',keys:['wr'],minG:3});const T=C.derive(d).tord,win=(a,b)=>{const D=C.derive(d),m=D.lg.find(m=>m.t.includes(a)&&m.t.includes(b)),i=m.t.indexOf(a);d=op(d,'setResult',m.id,{ev:d.ev,op:'u'+ENG.rid(8),s:[{p:i?[3,50]:[50,3]}],fk:'one'},m.v||'',false);};
 // T0 3勝0敗、T1 3勝2敗、T2 2勝1敗、T3 1試合1勝、T4・T5 は負け
 win(T[0],T[1]);win(T[0],T[4]);win(T[0],T[5]);win(T[1],T[4]);win(T[1],T[5]);win(T[1],T[3]);win(T[2],T[1]);win(T[2],T[4]);win(T[5],T[2]);
 d=op(d,'cutLeague','all',C.resSig(d,1));let s=C.derive(d).stand[0];
 assert.strictEqual(JSON.stringify(s.map(r=>[T.indexOf(r.id),r.rank]).slice(0,3)),'[[0,1],[2,2],[1,3]]'); // 勝率 100%・66.7%・60%（勝ち数なら T1 が2位）
 const x=s.find(r=>r.id===T[3]);assert.strictEqual(x.rank,null);assert.strictEqual(x.few,2);assert.strictEqual(s[5].id,T[3]);
 const f=op(d,'finish');assert.strictEqual(f.final.find(y=>y.id===T[3]).place,null);assert.strictEqual(f.final.filter(y=>y.place===1).length,1);assert.strictEqual(C.summarize(f).ps[f.teams[T[3]].pids[0]].pl,0);
 const e=op(d,'changeRules',Object.assign({},d.cfg,{minG:0}));assert(C.derive(e).stand[0].every(r=>r.rank));
 const q=op(op(d,'changeRules',Object.assign({},d.cfg,{minG:3})),'advance',C.fixCfg(Object.assign({},d.cfg,{ko:{k:'top',n:[4,0,0]}})));assert(!q.br[0].seeds.includes(T[3]));
 const r=op(q,'changeRules',Object.assign({},q.cfg,{minG:1}));assert.strictEqual(r.br.length,0); // 順位が変わるので本戦は出し直し
 assert.throws(()=>OPS.start(op(OPS.newDay(null),'addPeople',names(4)),cfgOf({unit:1,minG:4})),/最低/);
 assert.strictEqual(C.pct(2/3),'66.7%');assert.strictEqual(C.pct(.75),'75%');
 for(let n=4;n<17;n++)for(const [fmt,lg] of lgs.slice(0,6)){const g=begin(n,{unit:1,fmt,lg});if(!g)continue;const D=C.derive(g),cnt=D.tord.map(t=>D.lg.filter(m=>m.t.includes(t)).length),e=C.gamesEach(D.cfg,n);assert(Math.min(...cnt)>=e.min&&Math.max(...cnt)<=e.max,fmt+JSON.stringify(lg)+n+' '+JSON.stringify(e)+cnt);}
 console.log('勝率・最低試合数 ok');}
