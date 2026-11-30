const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
function fixture(){
    const nodes={};const c={console,document:{getElementById:id=>nodes[id]||null},localStorage:{getItem:()=>null,setItem(){}}};c.window=c;
    vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../aggregates_calc.js'),'utf8'),c);
    return {c,nodes};
}
test('Editing the upper balance immediately updates daily fuel up to the hours limit', () => {
    const {c, nodes} = fixture();
    c.getSelectedEquipment = () => ({consumption: 1.35});
    c._periodRandomSeeds = {};
    c._isIntegerHours = true;
    c.updateVariantBSummary = () => {};
    for (const [key, value] of Object.entries({days: '7', start: '67', rec: '100', end: '52', spent: ''})) {
        nodes['b-' + key + '-1'] = {value, dataset: {}};
    }
    nodes['calc-max-daily-hours'] = {value: '12'};
    let fuel;
    c.displayCalcResults = (...args) => { fuel = args[5]; };
    c.calculateVariantBRow(1);
    assert.equal(fuel.reduce((sum, value) => sum + Math.round(value * 10), 0), 1134);
    nodes['b-end-1'].value = '60';
    c.calculateVariantBRow(1);
    assert.equal(Math.round(fuel.reduce((sum, value) => sum + value, 0)*100), 10665);
    assert.ok(fuel.every(value => value <= 16.2));
});

test('The four screenshot periods respect the chosen whole or tenth hour mode',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1.35});c._isIntegerHours=true;c._periodRandomSeeds={};c.updateVariantBSummary=()=>{};
 [[7,102.9],[8,114.8],[6,88.3],[9,136]].forEach(([days,spent],i)=>{
  nodes[`b-days-${i+1}`]={value:String(days)};nodes[`b-spent-${i+1}`]={value:String(spent)};
 });nodes['calc-max-daily-hours']={value:'12'};
 let captured;c.displayCalcResults=(...args)=>captured=args;c.triggerRecalc();
 assert.equal(c._isIntegerHours,true);assert.equal(captured[2],30);
 assert.equal(Math.round(captured[5].reduce((a,b)=>a+b,0)*100),44010);
 assert.ok(captured[6].every(Number.isInteger));
 captured[5].forEach((fuel,i)=>assert.ok(Math.abs(fuel-captured[6][i]*1.35)<1e-6));
 assert.ok(captured[6].every(hours=>hours<=12+1e-8));
 c._isIntegerHours=false;c.triggerRecalc();assert.equal(c._isIntegerHours,false);
 assert.ok(captured[6].every(hours=>Math.abs(hours*10-Math.round(hours*10))<1e-6));
 assert.ok(Math.abs(captured[5].reduce((a,b)=>a+b,0)-441.855)<1e-6);
});

test('Integer and decimal schedules calculate fuel from the same hours shown to the user',()=>{
 for(const integer of [true,false]){
  const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:0.45});c._isIntegerHours=integer;
  c._periodRandomSeeds={1:[0.85,1.15,1.15,0.85]};c.updateVariantBSummary=()=>{};
  for(const [key,value] of Object.entries({days:'4',start:'0',rec:'40',end:'31',spent:'9'}))nodes['b-'+key+'-1']={value,dataset:{}};
  nodes['calc-max-daily-hours']={value:'10'};
  let captured;c.displayCalcResults=(...args)=>captured=args;c.triggerRecalc();
  const fuels=captured[5],hours=captured[6];
  for(let i=0;i<hours.length;i++){
   assert.ok(Math.abs(fuels[i]-hours[i]*0.45)<1e-6);
   assert.ok(Math.abs(hours[i]*(integer?1:10)-Math.round(hours[i]*(integer?1:10)))<1e-6);
   for(let j=0;j<i;j++)if(Math.abs(hours[i]-hours[j])<1e-6)assert.equal(fuels[i],fuels[j]);
  }
  assert.equal(Math.round(fuels.reduce((a,b)=>a+b,0)*100),900);
 }
});
test('Calculator uses current inventory norms with decimal commas for each category and distinct IDs',()=>{
    const {c,nodes}=fixture();let current=[];c.getAllEquipmentList=()=>current;
    for(const category of ['Генератор','Webasto','Теплова пушка','Бензопила','Помпа']){
        current=[{id:1,category,model:'SAME',consumption:'0,60',oilNorm10Days:'0,35'},
            {id:2,category,model:'SAME',consumption:'1,25',oilNorm10Days:'1,1'}];
        c._allCalculatedEquipment=current.map(item=>({...item,consumption:'OLD'}));c._selectedAggIndex=1;
        assert.equal(c.getSelectedEquipment().consumption,1.25);assert.equal(c.getSelectedEquipment().oilNorm10Days,1.1);
        current[1].consumption='0,75';assert.equal(c.getSelectedEquipment().consumption,0.75);
        c._selectedAggIndex=0;assert.equal(c.getSelectedEquipment().consumption,0.6);
        nodes['eq-rates-info-box']={innerHTML:''};c.triggerRecalc=()=>{};c.onSelectedEquipmentChange();
        assert.match(nodes['eq-rates-info-box'].innerHTML,/0.6 л\/год/);assert.match(nodes['eq-rates-info-box'].innerHTML,/0.35 л/);
    }
});
test('An absent inventory norm shows an instruction instead of calculating with a fictitious 1 litre per hour',()=>{
    const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:'',oilNorm10Days:'0'});
    nodes['calc-details-box']={textContent:'OLD'};c.triggerRecalc();assert.match(nodes['calc-details-box'].textContent,/Облік обладнання/);
    for(const value of ['', '-', 'bad','-1'])assert.equal(c.aggregateInventoryNumber(value),0);
    assert.equal(c.aggregateInventoryNumber(' 1,25 '),1.25);
});

test('Refreshing inventory preserves the selected physical unit when the list order changes',()=>{
    const {c,nodes}=fixture();nodes['agg-items-list']={};
    c._allCalculatedEquipment=[{id:1,category:'Генератор'},{id:1,category:'Помпа'}];c._selectedAggIndex=1;
    c.getAllEquipmentList=()=>[{id:1,category:'Помпа',consumption:'0,7'},{id:1,category:'Генератор',consumption:'2'}];
    let refreshed=0;c.renderAggDropdownItems=()=>{};c.onSelectedEquipmentChange=()=>refreshed++;
    c.refreshAggregatesEquipmentList();assert.equal(c._selectedAggIndex,0);assert.equal(c.getSelectedEquipment().category,'Помпа');
    assert.equal(c.getSelectedEquipment().consumption,0.7);assert.equal(refreshed,1);
});
