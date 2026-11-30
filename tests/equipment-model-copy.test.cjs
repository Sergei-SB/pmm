const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),ts=require('typescript');
const root=path.join(__dirname,'..');
function fixture(){const c={document:{querySelector:()=>null},applyEquipmentFuelLimits(){},updateEquipmentFuelLimitCells(){},URL};vm.createContext(c);
 for(const [file,names] of [['equipment_limits.js',['syncEquipmentModelFields','equipmentOrderActCell']],['generators.js',['generatorOrderActUrl']]]){
  const ast=ts.createSourceFile(file,fs.readFileSync(path.join(root,file),'utf8'),ts.ScriptTarget.Latest,true);
  for(const name of names)vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 }return c;}
for(const [file,updater,tbody]of [['webasto.js','updateWebastoProp','webasto'],['heaters.js','updateHeatersProp','heaters'],['chainsaws.js','updateChainsawsProp','chainsaws'],['pumps.js','updatePumpsProp','pumps']])test(file+' copies model norms and link while retaining individual fields',()=>{
 const c=fixture(),original={id:1,model:'Heiper - HP',kw:'5',consumption:'0,45',orderAct:'https://example.com/manual',serialNumber:'FIRST',subdivision:'A'},copy={id:2,model:'Heiper - HP',serialNumber:'SECOND',subdivision:'B'},other={id:3,model:'Other',consumption:'9'};
 c.syncEquipmentModelFields([original,copy,other],copy,'model',copy.model,updater,tbody+'-tbody');assert.equal(copy.kw,'5');assert.equal(copy.consumption,'0,45');assert.equal(copy.orderAct,original.orderAct);assert.equal(copy.serialNumber,'SECOND');assert.equal(copy.subdivision,'B');
 c.syncEquipmentModelFields([original,copy,other],original,'consumption','0,6',updater,tbody+'-tbody');assert.equal(copy.consumption,'0,6');assert.equal(other.consumption,'9');
 assert.match(c.equipmentOrderActCell(copy,updater),/href="https:\/\/example.com\/manual"/);
 assert.match(c.equipmentOrderActCell({...copy,orderAct:'Наказ 15'},updater),/ hidden/);
 const source=fs.readFileSync(path.join(root,file),'utf8');assert.ok(source.includes('syncEquipmentModelFields(list, item, prop, val'));assert.ok(source.includes('equipmentOrderActCell(item,'));
});
