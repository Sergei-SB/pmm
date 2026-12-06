const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
function fixture(role='admin') {
    const period='21.10-31.10', values=new Map(), listeners={};
    const inventory=[{uniqueId:'gen_1',category:'Генератор',model:'GEN',subdivision:'РМТЗ',fuelType:'ДП',rawItem:{serialNumber:'GEN-001'}},
        {uniqueId:'pump_1',category:'Помпа',model:'PUMP',subdivision:'ВТО',fuelType:'АБ',rawItem:{serialNumber:'PUMP-001'}}];
    let inputs=[];
    const c={console,alert(){},localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)},
        document:{addEventListener:(event,fn)=>{listeners[event]=fn;},getElementById:id=>id==='eq-report-custom-period'?{value:period}:null,querySelectorAll:selector=>selector==='#equipment-report-tbody tr'?[{}]:inputs},
        getCurrentAppRole:()=>role,canRoleEdit:()=>role==='admin',canRoleDo:()=>role==='admin'};
    c.window=c;vm.createContext(c);vm.runInContext(fs.readFileSync(path.join(__dirname,'../equipment_report.js'),'utf8'),c);
    c.getAllEquipmentItemsUnified=()=>inventory.map(item=>({...item}));c.updateEquipmentReportTotals=()=>{};c.initEqReportPeriodDropdown=()=>{};c.getSavedEquipmentPeriodsList=()=>[period];c.propagateNextFuelToNextPeriod=()=>{};
    const storageKey='equipment_report_data_'+period;
    return {c,values,listeners,inventory,period,storageKey,setInputs:items=>{inputs=items.map(([id,field,value])=>({value,getAttribute:name=>name==='data-id'?id:field}));}};
}
test('All inventory categories enter reports automatically with blank location or no assigned unit',()=>{
    const {c,period}=fixture();
    const ts=require('typescript');
    const source=fs.readFileSync(path.join(__dirname,'../equipment_report.js'),'utf8');
    const ast=ts.createSourceFile('equipment_report.js',source,ts.ScriptTarget.Latest,true);
    vm.runInContext(ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='getAllEquipmentItemsUnified').getText(ast),c);
    for(const getter of ['getGeneratorsList','getWebastoList','getHeatersList','getChainsawsList','getPumpsList']){
        c[getter]=()=>[{id:0,model:'Assigned',locationSubdivision:'',subdivision:'РМТЗ',serialNumber:'001'},
            {id:2,model:'Unassigned',locationSubdivision:'',subdivision:'',serialNumber:'002'}];
    }
    const rows=c.getEquipmentReportItems(period);assert.equal(rows.length,10);
    assert.equal(new Set(rows.map(row=>row.uniqueId)).size,10);
    assert.equal(rows.filter(row=>row.subdivision==='РМТЗ').length,5);
    assert.equal(rows.filter(row=>row.subdivision==='').length,5);
    assert.ok(rows.some(row=>row.uniqueId==='Генератор_0'));
    assert.ok(!source.includes('return unit !=='));
});

test('Date summary matches amounts in order and includes both boundary dates', () => {
    const {c} = fixture();
    const range = {from:'2026-11-01', to:'2026-11-15'};
    const dates = c.equipmentSummaryDates('01,11. 15.11 17,11.', '2026');
    const fuel = c.equipmentDatedAmounts('60+100+120', dates, range, c.evaluateExpression);
    assert.deepEqual(Array.from(fuel.amounts), [60, 100]);
    assert.equal(c.equipmentDatedAmounts('280', dates, range, c.evaluateExpression).skipped, true);
    assert.equal(c.equipmentDatedAmounts('60', [], range, c.evaluateExpression).skipped, true);
    assert.equal(c.equipmentSummaryDates('31,11.', '2026').length, 0);
    const oil = c.equipmentDatedAmounts('1,5 (М10)+2 (М10)', dates.slice(1), range, c.parseFluidEntries);
    assert.equal(oil.amounts[0]['м10'], 1.5);
});

