const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function fixture(){
 const c={Date,Number,JSON,Error,Math,evaluateExpression:v=>String(v||'').split('+').reduce((s,n)=>s+(Number(n.replace(',','.'))||0),0)};vm.createContext(c);
 for(const [file,names]of [['equipment_report.js',['equipmentSummaryDates','equipmentCalculatedSnapshot']],['aggregates_calc.js',['aggregateInventoryNumber']],['equipment_work_sheet.js',['aggregateRepairMonthlySchedule','aggregateRepairOpeningBlock','aggregateSheetClosingBalance','aggregateSheetCanUnlock','aggregateSheetCanEdit','aggregateSheetRestoreCalculator','aggregateSheetOpening','aggregateSheetReceipts','aggregateSheetCalculate','aggregateSheetSaveReport','aggregateSheetInventoryRate','aggregateSheetTemplateSeed','aggregateSheetTemplateData','aggregateSheetApplyReceipts']]]){
  const ast=ts.createSourceFile(file,fs.readFileSync(path.join(__dirname,'..',file),'utf8'),ts.ScriptTarget.Latest,true);
  if(file==='equipment_work_sheet.js')vm.runInContext('const aggregateSheetRound = value => Math.round((Number(value)+1e-10)*100)/100;',c);
  for(const name of names)vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 }return c;
}
test('Report receipts map sums to their real dates without duplication or invented dates',()=>{
 const c=fixture();const parsed=c.aggregateSheetReceipts({p1Fuel:'140+150',p1Date:'03,11. 08,11.',p2Fuel:'100',p2Date:'15,11.'},'2026-11');
 assert.equal(parsed.problems.length,0);assert.deepEqual(Array.from(parsed.entries,r=>[r.date,r.amount]),[['2026-11-03',140],['2026-11-08',150],['2026-11-15',100]]);
 assert.ok(c.aggregateSheetReceipts({p1Fuel:'290',p1Date:'03,11. 08,11.'},'2026-11').problems.length);
 assert.ok(c.aggregateSheetReceipts({p1Fuel:'40',p1Date:'03,12.'},'2026-11').problems.length);
});

test('Compact work sheet reads decimal inventory rates by physical equipment, with unique serial fallback',()=>{
 const c=fixture(),inventory=[{category:'Генератор',id:1,serialNumber:'S-1',consumption:'1,1'},{category:'Генератор',id:2,serialNumber:'S-2',consumption:'2.5'},{category:'Webasto',id:1,serialNumber:'S-1',consumption:'0.3'}];
 assert.equal(c.aggregateSheetInventoryRate({uniqueId:'Генератор_1',category:'Генератор',serialNumber:'S-1'},inventory),1.1);
 assert.equal(c.aggregateSheetInventoryRate({uniqueId:'archived',category:'Генератор',serialNumber:' s-2 '},inventory),2.5);
 assert.equal(c.aggregateSheetInventoryRate({uniqueId:'Webasto_1',category:'Webasto',serialNumber:'S-1'},inventory),0.3);
 assert.equal(c.aggregateSheetInventoryRate({uniqueId:'missing',category:'Генератор',serialNumber:'unknown'},inventory),0);
 const duplicate=[...inventory,{category:'Генератор',id:3,serialNumber:'S-2',consumption:'3'}];
 assert.equal(c.aggregateSheetInventoryRate({uniqueId:'missing',category:'Генератор',serialNumber:'S-2'},duplicate),0);
});

test('Editable daily cap blocks excessive hours and invalid limits without repeated warnings',()=>{
 const c=fixture();
 assert.ok(c.aggregateSheetCalculate({month:'2026-12',opening:100,maxDailyHours:6,hours:{'2026-12-01':7}},[],1).errors.length);
 assert.equal(c.aggregateSheetCalculate({month:'2026-12',opening:100,maxDailyHours:6,hours:{'2026-12-01':6}},[],1).errors.length,0);
 assert.equal(c.aggregateSheetCalculate({month:'2026-12',opening:100,maxDailyHours:13,hours:{}},[],1).errors.length,1);
});

