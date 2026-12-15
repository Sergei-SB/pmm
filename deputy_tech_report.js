let deputyTechNormTargets = [];
function deputyTechNormKey(period, mode, service, scope = 'period') {
    return 'deputy_tech_norms_' + (scope==='month'?'month_':'') + [parsePeriodDateVal(period), mode, service || 'all'].map(encodeURIComponent).join('_');
}
function readDeputyTechNorms(key) {
    const raw=localStorage.getItem(key);
    if(!raw)return {};
    const value=JSON.parse(raw);
    if(!value || typeof value!=='object' || Array.isArray(value))throw new Error('Неправильний формат норм пального');
    return value;
}
function deputyTechNormValue(value) {
    const text=String(value??'').trim().replace(',','.');
    return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) && Number.isFinite(Number(text)) ? Number(text) : null;
}
function deputyTechNormBalanceColor(value) {
    if(value===null || !Number.isFinite(value))return '';
    if(Math.abs(value)<1e-7)return 'rgba(39, 174, 96, 0.16)';
    return value>0?'rgba(241, 196, 15, 0.18)':'rgba(231, 76, 60, 0.16)';
}
const deputyNormParts = {at: "Норма АТ (без MAN), л", generators: "Норма генераторів, л", webasto: "Норма Webasto, л"};

function updateDeputyTechNorm(index, input, part) {
    const target=deputyTechNormTargets[index];if(!target)return;
    const raw=input.value.trim(); let amount=deputyTechNormValue(raw);
    if(raw && amount===null){input.setCustomValidity('Введіть невід’ємну кількість літрів');return;}
    input.setCustomValidity('');
    const data=readDeputyTechNorms(target.key);
    if(!Object.hasOwn(data,target.label))Object.defineProperty(data,target.label,{value:{},enumerable:true,writable:true,configurable:true});
    const saved = data[target.label];
    if (Object.hasOwn(deputyNormParts, part)) {
        const key = target.fuel + 'Parts';
        const parts = saved[key] || (saved[key] = {});
        if (raw) parts[part] = amount;
        else delete parts[part];
        const values = Object.keys(deputyNormParts).map(key => deputyTechNormValue(parts[key])).filter(value => value !== null);
        amount = values.length ? values.reduce((sum, value) => sum + value, 0) : null;
        const total = input.closest('tr').querySelector('[data-deputy-norm-row-total]');
        if (total) { total.textContent = amount === null ? '' : deputyTechLitres.format(amount); total.removeAttribute('title'); }
        for (const partKey of Object.keys(deputyNormParts)) {
            const footer = document.querySelector('[data-deputy-norm-total="' + target.fuel + '-' + partKey + '"]');
            if (footer) footer.textContent = deputyTechPartSum(data, target.fuel, partKey);
        }
    }
    if(amount!==null)saved[target.fuel]=String(amount);else delete saved[target.fuel];
    localStorage.setItem(target.key,JSON.stringify(data));
    const balance=input.closest('tr').querySelector('[data-deputy-norm-balance]');
    if(balance){balance.textContent=amount===null?'':deputyTechLitres.format(amount-target.received);if(balance.style)balance.style.backgroundColor=deputyTechNormBalanceColor(amount===null?null:amount-target.received);}
    const sums={dpFuel:{norm:0,balance:0,count:0},abFuel:{norm:0,balance:0,count:0}};
    for(const row of deputyTechNormTargets){const n=deputyTechNormValue(data[row.label]?.[row.fuel]);if(n!==null){sums[row.fuel].norm+=n;sums[row.fuel].balance+=n-row.received;sums[row.fuel].count++;}}
    for(const [fuel,sum]of Object.entries(sums))for(const field of ['norm','balance']){
        const cell=document.querySelector('[data-deputy-norm-total="'+fuel+'-'+field+'"]');
        if(cell){cell.textContent=sum.count?deputyTechLitres.format(sum[field]):'';if(field==='balance'&&cell.style)cell.style.backgroundColor=deputyTechNormBalanceColor(sum.count?sum.balance:null);}
    }
}
function deputyTechPartSum(data, fuel, part) {
    const values = deputyTechNormTargets.filter(row => row.fuel === fuel)
        .map(row => deputyTechNormValue(data[row.label]?.[fuel + 'Parts']?.[part])).filter(value => value !== null);
    return values.length ? deputyTechLitres.format(values.reduce((sum, value) => sum + value, 0)) : '';
}
function deputyTechService(item) {
    return String(item.service??item.rawItem?.service??'').normalize('NFKC').trim().toUpperCase().replace(/\s+/g,' ').replace(/^IC(?= |\d)/,'ІС').replace(/^ИС(?= |\d)/,'ІС');
}
function deputyTechServiceStats(period,subdivision,service) {
    const stats={dpFuel:0,abFuel:0,adblue:0,oilMap:{},washerMap:{}};
    const data=readEquipmentReportData(equipmentFullMonth(period));
    const groups=isFullEquipmentMonth(period)?[1,2,3]:[Math.min(3,Math.floor((Number(period.split('.')[0])-1)/10)+1)];
    for(const item of getEquipmentReportItems(equipmentFullMonth(period))){
        if(deputyTechService(item)!==service||normalizeSubdivision(item.subdivision)!==normalizeSubdivision(subdivision)||shouldHideItemInReport('equipment',item.uniqueId,item.note||item.description,period))continue;
        const row=data[item.uniqueId];if(!row||row._excluded)continue;
        for(const group of groups){stats[String(item.fuelType||'').toUpperCase().includes('ДП')?'dpFuel':'abFuel']+=evaluateExpression(row['p'+group+'Fuel']);mergeFluidMaps(stats.oilMap,parseFluidEntries(row['p'+group+'Oil']));}
    }
    return stats;
}