test('Monthly hours replace the previous entry for the same unit and month', () => {
    const {c, values, period} = fixture();
    const id = 'Генератор_1';
    const {month, start} = c.equipmentHoursMonth(period);
    c.saveEquipmentMonthlyHours({value: '12,5'}, id);
    c.saveEquipmentMonthlyHours({value: '14'}, id);
    c.saveEquipmentMonthlyHours({value: 'invalid'}, id);
    assert.equal(values.size, 1);
    assert.deepEqual(JSON.parse(values.get(c.equipmentHoursKey(month, id))), {hours: 14, start});
    c.localStorage.removeItem = key => values.delete(key);
    c.saveEquipmentMonthlyHours({value: ''}, id);
    assert.equal(values.size, 0);
});
test('A full month uses saved decade values until a monthly report is saved', () => {
    const {c, values} = fixture();
    values.set('equipment_report_data_01.11-10.11', JSON.stringify({gen_1: {prevFuel: '7', p1Fuel: '20'}}));
    values.set('equipment_report_data_11.11-20.11', JSON.stringify({gen_1: {prevFuel: '9', p1Fuel: '', p2Fuel: '60'}}));
    assert.equal(c.equipmentFullMonth('11.11-20.11'), '01.11-30.11');
    assert.equal(c.equipmentFullMonth('21.11-30.11', 1), '01.12-31.12');
    assert.deepEqual({...c.readEquipmentReportData('01.11-30.11').gen_1}, {prevFuel: '7', p1Fuel: '20', p2Fuel: '60'});
    values.set('equipment_report_data_01.11-30.11', JSON.stringify({gen_1: {p2Fuel: ''}}));
    assert.equal(c.readEquipmentReportData('01.11-30.11').gen_1.p2Fuel, '');
});
test('Monthly hours remain separate when switching report months', () => {
    const {c} = fixture();
    const id = 'serial:0252-09878';
    const november = '11.11-20.11';
    const december = '01.12-10.12';
    c.saveEquipmentMonthlyHours({value: '444'}, id, '0252-09878', november);
    assert.equal(c.readEquipmentMonthlyHours(c.equipmentHoursMonth(december).month, id), null);
    c.saveEquipmentMonthlyHours({value: '20'}, id, '0252-09878', december);
    assert.equal(c.readEquipmentMonthlyHours(c.equipmentHoursMonth(november).month, id).hours, 444);
    assert.equal(c.readEquipmentMonthlyHours(c.equipmentHoursMonth(december).month, id).hours, 20);
});
test('Generator totals recover old report rows by serial and count each month once', () => {
    const {c, values} = fixture();
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../generators.js'), 'utf8'), c);
    c.getGeneratorsList = () => [{id: 73, serialNumber: '0252-09878'}];
    Object.defineProperty(c.localStorage, 'length', {get: () => values.size});
    c.localStorage.key = index => [...values.keys()][index];
    values.set('equipment_report_data_11.11-20.11', JSON.stringify({
        report_gen_1: {_equipment: {category: 'Генератор'}, serialNumber: '0252-09878'}
    }));
    values.set(c.equipmentHoursKey('2026-11', 'report_gen_1'), JSON.stringify({hours: 999}));
    assert.equal(c.generatorHoursTotals().get('73').hours, 999);
    values.set(c.equipmentHoursKey('2026-11', 'serial:0252-09878'), JSON.stringify({hours: 100}));
    values.set(c.equipmentHoursKey('2026-12', 'serial:0252-09878'), JSON.stringify({hours: 25}));
    assert.equal(c.generatorHoursTotals().get('73').hours, 125);
    values.set('equipment_report_data_01.11-30.11', JSON.stringify({
        report_gen_1: {_equipment: {category: 'Генератор', serialNumber: '0252-09878'}, p2Fuel: '60', p2Date: '12,11.', p2DateYear: '2026'}
    }));
    assert.equal(c.generatorFirstRefuelDates().get('73'), '2026-11-12');
});
test('A stale saved serial cannot replace the current inventory serial or merge different units',()=>{
    const {c,values,inventory,period,storageKey}=fixture();
    inventory[0].serialNumber='0251-05203 202212030533';
    inventory.push({uniqueId:'gen_2',category:'Генератор',model:'OTHER',serialNumber:'202212030533',subdivision:'ВТО'});
    values.set(storageKey,JSON.stringify({gen_1:{serialNumber:'202212030533',p1Fuel:'60'},gen_2:{p1Fuel:'100'}}));
    const rows=c.getEquipmentReportItems(period);
    assert.equal(rows.find(r=>r.uniqueId==='gen_1').serialNumber,'0251-05203 202212030533');
    assert.equal(rows.find(r=>r.uniqueId==='gen_2').serialNumber,'202212030533');
    assert.equal(JSON.parse(values.get(storageKey)).gen_1.p1Fuel,'60');
});

