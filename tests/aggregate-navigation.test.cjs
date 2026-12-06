const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
test('Leaving aggregate sheet clears route before saving and disables background reopening',()=>{
 const source=fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8');
 const close=source.slice(source.indexOf('    window.closeAggregateWorkSheet=()=>{'),source.indexOf("    document.addEventListener('click',event=>{",source.indexOf('    window.closeAggregateWorkSheet=()=>{')));
 let saved=0,reopened=0,removed=0;const c={location:{hash:'#aggregate-work-sheet?id=gen_1&month=2026-12',pathname:'/pmm/',search:''},history:{replaceState(){c.location.hash='';}},document:{getElementById(){return {remove(){removed++;}}},body:{classList:{remove(){}}}},style:{remove(){}},previous:{refresh(){reopened++;},persist(){saved++;assert.equal(c.location.hash,'');c.previous.refresh?.();}}};c.window=c;vm.createContext(c);vm.runInContext('let current=previous;'+close,c);c.closeAggregateWorkSheet();c.closeAggregateWorkSheet();assert.equal(saved,1);assert.equal(reopened,0);assert.equal(removed,2);assert.equal(c.location.hash,'');
});