let deputyTechReceiptTargets=[];
let deputyTechManTargets=[];
function isDeputyTechMan(car) {
    return /^(?:MAN|МАН)(?=$|[^\p{L}])/iu.test(String(car.model || '').normalize('NFKC').trim());
}
function updateDeputyTechMan(index,input) {
    const target=deputyTechManTargets[index];
    if(!target || !canEditDeputyTechMan())return;
    const raw=input.value.trim(), amount=deputyTechNormValue(raw);
    input.setCustomValidity(raw && amount===null?'Введіть невід’ємну кількість літрів':'');
    if(raw && amount===null)return;
    if(raw)localStorage.setItem(target.key,String(amount));
    else localStorage.removeItem(target.key);
    const total=document.querySelector('[data-deputy-man-total="'+target.fuel+'"]');
    if(total)total.textContent=deputyTechLitres.format(deputyTechManTargets.filter(row=>row.fuel===target.fuel)
        .reduce((sum,row)=>sum+(deputyTechNormValue(localStorage.getItem(row.key))??row.automatic),0));
}
function canEditDeputyTechMan() {
    const role=window.getCurrentAppRole?.() ?? window.currentRole ?? 'user';
    return role==='developer' || Boolean(window.canRoleEdit?.(role,'subdivisions'));
}
function deputyTechReceiptDetails(target) {
    const entries=[],allowed=new Set(target.subdivisions.map(normalizeSubdivision));
    const fuelMatches=value=>(String(value||'').toUpperCase().includes('ДП')?'dpFuel':'abFuel')===target.fuel;
    if(target.source!=='eq')for(const period of target.carPeriods){
        let report={};try{report=JSON.parse(localStorage.getItem('report_data_'+period)||'{}');}catch(_){}
        for(const car of (typeof carsData!=='undefined'?carsData:[])){
            if(target.source==='man' ? !isDeputyTechMan(car) : target.excludeMan && isDeputyTechMan(car))continue;
            if(!allowed.has(normalizeSubdivision(car.subdivision))||shouldHideItemInReport('car',car.id,car.note,period))continue;
            const row=(target.excludeMan || target.source==='man') && typeof getSubdivisionVehicleReceipt==='function'
                ? getSubdivisionVehicleReceipt(car,period,report[car.id])
                : readSubdivisionVehicleReceipts(car.id,period,report[car.id]);
            if(!row)continue;
            const amount=evaluateExpression(row.refuelFuel);
            if(amount&&fuelMatches(row.fuelType||car.fuelType))entries.push({kind:'car',id:car.id,label:car.plate+' — '+car.model,subdivision:car.subdivision,period,amount});
        }
    }
    if(target.source!=='cars' && target.source!=='man'){
        const period=target.equipmentPeriod,data=readEquipmentReportData(equipmentFullMonth(period));
        const groups=isFullEquipmentMonth(period)?[1,2,3]:[Math.min(3,Math.floor((Number(period.split('.')[0])-1)/10)+1)];
        for(const item of getEquipmentReportItems(equipmentFullMonth(period))){
            if(!allowed.has(normalizeSubdivision(item.subdivision))||shouldHideItemInReport('equipment',item.uniqueId,item.note||item.description,period))continue;
            if(target.service&&deputyTechService(item)!==target.service)continue;
            const row=data[item.uniqueId];if(!row||row._excluded||!fuelMatches(item.fuelType))continue;
            const amount=groups.reduce((sum,g)=>sum+evaluateExpression(row['p'+g+'Fuel']),0);
            if(amount)entries.push({kind:'equipment',id:item.uniqueId,label:item.category+' · '+item.model+' · '+(item.serialNumber||'без серійного номера')+' · № А/Л '+(item.waybillNumber||'—'),subdivision:item.subdivision,period,amount});
        }
    }
    return entries;
}
function openDeputyTechReceipts(index) {
    if(!canViewDeputyTechReport())return;
    const target=deputyTechReceiptTargets[index];if(!target)return;
    const entries=deputyTechReceiptDetails(target),escape=equipmentReportEscape;
    const dialog=document.createElement('dialog');dialog.style.cssText='width:min(1000px,94vw);max-height:85vh;border:1px solid #bdc3c7;border-radius:6px;padding:20px;color:#2c3e50;font:14px Arial,sans-serif';
    dialog.innerHTML='<h2 style="margin:0 0 8px">Заправки: '+escape(target.label)+'</h2><p>'+escape(target.range)+' · '+(target.fuel==='dpFuel'?'ДП':'АБ')+'</p><div style="overflow:auto;max-height:58vh"><table style="width:100%;border-collapse:collapse"><thead><tr><th>Автомобіль / агрегат</th><th>Підрозділ</th><th>Період</th><th>Заправлено, л</th></tr></thead><tbody>'+entries.map((entry,i)=>{
        const label=escape(entry.label),link=entry.kind==='car'?'<button type="button" data-receipt-car="'+i+'" style="font:inherit;border:0;padding:0;background:none;color:#246589;cursor:pointer;text-align:left">'+label+'</button>':'<a style="color:#246589;text-decoration:none" href="'+escape('#aggregate-work-sheet?'+new URLSearchParams({id:entry.id,month:equipmentHoursMonth(entry.period).month}))+'">'+label+'</a>';
        return '<tr><td style="padding:7px">'+link+'</td><td>'+escape(entry.subdivision)+'</td><td>'+escape(entry.period)+'</td><td style="text-align:right">'+deputyTechLitres.format(entry.amount)+'</td></tr>';
    }).join('')+'</tbody></table>'+(entries.length?'':'<p>За цим періодом заправок немає.</p>')+'</div><p><strong>Разом: '+deputyTechLitres.format(entries.reduce((sum,e)=>sum+e.amount,0))+' л</strong></p><button type="button" class="action-btn" data-close>Закрити</button>';
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.querySelectorAll('[data-receipt-car]').forEach(button=>button.onclick=()=>{const entry=entries[Number(button.dataset.receiptCar)];dialog.close();openReportCarCard(entry.id,entry.period);});
    dialog.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>dialog.close()));
    dialog.addEventListener('close',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}

function canViewDeputyTechReport() {
    const role = window.getCurrentAppRole?.() ?? window.currentRole ?? 'user';
    return role === 'developer' || Boolean(window.canRoleAccess?.(role, 'subdivisions'));
}

const deputyTechSelection = { period: '', month: '', mode: 'all', service: '', showPeriod: true, showMonth: true };
const deputyTechLitres = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });

function deputyTechModeStats(stats,mode) {
    if(mode==='all')return stats;
    const empty=()=>({dpFuel:0,abFuel:0,adblue:0,oilMap:{},washerMap:{}});
    const cars=mode==='cars'?stats.cars:empty(),eq=mode==='eq'?stats.eq:empty();
    return {cars,eq,total:{dpFuel:(cars.dpFuel||0)+(eq.dpFuel||0),abFuel:(cars.abFuel||0)+(eq.abFuel||0)}};
}

