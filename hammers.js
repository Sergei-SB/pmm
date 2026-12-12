// ==========================================
// ЛОГІКА ОБЛІКУ БЕНЗОМОЛОТІВ (hammers.js)
// ==========================================

const CURRENT_HAMMER_VERSION = 'v2_full_list';

let defaultHammersData = [];

let hammersFilters = { service:"",waybillNumber:"",serialNumber:"",model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };

function getHammersList() {
    const stored = localStorage.getItem('hammers_custom_data');
    if (stored === null) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('Неправильний формат збережених бензомолотів');
    return parsed.map(item => applyEquipmentPlanning(typeof applyEquipmentFuelLimits === 'function' ? applyEquipmentFuelLimits(item) : item));
}

function canManageHammers(feature = 'eq_edit_hours') {
    const role = typeof window.getCurrentAppRole === 'function' ? window.getCurrentAppRole() : (window.currentRole || 'user');
    if (role === 'developer' || role === 'dev') return true;
    return typeof window.canRoleEdit === 'function' && window.canRoleEdit(role, 'equipment') &&
        (typeof window.canRoleDo !== 'function' || window.canRoleDo(role, feature));
}

function escapeHammerValue(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function saveHammersList(list) { localStorage.setItem('hammers_custom_data', JSON.stringify(list)); }

function printHammersTable() {
    const printWindow = window.open('', '_blank');
    let list = getHammersList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item).filter(item => !/знищ/ui.test(String(item.note || item.comment || '')));
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8"><title>Облік бензомолотів</title>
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
            <h2>ОБЛІК ТА НОРМИ ВИТРАТ ПАЛИВА І МАСТИЛ БЕНЗОМОЛОТІВ</h2>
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
            <td>${index + 1}</td><td>${escapeHammerValue(item.model)}</td><td>${escapeHammerValue(item.kw)}</td><td>${escapeHammerValue(item.fuelType)}</td>
            <td>${escapeHammerValue(item.consumption)}</td><td>${escapeHammerValue(item.oilNorm10Days)}</td><td>${escapeHtml(equipmentPlanningValues(item).planningDays)}</td><td>${item.motoHoursDay ?? ""}</td><td>${equipmentPlanningValues(item).planningFuel}</td>
            <td>${escapeHtml(generatorReportWaybills('Бензомолот',getHammersList()).get(`Бензомолот_${item.id}`)||'')}</td><td>${escapeHtml(item.service||'')}</td><td>${escapeHammerValue(item.subdivision)}</td><td>${escapeHtml(item.unitCommander || '')}</td><td>${escapeHammerValue(item.responsiblePerson)}</td><td>${escapeHtml(item.motorist || '')}</td><td>${escapeHammerValue(item.locationSubdivision)}</td>
            <td>${escapeHammerValue(item.serialNumber)}</td><td>${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(inventoryReportPeriod())?.month,'Бензомолот_'+item.id))}</td><td>${escapeHammerValue(item.note)}</td>
        </tr>`;
    });
    html += `</tbody></table></body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
}

