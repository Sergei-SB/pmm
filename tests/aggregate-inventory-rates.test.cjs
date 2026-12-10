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

test('Fuel rounds daily products and summed totals to hundredths in both hour modes',()=>{
 const {c}=fixture();
 for(const mode of [true,false]){
  for(const [hours,expected]of [[9.5,12.83],[11.1,14.99],[7.9,10.67],[10.5,14.18],[9.7,13.10]]){
   const fuel=c.aggregateFuelForMode(hours,1.35,mode);assert.equal(fuel,expected);
   assert.match(c.formatAggregateDailyFuel(fuel),/^\d+\.\d{2} л$/);
  }
 }
 assert.equal(c.formatAggregateDailyFuel(424.845),'424.85 л');
});

test('Fuel retains the precise product in both hour modes and manual verification',()=>{
 const {c,nodes}=fixture();
 for(const integer of [true,false]){
  assert.equal(c.aggregateFuelForMode(12,1.35,integer),16.2);
  assert.equal(c.aggregateFuelForMode(4,1.35,integer),5.4);
  assert.equal(c.formatAggregateDailyFuel(c.aggregateFuelForMode(4,1.35,integer)),'5.40 л');
  assert.equal(c.aggregateFuelForMode(9,1.35,integer),12.15);
  assert.equal(c.aggregateFuelForMode(8,1.35,integer),10.8);
  assert.equal(c.aggregateFuelForMode(11,1.35,integer),14.85);
  assert.equal(c.formatAggregateDailyFuel(c.aggregateFuelForMode(8,1.35,integer)),'10.80 л');
  assert.equal(c.formatAggregateDailyFuel(12),'12.00 л');
  c._isIntegerHours=integer;c._manualMotoHours={'1_0':12,'1_1':9};c.getSelectedEquipment=()=>({consumption:1.35});
  nodes['b-days-1']={value:'2'};nodes['b-spent-1']={value:'0'};
  for(const id of ['row-fuel-1-0','row-fuel-1-1','agg-daily-total-fuel'])nodes[id]={};
  c.onManualMotoHourChange(1,0,'12');
  assert.equal(nodes['row-fuel-1-0'].textContent,'16.20 л');
  assert.equal(nodes['row-fuel-1-1'].textContent,'12.15 л');
  assert.equal(nodes['agg-daily-total-fuel'].textContent,'28.35 л');
 }
});

test('Daily fuel transfers exactly while the independent upper summary switch controls display only',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:0.3});c._isIntegerHours=true;c._integerFuelSummary=true;
 c._periodRandomSeeds={1:[1,1,1,1]};nodes['calc-max-daily-hours']={value:'12'};
 for(const [key,value]of Object.entries({days:'4',start:'0',rec:'40',end:'27.5',spent:'12.5'}))nodes[`b-${key}-1`]={value,dataset:{}};
 nodes['b-receipt-date-1']={value:'27.11',dataset:{}};
 nodes['b-start-2']={value:'27.5',dataset:{auto:'true'}};
 for(const id of ['sum-b-spent','sum-b-end'])nodes[id]={};
 let captured;c.displayCalcResults=(...args)=>captured=args;c.triggerRecalc();
 const sum=captured[5].reduce((a,b)=>a+b,0);
 assert.ok(Math.abs(sum-12.3)<1e-8);
 assert.equal(nodes['b-spent-1'].value,'12.3');assert.equal(nodes['b-end-1'].value,'27.7');
 assert.equal(nodes['b-start-2'].value,'27.7');assert.equal(nodes['sum-b-spent'].textContent,'12');assert.equal(nodes['sum-b-end'].textContent,'28');
 c._integerFuelSummary=false;c.updateVariantBSummary();
 assert.equal(nodes['sum-b-spent'].textContent,'12.3');assert.equal(nodes['sum-b-end'].textContent,'27.7');
 assert.equal(nodes['b-spent-1'].value,'12.3');assert.equal(nodes['b-end-1'].value,'27.7');
 c._integerFuelSummary=true;c.updateVariantBSummary();
 assert.equal(nodes['sum-b-spent'].textContent,'12');assert.equal(nodes['sum-b-end'].textContent,'28');
 assert.equal(c._isIntegerHours,true);
 c.triggerRecalc();assert.equal(nodes['b-spent-1'].value,'12.3');
 c._isVerificationMode=true;c._manualMotoHours={'1_0':10,'1_1':10,'1_2':10,'1_3':10};
 c.onManualMotoHourChange(1,0,'11');assert.equal(nodes['b-spent-1'].value,'12.3');
});