test('Numbered screen reuses the original calculator rather than a separate readonly summary',()=>{
 const text=fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8');
 assert.match(text,/РОБОЧИЙ ЛИСТ АГРЕГАТА №/);
 assert.match(text,/child\.renderAggregatesCalcView\(\)/);
 assert.match(text,/aggregate_waybill_calculator:/);
 assert.ok(!text.includes('sheet-summary-scroll'));
 const original=fs.readFileSync(path.join(__dirname,'../aggregates_calc.js'),'utf8');
 assert.match(original,/window\._aggregateCalcStateKey \|\| AGG_CALC_STATE_KEY/);
 assert.match(original,/openAggregateReceiptPicker/);
});

test('Template starts with ten real input rows and does not invent usage or a month-long period',()=>{
 const c=fixture(),seed=c.aggregateSheetTemplateSeed({},'2026-12',45,1.1,1,[]);
 assert.equal(seed.rows.length,10);assert.equal(seed.rows[0].start,'45');
 assert.equal(seed.rows[0].days,'');assert.equal(seed.rows[0].end,'');
 const filled=c.aggregateSheetTemplateSeed({},'2026-12',45,1.1,1,[{date:'2026-12-03',amount:100}]);
 assert.equal(filled.rows.length,10);assert.equal(filled.rows[1].rec,'100');assert.equal(filled.rows[1].receiptDate,'03.12');
});

test('Calculator rows round-trip edited receipts and hours into only the numbered report',()=>{
 const c=fixture(),calc={maxDailyHours:'12',rows:[{start:'45',days:'2',rec:'100',receiptDate:'03.12',end:'123'}]};
 const data=c.aggregateSheetTemplateData(calc,{rate:1.1,days:[{date:'2026-12-03',hours:10,oil:0.1},{date:'2026-12-04',hours:10,oil:0.1}]},'2026-12');
 assert.equal(data.state.opening,45);assert.equal(data.receipts[0].amount,100);
 const row={waybillNumber:'104',p2Fuel:'unrelated old',p2Date:'11,12.'};c.aggregateSheetApplyReceipts(row,data.receipts,45,'2026-12');
 assert.equal(row.waybillNumber,'104');assert.equal(row.p1Fuel,'100');assert.equal(row.p1Date,'03,12.');assert.equal(row.p2Fuel,'');
 assert.throws(()=>c.aggregateSheetTemplateData({...calc,rows:[{...calc.rows[0],receiptDate:'31.02'}]},{rate:1.1,days:[]},'2026-12'));
 assert.throws(()=>c.aggregateSheetTemplateData(calc,{rate:1.1,days:[{date:'2026-12-03',hours:1,oil:0},{date:'2026-12-03',hours:1,oil:0}]},'2026-12'));
});
test('Daily formulas and horizontal/vertical balance totals agree to cents',()=>{
 const c=fixture(),state={month:'2026-11',opening:5,hours:{'2026-11-03':4,'2026-11-04':9},oil:{'2026-11-03':'0,1'}};
 const result=c.aggregateSheetCalculate(state,[{date:'2026-11-03',amount:40}],1.35);
 assert.equal(result.rows[2].fuel,5.4);assert.equal(result.rows[3].fuel,12.15);assert.equal(result.totalFuel,17.55);
 assert.equal(result.totalHours,13);assert.equal(result.totalReceived,40);assert.equal(result.balance,27.45);assert.equal(result.totalOil,0.1);assert.equal(result.errors.length,0);
 assert.equal(result.rows.length,30);assert.equal(Math.round((5+40-result.totalFuel)*100),Math.round(result.balance*100));
});
test('Hours above 12, invalid numbers and spending before a receipt block save',()=>{
 const c=fixture();for(const hours of [13,-1,'bad'])assert.ok(c.aggregateSheetCalculate({month:'2026-12',opening:0,hours:{'2026-12-01':hours}},[],1).errors.length);
 assert.ok(c.aggregateSheetCalculate({month:'2026-12',opening:0,hours:{'2026-12-01':4}},[{date:'2026-12-02',amount:40}],1).errors.length);
});
test('Saving changes only the chosen equipment and retains receipts, serials and other report rows',()=>{
 const c=fixture(),data={one:{p1Fuel:'40',p1Date:'03,11.',waybillNumber:'9',serialNumber:'S-1'},two:{nextFuel:'100'}};
 const state={month:'2026-11',opening:0,hours:{'2026-11-03':4}};
 const result=c.aggregateSheetCalculate(state,[{date:'2026-11-03',amount:40}],1.35);
 const saved=c.aggregateSheetSaveReport(data,'one',state,result,true);
 assert.equal(saved.one.nextFuel,'34.6');assert.equal(saved.one.spentFuel,'5.4');assert.equal(saved.one._workSheet.totalHours,4);
 assert.equal(saved.one.p1Fuel,'40');assert.equal(saved.one.serialNumber,'S-1');assert.equal(saved.two.nextFuel,'100');assert.equal(data.one.nextFuel,undefined);
 assert.throws(()=>c.aggregateSheetSaveReport(data,'one',state,result,false));
 const invalid=c.aggregateSheetCalculate({...state,hours:{'2026-11-03':13}},[],1.35);assert.throws(()=>c.aggregateSheetSaveReport(data,'one',state,invalid,true));
});