function renderDeputyTechReport(keepSelection = false) {
    if (!canViewDeputyTechReport()) return;
    const container = document.getElementById('deputy-tech-report');
    const periods = [...getSavedPeriodsList()];
    const months = [...getAvailableMonthsList()];
    const [yearToday, monthToday, dayToday] = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date()).split('-');
    const currentMonth = monthToday + '.' + yearToday;
    const day = Number(dayToday);
    const startDay = day <= 10 ? '01' : day <= 20 ? '11' : '21';
    const endDay = day <= 10 ? 10 : day <= 20 ? 20 : new Date(Number(yearToday), Number(monthToday), 0).getDate();
    const shortPeriod = startDay + '.' + monthToday + '-' + endDay + '.' + monthToday;
    const datedPeriod = startDay + '.' + currentMonth + '-' + endDay + '.' + currentMonth;
    const currentPeriod = String(parsePeriodDateVal(shortPeriod)).slice(0, 4) === yearToday
        ? shortPeriod : datedPeriod;
    if (!periods.includes(currentPeriod)) periods.push(currentPeriod);
    periods.sort((a, b) => parsePeriodDateVal(a) - parsePeriodDateVal(b));
    if (!months.includes(currentMonth)) months.push(currentMonth);
    const monthKey = period => {
        const date = Math.floor(parsePeriodDateVal(period) / 100);
        return String(date % 100).padStart(2, '0') + '.' + Math.floor(date / 100);
    };
    const monthRange = key => {
        const [month, year] = key.split('.');
        return '01.' + month + '–' + new Date(Number(year), Number(month), 0).getDate() + '.' + month + '.' + year;
    };

    // Include equipment-only months even when no vehicle report was created.
    for (const entry of subdivisionAllEquipmentPeriods([])) {
        const key = monthKey(entry);
        if (/^\d{2}\.\d{4}$/.test(key) && !months.includes(key)) months.push(key);
    }
    months.sort((a, b) => Number(a.slice(3) + a.slice(0, 2)) - Number(b.slice(3) + b.slice(0, 2)));

    if (!keepSelection || !periods.includes(deputyTechSelection.period)) deputyTechSelection.period = currentPeriod;
    if (!keepSelection || !months.includes(deputyTechSelection.month)) deputyTechSelection.month = currentMonth;
    const { period, month } = deputyTechSelection;
    const mode=['all','cars','eq'].includes(deputyTechSelection.mode)?deputyTechSelection.mode:'all';
    const service=mode==='eq'?deputyTechSelection.service||'':'';
    const sources=mode==='all'?['cars','eq','total']:[mode];
    const modeLabels={all:'Усе разом',cars:'Автомобілі',eq:'Агрегати'};
    const visibleScopes={period:deputyTechSelection.showPeriod!==false,month:deputyTechSelection.showMonth!==false};
    const columnsPerScope=sources.length+3;
    const sourceHeaders={cars:'Авто, л',eq:'Обладнання, л',total:'Усього, л'};
    const monthlyPeriods = periods.filter(entry => monthKey(entry) === month);
    const [monthNumber, year] = month.split('.');
    const equipmentMonth = equipmentFullMonth('01.' + monthNumber + '.' + year);
    const escape = equipmentReportEscape;
    const subdivisions = new Set(getUniqueSubdivisions());
    const equipmentPeriods = new Set([equipmentFullMonth(period), equipmentMonth]);
    for (const equipmentPeriod of equipmentPeriods) {
        if (!equipmentPeriod) continue;
        for (const item of getEquipmentReportItems(equipmentPeriod)) {
            const name = normalizeSubdivision(item.subdivision);
            if (name) subdivisions.add(name);
        }
    }
    const reportSubdivisions = [...subdivisions].filter(name => name.toUpperCase() !== 'ББССП');
    const format = value => deputyTechLitres.format(value);
    deputyTechReceiptTargets=[];
    deputyTechNormTargets=[];
    deputyTechManTargets=[];
    const normScope=visibleScopes.period?'period':'month';
    const normTitle=normScope==='month'?'Норма за місяць':'Норма на 10 днів';
    const normHint='Норма мінус отримане за вибраний '+(normScope==='month'?'місяць':'період');
    const normKey=deputyTechNormKey(normScope==='month'?equipmentMonth:period,mode,service,normScope);
    const norms=readDeputyTechNorms(normKey);
    const normTotals={dpFuel:{norm:0,balance:0,count:0},abFuel:{norm:0,balance:0,count:0}};
    const splitNorms=mode==='all';
    const showNorms=deputyTechSelection.showNorms!==false;
    const showMan=mode!=='eq';
    const manTotals={dpFuel:0,abFuel:0};
    const manPeriod=normScope==='month'?equipmentMonth:period;
    const manCells=(label,fuel,automatic)=>{
        if(!showMan)return '';
        if(label==='ББССП — усього')return '<td data-deputy-man-total="'+fuel+'">'+format(manTotals[fuel])+'</td>';
        const key='deputy_tech_man_'+normScope+'_'+parsePeriodDateVal(manPeriod)+'_'+encodeURIComponent(label)+'_'+fuel;
        const amount=deputyTechNormValue(localStorage.getItem(key))??automatic;
        manTotals[fuel]+=amount;
        const index=deputyTechManTargets.push({key,fuel,automatic})-1;
        if(!canEditDeputyTechMan())return '<td>'+format(amount)+'</td>';
        return '<td><input class="deputy-man-input" type="text" inputmode="decimal" aria-label="Заправки MAN: '+escape(label)+' '+(fuel==='dpFuel'?'ДП':'АБ')+'" value="'+escape(amount)+'" oninput="updateDeputyTechMan('+index+',this)" onblur="if(!this.value.trim())this.value='+automatic+'"></td>';
    };
    const normCells=(label,fuel,received)=>{
        if(!showNorms)return fuel==='dpFuel'?'<td rowspan="2" class="deputy-scope-collapsed"></td>':'';
        const summary=label==='ББССП — усього';
        if(summary){const sum=normTotals[fuel];const parts=splitNorms?Object.keys(deputyNormParts).map(part=>'<td data-deputy-norm-total="'+fuel+'-'+part+'">'+deputyTechPartSum(norms,fuel,part)+'</td>').join(''):'';return parts+['norm','balance'].map(field=>'<td data-deputy-norm-total="'+fuel+'-'+field+'" style="background-color:'+deputyTechNormBalanceColor(field==='balance'&&sum.count?sum.balance:null)+'">'+(sum.count?format(sum[field]):'')+'</td>').join('');}
        const value=norms[label]?.[fuel]??'',amount=deputyTechNormValue(value);
        if(amount!==null){normTotals[fuel].norm+=amount;normTotals[fuel].balance+=amount-received;normTotals[fuel].count++;}
        const index=deputyTechNormTargets.push({key:normKey,label,fuel,received})-1;
        const balance='<td data-deputy-norm-balance style="background-color:'+deputyTechNormBalanceColor(amount===null?null:amount-received)+'">'+(amount===null?'':format(amount-received))+'</td>';
        if(splitNorms){
            const parts=norms[label]?.[fuel+'Parts'];
            const inputs=Object.entries(deputyNormParts).map(([part,title])=>'<td><input class="deputy-man-input" type="text" inputmode="decimal" aria-label="'+escape(title+' · '+label+' '+(fuel==='dpFuel'?'ДП':'АБ'))+'" value="'+escape(parts?.[part]??'')+'" oninput="updateDeputyTechNorm('+index+',this,&quot;'+part+'&quot;)"></td>').join('');
            const legacy=!parts && amount!==null?' title="Попередня загальна норма. Введіть окремі норми для перерахунку."':'';
            return inputs+'<td data-deputy-norm-row-total'+legacy+'>'+(amount===null?'':format(amount))+'</td>'+balance;
        }
        return '<td><input type="text" inputmode="decimal" aria-label="'+normTitle+': '+escape(label)+' '+(fuel==='dpFuel'?'ДП':'АБ')+'" value="'+escape(value)+'" oninput="updateDeputyTechNorm('+index+',this)" style="width:100%;min-width:70px;box-sizing:border-box;font:inherit;text-align:center;border:1px solid #bdc3c7;border-radius:2px;padding:3px"></td><td data-deputy-norm-balance style="background-color:'+deputyTechNormBalanceColor(amount===null?null:amount-received)+'">'+(amount===null?'':format(amount-received))+'</td>';
    };
    const cells = (stats, fuel,label,scope) => sources.map(source=>{
        const index=deputyTechReceiptTargets.push({label,source,fuel,service,excludeMan:true,subdivisions:label==='ББССП — усього'?reportSubdivisions:[label],carPeriods:scope==='month'?monthlyPeriods:[period],equipmentPeriod:scope==='month'?equipmentMonth:period,range:scope==='month'?monthRange(month):period})-1;
        return '<td><button type="button" onclick="openDeputyTechReceipts('+index+')" title="Показати заправки" style="width:100%;border:0;padding:0;background:none;color:inherit;font:inherit;cursor:pointer">'+format(stats[source][fuel])+'</button></td>';
    }).join('');
    const fluidCells = ({total}) => [
        formatFluidBreakdown(total.oilMap),
        formatFluidBreakdown(total.washerMap),
        format(total.adblue ?? 0)
    ].map(value => '<td rowspan="2">' + escape(value) + '</td>').join('');
    const rows = (label, periodStats, monthStats, man={}) => ['dpFuel', 'abFuel'].map((fuel, index) =>
        '<tr>' + (index === 0 ? '<th rowspan="2" scope="rowgroup">' + escape(label) + '</th>' : '') +
        '<th scope="row" class="deputy-tech-fuel">' + (index === 0 ? 'ДП' : 'АБ') + '</th>' +
        (visibleScopes.period?cells(periodStats, fuel,label,'period')+(index===0?fluidCells(periodStats):''):(index===0?'<td rowspan="2" class="deputy-scope-collapsed"></td>':'')) +
        (visibleScopes.month?cells(monthStats, fuel,label,'month')+(index===0?fluidCells(monthStats):''):(index===0?'<td rowspan="2" class="deputy-scope-collapsed"></td>':'')) + normCells(label,fuel,(normScope==='month'?monthStats:periodStats).total[fuel]) + manCells(label,fuel,man[fuel]??0) + '</tr>'
    ).join('');
    const summary = { period: {cars: {dpFuel: 0, abFuel: 0}, eq: {dpFuel: 0, abFuel: 0}, total: {dpFuel: 0, abFuel: 0}}, month: {cars: {dpFuel: 0, abFuel: 0}, eq: {dpFuel: 0, abFuel: 0}, total: {dpFuel: 0, abFuel: 0}} };
    for (const stats of Object.values(summary)) {
        Object.assign(stats.total, {oilMap: {}, washerMap: {}, adblue: 0});
    }
    const group = (label, calculate) => {
        let man={};
        let periodStats = calculate([period]);
        let monthStats = calculate(monthlyPeriods);
        // Equipment is stored by calendar month, including months without vehicle reports.
        monthStats.eq = calculateEquipmentSubdivisionTotals([equipmentMonth], label);
        if(service){periodStats.eq=deputyTechServiceStats(period,label,service);monthStats.eq=deputyTechServiceStats(equipmentMonth,label,service);}
        periodStats=deputyTechModeStats(periodStats,mode);
        monthStats=deputyTechModeStats(monthStats,mode);
        for (const [key, stats] of [['period', periodStats], ['month', monthStats]]) {
            if(showMan){
                const separated={dpFuel:0,abFuel:0};
                for(const fuel of Object.keys(separated)){
                    separated[fuel]=deputyTechReceiptDetails({source:'man',fuel,subdivisions:[label],carPeriods:key==='month'?monthlyPeriods:[period]})
                        .reduce((sum,entry)=>sum+entry.amount,0);
                    stats.cars[fuel]-=separated[fuel];
                }
                if(key===normScope)man=separated;
            }
            for (const field of ['oilMap', 'washerMap']) {
                stats.total[field] = mergeFluidMaps(
                    mergeFluidMaps({}, stats.cars[field] ?? {}), stats.eq[field] ?? {}
                );
                mergeFluidMaps(summary[key].total[field], stats.total[field]);
            }
            stats.total.adblue = (stats.cars.adblue ?? 0) + (stats.eq.adblue ?? 0);
            summary[key].total.adblue += stats.total.adblue;
        }
        for (const fuel of ['dpFuel', 'abFuel']) {
            periodStats.total[fuel] = periodStats.cars[fuel] + periodStats.eq[fuel];
            monthStats.total[fuel] = monthStats.cars[fuel] + monthStats.eq[fuel];
            for (const [key, stats] of [['period', periodStats], ['month', monthStats]]) {
                for (const source of ['cars', 'eq', 'total']) summary[key][source][fuel] += stats[source][fuel];
            }
        }
        return rows(label, periodStats, monthStats, man);
    };
    const selector = (field, title, values, label) => {
        const index = values.indexOf(deputyTechSelection[field]);
        return '<div class="deputy-tech-selector card-period-box"><label for="deputy-tech-' + field + '">' + title + ':</label>' +
            '<button type="button" class="action-btn" aria-label="Попередній ' + title.toLowerCase() + '" data-field="' + field + '" data-step="-1"' + (index <= 0 ? ' disabled' : '') + '>◄</button>' +
            '<select id="deputy-tech-' + field + '" data-field="' + field + '">' + values.map(value =>
                '<option value="' + escape(value) + '"' + (value === deputyTechSelection[field] ? ' selected' : '') + '>' + escape(label(value)) + '</option>'
            ).join('') + '</select>' +
            '<button type="button" class="action-btn" aria-label="Наступний ' + title.toLowerCase() + '" data-field="' + field + '" data-step="1"' + (index >= values.length - 1 ? ' disabled' : '') + '>►</button></div>';
    };

    const scopeHeader=(scope,title)=>{
        const shown=visibleScopes[scope],hint=(shown?'Приховати ':'Показати ')+(scope==='period'?'звіт за період':'звіт за місяць');
        const circle='<button type="button" class="deputy-scope-toggle" data-deputy-scope="'+scope+'" title="'+hint+'" aria-label="'+hint+'" aria-pressed="'+shown+'" style="width:13px;height:13px;min-width:13px;padding:0;border:1px solid white;border-radius:50%;background:'+(shown?'#f1c40f':'transparent')+';cursor:pointer;'+(shown?'position:absolute;right:8px;top:50%;transform:translateY(-50%);':'vertical-align:middle;')+'"></button>';
        return '<th scope="colgroup" style="position:relative;'+(shown?'padding-right:28px;':'width:29px;padding:3px;')+'" '+(shown?'colspan="'+columnsPerScope+'"':'rowspan="2" class="deputy-scope-collapsed"')+'>'+(shown?escape(title):'')+circle+'</th>';
    };
    const normCircle='<button type="button" data-deputy-norm-toggle aria-label="'+(showNorms?'Приховати':'Показати')+' норму та залишок" title="'+(showNorms?'Приховати':'Показати')+' норму та залишок" aria-pressed="'+showNorms+'" style="width:13px;height:13px;min-width:13px;padding:0;margin-left:5px;border:1px solid white;border-radius:50%;background:'+(showNorms?'#f1c40f':'transparent')+';cursor:pointer"></button>';
    const normHeaders=showNorms?(splitNorms?Object.values(deputyNormParts).map(title=>'<th rowspan="2" scope="col">'+title+'</th>').join(''):'')+'<th rowspan="2" scope="col">'+(splitNorms?'Всього, л<br><small>'+normTitle+'</small>':normTitle+', л')+normCircle+'</th><th rowspan="2" scope="col" title="'+normHint+'">Залишок, л</th>':'<th rowspan="2" scope="col" class="deputy-scope-collapsed" style="width:29px;padding:3px">'+normCircle+'</th>';
    const scopeColumns=scope=>visibleScopes[scope]?'<col>'.repeat(columnsPerScope):'<col class="deputy-scope-collapsed" style="width:29px">';
    container.innerHTML = `
        <header class="deputy-tech-toolbar">
            <h2>Зведений звіт по підрозділам для зампотехів${mode==='all'?'':' — '+modeLabels[mode]}${service?' · '+escape(service):''}</h2>
            <div class="deputy-tech-controls no-print">
                ${selector('period', 'Період', periods, value => value)}
                ${selector('month', 'Місяць', months, monthRange)}
                <button type="button" class="action-btn print-btn" onclick="printDeputyTechReport()">🖨️ Друк звіту</button>
                <div role="group" aria-label="Тип техніки у звіті" style="display:flex;gap:3px;padding:3px;background:#ecf0f1;border:1px solid #bdc3c7;border-radius:4px">${Object.entries(modeLabels).map(([value,label])=>'<button type="button" class="action-btn" data-deputy-mode="'+value+'" aria-pressed="'+(mode===value)+'" style="padding:6px 12px;border:0;border-radius:3px;background:'+(mode===value?'#27ae60':'#34495e')+';color:white;font-weight:bold;cursor:pointer">'+label+'</button>').join('')}</div>
                ${mode==='eq'?'<div role="group" aria-label="Служба агрегатів" style="display:flex;gap:3px;padding:3px;background:#ecf0f1;border:1px solid #bdc3c7;border-radius:4px">'+['КЕС','ІС 3102','ІС 3122'].map(value=>'<button type="button" class="action-btn" data-deputy-service="'+value+'" aria-pressed="'+(service===value)+'" style="padding:6px 12px;border:0;border-radius:3px;background:'+(service===value?'#27ae60':'#34495e')+';color:white;font-weight:bold;cursor:pointer">'+value+'</button>').join('')+'</div>':''}
                <button type="button" class="action-btn" data-fuel-receipt-report style="margin-left:auto;min-width:110px;padding:8px 16px;background:#34495e;color:white;font-weight:bold">Звіт</button>
                <button type="button" class="action-btn" data-daily-fuel-report style="padding:8px 16px;background:#34495e;color:white;font-weight:bold">Поденний звіт</button>
            </div>
        </header>
        <style>
            .deputy-tech-report:has(.deputy-tech-toolbar) {
                background: transparent; border: 0; padding: 0;
            }
            .deputy-tech-toolbar {
                background: #d5dade; border: 1px solid #95a5a6;
                padding: 10px 15px; margin-bottom: 15px;
            }
            .deputy-tech-toolbar h2 { margin: 0 0 14px; color: #2c3e50; }
            .deputy-tech-toolbar .deputy-tech-controls {
                align-items: center; gap: 10px 12px; margin: 0;
            }
            .deputy-tech-toolbar .deputy-tech-selector {
                gap: 10px; padding: 6px 12px; background: #ecf0f1;
                border: 1px solid #bdc3c7; border-radius: 4px;
                color: #2c3e50; font-size: 13px; font-weight: 700;
            }
            .deputy-tech-toolbar .deputy-tech-selector button {
                background: #34495e; color: #fff; font-size: 11px;
            }
            .deputy-tech-toolbar .deputy-tech-selector select {
                padding: 4px 8px; border: 1px solid #7f8c8d; border-radius: 3px;
                background: #fff; color: #2c3e50; font: inherit; cursor: pointer;
            }
            .deputy-tech-toolbar .print-btn { background: #337ab7; color: #fff; font-weight: 700; }
            .deputy-tech-table { background: #fff; }
            .deputy-man-input { width:100%; min-width:60px; box-sizing:border-box; font:inherit; text-align:center; border:1px solid #bdc3c7; border-radius:2px; padding:3px; }
            .deputy-tech-table tfoot th, .deputy-tech-table tfoot td {
                background: #d6ead8;
                color: #143c22;
                font-weight: 700;
            }
            .deputy-tech-table tfoot tr:first-child > * { border-top: 3px solid #28603a; }
            .deputy-tech-table tfoot th[scope="rowgroup"] { background: #245633; color: #fff; }
        </style>
        <div class="deputy-tech-table">
            <table>
                <colgroup><col style="width:14%"><col style="width:4%">${scopeColumns('period')+scopeColumns('month')}${showNorms?(splitNorms?'<col>'.repeat(Object.keys(deputyNormParts).length + 2):'<col><col>'):'<col class="deputy-scope-collapsed" style="width:29px">'}${showMan?'<col>':''}</colgroup>
                <thead>
                    <tr><th rowspan="2" scope="col">Підрозділ</th><th rowspan="2" scope="col">Пальне</th>
                        ${scopeHeader('period','Період '+period)}
                        ${scopeHeader('month','За місяць '+monthRange(month))}${normHeaders}${showMan?'<th rowspan="2" scope="col">Заправки MAN, л<br><small>'+escape(normScope==='month'?monthRange(month):period)+'</small></th>':''}</tr>
                    <tr>${(sources.map(source=>'<th scope="col">'+sourceHeaders[source]+'</th>').join('')+'<th scope="col">Мастила, л</th><th scope="col">Омивач, л</th><th scope="col">AdBlue, л</th>').repeat(Number(visibleScopes.period)+Number(visibleScopes.month))}</tr>
                </thead>
                ${reportSubdivisions.map(name => '<tbody>' + group(name, dates => calculateSubStatsDetailed(name, dates)) + '</tbody>').join('')}
                <tfoot>${rows('ББССП — усього', summary.period, summary.month)}</tfoot>
            </table>
        </div>`;

    container.querySelectorAll('[data-daily-fuel-report]').forEach(button => button.addEventListener('click', () => openDailyFuelReport(period)));
    container.querySelector('[data-fuel-receipt-report]')?.addEventListener('click', () => fuelReceiptReport(reportSubdivisions, period));
    container.querySelectorAll('[data-deputy-norm-toggle]').forEach(button=>button.addEventListener('click',()=>{deputyTechSelection.showNorms=!showNorms;renderDeputyTechReport(true);}));
    container.querySelectorAll('[data-deputy-scope]').forEach(button=>button.addEventListener('click',()=>{
        const scope=button.dataset.deputyScope,key=scope==='period'?'showPeriod':'showMonth';
        deputyTechSelection[key]=!visibleScopes[scope];
        renderDeputyTechReport(true);
        container.querySelector('[data-deputy-scope="'+scope+'"]')?.focus();
    }));
    container.querySelectorAll('[data-deputy-service]').forEach(button=>button.addEventListener('click',()=>{
        deputyTechSelection.service=button.dataset.deputyService;
        renderDeputyTechReport(true);
    }));
    container.querySelectorAll('[data-deputy-mode]').forEach(button=>button.addEventListener('click',()=>{
        deputyTechSelection.mode=button.dataset.deputyMode;
        deputyTechSelection.service='';
        renderDeputyTechReport(true);
    }));
    for (const control of container.querySelectorAll('[data-field]')) {
        const { field, step } = control.dataset;
        const event = step ? 'click' : 'change';
        control.addEventListener(event, () => {
            const values = field === 'period' ? periods : months;
            deputyTechSelection[field] = step ? values[values.indexOf(deputyTechSelection[field]) + Number(step)] : control.value;
            renderDeputyTechReport(true);
            const replacement = container.querySelector(step
                ? 'button[data-field="' + field + '"][data-step="' + step + '"]:not(:disabled)'
                : 'select[data-field="' + field + '"]');
            (replacement || container.querySelector('select[data-field="' + field + '"]')).focus();
        });
    }
}

