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
    const normalize = value => String(value ?? '').normalize('NFKC').trim().toLocaleLowerCase('uk-UA');
    const query = normalize(number);
    return query ? items.filter(item => normalize(item.waybillNumber) === query) : [];
}

(() => {
    const esc=value=>equipmentReportEscape(value);
    const fmt=value=>Number(value||0).toFixed(2).replace('.',',');
    const fmtRate=value=>new Intl.NumberFormat('uk-UA',{useGrouping:false,maximumFractionDigits:6}).format(value);
    let current;
    function rateFor(item) {
        return aggregateSheetInventoryRate(item,getAllEquipmentList());
    }
    function reportFingerprint(row) {return JSON.stringify(['prevFuel','p1Fuel','p1Date','p2Fuel','p2Date','p3Fuel','p3Date','nextFuel','_workSheet'].map(key=>row?.[key]??null));}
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
            saveCurrentEquipmentReportSilently();
            const period = equipmentFullMonth(equipmentReportPeriod());
            const items = getEquipmentReportItems(period).filter(item => String(item.waybillNumber ?? '').trim());
            options.replaceChildren();
            for (const item of items) {
                const option = document.createElement('option');
                option.value = String(item.waybillNumber);
                option.label = [item.model, item.serialNumber, item.subdivision].filter(Boolean).join(' — ');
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
    window.openAggregateWaybillChooser = function() {
        saveCurrentEquipmentReportSilently();
        const period=equipmentFullMonth(equipmentReportPeriod());
        const monthInfo=equipmentHoursMonth(period);
        if (!monthInfo) return;
        const initialQuery=document.getElementById('agg-waybill-number')?.value.trim() || '';
        const matches=aggregateWaybillMatches(getEquipmentReportItems(period), initialQuery);
        if(matches.length===1){openWaybill(matches[0],monthInfo.month);return;}
        const dialog=document.createElement('dialog');dialog.style.cssText='width:min(760px,90vw);border:1px solid #bdc3c7;border-radius:6px;padding:20px';
        dialog.innerHTML=`<h2>За № дорожнього листа</h2><label>Місяць <input type="month" value="${equipmentHoursMonth(period).month}"></label><p><input type="search" placeholder="№ Д/Л, модель, серійний номер або підрозділ" aria-label="Пошук дорожнього листа" style="width:100%;padding:8px;box-sizing:border-box"></p><div style="max-height:55vh;overflow:auto" data-sheet-options></div><p><button type="button" class="action-btn" data-close>Закрити</button></p>`;
        dialog.querySelector('[type=search]').value=initialQuery;
        const render=()=>{
            const month=dialog.querySelector('[type=month]').value;if(!month)return;
            const report=equipmentFullMonth('01.'+month.slice(5)+'.'+month.slice(0,4));
            const query=dialog.querySelector('[type=search]').value.toLocaleLowerCase().trim();
            const allItems=getEquipmentReportItems(report);
            const exact=aggregateWaybillMatches(allItems,query);
            const items=exact.length ? exact : allItems.filter(item=>[item.waybillNumber,item.model,item.serialNumber,item.subdivision].join(' ').toLocaleLowerCase().includes(query));
            const box=dialog.querySelector('[data-sheet-options]');box.replaceChildren();
            for(const item of items){
                const button=document.createElement('button');button.type='button';button.className='action-btn';button.style.cssText='display:block;width:100%;margin:5px 0;text-align:left';
                button.textContent=`№ ${item.waybillNumber||'не вказано'} · ${item.model} · ${item.serialNumber||'без серійного номера'} · ${item.subdivision||'Без підрозділу'}`;
                button.onclick=()=>{
                    dialog.close();openWaybill(item,month);
                };box.append(button);
            }
            if(!items.length)box.textContent='За цим пошуком обладнання не знайдено.';
        };
        dialog.addEventListener('input',render);dialog.querySelector('[data-close]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
        document.body.append(dialog);dialog.showModal();render();
    };
    function refresh() {
        const {root,state,receipts,item,rate}=current;
        const result=aggregateSheetCalculate(state,receipts.entries,rate);current.result=result;
        const errors=[...receipts.problems,...(rate>0?[]:['Вкажіть коректний розхід у полі «Розхід, л/м/г» або в обліку обладнання.']),...result.errors];
        root.querySelector('[data-sheet-errors]').textContent=errors.join('\n');
        root.querySelector('[data-sheet-save]').disabled=!canEditEquipmentReport()||errors.length>0||!Object.values(state.hours).some(value=>String(value).trim()!=='');
        for(const row of result.rows){
            const tr=root.querySelector(`[data-day="${row.date}"]`);
            for(const key of ['fuel','end'])tr.querySelector(`[data-result="${key}"]`).textContent=fmt(row[key]);
            tr.querySelector('[data-daily-rate]').textContent=fmtRate(rate);
        }
        const receiptDates=[...new Set(receipts.entries.map(r=>r.date))];
        const groups=[...new Set([state.month+'-01',...receiptDates])];
        root.querySelector('[data-sheet-summary]').innerHTML=groups.map((date,index)=>{
            const next=groups[index+1]||state.month+'-32';
            const days=result.rows.filter(row=>row.date>=date&&row.date<next);
            const start=result.rows.find(row=>row.date===date)?.start??Number(state.opening);
            const rec=days.reduce((sum,row)=>sum+row.received,0),fuel=days.reduce((sum,row)=>sum+row.fuel,0);
            const end=days.at(-1)?.end??start;
            return `<tr><td>${days.length}</td><td>${fmt(start)}</td><td>${fmt(rec)}</td><td>${date.slice(8)+'.'+date.slice(5,7)}</td><td>${fmt(end)}</td><td class="sheet-fuel">${fmt(fuel)}</td></tr>`;
        }).join('');
        const total=root.querySelector('[data-summary-total]');
        total.innerHTML=`<th>${result.rows.length}</th><td>${fmt(state.opening)}</td><td>${fmt(result.totalReceived)}</td><td>Усього</td><td>${fmt(result.balance)}</td><td class="sheet-fuel">${fmt(result.totalFuel)}</td>`;
        root.querySelector('[data-daily-total]').innerHTML=`<th>Усього</th><td>${fmt(result.totalHours)} м/г</td><td></td><td class="sheet-fuel">${fmt(result.totalFuel)} л</td><td class="sheet-oil">${fmt(result.totalOil)} л</td><td>${fmt(result.balance)} л</td>`;
        root.querySelector('[data-sheet-control]').textContent=`${fmt(state.opening)} + ${fmt(result.totalReceived)} − ${fmt(result.totalFuel)} = ${fmt(result.balance)} л`;
        root.querySelector('[data-sheet-hours]').textContent=fmt(result.totalHours)+' м/г';
        root.querySelector('[data-sheet-oil]').textContent=fmt(result.totalOil)+' л';
        root.querySelector('[data-sheet-fuel]').textContent=fmt(result.totalFuel)+' л';
        root.querySelectorAll('[data-hours]').forEach(input=>input.max=String(state.maxDailyHours??12));
    }
    function openFromHash() {
        if(!location.hash.startsWith('#aggregate-work-sheet?')){
            document.getElementById('aggregate-work-sheet-page')?.remove();document.body.classList.remove('aggregate-sheet-active');style.remove();return;
        }
        const params=new URLSearchParams(location.hash.split('?')[1]),id=params.get('id'),month=params.get('month');
        if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))return;
        const period=equipmentFullMonth('01.'+month.slice(5)+'.'+month.slice(0,4));
        const item=getEquipmentReportItems(period).find(row=>row.uniqueId===id);
        if(!item){alert('Агрегат не знайдено у вибраному звіті.');return;}
        const report=readEquipmentReportData(period),row=report[id]||{},receipts=aggregateSheetReceipts(row,month);
        const previousPeriod=equipmentFullMonth(period,-1),previous=readEquipmentReportData(previousPeriod)[id];
        const opening=evaluateExpression(row.prevFuel??previous?.nextFuel??0);
        const state={...(row._workSheet||{}),month,opening,maxDailyHours:row._workSheet?.maxDailyHours??12,hours:{...(row._workSheet?.hours||{})},oil:{...(row._workSheet?.oil||{})}};
        const root=document.createElement('section');root.id='aggregate-work-sheet-page';root.className='aggregate-sheet-page';
        document.body.classList.add('aggregate-sheet-active');
        if(!style.isConnected)document.head.append(style);
        document.getElementById(root.id)?.remove();document.querySelectorAll('.view-section').forEach(el=>{el.classList.remove('active');el.style.display='none';});
        const savedRate=aggregateInventoryNumber(state.rate);
        const rate=savedRate>0?savedRate:rateFor(item);state.rate=rate;
        current={root,state,receipts,item,rate,period,base:reportFingerprint(row)};
        root.innerHTML=`<div class="sheet-toolbar"><a class="action-btn" href="${esc(location.pathname)}">← До сайту</a><button type="button" class="action-btn" data-sheet-save>💾 Зберегти у звіт</button></div>
        <article class="sheet-paper">
        <div class="sheet-heading"><button type="button" class="action-btn sheet-reset" data-sheet-reset>Очистити введене</button><h2>РОБОЧИЙ ЛИСТ АГРЕГАТА № ${esc(item.waybillNumber||'—')}</h2><button type="button" class="action-btn sheet-print" onclick="window.print()">🖨️ Друк</button></div>
        <p class="sheet-caption">Розрахунок витрати палива та мастил агрегатів</p>
        <p class="sheet-period">Період: ${esc(period)} ${esc(month.slice(0,4))} р. | Підрозділ: ${esc(item.subdivision||'Без підрозділу')}</p>
        <div class="sheet-settings"><label>1. Агрегат зі «Звіту по обладнанню»<input class="sheet-equipment" readonly value="${esc(item.category+' '+item.model+' — с/н '+item.serialNumber)}"></label>
        <div><strong>2. Розхід та мотогодини</strong><div class="sheet-rate-panel"><label>Розхід, л/м/г <input type="number" min="0.000001" step="any" data-sheet-rate aria-label="Розхід, л/м/г" value="${rate>0?esc(rate):''}" placeholder="Вкажіть розхід"></label><span>Мотогодини: <strong data-sheet-hours></strong></span></div></div></div>
        <p data-sheet-errors role="alert" class="sheet-errors"></p>
        <div class="sheet-top-grid"><section class="sheet-panel"><div class="sheet-scroll sheet-summary-scroll"><table><thead><tr>${['Кільк. днів','Залишок на поч.','Отримано','Дата отримання','Залишок на кін.','Витрачено ПММ'].map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody data-sheet-summary></tbody><tfoot><tr data-summary-total></tr></tfoot></table></div><p class="sheet-source-note">Початковий залишок і заправки — зі звіту. Залишок на кінець — за введеними мотогодинами.</p></section>
        <aside class="sheet-panel"><div class="sheet-limit"><label>Ліміт часу на день<input type="number" min="0.01" max="12" step="0.01" data-sheet-limit aria-label="Ліміт часу на день" value="${esc(state.maxDailyHours)}"></label><small>До 12 мотогодин на добу.</small></div><div class="sheet-stats"><div>Усього пального<strong data-sheet-fuel></strong></div><div>Усього мастила<strong data-sheet-oil></strong></div></div><p class="sheet-original">Залишок у вихідному звіті: <strong data-sheet-original-balance>${row.nextFuel==null||row.nextFuel===''?'не вказано':fmt(evaluateExpression(row.nextFuel))+' л'}</strong></p></aside></div>
        <section class="sheet-daily-panel"><p data-sheet-control class="sheet-control"></p><h3>Поденний розклад витрати (${esc(item.model)})</h3><div class="sheet-scroll sheet-daily-scroll"><table><thead><tr><th>Період</th><th>Мото-години</th><th>Дата</th><th>Витрата палива</th><th>Витрата мастила</th><th>Залишок</th></tr></thead><tbody>${aggregateSheetCalculate(state,receipts.entries,rate).rows.map((day,index)=>`<tr data-day="${day.date}"><td>День ${index+1}</td><td class="sheet-hours"><input type="number" min="0" max="12" step="0.01" data-hours="${day.date}" aria-label="Мотогодини ${day.date}" value="${esc(state.hours[day.date]??'')}"> м/г × <span data-daily-rate>${fmtRate(rate)}</span> л</td><td>${day.date.slice(8)+'.'+day.date.slice(5,7)}</td><td data-result="fuel" class="sheet-fuel"></td><td><input class="sheet-oil" type="number" min="0" step="0.01" data-oil="${day.date}" aria-label="Мастило ${day.date}" value="${esc(state.oil[day.date]??'')}"> л</td><td data-result="end"></td></tr>`).join('')}</tbody><tfoot><tr data-daily-total></tr></tfoot></table></div></section>
        <details class="sheet-document-details"><summary>Реквізити робочого листа</summary><div class="sheet-metadata">${[['documentCode','Код документа','003'],['documentNumber','№ документа',item.waybillNumber||''],['basis','Підстава (ціль)',''],['engine','Марка / № двигуна',''],['service','Служба',''],['unit','Військова частина',''],['nomenclature','Код номенклатури',''],['responsible','Відповідальна особа / підпис',''],['operator','Моторист (оператор)','']].map(([key,label,value])=>`<label>${label}<input data-meta="${key}" value="${esc(state[key]??value)}"></label>`).join('')}</div></details>
        </article><p data-sheet-status role="status"></p>`;
        (document.querySelector('main')||document.body).append(root);
        root.addEventListener('input',event=>{
            const input=event.target;if(input.dataset.hours)state.hours[input.dataset.hours]=input.value;
            else if(input.dataset.oil)state.oil[input.dataset.oil]=input.value;
            else if(input.hasAttribute('data-sheet-rate')){state.rate=aggregateInventoryNumber(input.value);current.rate=state.rate;}
            else if(input.hasAttribute('data-sheet-limit'))state.maxDailyHours=input.value;
            else if(input.dataset.meta)state[input.dataset.meta]=input.value;
            if(!input.dataset.meta)refresh();
        });
        root.querySelector('[data-sheet-reset]').onclick=()=>{
            state.hours={};state.oil={};root.querySelectorAll('[data-hours],[data-oil]').forEach(input=>input.value='');
            root.querySelector('[data-sheet-status]').textContent='Введені мотогодини та мастило очищено. Звіт не змінено.';refresh();
        };
        root.querySelector('[data-sheet-save]').onclick=()=>{
            try{
                const fresh=readEquipmentReportData(period);
                if(!(current.rate>0)||receipts.problems.length)throw Error('Уточніть розхід і дати заправок перед збереженням.');
                if(!Object.values(state.hours).some(value=>String(value).trim()!==''))throw Error('Спочатку заповніть фактичні мотогодини у корінці робочого листа.');
                if(reportFingerprint(fresh[id])!==current.base)throw Error('Звіт змінився в іншій вкладці. Оновіть сторінку перед збереженням.');
                const next=aggregateSheetSaveReport(fresh,id,state,current.result,canEditEquipmentReport());
                localStorage.setItem('equipment_report_data_'+period,JSON.stringify(next));
                saveEquipmentMonthlyHours({value:String(current.result.totalHours)},generatorHoursIdentity(item),item.serialNumber,period);
                current.base=reportFingerprint(next[id]);
                root.querySelector('[data-sheet-original-balance]').textContent=fmt(current.result.balance)+' л';
                root.querySelector('[data-sheet-status]').textContent='Збережено у «Звіт по обладнанню». Кінцевий залишок і мотогодини оновлено.';
            }catch(error){root.querySelector('[data-sheet-status]').textContent=error.message;}
        };
        if(!canEditEquipmentReport()){root.querySelectorAll('input').forEach(input=>input.disabled=true);root.querySelector('[data-sheet-reset]').disabled=true;}
        refresh();
    }
    const style=document.createElement('style');style.textContent=`body.aggregate-sheet-active .view-section{display:none!important}.aggregate-sheet-page{padding:20px;max-width:1300px;margin:auto}.sheet-toolbar{display:flex;gap:10px;flex-wrap:wrap}.sheet-paper{background:white;border:1px solid #bdc3c7;padding:22px;margin:20px 0}.sheet-paper h2,.sheet-paper h3{text-align:center}.sheet-paper table{width:100%;border-collapse:collapse;font-size:12px}.sheet-paper th,.sheet-paper td{border:1px solid #89939c;padding:5px;text-align:center}.sheet-paper th{background:#e7eee9}.sheet-paper input{max-width:100%;box-sizing:border-box;border:1px solid #bdc3c7;border-radius:3px;padding:4px}.sheet-paper input[type=number]{width:80px;text-align:center}.sheet-scroll{overflow:auto}.sheet-metadata{display:flex;gap:10px;flex-wrap:wrap}.sheet-metadata label{flex:1;min-width:130px}.sheet-metadata input{display:block;width:100%}@media print{@page{size:A4 landscape;margin:10mm}body>*:not(main):not(.aggregate-sheet-page){display:none!important}main>*:not(.aggregate-sheet-page){display:none!important}.sheet-toolbar,[data-sheet-errors],[data-sheet-status],.sheet-screen-only{display:none!important}.aggregate-sheet-page{padding:0;max-width:none}.sheet-paper{border:0;margin:0;padding:0;break-after:page}.sheet-paper:last-of-type{break-after:auto}.sheet-paper table{font-size:9px}.sheet-paper td,.sheet-paper th{padding:2px}.sheet-paper input{border:0;padding:0;font-size:9px}.sheet-paper input[type=number]{width:48px}.sheet-scroll{overflow:visible}.sheet-paper h2{font-size:16px}.sheet-paper h3{font-size:12px}}`;
    style.textContent+=`
    .aggregate-sheet-page{max-width:1092px;padding:20px;font-family:Arial,sans-serif;color:#2c3e50}
    .aggregate-sheet-page .sheet-toolbar{margin-bottom:12px}
    .aggregate-sheet-page .sheet-paper{padding:20px;margin:0;border-radius:6px;border-color:#bdc3c7}
    .aggregate-sheet-page .sheet-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:2px solid #2e7d32;padding-bottom:12px}
    .aggregate-sheet-page .sheet-heading h2{margin:0;color:#2e7d32;font-size:19px;flex:1}
    .aggregate-sheet-page .sheet-reset{background:#95a5a6;color:white;font-size:12px;white-space:nowrap}
    .aggregate-sheet-page .sheet-print{background:#337ab7;color:white;font-size:12px;white-space:nowrap}
    .aggregate-sheet-page .sheet-caption{text-align:center;color:#2e7d32;font-weight:bold;font-size:14px;margin:10px 0 6px}
    .aggregate-sheet-page .sheet-period{font-size:12px;margin:6px 0 16px;color:#526373}
    .aggregate-sheet-page .sheet-settings{display:grid;grid-template-columns:1fr 1fr;gap:15px;font-size:13px;margin-bottom:18px}
    .aggregate-sheet-page .sheet-settings label{display:block;font-weight:bold}
    .aggregate-sheet-page .sheet-equipment{display:block;width:100%;margin-top:6px;height:37px;background:white;color:#2c3e50;font-size:12px;padding:8px}
    .aggregate-sheet-page .sheet-rate-panel{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#f5f6f7;border:1px solid #bdc3c7;border-radius:4px;padding:7px;margin-top:6px;min-height:37px;box-sizing:border-box;font-size:12px}
    .aggregate-sheet-page .sheet-rate-panel input{width:100px;font-size:12px}
    .aggregate-sheet-page .sheet-top-grid{display:grid;grid-template-columns:2fr 1fr;gap:15px;margin-bottom:20px}
    .aggregate-sheet-page .sheet-panel{background:#f5f6f7;border:1px solid #d5d8dc;border-radius:5px;padding:12px;min-width:0}
    .aggregate-sheet-page .sheet-summary-scroll{height:230px;background:white}
    .aggregate-sheet-page .sheet-summary-scroll table{min-width:580px}
    .aggregate-sheet-page table{width:100%;border-collapse:collapse;font-size:12px}
    .aggregate-sheet-page th,.aggregate-sheet-page td{border:1px solid #bdc3c7;padding:5px;text-align:center;height:25px;box-sizing:border-box}
    .aggregate-sheet-page thead th{background:#2e7d32;color:white;position:sticky;top:0;z-index:1}
    .aggregate-sheet-page tfoot th,.aggregate-sheet-page tfoot td{background:#e8f5e9;font-weight:bold;position:sticky;bottom:0}
    .aggregate-sheet-page .sheet-summary-scroll th{font-size:10px}
    .aggregate-sheet-page .sheet-source-note{font-size:11px;color:#687783;margin:9px 0 0;line-height:1.4}
    .aggregate-sheet-page .sheet-limit{border:1px solid #ff9800;background:#fff9eb;border-radius:4px;padding:12px;color:#d35400;font-size:12px}
    .aggregate-sheet-page .sheet-limit input{display:block;width:100%;margin:7px 0;background:white;border-color:#ff9800}
    .aggregate-sheet-page .sheet-limit small{font-size:10px;color:#7f8c8d}
    .aggregate-sheet-page .sheet-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:12px}
    .aggregate-sheet-page .sheet-stats>div{padding:10px 5px;background:white;border:1px solid #ddd;border-radius:4px;text-align:center;color:#7f8c8d;font-size:11px}
    .aggregate-sheet-page .sheet-stats strong{display:block;color:#2980b9;font-size:15px;margin-top:5px}
    .aggregate-sheet-page .sheet-original{font-size:11px;line-height:1.5;color:#687783}
    .aggregate-sheet-page .sheet-daily-panel{padding:14px;border:1px solid #d5d8dc;border-radius:5px;min-width:0}
    .aggregate-sheet-page .sheet-control{font-size:12px;color:#555;margin:0 0 12px}
    .aggregate-sheet-page .sheet-daily-panel h3{text-align:left;font-size:14px;margin:0 0 12px;border-bottom:1px solid #eee;padding-bottom:10px}
    .aggregate-sheet-page .sheet-daily-scroll{max-height:460px}
    .aggregate-sheet-page .sheet-daily-scroll table{min-width:650px}
    .aggregate-sheet-page .sheet-hours{color:#0066b5;white-space:nowrap}
    .aggregate-sheet-page .sheet-hours input,.aggregate-sheet-page input.sheet-oil{width:65px;padding:2px 4px;font-size:12px;color:#0066b5}
    .aggregate-sheet-page .sheet-fuel{color:#e53935;font-weight:bold}
    .aggregate-sheet-page .sheet-oil{color:#168ddd}
    .aggregate-sheet-page .sheet-errors{white-space:pre-line;color:#b03a2e;font-size:12px;background:#fff1ed;padding:10px;border:1px solid #efc5bd;border-radius:4px}
    .aggregate-sheet-page .sheet-errors:empty{display:none}
    .aggregate-sheet-page .sheet-document-details{margin-top:18px;font-size:12px}
    .aggregate-sheet-page .sheet-document-details summary{cursor:pointer;font-weight:bold;margin-bottom:10px}
    .aggregate-sheet-page .sheet-metadata label{font-size:12px}
    @media(max-width:760px){.aggregate-sheet-page{padding:10px}.aggregate-sheet-page .sheet-paper{padding:12px}.aggregate-sheet-page .sheet-heading{flex-wrap:wrap}.aggregate-sheet-page .sheet-heading h2{flex-basis:100%;order:-1;font-size:17px}.aggregate-sheet-page .sheet-settings,.aggregate-sheet-page .sheet-top-grid{grid-template-columns:1fr}.aggregate-sheet-page .sheet-summary-scroll{height:auto;max-height:230px}}
    @media print{.aggregate-sheet-page{max-width:none;padding:0}.aggregate-sheet-page .sheet-paper{padding:0;border:0}.aggregate-sheet-page .sheet-heading h2{font-size:17px;color:black}.aggregate-sheet-page .sheet-heading .action-btn{display:none}.aggregate-sheet-page .sheet-top-grid{grid-template-columns:2fr 1fr}.aggregate-sheet-page .sheet-summary-scroll,.aggregate-sheet-page .sheet-daily-scroll{height:auto;max-height:none;overflow:visible}.aggregate-sheet-page .sheet-summary-scroll table,.aggregate-sheet-page .sheet-daily-scroll table{min-width:0}.aggregate-sheet-page thead th,.aggregate-sheet-page tfoot th,.aggregate-sheet-page tfoot td{position:static}.aggregate-sheet-page tr{break-inside:avoid}.aggregate-sheet-page .sheet-daily-panel{padding:8px}.aggregate-sheet-page .sheet-document-details{display:none}.aggregate-sheet-page table{font-size:10px}.aggregate-sheet-page td,.aggregate-sheet-page th{height:auto;padding:3px}}
    `;
    window.addEventListener('hashchange',openFromHash);
    document.addEventListener('click',event=>{
        if(current&&event.target.closest('.nav-btn')){
            current.root.remove();document.body.classList.remove('aggregate-sheet-active');style.remove();
            history.replaceState(null,'',location.pathname+location.search);current=null;
        }
    });
    document.addEventListener('DOMContentLoaded',()=>setTimeout(openFromHash,250));
})();
