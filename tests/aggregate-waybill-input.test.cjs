const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

function element(tag='div') {
    const selectors={}, events={};
    return {tag,style:{},value:'',children:[],events,selectors,
        append(child){this.children.push(child)},
        replaceChildren(...children){this.children=children},
        querySelector(selector){
            if (!selectors[selector]) { selectors[selector]=element(); if(selector==='[type=month]')selectors[selector].value='2026-12'; }
            return selectors[selector];
        },
        addEventListener(name,fn){events[name]=fn},
        showModal(){this.shown=true},close(){this.closed=true;events.close?.()},remove(){this.removed=true}};
}
function fixture(items,query='') {
    const fields={
        'agg-waybill-number':{value:query},
        'agg-waybill-options':element('datalist'),
        'agg-waybill-status':{textContent:''}
    };
    const body=element('body');let saves=0, reportReads=[];
    const c={console,URLSearchParams,Date,Intl,
        location:{href:'http://localhost/',pathname:'/',hash:''},
        document:{getElementById:id=>fields[id]||null,createElement:element,body,addEventListener(){}},
        addEventListener(){},
        equipmentReportEscape:value=>String(value??''),
        equipmentReportPeriod:()=> '01.12-31.12',
        equipmentFullMonth:period=>period.includes('11')?'01.11-30.11':'01.12-31.12',
        equipmentHoursMonth:period=>({month:period.includes('11')?'2026-11':'2026-12'}),
        saveCurrentEquipmentReportSilently(){},
        getEquipmentReportItems:period=>{reportReads.push(period);return items;},
        saveAggCalcState(){saves++}
    };c.window=c;vm.createContext(c);
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../equipment_work_sheet.js'),'utf8'),c);
    return {c,fields,body,reportReads,get saves(){return saves}};
}
const item=(id,number,model='Generator')=>({uniqueId:id,waybillNumber:number,model,serialNumber:'S-'+id,subdivision:'Unit'});

test('Inline suggestions use the current equipment report and omit blank waybill numbers',()=>{
    const f=fixture([item('a','160'),item('b','001'),item('c','')]);
    f.c.refreshAggregateWaybillOptions();
    assert.deepEqual(f.fields['agg-waybill-options'].children.map(o=>o.value),['160','001']);
    assert.equal(f.fields['agg-waybill-status'].textContent,'');
    assert.deepEqual(f.reportReads,['01.12-31.12']);
});
test('Exact entered number opens the correct equipment and month without a chooser',()=>{
    const f=fixture([item('a','16'),item('b','160')],' 160 ');
    f.c.openAggregateWaybillChooser();
    const p=new URLSearchParams(f.c.location.hash.split('?')[1]);
    assert.equal(p.get('id'),'b');assert.equal(p.get('month'),'2026-12');
    assert.equal(f.fields['agg-waybill-number'].value,'160');
    assert.equal(f.saves,1);assert.equal(f.body.children.length,0);
});
test('Duplicate numbers require choosing equipment and do not include a partial number',()=>{
    const f=fixture([item('a','16','Model A'),item('b','16','Model B'),item('c','160')],'16');
    f.c.openAggregateWaybillChooser();
    assert.equal(f.c.location.hash,'');
    const dialog=f.body.children[0], buttons=dialog.querySelector('[data-sheet-options]').children;
    assert.equal(buttons.length,2);assert.match(buttons[0].textContent,/Model A/);
    buttons[1].onclick();
    assert.equal(new URLSearchParams(f.c.location.hash.split('?')[1]).get('id'),'b');
});
test('Unknown numbers keep the entered search visible and never open a random equipment',()=>{
    const f=fixture([item('a','160')],'999');f.c.openAggregateWaybillChooser();
    assert.equal(f.c.location.hash,'');
    const dialog=f.body.children[0];
    assert.equal(dialog.querySelector('[type=search]').value,'999');
    assert.match(dialog.querySelector('[data-sheet-options]').textContent,/не знайдено/);
});
test('Leading zeros are significant; alphanumeric and malicious input are not injected as HTML',()=>{
    const f=fixture([item('a','001'),item('b','1'),item('c','DL-5')]);
    assert.equal(f.c.aggregateWaybillMatches([item('a','001'),item('b','1')],'001')[0].uniqueId,'a');
    assert.equal(f.c.aggregateWaybillMatches([item('c','DL-5')],' dl-5 ')[0].uniqueId,'c');
    f.fields['agg-waybill-number'].value='"><img src=x onerror=alert(1)>';
    f.c.openAggregateWaybillChooser();
    const d=f.body.children[0];assert.ok(!d.innerHTML.includes('<img'));
    assert.equal(d.querySelector('[type=search]').value,f.fields['agg-waybill-number'].value);
});
test('The input is next to the existing button, Enter submits, and its text survives calculator saves',()=>{
    const source=fs.readFileSync(path.join(__dirname,'../aggregates_calc.js'),'utf8');
    assert.match(source,/onclick="openAggregateWaybillChooser\(\)"[\s\S]*?id="agg-waybill-number"/);
    assert.match(source,/onkeydown="if\(event.key === 'Enter'\)/);
    const fields={'agg-waybill-number':{value:'001'}};let state;
    const c={console,document:{getElementById:id=>fields[id]||null},localStorage:{getItem:()=>null,setItem:(k,v)=>state=JSON.parse(v)}};
    c.window=c;vm.createContext(c);vm.runInContext(source,c);c.saveAggCalcState();
    assert.equal(state.waybillNumber,'001');
});
