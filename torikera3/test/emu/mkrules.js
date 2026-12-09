/* 運営画面が公開するルール（core.js の RULES。持ち主は owner@example.com）を firestore.rules に書き出す */
const fs = require('fs'), vm = require('vm'), S = __dirname + '/../../src/';
const core = fs.readFileSync(S + 'core.js', 'utf8'); const end = core.indexOf('`;', core.indexOf('const RULES = `')) + 2;
const ctx = { location: { search: '' }, window: {}, URLSearchParams, document: {}, navigator: {}, localStorage: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(S + 'dayrules.js', 'utf8') + '\n' + core.slice(0, end) + '\nthis.R = RULES;', ctx);
fs.writeFileSync(__dirname + '/firestore.rules', ctx.R.replace('__OWNER__', 'owner@example.com'));
console.log('rules', ctx.R.length, (ctx.R.match(/__OWNER__/g) || []).length);