test('Transferring multiple periods preserves receipts and carries recalculated balances forward',()=>{
 const {c,nodes}=fixture();
 for(const [row,start,rec,end]of [[1,'0','40','27.5'],[2,'27.5','10','20']]){
  nodes[`b-start-${row}`]={value:start,dataset:{auto:row===2?'true':'false'}};
  nodes[`b-rec-${row}`]={value:rec};nodes[`b-end-${row}`]={value:end};nodes[`b-spent-${row}`]={value:''};
 }
 c.syncAggregateFuelToBalance({1:12.3,2:17.55});
 assert.equal(nodes['b-start-2'].value,'27.7');assert.equal(nodes['b-end-2'].value,'20.15');
 assert.equal(nodes['b-rec-1'].value,'40');assert.equal(nodes['b-rec-2'].value,'10');
});

test('Typing, clearing and entering a decimal closing balance never overwrites the focused input',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:0.3});c._isIntegerHours=true;
 nodes['calc-max-daily-hours']={value:'12'};
 for(const [key,value]of Object.entries({days:'4',start:'0',rec:'40',end:'27.5',spent:'12.5'}))nodes[`b-${key}-1`]={value,dataset:{}};
 const input=nodes['b-end-1'];input.id='b-end-1';input.dataset.editing='true';c.document.activeElement=input;
 c.displayCalcResults=()=>{};
 for(const value of ['','2','27','27.5']){
  input.value=value;c.calculateVariantBRow(1);assert.equal(input.value,value);
 }
 input.dataset.editing='false';c.calculateVariantBRow(1);
 assert.equal(input.value,'27.7');assert.equal(nodes['b-spent-1'].value,'12.3');
});

test('Explicit manual end 9 is retained in verification mode after blur, recalculation and save',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1});c._isIntegerHours=true;c._isVerificationMode=true;
 c._manualMotoHours=Object.fromEntries(Array.from({length:8},(_,i)=>[`1_${i}`,8]));
 for(const [key,value]of Object.entries({days:'8',start:'12',rec:'60',end:'9',spent:'63'}))nodes[`b-${key}-1`]={value,dataset:{}};
 nodes['b-end-1'].dataset.manualEnd='true';nodes['b-end-1'].dataset.editing='false';
 nodes['b-start-2']={value:'8',dataset:{auto:'true'}};c.displayCalcResults=()=>{};
 c.calculateVariantBRow(1);assert.equal(nodes['b-end-1'].value,'9');assert.equal(nodes['b-start-2'].value,'9');assert.equal(nodes['b-spent-1'].value,'63');
 c.triggerRecalc();assert.equal(nodes['b-end-1'].value,'9');
 c.onManualMotoHourChange(1,0,'9');assert.equal(nodes['b-end-1'].value,'9');
 let saved;c.localStorage.setItem=(key,value)=>saved=JSON.parse(value);c.saveAggCalcState();
 assert.equal(saved.rows[0].end,'9');assert.equal(saved.rows[0].manualEnd,true);
});

