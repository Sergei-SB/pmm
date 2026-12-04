// ==========================================
// ЛОГІКА ОБЛІКУ WEBASTO (webasto.js)
// ==========================================

const CURRENT_WEB_VERSION = 'v2_full_list';

let defaultWebastoData = [
    { id: 1, model: "\"Джміль\" WF8002", kw: "8.0", fuelType: "ДП", consumption: "0.20", max5Days: "12.00", max10Days: "24.0", max30Days: "72.0", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "WF-8002-1", note: "" },
    { id: 2, model: "PNI WB300", kw: "5.0", fuelType: "ДП", consumption: "0.51", max5Days: "30.60", max10Days: "61.2", max30Days: "183.6", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "PNI-300-1", note: "" },
    { id: 3, model: "Mar-Pol M80950", kw: "8.0", fuelType: "ДП", consumption: "0.45", max5Days: "27.00", max10Days: "54.0", max30Days: "162.0", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "MP-80950-1", note: "" },
    { id: 4, model: "Car parking heater WF5001", kw: "5.0", fuelType: "ДП", consumption: "0.20", max5Days: "12.00", max10Days: "24.0", max30Days: "72.0", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "WF-5001-1", note: "" },
    { id: 5, model: "Kraft&Dele KD11780", kw: "8.0", fuelType: "ДП", consumption: "0.45", max5Days: "27.00", max10Days: "54.0", max30Days: "162.0", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "KD-11780-1", note: "" },
    { id: 6, model: "LF Bros EX 5.0", kw: "5.0", fuelType: "ДП", consumption: "0.46", max5Days: "27.60", max10Days: "55.2", max30Days: "165.6", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "LFB-50-1", note: "" },
    { id: 7, model: "Direltron NFO", kw: "8.0", fuelType: "ДП", consumption: "0.48", max5Days: "28.8", max10Days: "57.6", max30Days: "172.8", motoHoursDay: "12", oilNorm10Days: "0.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "DIR-NFO-1", note: "" },
];

let webastoFilters = { service:"",waybillNumber:"",serialNumber:"",model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };

function getWebastoList() {
    try {
        const stored = localStorage.getItem('webasto_custom_data');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(item => typeof applyEquipmentFuelLimits === 'function' ? applyEquipmentFuelLimits(item) : item);
        }
    } catch(e) {}
    localStorage.setItem('webasto_custom_data', JSON.stringify(defaultWebastoData));
    return defaultWebastoData;
}

function saveWebastoList(list) { localStorage.setItem('webasto_custom_data', JSON.stringify(list)); }

function printWebastoTable() {
    const printWindow = window.open('', '_blank');
    let list = getWebastoList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item).filter(item => !/знищ/ui.test(String(item.note || item.comment || '')));
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8"><title>Облік Webasto</title>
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
            <h2>ОБЛІК ТА НОРМИ ВИТРАТ ПАЛИВА І МАСТИЛ WEBASTO</h2>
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
            <td>${index + 1}</td><td>${item.model || ''}</td><td>${item.kw || ''}</td><td>${item.fuelType || ''}</td>
            <td>${item.consumption || ''}</td><td>${item.oilNorm10Days || ''}</td><td>${item.max5Days || ''}</td>
            <td>${item.max10Days || ''}</td><td>${item.max30Days || ''}</td><td>${item.motoHoursDay || ''}</td>
            <td>${escapeHtml(generatorReportWaybills('Webasto',getWebastoList()).get(`Webasto_${item.id}`)||'')}</td><td>${escapeHtml(item.service||'')}</td><td>${item.subdivision || ''}</td><td>${item.responsiblePerson || ''}</td><td>${item.locationSubdivision || ''}</td>
            <td>${item.serialNumber || ''}</td><td>${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(equipmentReportPeriod())?.month,'Webasto_'+item.id))}</td><td>${item.note || ''}</td>
        </tr>`;
    });
    html += `</tbody></table></body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
}

