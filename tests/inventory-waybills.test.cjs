const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript'),path=require('node:path');
function fixture(){
const src=ts.createSourceFile('g.js',fs.readFileSync(path.join(__dirname,'../generators.js'),'utf8'),ts.ScriptTarget.Latest,true);
const store=new Map();const categories=['Генератор','Webasto','Теплова пушка','Бензопила','Помпа','Бензомолот'];
const c={Map,Set,String,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},equipmentFullMonth:p=>p,equipmentReportPeriod:()=> 'dec',getSavedEquipmentPeriodsList:()=>['dec','nov','oct'],equipmentHoursMonth:p=>({month:{oct:'2026-10',nov:'2026-11',dec:'2026-12'}[p]}),getEquipmentReportItems:p=>p==='oct'?[]:categories.map((category,i)=>({category,uniqueId:category+'_1',serialNumber:'SAME',waybillNumber:String((p==='nov'?50:100)+i)}))};
vm.createContext(c);for(const name of ['inventoryReportPeriods','inventoryReportPeriod','inventoryReportMatch','generatorReportWaybills','inventoryFirstWaybillPeriods'])vm.runInContext(src.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(src),c);return {c,categories,store};
}
test('Each category displays exactly the selected period number, including absence before first appearance',()=>{
 const {c,categories,store}=fixture();for(const [i,category]of categories.entries()){
 const inventory=[{id:1,serialNumber:'SAME'}];const key=category+'_1';
 assert.equal(c.generatorReportWaybills(category,inventory).get(key),String(100+i));
 store.set('equipment_inventory_period','nov');assert.equal(c.generatorReportWaybills(category,inventory).get(key),String(50+i));
 store.set('equipment_inventory_period','oct');assert.equal(c.generatorReportWaybills(category,inventory).has(key),false);
 assert.equal(c.inventoryFirstWaybillPeriods(category,inventory).get(key),'nov');store.delete('equipment_inventory_period');
 }
});
test('Serial fallback is category-specific and refuses ambiguous equipment',()=>{
 const {c}=fixture();const items=[{category:'Webasto',uniqueId:'old',serialNumber:'SAME',waybillNumber:'7'},{category:'Помпа',uniqueId:'pump',serialNumber:'SAME',waybillNumber:'9'}];
 assert.equal(c.inventoryReportMatch(items,'Webasto',{id:1,serialNumber:'SAME'}).waybillNumber,'7');
 items.push({...items[0],uniqueId:'duplicate'});assert.equal(c.inventoryReportMatch(items,'Webasto',{id:1,serialNumber:'SAME'}),null);
});

test('Round numbered-only toggle is reversible and independent for each category',()=>{
 const src=ts.createSourceFile('g.js',fs.readFileSync(path.join(__dirname,'../generators.js'),'utf8'),ts.ScriptTarget.Latest,true),store=new Map(),renders=[];
 const c={String,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},triggerCategoryRerender:category=>renders.push(category)};vm.createContext(c);
 for(const name of ['inventoryNumberedOnly','toggleInventoryNumberedOnly','inventoryNumberedToggle'])vm.runInContext(src.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(src),c);
 for(const category of ['generators','webasto','heaters','chainsaws','pumps','hammers']){assert.equal(c.inventoryNumberedOnly(category),false);c.toggleInventoryNumberedOnly(category);assert.equal(c.inventoryNumberedOnly(category),true);assert.match(c.inventoryNumberedToggle(category),/aria-pressed="true"/);assert.match(c.inventoryNumberedToggle(category),/border-radius:50%/);c.toggleInventoryNumberedOnly(category);assert.equal(c.inventoryNumberedOnly(category),false);}
 assert.equal(renders.length,12);
});

test('Both report collector identity formats resolve every category even with empty and duplicate serials',()=>{
 const {c}=fixture();
 for(const [category,prefix]of [['Генератор','gen'],['Webasto','web'],['Теплова пушка','heat'],['Бензопила','saw'],['Помпа','pump'],['Бензомолот','hammer']]){
  for(const format of [category,prefix]){
   const items=[{category,uniqueId:format+'_24',serialNumber:'-',waybillNumber:'77'},{category,uniqueId:format+'_25',serialNumber:'-',waybillNumber:'78'}];
   assert.equal(c.inventoryReportMatch(items,category,{id:24,serialNumber:'-'}).waybillNumber,'77');
   assert.equal(c.inventoryReportMatch(items,category,{id:25,serialNumber:''}).waybillNumber,'78');
   assert.equal(c.inventoryReportMatch(items,'Another',{id:24,serialNumber:'-'}),null);
  }
 }
});