test('Screenshot balances obey every row and the overall conservation formula without changing manual ends',()=>{
 const {c,nodes}=fixture();
 for(const [row,start,rec,end]of [[1,'0','60','10.3'],[2,'10.3','60','8.3']]){
  nodes[`b-start-${row}`]={value:start,dataset:{auto:row===2?'true':'false'}};
  nodes[`b-rec-${row}`]={value:rec};nodes[`b-end-${row}`]={value:end,dataset:{manualEnd:'true'}};
  nodes[`b-spent-${row}`]={value:''};
 }
 c.syncAggregateFuelToBalance({1:49.7,2:61.6});
 assert.equal(nodes['b-spent-1'].value,'49.7');assert.equal(nodes['b-spent-2'].value,'62');
 assert.equal(nodes['b-end-2'].value,'8.3');
 const total=Number(nodes['b-spent-1'].value)+Number(nodes['b-spent-2'].value);
 assert.ok(Math.abs(total-111.7)<1e-8);assert.ok(Math.abs(120-total-8.3)<1e-8);
});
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
    let fuel, hours;
    c.displayCalcResults = (...args) => { fuel = args[5]; hours = args[6]; };
    c.calculateVariantBRow(1);
    assert.equal(fuel.reduce((sum, value) => sum + Math.round(value * 10), 0), 1134);
    nodes['b-end-1'].value = '60';
    c.calculateVariantBRow(1);
    assert.equal(fuel.reduce((sum,value)=>sum+value,0),hours.reduce((sum,value)=>sum+Math.round((value*1.35+1e-10)*100)/100,0));
    assert.ok(fuel.every(value => value <= 16.2));
});

test('The four screenshot periods respect the chosen whole or tenth hour mode',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1.35});c._isIntegerHours=true;c._periodRandomSeeds={};c.updateVariantBSummary=()=>{};
 [[7,102.9],[8,114.8],[6,88.3],[9,136]].forEach(([days,spent],i)=>{
  nodes[`b-days-${i+1}`]={value:String(days)};nodes[`b-spent-${i+1}`]={value:String(spent)};
 });nodes['calc-max-daily-hours']={value:'12'};
 let captured;c.displayCalcResults=(...args)=>captured=args;c.triggerRecalc();
 assert.equal(c._isIntegerHours,true);assert.equal(captured[2],30);
 assert.equal(captured[5].reduce((a,b)=>a+b,0),captured[6].reduce((sum,h)=>sum+Math.round((h*1.35+1e-10)*100)/100,0));
 assert.ok(captured[6].every(Number.isInteger));
 captured[5].forEach((fuel,i)=>assert.ok(Math.abs(fuel-Math.round((captured[6][i]*1.35+1e-10)*100)/100)<1e-6));
 assert.ok(captured[6].every(hours=>hours<=12+1e-8));
 c._isIntegerHours=false;c.triggerRecalc();assert.equal(c._isIntegerHours,false);
 assert.ok(captured[6].every(hours=>Math.abs(hours*10-Math.round(hours*10))<1e-6));
 captured[5].forEach((fuel,i)=>assert.ok(Math.abs(fuel-Math.round((captured[6][i]*1.35+1e-10)*100)/100)<1e-6));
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
   assert.ok(Math.abs(fuels[i]-(Math.round((hours[i]*0.45+1e-10)*100)/100))<1e-6);
   assert.ok(Math.abs(hours[i]*(integer?1:10)-Math.round(hours[i]*(integer?1:10)))<1e-6);
   for(let j=0;j<i;j++)if(Math.abs(hours[i]-hours[j])<1e-6)assert.equal(fuels[i],fuels[j]);
  }
  assert.equal(Math.round(fuels.reduce((a,b)=>a+b,0)*100),hours.reduce((sum,h)=>sum+Math.round((h*0.45+1e-10)*100),0));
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