test('Report serial numbers come from equipment without changing identifiers or registry data',()=>{
    const {c,inventory,period}=fixture();const rows=c.getEquipmentReportItems(period);
    assert.equal(rows[0].serialNumber,'GEN-001');assert.equal(rows[1].serialNumber,'PUMP-001');
    assert.equal(rows[0].uniqueId,'gen_1');assert.equal(inventory[0].serialNumber,undefined);
});
test('A report-only generator survives reload and remains scoped to its period',()=>{
    const {c,values,inventory,period,storageKey}=fixture();
    const id=c.addEquipmentReportGenerator({model:'NEW GEN',serialNumber:'SERIAL-02',subdivision:'ВТО',fuelType:'АБ'},'',period);
    assert.ok(id.startsWith('report_gen_'));assert.equal(inventory.length,2);
    const saved=JSON.parse(values.get(storageKey));assert.equal(saved[id]._equipment.model,'NEW GEN');assert.equal(saved[id].serialNumber,'SERIAL-02');
    assert.ok(c.getEquipmentReportItems(period).some(item=>item.uniqueId===id));
    assert.equal(c.getEquipmentReportItems('01.11-10.11').length,2);
});
test('Removing/restoring a report generator retains its financial values and the equipment registry',()=>{
    const {c,values,inventory,period,storageKey,setInputs}=fixture();
    values.set(storageKey,JSON.stringify({gen_1:{serialNumber:'HISTORIC',p1Fuel:'25',nextFuel:'10'}}));
    setInputs([['gen_1','p1Fuel','30']]);assert.equal(c.setEquipmentReportGeneratorIncluded('gen_1',false,period),true);
    assert.equal(c.getEquipmentReportItems(period).some(item=>item.uniqueId==='gen_1'),false);
    assert.equal(JSON.parse(values.get(storageKey)).gen_1.p1Fuel,'30');assert.equal(inventory[0].model,'GEN');
    setInputs([]);c.addEquipmentReportGenerator({},'gen_1',period);
    assert.ok(c.getEquipmentReportItems(period).some(item=>item.uniqueId==='gen_1'));
    assert.equal(JSON.parse(values.get(storageKey)).gen_1.nextFuel,'10');assert.equal(JSON.parse(values.get(storageKey)).gen_1.serialNumber,'HISTORIC');
    assert.equal(c.setEquipmentReportItemIncluded('pump_1',false,period),true);
});

