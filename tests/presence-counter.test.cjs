const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
test('Online visitor count excludes bans and expired sessions and counts repeated tabs once',()=>{
 const ast=ts.createSourceFile('presence.js',fs.readFileSync('presence.js','utf8'),ts.ScriptTarget.Latest,true);let fn;function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text==='countPresenceVisitors')fn=n.getText(ast);ts.forEachChild(n,visit);}visit(ast);
 const c={Set,Number};vm.createContext(c);vm.runInContext(fn,c);const now=100000;
 assert.equal(c.countPresenceVisitors([{deviceId:'one',lastSeen:99000},{deviceId:'one',lastSeen:98000},{deviceId:'two',lastSeen:97000},{deviceId:'old',lastSeen:1},{deviceId:'banned',lastSeen:99000,isBanned:true},{deviceId:'offline',lastSeen:99000,online:false}],now),2);
 assert.equal(c.countPresenceVisitors([],now),0);
});