test('Locked 13-day period retains every hour through recalculation, format changes and manual edits',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1});c._isIntegerHours=false;c._manualMotoHours={};c._lockedPeriodHours={1:{}};
 for(let d=0;d<13;d++)c._lockedPeriodHours[1]['1_'+d]=d%2?8.5:9;
 nodes['calc-max-daily-hours']={value:'12'};
 for(const [key,value]of Object.entries({days:'13',start:'0',rec:'200',end:'86',spent:'114'}))nodes['b-'+key+'-1']={value,dataset:{manualEnd:'true'}};
 nodes['b-receipt-date-1']={value:'01.11',dataset:{}};
 let captured;c.displayCalcResults=(...args)=>captured=args;
 for(const integer of [false,true]){c._isIntegerHours=integer;c._periodRandomSeeds={};c.triggerRecalc();assert.deepEqual(Array.from(captured[6]),Array.from({length:13},(_,d)=>d%2?8.5:9));}
 c.onManualMotoHourChange(1,0,'2');assert.equal(c._manualMotoHours['1_0'],undefined);
});

test('Automatic opening period spends exactly 8 litres before refuelling using exact displayed hours',()=>{
 const {c}=fixture();const hours=c.aggregateOpeningHours(8,1.9,4,12);assert.equal(hours.length,4);assert.ok(hours.every(h=>h>=0&&h<=12));assert.equal(Math.round(hours.reduce((sum,h)=>sum+c.aggregateFuelForMode(h,1.9),0)*100),800);assert.ok(hours.every(h=>Math.abs(h*100-Math.round(h*100))<1e-7));
 assert.equal(c.aggregateOpeningHours(1000,1,1,12),null);
});

test('Opening fuel is counted once across the automatic pre-refuel days and later receipt period',()=>{
 const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1.9});c._openingBalancePeriod=true;c._isIntegerHours=false;nodes['calc-max-daily-hours']={value:'12'};
 for(const [i,row]of [[1,{days:'4',start:'8',rec:'',end:'0',spent:'8'}],[2,{days:'10',start:'0',rec:'180',end:'15',spent:'165'}]]){for(const [field,value]of Object.entries(row))nodes['b-'+field+'-'+i]={value,dataset:{manualEnd:'true',auto:'true'}};nodes['b-receipt-date-'+i]={value:i===1?'01.12':'05.12',dataset:{}};}
 let result;c.displayCalcResults=(...args)=>result=args;c.triggerRecalc();assert.equal(result[6].length,14);assert.equal(Math.round(result[5].slice(0,4).reduce((s,v)=>s+v,0)*100),800);assert.equal(nodes['b-start-2'].value,'0');assert.equal(nodes['b-spent-2'].value,'165');
});

test('Opening 8 litres are distributed over all four days rather than concentrated on the last day',()=>{
 const {c}=fixture();const hours=c.aggregateOpeningHours(8,1.9,4,12);assert.equal(hours.length,4);assert.ok(hours.every(value=>value>0));const fuel=hours.map(h=>c.aggregateFuelForMode(h,1.9));assert.deepEqual(Array.from(fuel),[2,2,2,2]);
});

test('Opening 14 litres use varied daily hours with exact rounded fuel and repeatable weights',()=>{
 const {c}=fixture();const weights=[0.6,1.4,0.8,1.2];
 const hours=c.aggregateOpeningHours(14,1.8,4,12,weights);
 assert.ok(hours);assert.ok(new Set(hours).size>1);assert.ok(hours.every(h=>h>0&&h<=12));
 assert.equal(Math.round(hours.reduce((sum,h)=>sum+c.aggregateFuelForMode(h,1.8),0)*100),1400);
 assert.deepEqual(Array.from(c.aggregateOpeningHours(14,1.8,4,12,weights)),Array.from(hours));
});

test('38 litre opening balance before fifth December is split across all four days under 12 hours',()=>{const {c}=fixture();const hours=c.aggregateOpeningHours(38,1,4,12,[0.6,1.4,0.8,1.2]);assert.ok(hours);assert.equal(hours.length,4);assert.ok(hours.every(h=>h>0&&h<=12));assert.ok(new Set(hours).size>1);assert.equal(Math.round(hours.reduce((sum,h)=>sum+c.aggregateFuelForMode(h,1),0)*100),3800);});

