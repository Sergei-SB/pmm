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
    for(let day=1;day<=days;day++) {
        const date=state.month+'-'+String(day).padStart(2,'0');
        const hours=Number(String(state.hours?.[date]??'').replace(',','.'));
        const oil=Number(String(state.oil?.[date]??'').replace(',','.'));
        if(hours<0||hours>12||!Number.isFinite(hours)||Math.abs(hours*100-Math.round(hours*100))>1e-7||oil<0||!Number.isFinite(oil)) errors.push(`${date}: вкажіть від 0 до 12 м/г, до сотих, та невід’ємне мастило.`);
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
        const inventory=getAllEquipmentList().find(row=>row.category===item.category&&`${row.category}_${row.id}`===item.uniqueId);
        return aggregateInventoryNumber(inventory?.consumption);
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
        const errors=[...receipts.problems,...(rate>0?[]:['В обліку обладнання не вказано коректний розхід.']),...result.errors];
        root.querySelector('[data-sheet-errors]').textContent=errors.join('\n');
        root.querySelector('[data-sheet-save]').disabled=!canEditEquipmentReport()||errors.length>0||!Object.values(state.hours).some(value=>String(value).trim()!=='');
        for(const row of result.rows){
            const tr=root.querySelector(`[data-day="${row.date}"]`);
            for(const key of ['received','fuel','end'])tr.querySelector(`[data-result="${key}"]`).textContent=fmt(row[key]);
        }
        const receiptDates=[...new Set(receipts.entries.map(r=>r.date))];
        const groups=[...new Set([state.month+'-01',...receiptDates])];
        root.querySelector('[data-sheet-summary]').innerHTML=groups.map((date,index)=>{
            const next=groups[index+1]||state.month+'-32';
            const days=result.rows.filter(row=>row.date>=date&&row.date<next);
            const start=result.rows.find(row=>row.date===date)?.start??Number(state.opening);
            const rec=days.reduce((sum,row)=>sum+row.received,0),fuel=days.reduce((sum,row)=>sum+row.fuel,0);
            const end=days.at(-1)?.end??start;
            return `<tr><td>${esc(item.fuelType)} ${date.slice(8)+'.'+date.slice(5,7)}</td><td>${esc(state.nomenclature||'')}</td><td>л</td><td>${fmt(start)}</td><td>${fmt(rec)}</td><td>${fmt(end)}</td><td>${fmt(fuel)}</td><td>${fmt(fuel)}</td><td>0,00</td><td>0,00</td></tr>`;
        }).join('');
        const total=root.querySelector('[data-summary-total]');
        total.innerHTML=`<th colspan="3">Всього</th><td>${fmt(state.opening)}</td><td>${fmt(result.totalReceived)}</td><td>${fmt(result.balance)}</td><td>${fmt(result.totalFuel)}</td><td>${fmt(result.totalFuel)}</td><td>0,00</td><td>0,00</td>`;
        root.querySelector('[data-daily-total]').innerHTML=`<th>Всього</th><td>${fmt(result.totalHours)} м/г</td><td>${fmt(result.totalReceived)}</td><td>${fmt(result.totalFuel)}</td><td>${fmt(result.totalOil)}</td><td>${fmt(result.balance)}</td><td></td>`;
        root.querySelector('[data-sheet-control]').textContent=`${fmt(state.opening)} + ${fmt(result.totalReceived)} − ${fmt(result.totalFuel)} = ${fmt(result.balance)} л`;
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
        const state={...(row._workSheet||{}),month,opening,hours:{...(row._workSheet?.hours||{})},oil:{...(row._workSheet?.oil||{})}};
        const root=document.createElement('section');root.id='aggregate-work-sheet-page';root.className='aggregate-sheet-page';
        document.body.classList.add('aggregate-sheet-active');
        if(!style.isConnected)document.head.append(style);
        document.getElementById(root.id)?.remove();document.querySelectorAll('.view-section').forEach(el=>{el.classList.remove('active');el.style.display='none';});
        const rate=Number(state.rate??rateFor(item));state.rate=rate;
        current={root,state,receipts,item,rate,period,base:reportFingerprint(row)};
        root.innerHTML=`<div class="sheet-toolbar"><a class="action-btn" href="${esc(location.pathname)}">← До сайту</a><button type="button" class="action-btn" data-sheet-save>💾 Зберегти у звіт</button><button type="button" class="action-btn" style="background:#3b80b8;color:white" onclick="window.print()">🖨️ Друк</button></div>
        <p data-sheet-errors role="alert" style="color:#b03a2e;white-space:pre-line"></p>
        <article class="sheet-paper"><p style="text-align:right">Робочий лист агрегата</p><h2>РОБОЧИЙ ЛИСТ АГРЕГАТА № ${esc(item.waybillNumber||'—')}</h2>
        <h3>${esc(item.category)} ${esc(item.model)} · с/н ${esc(item.serialNumber)}</h3>
        <p>Період: ${esc(period)} · ${esc(month.slice(0,4))} р. · Підрозділ: ${esc(item.subdivision||'Без підрозділу')}</p>
        <div class="sheet-metadata">${[['documentCode','Код документа','003'],['documentNumber','№ документа',item.waybillNumber||''],['basis','Підстава (ціль)',''],['engine','Марка / № двигуна',''],['service','Служба',''],['unit','Військова частина',''],['nomenclature','Код номенклатури','']].map(([key,label,value])=>`<label>${label}<input data-meta="${key}" value="${esc(state[key]??value)}"></label>`).join('')}</div>
        <p>Розхід: <strong>${fmtRate(rate)} л/м/г</strong> · Ліміт: <strong>12 м/г на день</strong></p>
        <h3>Підсумкові дані за місяць</h3><div class="sheet-scroll"><table><thead><tr>${['Найменування ПММ / дата','Код номенклатури','Од. виміру','Залишок на початок','Отримано','Залишок на кінець','Витрачено ПММ','Потреба за нормою','Економія','Перевитрата'].map(t=>`<th>${t}</th>`).join('')}</tr></thead><tbody data-sheet-summary></tbody><tfoot><tr data-summary-total></tr></tfoot></table></div>
        <p data-sheet-control></p><p>Залишок у вихідному звіті: <strong data-sheet-original-balance>${row.nextFuel==null||row.nextFuel===''?'не вказано':fmt(evaluateExpression(row.nextFuel))+' л'}</strong></p><label>Відповідальна особа / підпис<input data-meta="responsible" value="${esc(state.responsible||'')}"></label></article>
        <article class="sheet-paper sheet-second"><h2>КОРІНЕЦЬ РОБОЧОГО ЛИСТА АГРЕГАТА № ${esc(item.waybillNumber||'—')}</h2>
        <p>${esc(item.model)} · ${esc(item.serialNumber)} · ${esc(month)} · ${fmtRate(rate)} л/м/г</p>
        <p class="sheet-screen-only">Введіть фактичні мотогодини та витрату мастила. Пальне = мотогодини × розхід, до сотих. Після збереження кінцевий залишок і мотогодини оновляться у звіті. Початковий залишок і всі заправки взято зі звіту; порожні мотогодини очікують заповнення.</p>
        <div class="sheet-scroll"><table><thead><tr><th>Число місяця</th><th>Виконана робота, м/г × л/м/г</th><th>Отримано ПММ, л</th><th>Витрачено пального, л</th><th>Мастило, л</th><th>Залишок, л</th><th>Підпис моториста</th></tr></thead><tbody>${aggregateSheetCalculate(state,receipts.entries,rate).rows.map(day=>`<tr data-day="${day.date}"><td>${day.date.slice(8)+'.'+day.date.slice(5,7)}</td><td><input type="number" min="0" max="12" step="0.01" data-hours="${day.date}" aria-label="Мотогодини ${day.date}" value="${esc(state.hours[day.date]??'')}"> × ${fmtRate(rate)}</td><td data-result="received"></td><td data-result="fuel"></td><td><input type="number" min="0" step="0.01" data-oil="${day.date}" aria-label="Мастило ${day.date}" value="${esc(state.oil[day.date]??'')}"></td><td data-result="end"></td><td>${esc(state.operator||'')}</td></tr>`).join('')}</tbody><tfoot><tr data-daily-total></tr></tfoot></table></div>
        <label>Моторист (оператор)<input data-meta="operator" value="${esc(state.operator||'')}"></label></article><p data-sheet-status role="status"></p>`;
        (document.querySelector('main')||document.body).append(root);
        root.addEventListener('input',event=>{
            const input=event.target;if(input.dataset.hours)state.hours[input.dataset.hours]=input.value;
            else if(input.dataset.oil)state.oil[input.dataset.oil]=input.value;
            else if(input.dataset.meta)state[input.dataset.meta]=input.value;
            if(!input.dataset.meta)refresh();
        });
        root.querySelector('[data-sheet-save]').onclick=()=>{
            try{
                const fresh=readEquipmentReportData(period);
                if(!(rate>0)||receipts.problems.length)throw Error('Уточніть розхід і дати заправок перед збереженням.');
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
        if(!canEditEquipmentReport())root.querySelectorAll('input').forEach(input=>input.disabled=true);
        refresh();
    }
    const style=document.createElement('style');style.textContent=`body.aggregate-sheet-active .view-section{display:none!important}.aggregate-sheet-page{padding:20px;max-width:1300px;margin:auto}.sheet-toolbar{display:flex;gap:10px;flex-wrap:wrap}.sheet-paper{background:white;border:1px solid #bdc3c7;padding:22px;margin:20px 0}.sheet-paper h2,.sheet-paper h3{text-align:center}.sheet-paper table{width:100%;border-collapse:collapse;font-size:12px}.sheet-paper th,.sheet-paper td{border:1px solid #89939c;padding:5px;text-align:center}.sheet-paper th{background:#e7eee9}.sheet-paper input{max-width:100%;box-sizing:border-box;border:1px solid #bdc3c7;border-radius:3px;padding:4px}.sheet-paper input[type=number]{width:80px;text-align:center}.sheet-scroll{overflow:auto}.sheet-metadata{display:flex;gap:10px;flex-wrap:wrap}.sheet-metadata label{flex:1;min-width:130px}.sheet-metadata input{display:block;width:100%}@media print{@page{size:A4 landscape;margin:10mm}body>*:not(main):not(.aggregate-sheet-page){display:none!important}main>*:not(.aggregate-sheet-page){display:none!important}.sheet-toolbar,[data-sheet-errors],[data-sheet-status],.sheet-screen-only{display:none!important}.aggregate-sheet-page{padding:0;max-width:none}.sheet-paper{border:0;margin:0;padding:0;break-after:page}.sheet-paper:last-of-type{break-after:auto}.sheet-paper table{font-size:9px}.sheet-paper td,.sheet-paper th{padding:2px}.sheet-paper input{border:0;padding:0;font-size:9px}.sheet-paper input[type=number]{width:48px}.sheet-scroll{overflow:visible}.sheet-paper h2{font-size:16px}.sheet-paper h3{font-size:12px}}`;
    window.addEventListener('hashchange',openFromHash);
    document.addEventListener('click',event=>{
        if(current&&event.target.closest('.nav-btn')){
            current.root.remove();document.body.classList.remove('aggregate-sheet-active');style.remove();
            history.replaceState(null,'',location.pathname+location.search);current=null;
        }
    });
    document.addEventListener('DOMContentLoaded',()=>setTimeout(openFromHash,250));
})();
