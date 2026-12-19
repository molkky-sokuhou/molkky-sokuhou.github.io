// 12/19 の実際の順位・メンバー（参加者画面から）。試合の点数は仮（合計点に合わせて生成）
const TEAMS=[
 ['D','kenji・はじめ',755],['G','マルック・アリエス',751],['B','ナオキックス・ランコム・るい',736],['H','Yosi・ねこ',721],
 ['E','カリヤス・やきとり・ナギ',700],['F','つーじー・おとん・ラオウ',693],['A','えだまめ・アンリ・ササキ',670],['K','てつ・コトリン・パール',670],
 ['J','モモ・アンノリ・まや',668],['C','かおりん・GOD',654],['I','ゆきちゃん・りんごちゃん・ぽんすけ・ヒナタ',503],['L','リクくん・りくママ・ヨシ・ミヤ',436]
].map(([name,m,total],i)=>({name,members:m.split('・'),total,no:name.charCodeAt(0)-64}));
function rng(seed){return()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff;}}
function makeMatches(){
  const nos=TEAMS.map(t=>t.no).sort((a,b)=>a-b); // 1..12
  for(let seed=1;seed<5000;seed++){
    const r=rng(seed), arr=nos.slice(), rounds=[];
    for(let k=0;k<8;k++){ const ms=[]; for(let i=0;i<6;i++) ms.push([arr[i],arr[11-i]]); rounds.push(ms); arr.splice(1,0,arr.pop()); }
    // 1R に A-B を入れる（例の 98 対 85）
    const strength=Object.fromEntries(TEAMS.map(t=>[t.no,t.total]));
    const sets={}, won={}; nos.forEach(n=>{won[n]=0;sets[n]=[];});
    const ms=[];
    rounds.forEach((list,ri)=>list.forEach(([a,b])=>{
      const m={r:ri+1,a,b,s:[]};
      for(let s=0;s<2;s++){const pa=strength[a]**6/(strength[a]**6+strength[b]**6); const w=r()<pa?a:b; m.s.push(w); won[w]++;}
      ms.push(m);
    }));
    let ok=true; const lose={};
    for(const t of TEAMS){const W=won[t.no], L=16-W, rest=t.total-50*W; if(rest<L*8||rest>L*46){ok=false;break;} lose[t.no]={L,rest};}
    if(!ok) continue;
    // 負けたセットの点を配る
    const give={}; for(const t of TEAMS){const {L,rest}=lose[t.no]; const v=[]; let left=rest; for(let i=0;i<L;i++){const remain=L-i; let x=i===L-1?left:Math.round(left/remain+(r()-.5)*16); x=Math.max(Math.max(5,left-46*(remain-1)),Math.min(46,Math.min(left-5*(remain-1),x))); v.push(x); left-=x;} if(left!==0||v.some(x=>x<0||x>49)){ok=false;break;} give[t.no]=v;}
    if(!ok) continue;
    for(const m of ms){m.ta=0;m.tb=0;for(const w of m.s){ if(w===m.a){m.ta+=50;m.tb+=give[m.b].pop();} else {m.tb+=50;m.ta+=give[m.a].pop();} }}
    return ms;
  }
}
const MATCHES=makeMatches();
// 順位・試合数・首位差
TEAMS.forEach(t=>{t.played=8;});
const sorted=TEAMS.slice().sort((a,b)=>b.total-a.total);
sorted.forEach((t,i)=>{t.rank=i&&sorted[i-1].total===t.total?sorted[i-1].rank:i+1;});
const EV={date:'2026-12-19',standings:sorted,matches:MATCHES};