test('All equipment categories can be removed and restored only in the selected report, retaining every value',()=>{
    const {c,values,inventory,period,storageKey,setInputs}=fixture();
    for (const [id,category] of [['web_1','Webasto'],['heat_1','Теплова пушка'],['saw_1','Бензопила']]) {
        inventory.push({uniqueId:id,category,model:category,subdivision:'ВТО',fuelType:'ДП'});
    }
    const registry=JSON.stringify(inventory);
    for (const item of inventory) {
        const original={serialNumber:'SN-'+item.uniqueId,p1Fuel:'25',p2Oil:'3',nextFuel:'10'};
        const data=JSON.parse(values.get(storageKey)||'{}');data[item.uniqueId]=original;
        values.set(storageKey,JSON.stringify(data));
        setInputs([[item.uniqueId,'p1Fuel','30']]);
        assert.equal(c.setEquipmentReportItemIncluded(item.uniqueId,false,period),true);
        assert.ok(!c.getEquipmentReportItems(period).some(row=>row.uniqueId===item.uniqueId));
        assert.ok(c.getEquipmentReportItems('01.11-10.11').some(row=>row.uniqueId===item.uniqueId));
        setInputs([]);
        assert.equal(c.setEquipmentReportItemIncluded(item.uniqueId,true,period),true);
        assert.ok(c.getEquipmentReportItems(period).some(row=>row.uniqueId===item.uniqueId));
        assert.deepEqual(JSON.parse(values.get(storageKey))[item.uniqueId],{...original,p1Fuel:'30',_excluded:false});
    }
    assert.equal(JSON.stringify(inventory),registry);
    assert.equal(c.setEquipmentReportItemIncluded('unknown',false,period),false);
    const readOnly=fixture('user');
    assert.equal(readOnly.c.setEquipmentReportItemIncluded('pump_1',false,readOnly.period),false);
    assert.equal(readOnly.values.size,0);
});
test('All save paths preserve filtered/excluded rows, custom metadata and serial edits',()=>{
    for(const method of ['saveCurrentEquipmentReportSilently','saveEquipmentReportData','input']){
        const {c,values,listeners,storageKey,setInputs}=fixture();
        const before={gen_1:{p1Fuel:'10'},pump_1:{p1Fuel:'99',serialNumber:'KEEP'},report_gen_saved:{_equipment:{category:'Генератор',model:'CUSTOM'},_excluded:true,nextFuel:'8'}};
        values.set(storageKey,JSON.stringify(before));setInputs([['gen_1','p1Fuel','20'],['gen_1','serialNumber','EDIT-001']]);
        if(method==='input')listeners.input({target:{classList:{contains:()=>true}}});else c[method]();
        const after=JSON.parse(values.get(storageKey));assert.deepEqual(after.pump_1,before.pump_1);assert.deepEqual(after.report_gen_saved,before.report_gen_saved);assert.equal(after.gen_1.p1Fuel,'20');assert.equal(after.gen_1.serialNumber,'EDIT-001');
    }
});
test('Read-only roles cannot add or exclude report rows, and malformed reports are not overwritten',()=>{
    const f=fixture('user');assert.equal(f.c.addEquipmentReportGenerator({model:'NO'},'',f.period),false);assert.equal(f.c.setEquipmentReportGeneratorIncluded('gen_1',false,f.period),false);f.c.saveEquipmentReportData();assert.equal(f.values.size,0);
    const other=fixture();other.values.set(other.storageKey,'[]');assert.throws(()=>other.c.addEquipmentReportGenerator({model:'NEW'},'',other.period));assert.equal(other.values.get(other.storageKey),'[]');
});

test('Generator suggestions search inventory names, serials and units without mixing other categories',()=>{
    const {c,inventory,period}=fixture();
    inventory[0].model='Hyundai HHY 10050SI';
    inventory.push({uniqueId:'gen_2',category:'Генератор',model:'Hyundai HHY 10050SI',subdivision:'ВТО',fuelType:'АБ',serialNumber:'SECOND-02'});
    inventory.push({uniqueId:'gen_3',category:'Генератор',model:'Hyundai DESTROYED',note:'Знищено'});
    assert.equal(c.searchEquipmentReportGenerators(period,'  HYUNDAI  ').length,2);
    assert.equal(c.searchEquipmentReportGenerators(period,'second-02')[0].uniqueId,'gen_2');
    assert.equal(c.searchEquipmentReportGenerators(period,'ВТО')[0].uniqueId,'gen_2');
    assert.equal(c.searchEquipmentReportGenerators(period,'PUMP').length,0);
});