test('Previous month closing balance is authoritative including zero and overrides stale opening',()=>{
 const c=fixture();
 assert.equal(c.aggregateSheetOpening({prevFuel:45},{nextFuel:28.7}),28.7);
 assert.equal(c.aggregateSheetOpening({prevFuel:45},{nextFuel:0}),0);
 assert.equal(c.aggregateSheetOpening({prevFuel:''},{nextFuel:19}),19);
 assert.equal(c.aggregateSheetOpening({prevFuel:45},{nextFuel:''}),45);
 assert.equal(c.aggregateSheetOpening({prevFuel:45},{nextFuel:8,_excluded:true}),45);
});

test('Month rollover updates only selected equipment and keeps next month receipts and hours',()=>{
 const ast=ts.createSourceFile('equipment_report.js',fs.readFileSync(path.join(__dirname,'../equipment_report.js'),'utf8'),ts.ScriptTarget.Latest,true);
 const next={selected:{prevFuel:'45',p1Fuel:'100',_workSheet:{hours:{'2027-01-01':3}}},other:{prevFuel:'99'}};
 const writes=[];const c={String,JSON,isFullEquipmentMonth:()=>true,equipmentFullMonth:()=> '01.01-31.01',readEquipmentReportData:()=>next,localStorage:{setItem:(k,v)=>writes.push([k,JSON.parse(v)])}};
 vm.createContext(c);vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='propagateNextFuelToNextPeriod').getText(ast),c);
 c.propagateNextFuelToNextPeriod('01.12-31.12',{selected:{nextFuel:'28.7'}});
 assert.equal(writes[0][0],'equipment_report_data_01.01-31.01');
 assert.equal(writes[0][1].selected.prevFuel,'28.7');assert.equal(writes[0][1].selected.p1Fuel,'100');
 assert.equal(writes[0][1].selected._workSheet.hours['2027-01-01'],3);assert.equal(writes[0][1].other.prevFuel,'99');
 c.propagateNextFuelToNextPeriod('01.12-31.12',{selected:{nextFuel:0}});assert.equal(writes[1][1].selected.prevFuel,'0');
});

test('Period restore preserves all calculator rows and daily hours when opening balance changes',()=>{
 const c=fixture();const draft={rows:Array.from({length:10},(_,i)=>({start:'38',days:i===0?'30':'',rec:i===0?'100':'',receiptDate:'01.11'})),manualMotoHours:{'1_0':8},customCons:'1.1'};
 const restored=c.aggregateSheetRestoreCalculator(draft,null,{rows:[]},false,28.7);
 assert.equal(restored.rows[0].start,'28.7');assert.equal(restored.rows[0].days,'30');assert.equal(restored.rows[0].rec,'100');assert.equal(restored.manualMotoHours['1_0'],8);
 assert.equal(draft.rows[0].start,'38');
 const saved={...draft,customCons:'2'};
 assert.equal(c.aggregateSheetRestoreCalculator(draft,saved,draft,false,0).customCons,'2');
 assert.equal(c.aggregateSheetRestoreCalculator(draft,saved,draft,true,0).customCons,'1.1');
});

