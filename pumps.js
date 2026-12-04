// ==========================================
// ЛОГІКА ОБЛІКУ ПОМП (pumps.js)
// ==========================================

const CURRENT_PUMP_VERSION = 'v2_full_list';

let defaultPumpsData = [];

let pumpsFilters = { service:"",waybillNumber:"",serialNumber:"",model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };

function getPumpsList() {
    const stored = localStorage.getItem('pumps_custom_data');
    if (stored === null) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error('Неправильний формат збережених помп');
    return parsed.map(item => typeof applyEquipmentFuelLimits === 'function' ? applyEquipmentFuelLimits(item) : item);
}

function canManagePumps(feature = 'eq_edit_hours') {
    const role = typeof window.getCurrentAppRole === 'function' ? window.getCurrentAppRole() : (window.currentRole || 'user');
    if (role === 'developer' || role === 'dev') return true;
    return typeof window.canRoleEdit === 'function' && window.canRoleEdit(role, 'equipment') &&
        (typeof window.canRoleDo !== 'function' || window.canRoleDo(role, feature));
}

function escapePumpValue(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function savePumpsList(list) { localStorage.setItem('pumps_custom_data', JSON.stringify(list)); }

function printPumpsTable() {
    const printWindow = window.open('', '_blank');
    let list = getPumpsList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item).filter(item => !/знищ/ui.test(String(item.note || item.comment || '')));
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8"><title>Облік помп</title>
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
            <h2>ОБЛІК ТА НОРМИ ВИТРАТ ПАЛИВА І МАСТИЛ ПОМП</h2>
            <table>
                <thead>
                    <tr>
                        <th>№</th><th>Модель</th><th>кВт</th><th>Тип пал.</th><th>літ/год</th><th>Oil</th>
                        <th>Макс з. на 5 діб</th><th>Макс з. на 10 діб</th><th>Макс з. на 30 діб</th><th>м/год</th><th>№ Д/Л</th><th>Служба</th>
                        <th>Підрозділ</th><th>Мат. Відп. Особа</th><th>Де знаходиться</th><th>Серійний номер</th><th>Мотогодини</th><th>Примітка</th>
                    </tr>
                </thead>
                <tbody>
    `;
    list.forEach((item, index) => {
        html += `<tr>
            <td>${index + 1}</td><td>${escapePumpValue(item.model)}</td><td>${escapePumpValue(item.kw)}</td><td>${escapePumpValue(item.fuelType)}</td>
            <td>${escapePumpValue(item.consumption)}</td><td>${escapePumpValue(item.oilNorm10Days)}</td><td>${escapePumpValue(item.max5Days)}</td>
            <td>${escapePumpValue(item.max10Days)}</td><td>${escapePumpValue(item.max30Days)}</td><td>${escapePumpValue(item.motoHoursDay)}</td>
            <td>${escapeHtml(generatorReportWaybills('Помпа',getPumpsList()).get(`Помпа_${item.id}`)||'')}</td><td>${escapeHtml(item.service||'')}</td><td>${escapePumpValue(item.subdivision)}</td><td>${escapePumpValue(item.responsiblePerson)}</td><td>${escapePumpValue(item.locationSubdivision)}</td>
            <td>${escapePumpValue(item.serialNumber)}</td><td>${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(inventoryReportPeriod())?.month,'Помпа_'+item.id))}</td><td>${escapePumpValue(item.note)}</td>
        </tr>`;
    });
    html += `</tbody></table></body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
}