function printDeputyTechReport() {
    if (!canViewDeputyTechReport()) return;
    const content = document.getElementById('deputy-tech-report');
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        alert('Дозвольте відкривати спливні вікна, щоб надрукувати звіт.');
        return;
    }
    printWindow.document.write(`<!doctype html><html lang="uk"><meta charset="utf-8">
        <title>Звіт для зампотехів</title><style>
        @page { size: A4 landscape; margin: 9mm; margin-bottom: 4mm; @bottom-left { content: "ПММ: Стропа & Компанія"; font: 8pt Arial, sans-serif; } @bottom-right { content: counter(page) "/" counter(pages); font: 8pt Arial, sans-serif; } }
        body { margin: 0; font: 10pt Arial, sans-serif; color: #172533; }
        main { width: 279mm; display: flow-root; }
        h2 { font-size: 14pt; text-align: center; margin: 0 0 3mm; }
        table { width: 100%; border-collapse: collapse; text-align: center; }
        th, td { border: 1px solid #a5adb2; padding: 1px 4px; overflow-wrap: anywhere; }
        table { table-layout: fixed; }
        tbody, tfoot, tr { break-inside: avoid; }
        tbody th[scope="rowgroup"], tfoot th[scope="rowgroup"] { text-align: left; }
        thead, tfoot { background: #edf1f3; font-weight: bold; }
        tfoot th, tfoot td { background: #d6ead8; font-weight: 700; }
        tfoot tr:first-child > * { border-top: 2px solid #28603a; }
        td:nth-last-child(4), td:last-child { font-weight: bold; }
        .ruler { position: absolute; height: 190mm; width: 0; visibility: hidden; }
        </style><body><div class="ruler"></div><main></main></body></html>`);
    printWindow.document.close();
    const sheet = printWindow.document.querySelector('main');
    sheet.append(content.querySelector('h2').cloneNode(true), content.querySelector('table').cloneNode(true));
    sheet.querySelectorAll('[data-deputy-norm-toggle]').forEach(button=>button.remove());
    sheet.querySelectorAll('input').forEach(input=>input.replaceWith(printWindow.document.createTextNode(input.value)));
    sheet.querySelectorAll('.deputy-scope-collapsed,.deputy-scope-toggle').forEach(element=>element.remove());
    const availableHeight = printWindow.document.querySelector('.ruler').getBoundingClientRect().height;
    const scale = Math.min(1, availableHeight / sheet.getBoundingClientRect().height);
    // Keep the measured column widths: enlarging the sheet after measuring
    // could change wrapping and push the last rows onto another page.
    sheet.style.zoom = scale;
    printWindow.focus();
    printWindow.print();
}

