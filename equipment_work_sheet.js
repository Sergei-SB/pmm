/* Individual aggregate work sheets, linked by stable equipment id and report month. */
const aggregateSheetRound = value => Math.round((Number(value) + 1e-10) * 100) / 100;
function aggregateSheetReceipts(row, month) {
    const entries = [], problems = [];
    for (let group = 1; group <= 3; group++) {
        const raw = String(row[`p${group}Fuel`] ?? '').trim();
        if (!raw || evaluateExpression(raw) === 0) continue;
        const dates = equipmentSummaryDates(row[`p${group}Date`], month.slice(0,4));
        const amounts = raw.split('+').map(value => evaluateExpression(value));
        if (amounts.length !== dates.length || !dates.length) {
            problems.push(`Заправка ${group}: кількість сум і дат не збігається. Уточніть запис у звіті.`); continue;
        }
        dates.forEach((date,index) => {
            const iso = typeof date === 'string' ? date : date.iso;
            if (!iso || !iso.startsWith(month+'-')) { problems.push(`Заправка ${group}: дата не належить вибраному місяцю.`); return; }
            entries.push({date:iso,amount:aggregateSheetRound(amounts[index])});
        });
    }
    return {entries:entries.sort((a,b)=>a.date.localeCompare(b.date)),problems};
}
function aggregateSheetCalculate(state, receipts, rate) {
    const days = new Date(Date.UTC(Number(state.month.slice(0,4)),Number(state.month.slice(5)),0)).getUTCDate();
    const rows = [], errors = [];
    let balance = Number(state.opening)||0, totalFuel=0,totalHours=0,totalOil=0,totalReceived=0;
    const limit = Number(state.maxDailyHours ?? 12);
    if(!Number.isFinite(limit)||limit<=0||limit>12)errors.push('Ліміт часу має бути більшим за 0 та не перевищувати 12 м/г.');
    for(let day=1;day<=days;day++) {
        const date=state.month+'-'+String(day).padStart(2,'0');
        const hours=Number(String(state.hours?.[date]??'').replace(',','.'));
        const oil=Number(String(state.oil?.[date]??'').replace(',','.'));
        if(hours<0||hours>limit||!Number.isFinite(hours)||Math.abs(hours*100-Math.round(hours*100))>1e-7||oil<0||!Number.isFinite(oil)) errors.push(`${date}: вкажіть від 0 до ${limit} м/г, до сотих, та невід’ємне мастило.`);
        const received=aggregateSheetRound(receipts.filter(r=>r.date===date).reduce((sum,r)=>sum+r.amount,0));
        const fuel=aggregateSheetRound(hours*rate),start=balance;
        balance=aggregateSheetRound(balance+received-fuel);
        if(balance<0)errors.push(`${date}: витрата перевищує наявне пальне.`);
        totalFuel=aggregateSheetRound(totalFuel+fuel);totalHours=aggregateSheetRound(totalHours+hours);
        totalOil=aggregateSheetRound(totalOil+oil);totalReceived=aggregateSheetRound(totalReceived+received);
        rows.push({date,hours,oil,received,fuel,start,end:balance});
    }
    return {rows,totalFuel,totalHours,totalOil,totalReceived,balance,errors};
}
function aggregateCurrentEquipment(item,inventory){
    const serial=v=>String(v??'').normalize('NFKC').toUpperCase().replace(/\s+/g,'');
    const key=serial(item.serialNumber);
    const rows=inventory.filter(e=>e.category===item.category);
    const exact=rows.find(e=>e.id!=null&&(item.uniqueId===e.category+'_'+e.id||item.uniqueId===({Генератор:'gen',Webasto:'web','Теплова пушка':'heat',Бензопила:'saw',Помпа:'pump',Бензомолот:'hammer'})[e.category]+'_'+e.id));
    if(exact&&(!key||!serial(exact.serialNumber)||serial(exact.serialNumber)===key))return exact;
    const matches=key?rows.filter(e=>serial(e.serialNumber)===key):[];
    return matches.length===1?matches[0]:undefined;
}
function aggregateApplyInventoryRates(initial,original){
    const rate=aggregateInventoryNumber(original?.consumption);
    if(rate>0)initial.customCons=String(rate);
    const oil=String(original?.oilNorm10Days??'').trim().replace(',','.');
    if(/^\d+(?:\.\d*)?$/.test(oil))initial.customOil=String(aggregateInventoryNumber(oil));
}
function aggregateSheetInventoryRate(item, inventory) {
    const categoryItems = inventory.filter(row => row.category === item.category);
    const exact = categoryItems.find(row => `${row.category}_${row.id}` === item.uniqueId);
    if (exact) return aggregateInventoryNumber(exact.consumption);
    const serial = value => String(value ?? '').normalize('NFKC').trim().toUpperCase().replace(/\s+/g,'');
    const key = serial(item.serialNumber);
    const matches = key ? categoryItems.filter(row => serial(row.serialNumber) === key) : [];
    if (matches.length === 1) return aggregateInventoryNumber(matches[0].consumption);
    return aggregateInventoryNumber(item.consumption ?? item.rawItem?.consumption);
}
function aggregateSheetSaveReport(data,id,state,result,canEdit) {
    if(!canEdit)throw Error('Для цієї ролі редагування звіту недоступне.');
    if(result.errors.length)throw Error(result.errors.join('\n'));
    const next=JSON.parse(JSON.stringify(data));
    const row=next[id]||={};
    row.nextFuel=String(result.balance);
    row.spentFuel=String(result.totalFuel);
    row.spentOil=String(result.totalOil);
    row._workSheet={...state,totalFuel:result.totalFuel,totalHours:result.totalHours,totalOil:result.totalOil,updatedAt:new Date().toISOString()};
    return next;
}