function renderHammersView() {
    const wrapper = document.getElementById('equipment-table-wrapper');
    if (!wrapper) return;

    ['print-generators-btn', 'print-webasto-btn', 'print-heaters-btn', 'print-hammers-btn'].forEach(btnId => {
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
            let resetBtn = document.getElementById('reset-hammer-filters-btn');
            const hasFilters = (typeof hasAnyActiveExcelFilters === 'function' && hasAnyActiveExcelFilters('hammers')) || 
                               hammersFilters.service || hammersFilters.waybillNumber || hammersFilters.serialNumber || hammersFilters.model || hammersFilters.subdivision || hammersFilters.responsiblePerson || hammersFilters.locationSubdivision;
            
            if (hasFilters) {
                if (!resetBtn) {
                    resetBtn = document.createElement('button');
                    resetBtn.id = 'reset-hammer-filters-btn';
                    resetBtn.className = 'action-btn';
                    parentBar.insertBefore(resetBtn, addBtn);
                }
                resetBtn.style.cssText = 'background-color: #e67e22; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; margin-left: auto; margin-right: 10px; display: inline-flex; align-items: center; gap: 4px;';
                resetBtn.innerHTML = '<span>🔄</span> Скинути фільтри';
                resetBtn.onclick = () => {
                    hammersFilters = { model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };
                    if (typeof clearAllExcelFiltersForCategory === 'function') clearAllExcelFiltersForCategory('hammers');
                    renderHammersView();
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

    const efBtn = (colKey, title) => typeof renderExcelHeaderFilterButton === 'function' ? renderExcelHeaderFilterButton('hammers', colKey, title) : '';

    wrapper.innerHTML = `
        ${inventoryPeriodToolbar()}
        <datalist id="hammers-service-options"><option value="КЕС"></option><option value="ІС 3122"></option><option value="ІС 3102"></option></datalist>
        <style>#hammers-table th:nth-child(5),#hammers-table td:nth-child(5){width:78px!important;min-width:78px!important}#hammers-table th:nth-child(6),#hammers-table td:nth-child(6){width:46px!important;min-width:46px!important}#hammers-table th:nth-child(10),#hammers-table td:nth-child(10){width:68px!important;min-width:68px!important}#hammers-table th input{display:block!important}#hammers-table th{white-space:normal!important;overflow:visible!important}</style>
        <table id="hammers-table" class="compact-base-table" style="width: 100%; border-collapse: collapse; background: white; font-size: 12px;">
            <thead>
                <tr style="background-color: #2e7d32; color: white;">
                    <th style="padding: 6px 4px; width: 35px;">№</th>
                    <th style="padding: 6px 4px; min-width: 190px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Модель</span>
                            ${efBtn('model', 'Модель')}
                        </div>
                        <input type="text" id="filter-hammer-model" placeholder="Фільтр..." value="${escapeHammerValue(hammersFilters.model)}" oninput="updateHammerFilter('model', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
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
                    ${equipmentPlanningHeader('planningDays','Кількість днів','hammers')}${equipmentPlanningHeader('motoHoursDay','Мотогодин на день','hammers')}<th>Потрібно пального, л ${efBtn('planningFuel','Потрібно пального, л')}</th>
                    <th style="min-width:78px;white-space:normal;overflow:visible">№ А/Л${inventoryNumberedToggle('hammers')}<input type="search" id="filter-hammer-waybill" placeholder="Фільтр..." value="${escapeHtml(hammersFilters.waybillNumber||'')}" oninput="updateHammerFilter('waybillNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
                    <th style="padding:6px 4px;min-width:100px;width:100px;white-space:normal!important;overflow:visible!important"><div style="display:flex;justify-content:center;align-items:center;gap:4px">Служба ${efBtn('service','Служба')}</div><input type="search" id="filter-hammer-service" list="hammers-service-options" placeholder="Фільтр..." value="${escapeHtml(hammersFilters.service||'')}" oninput="updateHammerFilter('service',this.value)" style="display:block!important;width:100%;min-width:0;box-sizing:border-box;font-size:11px;padding:2px;margin-top:3px;height:21px;border:1px solid #1b5e20;border-radius:2px"></th>
                    <th style="padding: 6px 4px; min-width: 90px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Підрозділ</span>
                            ${efBtn('subdivision', 'Підрозділ')}
                        </div>
                        <input type="text" id="filter-hammer-sub" placeholder="Фільтр..." value="${escapeHammerValue(hammersFilters.subdivision)}" oninput="updateHammerFilter('subdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">Командир підрозділу ${efBtn('unitCommander', 'Командир підрозділу')}</th>
                    <th style="padding: 6px 4px; min-width: 130px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Мат. Відп. Особа</span>
                            ${efBtn('responsiblePerson', 'Відповідальна особа')}
                        </div>
                        <input type="text" id="filter-hammer-resp" placeholder="Фільтр..." value="${escapeHammerValue(hammersFilters.responsiblePerson)}" oninput="updateHammerFilter('responsiblePerson', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">Моторист ${efBtn('motorist', 'Моторист')}</th>
                    <th style="padding: 6px 4px; min-width: 100px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Де знаходиться</span>
                            ${efBtn('locationSubdivision', 'Де знаходиться')}
                        </div>
                        <input type="text" id="filter-hammer-loc" placeholder="Фільтр..." value="${escapeHammerValue(hammersFilters.locationSubdivision)}" oninput="updateHammerFilter('locationSubdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 120px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Серійний номер</span>
                            
                        </div>
                    <input type="search" id="filter-hammer-serial" placeholder="Фільтр..." value="${escapeHtml(hammersFilters.serialNumber||'')}" oninput="updateHammerFilter('serialNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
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
            <tbody id="hammers-tbody"></tbody>
        </table>
        <datalist id="hammers-model-datalist">
            ${defaultHammersData.map(item => `<option value="${item.model}">`).join('')}
        </datalist>
    `;

    const tbody = document.getElementById('hammers-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let list = getHammersList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item);
    if(['max5Days','max10Days','max30Days'].includes(window.excelSortState?.hammers?.colKey))delete window.excelSortState.hammers;
    if (typeof applyCategoryExcelSort === 'function') {
        list = applyCategoryExcelSort(list, 'hammers');
    }

    const waybillNumbers=generatorReportWaybills('Бензомолот',getHammersList());
    if(window.excelFiltersState?.hammers){for(const key of ['max5Days','max10Days','max30Days'])delete window.excelFiltersState.hammers[key];delete window.excelFiltersState.hammers.serialNumber;delete window.excelFiltersState.hammers.note;}
    const filtered = list.filter(item => {
        if(inventoryNumberedOnly('hammers')&&!String(waybillNumbers.get(`Бензомолот_${item.id}`)||'').trim())return false;
        if(hammersFilters.waybillNumber&&!String(waybillNumbers.get(`Бензомолот_${item.id}`)||'').toLowerCase().includes(hammersFilters.waybillNumber.trim().toLowerCase()))return false;
        if(hammersFilters.service&&!String(item.service||'').toLowerCase().includes(hammersFilters.service.trim().toLowerCase()))return false;
        if(hammersFilters.serialNumber&&!String(item.serialNumber||'').toLowerCase().includes(hammersFilters.serialNumber.trim().toLowerCase()))return false;
        if (/знищ/ui.test(String(item.note || item.comment || ''))) return false;

        // Построковий текстовий пошук (швидкий)
        if (hammersFilters.model && !String(item.model || "").toLowerCase().includes(hammersFilters.model.toLowerCase())) return false;
        if (hammersFilters.subdivision && !String(item.subdivision || "").toLowerCase().includes(hammersFilters.subdivision.toLowerCase())) return false;
        if (hammersFilters.responsiblePerson && !String(item.responsiblePerson || "").toLowerCase().includes(hammersFilters.responsiblePerson.toLowerCase())) return false;
        if (hammersFilters.locationSubdivision && !String(item.locationSubdivision || "").toLowerCase().includes(hammersFilters.locationSubdivision.toLowerCase())) return false;

        // Excel-фільтри (мультиселект чекбокси)
        if (typeof itemMatchesExcelFilters === 'function' && !itemMatchesExcelFilters(item, 'hammers')) return false;

        return true;
    });

    filtered.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align: center; padding: 3px 4px;">${index + 1}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" list="hammers-model-datalist" value="${escapeHammerValue(item.model)}" oninput="updateHammersProp(${item.id}, 'model', this.value, false)" onchange="updateHammersProp(${item.id}, 'model', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapeHammerValue(item.kw)}" oninput="updateHammersProp(${item.id}, 'kw', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapeHammerValue(item.fuelType)}" oninput="updateHammersProp(${item.id}, 'fuelType', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; background-color: #fff9c4; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapeHammerValue(item.consumption)}" oninput="updateHammersProp(${item.id}, 'consumption', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapeHammerValue(item.oilNorm10Days)}" oninput="updateHammersProp(${item.id}, 'oilNorm10Days', this.value)"></td>
            <td style="padding:3px 4px"><input type="number" class="table-cell-input" min="0" step="1" aria-label="Кількість днів" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${escapeHtml(equipmentPlanningValues(item).planningDays)}" oninput="updateHammersProp(${item.id}, 'planningDays', this.value)"></td>
            <td style="padding:3px 4px"><input type="number" class="table-cell-input" min="0" max="24" step="0.1" aria-label="Мотогодин на день" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${escapeHtml(item.motoHoursDay ?? '')}" oninput="updateHammersProp(${item.id}, 'motoHoursDay', this.value)"></td>
            <td style="padding:3px 4px"><input type="text" class="table-cell-input" readonly aria-label="Потрібно пального, л" title="літ/год × мотогодин на день × кількість днів" data-planning-handler="updateHammersProp" data-planning-id="${item.id}" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${equipmentPlanningValues(item).planningFuel}"></td>
            <td style="text-align:center">${escapeHtml(waybillNumbers.get(`Бензомолот_${item.id}`)||'')}</td>
            <td style="padding:3px 4px"><input class="table-cell-input" list="hammers-service-options" value="${escapeHtml(item.service||'')}" oninput="updateHammersProp(${item.id},'service',this.value,false)" style="width:100%;min-width:0;box-sizing:border-box"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapeHammerValue(item.subdivision)}" oninput="updateHammersProp(${item.id}, 'subdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" aria-label="Командир підрозділу" value="${escapeHtml(item.unitCommander || '')}" oninput="updateHammersProp(${item.id}, 'unitCommander', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${escapeHammerValue(item.responsiblePerson)}" oninput="updateHammersProp(${item.id}, 'responsiblePerson', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" aria-label="Моторист" value="${escapeHtml(item.motorist || '')}" oninput="updateHammersProp(${item.id}, 'motorist', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapeHammerValue(item.locationSubdivision)}" oninput="updateHammersProp(${item.id}, 'locationSubdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${escapeHammerValue(item.serialNumber)}" oninput="updateHammersProp(${item.id}, 'serialNumber', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="text-align:center">${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(equipmentReportPeriod())?.month,'Бензомолот_'+item.id))}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${escapeHammerValue(item.note)}" oninput="updateHammersProp(${item.id}, 'note', this.value); if(/знищ/ui.test(this.value)) { renderHammersView(); }" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;">${equipmentOrderActCell(item, 'updateHammersProp')}</td>
            <td style="text-align: center; padding: 3px 4px;"><button class="delete-row-btn" style="padding: 2px 6px; font-size: 10px;" onclick="deleteHammersRow(${item.id})">Видалити</button>${window.kesEquipmentPublishButton?.('hammers', item) || ''}</td>
        `;
        if (!canManageHammers()) tr.querySelectorAll('input, button').forEach(el => {
            el.disabled = !(window.isKesCabinetActive?.() && (
                (item.subdivision === 'КЕС' && el.getAttribute('list') === 'hammers-model-datalist') ||
                el.classList.contains('delete-row-btn') || el.matches('[onclick^=publishKesEquipment]')));
        });
        window.decorateKesEquipmentRow?.(tr, item);
        tbody.appendChild(tr);
    });
    window.showKesEquipmentNotice?.(tbody, getHammersList());
    if (!filtered.length) tbody.innerHTML = '<tr><td colspan="22" style="padding:24px;text-align:center;color:#64748b">Помп за цими умовами немає. Для нової позиції натисніть «+ Додати позицію».</td></tr>';
}

function updateHammerFilter(field, val) {
    hammersFilters[field] = val;
    renderHammersView();
    setTimeout(() => {
        const inputMap = { waybillNumber:'filter-hammer-waybill',service:'filter-hammer-service',serialNumber:'filter-hammer-serial', model: 'filter-hammer-model', subdivision: 'filter-hammer-sub', responsiblePerson: 'filter-hammer-resp', locationSubdivision: 'filter-hammer-loc' };
        const el = document.getElementById(inputMap[field]);
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 0);
}

function updateHammersProp(id, prop, val, rerender = true) {
    let list = getHammersList();
    const item = list.find(i => Number(i.id) === Number(id));
    if (!canManageHammers() && !(window.isKesCabinetActive?.() && item?.subdivision === 'КЕС' && prop === 'model')) return;
    if (item) {
        if (window.recordKesEquipmentChange?.(item, prop, val)) {
            saveHammersList(list);
            if (prop === 'model' && rerender) renderHammersView();
            return;
        }
        item[prop] = val;
        if (prop === 'locationSubdivision') item.subdivision = val;
        if (prop === 'model') {
            const model = val.trim().toLowerCase();
            if (rerender && model && !String(item.orderAct ?? '').trim()) {
                const values = new Set(list.filter(other => other !== item && String(other.model ?? '').trim().toLowerCase() === model)
                    .map(other => String(other.orderAct ?? '').trim()).filter(Boolean));
                if (values.size === 1) item.orderAct = values.values().next().value;
            }
            const foundRef = defaultHammersData.find(ref => ref.model.toLowerCase().trim() === val.toLowerCase().trim());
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
            updateEquipmentFuelLimitCells(item, 'updateHammersProp');
        }
        if (typeof syncEquipmentModelFields === 'function') syncEquipmentModelFields(list, item, prop, val, 'updateHammersProp', 'hammers-tbody');
        updateEquipmentPlanningCells(item, 'updateHammersProp');
        saveHammersList(list);
        if (prop === 'model' && rerender) renderHammersView();
    }
}

function addHammersRow() {
    if (!window.isKesCabinetActive?.() && !canManageHammers('eq_add_item')) return;
    let list = getHammersList();
    const newId = list.length > 0 ? Math.max(...list.map(i => i.id)) + 1 : 1;
    list.push({ id: newId, model: "", ...(window.isKesCabinetActive?.() ? {kesOnly: true} : {}), kw: "", fuelType: "", consumption: "", max5Days: "", max10Days: "", max30Days: "", motoHoursDay: "", oilNorm10Days: "", subdivision: window.isKesCabinetActive?.() ? "КЕС" : "", responsiblePerson: "", locationSubdivision: "", serialNumber: "", note: "" });
    saveHammersList(list);
    renderHammersView();
}

function deleteHammersRow(id) {
    if (!window.isKesCabinetActive?.() && !canManageHammers()) return;
    if (!confirm("Ви впевнені, що хочете видалити цей запис?")) return;
    let list = getHammersList();
    if (window.isKesCabinetActive?.()) {
        const item = list.find(row => Number(row.id) === Number(id));
        if (!item) return;
        item.kesHidden = true;
    } else {
        list = list.filter(i => Number(i.id) !== Number(id));
    }
    saveHammersList(list);
    renderHammersView();
}

