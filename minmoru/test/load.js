const fs=require('fs'),vm=require('vm');
module.exports=function(){const ctx={console,Math,Date,JSON,crypto:require('crypto').webcrypto,setTimeout,clearTimeout};vm.createContext(ctx);
for(const f of ['engine.js','backend.js','core.js','ops.js']){let s=fs.readFileSync(__dirname+'/../src/'+f,'utf8').replace("'__VER__'","'test'").replace('__FBCONFIG__','null');s=s.replace(/^if \(typeof module.*$/m,'');vm.runInContext(s+'\n;this.ENG=typeof ENG!=="undefined"?ENG:this.ENG;this.BK=typeof BK!=="undefined"?BK:this.BK;this.OPS=typeof OPS!=="undefined"?OPS:this.OPS;',ctx,{filename:f});}
return ctx;}
