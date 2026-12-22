const C=require('./load')();const assert=require('assert');
const {OPS,ENG}=C;const derive=C.derive,finalPlaces=C.finalPlaces,qualifiers=C.qualifiers;
function play(doc,pick){ // fill all ready matches
  for(let it=0;it<20;it++){const D=derive(doc);let any=false;for(const m of D.all){if(m.ev.done||!m.ready||!m.t.every(Boolean))continue;
   const k=m.k;const sets=[];const need=ENG.maxSets(m.f);const w=pick?pick(m):Math.floor(Math.random()*k);
   const nS=m.f.k==='one'?1:m.f.k==='two'?2:m.f.n;
   for(let i=0;i<nS;i++){const p=[];for(let j=0;j<k;j++)p.push(j===w?50:Math.floor(Math.random()*49));sets.push({p});}
   doc=OPS.setResult(doc,m.id,{ev:doc.ev,op:'u'+ENG.rid(8),s:sets,x:m.st===2?m.t.slice():null},m.v||'',false);any=true;}
   if(!any)break;}
  return doc;}
const fmts=[['rr',{}],['grp',{groups:3}],['rnd',{rounds:4,size:2}],['rnd',{rounds:3,size:3}],['ko',{}],['rr_ko',{}],['grp_ko',{groups:2}],['rnd_ko',{rounds:3,size:3}]];
const forms=[{k:'one'},{k:'two'},{k:'bo',n:2},{k:'bo',n:3}];
let count=0;
for(const [fmt,lg] of fmts)for(const f of forms)for(const unit of [1,3])for(const np of [5,8,13,30]){
  let d=OPS.create(null);
  const cfg=Object.assign(C.defCfg(),{fmt,unit,make:'draw',courts:4,f1:f,f2:f,ko:{adv:4,per:2,third:true}});cfg.lg=Object.assign(cfg.lg,lg);
  d=OPS.saveCfg(d,cfg,{name:'t'});
  d=OPS.addPeople(d,[...Array(np)].map((_,i)=>'人'+i));
  const why=OPS.checkStart(d);
  if(why){continue;}
  d=OPS.start(d);
  d=play(d);
  let D=derive(d);
  if(C.hasKo(D.cfg)&&C.hasLeague(D.cfg)){assert(D.lgDone,'lg done '+fmt);d=OPS.advance(d);d=play(d);D=derive(d);}
  assert(D.all.every(m=>m.ev.done),'all done '+fmt+JSON.stringify(f)+unit+'/'+np);
  d=OPS.finish(d);
  const fp=d.final;const T=D.tord.length;
  assert.strictEqual(fp.length,T,'final count '+fmt);
  assert(fp.every(x=>x.place>=1&&x.place<=T),'places '+fmt+JSON.stringify(fp));
  // team sizes even
  if(unit>1){const s=Object.values(d.teams).map(t=>t.mem.length);assert(Math.max(...s)-Math.min(...s)<=1);}
  count++;
}
console.log('flows ok',count);
// conflict
let d=OPS.create(null);d=OPS.saveCfg(d,Object.assign(C.defCfg(),{unit:1}),{});d=OPS.addPeople(d,['a','b','c','d']);d=OPS.start(d);
const id=Object.keys(d.m)[0];
const it={ev:d.ev,op:'p1',id,base:'',s:[{p:[50,3]}]};
assert.strictEqual(C.BK.judgeSubmit(d,it),'ok');
d.m[id]=C.BK.newMatch(d.m[id],it,'p',1);d.rev='p1';
assert.strictEqual(C.BK.judgeSubmit(d,it),'same');
assert.strictEqual(C.BK.judgeSubmit(d,Object.assign({},it,{op:'p2'})),'same');
assert.throws(()=>C.BK.judgeSubmit(d,Object.assign({},it,{op:'p3',s:[{p:[3,50]}]})),/先に/);
assert.strictEqual(C.BK.judgeSubmit(d,Object.assign({},it,{op:'p4',base:'p1',s:[{p:[3,50]}]})),'ok');
console.log('submit ok');
