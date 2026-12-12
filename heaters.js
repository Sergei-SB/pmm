// ==========================================
// ЛОГІКА ОБЛІКУ ТЕПЛОВИХ ПУШОК (heaters.js)
// ==========================================

const CURRENT_HEAT_VERSION = 'v2_full_list';

let defaultHeatersData = [
    { id: 1, model: "ITA-35THL", kw: "35", fuelType: "ДП", consumption: "2.40", max5Days: "144.00", max10Days: "288.0", max30Days: "864.0", motoHoursDay: "12", oilNorm10Days: "0.50", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "ITA-35-1", note: "" },
];

let heatersFilters = { service:"",waybillNumber:"",serialNumber:"",model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };

function getHeatersList() {
    try {
        const stored = localStorage.getItem('heaters_custom_data');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(item => applyEquipmentPlanning(typeof applyEquipmentFuelLimits === 'function' ? applyEquipmentFuelLimits(item) : item));
        }
    } catch(e) {}
    localStorage.setItem('heaters_custom_data', JSON.stringify(defaultHeatersData));
    return defaultHeatersData.map(applyEquipmentPlanning);
}

function saveHeatersList(list) { localStorage.setItem('heaters_custom_data', JSON.stringify(list)); }

function printHeatersTable() {
    const printWindow = window.open('', '_blank');
    let list = getHeatersList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item).filter(item => !/знищ/ui.test(String(item.note || item.comment || '')));
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8"><title>Облік теплових пушок</title>
            <style>
                body { font-family: Arial, sans-serif; font-size: 11px; color: #000; margin: 10px; }
                h2 { text-align: center; margin-bottom: 15px; font-size: 14px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                th, td { border: 1px solid #333; padding: 4px 6px; text-align: center; }
                th { background-color: #2e7d32 !important; color: white !important; font-size: 11px; }
                td:nth-child(2) { text-align: left; }
                @media print { @page { size: landscape; margin: 10mm; } }
            </style>
        </head>
        <body>
            <h2>ОБЛІК ТА НОРМИ ВИТРАТ ПАЛИВА І МАСТИЛ ТЕПЛОВИХ ПУШОК</h2>
            <table>
                <thead>
                    <tr>
                        <th>№</th><th>Модель</th><th>кВт</th><th>Тип пал.</th><th>літ/год</th><th>Oil</th>
                        <th>Кількість днів</th><th>Мотогодин на день</th><th>Потрібно пального, л</th><th>№ А/Л</th><th>Служба</th>
                        <th>Підрозділ</th><th>Командир підрозділу</th><th>Мат. Відп. Особа</th><th>Моторист</th><th>Де знаходиться</th><th>Серійний номер</th><th>Мотогодини</th><th>Примітка</th>
                    </tr>
                </thead>
                <tbody>
    `;
    list.forEach((item, index) => {
        html += `<tr>
            <td>${index + 1}</td><td>${item.model || ''}</td><td>${item.kw || ''}</td><td>${item.fuelType || ''}</td>
            <td>${item.consumption || ''}</td><td>${item.oilNorm10Days || ''}</td><td>${escapeHtml(equipmentPlanningValues(item).planningDays)}</td><td>${item.motoHoursDay ?? ""}</td><td>${equipmentPlanningValues(item).planningFuel}</td>
            <td>${escapeHtml(generatorReportWaybills('Теплова пушка',getHeatersList()).get(`Теплова пушка_${item.id}`)||'')}</td><td>${escapeHtml(item.service||'')}</td><td>${item.subdivision || ''}</td><td>${escapeHtml(item.unitCommander || '')}</td><td>${item.responsiblePerson || ''}</td><td>${escapeHtml(item.motorist || '')}</td><td>${item.locationSubdivision || ''}</td>
            <td>${item.serialNumber || ''}</td><td>${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(inventoryReportPeriod())?.month,'Теплова пушка_'+item.id))}</td><td>${item.note || ''}</td>
        </tr>`;
    });
    html += `</tbody></table></body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
}

function renderHeatersView() {
    const wrapper = document.getElementById('equipment-table-wrapper');
    if (!wrapper) return;

    ['print-generators-btn', 'print-webasto-btn', 'print-heaters-btn', 'print-chainsaws-btn'].forEach(btnId => {
        const oldB = document.getElementById(btnId);
        if (oldB) oldB.remove();
    });

    const addBtn = document.querySelector('button[onclick*="addCurrentEquipmentRow"]') || document.querySelector('.equipment-actions-bar button');
    if (addBtn) {
        const parentBar = addBtn.parentElement;
        if (parentBar) {
            parentBar.style.display = 'flex';
            parentBar.style.justifyContent = 'space-between';
            parentBar.style.alignItems = 'center';
            parentBar.style.width = '100%';

            // Кнопка скидання фільтрів
            let resetBtn = document.getElementById('reset-heat-filters-btn');
            const hasFilters = (typeof hasAnyActiveExcelFilters === 'function' && hasAnyActiveExcelFilters('heaters')) || 
                               heatersFilters.service || heatersFilters.waybillNumber || heatersFilters.serialNumber || heatersFilters.model || heatersFilters.subdivision || heatersFilters.responsiblePerson || heatersFilters.locationSubdivision;
            
            if (hasFilters) {
                if (!resetBtn) {
                    resetBtn = document.createElement('button');
                    resetBtn.id = 'reset-heat-filters-btn';
                    resetBtn.className = 'action-btn';
                    parentBar.insertBefore(resetBtn, addBtn);
                }
                resetBtn.style.cssText = 'background-color: #e67e22; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; margin-left: auto; margin-right: 10px; display: inline-flex; align-items: center; gap: 4px;';
                resetBtn.innerHTML = '<span>🔄</span> Скинути фільтри';
                resetBtn.onclick = () => {
                    heatersFilters = { model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };
                    if (typeof clearAllExcelFiltersForCategory === 'function') clearAllExcelFiltersForCategory('heaters');
                    renderHeatersView();
                };
            } else if (resetBtn) {
                resetBtn.remove();
            }

            let printBtn = document.getElementById('universal-print-btn');
            if (!printBtn) {
                printBtn = document.createElement('button');
                printBtn.id = 'universal-print-btn';
                printBtn.className = 'action-btn print-btn';
                parentBar.insertBefore(printBtn, addBtn);
            }
            printBtn.onclick = printCurrentEquipmentTable;
            printBtn.innerHTML = '<span style="font-size: 14px; margin-right: 6px; vertical-align: middle;">🖨️</span> Друк';
            printBtn.style.cssText = 'background-color: #337ab7; color: white; border: none; padding: 6px 14px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; display: inline-flex; align-items: center; white-space: nowrap; margin-right: 10px;' + (!hasFilters ? ' margin-left: auto;' : '');
        }
    }

    const efBtn = (colKey, title) => typeof renderExcelHeaderFilterButton === 'function' ? renderExcelHeaderFilterButton('heaters', colKey, title) : '';

    wrapper.innerHTML = `
        ${inventoryPeriodToolbar()}
        <datalist id="heaters-service-options"><option value="КЕС"></option><option value="ІС 3122"></option><option value="ІС 3102"></option></datalist>
        <style>#heaters-table th:nth-child(5),#heaters-table td:nth-child(5){width:78px!important;min-width:78px!important}#heaters-table th:nth-child(6),#heaters-table td:nth-child(6){width:46px!important;min-width:46px!important}#heaters-table th:nth-child(10),#heaters-table td:nth-child(10){width:68px!important;min-width:68px!important}#heaters-table th input{display:block!important}#heaters-table th{white-space:normal!important;overflow:visible!important}</style>
        <table id="heaters-table" class="compact-base-table" style="width: 100%; border-collapse: collapse; background: white; font-size: 12px;">
            <thead>
                <tr style="background-color: #2e7d32; color: white;">
                    <th style="padding: 6px 4px; width: 35px;">№</th>
                    <th style="padding: 6px 4px; min-width: 190px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Модель</span>
                            ${efBtn('model', 'Модель')}
                        </div>
                        <input type="text" id="filter-heat-model" placeholder="Фільтр..." value="${heatersFilters.model}" oninput="updateHeatFilter('model', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; width: 50px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>кВт</span>
                            ${efBtn('kw', 'Потужність (кВт)')}
                        </div>
                    </th>
                    <th style="padding: 6px 4px; width: 55px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Тип пал.</span>
                            ${efBtn('fuelType', 'Тип пального')}
                        </div>
                    </th>
                    <th style="padding: 6px 4px; width: 60px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>літ/год</span>
                            ${efBtn('consumption', 'Розхід')}
                        </div>
                    </th>
                    <th style="padding: 6px 4px; width: 65px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Oil</span>
                            ${efBtn('oilNorm10Days', 'Норма мастил')}
                        </div>
                    </th>
                    ${equipmentPlanningHeader('planningDays','Кількість днів','heaters')}${equipmentPlanningHeader('motoHoursDay','Мотогодин на день','heaters')}<th>Потрібно пального, л ${efBtn('planningFuel','Потрібно пального, л')}</th>
                    <th style="min-width:78px;white-space:normal;overflow:visible">№ А/Л${inventoryNumberedToggle('heaters')}<input type="search" id="filter-heat-waybill" placeholder="Фільтр..." value="${escapeHtml(heatersFilters.waybillNumber||'')}" oninput="updateHeatFilter('waybillNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
                    <th style="padding:6px 4px;min-width:100px;width:100px;white-space:normal!important;overflow:visible!important"><div style="display:flex;justify-content:center;align-items:center;gap:4px">Служба ${efBtn('service','Служба')}</div><input type="search" id="filter-heat-service" list="heaters-service-options" placeholder="Фільтр..." value="${escapeHtml(heatersFilters.service||'')}" oninput="updateHeatFilter('service',this.value)" style="display:block!important;width:100%;min-width:0;box-sizing:border-box;font-size:11px;padding:2px;margin-top:3px;height:21px;border:1px solid #1b5e20;border-radius:2px"></th>
                    <th style="padding: 6px 4px; min-width: 90px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Підрозділ</span>
                            ${efBtn('subdivision', 'Підрозділ')}
                        </div>
                        <input type="text" id="filter-heat-sub" placeholder="Фільтр..." value="${heatersFilters.subdivision}" oninput="updateHeatFilter('subdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">Командир підрозділу ${efBtn('unitCommander', 'Командир підрозділу')}</th>
                    <th style="padding: 6px 4px; min-width: 130px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Мат. Відп. Особа</span>
                            ${efBtn('responsiblePerson', 'Відповідальна особа')}
                        </div>
                        <input type="text" id="filter-heat-resp" placeholder="Фільтр..." value="${heatersFilters.responsiblePerson}" oninput="updateHeatFilter('responsiblePerson', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">Моторист ${efBtn('motorist', 'Моторист')}</th>
                    <th style="padding: 6px 4px; min-width: 100px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Де знаходиться</span>
                            ${efBtn('locationSubdivision', 'Де знаходиться')}
                        </div>
                        <input type="text" id="filter-heat-loc" placeholder="Фільтр..." value="${heatersFilters.locationSubdivision}" oninput="updateHeatFilter('locationSubdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 120px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Серійний номер</span>
                            
                        </div>
                    <input type="search" id="filter-heat-serial" placeholder="Фільтр..." value="${escapeHtml(heatersFilters.serialNumber||'')}" oninput="updateHeatFilter('serialNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
                    <th style="min-width:68px">Мотогодини</th>
                    <th style="padding: 6px 4px; min-width: 80px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Примітка</span>
                            
                        </div>
                    </th>
                    <th style="padding: 6px 4px; min-width: 110px;">Наказ/ Акт</th>
                    <th style="padding: 6px 4px; width: 60px;">Дія</th>
                </tr>
            </thead>
            <tbody id="heaters-tbody"></tbody>
        </table>
        <datalist id="heaters-model-datalist">
            ${defaultHeatersData.map(item => `<option value="${item.model}">`).join('')}
        </datalist>
    `;

    const tbody = document.getElementById('heaters-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let list = getHeatersList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item);
    if(['max5Days','max10Days','max30Days'].includes(window.excelSortState?.heaters?.colKey))delete window.excelSortState.heaters;
    if (typeof applyCategoryExcelSort === 'function') {
        list = applyCategoryExcelSort(list, 'heaters');
    }

    const waybillNumbers=generatorReportWaybills('Теплова пушка',getHeatersList());
    if(window.excelFiltersState?.heaters){for(const key of ['max5Days','max10Days','max30Days'])delete window.excelFiltersState.heaters[key];delete window.excelFiltersState.heaters.serialNumber;delete window.excelFiltersState.heaters.note;}
    const filtered = list.filter(item => {
        if(inventoryNumberedOnly('heaters')&&!String(waybillNumbers.get(`Теплова пушка_${item.id}`)||'').trim())return false;
        if(heatersFilters.waybillNumber&&!String(waybillNumbers.get(`Теплова пушка_${item.id}`)||'').toLowerCase().includes(heatersFilters.waybillNumber.trim().toLowerCase()))return false;
        if(heatersFilters.service&&!String(item.service||'').toLowerCase().includes(heatersFilters.service.trim().toLowerCase()))return false;
        if(heatersFilters.serialNumber&&!String(item.serialNumber||'').toLowerCase().includes(heatersFilters.serialNumber.trim().toLowerCase()))return false;
        if (/знищ/ui.test(String(item.note || item.comment || ''))) return false;

        // Построковий текстовий пошук (швидкий)
        if (heatersFilters.model && !String(item.model || "").toLowerCase().includes(heatersFilters.model.toLowerCase())) return false;
        if (heatersFilters.subdivision && !String(item.subdivision || "").toLowerCase().includes(heatersFilters.subdivision.toLowerCase())) return false;
        if (heatersFilters.responsiblePerson && !String(item.responsiblePerson || "").toLowerCase().includes(heatersFilters.responsiblePerson.toLowerCase())) return false;
        if (heatersFilters.locationSubdivision && !String(item.locationSubdivision || "").toLowerCase().includes(heatersFilters.locationSubdivision.toLowerCase())) return false;

        // Excel-фільтри (мультиселект чекбокси)
        if (typeof itemMatchesExcelFilters === 'function' && !itemMatchesExcelFilters(item, 'heaters')) return false;

        return true;
    });

    filtered.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align: center; padding: 3px 4px;">${index + 1}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" list="heaters-model-datalist" value="${item.model || ''}" onchange="updateHeatersProp(${item.id}, 'model', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.kw || ''}" oninput="updateHeatersProp(${item.id}, 'kw', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.fuelType || ''}" oninput="updateHeatersProp(${item.id}, 'fuelType', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; background-color: #fff9c4; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.consumption || ''}" oninput="updateHeatersProp(${item.id}, 'consumption', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.oilNorm10Days || ''}" oninput="updateHeatersProp(${item.id}, 'oilNorm10Days', this.value)"></td>
            <td style="padding:3px 4px"><input type="number" class="table-cell-input" min="0" step="1" aria-label="Кількість днів" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${escapeHtml(equipmentPlanningValues(item).planningDays)}" oninput="updateHeatersProp(${item.id}, 'planningDays', this.value)"></td>
            <td style="padding:3px 4px"><input type="number" class="table-cell-input" min="0" max="24" step="0.1" aria-label="Мотогодин на день" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${escapeHtml(item.motoHoursDay ?? '')}" oninput="updateHeatersProp(${item.id}, 'motoHoursDay', this.value)"></td>
            <td style="padding:3px 4px"><input type="text" class="table-cell-input" readonly aria-label="Потрібно пального, л" title="літ/год × мотогодин на день × кількість днів" data-planning-handler="updateHeatersProp" data-planning-id="${item.id}" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${equipmentPlanningValues(item).planningFuel}"></td>
            <td style="text-align:center">${escapeHtml(waybillNumbers.get(`Теплова пушка_${item.id}`)||'')}</td>
            <td style="padding:3px 4px"><input class="table-cell-input" list="heaters-service-options" value="${escapeHtml(item.service||'')}" oninput="updateHeatersProp(${item.id},'service',this.value)" style="width:100%;min-width:0;box-sizing:border-box"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.subdivision || ''}" oninput="updateHeatersProp(${item.id}, 'subdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" aria-label="Командир підрозділу" value="${escapeHtml(item.unitCommander || '')}" oninput="updateHeatersProp(${item.id}, 'unitCommander', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.responsiblePerson || ''}" oninput="updateHeatersProp(${item.id}, 'responsiblePerson', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" aria-label="Моторист" value="${escapeHtml(item.motorist || '')}" oninput="updateHeatersProp(${item.id}, 'motorist', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.locationSubdivision || ''}" oninput="updateHeatersProp(${item.id}, 'locationSubdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.serialNumber || ''}" oninput="updateHeatersProp(${item.id}, 'serialNumber', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="text-align:center">${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(equipmentReportPeriod())?.month,'Теплова пушка_'+item.id))}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.note || ''}" oninput="updateHeatersProp(${item.id}, 'note', this.value); if(/знищ/ui.test(this.value)) { renderHeatersView(); }" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;">${equipmentOrderActCell(item, 'updateHeatersProp')}</td>
            <td style="text-align: center; padding: 3px 4px;"><button class="delete-row-btn" style="padding: 2px 6px; font-size: 10px;" onclick="deleteHeatersRow(${item.id})">Видалити</button>${window.kesEquipmentPublishButton?.('heaters', item) || ''}</td>
        `;
        window.decorateKesEquipmentRow?.(tr, item);
        tbody.appendChild(tr);
    });
    window.showKesEquipmentNotice?.(tbody, getHeatersList());
}

function updateHeatFilter(field, val) {
    heatersFilters[field] = val;
    renderHeatersView();
    setTimeout(() => {
        const inputMap = { waybillNumber:'filter-heat-waybill',service:'filter-heat-service',serialNumber:'filter-heat-serial', model: 'filter-heat-model', subdivision: 'filter-heat-sub', responsiblePerson: 'filter-heat-resp', locationSubdivision: 'filter-heat-loc' };
        const el = document.getElementById(inputMap[field]);
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 0);
}

function updateHeatersProp(id, prop, val) {
    let list = getHeatersList();
    const item = list.find(i => Number(i.id) === Number(id));
    if (item) {
        if (window.recordKesEquipmentChange?.(item, prop, val)) {
            saveHeatersList(list);
            if (prop === 'model') renderHeatersView();
            return;
        }
        item[prop] = val;
        if (prop === 'locationSubdivision') item.subdivision = val;
        if (prop === 'model') {
            const model = val.trim().toLowerCase();
            if (model && !String(item.orderAct ?? '').trim()) {
                const values = new Set(list.filter(other => other !== item && String(other.model ?? '').trim().toLowerCase() === model)
                    .map(other => String(other.orderAct ?? '').trim()).filter(Boolean));
                if (values.size === 1) item.orderAct = values.values().next().value;
            }
            const foundRef = defaultHeatersData.find(ref => ref.model.toLowerCase().trim() === val.toLowerCase().trim());
            if (foundRef) {
                item.kw = foundRef.kw;
                item.fuelType = foundRef.fuelType;
                item.consumption = foundRef.consumption;
                item.max5Days = foundRef.max5Days;
                item.max10Days = foundRef.max10Days;
                item.max30Days = foundRef.max30Days;
                item.motoHoursDay = foundRef.motoHoursDay;
                item.oilNorm10Days = foundRef.oilNorm10Days;
            }
        }
        if (['consumption','motoHoursDay'].includes(prop) && typeof applyEquipmentFuelLimits === 'function') {
            applyEquipmentFuelLimits(item, 12, true);
            updateEquipmentFuelLimitCells(item, 'updateHeatersProp');
        }
        if (typeof syncEquipmentModelFields === 'function') syncEquipmentModelFields(list, item, prop, val, 'updateHeatersProp', 'heaters-tbody');
        updateEquipmentPlanningCells(item, 'updateHeatersProp');
        saveHeatersList(list);
        if (prop === 'model') renderHeatersView();
    }
}

function addHeatersRow() {
    let list = getHeatersList();
    const newId = list.length > 0 ? Math.max(...list.map(i => i.id)) + 1 : 1;
    list.push({ id: newId, model: "", ...(window.isKesCabinetActive?.() ? {kesOnly: true} : {}), kw: "", fuelType: "", consumption: "", max5Days: "", max10Days: "", max30Days: "", motoHoursDay: "", oilNorm10Days: "", subdivision: window.isKesCabinetActive?.() ? "КЕС" : "", responsiblePerson: "", locationSubdivision: "", serialNumber: "", note: "" });
    saveHeatersList(list);
    renderHeatersView();
}

function deleteHeatersRow(id) {
    if (!confirm("Ви впевнені, що хочете видалити цей запис?")) return;
    let list = getHeatersList();
    if (window.isKesCabinetActive?.()) {
        const item = list.find(row => Number(row.id) === Number(id));
        if (!item) return;
        item.kesHidden = true;
    } else {
        list = list.filter(i => Number(i.id) !== Number(id));
    }
    saveHeatersList(list);
    renderHeatersView();
}