function fuelReceiptReport(subdivisions, period) {
    if (!canViewDeputyTechReport()) return;
    const editable = canEditDeputyTechMan();
    const title = 'Звіт про отримання пального';
    const headers = ['Підрозділ', 'Пальне', 'Агрегати, л', 'Автомобілі, л', 'MAN, л', 'Webasto, л', 'Отримано, л', 'Норма, л', 'Недобір, л', 'Перебір, л'];
    const units = subdivisions.flatMap(unit => ['ДП', 'АБ'].map(fuel => [unit, fuel]));
    const escape = equipmentReportEscape;
    const format = value => value == null ? '—' : deputyTechLitres.format(value);
    const round = value => Math.round(value * 100) / 100;
    const makeRow = ([unit, fuel], raw) => {
        const [equipment, cars, man, webasto, norm] = Array.from({length: 5}, (_, i) => deputyTechNormValue(raw[i]));
        const received = round([equipment, cars, man, webasto].reduce((sum, n) => sum + (n ?? 0), 0));
        return [unit, fuel, equipment, cars, man, webasto, received, norm,
            norm == null ? null : Math.max(0, round(norm - received)),
            norm == null ? null : Math.max(0, round(received - norm))];
    };
    const sums = rows => headers.slice(2).map((_, i) => round(rows.reduce((sum, row) => sum + (row[i + 2] ?? 0), 0)));
    const summary = rows => [['Усього ДП', 'ДП'], ['Усього АБ', 'АБ'], ['Усього отримано', '']].map(([label, fuel]) =>
        [label, fuel, ...sums(fuel ? rows.filter(row => row[1] === fuel) : rows)]);
    const today = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Kyiv', year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date());
    const [first, last] = period.split('-');
    const iso = (part, fallbackYear) => {
        const match = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(part || '');
        return match ? (match[3] || fallbackYear) + '-' + match[2].padStart(2, '0') + '-' + match[1].padStart(2, '0') : today;
    };
    const start = iso(first, String(parsePeriodDateVal(period)).slice(0, 4) || today.slice(0, 4));
    const end = iso(last, start.slice(0, 4));
    const dialog = document.createElement('dialog');
    dialog.className = 'fuel-receipt-report';
    dialog.setAttribute('aria-labelledby', 'fuel-receipt-title');
    dialog.innerHTML = `
        ${fuelReceiptReportStyles}
        <header><h2 id="fuel-receipt-title">${title}</h2><button type="button" class="action-btn" data-close>Закрити</button></header>
        <div class="fuel-receipt-controls">
            <label>З дати <input type="date" name="from" value="${start}"></label>
            <label>По дату <input type="date" name="to" value="${end}"></label>
            <button type="button" class="action-btn" data-export>Завантажити Excel</button>
        </div>
        <div class="fuel-receipt-table"><table><thead><tr>${headers.map(header => '<th scope="col">' + header + '</th>').join('')}</tr></thead><tbody></tbody><tfoot></tfoot></table></div>
        <p role="status"></p>`;
    const from = dialog.querySelector('[name=from]'), to = dialog.querySelector('[name=to]');
    const body = dialog.querySelector('tbody'), foot = dialog.querySelector('tfoot');
    const status = dialog.querySelector('[role=status]'), exportButton = dialog.querySelector('[data-export]');
    const fields = [2, 3, 4, 5, 7];
    const key = () => 'deputy_fuel_receipt_v1:' + from.value + ':' + to.value;
    const validRange = () => Boolean(from.value && to.value && from.value <= to.value);
    let data = {};
    let defaults = new Map();
    const combined = unit => {
        const key = JSON.stringify(unit);
        return Array.from({length: 5}, (_, i) => data[key]?.[i] ?? defaults.get(key)?.[i]);
    };
    const getRows = () => units.map(unit => makeRow(unit, combined(unit)));
    const footer = () => {
        foot.innerHTML = summary(getRows()).map(row => '<tr>' + row.map((value, index) => '<td>' + (index < 2 ? value : format(value)) + '</td>').join('') + '</tr>').join('');
    };
    const render = () => {
        const ok = validRange();
        exportButton.disabled = !ok;
        status.textContent = ok ? '' : 'Вкажіть обидві дати. Кінцева дата має бути не раніше початкової.';
        body.replaceChildren();
        foot.replaceChildren();
        if (!ok) return;
        try { data = JSON.parse(localStorage.getItem(key()) || '{}') || {}; }
        catch (_) { data = {}; status.textContent = 'Не вдалося прочитати збережений звіт.'; }
        try {
            const loaded = fuelReceiptDefaults(units, {from: from.value, to: to.value}, period);
            defaults = loaded.values;
            status.textContent = loaded.notice || status.textContent;
        } catch (_) {
            defaults = new Map();
            status.textContent = "Не вдалося підтягнути дані сайту. Можна заповнити звіт вручну.";
        }
        body.innerHTML = getRows().map((row, i) => '<tr>' + (i % 2 === 0 ? '<th rowspan="2" scope="rowgroup" style="vertical-align:middle;text-align:left">' + escape(row[0]) + '</th>' : '') + '<td>' + row[1] + '</td>' + row.slice(2).map((value, index) => {
            const field = fields.indexOf(index + 2);
            if (field < 0) return '<td data-calc="' + (index + 2) + '">' + format(value) + '</td>';
            if (!editable) return '<td>' + format(value) + '</td>';
            return '<td><input type="text" inputmode="decimal" data-row="' + i + '" data-field="' + field + '" aria-label="' + escape(row[0] + ', ' + row[1] + ', ' + headers[index + 2]) + '" value="' + (value ?? '') + '"></td>';
        }).join('') + '</tr>').join('');
        footer();
    };
    body.addEventListener('input', event => {
        const input = event.target;
        if (!editable || !input.matches('input[data-field]') || !validRange()) return;
        const raw = input.value.trim(), amount = deputyTechNormValue(raw);
        const invalid = raw && (amount == null || !/^\d*(?:[.,]\d{0,2})?$/.test(raw));
        input.setCustomValidity(invalid ? 'Введіть невід’ємне число з точністю до сотих.' : '');
        if (invalid) { status.textContent = input.validationMessage; return; }
        const unit = units[Number(input.dataset.row)], rowKey = JSON.stringify(unit);
        const values = [...(data[rowKey] || [])];
        values[Number(input.dataset.field)] = amount;
        try {
            const stored = JSON.parse(localStorage.getItem(key()) || '{}') || {};
            stored[rowKey] = [...(stored[rowKey] || [])];
            stored[rowKey][Number(input.dataset.field)] = amount;
            localStorage.setItem(key(), JSON.stringify(stored));
            data = stored;
            status.textContent = 'Збережено в цьому браузері.';
        } catch (_) {
            data[rowKey] = values;
            status.textContent = 'Не вдалося зберегти зміни в браузері.';
        }
        const row = makeRow(unit, combined(unit));
        input.closest('tr').querySelectorAll('[data-calc]').forEach(cell => { cell.textContent = format(row[Number(cell.dataset.calc)]); });
        footer();
    });
    const displayDate = date => date.split('-').reverse().join('.');
    exportButton.onclick = () => {
        if (!validRange() || body.querySelector('input:invalid')) { status.textContent = 'Виправте дати або значення перед завантаженням.'; return; }
        const xlsx = window.XLSX;
        if (!xlsx) { status.textContent = 'Не вдалося завантажити модуль Excel. Оновіть сторінку і спробуйте ще раз.'; return; }
        const rows = getRows(), totals = summary(rows), first = 5, last = first + rows.length - 1;
        const sheet = xlsx.utils.aoa_to_sheet([[title], ['З дати', displayDate(from.value), 'По дату', displayDate(to.value)], [], headers, ...rows, ...totals]);
        sheet['!cols'] = [30, 10, 15, 17, 12, 13, 15, 13, 13, 13].map(wch => ({wch}));
        sheet['!merges'] = [xlsx.utils.decode_range('A1:J1')];
        for (let n = first; n < last; n += 2) {
            sheet['!merges'].push(xlsx.utils.decode_range('A' + n + ':A' + (n + 1)));
            delete sheet['A' + (n + 1)];
        }
        const formula = (address, expression, value) => { sheet[address] = {t: value == null ? 's' : 'n', v: value ?? '', f: expression, z: '0.##'}; };
        rows.forEach((row, i) => {
            const n = first + i;
            formula('G' + n, 'ROUND(SUM(C' + n + ':F' + n + '),2)', row[6]);
            formula('I' + n, 'IF(ISNUMBER(H' + n + '),MAX(0,ROUND(H' + n + '-G' + n + ',2)),"")', row[8]);
            formula('J' + n, 'IF(ISNUMBER(H' + n + '),MAX(0,ROUND(G' + n + '-H' + n + ',2)),"")', row[9]);
        });
        if (rows.length) totals.forEach((row, i) => {
            const n = last + 1 + i;
            [...'CDEFGHIJ'].forEach((col, j) => {
                const range = col + first + ':' + col + last;
                const expression = i < 2 ? 'SUMIF(B' + first + ':B' + last + ',B' + n + ',' + range + ')' : 'SUM(' + range + ')';
                formula(col + n, 'ROUND(' + expression + ',2)', row[j + 2]);
            });
        });
        const book = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(book, sheet, 'Отримання пального');
        xlsx.writeFile(book, 'Zvit_PMМ_' + from.value + '_' + to.value + '.xlsx');
    };
    from.onchange = to.onchange = render;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    render();
    document.body.append(dialog);
    dialog.showModal();
}