function renderWebastoView() {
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
            let resetBtn = document.getElementById('reset-web-filters-btn');
            const hasFilters = (typeof hasAnyActiveExcelFilters === 'function' && hasAnyActiveExcelFilters('webasto')) || 
                               webastoFilters.service || webastoFilters.waybillNumber || webastoFilters.serialNumber || webastoFilters.model || webastoFilters.subdivision || webastoFilters.responsiblePerson || webastoFilters.locationSubdivision;
            
            if (hasFilters) {
                if (!resetBtn) {
                    resetBtn = document.createElement('button');
                    resetBtn.id = 'reset-web-filters-btn';
                    resetBtn.className = 'action-btn';
                    parentBar.insertBefore(resetBtn, addBtn);
                }
                resetBtn.style.cssText = 'background-color: #e67e22; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; margin-left: auto; margin-right: 10px; display: inline-flex; align-items: center; gap: 4px;';
                resetBtn.innerHTML = '<span>🔄</span> Скинути фільтри';
                resetBtn.onclick = () => {
                    webastoFilters = { model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "" };
                    if (typeof clearAllExcelFiltersForCategory === 'function') clearAllExcelFiltersForCategory('webasto');
                    renderWebastoView();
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

    const efBtn = (colKey, title) => typeof renderExcelHeaderFilterButton === 'function' ? renderExcelHeaderFilterButton('webasto', colKey, title) : '';

    wrapper.innerHTML = `
        <datalist id="webasto-service-options"><option value="КЕС"></option><option value="ІС 3122"></option><option value="ІС 3102"></option></datalist>
        <style>#webasto-table th:nth-child(5),#webasto-table td:nth-child(5){width:78px!important;min-width:78px!important}#webasto-table th:nth-child(6),#webasto-table td:nth-child(6){width:46px!important;min-width:46px!important}#webasto-table th:nth-child(10),#webasto-table td:nth-child(10){width:68px!important;min-width:68px!important}#webasto-table th input{display:block!important}#webasto-table th{white-space:normal!important;overflow:visible!important}</style>
        <table id="webasto-table" class="compact-base-table" style="width: 100%; border-collapse: collapse; background: white; font-size: 12px;">
            <thead>
                <tr style="background-color: #2e7d32; color: white;">
                    <th style="padding: 6px 4px; width: 35px;">№</th>
                    <th style="padding: 6px 4px; min-width: 190px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Модель</span>
                            ${efBtn('model', 'Модель')}
                        </div>
                        <input type="text" id="filter-web-model" placeholder="Фільтр..." value="${webastoFilters.model}" oninput="updateWebFilter('model', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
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
                    <th style="min-width:78px;white-space:normal;overflow:visible">№ Д/Л<input type="search" id="filter-web-waybill" placeholder="Фільтр..." value="${escapeHtml(webastoFilters.waybillNumber||'')}" oninput="updateWebFilter('waybillNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
                    <th style="min-width:90px;white-space:normal;overflow:visible">Служба<input type="search" id="filter-web-service" list="webasto-service-options" placeholder="Фільтр..." value="${escapeHtml(webastoFilters.service||'')}" oninput="updateWebFilter('service',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
                    <th style="padding: 6px 4px; min-width: 90px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Підрозділ</span>
                            ${efBtn('subdivision', 'Підрозділ')}
                        </div>
                        <input type="text" id="filter-web-sub" placeholder="Фільтр..." value="${webastoFilters.subdivision}" oninput="updateWebFilter('subdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Мат. Відп. Особа</span>
                            ${efBtn('responsiblePerson', 'Відповідальна особа')}
                        </div>
                        <input type="text" id="filter-web-resp" placeholder="Фільтр..." value="${webastoFilters.responsiblePerson}" oninput="updateWebFilter('responsiblePerson', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 100px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Де знаходиться</span>
                            ${efBtn('locationSubdivision', 'Де знаходиться')}
                        </div>
                        <input type="text" id="filter-web-loc" placeholder="Фільтр..." value="${webastoFilters.locationSubdivision}" oninput="updateWebFilter('locationSubdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 120px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Серійний номер</span>
                            
                        </div>
                    <input type="search" id="filter-web-serial" placeholder="Фільтр..." value="${escapeHtml(webastoFilters.serialNumber||'')}" oninput="updateWebFilter('serialNumber',this.value)" style="display:block;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:3px;height:21px"></th>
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
            <tbody id="webasto-tbody"></tbody>
        </table>
        <datalist id="webasto-model-datalist">
            ${defaultWebastoData.map(item => `<option value="${item.model}">`).join('')}
        </datalist>
    `;

    const tbody = document.getElementById('webasto-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let list = getWebastoList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item);
    if (typeof applyCategoryExcelSort === 'function') {
        list = applyCategoryExcelSort(list, 'webasto');
    }

    const waybillNumbers=generatorReportWaybills('Webasto',getWebastoList());
    if(window.excelFiltersState?.webasto){delete window.excelFiltersState.webasto.serialNumber;delete window.excelFiltersState.webasto.note;}
    const filtered = list.filter(item => {
        if(webastoFilters.waybillNumber&&!String(waybillNumbers.get(`Webasto_${item.id}`)||'').toLowerCase().includes(webastoFilters.waybillNumber.trim().toLowerCase()))return false;
        if(webastoFilters.service&&!String(item.service||'').toLowerCase().includes(webastoFilters.service.trim().toLowerCase()))return false;
        if(webastoFilters.serialNumber&&!String(item.serialNumber||'').toLowerCase().includes(webastoFilters.serialNumber.trim().toLowerCase()))return false;
        if (/знищ/ui.test(String(item.note || item.comment || ''))) return false;

        // Построковий текстовий пошук (швидкий)
        if (webastoFilters.model && !String(item.model || "").toLowerCase().includes(webastoFilters.model.toLowerCase())) return false;
        if (webastoFilters.subdivision && !String(item.subdivision || "").toLowerCase().includes(webastoFilters.subdivision.toLowerCase())) return false;
        if (webastoFilters.responsiblePerson && !String(item.responsiblePerson || "").toLowerCase().includes(webastoFilters.responsiblePerson.toLowerCase())) return false;
        if (webastoFilters.locationSubdivision && !String(item.locationSubdivision || "").toLowerCase().includes(webastoFilters.locationSubdivision.toLowerCase())) return false;

        // Excel-фільтри (мультиселект чекбокси)
        if (typeof itemMatchesExcelFilters === 'function' && !itemMatchesExcelFilters(item, 'webasto')) return false;

        return true;
    });

    filtered.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align: center; padding: 3px 4px;">${index + 1}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" list="webasto-model-datalist" value="${item.model || ''}" onchange="updateWebastoProp(${item.id}, 'model', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.kw || ''}" oninput="updateWebastoProp(${item.id}, 'kw', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.fuelType || ''}" oninput="updateWebastoProp(${item.id}, 'fuelType', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; background-color: #fff9c4; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.consumption || ''}" oninput="updateWebastoProp(${item.id}, 'consumption', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.oilNorm10Days || ''}" oninput="updateWebastoProp(${item.id}, 'oilNorm10Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.max5Days || ''}" oninput="updateWebastoProp(${item.id}, 'max5Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.max10Days || ''}" oninput="updateWebastoProp(${item.id}, 'max10Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.max30Days || ''}" oninput="updateWebastoProp(${item.id}, 'max30Days', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.motoHoursDay || ''}" oninput="updateWebastoProp(${item.id}, 'motoHoursDay', this.value)"></td>
            <td style="text-align:center">${escapeHtml(waybillNumbers.get(`Webasto_${item.id}`)||'')}</td>
            <td style="padding:3px 4px"><input class="table-cell-input" list="webasto-service-options" value="${escapeHtml(item.service||'')}" oninput="updateWebastoProp(${item.id},'service',this.value)" style="width:100%;min-width:0;box-sizing:border-box"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.subdivision || ''}" oninput="updateWebastoProp(${item.id}, 'subdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.responsiblePerson || ''}" oninput="updateWebastoProp(${item.id}, 'responsiblePerson', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.locationSubdivision || ''}" oninput="updateWebastoProp(${item.id}, 'locationSubdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.serialNumber || ''}" oninput="updateWebastoProp(${item.id}, 'serialNumber', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="text-align:center">${escapeHtml(equipmentHoursDisplay(equipmentHoursMonth(equipmentReportPeriod())?.month,'Webasto_'+item.id))}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.note || ''}" oninput="updateWebastoProp(${item.id}, 'note', this.value); if(/знищ/ui.test(this.value)) { renderWebastoView(); }" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;">${equipmentOrderActCell(item, 'updateWebastoProp')}</td>
            <td style="text-align: center; padding: 3px 4px;"><button class="delete-row-btn" style="padding: 2px 6px; font-size: 10px;" onclick="deleteWebastoRow(${item.id})">Видалити</button>${window.kesEquipmentPublishButton?.('webasto', item) || ''}</td>
        `;
        window.decorateKesEquipmentRow?.(tr, item);
        tbody.appendChild(tr);
    });
    window.showKesEquipmentNotice?.(tbody, getWebastoList());
}

function updateWebFilter(field, val) {
    webastoFilters[field] = val;
    renderWebastoView();
    setTimeout(() => {
        const inputMap = { waybillNumber:'filter-web-waybill',service:'filter-web-service',serialNumber:'filter-web-serial', model: 'filter-web-model', subdivision: 'filter-web-sub', responsiblePerson: 'filter-web-resp', locationSubdivision: 'filter-web-loc' };
        const el = document.getElementById(inputMap[field]);
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 0);
}

function updateWebastoProp(id, prop, val) {
    let list = getWebastoList();
    const item = list.find(i => Number(i.id) === Number(id));
    if (item) {
        if (window.recordKesEquipmentChange?.(item, prop, val)) {
            saveWebastoList(list);
            if (prop === 'model') renderWebastoView();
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
            const foundRef = defaultWebastoData.find(ref => ref.model.toLowerCase().trim() === val.toLowerCase().trim());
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
            updateEquipmentFuelLimitCells(item, 'updateWebastoProp');
        }
        if (typeof syncEquipmentModelFields === 'function') syncEquipmentModelFields(list, item, prop, val, 'updateWebastoProp', 'webasto-tbody');
        saveWebastoList(list);
        if (prop === 'model') renderWebastoView();
    }
}

function addWebastoRow() {
    let list = getWebastoList();
    const newId = list.length > 0 ? Math.max(...list.map(i => i.id)) + 1 : 1;
    list.push({ id: newId, model: "", ...(window.isKesCabinetActive?.() ? {kesOnly: true} : {}), kw: "", fuelType: "", consumption: "", max5Days: "", max10Days: "", max30Days: "", motoHoursDay: "", oilNorm10Days: "", subdivision: window.isKesCabinetActive?.() ? "КЕС" : "", responsiblePerson: "", locationSubdivision: "", serialNumber: "", note: "" });
    saveWebastoList(list);
    renderWebastoView();
}

function deleteWebastoRow(id) {
    if (!confirm("Ви впевнені, що хочете видалити цей запис?")) return;
    let list = getWebastoList();
    if (window.isKesCabinetActive?.()) {
        const item = list.find(row => Number(row.id) === Number(id));
        if (!item) return;
        item.kesHidden = true;
    } else {
        list = list.filter(i => Number(i.id) !== Number(id));
    }
    saveWebastoList(list);
    renderWebastoView();
}