test('Whole-hours mode recalculates the complete pre-refuel opening interval to integers',()=>{const {c}=fixture();const hours=c.aggregateOpeningHours(35,1,4,12,[0.7,1.1,0.9,1.3],true);assert.equal(hours.length,4);assert.ok(hours.every(Number.isInteger));assert.ok(hours.every(h=>h>=0&&h<=12));assert.equal(hours.reduce((sum,h)=>sum+h,0),35);assert.ok(new Set(hours).size>1);const decimal=c.aggregateOpeningHours(35,1,4,12,[0.7,1.1,0.9,1.3]);assert.equal(Math.round(decimal.reduce((sum,h)=>sum+h,0)*100),3500);});
test('Whole opening hours never invent fuel or overdraw when exact full consumption is impossible',()=>{const {c}=fixture();const hours=c.aggregateOpeningHours(8,1.9,4,12,[0.7,1.1,0.9,1.3],true);assert.ok(hours.every(Number.isInteger));const fuel=hours.reduce((sum,h)=>sum+c.aggregateFuelForMode(h,1.9),0);assert.ok(Math.abs(fuel-7.6)<1e-9);assert.ok(Math.abs((8-fuel)-0.4)<1e-9);});

test('Full 14 day sheet recalculates both opening days and receipt days to whole hours',()=>{const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1});c._openingBalancePeriod=true;c._isIntegerHours=true;nodes['calc-max-daily-hours']={value:'12'};for(const [i,row]of [[1,{days:'4',start:'35',rec:'',end:'0',spent:'35'}],[2,{days:'10',start:'0',rec:'85',end:'10',spent:'75'}]]){for(const [field,value]of Object.entries(row))nodes['b-'+field+'-'+i]={value,dataset:{manualEnd:'true',auto:'true'}};nodes['b-receipt-date-'+i]={value:i===1?'01.12':'05.12',dataset:{}};}let result;c.displayCalcResults=(...args)=>result=args;c.triggerRecalc();assert.equal(result[6].length,14);assert.ok(result[6].every(Number.isInteger));assert.equal(result[6].slice(0,4).reduce((sum,v)=>sum+v,0),31);assert.equal(result[6].reduce((sum,v)=>sum+v,0),110);});

test('45 litres before receipt carry forward while all 14 whole-hour days stay near the common average',()=>{const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1});c._openingBalancePeriod=true;c._isIntegerHours=true;c._periodRandomSeeds={1:[0.6,1.4,0.8,1.2],2:Array.from({length:10},(_,i)=>i%2?1.3:0.7)};nodes['calc-max-daily-hours']={value:'12'};for(const [i,row]of [[1,{days:'4',start:'45',rec:'',end:'0',spent:'45'}],[2,{days:'10',start:'0',rec:'85',end:'6',spent:'79'}]]){for(const [field,value]of Object.entries(row))nodes['b-'+field+'-'+i]={value,dataset:{manualEnd:'true',auto:'true'}};nodes['b-receipt-date-'+i]={value:i===1?'01.12':'05.12',dataset:{}};}let result;c.displayCalcResults=(...args)=>result=args;c.triggerRecalc();const hours=Array.from(result[6]);assert.equal(hours.length,14);assert.ok(hours.every(Number.isInteger));assert.ok(Math.max(...hours)-Math.min(...hours)>=2);assert.ok(hours.every(h=>h>=0&&h<=12));assert.equal(hours.reduce((sum,h)=>sum+h,0),124);assert.equal(nodes['b-end-1'].value,'10');assert.equal(nodes['b-start-2'].value,'10');assert.equal(nodes['b-end-2'].value,'6');assert.equal(nodes['b-spent-2'].value,'89');});
test('Opening fuel shortage limits pre-refuel days to available fuel and never spends future receipts early',()=>{const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1});c._openingBalancePeriod=true;c._isIntegerHours=true;nodes['calc-max-daily-hours']={value:'12'};for(const [i,row]of [[1,{days:'4',start:'10',rec:'',end:'0',spent:'10'}],[2,{days:'10',start:'0',rec:'120',end:'6',spent:'114'}]]){for(const [field,value]of Object.entries(row))nodes['b-'+field+'-'+i]={value,dataset:{manualEnd:'true',auto:'true'}};nodes['b-receipt-date-'+i]={value:i===1?'01.12':'05.12',dataset:{}};}let result;c.displayCalcResults=(...args)=>result=args;c.triggerRecalc();assert.equal(result[6].slice(0,4).reduce((sum,h)=>sum+h,0),10);assert.equal(nodes['b-end-1'].value,'0');assert.ok(result[6].every(h=>h<=12));assert.equal(result[6].reduce((sum,h)=>sum+h,0),124);});