function fuelReceiptDefaults(units, range, selectedPeriod) {
    const values = new Map(units.map(unit => [JSON.stringify(unit), [0, 0, 0, 0, null]]));
    const labels = [...new Set(units.map(([label]) => label))];
    const names = new Map(labels.map(label => [normalizeSubdivision(label), label]));
    const fuelLabel = type => String(type || '').toUpperCase().includes('ДП') ? 'ДП' : 'АБ';
    const at = (label, fuel) => values.get(JSON.stringify([label, fuel]));
    const parse = (part, year) => {
        const m = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(part || '');
        return m && (m[3] || year) + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    };
    const complete = (a, b) => a >= range.from && b <= range.to;
    const overlaps = (a, b) => a <= range.to && b >= range.from;
    const periods = new Map();
    let partial = false, undated = false, exact = null;
    for (const period of [...getSavedPeriodsList(), selectedPeriod]) {
        const [start, end] = period.split('-');
        const from = parse(start, String(parsePeriodDateVal(period)).slice(0, 4));
        const to = from && parse(end, from.slice(0, 4));
        if (!to || !overlaps(from, to)) continue;
        if (!complete(from, to)) { partial = true; continue; }
        periods.set(from + ':' + to, period);
        if (from === range.from && to === range.to) exact = {period, scope: 'period'};
    }
    for (const period of periods.values()) {
        for (const [fuel, field] of [['ДП', 'dpFuel'], ['АБ', 'abFuel']]) {
            const target = {fuel: field, subdivisions: labels, carPeriods: [period], excludeMan: true};
            for (const entry of deputyTechReceiptDetails({...target, source: 'cars'})) {
                const row = at(names.get(normalizeSubdivision(entry.subdivision)), fuel);
                if (row) row[1] += entry.amount;
            }
            const man = new Map();
            for (const entry of deputyTechReceiptDetails({...target, source: 'man'})) {
                const name = names.get(normalizeSubdivision(entry.subdivision));
                if (name) man.set(name, (man.get(name) || 0) + entry.amount);
            }
            for (const label of labels) {
                const k = 'deputy_tech_man_period_' + parsePeriodDateVal(period) + '_' + encodeURIComponent(label) + '_' + field;
                at(label, fuel)[2] += deputyTechNormValue(localStorage.getItem(k)) ?? man.get(label) ?? 0;
            }
        }
    }
    for (let date = new Date(range.from.slice(0, 7) + '-01T00:00:00Z'); date.toISOString().slice(0, 7) <= range.to.slice(0, 7); date.setUTCMonth(date.getUTCMonth() + 1)) {
        const [year, month] = date.toISOString().split('-');
        const end = new Date(Date.UTC(+year, +month, 0)).getUTCDate();
        const monthPeriod = equipmentFullMonth('01.' + month + '.' + year);
        if (range.from === year + '-' + month + '-01' && range.to === year + '-' + month + '-' + end) exact = {period: monthPeriod, scope: 'month'};
        const report = readEquipmentReportData(monthPeriod);
        for (const item of getEquipmentReportItems(monthPeriod)) {
            const record = report[item.uniqueId];
            const row = at(names.get(normalizeSubdivision(item.subdivision)), fuelLabel(item.fuelType));
            if (!record || record._excluded || !row) continue;
            const column = String(item.category).toUpperCase() === 'WEBASTO' ? 3 : 0;
            [[1, 10], [11, 20], [21, end]].forEach(([startDay, endDay], index) => {
                const a = year + '-' + month + '-' + String(startDay).padStart(2, '0');
                const b = year + '-' + month + '-' + endDay;
                const period = String(startDay).padStart(2, '0') + '.' + month + '.' + year + '-' + endDay + '.' + month + '.' + year;
                if (shouldHideItemInReport('equipment', item.uniqueId, item.note || item.description, period)) return;
                const prefix = 'p' + (index + 1), raw = record[prefix + 'Fuel'];
                if (!evaluateExpression(raw)) return;
                const dates = equipmentSummaryDates(record[prefix + 'Date'], record[prefix + 'DateYear'] || year);
                const result = equipmentDatedAmounts(raw, dates, range, evaluateExpression);
                if (!result.skipped) row[column] += result.amounts.reduce((sum, amount) => sum + amount, 0);
                else if (complete(a, b)) row[column] += evaluateExpression(raw);
                else if (overlaps(a, b)) undated = true;
            });
        }
    }
    if (exact) {
        const norms = readDeputyTechNorms(deputyTechNormKey(exact.period, 'all', '', exact.scope));
        for (const [label, fuel] of units) {
            const field = fuel === 'ДП' ? 'dpFuel' : 'abFuel';
            const row = at(label, fuel);
            row[4] = deputyTechNormValue(norms[label]?.[field]);
            if (exact.scope === 'month') {
                const key = 'deputy_tech_man_month_' + parsePeriodDateVal(exact.period) + '_' + encodeURIComponent(label) + '_' + field;
                row[2] = deputyTechNormValue(localStorage.getItem(key)) ?? row[2];
            }
        }
    }
    return {values, notice: [partial ? 'Заправки авто й MAN за неповні облікові періоди внесіть вручну.' : '', undated ? 'Заправки обладнання без точних дат за неповні періоди внесіть вручну.' : ''].filter(Boolean).join(' ')};
}

