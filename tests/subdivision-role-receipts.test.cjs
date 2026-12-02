const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function fixture(){
 const data=new Map(),c={window:null,carsData:[{id:1,subdivision:'НРК',fuelType:'ДП'},{id:2,subdivision:'НРК',fuelType:'ДП'}],
  localStorage:{getItem:k=>data.get(k)||null},vehicleCardSharing:{storageKey:(id,p)=>`role_user_${p}_${id}`},
  normalizeSubdivision:s=>String(s).trim(),shouldHideItemInReport:()=>false,
  calculateEquipmentSubdivisionTotals:()=>({dpFuel:0,abFuel:80,adblue:0,oilMap:{},washerMap:{}}),
  evaluateExpression:s=>String(s||'').split('+').reduce((sum,n)=>sum+(Number(n.replace(',','.'))||0),0),
  parseFluidEntries:()=>({}),mergeFluidMaps:(a,b)=>Object.assign(a,b)};
 c.window=c;vm.createContext(c);
 const ast=ts.createSourceFile('report.js',fs.readFileSync(path.join(__dirname,'../report.js'),'utf8'),ts.ScriptTarget.Latest,true);
 for(const name of ['readSubdivisionVehicleReceipts','calculateSubStatsDetailed'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 return {c,data};
}
test('Subdivision totals include role cards when report receipts are empty and exclude other roles and old keys',()=>{
 const {c,data}=fixture(),p='01.12-10.12';
 data.set('report_data_'+p,JSON.stringify({1:{refuelFuel:''}}));
 data.set(`role_user_${p}_1`,JSON.stringify({topFields:{fuelReceived:'200'}}));
 data.set(`role_user_${p}_2`,JSON.stringify({topFields:{fuelReceived:'40+60'}}));
 data.set(`isolated_car_routes_${p}_2`,JSON.stringify({topFields:{fuelReceived:'999'}}));
 data.set(`role_admin_${p}_2`,JSON.stringify({topFields:{fuelReceived:'888'}}));
 const result=c.calculateSubStatsDetailed('НРК',[p]);assert.equal(result.cars.dpFuel,300);assert.equal(result.total.dpFuel,300);assert.equal(result.eq.abFuel,80);
});
test('Explicit report receipts and zero remain authoritative and legacy cards work without role sharing',()=>{
 const {c,data}=fixture(),p='01.12-10.12';data.set(`role_user_${p}_1`,JSON.stringify({topFields:{fuelReceived:'200'}}));
 assert.equal(c.readSubdivisionVehicleReceipts(1,p,{refuelFuel:'30'}).refuelFuel,'30');
 assert.equal(c.readSubdivisionVehicleReceipts(1,p,{refuelFuel:0}).refuelFuel,0);
 delete c.vehicleCardSharing;data.set(`isolated_car_routes_${p}_1`,JSON.stringify({topFields:{fuelReceived:'75'}}));
 assert.equal(c.readSubdivisionVehicleReceipts(1,p,null).refuelFuel,'75');
});
