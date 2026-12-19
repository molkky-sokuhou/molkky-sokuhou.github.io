// Firestore emulator only. Start with generated Firestore rules and a demo project.
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync(__dirname+'/../src/view.html','utf8');
const between=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)));
const code=between('function mk_num(', 'function mk_normDate(')+between('function scoreSnapshot(','function applyDoc(')+between('function scoreWrites(','async function commitScore(');
const {scoreWrites,scoreSnapshot,readPublic}=Function('BOX','PUB',code+';return {scoreWrites,scoreSnapshot,readPublic}')('proto','public/tsukiichi_proto');
const root='projects/demo-tsukiichi/databases/(default)/documents';
const url='http://127.0.0.1:8787/v1/'+root;
const event='staff/proto/events/e1',pub='public/tsukiichi_proto';
const encode=v=>v===null?{nullValue:null}:typeof v==='string'?{stringValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{mapValue:{fields:fields(v)}};
const fields=v=>Object.fromEntries(Object.entries(v).map(([k,x])=>[k,encode(x)]));
async function commit(writes,owner=false,ok=true){
 const res=await fetch(url+':commit',{method:'POST',headers:{'Content-Type':'application/json',...(owner?{Authorization:'Bearer owner'}:{})},body:JSON.stringify({writes}).replaceAll('projects/tsukiichi-molkky/','projects/demo-tsukiichi/')});
 if(res.ok!==ok)throw Error(await res.text());
}
async function seed(path,obj){await commit([{update:{name:root+'/'+path,fields:fields(obj)}}],true);}
async function read(){return scoreSnapshot(readPublic((await (await fetch(url+'/'+pub)).json()).fields)).state;}
(async()=>{
 const game={id:'m1_1_1_test',a:1,b:2,base:'',totalA:'',totalB:''},teams=[{no:1},{no:2}];
 const init={directScore:true,matches:[game],teams,standings:teams};
 await seed('staff/proto',{currentEvent:'e1'});
 const ev={status:'open',shown:true,reportOpen:true,rev:'init',mt:{[game.id]:{a:1,b:2,ta:null,tb:null,c:1,r:1,k:1}}};
 await seed(event,ev);
 await seed(pub,{body:JSON.stringify({state:init}),seq:1,rev:'init',box:'proto',event:'e1'});
 const writes=()=>scoreWrites('e1',game,100,0);
 await commit(writes());
 const first=await read();
 assert.equal(first.standings[0].total,100);
 await commit(writes(),false,false);
 const next=()=>scoreWrites('e1',first.matches[0],42,94);
 await commit(next().slice(0,2),false,false);
 await commit(next().slice(1),false,false);
 await commit(scoreWrites('e1',first.matches[0],101,94),false,false);
 const bad=next();bad[0].update.fields.status=encode('closed');bad[0].updateMask.fieldPaths.push('status');
 await commit(bad,false,false);
 await commit(next());
 const result=await read();
 assert.equal(result.standings[0].no,2);
 assert.equal(result.standings[0].total,94);
 assert.equal(result.standings[1].total,42);
 assert.equal(result.standings[1].played,1);
 console.log('OK: 100-0, stale/partial/invalid writes denied, 42-94 correction, rankings reversed');
})();