test('Saved sheet keeps balanced interval totals but visibly varies daily hours within the limit',()=>{const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:1});c._openingBalancePeriod=true;c._isIntegerHours=true;c._isVerificationMode=false;c._lockedPeriodHours={};c._periodRandomSeeds={1:[1.146,1.255,1.447,0.974],2:[0.896,0.764,0.709,1.258,0.723,1.155,1.202,1.2,1.133,0.961]};nodes['calc-max-daily-hours']={value:'12'};for(const [i,row]of [[1,{days:'4',start:'40',rec:'',end:'0',spent:'40'}],[2,{days:'10',start:'0',rec:'85',end:'11',spent:'74'}]]){for(const [field,value]of Object.entries(row))nodes['b-'+field+'-'+i]={value,dataset:{manualEnd:'true',auto:'true'}};nodes['b-receipt-date-'+i]={value:i===1?'01.12':'05.12',dataset:{}};}let result;c.displayCalcResults=(...args)=>result=args;c.triggerRecalc();assert.equal(result[6].length,14);assert.ok(result[6].every(h=>Number.isInteger(h)&&h>=0&&h<=12));assert.ok(Math.max(...result[6])-Math.min(...result[6])>=2);assert.equal(result[6].reduce((sum,h)=>sum+h,0),114);assert.equal(nodes['b-end-1'].value,'8');assert.equal(nodes['b-start-2'].value,'8');assert.equal(nodes['b-end-2'].value,'11');});

test('Fractional daily schedule varies visibly, obeys the user limit and repeats from saved seeds',()=>{for(const limit of [9,12]){const {c,nodes}=fixture();c.getSelectedEquipment=()=>({consumption:3.2});c._isIntegerHours=false;c._periodRandomSeeds={1:[0.7,1.3,0.8,1.2,0.9,1.1,0.75,1.25,0.85,1.15]};nodes['calc-max-daily-hours']={value:String(limit)};for(const [field,value]of Object.entries({days:'10',start:'0',rec:'315',end:'41',spent:'274'}))nodes['b-'+field+'-1']={value,dataset:{manualEnd:'true',auto:'true'}};nodes['b-receipt-date-1']={value:'05.12',dataset:{}};let result;c.displayCalcResults=(...args)=>result=args;c.triggerRecalc();const first=Array.from(result[6]);assert.equal(first.length,10);assert.ok(first.every(h=>h>=0&&h<=limit));assert.ok(Math.max(...first)-Math.min(...first)>1);assert.ok(Math.abs(first.reduce((sum,h)=>sum+h,0)-85.6)<0.11);c.triggerRecalc();assert.deepEqual(Array.from(result[6]),first);assert.equal(nodes['b-end-1'].value,'41');}});

test('Old narrowly spread saved seeds also produce visible variation without changing saved weights',()=>{const {c}=fixture();const seeds=[0.96,1.04,0.98,1.02];const weights=Array.from(c.aggregateDailyWeights(seeds));assert.equal(Math.min(...weights),0.7);assert.ok(Math.abs(Math.max(...weights)-1.3)<1e-9);assert.deepEqual(seeds,[0.96,1.04,0.98,1.02]);});