test('Selecting an inventory generator edits the existing report row and keeps financial data and inventory intact',()=>{
    const {c,inventory,period,values,storageKey}=fixture();
    values.set(storageKey,JSON.stringify({gen_1:{p1Fuel:'25',nextFuel:'10'}}));
    const id=c.addEquipmentReportGenerator({serialNumber:'REPORT-001',model:'GEN updated',subdivision:'ВТО'},'gen_1',period);
    assert.equal(id,'gen_1');assert.equal(c.getEquipmentReportItems(period).length,2);
    const stored=JSON.parse(values.get(storageKey));assert.equal(stored.gen_1.p1Fuel,'25');assert.equal(stored.gen_1.nextFuel,'10');
    assert.equal(c.getEquipmentReportItems(period)[0].model,'GEN updated');
    assert.equal(c.getEquipmentReportItems(period)[0].serialNumber,'REPORT-001');assert.equal(c.getEquipmentReportItems(period)[0].subdivision,'ВТО');
    assert.equal(inventory[0].model,'GEN');assert.equal(inventory[0].rawItem.serialNumber,'GEN-001');
    assert.equal(c.getEquipmentReportItems('01.11-10.11')[0].serialNumber,'GEN-001');
    assert.equal(c.searchEquipmentReportGenerators(period,'GEN')[0].sourceModel,'GEN');
});

test('Identical models and serials create independent report rows in every equipment category',()=>{
    const {c,period,inventory,values,storageKey}=fixture();
    const original=JSON.stringify(inventory), ids=[];
    for (const category of ['Генератор','Webasto','Теплова пушка','Бензопила','Помпа']) {
        for (let i=0;i<3;i++) ids.push(c.addEquipmentReportGenerator({category,model:'GEN',serialNumber:'GEN-001'},'',period));
        assert.equal(c.searchEquipmentReportGenerators(period,'GEN-001',category).length,category==='Генератор'?4:3);
    }
    assert.equal(new Set(ids).size,15);assert.equal(c.getEquipmentReportItems(period).length,17);
    assert.equal(c.getEquipmentReportItems('01.11-10.11').length,2);assert.equal(JSON.stringify(inventory),original);
    const first=ids[0],second=ids[1],data=JSON.parse(values.get(storageKey));data[first].p1Fuel='25';data[second].p1Fuel='10';values.set(storageKey,JSON.stringify(data));
    c.addEquipmentReportGenerator({subdivision:'ВТО'},first,period);
    c.setEquipmentReportItemIncluded(first,false,period);
    assert.ok(c.getEquipmentReportItems(period).some(item=>item.uniqueId===second));
    c.setEquipmentReportItemIncluded(first,true,period);
    const saved=JSON.parse(values.get(storageKey));assert.equal(saved[first].p1Fuel,'25');assert.equal(saved[second].p1Fuel,'10');
    assert.equal(c.getEquipmentReportItems(period).find(item=>item.uniqueId===second).subdivision,'');
});

test('Suggestions identify excluded rows and restore their original financial values',()=>{
    const {c,period,values,storageKey}=fixture();
    values.set(storageKey,JSON.stringify({gen_1:{_excluded:true,p1Fuel:'42',serialNumber:'SN42',_equipment:{serialNumber:'SN42'}}}));
    const option=c.searchEquipmentReportGenerators(period,'SN42')[0];assert.equal(option.status,'restore');assert.equal(option.fromInventory,true);
    c.addEquipmentReportGenerator({},option.uniqueId,period);
    assert.equal(c.searchEquipmentReportGenerators(period,'SN42')[0].status,'edit');assert.equal(JSON.parse(values.get(storageKey)).gen_1.p1Fuel,'42');
});