test('All roles edit current month; User and Moderator only view previous months',()=>{
 const c=fixture();for(const role of ['user','moderator']){
 assert.equal(c.aggregateSheetCanEdit(role,'2026-11','2026-12'),false);
 assert.equal(c.aggregateSheetCanEdit(role,'2026-12','2026-12'),true);
 assert.equal(c.aggregateSheetCanEdit(role,'2025-12','2026-01'),false);
 }for(const role of ['admin','developer','dev'])assert.equal(c.aggregateSheetCanEdit(role,'2026-11','2026-12'),true);
});

test('Immediate carry uses actual last closing balance without requiring a full schedule',()=>{
 const c=fixture();assert.equal(c.aggregateSheetClosingBalance({rows:[{days:'',end:'12'},{start:'12',end:''}]}),12);
 assert.equal(c.aggregateSheetClosingBalance({rows:[{end:'12'},{end:'0'}]}),0);
 assert.equal(c.aggregateSheetClosingBalance({rows:[{end:'12,7'}]}),12.7);
 assert.equal(c.aggregateSheetClosingBalance({rows:[{end:''}]}),null);
 assert.equal(c.aggregateSheetClosingBalance({rows:[{end:'-1'}]}),null);
});

test('Report hours show period / lifetime and count each month once with identity fallback',()=>{
 const ast=ts.createSourceFile('equipment_report.js',fs.readFileSync(path.join(__dirname,'../equipment_report.js'),'utf8'),ts.ScriptTarget.Latest,true);
 const store=new Map([['equipment_moto_hours_2026-11:serial:S',{hours:83}],['equipment_moto_hours_2026-12:serial:S',{hours:40}],['equipment_moto_hours_2026-12:old-id',{hours:40}],['equipment_moto_hours_2026-12:other',{hours:900}]]);
 const c={Map,Intl,Number,JSON,localStorage:{get length(){return store.size},key:i=>[...store.keys()][i],getItem:k=>JSON.stringify(store.get(k))}};vm.createContext(c);
 vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='equipmentHoursDisplay').getText(ast),c);
 assert.equal(c.equipmentHoursDisplay('2026-12','serial:S','old-id'),'40/123');
 store.set('equipment_moto_hours_2026-12:serial:S',{hours:45});assert.equal(c.equipmentHoursDisplay('2026-12','serial:S','old-id'),'45/128');
 assert.equal(c.equipmentHoursDisplay('2026-10','serial:S','old-id'),'0/128');
});

test('Report reads fuel and hours directly from calculator before explicit save',()=>{
 const c=fixture();const snapshot=c.equipmentCalculatedSnapshot({customCons:'0,3',rows:[{start:'15',rec:'60',end:'12'},{start:'12',end:''}]});
 assert.equal(snapshot.closing,12);assert.equal(snapshot.hours,210);
 assert.equal(c.equipmentCalculatedSnapshot({customCons:1,rows:[{start:12,rec:0,end:0}]}).closing,0);
 assert.equal(c.equipmentCalculatedSnapshot({rows:[{start:15,end:''}]}),null);
});

test('Carry cannot change a fixed period',()=>{
 const ast=ts.createSourceFile('equipment_report.js',fs.readFileSync(path.join(__dirname,'../equipment_report.js'),'utf8'),ts.ScriptTarget.Latest,true);
 const next={selected:{prevFuel:'12',nextFuel:'5',_periodLocked:true}};const writes=[];
 const c={String,JSON,isFullEquipmentMonth:()=>true,equipmentFullMonth:()=> '01.12-31.12',readEquipmentReportData:()=>next,localStorage:{setItem:(...args)=>writes.push(args)}};
 vm.createContext(c);vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='propagateNextFuelToNextPeriod').getText(ast),c);
 c.propagateNextFuelToNextPeriod('01.11-30.11',{selected:{nextFuel:'99'}});
 assert.equal(next.selected.prevFuel,'12');assert.equal(next.selected.nextFuel,'5');assert.equal(writes.length,0);
});

