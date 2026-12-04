const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function fixture(){
 const data=new Map(),c={window:null,Intl,URLSearchParams,carsData:[{id:1,subdivision:'НРК',fuelType:'ДП'},{id:2,subdivision:'НРК',fuelType:'ДП'}],
  localStorage:{getItem:k=>data.get(k)||null},vehicleCardSharing:{storageKey:(id,p)=>`role_user_${p}_${id}`},
  normalizeSubdivision:s=>String(s).trim(),shouldHideItemInReport:()=>false,
  calculateEquipmentSubdivisionTotals:()=>({dpFuel:0,abFuel:80,adblue:0,oilMap:{},washerMap:{}}),
  evaluateExpression:s=>String(s||'').split('+').reduce((sum,n)=>sum+(Number(n.replace(',','.'))||0),0),
  parseFluidEntries:()=>({}),mergeFluidMaps:(a,b)=>Object.assign(a,b)};
 c.window=c;vm.createContext(c);
 const ast=ts.createSourceFile('report.js',fs.readFileSync(path.join(__dirname,'../report.js'),'utf8'),ts.ScriptTarget.Latest,true);
 for(const name of ['readSubdivisionVehicleReceipts','calculateSubStatsDetailed','subdivisionItemReceipt','subdivisionReceiptItemHtml'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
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

test('Individual receipt badges use the selected period and link stable car ids or aggregate-month pages',()=>{
 const {c,data}=fixture(),p='01.12-10.12';
 c.equipmentReportEscape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
 c.subdivisionFuelLabel=v=>v;c.equipmentFullMonth=()=> '01.12-31.12';c.equipmentHoursMonth=()=>({month:'2026-12'});
 c.isFullEquipmentMonth=period=>period==='01.12-31.12';
 c.readEquipmentReportData=()=>({gen_1:{p1Fuel:'60+20',p2Fuel:'100',p3Fuel:'30'},gen_2:{p1Fuel:'999',_excluded:true}});
 data.set('report_data_'+p,JSON.stringify({1:{refuelFuel:'150+50'}}));
 const car={id:1,plate:'TI 659 G',model:'MAN',subdivision:'РМТЗ',fuelType:'ДП'};
 assert.equal(c.subdivisionItemReceipt(car,'car',p),200);
 const carHtml=c.subdivisionReceiptItemHtml(car,'car',p);
 assert.match(carHtml,/data-sub-receipt-car="1"/);assert.match(carHtml,/data-receipt-period="01.12-10.12"/);assert.match(carHtml,/200,00 л/);
 const eq={uniqueId:'gen_1',category:'Генератор',model:'GEN',serialNumber:'SER-1',waybillNumber:'9'};
 assert.equal(c.subdivisionItemReceipt(eq,'equipment',p),80);
 assert.equal(c.subdivisionItemReceipt(eq,'equipment','11.12-20.12'),100);
 assert.equal(c.subdivisionItemReceipt(eq,'equipment','01.12-31.12'),210);
 assert.equal(c.subdivisionItemReceipt({uniqueId:'gen_2'},'equipment',p),0);
 const eqHtml=c.subdivisionReceiptItemHtml(eq,'equipment',p);
 assert.match(eqHtml,/#aggregate-work-sheet\?id=gen_1&amp;month=2026-12/);assert.match(eqHtml,/80,00 л/);assert.match(eqHtml,/№ Д\/Л 9/);
});
test('Explicit report receipts and zero remain authoritative and legacy cards work without role sharing',()=>{
 const {c,data}=fixture(),p='01.12-10.12';data.set(`role_user_${p}_1`,JSON.stringify({topFields:{fuelReceived:'200'}}));
 assert.equal(c.readSubdivisionVehicleReceipts(1,p,{refuelFuel:'30'}).refuelFuel,'30');
 assert.equal(c.readSubdivisionVehicleReceipts(1,p,{refuelFuel:0}).refuelFuel,0);
 delete c.vehicleCardSharing;data.set(`isolated_car_routes_${p}_1`,JSON.stringify({topFields:{fuelReceived:'75'}}));
 assert.equal(c.readSubdivisionVehicleReceipts(1,p,null).refuelFuel,'75');
});