function aggregateWaybillMatches(items, number) {
    const normalize = value => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase('uk-UA').replace(/^(?:no|#)\s*(?=\d)/u,'').replace(/^0+(?=\d+$)/,'');
    const query = normalize(number);
    if (!query) return [];
    const exact = items.filter(item => normalize(item.waybillNumber) === query);
    if (exact.length) return exact;
    // Previous number confirmed for this specific December sheet only.
    const previousNumbers = {'2026-12:web_40:126':'124'};
    return items.filter(item => previousNumbers[[item.waybillMonth,item.uniqueId,normalize(item.waybillNumber)].join(':')] === query ||
        item.alternateNumbers?.some(value=>normalize(value)===query) ||
        normalize(item.serialNumber)===query);
}

function aggregateDirectWaybill(items,number) {
    const matches = aggregateWaybillMatches(items, number);
    const services = new Set(matches.map(item => String(item.service ?? item.rawItem?.service ?? '').normalize('NFKC').toLocaleLowerCase('uk-UA').replace(/\s+/g,' ').trim()));
    const newest=matches.reduce((m,row)=>row.waybillMonth>m?row.waybillMonth:m,'');
    if (services.size > 1 || new Set(matches.filter(row=>(row.waybillMonth||'')===newest).map(row=>row.uniqueId)).size>1) return null;
    return matches.sort((a,b)=>String(b.waybillMonth||'').localeCompare(String(a.waybillMonth||'')))[0]||null;
}

function aggregateSharedRecord(key,localValue,snapshot,pending) {
    const change=pending?.[key];
    if(change&&!change.blocked&&!change.deleted)return localValue;
    const record=snapshot?.[key];
    if(!record||record.deleted)return localValue;
    try {return JSON.parse(typeof record==='string'?record:record.value)||localValue;}catch(_){return localValue;}
}

function aggregateSharedWaybills(snapshot) {
    const decode=record=>{if(record?.deleted)return null;try{return JSON.parse(typeof record==='string'?record:record?.value||'null');}catch(_){return null;}};
    const categories={gen:['Генератор','generators_custom_data'],web:['Webasto','webasto_custom_data'],heat:['Теплова пушка','heaters_custom_data'],saw:['Бензопила','chainsaws_custom_data'],pump:['Помпа','pumps_custom_data'],hammer:['Бензомолот','hammers_custom_data']};
    const records=[];
    for(const [key,value]of Object.entries(snapshot||{})){
        if(!key.startsWith('equipment_report_data_'))continue;
        const period=key.slice('equipment_report_data_'.length),month=equipmentHoursMonth(period)?.month;
        if(!month)continue;
        for(const [id,row]of Object.entries(decode(value)||{})){
            if(!row||row._excluded||!String(row.waybillNumber??'').trim())continue;
            const prefix=id.slice(0,id.lastIndexOf('_')),entry=categories[prefix]||Object.values(categories).find(entry=>entry[0]===prefix);
            if(!entry&&!row._equipment?.category)continue;
            const inventory=entry?decode(snapshot[entry[1]]):[];
            const raw=Array.isArray(inventory)?inventory.find(item=>String(item.id)===id.slice(id.lastIndexOf('_')+1)):null;
            const item={...raw,...row._equipment,uniqueId:id,category:row._equipment?.category||entry?.[0],model:row._equipment?.model||raw?.model||id,serialNumber:row._equipment?.serialNumber||raw?.serialNumber||'',waybillNumber:String(row.waybillNumber),waybillMonth:month};
            if(typeof isKesReportEquipment==='function'&&isKesReportEquipment(item))continue;
            records.push(item);
        }
    }
    return records;
}

function aggregateAllWaybills() {
    const periods=new Set([...getSavedEquipmentPeriodsList(),equipmentFullMonth(equipmentReportPeriod())]);
    const seen=new Set(),items=[];
    for(const period of periods){
        const month=equipmentHoursMonth(period)?.month;if(!month)continue;
        for(const item of getEquipmentReportItems(period)){
            if(!String(item.waybillNumber??'').trim())continue;
            const key=month+'|'+item.uniqueId;if(seen.has(key))continue;
            seen.add(key);items.push({...item,waybillMonth:month});
        }
    }
    for(const item of aggregateSharedWaybills(window.pmmSharedStateSnapshot)){
        const key=item.waybillMonth+'|'+item.uniqueId;
        const index=items.findIndex(row=>row.waybillMonth+'|'+row.uniqueId===key);
        if(index<0)items.push(item);
        else {
            const local=items[index];
            const alternateNumbers=[local.waybillNumber,...(local.alternateNumbers||[])].filter(n=>n&&String(n)!==String(item.waybillNumber));
            items[index]={...local,...item,model:item.model===item.uniqueId?local.model:item.model,
                serialNumber:item.serialNumber||local.serialNumber,alternateNumbers};
        }
    }
    return items.sort((a,b)=>b.waybillMonth.localeCompare(a.waybillMonth)||String(a.waybillNumber).localeCompare(String(b.waybillNumber),'uk',{numeric:true}));
}

function aggregateSheetOpening(row,previous) {
    const carried=previous&&!previous._excluded?previous.nextFuel:undefined;
    const present=value=>value!==undefined&&value!==null&&String(value).trim()!=='';
    const value=evaluateExpression(present(carried)?carried:(present(row.prevFuel)?row.prevFuel:0));
    return present(carried)||row._autoCarried?Math.round(value):value;
}

function aggregateMonthPlan(month,all,rate,available) {
    const days=[],future=[],problems=[];
    const last=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).toISOString().slice(0,10);
    let previous='';
    for(const day of all){
        if(day.date.startsWith(month+'-')&&!future.length)days.push(day);
        else if(previous>=last&&day.date===new Date(Date.parse(previous)+86400000).toISOString().slice(0,10))future.push(day);
        else problems.push('Перевірте дати. Перехід можливий лише після останнього дня місяця.');
        previous=day.date;
    }
    const sum=(list,fn)=>aggregateSheetRound(list.reduce((total,d)=>total+fn(d),0));
    const fuel=d=>aggregateSheetRound(d.hours*rate);
    const spent=sum(days,fuel),closing=aggregateSheetRound(available-spent);
    const reserve=sum(future,fuel),after=aggregateSheetRound(closing-reserve);
    if(future.length&&after<0)problems.push('Пального недостатньо для наступного місяця. Перевірте мотогодини.');
    return {days,future,rate,problems,spent,closing,reserve,after,hours:sum(days,d=>d.hours),oil:sum(days,d=>d.oil)};
}
function aggregateSheetClosingBalance(calc) {
    if(Number.isFinite(calc?.monthClosing))return calc.monthClosing;
    let closing=null;
    for(const row of calc?.rows||[]){
        if(closing!==null&&Object.hasOwn(row,'days')&&!(Number(row.days)>0)&&!(Number(row.rec)>0))continue;
        if(row.end===undefined||row.end===null||String(row.end).trim()==='')continue;
        const value=Number(String(row.end).replace(',','.'));
        if(!Number.isFinite(value)||value<0)return null;
        closing=value;
    }
    return closing;
}

function aggregateSheetCanUnlock(role) { return ['developer','dev','admin','moderator','user'].includes(role); }

function aggregateSheetCanSaveToReport(role) {return role==='developer'||role==='dev';}
function aggregateSheetCanUnlockMonth(role) {return ['admin','developer','dev'].includes(role);}
function aggregateSheetCanUseRowLock(role,editable,locked) {
    if(!editable)return aggregateSheetCanUnlockMonth(role);
    return !locked||aggregateSheetCanUnlock(role);
}
function aggregateSheetMonthLocked(month,unlocks) {
    return Object.hasOwn(unlocks||{},month)?unlocks[month]!==true:month==='2026-11';
}
function aggregateSheetSetMonthLock(report,locked) {
    const next=JSON.parse(JSON.stringify(report));
    for(const row of Object.values(next)){
        if(!row||typeof row!=='object'||Array.isArray(row))continue;
        row._periodLocked=locked;row._monthUnlocked=!locked;
    }
    return next;
}

function aggregateSheetCanEdit(role,month,today) {
    return !['user','moderator'].includes(role)||month>=today;
}

function aggregateRepairMonthlySchedule(calc,month,opening,protectedSheet=false) {
    if(protectedSheet||!Array.isArray(calc?.rows))return calc;
    const next=JSON.parse(JSON.stringify(calc));
    const active=next.rows.filter(row=>Number(row.days)>0||Number(row.rec)>0);
    const foreign=active.filter(row=>/^\d{2}\.\d{2}$/.test(row.receiptDate||'')&&row.receiptDate.slice(3)!==month.slice(5));
    let moved=false;
    if(foreign.length&&foreign.length===active.filter(row=>row.receiptDate).length){
        for(const row of next.rows){
            const match=/^(\d{2})\.(\d{2})$/.exec(row.receiptDate||'');
            if(!match)continue;
            const date=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1,Number(match[1])));
            if(date.toISOString().slice(0,7)!==month)return calc;
            row.receiptDate=match[1]+'.'+month.slice(5);moved=true;
        }
    }
    const values=Object.values(next.manualMotoHours||{}).map(Number).filter(Number.isFinite);
    const uniform=values.length>1&&values.some(value=>value>0)&&values.every(value=>Math.abs(value-values[0])<0.000001);
    if(moved||(next.scheduleRepairVersion!==1&&next.isVerification&&(!values.length||uniform))){
        next.isVerification=false;next.manualMotoHours={};next.periodRandomSeeds={};delete next.calculatedDays;
    }
    next.scheduleRepairVersion=1;
    if(Number(opening)>0&&next.rows[0]?.receiptDate==='01.'+month.slice(5)&&!Number(next.rows[0].rec)&&Number(next.rows[0].days)>0&&next.rows[1]?.receiptDate){
        next.rows[0].openingBalancePeriod=true;next.rows[0].end='0';next.rows[0].spent=String(opening);next.rows[0].manualEnd=true;
    }
    return next;
}

function aggregateLockSnapshot(child,calc,plan,index){
    const days=(plan?.days||[]).concat(plan?.future||[]);
    const first=child.aggregateFirstDatedRow(),locks={};
    let pos=0;
    for(let i=1;i<=index;i++){
        const count=child.aggregateScheduledDays(i,first);
        if(i===index||(index===2&&i===1&&child._openingBalancePeriod)){
            const hours={};
            for(let d=0;d<count;d++){
                const h=days[pos+d]?.hours;
                if(!Number.isFinite(h))return null;
                hours[i+'_'+d]=h;
            }
            const row={...calc.rows[i-1]};
            for(const prop of ['days','start','rec','end','spent','receiptDate']){
                const input=child.document.getElementById('b-'+(prop==='receiptDate'?'receipt-date':prop)+'-'+i);
                if(input)row[prop]=input.value;
                if(prop==='end'&&input)row.manualEnd=input.dataset.manualEnd==='true';
            }
            locks[i]={row,hours};
        }
        pos+=count;
    }
    return locks;
}

function aggregateRepairOpeningBlock(calc,month,opening) {
    if(!calc?.rows?.[0]?.openingBalancePeriod)return calc;
    const match=/^(\d{2})\.(\d{2})$/.exec(calc.rows[1]?.receiptDate||'');
    if(!match||match[2]!==month.slice(5)||Number(match[1])<=1)return calc;
    const next=JSON.parse(JSON.stringify(calc));
    Object.assign(next.rows[0],{days:String(Number(match[1])-1),start:String(opening),receiptDate:'01.'+match[2],rec:'',end:'0',spent:String(opening),manualEnd:true});
    next.rows[1].start='0';
    return next;
}

function aggregateOpeningPeriod(calc,month) {
    if(!Array.isArray(calc?.rows)||calc.rows[0]?.openingBalancePeriod)return null;
    const first=calc.rows[0],opening=Number(String(first.start||0).replace(',','.'));
    const match=/^(\d{2})\.(\d{2})$/.exec(first.receiptDate||'');
    if(!(opening>0)||!match||match[2]!==month.slice(5)||Number(match[1])<=1)return null;
    if(calc.rows.slice(6).some(row=>Number(row.days)>0||Number(row.rec)>0))return null;
    const next=JSON.parse(JSON.stringify(calc));
    next.rows.unshift({days:String(Number(match[1])-1),start:String(opening),rec:'',receiptDate:'01.'+match[2],end:'0',spent:String(opening),manualEnd:true,openingBalancePeriod:true});
    next.rows=next.rows.slice(0,10);next.rows[1].start='0';
    for(const field of ['manualMotoHours','periodRandomSeeds']){
        const shifted={};for(const [key,value]of Object.entries(next[field]||{})){
            const parts=key.split('_');parts[0]=String(Number(parts[0])+1);shifted[parts.join('_')]=value;
        }next[field]=shifted;
    }
    return next;
}

function aggregateSheetRestoreCalculator(draft,saved,seed,sameSource,opening) {
    const valid=value=>value&&Array.isArray(value.rows)&&value.rows.length===10;
    const source=valid(draft)&&(sameSource||!valid(saved))?draft:(valid(saved)?saved:seed);
    const result=JSON.parse(JSON.stringify(source));
    for(const row of result.rows){
        if(Number(row.days)>0&&row.end!==undefined&&row.end!==null&&String(row.end).trim()!=='')row.manualEnd=true;
    }
    result.rows[0].start=String(opening);
    return result;
}

