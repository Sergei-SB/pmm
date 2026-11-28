const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');
function extract(file,name){
 const source=ts.createSourceFile(file,fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ts.ScriptTarget.Latest,true);
 let found;function visit(node){
  if(ts.isFunctionDeclaration(node)&&node.name?.text===name)found=node.getText(source);
  if(ts.isBinaryExpression(node)&&node.left.getText(source)==='window.'+name&&!ts.isIdentifier(node.right))found=node.getText(source)+';';
  ts.forEachChild(node,visit);
 }visit(source);assert.ok(found);return found;
}
function fixture(){
 const car={id:1,consumption:10};let saved;
 const c={console,car,carsData:[car],TOWED_VEHICLE_TYPES:{},getActiveReportCar:()=>car,showToastNotification(){},setTimeout(){},
  saveCarsToStorage(){saved=JSON.stringify(c.carsData);},saveCarsModificationsToStorage(){},renderCarsTable(){}};
 c.window=c;vm.createContext(c);
 for(const[file,name]of [['utils.js','parseVehicleConsumption'],['utils.js','executeAddCarWithCategory'],['car_details_view.js','updateCarPropertyFromDetails']])vm.runInContext(extract(file,name),c);
 return {c,car,saved:()=>JSON.parse(saved)};
}
test('Comma and dot retain the full fractional fuel rate, including zero',()=>{
 const {c}=fixture();
 for(const value of ['9,6','9.6','9,625','9.625','0','0,125','10'])assert.equal(c.parseVehicleConsumption(value),Number(value.replace(',','.')));
 for(const value of ['9,','9.','text','9,6,5','-2',''])assert.equal(c.parseVehicleConsumption(value),null);
});
test('Editing saves 9,625 as 9.625 and it survives JSON reload without truncation',()=>{
 const {c,car,saved}=fixture();c.updateCarPropertyFromDetails('consumption','9,625');
 assert.equal(car.consumption,9.625);assert.equal(saved()[0].consumption,9.625);
 c.updateCarPropertyFromDetails('consumption','9,');assert.equal(car.consumption,9.625);
 c.updateCarPropertyFromDetails('consumption','0');assert.equal(saved()[0].consumption,0);
});
test('Adding a vehicle accepts comma-decimal rate without substituting an integer/default',()=>{
 const {c,saved}=fixture();
 c.executeAddCarWithCategory('PASSENGER','легковий','Легкові',{plate:'TEST',model:'TEST',consumption:'6,275'});
 assert.equal(c.carsData.at(-1).consumption,6.275);
 assert.equal(saved().at(-1).consumption,6.275);
});
