const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
const source=ts.createSourceFile('app2.js',fs.readFileSync(require('node:path').join(__dirname,'../app2.js'),'utf8'),ts.ScriptTarget.Latest,true);
const fn=source.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='resolveCardPeriodCarry');
const ctx={evaluateExpression:v=>Number(String(v??'').replace(',','.'))||0};vm.createContext(ctx);vm.runInContext(fn.getText(source),ctx);
const previous={topFields:{fuelStart:'51',fuelReceived:'40',fuelSpent:'48',savedFuelLeft:'43',odo1:'287440',odo2:'287969',adblueStart:'5',adblueReceived:'2',savedAdblueLeft:'6.5'}};
const resolve=(current,prev=previous)=>ctx.resolveCardPeriodCarry(prev,current,'11.11-20.11');
test('New period carries closing fuel, AdBlue and odometer, without old receipts',()=>{
 const t=resolve(null).topFields;
 assert.equal(t.fuelStart,'43');assert.equal(t.savedFuelLeft,'43');assert.equal(t.fuelReceived,'');
 assert.equal(t.adblueStart,'6.5');assert.equal(t.adblueReceived,'');assert.equal(t.odo1,'287969');assert.equal(t.odo2,'287969');
});
test('Repairs the reported empty clone 51 + 40 = 91 to a carried balance of 43',()=>{
 const current={topFields:{...previous.topFields,odo1:'287969',fuelSpent:'0',savedFuelLeft:'91'},rows:[{inputs:['Харків – Київ','8:30','','','','','о/с','287969']}]};
 const t=resolve(current).topFields;
 assert.equal(t.fuelStart,'43');assert.equal(t.fuelReceived,'');assert.equal(t.savedFuelLeft,'43');
 assert.equal(current.topFields.fuelReceived,'40');
});
test('Does not erase independent receipts, explicit balances or recorded driving',()=>{
 const current={topFields:{fuelStart:'10',fuelReceived:'60',odo1:'287969',odo2:'287969'},rows:[]};
 assert.equal(resolve(current).topFields.fuelReceived,'60');assert.equal(resolve(current).topFields.fuelStart,'10');
 const driven={topFields:{...previous.topFields,odo1:'287969',fuelSpent:'0',savedFuelLeft:'91'},rows:[{inputs:['Route','8:30','','','','529']}]};
 assert.equal(resolve(driven).topFields.fuelReceived,'40');
 const clone={topFields:{...previous.topFields,odo1:'287969',fuelSpent:'0',savedFuelLeft:'91',adblueReceived:'3'},rows:[]};
 assert.equal(resolve(clone).topFields.adblueReceived,'3');
});
test('Automatic carry follows corrections but a manually edited opening stays unchanged',()=>{
 const current=resolve(null);current.topFields.fuelReceived='20';
 const corrected={topFields:{...previous.topFields,savedFuelLeft:'40.25'}};
 assert.equal(resolve(current,corrected).topFields.fuelStart,'40.25');
 assert.equal(resolve(current,corrected).topFields.fuelReceived,'20');
 current.topFields.fuelStart='30';assert.equal(resolve(current,corrected).topFields.fuelStart,'30');
 assert.equal(resolve(null,{topFields:{savedFuelLeft:0}}).topFields.fuelStart,0);
});
test('Opening a later period fetches its predecessor from the same role on a fresh device',async()=>{
 const storage=new Map(),requests=[];let redraws=0;
 const c={console,AbortSignal,Map,JSON,Object,Promise,
  localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
  sessionStorage:{getItem:()=>null,setItem(){}},
  document:{createElement:()=>({setAttribute(){},replaceChildren(){},append(){}}),querySelector:()=>null},
  getCurrentAppRole:()=> 'user',getPrevPeriodKey:p=>p==='21.11-30.11'?'11.11-20.11':null,
  loadCarDataForActivePeriod:()=>redraws++,setInterval(){},
  fetch:async(url,options)=>{requests.push(JSON.parse(options.body));return {ok:true,json:async()=>({draft:url.includes('11.11-20.11')?previous:null,version:'1'})};}};
 c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../card_sharing.js'),'utf8'),c);
 c.vehicleCardSharing.read(1,'21.11-30.11');c.vehicleCardSharing.previous(1,'11.11-20.11');
 await new Promise(r=>setImmediate(r));
 assert.equal(JSON.parse(c.vehicleCardSharing.previous(1,'11.11-20.11')).topFields.savedFuelLeft,'43');
 assert.equal(requests.length,2);assert.ok(requests.every(r=>r.action==='read'&&r.viewRole==='user'));assert.equal(redraws,1);
});