const fuelReceiptReportStyles = `<style>
            .fuel-receipt-report{width:min(1180px,94vw);max-height:96dvh;padding:12px 14px;border:1px solid #81909b;border-radius:5px;background:#fff;color:#243444;font:14px Arial,sans-serif;box-sizing:border-box}
            .fuel-receipt-report[open]{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto}
            .fuel-receipt-report::backdrop{background:#16253480}
            .fuel-receipt-report header,.fuel-receipt-report .fuel-receipt-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px}
            .fuel-receipt-report h2{margin:0 auto 0 0;font-size:20px}
            .fuel-receipt-report .fuel-receipt-table{overflow:auto;min-height:0}
            .fuel-receipt-report table{border-collapse:collapse;width:100%;min-width:760px}
            .fuel-receipt-report th,.fuel-receipt-report td{padding:1px 5px;border:1px solid #c6cfd6;text-align:right;line-height:16px}
            .fuel-receipt-report th:first-child,.fuel-receipt-report td:first-child{text-align:left}
            .fuel-receipt-report thead th{position:sticky;top:0;background:#2c3e50;color:#fff}
            .fuel-receipt-report tfoot td,.fuel-receipt-report [data-calc]{background:#e8edf0;font-weight:bold}
            .fuel-receipt-report input{border:1px solid #9caab6;border-radius:2px;padding:2px 4px;font:inherit}
            .fuel-receipt-report td input{width:100%;min-width:0;height:18px;padding:0 4px;box-sizing:border-box;text-align:right;line-height:16px}
            .fuel-receipt-report button{padding:4px 10px}
            .fuel-receipt-report [role=status]{min-height:1.2em;margin:4px 0 0;font-size:12px}
        </style>`;

function collectDailyFuelReceipts(range) {
    const dated = [], undated = [];
    const overlaps = (from, to) => from <= range.to && to >= range.from;
    const periodDate = (part, fallbackYear) => {
        const match = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?$/.exec(part || '');
        return match ? (match[3] || fallbackYear) + '-' + match[2].padStart(2, '0') + '-' + match[1].padStart(2, '0') : '';
    };
    const periods = new Map();
    for (const period of getSavedPeriodsList()) {
        const [start, end] = period.split('-');
        const from = periodDate(start, String(parsePeriodDateVal(period)).slice(0, 4));
        const to = periodDate(end, from.slice(0, 4));
        if (from && to && overlaps(from, to)) periods.set(from + ':' + to, {period, from, to});
    }
    const subdivisions = [...new Set((typeof carsData === 'undefined' ? [] : carsData).map(car => car.subdivision || ''))];
    for (const {period, from, to} of periods.values()) {
        for (const [fuel, type] of [['dpFuel', 'ДП'], ['abFuel', 'АБ']]) {
            for (const [source, category] of [['cars', 'Автомобілі'], ['man', 'MAN']]) {
                const rows = deputyTechReceiptDetails({source, fuel, excludeMan: true, subdivisions, carPeriods: [period]});
                rows.forEach(row => undated.push({from, to, unit: row.subdivision, category, name: row.label, type, amount: row.amount}));
            }
        }
    }
    for (let monthDate = new Date(range.from.slice(0, 7) + '-01T00:00:00Z'); monthDate.toISOString().slice(0, 7) <= range.to.slice(0, 7); monthDate.setUTCMonth(monthDate.getUTCMonth() + 1)) {
        const [year, month] = monthDate.toISOString().split('-');
        const lastDay = new Date(Date.UTC(+year, +month, 0)).getUTCDate();
        const period = equipmentFullMonth('01.' + month + '.' + year);
        const report = readEquipmentReportData(period);
        for (const item of getEquipmentReportItems(period)) {
            const row = report[item.uniqueId];
            if (!row || row._excluded) continue;
            const entry = {unit: item.subdivision, category: item.category === 'Webasto' ? 'Webasto' : 'Агрегати', name: [item.model, item.serialNumber].filter(Boolean).join(' · '), type: String(item.fuelType || '').toUpperCase().includes('ДП') ? 'ДП' : 'АБ'};
            [[1, 10], [11, 20], [21, lastDay]].forEach(([a, b], index) => {
                const start = String(a).padStart(2, '0');
                const from = year + '-' + month + '-' + start, to = year + '-' + month + '-' + b;
                const section = start + '.' + month + '.' + year + '-' + b + '.' + month + '.' + year;
                if (shouldHideItemInReport('equipment', item.uniqueId, item.note || item.description, section)) return;
                const prefix = 'p' + (index + 1);
                const raw = row[prefix + 'Fuel'], amount = evaluateExpression(raw);
                if (!Number.isFinite(amount) || !amount) return;
                const dates = equipmentSummaryDates(row[prefix + 'Date'], row[prefix + 'DateYear'] || year);
                if (equipmentDatedAmounts(raw, dates, range, evaluateExpression).skipped) {
                    if (overlaps(from, to)) undated.push({...entry, from, to, amount});
                    return;
                }
                for (const date of new Set(dates.filter(day => day >= range.from && day <= range.to))) {
                    const values = equipmentDatedAmounts(raw, dates, {from: date, to: date}, evaluateExpression).amounts;
                    values.filter(value => Number.isFinite(value) && value !== 0).forEach(value => dated.push({...entry, date, amount: value}));
                }
            });
        }
    }
    const order = (a, b) => String(a.unit || '').localeCompare(String(b.unit || ''), 'uk') || String(a.name).localeCompare(String(b.name), 'uk');
    dated.sort((a, b) => a.date.localeCompare(b.date) || order(a, b));
    undated.sort((a, b) => a.from.localeCompare(b.from) || order(a, b));
    return {dated, undated};
}