test('Every recognized role may toggle its editable period row',()=>{
 const c=fixture();for(const role of ['admin','developer','dev','user','moderator'])assert.equal(c.aggregateSheetCanUnlock(role),true);
 for(const role of ['',undefined])assert.equal(c.aggregateSheetCanUnlock(role),false);
});

test('Date-only boundary stays blank and cannot consume the last 183 litres',()=>{
 const source=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);
 let chain;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(source)==='chainRows')chain=n.initializer.getText(source);ts.forEachChild(n,visit);}visit(source);
 const nodes={};for(let i=1;i<=10;i++)for(const field of ['start','end','days','rec','spent'])nodes['b-'+field+'-'+i]={value:'',dataset:{}};
 Object.assign(nodes['b-days-1'],{value:'7'});nodes['b-rec-1'].value='160';nodes['b-end-1'].value='183';
 nodes['b-start-2'].value='183';nodes['b-end-2'].value='0';nodes['b-spent-2'].value='183';
 const c={Number,String,opening:23,rowLocks:{},aggregateSheetRound:v=>Math.round(v*100)/100,child:{document:{getElementById:id=>nodes[id]}}};vm.createContext(c);vm.runInContext('('+chain+')()',c);
 for(const field of ['start','end','spent'])assert.equal(nodes['b-'+field+'-2'].value,'');
 assert.equal(nodes['b-end-1'].value,'183');
 nodes['b-days-2'].value='3';nodes['b-rec-2'].value='60';vm.runInContext('('+chain+')()',c);assert.equal(nodes['b-start-2'].value,'183');
});

test('Restoring preserves the distinct closing balance of each receipt period',()=>{
 const c=fixture();const draft={rows:Array.from({length:10},(_,i)=>i<3?{days:'7',start:String([0,44,91][i]),rec:String([160,170,170][i]),end:String([44,91,183][i])}:{days:'',start:'',rec:'',end:''})};
 const result=c.aggregateSheetRestoreCalculator(draft,null,draft,true,0);
 assert.deepEqual(Array.from(result.rows.slice(0,3),r=>r.end),['44','91','183']);
 for(const row of result.rows.slice(0,3))assert.equal(row.manualEnd,true);
 assert.equal(result.rows[3].end,'');
});

test('Waybill search includes saved months and keeps repeated numbers attached to their own month',()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);
 const c={window:{},aggregateSharedWaybills:()=>[],Set,String,getSavedEquipmentPeriodsList:()=>['nov','dec','nov'],equipmentReportPeriod:()=> 'dec',equipmentFullMonth:p=>p,equipmentHoursMonth:p=>({month:p==='nov'?'2026-11':'2026-12'}),getEquipmentReportItems:p=>[{uniqueId:'gen_1',waybillNumber:'7',model:p},{uniqueId:'gen_2',waybillNumber:p==='nov'?'48':'49'},{uniqueId:'empty',waybillNumber:''}]};vm.createContext(c);
 vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='aggregateAllWaybills').getText(ast),c);
 const items=c.aggregateAllWaybills();assert.equal(items.length,4);assert.equal(items.filter(i=>i.waybillNumber==='7').length,2);assert.equal(items[0].waybillMonth,'2026-12');assert.ok(items.some(i=>i.waybillNumber==='48'&&i.waybillMonth==='2026-11'));
});

test('Report transfers actual 291.7 hours and 179 litres rather than dividing receipts by rate or using terminal zero',()=>{
 const c=fixture();const calc={customCons:1.1,rows:[{days:'2',start:0,rec:0,end:0},{days:'10',start:0,rec:160,end:44},{days:'11',start:44,rec:170,end:92},{days:'7',start:92,rec:170,end:179},{days:'',start:179,rec:'',end:0}],calculatedDays:[{hours:100},{hours:100},{hours:91.7}]};
 const snapshot=c.equipmentCalculatedSnapshot(calc);assert.equal(snapshot.closing,179);assert.equal(snapshot.hours,291.7);
});

