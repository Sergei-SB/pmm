const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
function fixture(){
 const reports={'01.11-10.11':{1:{refuelFuel:'50+25',fuelType:'ДП'}},'11.11-20.11':{1:{refuelFuel:'100',fuelType:'ДП'},2:{refuelFuel:'40',fuelType:'АБ'}}};
 const c={Intl,Set,String,Number,JSON,carsData:[{id:1,plate:'A1',model:'CAR',subdivision:'РМТЗ',fuelType:'ДП'},{id:2,plate:'B1',model:'CAR2',subdivision:'РМТЗ',fuelType:'АБ'},{id:3,plate:'OTHER',subdivision:'НРК',fuelType:'ДП'}],normalizeSubdivision:s=>String(s||'').trim(),shouldHideItemInReport:()=>false,localStorage:{getItem:k=>JSON.stringify(reports[k.replace('report_data_','')]||{})},readSubdivisionVehicleReceipts:(id,p,row)=>row||{},evaluateExpression:v=>String(v||0).split('+').reduce((s,n)=>s+Number(n),0),equipmentFullMonth:()=> '01.11-30.11',isFullEquipmentMonth:p=>p==='01.11-30.11',readEquipmentReportData:()=>({gen_1:{p1Fuel:'60',p2Fuel:'100+20'},gen_2:{p1Fuel:999,_excluded:true}}),getEquipmentReportItems:()=>[{uniqueId:'gen_1',category:'Генератор',model:'GEN',serialNumber:'SER',waybillNumber:'14',subdivision:'РМТЗ',fuelType:'ДП'},{uniqueId:'gen_2',subdivision:'РМТЗ',fuelType:'ДП'}]};c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync('deputy_tech_report.js','utf8'),c);return c;
}
test('Receipt details separate cars and aggregates, period and month without mixing fuel or subdivision',()=>{
 const c=fixture(),base={source:'total',fuel:'dpFuel',subdivisions:['РМТЗ'],carPeriods:['01.11-10.11','11.11-20.11'],equipmentPeriod:'01.11-30.11'};
 let rows=c.deputyTechReceiptDetails(base);assert.equal(rows.reduce((sum,r)=>sum+r.amount,0),355);assert.equal(rows.length,3);assert.equal(rows.find(r=>r.kind==='equipment').id,'gen_1');assert.ok(rows.every(r=>r.subdivision==='РМТЗ'));
 rows=c.deputyTechReceiptDetails({...base,source:'eq',equipmentPeriod:'11.11-20.11'});assert.equal(rows.length,1);assert.equal(rows[0].amount,120);
 rows=c.deputyTechReceiptDetails({...base,source:'cars',fuel:'abFuel'});assert.equal(rows.length,1);assert.equal(rows[0].id,2);assert.equal(rows[0].amount,40);
 assert.equal(c.deputyTechReceiptDetails({...base,subdivisions:['ПУСТО']}).length,0);
});