function openDailyFuelReport(period) {
    if (!canViewDeputyTechReport()) return;
    const title = 'Поденний звіт про отримання пального';
    const fields = ['Підрозділ', 'Категорія', 'Автомобіль / агрегат', 'Пальне', 'Отримано, л'];
    const display = value => value.split('-').reverse().join('.');
    const selectedYear = String(parsePeriodDateVal(period)).slice(0, 4);
    const bounds = period.split('-').map(part => {
        const [day, month, year] = part.split('.');
        return (year || selectedYear) + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0');
    });
    const escape = equipmentReportEscape;
    const format = value => deputyTechLitres.format(value);
    const values = row => [row.unit || 'Без підрозділу', row.category, row.name, row.type, row.amount];
    const totals = rows => ['ДП', 'АБ'].map(type => rows.reduce((sum, row) => sum + (row.type === type ? row.amount : 0), 0));
    const dialog = document.createElement('dialog');
    dialog.className = 'fuel-receipt-report';
    dialog.setAttribute('aria-labelledby', 'daily-fuel-report-title');
    dialog.innerHTML = `
        ${fuelReceiptReportStyles}
        <style>
            .fuel-receipt-report .daily-fuel-table{min-width:680px}
            .fuel-receipt-report .daily-fuel-table :is(th,td):nth-child(-n+4){text-align:left}
            .fuel-receipt-report .daily-fuel-table .daily-fuel-day th{background:#e8edf0;color:#243444;text-align:left;padding:4px 6px}
            .fuel-receipt-report .daily-fuel-table .daily-fuel-undated th{background:#f1ede2}
        </style>
        <header><h2 id="daily-fuel-report-title">${title}</h2><button type="button" class="action-btn" data-close>Закрити</button></header>
        <div class="fuel-receipt-controls">
            <label>З дати <input type="date" name="from" value="${escape(bounds[0])}"></label>
            <label>По дату <input type="date" name="to" value="${escape(bounds[1])}"></label>
            <button type="button" class="action-btn" data-export>Завантажити Excel</button>
        </div>
        <div class="fuel-receipt-table"><table class="daily-fuel-table"><thead><tr>${['Дата / період', ...fields].map(field => '<th scope="col">' + field + '</th>').join('')}</tr></thead><tbody></tbody><tfoot></tfoot></table></div>
        <p role="status"></p>`;
    const from = dialog.querySelector('[name=from]'), to = dialog.querySelector('[name=to]');
    const body = dialog.querySelector('tbody'), foot = dialog.querySelector('tfoot');
    const status = dialog.querySelector('[role=status]'), exportButton = dialog.querySelector('[data-export]');
    let report;
    const rowHtml = (date, row) => '<tr>' + [date, ...values(row).slice(0, 4), format(row.amount)].map(value => '<td>' + escape(value) + '</td>').join('') + '</tr>';
    const show = () => {
        report = null;
        body.replaceChildren();
        foot.replaceChildren();
        exportButton.disabled = true;
        if (!from.value || !to.value || from.value > to.value) {
            status.textContent = 'Вкажіть коректний діапазон дат.';
            return;
        }
        try { report = collectDailyFuelReceipts({from: from.value, to: to.value}); }
        catch (_) { status.textContent = 'Не вдалося прочитати дані заправок.'; return; }
        const days = new Map();
        for (const row of report.dated) {
            if (!days.has(row.date)) days.set(row.date, []);
            days.get(row.date).push(row);
        }
        body.innerHTML = [...days].map(([date, rows]) => {
            const [dp, ab] = totals(rows);
            return '<tr class="daily-fuel-day"><th colspan="6">' + display(date) + ' · ДП ' + format(dp) + ' л · АБ ' + format(ab) + ' л</th></tr>' + rows.map(row => rowHtml('', row)).join('');
        }).join('') + (report.undated.length ? '<tr class="daily-fuel-day daily-fuel-undated"><th colspan="6">Без точної дати · суми за облікові періоди</th></tr>' + report.undated.map(row => rowHtml(display(row.from) + ' – ' + display(row.to), row)).join('') : '');
        const summary = (label, rows) => {
            const [dp, ab] = totals(rows);
            return '<tr><td colspan="6">' + label + ' · ДП ' + format(dp) + ' л · АБ ' + format(ab) + ' л · Разом ' + format(dp + ab) + ' л</td></tr>';
        };
        foot.innerHTML = summary('Усього за точними датами', report.dated) + (report.undated.length ? summary('Окремо без точної дати', report.undated) : '');
        status.textContent = report.undated.length ? 'Суми без точної дати подані окремо й можуть охоплювати дні поза вибраним діапазоном.' : days.size ? '' : 'За вибраними датами заправок немає.';
        exportButton.disabled = false;
    };
    exportButton.onclick = () => {
        const xlsx = window.XLSX;
        if (!xlsx || !report) { status.textContent = 'Експорт Excel недоступний. Оновіть сторінку й спробуйте ще раз.'; return; }
        const book = xlsx.utils.book_new();
        const add = (name, rows, labels) => {
            const width = labels.length;
            const [dp, ab] = totals(rows.map(row => ({type: row[width - 2], amount: row[width - 1]})));
            const summaryRows = [['Усього ДП', dp], ['Усього АБ', ab], ['Усього', dp + ab]].map(([label, value]) => [label, ...Array(width - 2).fill(null), value]);
            const sheet = xlsx.utils.aoa_to_sheet([[title], ['З дати', display(from.value), 'По дату', display(to.value)], [], labels, ...rows, ...summaryRows]);
            sheet['!cols'] = (width === 6 ? [14, 25, 18, 40, 10, 15] : [14, 14, 25, 18, 40, 10, 15]).map(wch => ({wch}));
            const fuelColumn = xlsx.utils.encode_col(width - 2), amountColumn = xlsx.utils.encode_col(width - 1);
            if (rows.length) summaryRows.forEach((row, i) => {
                const last = rows.length + 4;
                const range = amountColumn + '5:' + amountColumn + last;
                const f = i < 2 ? 'SUMIF(' + fuelColumn + '5:' + fuelColumn + last + ',"' + ['ДП', 'АБ'][i] + '",' + range + ')' : 'SUM(' + range + ')';
                sheet[amountColumn + (last + 1 + i)] = {t: 'n', v: row[width - 1], f: 'ROUND(' + f + ',2)', z: '0.##'};
            });
            xlsx.utils.book_append_sheet(book, sheet, name);
        };
        add('За точними датами', report.dated.map(row => [display(row.date), ...values(row)]), ['Дата', ...fields]);
        if (report.undated.length) add('Без точної дати', report.undated.map(row => [display(row.from), display(row.to), ...values(row)]), ['Початок періоду', 'Кінець періоду', ...fields]);
        xlsx.writeFile(book, 'PMM_Podennyi_' + from.value + '_' + to.value + '.xlsx');
    };
    from.onchange = to.onchange = show;
    dialog.querySelector('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove());
    show();
    document.body.append(dialog);
    dialog.showModal();
}