test('Entered waybill opens directly at newest matching month even if its number repeats',()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);
 const c={String};vm.createContext(c);for(const name of ['aggregateWaybillMatches','aggregateDirectWaybill'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 const items=[{uniqueId:'old',waybillNumber:'151',waybillMonth:'2026-11'},{uniqueId:'new',waybillNumber:'151',waybillMonth:'2026-12'},{uniqueId:'other',waybillNumber:'15',waybillMonth:'2026-12'}];
 assert.equal(c.aggregateDirectWaybill(items,' 151 ').uniqueId,'new');assert.equal(c.aggregateDirectWaybill(items,'15').uniqueId,'other');assert.equal(c.aggregateDirectWaybill(items,'999'),null);
});

test('Fresh device hydrates shared reports before resolving entered number and keeps it through rerender',async()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);let fn;
 function visit(n){if(ts.isBinaryExpression(n)&&n.left.getText(ast)==='window.openAggregateWaybillChooser')fn=n.right.getText(ast);ts.forEachChild(n,visit);}visit(ast);
 let ready=false,input={value:'151'},opened=[];const status={textContent:''};
 const c={window:{refreshPmmSharedState:async()=>{await Promise.resolve();ready=true;input={value:''};}},document:{getElementById:id=>id==='agg-waybill-number'?input:status},saveCurrentEquipmentReportSilently(){},equipmentFullMonth:()=> '01.12-31.12',equipmentReportPeriod:()=> '01.12-31.12',equipmentHoursMonth:()=>({month:'2026-12'}),aggregateAllWaybills:()=>ready?[{uniqueId:'gen_1',waybillNumber:'151',waybillMonth:'2026-12'}]:[],aggregateDirectWaybill:(items,q)=>items.find(i=>i.waybillNumber===q),openWaybill:(item,month)=>opened.push([item.uniqueId,month])};vm.createContext(c);vm.runInContext('window.openAggregateWaybillChooser='+fn,c);
 await c.window.openAggregateWaybillChooser();assert.deepEqual(opened,[['gen_1','2026-12']]);assert.equal(c.window._aggregateWaybillSearchBusy,false);
 input={value:'151'};c.window.refreshPmmSharedState=async()=>{throw Error('offline')};await c.window.openAggregateWaybillChooser();assert.equal(opened.length,1);assert.equal(status.textContent,'offline');
});

test('Server report numbers remain searchable on a device with no matching local inventory',()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);const c={String,JSON,Object,Array,equipmentHoursMonth:()=>({month:'2026-12'}),isKesReportEquipment:()=>false};vm.createContext(c);vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='aggregateSharedWaybills').getText(ast),c);
 const snapshot={'equipment_report_data_01.12-31.12':{value:JSON.stringify({gen_98:{waybillNumber:'151'},web_24:{waybillNumber:'77'},web_25:{waybillNumber:'78',_excluded:true}})},generators_custom_data:{value:JSON.stringify([{id:98,model:'GEN',serialNumber:'S'}])}};
 const items=c.aggregateSharedWaybills(snapshot);assert.equal(items.length,2);assert.equal(items.find(i=>i.waybillNumber==='151').uniqueId,'gen_98');assert.equal(items.find(i=>i.waybillNumber==='151').model,'GEN');assert.equal(items.find(i=>i.waybillNumber==='77').category,'Webasto');
});

test('Another device restores complete server balances and locked daily rows without replacing unsent edits',()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true),c={JSON};vm.createContext(c);vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='aggregateSharedRecord').getText(ast),c);
 const saved={rows:[{days:'7',start:'12',rec:'160',end:'44'}],manualMotoHours:{'1_0':8},calculatedDays:[{hours:8}]},snapshot={draft:{value:JSON.stringify(saved)},report:{value:JSON.stringify({gen_98:{prevFuel:'12',nextFuel:'151.1',_rowLocks:{1:{hours:{'1_0':8}}}}})}};
 assert.equal(c.aggregateSharedRecord('draft',{rows:[]},snapshot,{}).rows[0].end,'44');assert.equal(c.aggregateSharedRecord('draft',null,snapshot,{}).manualMotoHours['1_0'],8);assert.equal(c.aggregateSharedRecord('report',{},snapshot,{}).gen_98.nextFuel,'151.1');
 const local={rows:[{end:'55'}]};assert.equal(c.aggregateSharedRecord('draft',local,snapshot,{draft:{value:JSON.stringify(local)}}),local);assert.equal(c.aggregateSharedRecord('draft',local,snapshot,{draft:{blocked:true}}).rows[0].end,'44');
});