function aggregateSheetTemplateSeed(row,month,opening,rate,oil,receipts) {
    const totals=new Map();
    receipts.forEach(receipt=>totals.set(receipt.date,aggregateSheetRound((totals.get(receipt.date)||0)+receipt.amount)));
    const existing=aggregateSheetCalculate({month,opening,hours:row._workSheet?.hours||{},oil:row._workSheet?.oil||{}},receipts,rate);
    const hasHours=Object.values(row._workSheet?.hours||{}).some(value=>Number(value)>0);
    const dates=[...new Set([month+'-01',...totals.keys()])].sort();
    if(dates.length>10)return {problem:'У звіті понад 10 періодів заправок. Таблиця не може пропустити ці записи.'};
    const rows=dates.map((date,index)=>{
        const next=dates[index+1]||month+'-32';
        const days=existing.rows.filter(day=>day.date>=date&&day.date<next);
        const final=index===dates.length-1;
        return {days:receipts.length||hasHours?String(days.length):'',start:String(days[0]?.start??opening),rec:totals.has(date)?String(totals.get(date)):'',receiptDate:receipts.length||hasHours?date.slice(8)+'.'+date.slice(5,7):'',end:hasHours?String(days.at(-1)?.end??opening):(final&&row.nextFuel!==undefined&&row.nextFuel!==''?String(evaluateExpression(row.nextFuel)):''),manualEnd:!hasHours&&final&&row.nextFuel!==undefined&&row.nextFuel!==''};
    });
    while(rows.length<10)rows.push({days:'',start:'',rec:'',receiptDate:'',end:''});
    return {selectedAggIndex:'custom',customCons:String(rate),customOil:String(oil),maxDailyHours:'12',isVerification:hasHours,isIntegerHours:false,manualMotoHours:hasHours?Object.fromEntries(dates.flatMap((date,index)=>existing.rows.filter(d=>d.date>=date&&d.date<(dates[index+1]||month+'-32')).map((day,d)=>[`${index+1}_${d}`,day.hours]))):{},rows};
}
function aggregateSheetTemplateData(calc,latest,month) {
    if(!(latest.rate>0))throw Error('Вкажіть коректний розхід пального.');
    const numeric=(value,label)=>{
        const text=String(value??'').trim().replace(',','.');
        if(text!==''&&(!/^\d+(?:\.\d*)?$/.test(text)||!Number.isFinite(Number(text))))throw Error('Некоректне значення: '+label);
        return Number(text||0);
    };
    const opening=numeric(calc.rows?.[0]?.start,'залишок на початок');
    const receipts=[];
    for(const [index,row]of (calc.rows||[]).entries()){
        const days=numeric(row.days,'кількість днів');
        if(!Number.isInteger(days)||days>31)throw Error('Кількість днів має бути цілим числом від 0 до 31.');
        const received=numeric(row.rec,'отримано');
        if(received){
            const match=/^(\d{2})\.(\d{2})$/.exec(String(row.receiptDate||''));
            const date=match?month.slice(0,4)+'-'+match[2]+'-'+match[1]:'';
            const parsed=new Date(date+'T00:00:00Z');
            if(!date.startsWith(month+'-')||!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==date)throw Error('Вкажіть справжню дату заправки у вибраному місяці, рядок '+(index+1)+'.');
            receipts.push({date,amount:received});
        }
    }
    const hours={},oil={};
    for(const day of latest.days){
        if(!day.date?.startsWith(month+'-')||Object.hasOwn(hours,day.date))throw Error('Перевірте дати: дні не повинні повторюватися або виходити за межі місяця.');
        hours[day.date]=day.hours;oil[day.date]=day.oil;
    }
    const state={month,opening,rate:latest.rate,maxDailyHours:Number(calc.maxDailyHours||12),hours,oil};
    const result=aggregateSheetCalculate(state,receipts,latest.rate);
    if(result.errors.length)throw Error(result.errors[0]);
    const used=(calc.rows||[]).filter(row=>Number(row.days)>0);
    const final=used.at(-1);
    return {state,receipts};
}
function aggregateSheetApplyReceipts(row,receipts,opening,month) {
    row.prevFuel=String(opening);
    for(let group=1;group<=3;group++){
        const entries=receipts.filter(receipt=>Math.min(3,Math.ceil(Number(receipt.date.slice(8))/10))===group);
        row[`p${group}Fuel`]=entries.map(receipt=>String(receipt.amount)).join('+');
        row[`p${group}Date`]=entries.map(receipt=>receipt.date.slice(8)+','+receipt.date.slice(5,7)+'.').join(' ');
        if(entries.length)row[`p${group}DateYear`]=month.slice(0,4);
    }
}