test('Report searches combine subdivision, partial model and partial serial, ignoring case and excluding removed rows',()=>{
    const {c,inventory,period,values,storageKey}=fixture();
    inventory.push({uniqueId:'web_1',category:'Webasto',model:'Webasto Air TOP',subdivision:'ВТО',serialNumber:'WF-8002-A'});
    inventory.push({uniqueId:'saw_1',category:'Бензопила',model:'STIHL MS 180',subdivision:'',serialNumber:'ABC-123'});
    values.set(storageKey,JSON.stringify({pump_1:{serialNumber:'REPORT-99',_equipment:{serialNumber:'REPORT-99'}},gen_1:{_excluded:true}}));
    const items=c.getEquipmentReportItems(period);
    assert.equal(c.filterEquipmentReportItems(items,'ВТО',' air ','wf-8')[0].uniqueId,'web_1');
    assert.equal(c.filterEquipmentReportItems(items,'ВТО','air','9').length,0);
    assert.equal(c.filterEquipmentReportItems(items,'all','','report-')[0].uniqueId,'pump_1');
    assert.equal(c.filterEquipmentReportItems(items,'__unassigned__','stihl','abc')[0].uniqueId,'saw_1');
    assert.equal(c.filterEquipmentReportItems(items,'all','GEN').length,0);
    assert.equal(c.filterEquipmentReportItems(items).length,3);
});

test('Changing search filters saves pending edits and preserves rows hidden by previous searches',()=>{
    const {c,values,storageKey,setInputs}=fixture();
    values.set(storageKey,JSON.stringify({gen_1:{p1Fuel:'10'},pump_1:{p1Fuel:'99',serialNumber:'KEEP'}}));
    let renders=0;c.renderEquipmentReportView=()=>{renders++;};
    setInputs([['gen_1','p1Fuel','35'],['gen_1','serialNumber','UPDATED']]);
    c.changeEquipmentReportFilter('model','PUMP');
    setInputs([['pump_1','p1Fuel','101']]);
    c.changeEquipmentReportFilter('serial','KEEP');
    const saved=JSON.parse(values.get(storageKey));
    assert.equal(saved.gen_1.p1Fuel,'35');assert.equal(saved.gen_1.serialNumber,'UPDATED');
    assert.equal(saved.pump_1.p1Fuel,'101');assert.equal(saved.pump_1.serialNumber,'KEEP');assert.equal(renders,2);
    const readOnly=fixture('user');readOnly.c.renderEquipmentReportView=()=>{};
    readOnly.c.changeEquipmentReportFilter('model','PUMP');assert.equal(readOnly.values.size,0);
});

test('Waybill search combines with other filters and reads the number saved for the report period', () => {
    const {c, values, storageKey, period} = fixture();
    values.set(storageKey, JSON.stringify({
        gen_1: {waybillNumber: 'ДЛ-057'},
        pump_1: {waybillNumber: 57},
        report_gen_2: {waybillNumber: 'ДЛ-058', _equipment: {
            category: 'Генератор', model: 'GEN', serialNumber: 'GEN-002', subdivision: 'РМТЗ'
        }}
    }));
    const items = c.getEquipmentReportItems(period);
    assert.equal(c.filterEquipmentReportItems(items, 'all', '', '', '57').length, 2);
    assert.equal(c.filterEquipmentReportItems(items, 'РМТЗ', 'gen', '001', 'дл-05')[0].uniqueId, 'gen_1');
    assert.equal(c.filterEquipmentReportItems(items, 'РМТЗ', 'gen', '002', '58')[0].uniqueId, 'report_gen_2');
    assert.equal(c.filterEquipmentReportItems(items, 'РМТЗ', 'gen', '001', '58').length, 0);
    assert.equal(c.filterEquipmentReportItems(c.getEquipmentReportItems('01.12-31.12'), 'all', '', '', '57').length, 0);
});

