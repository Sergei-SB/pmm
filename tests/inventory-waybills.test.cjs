const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
test('Every equipment category resolves only its own report waybill even when ids and serials repeat',()=>{
 const src=ts.createSourceFile('g.js',fs.readFileSync(require('node:path').join(__dirname,'../generators.js'),'utf8'),ts.ScriptTarget.Latest,true);
 const categories=['Генератор','Webasto','Теплова пушка','Бензопила','Помпа'];
 const context={Map,Set,String,equipmentFullMonth:p=>p,equipmentReportPeriod:()=> 'nov',getSavedEquipmentPeriodsList:()=>['nov'],equipmentHoursMonth:()=>({month:'2026-11'}),getEquipmentReportItems:()=>categories.map((category,i)=>({category,uniqueId:category+'_1',serialNumber:'SAME',waybillNumber:String(50+i)}))};
 vm.createContext(context);vm.runInContext(src.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='generatorReportWaybills').getText(src),context);
 for(const [i,category]of categories.entries())assert.equal(context.generatorReportWaybills(category,[{id:1,serialNumber:'SAME'}]).get(category+'_1'),String(50+i));
});