(() => {
    const esc=value=>equipmentReportEscape(value);
    const fmt=value=>Number(value||0).toFixed(2).replace('.',',');
    const fmtRate=value=>new Intl.NumberFormat('uk-UA',{useGrouping:false,maximumFractionDigits:6}).format(value);
    let current;
    let preparedOpeningState;
    function rateFor(item) {
        return aggregateSheetInventoryRate(item,getAllEquipmentList());
    }
    function reportFingerprint(row) {return JSON.stringify(['prevFuel','p1Fuel','p1Date','p2Fuel','p2Date','p3Fuel','p3Date','nextFuel','_workSheet','_rowLocks','_periodLocked','_monthUnlocked'].map(key=>row?.[key]??null));}
    function openWaybill(item, month) {
        const input = document.getElementById('agg-waybill-number');
        if (input) { input.value = String(item.waybillNumber ?? ''); saveAggCalcState(); }
        location.hash = 'aggregate-work-sheet?' + new URLSearchParams({id:item.uniqueId, month});
    }
    window.refreshAggregateWaybillOptions = function() {
        const options = document.getElementById('agg-waybill-options');
        if (!options) return;
        const status = document.getElementById('agg-waybill-status');
        try {

            const period = equipmentFullMonth(equipmentReportPeriod());
            const items = aggregateAllWaybills();
            options.replaceChildren();
            for (const item of items) {
                const option = document.createElement('option');
                option.value = String(item.waybillNumber);
                option.label = [item.waybillMonth, item.model, item.serialNumber, item.subdivision].filter(Boolean).join(' — ');
                options.append(option);
            }
            if (status) status.textContent = items.length
                ? ''
                : `У «Звіті по обладнанню» за ${period} ще немає номерів Д/Л.`;
        } catch (_) {
            options.replaceChildren();
            if (status) status.textContent = 'Не вдалося прочитати номери. Перевірте «Звіт по обладнанню».';
        }
    };
    window.openAggregateWaybillChooser = async function() {
        const requestedNumber=document.getElementById('agg-waybill-number')?.value.trim()||'';
        const status=document.getElementById('agg-waybill-status');
        if(window._aggregateWaybillSearchBusy)return;
        window._aggregateWaybillSearchBusy=true;
        try {
            if(status)status.textContent='Шукаю лист у спільній базі…';
            if(typeof window.refreshPmmSharedState==='function')await window.refreshPmmSharedState();
        }catch(error){if(status)status.textContent=error.message;return;}
        finally{window._aggregateWaybillSearchBusy=false;}
        if(status)status.textContent='';

        const period=equipmentFullMonth(equipmentReportPeriod());
        const monthInfo=equipmentHoursMonth(period);
        if (!monthInfo) return;
        const initialQuery=requestedNumber;
        const available=aggregateAllWaybills(); const direct=aggregateDirectWaybill(available,initialQuery);
        if(direct){openWaybill(direct,direct.waybillMonth);return;}
        if(initialQuery&&!aggregateWaybillMatches(available,initialQuery).length){
            const status=document.getElementById('agg-waybill-status');
            if(status)status.textContent='Лист № '+initialQuery+' не знайдено у збережених звітах.';
            return;
        }
        const dialog=document.createElement('dialog');dialog.style.cssText='width:min(760px,90vw);border:1px solid #bdc3c7;border-radius:6px;padding:20px';
        dialog.innerHTML=`<h2>За № агрегатного листа</h2><label>Місяць <input type="month" aria-label="Фільтр за місяцем (порожньо — усі)"></label><small> Усі місяці бази. Можна обрати окремий місяць.</small><p><input type="search" placeholder="№ А/Л, модель, серійний номер або підрозділ" aria-label="Пошук агрегатного листа" style="width:100%;padding:8px;box-sizing:border-box"></p><div style="max-height:55vh;overflow:auto" data-sheet-options></div><p><button type="button" class="action-btn" data-close>Закрити</button></p>`;
        dialog.querySelector('[type=search]').value=initialQuery;
        const render=()=>{
            const month=dialog.querySelector('[type=month]').value;
            const report=equipmentFullMonth('01.'+month.slice(5)+'.'+month.slice(0,4));
            const query=dialog.querySelector('[type=search]').value.toLocaleLowerCase().trim();
            const allItems=available.filter(item=>!month||item.waybillMonth===month);
            const exact=aggregateWaybillMatches(allItems,query);
            const items=exact.length ? exact : allItems.filter(item=>[item.waybillNumber,item.model,item.serialNumber,item.subdivision,item.service ?? item.rawItem?.service].join(' ').toLocaleLowerCase().includes(query));
            const box=dialog.querySelector('[data-sheet-options]');box.replaceChildren();
            for(const item of items){
                const button=document.createElement('button');button.type='button';button.className='action-btn';button.style.cssText='display:block;width:100%;margin:5px 0;text-align:left';
                button.textContent=`${item.waybillMonth} · № ${item.waybillNumber||'не вказано'} · ${item.service || item.rawItem?.service || 'Без служби'} · ${item.model} · ${item.serialNumber||'без серійного номера'} · ${item.subdivision||'Без підрозділу'}`;
                button.onclick=()=>{
                    dialog.close();openWaybill(item,item.waybillMonth);
                };box.append(button);
            }
            if(!items.length)box.textContent='За цим пошуком обладнання не знайдено.';
        };
        dialog.addEventListener('input',render);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
        document.body.append(dialog);dialog.showModal();render();
    };
    function openFromHash() {
        current?.persist?.();
        if(!location.hash.startsWith('#aggregate-work-sheet?')) {
            document.getElementById('aggregate-work-sheet-page')?.remove();
            document.body.classList.remove('aggregate-sheet-active');style.remove();current=null;return;
        }
        const params=new URLSearchParams(location.hash.split('?')[1]),id=params.get('id'),month=params.get('month');
        if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))return;
        const period=equipmentFullMonth('01.'+month.slice(5)+'.'+month.slice(0,4));
        const localItem=getEquipmentReportItems(period).find(row=>row.uniqueId===id);
        const sharedItem=aggregateSharedWaybills(window.pmmSharedStateSnapshot).find(row=>row.uniqueId===id&&row.waybillMonth===month);
        const item=sharedItem?{...localItem,...sharedItem,model:sharedItem.model===id?localItem?.model||id:sharedItem.model,
            serialNumber:sharedItem.serialNumber||localItem?.serialNumber}:localItem;
        if(!item){alert('Агрегат не знайдено у вибраному звіті.');return;}
        let syncPending={};try{syncPending=JSON.parse(localStorage.getItem('__sync_pending_v1')||'{}');}catch(_){}
        const report=aggregateSharedRecord('equipment_report_data_'+period,readEquipmentReportData(period),window.pmmSharedStateSnapshot,syncPending),row=report[id]||{};
        const previousPeriod=equipmentFullMonth(period,-1);
        const previous=aggregateSharedRecord('equipment_report_data_'+previousPeriod,readEquipmentReportData(previousPeriod),window.pmmSharedStateSnapshot,syncPending)[id];
        const previousDate=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-2,1));
        const previousMonth=previousDate.toISOString().slice(0,7);
        let previousClosing=null,previousPlan;
        try {previousClosing=aggregateSheetClosingBalance(previousPlan=aggregateSharedRecord('aggregate_waybill_calculator:'+previousMonth+':'+id,JSON.parse(localStorage.getItem('aggregate_waybill_calculator:'+previousMonth+':'+id)||'null'),window.pmmSharedStateSnapshot,syncPending));}catch(_){}
        if(previousPlan?.futureDays?.length||(!previousPlan&&previous?._workSheet?.calculator?.futureDays?.length)){
            previousClosing=equipmentPlanCarry(previousMonth,id,previous,previousPlan)??previousClosing;
        }
        const opening=row._periodLocked?evaluateExpression(row.prevFuel):aggregateSheetOpening(row,previousClosing!==null?{...previous,nextFuel:previousClosing}:previous);
        const receipts=aggregateSheetReceipts(row,month);
        const inventory=getAllEquipmentList();
        const original=aggregateCurrentEquipment(item,inventory);
        const monthLocked=()=>{let unlocks={};try{unlocks=JSON.parse(localStorage.getItem('aggregate_sheet_month_unlocks_v1')||'{}');}catch(_){}return aggregateSheetMonthLocked(month,unlocks);};
        const useInventory=!row._periodLocked&&(!monthLocked()||row._monthUnlocked===true);
        const rate=(useInventory&&aggregateInventoryNumber(original?.consumption))||aggregateInventoryNumber(row._workSheet?.rate)||rateFor(item);
        const oil=aggregateInventoryNumber(original?.oilNorm10Days);
        const base=reportFingerprint(readEquipmentReportData(period)[id]||{});
        const key='aggregate_waybill_calculator:'+month+':'+id;
        const root=document.createElement('section');root.id='aggregate-work-sheet-page';root.className='aggregate-sheet-page';
        const sheetRole=()=>window.getCurrentAppRole?.()??(typeof currentRole!=='undefined'?currentRole:'user');
        const todayMonth=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Kyiv',year:'numeric',month:'2-digit'}).format(new Date());

        const liveReport=()=>{
            let pending={};
            try{pending=JSON.parse(localStorage.getItem('__sync_pending_v1')||'{}');}catch(_){}
            return aggregateSharedRecord('equipment_report_data_'+period,readEquipmentReportData(period),window.pmmSharedStateSnapshot,pending);
        };
        const editable=()=>{const entry=liveReport()[id]||row;return (!monthLocked()||entry._monthUnlocked===true)&&!entry._periodLocked&&aggregateSheetCanEdit(sheetRole(),month,todayMonth());};
        const canEdit=editable();
        document.body.classList.add('aggregate-sheet-active');
        if(!style.isConnected)document.head.append(style);
        document.getElementById(root.id)?.remove();
        document.querySelectorAll('.view-section').forEach(el=>{el.classList.remove('active');el.style.display='none';});
        root.innerHTML=`<div class="sheet-toolbar"><a class="action-btn" style="text-decoration:none" href="${esc(location.pathname)}">До сайту</a><button type="button" class="action-btn" data-template-save ${aggregateSheetCanSaveToReport(sheetRole())?'':'hidden style="display:none!important"'} ${canEdit?'':'disabled'}>💾 Зберегти у звіт</button><form class="sheet-number-search" data-sheet-search><input type="search" aria-label="Номер агрегатного листа" placeholder="№ агрегатного листа" autocomplete="off"><button type="submit" class="action-btn">Знайти</button></form><div class="sheet-period-control"><span>Період:</span><button type="button" data-sheet-prev aria-label="Попередній місяць">◀</button><select data-sheet-period aria-label="Період робочого листа"></select><button type="button" data-sheet-next aria-label="Наступний місяць">▶</button></div></div><div data-sheet-search-results role="status"></div><p class="template-period">${esc(period)} ${esc(month.slice(0,4))} р. | ${esc(item.category)}: ${esc(item.model)} | с/н ${esc(item.serialNumber)} | ${esc(item.subdivision||'Без підрозділу')} <span data-equipment-rates></span></p><p data-template-errors role="alert"></p><iframe title="Розрахунок робочого листа № ${esc(item.waybillNumber||'—')}" class="aggregate-template-frame"></iframe><p data-template-status role="status"></p>`;
        (document.querySelector('main')||document.body).append(root);current={root};
        if(!canEdit)root.querySelector('[data-template-status]').textContent='Захищений період: доступні перегляд і друк.';
        if(aggregateSheetCanUnlockMonth(sheetRole())){
            const monthName=new Intl.DateTimeFormat('uk-UA',{month:'long',timeZone:'UTC'}).format(new Date(month+'-01T00:00:00Z'));
            const monthButton=document.createElement('button');monthButton.type='button';monthButton.className='action-btn aggregate-month-lock';
            monthButton.textContent=monthLocked()?'🔓 Розблокувати '+monthName:'🔒 Заблокувати '+monthName;
            monthButton.title='Усі агрегатні листи за '+month;
            monthButton.onclick=()=>{
                if(!aggregateSheetCanUnlockMonth(sheetRole()))return;
                if(editable()&&child)child.saveAggCalcState();
                const locked=!monthLocked();let unlocks={};try{unlocks=JSON.parse(localStorage.getItem('aggregate_sheet_month_unlocks_v1')||'{}');}catch(_){}
                const fresh=readEquipmentReportData(period),next=aggregateSheetSetMonthLock(fresh,locked);
                localStorage.setItem('equipment_report_data_'+period,JSON.stringify(next));
                unlocks[month]=!locked;localStorage.setItem('aggregate_sheet_month_unlocks_v1',JSON.stringify(unlocks));
                current=null;openFromHash();
            };
            root.querySelector('.sheet-toolbar').append(monthButton);
        }
        const periodSelect=root.querySelector('[data-sheet-period]');
        const months=new Set([month]);
        for(const saved of getSavedEquipmentPeriodsList()){
            const info=equipmentHoursMonth(saved);if(info)months.add(info.month);
        }
        for(let offset=-12;offset<=12;offset++){
            const date=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1+offset,1));
            months.add(date.toISOString().slice(0,7));
        }
        for(const candidate of [...months].sort()){
            const option=document.createElement('option');option.value=candidate;
            const last=new Date(Date.UTC(Number(candidate.slice(0,4)),Number(candidate.slice(5)),0)).getUTCDate();
            const mm=candidate.slice(5);option.textContent=`01.${mm}-${last}.${mm}`;
            option.title=candidate.slice(0,4);option.selected=candidate===month;periodSelect.append(option);
        }
        const changeMonth=target=>{
            if(!target||target===month)return;
            location.hash='aggregate-work-sheet?'+new URLSearchParams({id,month:target});
        };
        periodSelect.onchange=()=>changeMonth(periodSelect.value);
        for(const [selector,offset] of [['[data-sheet-prev]',-1],['[data-sheet-next]',1]]){
            root.querySelector(selector).onclick=()=>{
                const date=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5))-1+offset,1));
                changeMonth(date.toISOString().slice(0,7));
            };
        }
        const search=root.querySelector('[data-sheet-search]');
        search.querySelector('input').value=String(item.waybillNumber??'');
        const searchResults=root.querySelector('[data-sheet-search-results]');
        search.onsubmit=async event=>{
            event.preventDefault();searchResults.replaceChildren();
            const query=search.querySelector('input').value.trim();
            if(!query){searchResults.textContent='Введіть номер агрегатного листа.';return;}
            searchResults.textContent='Шукаю лист у спільній базі…';
            try{if(typeof window.refreshPmmSharedState==='function')await window.refreshPmmSharedState();}
            catch(error){searchResults.textContent=error.message;return;}
            const available=aggregateAllWaybills();const candidate=aggregateDirectWaybill(available,query);
            if(candidate){
                const next='#aggregate-work-sheet?'+new URLSearchParams({id:candidate.uniqueId,month:candidate.waybillMonth});
                if(next===location.hash){searchResults.textContent='';current?.refresh?.();}
                else location.hash=next;
                return;
            }
            const matches = aggregateWaybillMatches(available, query);
            if (matches.length) {
                searchResults.replaceChildren(...matches.map(item => {
                    const link = document.createElement('a');
                    link.className = 'action-btn';
                    link.href = '#aggregate-work-sheet?' + new URLSearchParams({id:item.uniqueId, month:item.waybillMonth});
                    link.textContent = [item.waybillMonth, "№ "+item.waybillNumber, item.service || item.rawItem?.service || 'Без служби', item.model, item.serialNumber, item.subdivision].filter(Boolean).join(' · ');
                    return link;
                }));
                return;
            }
            searchResults.textContent='Агрегатний лист № '+query+' не знайдено.';
        };
        const frame=root.querySelector('iframe');
        let child,latest;
        const errors=root.querySelector('[data-template-errors]');
        const seed=aggregateSheetTemplateSeed(row,month,opening,rate,oil,receipts.entries);
        if(seed.problem){errors.textContent=seed.problem;return;}
        frame.onload=()=>{
            if(!frame.isConnected||current?.root!==root)return;
            child=frame.contentWindow;
            try {
                window.installPmmStorage?.(child);
                child._aggregateCalcStateKey=key;child._aggregateCalcYear=month.slice(0,4);child._aggregateReceiptRowCount=6;
                let initial;
                let draft;
                try { draft=JSON.parse(localStorage.getItem(key)); } catch(_){}
                draft=aggregateSharedRecord(key,draft,window.pmmSharedStateSnapshot,syncPending);
                initial=aggregateSheetRestoreCalculator(draft,row._workSheet?.calculator,seed,!!window.pmmSharedStateSnapshot?.[key]||localStorage.getItem(key+':source')===base,opening);
                if(preparedOpeningState?.id===id&&preparedOpeningState.month===month){initial=preparedOpeningState.state;preparedOpeningState=null;}
                const protectedSchedule=!canEdit||Object.keys(row._rowLocks||{}).length>0;
                const repaired=aggregateRepairMonthlySchedule(initial,month,opening,protectedSchedule);
                if(JSON.stringify(repaired)!==JSON.stringify(initial)){
                    const backupKey='aggregate_sheet_repair_backup_v1:'+month+':'+id;
                    if(!localStorage.getItem(backupKey))localStorage.setItem(backupKey,JSON.stringify(initial));
                    initial=repaired;
                }
                const openingPeriod=protectedSchedule?null:aggregateOpeningPeriod(initial,month);
                if(openingPeriod)initial=openingPeriod;
                if(canEdit&&!row._rowLocks?.[1]&&!row._rowLocks?.[2])initial=aggregateRepairOpeningBlock(initial,month,opening);
                child._aggregateReceiptRowCount=initial.rows[0]?.openingBalancePeriod?7:6;
                child._openingBalancePeriod=initial.rows[0]?.openingBalancePeriod;
                if(initial.rows.slice(child._aggregateReceiptRowCount).some(row=>Number(row.days)>0||Number(row.rec)>0))throw new Error('У збереженому листі понад 6 заповнених рядків. Дані збережено без змін.');
                if(useInventory)aggregateApplyInventoryRates(initial,original);
                initial.rows[0].start=String(opening);
                if(canEdit){localStorage.setItem(key,JSON.stringify(initial));localStorage.setItem(key+':source',base);}else{const readOnlyState=initial;child.loadAggCalcState=()=>JSON.parse(JSON.stringify(readOnlyState));}
                child.equipmentReportEscape=equipmentReportEscape;
                child.refreshAggregateWaybillOptions=()=>{};
                child.getAllEquipmentList=()=>[];
                child.getSelectedEquipment=()=>({...item,consumption:aggregateInventoryNumber(child.document.getElementById('custom-cons-input')?.value),oilNorm10Days:aggregateInventoryNumber(child.document.getElementById('custom-oil-input')?.value)});
                let applyRowLocks=()=>{};
                const originalDisplay=child.displayCalcResults;
                const field=name=>child.document.getElementById(name);
                const dm=date=>date.slice(5).split('-').reverse().join('.');
                const drawMonth=()=>{
                    const plan=latest;
                    const last=Array.from({length:10},(_,n)=>10-n).find(i=>
                        (Number(field('b-days-'+i)?.value)>0 || Number(field('b-rec-'+i)?.value)>0) &&
                        String(field('b-end-'+i)?.value??'').trim()!=='');
                    // Sum underlying rows once, including the opening interval already shown in the first receipt.
                    const summarySpent=field('sum-b-spent');
                    if(summarySpent){
                        let total=0;
                        for(let i=1;i<=10;i++){
                            const value=Number(String(field('b-spent-'+i)?.value??'').replace(',','.'));
                            if(Number.isFinite(value))total+=value;
                        }
                        summarySpent.textContent=aggregateSheetRound(total).toLocaleString('uk-UA',{useGrouping:false,maximumFractionDigits:child._integerFuelSummary?0:2});
                        summarySpent.title='Сума витрат за весь період, включно з днями наступного місяця';
                    }
                    const summaryEnd=field('sum-b-end');
                    if(summaryEnd&&last){
                        const end=Number(field('b-end-'+last).value.replace(',','.'));
                        if(Number.isFinite(end))summaryEnd.textContent=end.toLocaleString('uk-UA',{useGrouping:false,maximumFractionDigits:child._integerFuelSummary?0:8});
                    }
                    let note=field('month-plan-note');
                    const prior=previousPlan?.futureDays?.filter(d=>d.date.startsWith(month+'-'))||[];
                    if(!note&&field('sum-b-days')){
                        note=child.document.createElement('div');
                        note.id='month-plan-note';
                        note.style.cssText='font:12px Arial;color:#225b48;line-height:1.5;margin:6px 0';
                        field('sum-b-days').closest('table').parentElement.after(note);
                    }
                    if(!note)return;
                    note.textContent=prior.length?'У перенесеному залишку вже враховано план до '+dm(prior.at(-1).date)+' включно: '+prior.map(d=>d.hours+' год').join(' · ')+'. ':'';
                    if(!plan?.future.length)return;
                    const {days,future,closing}=plan;
                    const all=days.concat(future);
                    const hours=aggregateSheetRound(all.reduce((n,d)=>n+d.hours,0));
                    const spent=aggregateSheetRound(plan.spent+plan.reserve);
                    const set=(id,value)=>{if(field(id))field(id).textContent=value;};
                    set('sum-b-days',all.length);
                    set('top-total-days-sub','('+all.length+' дн)');
                    for(const id of ['top-total-hours','verif-total-hours'])set(id,hours+' год');
                    set('verif-total-fuel',spent+' л');
                    set('agg-daily-total-hours',hours+' м/г');
                    set('agg-daily-total-fuel',spent.toLocaleString('uk-UA',{useGrouping:false,minimumFractionDigits:child._integerFuelSummary?0:2,maximumFractionDigits:child._integerFuelSummary?0:2})+' л');
                    note.textContent+='Рядок заправки — весь план. Підсумок на '+dm(days.at(-1).date)+': '+plan.hours+' м/г, '+plan.spent+' л, залишок '+closing+' л. ';
                    const detail=child.document.createElement('details'),title=child.document.createElement('summary');
                    title.style.cursor='pointer';
                    title.textContent='План '+dm(future[0].date)+'–'+dm(future.at(-1).date)+' включно: '+plan.reserve+' л · за мотогодинами залишиться '+plan.after+' л';
                    detail.append(title,future.map(d=>dm(d.date)+' — '+d.hours+' год / '+aggregateSheetRound(d.hours*plan.rate)+' л').join('   •   '));
                    if(last)note.append(' Переноситься за останнім рядком: '+equipmentWholeCarry(field('b-end-'+last).value)+' л.');
                    note.append(detail);
                };
                const updateSummary=child.updateVariantBSummary;
                child.updateVariantBSummary=()=>{updateSummary();drawMonth();};
                const manual=child.onManualMotoHourChange;
                child.onManualMotoHourChange=(...args)=>{
                    if(!latest?.future.length)return manual(...args);
                    calculating=true;
                    try{manual(...args);}finally{calculating=false;}
                    const plan=latest.days.concat(latest.future);
                    let n=0;
                    for(let i=1;i<=10;i++){
                        const count=child.aggregateScheduledDays(i,child.aggregateFirstDatedRow());
                        for(let d=0;d<count;d++){
                            const day=plan[n++],input=field('row-hours-'+i+'-'+d);
                            if(!day||!input)continue;
                            const hours=Number(input.value)||0;
                            day.hours=child._isIntegerHours?Math.round(hours):child.parsedNumWithOneDec(hours);
                            day.oil=aggregateSheetRound(day.hours*(Number(child.getSelectedEquipment().oilNorm10Days)||0)/120);
                        }
                    }
                    latest=aggregateMonthPlan(month,plan,latest.rate,latest.closing+latest.spent);
                    drawMonth();child.saveAggCalcState();
                };
                child.displayCalcResults=(...args)=>{
                    originalDisplay(...args);
                    applyRowLocks();
                    const eq=args[0], dailyHours=args[6],dailyOils=args[7];
                    const days=[],problems=[];let next=NaN,index=0;
                    const first=child.aggregateFirstDatedRow();
                    for(let i=1;i<=10;i++){
                        const count=child.aggregateScheduledDays(i,first);
                        next=child.aggregateScheduleStart(next,child.aggregateReceiptDate(i));
                        for(let d=0;d<count;d++){
                            const date=Number.isFinite(next)?new Date(next).toISOString().slice(0,10):'';

                            days.push({date,hours:aggregateSheetRound(dailyHours[index]||0),oil:aggregateSheetRound(dailyOils[index]||0)});
                            next+=86400000;index++;
                        }
                    }
                    let available=opening;
                    for(let i=1;i<=10;i++)available+=Number(field('b-rec-'+i)?.value)||0;
                    latest=aggregateMonthPlan(month,days,aggregateInventoryNumber(eq.consumption),available);
                    updateSummary();
                    drawMonth();
                };
                if(!canEdit)child.saveAggCalcState=()=>{};
                child.renderAggregatesCalcView();
                const openingInfo=child.document.createElement('p');openingInfo.style.cssText='margin:0 0 8px;font-size:12px;color:#2c3e50';openingInfo.textContent='Залишок з попереднього місяця: '+(Number.isInteger(opening)?String(opening):fmt(opening))+' л'+(child._openingBalancePeriod?' · враховано з 1 числа; невитрачене пальне переходить до заправки.':'');child.document.querySelector('h3')?.parentElement.after(openingInfo);
                const rowLocks={...row._rowLocks};
                const paired=i=>i===2&&child._openingBalancePeriod;
                if(child._openingBalancePeriod&&rowLocks[2]&&!rowLocks[1]){
                    // Older sheets locked only the second half of the displayed period.
                    const n=Number(initial.rows[0].days),days=initial.calculatedDays||[];
                    if(n>0&&days.length>=n&&days.slice(0,n).every(d=>Number.isFinite(d.hours))){
                        rowLocks[1]={row:{...initial.rows[0]},hours:Object.fromEntries(days.slice(0,n).map((d,i)=>['1_'+i,d.hours]))};
                    }
                }
                const paintLock=(button,locked)=>{
                    button.innerHTML='<svg aria-hidden="true" width="16" height="17" viewBox="0 0 20 20" style="display:block"><path d="'+(locked?'M5 9V6a5 5 0 0 1 10 0v3':'M5 9V6a5 5 0 0 1 10 0')+'" stroke="#263746" stroke-width="2" fill="none"/><rect x="3" y="9" width="14" height="10" rx="2" stroke="#263746" fill="'+(locked?'#ffc247':'#c4eddf')+'"/><path stroke="#263746" stroke-width="2" d="M10 12v4"/></svg>';
                };
                child._lockedPeriodHours={};
                if(!canEdit){
                    let offset=0;const first=child.aggregateFirstDatedRow();
                    for(let index=1;index<=10;index++){
                        const count=child.aggregateScheduledDays(index,first),hours={};
                        for(let day=0;day<count;day++)hours[index+'_'+day]=Number((initial.calculatedDays||[]).concat(initial.futureDays||[])[offset+day]?.hours??initial.manualMotoHours?.[index+'_'+day]??latest?.days[offset+day]?.hours??0);
                        if(count)child._lockedPeriodHours[index]=hours;offset+=count;
                    }
                }
                const chainRows=()=>{
                    let balance=opening;
                    for(let index=1;index<=10;index++){
                        const start=child.document.getElementById(`b-start-${index}`),end=child.document.getElementById(`b-end-${index}`);
                        const days=child.document.getElementById(`b-days-${index}`),received=child.document.getElementById(`b-rec-${index}`),used=child.document.getElementById(`b-spent-${index}`);
                        // A date-only closing boundary is not a new fuel period.
                        if(index>1&&!(Number(days?.value)>0)&&!(Number(received?.value)>0)){
                            if(start){start.value='';start.dataset.auto='true';start.readOnly=true;}
                            if(end)end.value='';
                            if(used)used.value='';
                            continue;
                        }
                        if(rowLocks[index]?.row){if(end?.value!==''&&Number.isFinite(Number(end?.value)))balance=Number(end.value);continue;}
                        if(start){start.value=String(balance);start.dataset.auto='true';start.readOnly=true;}
                        if(end?.value.trim()!==''&&Number.isFinite(Number(end.value)))balance=Number(end.value);
                        const rec=child.document.getElementById(`b-rec-${index}`),spent=child.document.getElementById(`b-spent-${index}`);
                        if(spent&&end?.value.trim()!==''){end.dataset.manualEnd='true';spent.value=Number(end.value)>Number(start.value)+(Number(rec?.value)||0)?'':String(aggregateSheetRound(Number(start.value)+(Number(rec?.value)||0)-Number(end.value)));}
                    }
                };
                if(child._openingBalancePeriod){
                    child._openingPeriodLocked=!!rowLocks[1]||!editable();
                    const actual=child.document.getElementById('b-start-2');
                    if(actual){
                        const display=child.document.createElement('input');display.type=actual.type;display.step=actual.step;display.value=String(opening);display.readOnly=true;
                        display.setAttribute('aria-label','Залишок на початок місяця');display.title='Залишок з попереднього місяця; врахований у розподілі до першої заправки';
                        display.className=actual.className;display.style.cssText=actual.style.cssText;
                        actual.style.display='none';actual.after(display);
                        // Combine the hidden opening interval with the first receipt for display only.
                        const spent=child.document.getElementById('b-spent-2');
                        if(spent){
                            const view=child.document.createElement('input');
                            view.readOnly=true;
                            view.id='opening-combined-spent';
                            view.className=spent.className;
                            view.style.cssText=spent.style.cssText;
                            view.setAttribute('aria-label','Витрачено з початку місяця');
                            spent.style.display='none';
                            spent.after(view);
                            const showOpeningSpent=()=>{
                                const end=child.document.getElementById('b-end-2')?.value;
                                const received=Number(child.document.getElementById('b-rec-2')?.value)||0;
                                const used=aggregateSheetRound(Number(opening)+received-Number(end));
                                view.value=end==null||end===''||!Number.isFinite(used)?'':String(used).replace('.',',');
                                view.title='Включно з витратою до першої заправки. '+opening+' + '+received+' − '+end+' = '+view.value+' л';
                            };
                            const summarize=child.updateVariantBSummary;
                            child.updateVariantBSummary=(...args)=>{
                                const result=summarize.apply(child,args);
                                showOpeningSpent();
                                return result;
                            };
                            showOpeningSpent();
                        }
                    }
                }
                const syncReceiptAmounts=()=>{
                    for(let index=1;index<=10;index++){
                        const source=child.document.getElementById(`b-rec-${index}`),display=child.document.getElementById(`receipt-amount-${index}`);
                        if(!source||!display)continue;
                        source.readOnly=true;source.tabIndex=-1;source.setAttribute('aria-readonly','true');source.style.backgroundColor='#f1f3f5';
                        const spent=child.document.getElementById(`b-spent-${index}`);
                        for(const field of [source,spent]){if(field){field.style.backgroundColor='#f1f3f5';field.parentElement.style.backgroundColor='#f1f3f5';}}
                        display.value=source.value;
                        display.disabled=!!rowLocks[index]||!editable();
                    }
                };
                const restoreRows=()=>{
                    for(const [index,locked] of Object.entries(rowLocks)){
                        for(const [field,prefix] of [['days','days'],['start','start'],['rec','rec'],['end','end'],['receiptDate','receipt-date'],['spent','spent']]){
                            const input=child.document.getElementById(`b-${prefix}-${index}`);
                            if(input){input.value=locked.row[field]??'';input.readOnly=true;input.disabled=true;}
                        }
                        const end=child.document.getElementById(`b-end-${index}`);if(end)end.dataset.manualEnd=String(!!locked.row.manualEnd);
                        Object.assign(child._manualMotoHours,locked.hours||{});
                        child._lockedPeriodHours[index]=locked.hours||{};
                        child.document.querySelectorAll(`[id^="row-hours-${index}-"]`).forEach(input=>{input.disabled=true;});
                    }
                    syncReceiptAmounts();
                };
                applyRowLocks=restoreRows;
                restoreRows();
                let calculating=false;
                const originalSave=child.saveAggCalcState;
                const signature=()=>JSON.stringify(window.pmmSharedStateSnapshot?.[key]||null)+'|'+localStorage.getItem('aggregate_sheet_month_unlocks_v1')+'|'+sheetRole()+'|'+todayMonth()+'|'+localStorage.getItem(key)+'|'+JSON.stringify(liveReport()[id]||{});
                child.saveAggCalcState=(...args)=>{
                    if(calculating)return;
                    if(!editable())return;
                    restoreRows();chainRows();
                    const result=originalSave(...args);
                    const calc=child.loadAggCalcState();
                    if(latest?.future.length&&!latest.problems.length){
                        calc.monthClosing=latest.closing;
                        calc.futureDays=latest.future;
                    }
                    if(latest?.days.length){calc.calculatedDays=latest.days.map(day=>({...day,hours:aggregateSheetRound(day.hours)}));localStorage.setItem(key,JSON.stringify(calc));}
                    const closing=aggregateSheetClosingBalance(calc);
                    const hoursTotal=latest?.days.length?latest.days.reduce((sum,day)=>sum+day.hours,0):null;
                    if(hoursTotal!==null&&Number.isFinite(hoursTotal)){
                        const hoursId=generatorHoursIdentity(item),previousHours=readEquipmentMonthlyHours(month,hoursId);
                        const hoursRecord={hours:aggregateSheetRound(hoursTotal),start:previousHours?.start||month+'-01',serialNumber:item.serialNumber||''};
                        const hoursKey=equipmentHoursKey(month,hoursId),encoded=JSON.stringify(hoursRecord);
                        if(localStorage.getItem(hoursKey)!==encoded)localStorage.setItem(hoursKey,encoded);
                    }
                    if(closing!==null){
                        const fresh=readEquipmentReportData(period);
                        if(reportFingerprint(fresh[id])===(current?.base??base)){
                            const entry=fresh[id]||{};
                            if(String(entry.nextFuel??'')!==String(closing)){
                                fresh[id]={...entry,nextFuel:String(closing)};
                                localStorage.setItem('equipment_report_data_'+period,JSON.stringify(fresh));
                            }
                            propagateNextFuelToNextPeriod(period,{[id]:{nextFuel:String(closing)}});
                            current.base=reportFingerprint(fresh[id]);
                            localStorage.setItem(key+':source',current.base);
                        }
                    }
                    current.signature=signature();return result;
                };
                current.signature=signature();
                current.refresh=()=>{
                    if(current?.root!==root||!frame.isConnected||!location.hash.startsWith('#aggregate-work-sheet?'))return;
                    if(current.signature===signature())return;
                    if(child.document.activeElement?.matches('input,select,textarea'))return;
                    current=null;openFromHash();
                };
                current.persist=()=>{
                    if(!frame.isConnected||!editable())return;
                    child.saveAggCalcState();
                    localStorage.setItem(key+':source',current.base??base);
                };
                for(let rowIndex=1;rowIndex<=10;rowIndex++){
                    const dateField=child.document.getElementById(`b-receipt-date-${rowIndex}`);
                    const dateControls=dateField?.parentElement;
                    dateControls?.querySelector('button')?.remove();
                    dateControls?.querySelector('input[type="date"]')?.remove();
                    if(dateControls){
                        dateControls.style.cssText='display:grid;grid-template-columns:1fr 1fr;width:100%;gap:0;border:1px solid #95a5a6;border-radius:2px;box-sizing:border-box;overflow:hidden';
                        dateField.style.cssText='width:100%;min-width:0;box-sizing:border-box;border:0;border-right:1px solid #95a5a6;border-radius:0;text-align:center;font-size:11px;padding:2px;height:20px';

                        const amount=child.document.createElement('input');amount.type='number';amount.step='0.01';amount.min='0';amount.id=`receipt-amount-${rowIndex}`;amount.placeholder='л';amount.setAttribute('aria-label','Отримано пального, л, рядок '+rowIndex);amount.style.cssText='width:100%;min-width:0;box-sizing:border-box;text-align:center;font-size:11px;padding:2px;border:0;border-radius:0;height:20px';
                        amount.oninput=()=>{if(rowLocks[rowIndex]||!editable())return;const source=child.document.getElementById(`b-rec-${rowIndex}`);source.value=amount.value;child.calculateVariantBRow(rowIndex);};
                        dateControls.append(amount);
                    }
                }
                syncReceiptAmounts();
                const receiptTable=child.document.getElementById('b-receipt-date-1')?.closest('table');
                if(receiptTable){
                    for(const tableRow of receiptTable.rows){
                        const dateCell=tableRow.cells[3];
                        if(dateCell)tableRow.insertBefore(dateCell,tableRow.cells[0]);
                    }
                    const dateHeading=receiptTable.tHead?.rows[0]?.cells[0];
                    if(dateHeading){dateHeading.textContent='Дата отримання / Отримано';dateHeading.style.width='115px';dateHeading.style.minWidth='100px';}
                    const heading=child.document.createElement('th');heading.textContent='';heading.style.width='24px';receiptTable.tHead.rows[0].prepend(heading);
                    const footer=child.document.createElement('td');receiptTable.tFoot.rows[0].prepend(footer);
                    [...receiptTable.tBodies[0].rows].forEach((tableRow,offset)=>{
                        const index=offset+1,cell=child.document.createElement('td'),button=child.document.createElement('button');
                        if(offset===0&&child._openingBalancePeriod){tableRow.hidden=true;tableRow.style.display='none';}
                        cell.style.cssText='width:24px;text-align:center;padding:0';button.type='button';button.dataset.sheetRowUnlock=String(index);paintLock(button,!!rowLocks[index]||!editable());
                        button.title=!editable()?'Розблокувати агрегатний лист':rowLocks[index]?(aggregateSheetCanUnlock(sheetRole())?'Розблокувати період':'Період зафіксовано'):'Зафіксувати цей період';button.setAttribute('aria-label',button.title+', рядок '+index);
                        button.setAttribute('aria-pressed',String(!!rowLocks[index]||!editable()));button.disabled=!aggregateSheetCanUseRowLock(sheetRole(),editable(),!!rowLocks[index]);
                        button.style.cssText='border:0;background:transparent;padding:2px;cursor:pointer;font-size:13px';
                        button.onmousedown=event=>event.preventDefault();
                        button.onclick=()=>{
                            if(!editable()){
                                if(!aggregateSheetCanUnlockMonth(sheetRole()))return;
                                const fresh=readEquipmentReportData(period),entry=fresh[id]||row;
                                const remaining={...(entry._rowLocks||rowLocks)};delete remaining[index];if(paired(index))delete remaining[1];
                                fresh[id]={...entry,_periodLocked:false,_monthUnlocked:true,_rowLocks:remaining};
                                localStorage.setItem('equipment_report_data_'+period,JSON.stringify(fresh));
                                localStorage.setItem(key+':source',reportFingerprint(fresh[id]));
                                current=null;openFromHash();return;
                            }
                            const unlocking=!!rowLocks[index];
                            if(unlocking&&!aggregateSheetCanUnlock(sheetRole()))return;
                            const fresh=readEquipmentReportData(period);
                            if(reportFingerprint(fresh[id])!==(current.base??base)){
                                alert('Звіт оновлено на іншому пристрої. Оновіть лист перед блокуванням.');return;
                            }
                            if(unlocking){
                                for(const i of paired(index)?[1,2]:[index]){
                                    delete rowLocks[i];delete child._lockedPeriodHours[i];
                                    for(const prefix of ['days','start','rec','end','receipt-date','spent']){
                                        const el=field('b-'+prefix+'-'+i);
                                        if(el){el.disabled=false;el.readOnly=['start','rec','spent'].includes(prefix);}
                                    }
                                    child.document.querySelectorAll('[id^="row-hours-'+i+'-"]').forEach(el=>{el.disabled=false;});
                                }
                            }else{
                                const snapshot=aggregateLockSnapshot(child,child.loadAggCalcState()||initial,latest,index);
                                if(!snapshot){alert('Дочекайтеся завершення розрахунку.');return;}
                                Object.assign(rowLocks,snapshot);
                            }
                            child._openingPeriodLocked=!!rowLocks[1];
                            fresh[id]={...fresh[id],_rowLocks:rowLocks};
                            localStorage.setItem('equipment_report_data_'+period,JSON.stringify(fresh));
                            current.base=reportFingerprint(fresh[id]);
                            localStorage.setItem(key+':source',current.base);
                            restoreRows();
                            current.signature=signature();
                            paintLock(button,!unlocking);
                            button.disabled=!aggregateSheetCanUseRowLock(sheetRole(),true,!unlocking);
                            button.setAttribute('aria-pressed',String(!unlocking));
                            button.title=unlocking?'Зафіксувати цей період':aggregateSheetCanUnlock(sheetRole())?'Розблокувати період':'Період зафіксовано';
                            button.setAttribute('aria-label',button.title+', рядок '+index);
                            updateReset();
                        };
                        cell.append(button);tableRow.prepend(cell);
                    });
                    const reset=field('btn-reset-agg-calc');
                    function updateReset(){
                        reset.disabled=!editable();
                        reset.title=reset.disabled?'Лист заблоковано або доступний лише для перегляду':Object.keys(rowLocks).length?'Очистити лише незаблоковані рядки':'Очистити розрахунок';
                    }
                    updateReset();
                    reset.onclick=()=>{
                        if(!editable()){updateReset();return;}
                        if(current.signature!==signature()){current=null;openFromHash();return;}
                        if(Object.keys(rowLocks).length&&!child.confirm('Очистити тільки відкриті рядки? Зафіксовані рядки залишаться.'))return;
                        latest=null;
                        field('month-plan-note')?.remove();
                        child.resetAggregatesCalc();
                        restoreRows();
                        chainRows();
                        child.updateVariantBSummary();
                        syncReceiptAmounts();
                    };
                }
                child.document.getElementById('agg-waybill-number')?.parentElement.parentElement.remove();
                const title=child.document.querySelector('h3');
                if(title)title.textContent='РОБОЧИЙ ЛИСТ АГРЕГАТА № '+(item.waybillNumber||'—');
                const selector=child.document.getElementById('agg-dropdown-box')?.parentElement;
                if(selector){
                    selector.style.display='none';selector.parentElement.style.gridTemplateColumns='1fr';
                    const rateLabel=selector.nextElementSibling?.querySelector('label');
                    if(rateLabel)rateLabel.textContent='Розхід агрегата (год) та мастило:';
                }
                const recalc=child.triggerRecalc;
                child.triggerRecalc=(...args)=>{
                    if(child._openingBalancePeriod){
                        const firstReceipt=child.document.getElementById('b-receipt-date-2')?.value||'';
                        const match=/^(\d{2})\.(\d{2})$/.exec(firstReceipt);
                        if(match&&match[2]===month.slice(5)){
                            const days=child.document.getElementById('b-days-1');if(days)days.value=String(Math.max(0,Number(match[1])-1));
                            if(editable()&&!rowLocks[1]){
                                const date=child.document.getElementById('b-receipt-date-1');if(date){date.value='01.'+match[2];date.dataset.auto='false';}
                                const end=child.document.getElementById('b-end-1');if(end){end.value='0';end.dataset.manualEnd='true';}
                                const spent=child.document.getElementById('b-spent-1');if(spent)spent.value=String(opening);
                            }
                        }
                    }
                    if(editable()&&!rowLocks[1]){
                        const prepared=aggregateOpeningPeriod(child.loadAggCalcState(),month);
                        if(prepared){preparedOpeningState={id,month,state:prepared};localStorage.setItem(key,JSON.stringify(prepared));current=null;openFromHash();return;}
                    }
                    const start=child.document.getElementById('b-start-1');
                    if(start){start.value=String(opening);start.readOnly=true;start.title='Залишок на кінець попереднього місяця';}
                    restoreRows();
                    chainRows();child.updateVariantBSummary();
                    let result;calculating=true;try{result=recalc(...args);}finally{calculating=false;}restoreRows();chainRows();child.updateVariantBSummary();child.saveAggCalcState();return result;
                };
                child.triggerRecalc();
                const ratesBox=child.document.getElementById('eq-rates-info-box');
                ratesBox?.previousElementSibling?.remove();
                const rateInputs=child.document.getElementById('custom-cons-input')?.parentElement.parentElement;
                if(rateInputs)rateInputs.style.display='none';
                if(ratesBox){
                    ratesBox.style.background='transparent';ratesBox.style.border='0';ratesBox.style.padding='0';
                    ratesBox.style.height='20px';
                    if(ratesBox.parentElement?.parentElement)ratesBox.parentElement.parentElement.style.marginBottom='4px';
                    if(ratesBox.firstElementChild)ratesBox.firstElementChild.style.justifyContent='flex-end';
                }
                const planned=child.document.getElementById('top-total-hours-container');
                if(planned?.firstElementChild)planned.firstElementChild.textContent='Заплановано мотогодин:';
                const fuel=item.fuelType||original?.fuelType||'';
                root.querySelector('[data-equipment-rates]').textContent=' | Пальне: '+(fuel||'не вказано')+' | Розхід пального: '+fmtRate(aggregateInventoryNumber(child.document.getElementById('custom-cons-input')?.value))+' л/год | Розхід мастила: '+fmtRate(aggregateInventoryNumber(child.document.getElementById('custom-oil-input')?.value))+' л / 10 днів';
                child.printAggregatesReport=()=>child.print();
                if(!canEdit)child.document.querySelectorAll('input,button,[onclick]').forEach(el=>{if(el.classList.contains('print-btn')||el.classList.contains('aggregate-month-lock')||(el.dataset.sheetRowUnlock&&aggregateSheetCanUnlockMonth(sheetRole())))return;el.disabled=true;el.removeAttribute('onclick')});
                const resize=()=>frame.style.height=Math.ceil(child.document.body.scrollHeight)+'px';
                new child.ResizeObserver(resize).observe(child.document.body);resize();
                errors.textContent=receipts.problems.join('\n');
            }catch(error){errors.textContent='Не вдалося відкрити калькулятор: '+error.message;}
        };
        const script=Array.from(document.scripts||[]).find(tag=>{
            try{return new URL(tag.src,location.href).pathname.endsWith('/aggregates_calc.js');}catch(_){return false;}
        })?.src||new URL('aggregates_calc.js?v=20261207-balanced-hours',location.href).href;
        frame.srcdoc=`<!doctype html><html lang="uk"><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:transparent;font-family:Arial,sans-serif;color:#2c3e50}.action-btn{background:#27ae60;color:white;border:0;border-radius:3px;padding:8px 12px;font-weight:bold;cursor:pointer}@media print{#btn-reset-agg-calc,.print-btn,.aggregate-month-lock{display:none!important}[style*="overflow-y: auto"]{max-height:none!important;overflow:visible!important}table{break-inside:auto}tr{break-inside:avoid}}</style><div id="aggregates-calc-container"></div><script src="${esc(script)}"><\/script></html>`;
        root.querySelector('[data-template-save]').onclick=()=>{
            if(!aggregateSheetCanSaveToReport(sheetRole()))return;
            try {
                if(!child||!latest?.days.length)throw Error('Спочатку заповніть кількість днів, дати та залишки у таблиці.');
                child.triggerRecalc();
                if(latest.problems.length)throw Error(latest.problems[0]);
                const calc=child.loadAggCalcState();
                const inputState={...calc,rows:calc.rows.map((r,index)=>({...r,receiptDate:child.document.getElementById(`b-receipt-date-${index+1}`)?.value||r.receiptDate}))};
                const extracted=aggregateSheetTemplateData(inputState,latest,month);
                const fresh=readEquipmentReportData(period);
                if(reportFingerprint(fresh[id])!==current.base&&current.base!==undefined)throw Error('Звіт змінився. Оновіть сторінку перед збереженням.');
                if(current.base===undefined&&reportFingerprint(fresh[id])!==base)throw Error('Звіт змінився. Оновіть сторінку перед збереженням.');
                if(!editable())throw Error('Цей місяць захищено від редагування.');
                const state={...row._workSheet,...extracted.state,calculator:calc};
                const result=aggregateSheetCalculate(state,extracted.receipts,latest.rate);
                const next=aggregateSheetSaveReport(fresh,id,state,result,true);
                const actualClosing=aggregateSheetClosingBalance(calc);
                if(actualClosing!==null){
                    next[id].nextFuel=String(actualClosing);
                    next[id].spentFuel=String(aggregateSheetRound(state.opening+extracted.receipts.reduce((sum,r)=>sum+r.amount,0)-actualClosing));
                    next[id]._workSheet.balanceClosing=actualClosing;
                }
                aggregateSheetApplyReceipts(next[id],extracted.receipts,state.opening,month);
                localStorage.setItem('equipment_report_data_'+period,JSON.stringify(next));
                propagateNextFuelToNextPeriod(period,{[id]:next[id]});
                const hoursId=generatorHoursIdentity(item);
                const previousHours=readEquipmentMonthlyHours(month,hoursId);
                localStorage.setItem(equipmentHoursKey(month,hoursId),JSON.stringify({hours:result.totalHours,start:previousHours?.start||month+'-01',serialNumber:item.serialNumber||''}));
                current.base=reportFingerprint(next[id]);
                localStorage.setItem(key+':source',current.base);
                root.querySelector('[data-template-status]').textContent='Збережено у «Звіт по обладнанню». Залишки, заправки та мотогодини оновлено.';
                errors.textContent='';
            }catch(error){errors.textContent=error.message;}
        };
    }
    const style=document.createElement('style');style.textContent=`body.aggregate-sheet-active .view-section{display:none!important}.aggregate-sheet-page{max-width:1092px;margin:auto;padding:20px;font:14px Arial,sans-serif;color:#2c3e50}.sheet-toolbar{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px}.sheet-period-control{display:flex;align-items:center;gap:9px;background:#f4f6f7;border:1px solid #bdc3c7;border-radius:4px;padding:5px 9px}.sheet-period-control button{background:#34495e;color:#fff;border:0;border-radius:2px;cursor:pointer;padding:2px 7px}.sheet-period-control select{height:25px;border:1px solid #95a5a6;border-radius:3px;background:#fff;color:#2c3e50;padding:2px 6px}.sheet-number-search{display:flex;gap:6px;align-items:center;margin:0}.sheet-number-search input{box-sizing:border-box;width:195px;height:33px;border:1px solid #bdc3c7;border-radius:3px;padding:6px 9px;font:14px Arial,sans-serif}
.aggregate-sheet-page [data-sheet-search-results]{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;margin-bottom:12px;overflow-wrap:anywhere}
.aggregate-sheet-page [data-sheet-search-results]:empty{display:none}
.aggregate-sheet-page [data-sheet-search-results] a.action-btn{display:block;box-sizing:border-box;width:100%;min-width:0;height:auto;margin:0;padding:8px 14px;line-height:1.4;white-space:normal;overflow-wrap:anywhere;text-align:left;text-decoration:none}
.template-period{font-size:12px;margin:0 0 12px}.aggregate-template-frame{display:block;width:100%;min-height:650px;border:0;overflow:hidden}[data-template-errors]{color:#b03a2e;white-space:pre-line}[data-template-errors]:empty{display:none}[data-template-status]{font-size:13px}@media print{body>*:not(main):not(.aggregate-sheet-page){display:none!important}main>*:not(.aggregate-sheet-page){display:none!important}.sheet-toolbar,[data-sheet-search-results],[data-template-status],[data-template-errors]{display:none!important}.aggregate-sheet-page{padding:0;max-width:none}}`;
    window.refreshAggregateWorkSheet=()=>current?.refresh?.();
    window.addEventListener('beforeunload',()=>current?.persist?.());
    window.addEventListener('hashchange',openFromHash);
    window.closeAggregateWorkSheet=()=>{
        const previous=current;
        if(previous)previous.refresh=null;
        if(location.hash.startsWith('#aggregate-work-sheet?'))history.replaceState(null,'',location.pathname+location.search);
        previous?.persist?.();current=null;
        document.getElementById('aggregate-work-sheet-page')?.remove();
        document.body.classList.remove('aggregate-sheet-active');style.remove();
    };
    document.addEventListener('click',event=>{
        if(event.target.closest('.nav-btn'))window.closeAggregateWorkSheet();
    },true);
    document.addEventListener('DOMContentLoaded',()=>{
        const target=location.hash;
        if(!target.startsWith('#aggregate-work-sheet?'))return;
        (async()=>{
            try {await window.refreshPmmSharedState?.();}catch(_){ /* use offline records */ }
            if(location.hash===target&&!current)openFromHash();
        })();
    });
})();