function renderPumpsView() {
    const wrapper = document.getElementById('equipment-table-wrapper');
    if (!wrapper) return;

    ['print-generators-btn', 'print-webasto-btn', 'print-heaters-btn', 'print-pumps-btn'].forEach(btnId => {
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
            let resetBtn = document.getElementById('reset-pump-filters-btn');
            const hasFilters = (typeof hasAnyActiveExcelFilters === 'function' && hasAnyActiveExcelFilters('pumps')) || 
                               pumpsFilters.service || pumpsFilters.waybillNumber || pumpsFilters.serialNumber || pumpsFilters.model || pumpsFilters.subdivision || pumpsFilters.responsiblePerson || pumpsFilters.locationSubdivision;
            
            if (hasFilters) {
                if (!resetBtn) {
                    resetBtn = document.createElement('button');
                    resetBtn.id = 'reset-pump-filters-btn';
                    resetBtn.className = 'action-btn';
                    parentBar.insertBefore(resetBtn, addBtn);
                }
                resetBtn.style.cssText = 'background-color: #e67e22; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; margin-left: auto; margin-right: 10px; display: inline-flex; align-items: center; gap: 4px;';
                resetBtn.innerHTML = '<span>🔄</span> Скинути фільтри';
                resetBtn.onclick = () => {
                    pumpsFilters = { model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };
                    if (typeof clearAllExcelFiltersForCategory === 'function') clearAllExcelFiltersForCategory('pumps');
                    renderPumpsView();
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

    const efBtn = (colKey, title) => typeof renderExcelHeaderFilterButton === 'function' ? renderExcelHeaderFilterButton('pumps', colKey, title) : '';

    wrapper.innerHTML = `
        ${inventoryPeriodToolbar()}
        <datalist id="pumps-service-options"><option value="КЕС"></option><option value="ІС 3122"></option><option value="ІС 3102"></option></datalist>
        <style>#pumps-table th:nth-child(5),#pumps-table td:nth-child(5){width:78px!important;min-width:78px!important}#pumps-table th:nth-child(6),#pumps-table td:nth-child(6){width:46px!important;min-width:46px!important}#pumps-table th:nth-child(10),#pumps-table td:nth-child(10){width:68px!important;min-width:68px!important}#pumps-table th input{display:block!important}#pumps-table th{white-space:normal!important;overflow:visible!important}</style>
        <table id="pumps-table" class="compact-base-table" style="width: 100%; border-collapse: collapse; background: white; font-size: 12px;">
            <thead>
                <tr style="background-color: #2e7d32; color: white;">
                    <th style="padding: 6px 4px; width: 35px;">№</th>
                    <th style="padding: 6px 4px; min-width: 190px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Модель</span>
                            ${efBtn('model', 'Модель')}
                        </div>
                        <input type="text" id="filter-pump-model" placeholder="Фільтр..." value="${escapePumpValue(pumpsFilters.model)}" oninput="updatePumpFilter('model', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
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
                    <th style="padding: 6px 4px; width: 75px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>5 днів</span>
                            ${efBtn('max5Days', 'Макс на 5 діб')}
                        </div>
                    </th>
                    <th style="padding: 6px 4px; width: 75px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>10 днів</span>
                            ${efBtn('max10Days', 'Макс на 10 діб')}
                        </div>
                    </th>
                    <th style="padding: 6px 4px; width: 75px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>30 днів</span>
                            ${efBtn('max30Days', 'Макс на 30 діб')}
                        </div>
                    </th>
                    <th style="padding: 6px 4px; width: 65px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>м/год</span>
                            ${efBtn('motoHoursDay', 'Норма мотог.')}
                        </div>
                    </th>
                    <th style="min-width:78px;white-space:normal;overflow:visible">№ Д/Л${inventoryNumberedToggle('pumps')}<input type="search" id="filter-pump-waybill" placeholder="Фільтр..." value="${escapeHtml(pumpsFilters.waybillNumber||'')}" oninput="updatePumpFilter('waybillNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
                    <th style="padding:6px 4px;min-width:100px;width:100px;white-space:normal!important;overflow:visible!important"><div style="display:flex;justify-content:center;align-items:center;gap:4px">Служба ${efBtn('service','Служба')}</div><input type="search" id="filter-pump-service" list="pumps-service-options" placeholder="Фільтр..." value="${escapeHtml(pumpsFilters.service||'')}" oninput="updatePumpFilter('service',this.value)" style="display:block!important;width:100%;min-width:0;box-sizing:border-box;font-size:11px;padding:2px;margin-top:3px;height:21px;border:1px solid #1b5e20;border-radius:2px"></th>
                    <th style="padding: 6px 4px; min-width: 90px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Підрозділ</span>
                            ${efBtn('subdivision', 'Підрозділ')}
                        </div>
                        <input type="text" id="filter-pump-sub" placeholder="Фільтр..." value="${escapePumpValue(pumpsFilters.subdivision)}" oninput="updatePumpFilter('subdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Мат. Відп. Особа</span>
                            ${efBtn('responsiblePerson', 'Відповідальна особа')}
                        </div>
                        <input type="text" id="filter-pump-resp" placeholder="Фільтр..." value="${escapePumpValue(pumpsFilters.responsiblePerson)}" oninput="updatePumpFilter('responsiblePerson', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 100px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Де знаходиться</span>
                            ${efBtn('locationSubdivision', 'Де знаходиться')}
                        </div>
                        <input type="text" id="filter-pump-loc" placeholder="Фільтр..." value="${escapePumpValue(pumpsFilters.locationSubdivision)}" oninput="updatePumpFilter('locationSubdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 120px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Серійний номер</span>
                            
                        </div>
                    <input type="search" id="filter-pump-serial" placeholder="Фільтр..." value="${escapeHtml(pumpsFilters.serialNumber||'')}" oninput="updatePumpFilter('serialNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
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
            <tbody id="pumps-tbody"></tbody>
        </table>
        <datalist id="pumps-model-datalist">
            ${defaultPumpsData.map(item => `<option value="${item.model}">`).join('')}
        </datalist>
    `;

    const tbody = document.getElementById('pumps-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let list = getPumpsList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item);
    if (typeof applyCategoryExcelSort === 'function') {
        list = applyCategoryExcelSort(list, 'pumps');
    }

    const waybillNumbers=generatorReportWaybills('Помпа',getPumpsList());
    if(window.excelFiltersState?.pumps){delete window.excelFiltersState.pumps.serialNumber;delete window.excelFiltersState.pumps.note;}
    const filtered = list.filter(item => {
        if(inventoryNumberedOnly('pumps')&&!String(waybillNumbers.get(`Помпа_${item.id}`)||'').trim())return false;
        if(pumpsFilters.waybillNumber&&!String(waybillNumbers.get(`Помпа_${item.id}`)||'').toLowerCase().includes(pumpsFilters.waybillNumber.trim().toLowerCase()))return false;
        if(pumpsFilters.service&&!String(item.service||'').toLowerCase().includes(pumpsFilters.service.trim().toLowerCase()))return false;
        if(pumpsFilters.serialNumber&&!String(item.serialNumber||'').toLowerCase().includes(pumpsFilters.serialNumber.trim().toLowerCase()))return false;
        if (/знищ/ui.test(String(item.note || item.comment || ''))) return false;

        // Построковий текстовий пошук (швидкий)
        if (pumpsFilters.model && !String(item.model || "").toLowerCase().includes(pumpsFilters.model.toLowerCase())) return false;
        if (pumpsFilters.subdivision && !String(item.subdivision || "").toLowerCase().includes(pumpsFilters.subdivision.toLowerCase())) return false;
        if (pumpsFilters.responsiblePerson && !String(item.responsiblePerson || "").toLowerCase().includes(pumpsFilters.responsiblePerson.toLowerCase())) return false;
        if (pumpsFilters.locationSubdivision && !String(item.locationSubdivision || "").toLowerCase().includes(pumpsFilters.locationSubdivision.toLowerCase())) return false;

        // Excel-фільтри (мультиселект чекбокси)
        if (typeof itemMatchesExcelFilters === 'function' && !itemMatchesExcelFilters(item, 'pumps')) return false;

        return true;
    });

    filtered.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align: center; padding: 3px 4px;">${index + 1}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" list="pumps-model-datalist" value="${escapePumpValue(item.model)}" oninput="updatePumpsProp(${item.id}, 'model', this.value, false)" onchange="updatePumpsProp(${item.id}, 'model', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.kw)}" oninput="updatePumpsProp(${item.id}, 'kw', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.fuelType)}" oninput="updatePumpsProp(${item.id}, 'fuelType', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; background-color: #fff9c4; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.consumption)}" oninput="updatePumpsProp(${item.id}, 'consumption', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.oilNorm10Days)}" oninput="updatePumpsProp(${item.id}, 'oilNorm10Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.max5Days)}" oninput="updatePumpsProp(${item.id}, 'max5Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.max10Days)}" oninput="updatePumpsProp(${item.id}, 'max10Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.max30Days)}" oninput="updatePumpsProp(${item.id}, 'max30Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.motoHoursDay)}" oninput="updatePumpsProp(${item.id}, 'motoHoursDay', this.value)"></td>
            <td style="text-align:center">${escapeHtml(waybillNumbers.get(`Помпа_${item.id}`)||'')}</td>
            <td style="padding:3px 4px"><input class="table-cell-input" list="pumps-service-options" value="${escapeHtml(item.service||'')}" oninput="updatePumpsProp(${item.id},'service',this.value,false)" style="width:100%;min-width:0;box-sizing:border-box"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.subdivision)}" oninput="updatePumpsProp(${item.id}, 'subdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${escapePumpValue(item.responsiblePerson)}" oninput="updatePumpsProp(${item.id}, 'responsiblePerson', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${escapePumpValue(item.locationSubdivision)}" oninput="updatePumpsProp(${item.id}, 'locationSubdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${escapePumpValue(item.serialNumber)}" oninput="updatePumpsProp(${item.id}, 'serialNumber', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="text-align:center">${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(equipmentReportPeriod())?.month,'Помпа_'+item.id))}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${escapePumpValue(item.note)}" oninput="updatePumpsProp(${item.id}, 'note', this.value); if(/знищ/ui.test(this.value)) { renderPumpsView(); }" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;">${equipmentOrderActCell(item, 'updatePumpsProp')}</td>
            <td style="text-align: center; padding: 3px 4px;"><button class="delete-row-btn" style="padding: 2px 6px; font-size: 10px;" onclick="deletePumpsRow(${item.id})">Видалити</button>${window.kesEquipmentPublishButton?.('pumps', item) || ''}</td>
        `;
        if (!canManagePumps()) tr.querySelectorAll('input, button').forEach(el => {
            el.disabled = !(window.isKesCabinetActive?.() && (
                (item.subdivision === 'КЕС' && el.getAttribute('list') === 'pumps-model-datalist') ||
                el.classList.contains('delete-row-btn') || el.matches('[onclick^=publishKesEquipment]')));
        });
        window.decorateKesEquipmentRow?.(tr, item);
        tbody.appendChild(tr);
    });
    window.showKesEquipmentNotice?.(tbody, getPumpsList());
    if (!filtered.length) tbody.innerHTML = '<tr><td colspan="20" style="padding:24px;text-align:center;color:#64748b">Помп за цими умовами немає. Для нової позиції натисніть «+ Додати позицію».</td></tr>';
}

function updatePumpFilter(field, val) {
    pumpsFilters[field] = val;
    renderPumpsView();
    setTimeout(() => {
        const inputMap = { waybillNumber:'filter-pump-waybill',service:'filter-pump-service',serialNumber:'filter-pump-serial', model: 'filter-pump-model', subdivision: 'filter-pump-sub', responsiblePerson: 'filter-pump-resp', locationSubdivision: 'filter-pump-loc' };
        const el = document.getElementById(inputMap[field]);
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 0);
}

function updatePumpsProp(id, prop, val, rerender = true) {
    let list = getPumpsList();
    const item = list.find(i => Number(i.id) === Number(id));
    if (!canManagePumps() && !(window.isKesCabinetActive?.() && item?.subdivision === 'КЕС' && prop === 'model')) return;
    if (item) {
        if (window.recordKesEquipmentChange?.(item, prop, val)) {
            savePumpsList(list);
            if (prop === 'model' && rerender) renderPumpsView();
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
            const foundRef = defaultPumpsData.find(ref => ref.model.toLowerCase().trim() === val.toLowerCase().trim());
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
            updateEquipmentFuelLimitCells(item, 'updatePumpsProp');
        }
        if (typeof syncEquipmentModelFields === 'function') syncEquipmentModelFields(list, item, prop, val, 'updatePumpsProp', 'pumps-tbody');
        savePumpsList(list);
        if (prop === 'model' && rerender) renderPumpsView();
    }
}

function addPumpsRow() {
    if (!window.isKesCabinetActive?.() && !canManagePumps('eq_add_item')) return;
    let list = getPumpsList();
    const newId = list.length > 0 ? Math.max(...list.map(i => i.id)) + 1 : 1;
    list.push({ id: newId, model: "", ...(window.isKesCabinetActive?.() ? {kesOnly: true} : {}), kw: "", fuelType: "", consumption: "", max5Days: "", max10Days: "", max30Days: "", motoHoursDay: "", oilNorm10Days: "", subdivision: window.isKesCabinetActive?.() ? "КЕС" : "", responsiblePerson: "", locationSubdivision: "", serialNumber: "", note: "" });
    savePumpsList(list);
    renderPumpsView();
}

function deletePumpsRow(id) {
    if (!window.isKesCabinetActive?.() && !canManagePumps()) return;
    if (!confirm("Ви впевнені, що хочете видалити цей запис?")) return;
    let list = getPumpsList();
    if (window.isKesCabinetActive?.()) {
        const item = list.find(row => Number(row.id) === Number(id));
        if (!item) return;
        item.kesHidden = true;
    } else {
        list = list.filter(i => Number(i.id) !== Number(id));
    }
    savePumpsList(list);
    renderPumpsView();
}

