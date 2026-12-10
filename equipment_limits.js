// Shared fuel limits: litres/hour × operating hours/day × days.
function equipmentLimitNumber(value) {
    const text = String(value ?? '').trim().replace(',', '.');
    if (!/^\d+(?:\.\d*)?$/.test(text)) return null;
    const number = Number(text);
    return Number.isFinite(number) && number >= 0 ? number : null;
}

function applyEquipmentFuelLimits(item, defaultHours = 12, overwrite = false) {
    const rate = equipmentLimitNumber(item.consumption);
    if (rate === null) return item;
    const blank = value => value === undefined || value === null || String(value).trim() === '';
    const hours = blank(item.motoHoursDay) ? defaultHours : equipmentLimitNumber(item.motoHoursDay);
    if (hours === null || hours > 24) return item;
    if (blank(item.motoHoursDay)) item.motoHoursDay = String(hours);
    for (const days of [5,10,30]) {
        const field = 'max' + days + 'Days';
        if (overwrite || blank(item[field])) item[field] = (rate * hours * days).toFixed(2);
    }
    return item;
}

function updateEquipmentFuelLimitCells(item, handler) {
    if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll('input[oninput]').forEach(input => {
        const action = input.getAttribute('oninput') || '';
        for (const field of ['max5Days','max10Days','max30Days','motoHoursDay']) {
            if (action.startsWith(`${handler}(${item.id}, '${field}',`)) input.value = item[field] ?? '';
        }
    });
}
function syncEquipmentModelFields(list, item, prop, value, updater, tbody) {
    const fields = ['kw','fuelType','consumption','oilNorm10Days','orderAct'];
    const model = String(item.model ?? '').trim().toLowerCase();
    if (!model || (prop !== 'model' && !fields.includes(prop))) return;
    const peers = list.filter(other => other !== item && Boolean(other.kesOnly) === Boolean(item.kesOnly) && String(other.model ?? '').trim().toLowerCase() === model);
    if (prop === 'model') {
        for (const field of fields) {
            const values = new Set(peers.map(other => String(other[field] ?? '').trim()).filter(Boolean));
            if (values.size === 1) item[field] = values.values().next().value;
        }
        if (typeof applyEquipmentFuelLimits === 'function') applyEquipmentFuelLimits(item,12,true);
    } else {
        for (const other of peers) {
            other[prop] = value;
            if (prop === 'consumption') { applyEquipmentFuelLimits(other,12,true); updateEquipmentFuelLimitCells(other,updater); if(typeof updateEquipmentPlanningCells==='function')updateEquipmentPlanningCells(other,updater); }
            const cell = document.querySelector?.(`#${tbody} input[oninput^="${updater}(${Number(other.id)}, '${prop}',"]`);
            if (cell) { cell.value = value; if (prop === 'orderAct') updateGeneratorOrderActLink(cell); }
        }
    }
}

function equipmentOrderActCell(item, updater) {
    const escape = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
    const url = generatorOrderActUrl(item.orderAct);
    return `<div style="display:flex;align-items:center;gap:4px"><input type="text" class="table-cell-input" aria-label="Наказ/ Акт" value="${escape(item.orderAct)}" oninput="${updater}(${Number(item.id)}, 'orderAct', this.value); updateGeneratorOrderActLink(this)" style="flex:1;min-width:0;width:100%;box-sizing:border-box;padding:3px"><a href="${escape(url)}" target="_blank" rel="noopener noreferrer" title="Відкрити посилання" aria-label="Відкрити посилання"${url?'':' hidden'}>↗</a></div>`;
}


// Generator planning uses a per-item day count and the existing operating hours/day.
function equipmentPlanningValues(item) {
    const daysText=item.planningDays===undefined||item.planningDays===null?'5':String(item.planningDays);
    const days=equipmentLimitNumber(daysText),hours=equipmentLimitNumber(item.motoHoursDay),rate=equipmentLimitNumber(item.consumption);
    const fuel=days!==null&&Number.isInteger(days)&&hours!==null&&hours<=24&&rate!==null?(days*hours*rate).toFixed(2):'';
    return {planningDays:daysText,planningFuel:fuel};
}
function applyEquipmentPlanning(item) {
    return Object.assign(item,equipmentPlanningValues(item));
}
function updateEquipmentPlanningCells(item,handler) {
    Object.assign(item,equipmentPlanningValues(item));
    if(typeof document==='undefined'||typeof document.querySelectorAll!=='function')return;
    document.querySelectorAll('input[data-planning-handler]').forEach(input=>{
        if(input.getAttribute('data-planning-handler')===handler&&input.getAttribute('data-planning-id')===String(item.id))input.value=item.planningFuel;
    });
}

function equipmentPlanningHeader(field, title, category) {
    return `<th style="padding:6px 4px;min-width:96px;white-space:normal"><span>${title}</span><input type="number" min="0" ${field==='planningDays'?'step="1"':'max="24" step="0.1"'} aria-label="${title} для всіх" placeholder="Для всіх" title="Застосувати до всіх агрегатів цієї вкладки: Enter або вихід з поля" style="display:block;width:100%;box-sizing:border-box;margin-top:3px;height:21px" onchange="applyEquipmentPlanningToAll('${category}','${field}',this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}"></th>`;
}
function applyEquipmentPlanningToAll(category, field, value) {
    const n=equipmentLimitNumber(value);
    if(n===null || !['planningDays','motoHoursDay'].includes(field) || (field==='planningDays'?!Number.isInteger(n):n>24)) return false;
    const config={generators:[getGeneratorsList,updateGeneratorProp,renderGeneratorsView],webasto:[getWebastoList,updateWebastoProp,renderWebastoView],heaters:[getHeatersList,updateHeatersProp,renderHeatersView],chainsaws:[getChainsawsList,updateChainsawsProp,renderChainsawsView],pumps:[getPumpsList,updatePumpsProp,renderPumpsView],hammers:[getHammersList,updateHammersProp,renderHammersView]}[category];
    if(!config)return false;
    config[0]().filter(item=>window.isEquipmentVisibleInCurrentInventory?.(item)!==false).forEach(item=>config[1](item.id,field,String(n)));
    config[2]();return true;
}