test('Opening 8 litres get a separate 1–4 December period before the 5 December receipt',()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true),c={JSON,Array,Number,String,Object};vm.createContext(c);vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='aggregateOpeningPeriod').getText(ast),c);
 const calc={rows:[{days:'10',start:'8',rec:'180',receiptDate:'05.12',end:'15',manualEnd:true},...Array.from({length:9},()=>({days:'',rec:'',end:''}))],manualMotoHours:{'1_0':9},periodRandomSeeds:{1:[1]}};
 const prepared=c.aggregateOpeningPeriod(calc,'2026-12');assert.equal(prepared.rows[0].days,'4');assert.equal(prepared.rows[0].spent,'8');assert.equal(prepared.rows[0].end,'0');assert.equal(prepared.rows[1].start,'0');assert.equal(prepared.rows[1].rec,'180');assert.equal(prepared.rows[1].end,'15');assert.equal(prepared.manualMotoHours['2_0'],9);assert.equal(c.aggregateOpeningPeriod(prepared,'2026-12'),null);assert.equal(calc.rows[0].start,'8');
});

test('November is locked for every role until explicitly unlocked by Admin or Developer',()=>{
 const ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true),c={};vm.createContext(c);for(const name of ['aggregateSheetCanUnlockMonth','aggregateSheetMonthLocked'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 assert.equal(c.aggregateSheetMonthLocked('2026-11',{}),true);assert.equal(c.aggregateSheetMonthLocked('2026-11',{'2026-11':true}),false);assert.equal(c.aggregateSheetMonthLocked('2026-12',{}),false);
 for(const role of ['user','moderator',''])assert.equal(c.aggregateSheetCanUnlockMonth(role),false);for(const role of ['admin','developer','dev'])assert.equal(c.aggregateSheetCanUnlockMonth(role),true);
});
test('Prior-period carry ignores trailing date-only or empty rows with stale zero closing balances',()=>{
 const c=fixture();assert.equal(c.aggregateSheetClosingBalance({rows:[{days:'25',start:0,rec:60,end:12},{days:'',start:12,rec:'',end:0}]}),12);assert.equal(c.aggregateSheetClosingBalance({rows:[{days:'25',start:0,rec:60,end:0},{days:'',start:12,end:99}]}),0);
});

test('Developer and Admin can use row unlock buttons while the whole sheet is protected',()=>{
 const c=fixture(),ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);for(const name of ['aggregateSheetCanUnlockMonth','aggregateSheetCanUseRowLock'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 for(const role of ['developer','dev','admin']){assert.equal(c.aggregateSheetCanUseRowLock(role,false,true),true);assert.equal(c.aggregateSheetCanUseRowLock(role,false,false),true);}
 for(const role of ['user','moderator','']){assert.equal(c.aggregateSheetCanUseRowLock(role,false,true),false);assert.equal(c.aggregateSheetCanUseRowLock(role,false,false),false);}
 assert.equal(c.aggregateSheetCanUseRowLock('user',true,false),true);
});

test('Every month can be locked and unlocked independently without changing saved receipts or daily snapshots',()=>{
 const c=fixture(),ast=ts.createSourceFile('sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);for(const name of ['aggregateSheetMonthLocked','aggregateSheetSetMonthLock'])vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name).getText(ast),c);
 const policy={};for(const month of ['2026-10','2026-11','2026-12','2027-01']){policy[month]=false;assert.equal(c.aggregateSheetMonthLocked(month,policy),true);policy[month]=true;assert.equal(c.aggregateSheetMonthLocked(month,policy),false);}
 const data={gen_1:{p1Fuel:'60',nextFuel:'12',_monthUnlocked:true,_rowLocks:{1:{hours:{'1_0':8}}}},web_1:{nextFuel:'7'}};const locked=c.aggregateSheetSetMonthLock(data,true);assert.equal(locked.gen_1._periodLocked,true);assert.equal(locked.web_1._periodLocked,true);assert.equal(locked.gen_1._monthUnlocked,false);assert.equal(data.gen_1._monthUnlocked,true);const unlocked=c.aggregateSheetSetMonthLock(locked,false);assert.equal(unlocked.gen_1._periodLocked,false);assert.equal(unlocked.gen_1.p1Fuel,'60');assert.equal(unlocked.gen_1._rowLocks[1].hours['1_0'],8);
});

test('Restore damaged hidden opening block keeps 1–4 December before receipt and counts 14 litres once',()=>{
 const c=fixture();const rows=[{openingBalancePeriod:true,days:'4',start:'14',receiptDate:'',end:'14',spent:'0'},{days:'10',receiptDate:'05.12',start:'14',rec:'60',end:'23'}];
 const result=c.aggregateRepairOpeningBlock({rows},'2026-12',14);
 assert.equal(result.rows[0].receiptDate,'01.12');assert.equal(result.rows[0].days,'4');
 assert.equal(result.rows[0].end,'0');assert.equal(result.rows[0].spent,'14');assert.equal(result.rows[1].start,'0');
 assert.equal(result.rows[1].receiptDate,'05.12');assert.equal(result.rows[1].end,'23');assert.equal(rows[0].receiptDate,'');
});

test('December stale November dates and uniform unlocked hours recover pre-refuel opening days without losing receipts',()=>{const c=fixture();const calc={rows:[{days:'10',start:'38',receiptDate:'05.11',rec:'84',end:'21',spent:'101'},...Array.from({length:9},()=>({}))],isVerification:true,manualMotoHours:Object.fromEntries(Array.from({length:10},(_,i)=>['1_'+i,10.1])),calculatedDays:[{date:'2026-11-05',hours:10.1}]};const fixed=c.aggregateRepairMonthlySchedule(calc,'2026-12',38);assert.equal(fixed.rows[0].receiptDate,'05.12');assert.equal(fixed.rows[0].rec,'84');assert.equal(fixed.rows[0].end,'21');assert.equal(fixed.isVerification,false);assert.equal(Object.keys(fixed.manualMotoHours).length,0);assert.equal(fixed.calculatedDays,undefined);const ast=ts.createSourceFile('equipment_work_sheet.js',fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),ts.ScriptTarget.Latest,true);vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='aggregateOpeningPeriod').getText(ast),c);const opening=c.aggregateOpeningPeriod(fixed,'2026-12');assert.equal(opening.rows[0].receiptDate,'01.12');assert.equal(opening.rows[0].days,'4');assert.equal(opening.rows[0].spent,'38');assert.equal(opening.rows[1].receiptDate,'05.12');assert.equal(opening.rows[1].days,'10');assert.equal(opening.rows[1].end,'21');assert.equal(calc.rows[0].receiptDate,'05.11');assert.equal(c.aggregateRepairMonthlySchedule(calc,'2026-12',38,true),calc);});
test('Schedule repair respects manually varied hours and never repeats uniform regeneration after repair',()=>{const c=fixture();const calc={rows:[{receiptDate:'05.12',days:'10',start:'38',rec:'84',end:'21'}],isVerification:true,manualMotoHours:{'1_0':9,'1_1':11}};assert.equal(c.aggregateRepairMonthlySchedule(calc,'2026-12',38).isVerification,true);const uniform={...calc,scheduleRepairVersion:1,manualMotoHours:{'1_0':10,'1_1':10}};assert.equal(c.aggregateRepairMonthlySchedule(uniform,'2026-12',38).isVerification,true);});

test('Embedded calculator uses the same versioned script as the main page instead of an old hardcoded build',()=>{const sheet=fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8');const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');assert.ok(sheet.includes('Array.from(document.scripts||[])'));assert.ok(sheet.includes("pathname.endsWith('/aggregates_calc.js')"));assert.ok(!sheet.includes('aggregates_calc.js?v=20261205-november-lock'));assert.ok(html.includes('aggregates_calc.js?v=20261207-balanced-hours'));});