test('Inline subdivision edits persist per period for inventory and report-only rows and are used by search and generator dialog',()=>{
    const {c,inventory,period,values,storageKey,setInputs,listeners}=fixture();
    const id=c.addEquipmentReportGenerator({model:'CUSTOM',subdivision:'РМТЗ'},'',period);
    const before=JSON.stringify(inventory);
    setInputs([['gen_1','subdivision','НОВИЙ'],['gen_1','p1Fuel','25'],[id,'subdivision','ВТО']]);
    listeners.input({target:{classList:{contains:()=>true}}});
    assert.equal(c.getEquipmentReportItems(period).find(item=>item.uniqueId==='gen_1').subdivision,'НОВИЙ');
    assert.equal(c.getEquipmentReportItems(period).find(item=>item.uniqueId===id).subdivision,'ВТО');
    assert.equal(c.searchEquipmentReportGenerators(period,'НОВИЙ')[0].uniqueId,'gen_1');
    assert.equal(c.filterEquipmentReportItems(c.getEquipmentReportItems(period),'НОВИЙ').length,1);
    assert.equal(JSON.parse(values.get(storageKey)).gen_1.p1Fuel,'25');
    assert.equal(c.getEquipmentReportItems('01.11-10.11')[0].subdivision,'РМТЗ');
    assert.equal(JSON.stringify(inventory),before);
    setInputs([]);c.addEquipmentReportGenerator({subdivision:'ШТАБ'},'gen_1',period);
    assert.equal(c.getEquipmentReportItems(period)[0].subdivision,'ШТАБ');
    setInputs([['gen_1','subdivision','']]);c.saveCurrentEquipmentReportSilently();
    assert.equal(c.getEquipmentReportItems(period)[0].subdivision,'');
    assert.equal(c.filterEquipmentReportItems(c.getEquipmentReportItems(period),'__unassigned__')[0].uniqueId,'gen_1');
});

test('Equipment report always groups new and restored rows by category without changing data or order within groups',()=>{
    const {c,inventory,period,values,storageKey}=fixture();
    inventory.unshift({uniqueId:'web_1',category:'Webasto',model:'WEB'});
    inventory.push({uniqueId:'heat_1',category:'Теплова пушка',model:'HEAT'},{uniqueId:'saw_1',category:'Бензопила',model:'SAW'});
    const registry=JSON.stringify(inventory);
    const extraPump=c.addEquipmentReportGenerator({category:'Помпа',model:'PUMP'},'',period);
    const extraGen=c.addEquipmentReportGenerator({model:'GEN'},'',period);
    const extraWeb=c.addEquipmentReportGenerator({category:'Webasto',model:'WEB'},'',period);
    const expected=['gen_1',extraGen,'web_1',extraWeb,'heat_1','saw_1','pump_1',extraPump];
    const before=values.get(storageKey);
    assert.deepEqual(Array.from(c.getEquipmentReportItems(period),item=>item.uniqueId),expected);
    assert.equal(values.get(storageKey),before);assert.equal(JSON.stringify(inventory),registry);
    c.setEquipmentReportItemIncluded(extraGen,false,period);
    assert.deepEqual(Array.from(c.getEquipmentReportItems(period),item=>item.uniqueId),expected.filter(id=>id!==extraGen));
    c.setEquipmentReportItemIncluded(extraGen,true,period);
    assert.deepEqual(Array.from(c.getEquipmentReportItems(period),item=>item.uniqueId),expected);
    assert.deepEqual(Array.from(c.getEquipmentReportItems(period,true),item=>item.uniqueId),expected);
});

 test('Numbered report filter combines with category and treats whitespace as missing without losing zero',()=>{
 const {c}=fixture();
 const rows=[{category:'Генератор',model:'A',waybillNumber:'  '},{category:'Генератор',model:'B',waybillNumber:0},{category:'Помпа',model:'C',waybillNumber:'153'}];
 assert.equal(c.filterEquipmentReportItems(rows).length,3);
 assert.equal(c.filterEquipmentReportItems(rows,'all','','','','all',true).length,2);
 assert.equal(c.filterEquipmentReportItems(rows,'all','','','','Генератор',true)[0].model,'B');
 const {values}=fixture();
 let saves=0,renders=0;c.saveCurrentEquipmentReportSilently=()=>saves++;c.renderEquipmentReportView=()=>renders++;
 c.toggleEquipmentReportNumberedOnly();assert.equal(c.equipmentReportNumberedOnly(),true);
 c.toggleEquipmentReportNumberedOnly();assert.equal(c.equipmentReportNumberedOnly(),false);
 assert.equal(saves,2);assert.equal(renders,2);
});
