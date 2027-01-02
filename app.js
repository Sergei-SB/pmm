// ==========================================
// ЛОГІКА ІНТЕРФЕЙСУ ТА МАРШРУТІВ (app.js)
// ==========================================
// Версія: оригінал + 3 безпечні виправлення (формули, коефіцієнти, пороги
// та порядок обчислень НЕ змінені):
//   1) друк картки: тип вантажу береться з inputs[6] (було inputs[7] — одометр);
//   2) updateCarProp: картка перезавантажується лише коли вона видима;
//   3) handleCarSearchInput: безпечне читання plate/model.
// ==========================================

let lastActiveRow = null;
if (typeof window.currentCarId === 'undefined') {
    window.currentCarId = 1;
}
let currentCategoryFilter = 'all';
let activeDetailCarId = null;

document.addEventListener("DOMContentLoaded", () => {
    loadCarsModifications();
    filterCarsByCategory('all');
    populateCarSelector();
    injectCardPrintButton();
    initDestroyedViewFeature();
    
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const activeCars = safeCars.filter(c => !isItemDestroyed(c.note));
    if (activeCars.length > 0) {
        loadCarCard(activeCars[0].id);
    }
    updateRouteTotals();
});

function isItemDestroyed(note) {
    return /знищ/ui.test(note || '');
}

function initDestroyedViewFeature() {
    if (!document.getElementById('nav-btn-destroyed')) {
        const navButtons = document.querySelectorAll('.top-nav .nav-btn, .nav-left .nav-btn, .top-nav button');
        let targetBtn = null;
        navButtons.forEach(btn => {
            if (btn.textContent.includes('Звіт по обладнанню')) {
                targetBtn = btn;
            }
        });
        
        if (targetBtn && targetBtn.parentNode) {
            const destBtn = document.createElement('button');
            destBtn.id = 'nav-btn-destroyed';
            destBtn.className = 'nav-btn';
            destBtn.setAttribute('onclick', "switchView('destroyed-view')");
            destBtn.innerHTML = 'Знищена техніка';
            targetBtn.parentNode.insertBefore(destBtn, targetBtn.nextSibling);
        }
    }

    if (!document.getElementById('destroyed-view')) {
        const baseView = document.getElementById('base-view');
        if (baseView && baseView.parentNode) {
            const destView = document.createElement('div');
            destView.id = 'destroyed-view';
            destView.className = 'view-section';
            destView.style.padding = '20px';
            destView.innerHTML = `
                <h2 style="color: #c0392b; margin-top: 0; margin-bottom: 20px;">Облік знищеної техніки та обладнання</h2>
                <div id="destroyed-table-container"></div>
            `;
            baseView.parentNode.appendChild(destView);
        }
    }
}

function injectCardPrintButton() {
    const searchInput = document.getElementById('car-search-input');
    if (searchInput && !document.getElementById('print-car-card-btn')) {
        const parentContainer = searchInput.parentElement;
        if (parentContainer) {
            parentContainer.style.display = 'flex';
            parentContainer.style.alignItems = 'center';
            parentContainer.style.gap = '10px';

            const printBtn = document.createElement('button');
            printBtn.id = 'print-car-card-btn';
            printBtn.innerHTML = '<span style="font-size: 14px; margin-right: 6px; vertical-align: middle;">🖨️</span> Друк';
            printBtn.style.cssText = 'background-color: #337ab7; color: white; border: none; padding: 6px 14px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; display: inline-flex; align-items: center; white-space: nowrap; box-shadow: 0 2px 4px rgba(0,0,0,0.1);';
            printBtn.onclick = printCarCardReport;
            
            parentContainer.insertBefore(printBtn, parentContainer.firstChild);
        }
    }
}

function printCarCardReport() {
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(currentCarId));
    if (!car) return;

    const printWindow = window.open('', '_blank');
    const daily = window.isDailyRouteCalculation?.();
    
    let routesRowsHtml = '';
    const rows = Array.from(document.querySelectorAll('#routes-tbody tr')).filter(row => !row.dataset?.dailyDecoration);
    const printDayRow = (row, selector) => {
        const text = row?.querySelector(selector)?.textContent;
        return text ? `<tr><td colspan="9" style="text-align:left;">${escapeHtml(text)}</td></tr>` : '';
    };
    rows.forEach((row, idx) => {
        if (daily && row.previousElementSibling?.classList.contains('daily-route-date')) {
            routesRowsHtml += printDayRow(row.previousElementSibling, 'td');
        }
        const inputs = row.querySelectorAll('input');
        const routeName = inputs[0] ? inputs[0].value : '';
        const timeVal = inputs[1] ? inputs[1].value : '';
        const c1 = inputs[2] ? inputs[2].value : '';
        const c2 = inputs[3] ? inputs[3].value : '';
        const c3 = inputs[4] ? inputs[4].value : '';
        const totalKm = inputs[5] ? inputs[5].value : '';
        const cargoType = inputs[6] ? inputs[6].value : 'о/с';
        const odoVal = row.querySelector('.row-odo') ? row.querySelector('.row-odo').value : '';

        routesRowsHtml += `
            <tr>
                <td>${idx + 1}</td>
                <td style="text-align: left; padding-left: 4px;">${routeName}</td>
                <td>${timeVal}</td>
                <td>${c1}</td>
                <td>${c2}</td>
                <td>${c3}</td>
                <td><b>${totalKm}</b></td>
                <td>${cargoType}</td>
                <td>${odoVal}</td>
            </tr>
        `;
        if (daily && row.nextElementSibling?.classList.contains('daily-route-footer')) {
            routesRowsHtml += printDayRow(row.nextElementSibling, '.daily-route-formula');
        }
    });

    const formulasContainer = document.getElementById('formulas-group-container');
    const formulasHtml = daily
        ? escapeHtml(document.getElementById('daily-route-legend')?.textContent)
        : (formulasContainer ? formulasContainer.innerHTML : '');

    const sumKm = document.getElementById('sum-km')?.textContent || '0';
    const printKm = sumKm;
    const sumFuel = document.getElementById('sum-fuel')?.textContent || '0';
    const sumFuelRound = document.getElementById('sum-fuel-round')?.textContent || '0';
    const fuelStart = document.getElementById('fuel-start')?.value || '0';
    const fuelReceived = document.getElementById('fuel-received')?.value || '0';
    const fuelLeft = document.getElementById('fuel-left')?.textContent || '0';
    const baseLineText = document.querySelector('.fuel-base-line')?.textContent || '';
    const subLineText = document.querySelector('.fuel-sub-line')?.textContent || '';

    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Картка авто та маршрути — ${car.plate}</title>
            <style>
                body { font-family: Arial, sans-serif; font-size: 9px; color: #000; margin: 5mm; }
                h2 { text-align: center; margin: 0 0 4px 0; font-size: 12px; }
                .header-info { text-align: center; margin-bottom: 6px; font-size: 10px; font-weight: bold; color: #2c3e50; }
                .main-layout { display: flex; gap: 10px; width: 100%; }
                .left-col { flex: 2; }
                .right-col { flex: 1; }
                table { width: 100%; border-collapse: collapse; margin-top: 3px; }
                th, td { border: 1px solid #333; padding: 2px 4px; text-align: center; font-size: 9px; }
                th { background-color: #2e7d32 !important; color: white !important; }
                .specs-table td { text-align: left; padding: 2px 4px; font-size: 8px; }
                .specs-table td:first-child { font-weight: bold; width: 55%; color: #333; }
                .calc-box { border: 1px solid #333; padding: 4px; margin-top: 6px; background: #fdfdfd; font-size: 9px; }
                .calc-row { display: flex; justify-content: space-between; margin-bottom: 1px; }
                .summary-box { margin-top: 4px; font-weight: bold; font-size: 9px; border-top: 1px solid #333; padding-top: 3px; }
                @media print {
                    @page { size: landscape; margin: 5mm; margin-bottom: 4mm; @bottom-left { content: "ПММ: Стропа & Компанія"; font: 8pt Arial, sans-serif; } @bottom-right { content: counter(page) "/" counter(pages); font: 8pt Arial, sans-serif; } }
                    body { -webkit-print-color-adjust: exact; }
                }
            </style>
        </head>
        <body>
            <h2>КАРТКА ТРАНСПОРТНОГО ЗАСОБУ ТА МАРШРУТИ</h2>
            <div class="header-info">${car.model} &nbsp;|&nbsp; Держ. номер: ${car.plate} &nbsp;|&nbsp; Підрозділ: ${car.subdivision || '—'} &nbsp;|&nbsp; Водій: ${car.driver || '—'}</div>
            
            <div class="main-layout">
                <div class="left-col">
                    <div style="font-weight: bold; font-size: 9px; margin-bottom: 2px; color: #2e7d32;">МАРШРУТИ ТА ПРОБІГ:</div>
                    <table>
                        <thead>
                            <tr>
                                <th>№</th>
                                <th>Маршрути</th>
                                <th>Час</th>
                                <th>Вант.</th>
                                <th>Пуст.</th>
                                <th>Приц.</th>
                                <th>Всього</th>
                                <th>Груз</th>
                                <th>Одометр</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${routesRowsHtml}
                        </tbody>
                    </table>

                    <div class="calc-box">
                        <div style="font-weight: bold; margin-bottom: 2px; border-bottom: 1px solid #ccc; padding-bottom: 1px;">РОЗРАХУНОК ВИТРАТИ ПАЛИВА:</div>
                        ${formulasHtml}
                        <div style="margin-top: 2px; color: #555; font-size: 8px;">${baseLineText} ${subLineText ? '| ' + subLineText : ''}</div>
                    </div>

                    <div class="summary-box">
                        Всього пройдено: ${printKm} ${car.isMiles ? 'mil / ' + fmt(printKm * vehicleMileKm(car), 1).replace('.', ',') + ' км' : 'км'} &nbsp;|&nbsp; Витрачено: ${sumFuel} л (&approx; ${sumFuelRound} л) &nbsp;|&nbsp; Залишок: ${fuelLeft} л (Поч: ${fuelStart} л, Отрим: ${fuelReceived} л)
                    </div>
                </div>

                <div class="right-col">
                    <div style="font-weight: bold; font-size: 9px; margin-bottom: 2px; color: #2980b9;">ТЕХНІЧНА ХАРАКТЕРИСТИКА:</div>
                    <table class="specs-table">
                        <tr><td>Підрозділ, рота</td><td>${car.subdivision || '—'}</td></tr>
                        <tr><td>Тип пального</td><td>${car.fuelType || '—'}</td></tr>
                        <tr><td>Примітка</td><td>${car.note || '—'}</td></tr>
                        <tr><td>Він код</td><td>${car.vin || '—'}</td></tr>
                        <tr><td>Рік випуску</td><td>${car.year || '—'}</td></tr>
                        <tr><td>Тип КПП</td><td>${car.transmission || '—'}</td></tr>
                        <tr><td>Ємність баку</td><td>${car.tankCapacity || '—'} л</td></tr>
                        <tr><td>Привід</td><td>${car.drive || '—'}</td></tr>
                        <tr><td>Маса без вантажу</td><td>${car.emptyWeight || '—'} кг</td></tr>
                        <tr><td>Повна маса</td><td>${car.totalWeight || '—'} кг</td></tr>
                        <tr><td>Кількість передач</td><td>${car.gears || '—'}</td></tr>
                        <tr><td>Об'єм двигуна</td><td>${car.engineVolume || '—'} см³</td></tr>
                        <tr><td>кВт</td><td>${car.kw || '—'}</td></tr>
                        <tr><td>№ двигуна</td><td>${car.engineNo || '—'}</td></tr>
                        <tr><td>Водій</td><td>${car.driver || '—'}</td></tr>
                        <tr><td>Витрата палива</td><td>${car.consumption || '—'} л/100км</td></tr>
                    </table>
                </div>
            </div>
        </body>
        </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
        printWindow.print();
        printWindow.close();
    }, 250);
}

function loadCarsModifications() {
    if (typeof window.reloadCarsFromStorage === 'function') {
        window.reloadCarsFromStorage();
    }
    if (typeof carsData === 'undefined' || !Array.isArray(carsData)) return;
    try {
        const stored = localStorage.getItem('cars_modifications_data');
        if (stored) {
            const mods = JSON.parse(stored);
            const allProps = [
                'model', 'plate', 'note', 'driver', 'passportNo', 'engineNo', 'vin',
                'vehicleType', 'category', 'subdivision', 'consumption',
                'fuelType', 'year', 'transmission', 'tankCapacity', 'drive',
                'emptyWeight', 'totalWeight', 'gears', 'engineVolume', 'kw',
                'hasAdBlue', 'adBlueRate', 'ageMarkupDisabled', 'isMiles', 'formulas', 'destroyDate', 'destroyTime', 'destroyLocation',
                'summerTyres', 'winterTyres'
            ];
            carsData.forEach(car => {
                if (mods[car.id]) {
                    allProps.forEach(prop => {
                        if (mods[car.id][prop] !== undefined) {
                            car[prop] = mods[car.id][prop];
                        }
                    });
                }
            });
        }
    } catch(e) {
        console.error(e);
    }
    carsData.forEach(car => { if (isHmmwvCar(car)) car.isMiles = true; });
}

function saveCarsModificationsToStorage() {
    if (typeof carsData === 'undefined' || !Array.isArray(carsData)) return;
    // This is an overlay, not the current fleet. Keep properties of vehicles
    // missing from this browser's registry instead of deleting them on every save.
    let mods;
    try {
        mods = JSON.parse(localStorage.getItem('cars_modifications_data') || '{}');
        if (!mods || typeof mods !== 'object' || Array.isArray(mods)) throw new Error('Invalid vehicle properties');
    } catch (error) {
        console.error('Не збережено характеристики: попередня копія має неправильний формат', error);
        return;
    }
    carsData.forEach(car => {
        const previous = mods[car.id] || {};
        mods[car.id] = {
            ...previous,
            id: car.id,
            model: car.model,
            plate: car.plate,
            note: car.note,
            driver: car.driver,
            passportNo: car.passportNo,
            summerTyres: car.summerTyres,
            winterTyres: car.winterTyres,
            engineNo: car.engineNo,
            vin: car.vin,
            vehicleType: car.vehicleType,
            category: car.category,
            subdivision: car.subdivision,
            consumption: car.consumption,
            fuelType: car.fuelType,
            year: car.year,
            transmission: car.transmission,
            tankCapacity: car.tankCapacity,
            drive: car.drive,
            emptyWeight: car.emptyWeight,
            totalWeight: car.totalWeight,
            gears: car.gears,
            engineVolume: car.engineVolume,
            kw: car.kw,
            hasAdBlue: car.hasAdBlue,
            ageMarkupDisabled: car.ageMarkupDisabled,
            isMiles: car.isMiles,
            formulas: car.formulas,
            destroyDate: car.destroyDate,
            destroyTime: car.destroyTime,
            destroyLocation: car.destroyLocation
        };
        Object.keys(mods[car.id]).forEach(prop => {
            if (mods[car.id][prop] === undefined && previous[prop] !== undefined) mods[car.id][prop] = previous[prop];
        });
    });
    localStorage.setItem('cars_modifications_data', JSON.stringify(mods));
    if (typeof saveCarsToStorage === 'function') {
        saveCarsToStorage();
    }
}
window.loadCarsModifications = loadCarsModifications;
window.saveCarsModificationsToStorage = saveCarsModificationsToStorage;

function fmt(val, decimals = 2) {
    if (isNaN(val)) return val;
    return parseFloat(Number(val).toFixed(decimals)).toString();
}

function fmtKm(val, isMiles = false) {
    if (isNaN(val)) return val;
    const dec = isMiles ? 3 : 0;
    return parseFloat(Number(val).toFixed(dec)).toString();
}

function evaluateExpression(val) {
    if (val === undefined || val === null || val === '') return 0;
    const str = String(val).trim();
    if (!isNaN(str)) {
        return parseFloat(str) || 0;
    }
    try {
        const sanitized = str.replace(/,/g, '.').replace(/[^0-9+\-*/().\s]/g, '');
        if (!sanitized) return 0;
        const result = Function('"use strict"; return (' + sanitized + ')')();
        return isNaN(result) ? 0 : Number(result);
    } catch (e) {
        return 0;
    }
}

function switchView(viewName) {
    if (window.personalCabinetAllowsView?.(viewName) === false) return;
    const role = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof window.currentRole !== 'undefined') ? window.currentRole : ((typeof currentRole !== 'undefined') ? currentRole : 'user'));

    if (role !== 'developer' && !window.isPersonalCabinetActive?.()) {
        let modKey = viewName;
        if (viewName === 'generators') modKey = 'equipment';
        if (viewName === 'equipment-report-view' || viewName === 'equipment-report') modKey = 'equipment_report';
        if (viewName === 'destroyed-view' || viewName === 'destroyed') modKey = 'destroyed';
        if (viewName === 'aggregates-calc' || viewName === 'aggregates-calc-view') modKey = 'aggregates_calc';
        if (viewName === 'car-details') modKey = 'car_details';
        if (viewName === 'documents' || viewName === 'documents-view') modKey = 'documents';

        if (viewName === 'dev-panel' || viewName === 'developer-panel' || viewName === 'dev-panel-view') {
            alert('⛔ Доступ до Панелі розробника має виключно Розробник!');
            return;
        }

        if (typeof window.canRoleAccess === 'function' && !window.canRoleAccess(role, modKey)) {
            const modTitle = (typeof window.getModuleNameUkrainian === 'function') ? window.getModuleNameUkrainian(modKey) : modKey;
            const roleName = (typeof getRoleDisplayName === 'function') ? getRoleDisplayName(role) : role;
            alert(`⛔ Доступ до розділу «${modTitle}» заблоковано Розробником для вашої ролі (${roleName})!`);
            return;
        }
    }

    window.closeAggregateWorkSheet?.();
    document.querySelectorAll('.view-section').forEach(sec => {
        sec.classList.remove('active');
        sec.style.removeProperty('display');
    });
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));

    const topSearchBox = document.getElementById('top-search-box');
    const navButtons = document.querySelectorAll('.top-nav .nav-btn, .nav-left .nav-btn, .top-nav button');

    navButtons.forEach(btn => {
        const onclickAttr = btn.getAttribute('onclick') || '';
        if (onclickAttr.includes(`switchView('${viewName}')`) || onclickAttr.includes(`switchView("${viewName}")`) ||
            ((viewName === 'documents' || viewName === 'documents-view') && (btn.id === 'nav-btn-documents' || onclickAttr.includes('documents'))) ||
            ((viewName === 'equipment-report-view' || viewName === 'equipment-report') && (btn.id === 'nav-btn-equipment-report' || onclickAttr.includes('equipment-report')))) {
            btn.classList.add('active');
        }
    });

    if (viewName === 'base') {
        document.getElementById('base-view').classList.add('active');
        if (navButtons[0]) navButtons[0].classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'flex';
        renderCarsTable(); 
    } else if (viewName === 'card') {
        document.getElementById('card-view').classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        loadCarCard(currentCarId);
    } else if (viewName === 'report') {
        document.getElementById('report-view').classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof renderReportTable === 'function') {
            renderReportTable();
        }
    } else if (viewName === 'subdivisions') {
        document.getElementById('subdivisions-view').classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof renderSubdivisionsView === 'function') {
            renderSubdivisionsView();
        }
    } else if (viewName === 'generators') {
        document.getElementById('generators-view').classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof switchEquipmentTab === 'function') {
            switchEquipmentTab('generators');
        } else if (typeof renderGeneratorsView === 'function') {
            renderGeneratorsView();
        }
    } else if (viewName === 'aggregates-calc') {
        const calcView = document.getElementById('aggregates-calc-view');
        if (calcView) calcView.classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof renderAggregatesCalcView === 'function') {
            renderAggregatesCalcView();
        }
    } else if (viewName === 'equipment-report-view' || viewName === 'equipment-report') {
        const eqRepSec = document.getElementById('equipment-report-view');
        if (eqRepSec) eqRepSec.classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof renderEquipmentReportView === 'function') {
            renderEquipmentReportView();
        }
    } else if (viewName === 'destroyed-view' || viewName === 'destroyed') {
        const destView = document.getElementById('destroyed-view');
        if (destView) destView.classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof renderDestroyedEquipmentView === 'function') {
            renderDestroyedEquipmentView();
        }
    } else if (viewName === 'car-details') {
        document.getElementById('car-details-view').classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
    } else if (viewName === 'documents' || viewName === 'documents-view') {
        const docsSec = document.getElementById('documents-view');
        if (docsSec) docsSec.classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof initDocumentsModule === 'function') {
            initDocumentsModule();
        }
        if (typeof renderDocumentsMainView === 'function') {
            renderDocumentsMainView();
        }
    } else if (viewName === 'dev-panel' || viewName === 'developer-panel' || viewName === 'dev-panel-view') {
        const devSec = document.getElementById('dev-panel-view') || document.getElementById('developer-panel-view');
        if (devSec) devSec.classList.add('active');
        if (topSearchBox) topSearchBox.style.display = 'none';
        if (typeof renderDeveloperPanel === 'function') {
            renderDeveloperPanel();
        }
    }

    if (typeof updateRoleUI === 'function') {
        updateRoleUI();
    }
}

function getAllEquipmentItemsUnified() {
    let items = [];
    
    let genArr = [];
    try { if (typeof getGeneratorsList === 'function') genArr = getGeneratorsList(); } catch(e) {}
    if (!genArr || genArr.length === 0) genArr = (typeof generatorsData !== 'undefined') ? generatorsData : [];
    if (Array.isArray(genArr)) {
        genArr.forEach((item, index) => {
            const uid = 'gen_' + (item.id !== undefined ? item.id : index);
            items.push({
                uniqueId: uid,
                category: 'Генератор',
                model: item.model || item.name || 'Генератор #' + (index + 1),
                subdivision: item.locationSubdivision || item.subdivision || '',
                fuelType: item.fuelType || item.fuel || 'ДП',
                note: item.note || '',
                rawItem: item,
                arrayType: 'generators',
                service: item.service ?? ''
            });
        });
    }
    
    let webArr = [];
    try { if (typeof getWebastoList === 'function') webArr = getWebastoList(); } catch(e) {}
    if (!webArr || webArr.length === 0) webArr = (typeof webastoData !== 'undefined') ? webastoData : [];
    if (Array.isArray(webArr)) {
        webArr.forEach((item, index) => {
            const uid = 'web_' + (item.id !== undefined ? item.id : index);
            items.push({
                uniqueId: uid,
                category: 'Webasto',
                model: item.model || item.name || 'Webasto #' + (index + 1),
                subdivision: item.locationSubdivision || item.subdivision || '',
                fuelType: item.fuelType || item.fuel || 'ДП',
                note: item.note || '',
                rawItem: item,
                arrayType: 'webasto',
                service: item.service ?? ''
            });
        });
    }
    
    let heatArr = [];
    try { if (typeof getHeatersList === 'function') heatArr = getHeatersList(); } catch(e) {}
    if (!heatArr || heatArr.length === 0) heatArr = (typeof teplovipushkiData !== 'undefined') ? teplovipushkiData : ((typeof heatersData !== 'undefined') ? heatersData : []);
    if (Array.isArray(heatArr)) {
        heatArr.forEach((item, index) => {
            const uid = 'heat_' + (item.id !== undefined ? item.id : index);
            items.push({
                uniqueId: uid,
                category: 'Теплова пушка',
                model: item.model || item.name || 'Пушка #' + (index + 1),
                subdivision: item.locationSubdivision || item.subdivision || '',
                fuelType: item.fuelType || item.fuel || 'ДП',
                note: item.note || '',
                rawItem: item,
                arrayType: 'heaters',
                service: item.service ?? ''
            });
        });
    }
    
    let sawArr = [];
    try { if (typeof getChainsawsList === 'function') sawArr = getChainsawsList(); } catch(e) {}
    if (!sawArr || sawArr.length === 0) sawArr = (typeof benzopiliData !== 'undefined') ? benzopiliData : ((typeof chainsawsData !== 'undefined') ? chainsawsData : []);
    if (Array.isArray(sawArr)) {
        sawArr.forEach((item, index) => {
            const uid = 'saw_' + (item.id !== undefined ? item.id : index);
            items.push({
                uniqueId: uid,
                category: 'Бензопила',
                model: item.model || item.name || 'Пила #' + (index + 1),
                subdivision: item.locationSubdivision || item.subdivision || '',
                fuelType: item.fuelType || item.fuel || 'АБ',
                note: item.note || '',
                rawItem: item,
                arrayType: 'chainsaws',
                service: item.service ?? ''
            });
        });
    }

    let pumpArr = [];
    try { if (typeof getPumpsList === 'function') pumpArr = getPumpsList(); } catch(e) {}
    if (Array.isArray(pumpArr)) pumpArr.filter(item => !/знищ/ui.test(String(item.note || item.comment || '')))
        .forEach((item, index) => items.push({
            uniqueId: 'pump_' + (item.id !== undefined ? item.id : index),
            category: 'Помпа', model: item.model || 'Помпа #' + (index + 1),
            subdivision: item.locationSubdivision || item.subdivision || '',
            fuelType: item.fuelType || 'АБ', note: item.note || '', service: item.service ?? '', rawItem: item, arrayType: 'pumps'
        }));
    let hammerArr = [];
    try { if (typeof getHammersList === 'function') hammerArr = getHammersList(); } catch(e) {}
    if (Array.isArray(hammerArr)) hammerArr.filter(item => !/знищ/ui.test(String(item.note || item.comment || '')))
        .forEach((item, index) => items.push({
            uniqueId: 'hammer_' + (item.id !== undefined ? item.id : index),
            category: 'Бензомолот', model: item.model || 'Бензомолот #' + (index + 1),
            subdivision: item.locationSubdivision || item.subdivision || '',
            fuelType: item.fuelType || 'АБ', note: item.note || '', service: item.service ?? '', rawItem: item, arrayType: 'hammers'
        }));
    return items.filter(item => !isKesReportEquipment(item.rawItem ?? item));
}

// Перевірка, чи є авто вантажним
function isCarTruck(car) {
    if (!car) return false;
    if (typeof resolveCarCategoryKey === 'function') return ['truck','adblue','minibus','special','trailer','laffette'].includes(resolveCarCategoryKey(car));
    if (getTowedVehicleCategory(car)) return true;
    const vType = String(car.vehicleType || "").toLowerCase().trim();
    if (vType === 'легковий' || vType === 'мотоцикл' || vType === 'квадроцикл') return false;
    if (vType.includes("вантаж")) return true;

    const cat = String(car.category || "").toLowerCase().trim();
    const model = String(car.model || "").toLowerCase();
    
    return (
        cat === "truck" || 
        cat === "adblue" ||
        cat === "truck_adblue" ||
        cat === "minibus" || 
        cat === "special" ||
        model.includes("transporter") ||
        model.includes("sprinter") ||
        model.includes("man") ||
        model.includes("tgs") ||
        model.includes("d14") ||
        model.includes("tgm") ||
        model.includes("евакуатор")
    );
}

// Точне визначення групи автомобіля для фільтрації кнопками
function getCarGroup(car) {
    if (!car) return 'легковий';
    if(typeof resolveCarCategoryKey === 'function'){
        const category=resolveCarCategoryKey(car);
        const groups={passenger:'легковий',suv:'легковий',hq:'легковий',miles:'легковий',hmmwv:'hmmwv',novator:'новатор',gyurza:'gyurza',motorcycle:'мотоцикл',quad:'квадроцикл',trailer:'причіп',laffette:'лафета',truck:'вантажний',adblue:'вантажний',minibus:'вантажний',special:'вантажний'};
        if(groups[category])return groups[category];
    }
    const towedCategory = getTowedVehicleCategory(car);
    if (towedCategory) return TOWED_VEHICLE_TYPES[towedCategory];
    if (vType === 'новатор' || cat === 'novator') return 'новатор';
    if (vType === 'gyurza' || cat === 'gyurza') return 'gyurza';
    const vType = String(car.vehicleType || "").toLowerCase().trim();
    const cat = String(car.category || "").toLowerCase().trim();
    if (vType === 'hmmwv' || cat === 'hmmwv') return 'hmmwv';
    
    if (vType === 'мотоцикл' || cat === 'motorcycle') return 'мотоцикл';
    if (vType === 'квадроцикл' || cat === 'quad') return 'квадроцикл';
    if (vType === 'вантажний' || cat === 'truck' || cat === 'adblue' || cat === 'truck_adblue') return 'вантажний';
    if (vType === 'легковий' || cat === 'passenger') return 'легковий';
    if (isCarTruck(car)) return 'вантажний';
    return 'легковий';
}

// Фільтрація реєстру за типом транспортного засобу
function isRegistryDeveloper() {
    const role = typeof window.getCurrentAppRole === 'function' ? window.getCurrentAppRole()
        : (typeof currentRole !== 'undefined' ? currentRole : (window.currentRole || 'user'));
    return role === 'developer';
}

function syncRegistryDeveloperVisibility() {
    const role = typeof window.getCurrentAppRole === 'function' ? window.getCurrentAppRole()
        : (typeof currentRole !== 'undefined' ? currentRole : (window.currentRole || 'user'));
    const isDev = role === 'developer';
    document.documentElement.classList.toggle('registry-developer', isDev);
    const currentCar = (typeof carsData !== 'undefined' && Array.isArray(carsData) && typeof currentCarId !== 'undefined') ? carsData.find(car => Number(car.id) === Number(currentCarId)) : null;
    renderVehicleAgeMarkupControl(currentCar);
    window.refreshDeveloperNotesBell?.();
    document.documentElement.classList.toggle('registry-admin-columns', isDev || role === 'admin');
    // A hidden category filter must never leave other roles with an incomplete fleet.
    if (!isDev && currentCategoryFilter !== 'all') filterCarsByCategory('all');
}

function filterCarsByCategory(category) {
    if (!isRegistryDeveloper()) category = 'all';
    currentCategoryFilter = category;
    
    const btnMap = {
        'all': 'btn-cat-all',
        'hmmwv': 'btn-cat-hmmwv',
        'новатор': 'btn-cat-novator',
        'gyurza': 'btn-cat-gyurza',
        'легковий': 'btn-cat-car',
        'вантажний': 'btn-cat-truck',
        'мотоцикл': 'btn-cat-moto',
        'квадроцикл': 'btn-cat-quad',
        'причіп': 'btn-cat-trailer',
        'лафета': 'btn-cat-laffette'
    };

    Object.keys(btnMap).forEach(key => {
        const btn = document.getElementById(btnMap[key]);
        if (btn) {
            if (key === category) {
                btn.classList.add('active');
                btn.style.backgroundColor = '#1b5e20';
                btn.style.boxShadow = 'inset 0 2px 4px rgba(0,0,0,0.4)';
                btn.style.border = '1px solid #fff';
            } else {
                btn.classList.remove('active');
                btn.style.backgroundColor = '#27ae60';
                btn.style.boxShadow = 'none';
                btn.style.border = 'none';
            }
        }
    });

    const searchInput = document.getElementById('base-search-input');
    renderCarsTable(searchInput ? searchInput.value : '');
}

function updateCarVehicleType(carId, newType) {
    if (!isRegistryDeveloper()) return;
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(carId));
    if (car) {
        car.vehicleType = newType;
        if (newType === 'hmmwv') {
            car.category = 'hmmwv';
            car.isMiles = true;
        } else if (newType === 'новатор') {car.category = 'novator';car.isMiles = false;}
        else if (newType === 'gyurza') {car.category = 'gyurza';car.isMiles = false;}
        else if (newType === 'мотоцикл') car.category = 'motorcycle';
        else if (newType === 'квадроцикл') car.category = 'quad';
        else if (newType === 'вантажний') car.category = 'truck';
        else car.category = getTowedVehicleCategory({vehicleType: newType}) || 'passenger';
        
        saveCarsModificationsToStorage();
        renderCarsTable();
    }
}

function fitRegistryPlateColumn() {
    const table = document.getElementById('cars-table');
    if (!table) return;
    const spans = [...table.querySelectorAll('tbody td:nth-child(3) > span')];
    const longest = spans.reduce((width, span) => Math.max(width, span.getBoundingClientRect().width), 0);
    const plateWidth = longest > 0 ? Math.ceil(Math.max(45, longest)) + 2 : 105;
    table.style.setProperty('--registry-plate-width', plateWidth + 'px');
    // Keep readable column widths on small screens; the model absorbs spare room.
    const widths = [35,75,plateWidth,175,65,60,50,95,120,45,75,55,60,60,65,50,65,40,70,100,90,55];
    const headers = [...table.querySelectorAll('thead tr:first-child > th')];
    const minimum = headers.reduce((total, header, index) =>
        total + (getComputedStyle(header).display === 'none' ? 0 : (widths[index] ?? 60) + 5), 1);
    if (headers.length) table.style.minWidth = minimum + 'px';
}

function renderCarsTable(filterQuery = '') {
    syncRegistryDeveloperVisibility();
    const tbody = document.getElementById('cars-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    if (safeCars.length === 0) return;

    const subFilterEl = document.getElementById('base-subdivision-filter');
    const currentSubVal = subFilterEl ? subFilterEl.value : 'all';

    if (subFilterEl) {
        const subs = new Set();
        safeCars.forEach(c => { 
            if (!isItemDestroyed(c.note) && c.subdivision && c.subdivision.trim() !== '') {
                subs.add(c.subdivision.trim()); 
            }
        });
        let opts = '<option value="all">Усі</option>';
        subs.forEach(sub => {
            opts += `<option value="${sub}">${sub}</option>`;
        });
        subFilterEl.innerHTML = opts;
        if (subs.has(currentSubVal) || currentSubVal === 'all') {
            subFilterEl.value = currentSubVal;
        }
    }
    const selectedSub = subFilterEl ? subFilterEl.value : 'all';

    // 2. Фільтр за номером авто (тільки автомобілі обраного підрозділу та категорії)
    const plateFilterEl = document.getElementById('base-plate-filter');
    const currentPlateVal = plateFilterEl ? plateFilterEl.value : 'all';

    if (plateFilterEl) {
        const plates = new Set();
        safeCars.forEach(c => {
            if (isItemDestroyed(c.note)) return;
            if (!c.plate || c.plate.trim() === '' || c.plate.trim() === '—') return;
            if (selectedSub !== 'all' && (c.subdivision || '').trim() !== selectedSub) return;
            const grp = getCarGroup(c);
            if (currentCategoryFilter !== 'all' && grp !== currentCategoryFilter) return;
            plates.add(c.plate.trim());
        });
        let pOpts = '<option value="all">Усі</option>';
        plates.forEach(p => {
            pOpts += `<option value="${p}">${p}</option>`;
        });
        plateFilterEl.innerHTML = pOpts;
        if (plates.has(currentPlateVal) || currentPlateVal === 'all') {
            plateFilterEl.value = currentPlateVal;
        } else {
            plateFilterEl.value = 'all';
        }
    }
    const selectedPlate = plateFilterEl ? plateFilterEl.value : 'all';

    const searchInput = document.getElementById('base-search-input');
    const query = filterQuery !== '' ? filterQuery : (searchInput ? searchInput.value : '');
    const normalizeModel = value => String(value ?? '').toUpperCase().replace(/[\s\p{Pd}]+/gu, '');
    const modelQuery = normalizeModel(document.getElementById('base-model-search')?.value);
    const vinSearch = document.getElementById('base-vin-search');
    const vinQuery = document.documentElement.classList.contains('registry-admin-columns')
        ? (vinSearch?.value || '').trim().toUpperCase() : '';
    const upperVal = query.toUpperCase().trim();
    
    const filteredCars = safeCars.filter(car => {
        if (isItemDestroyed(car.note)) return false;
        if (!car.plate || String(car.plate).trim() === '') return false;

        const group = getCarGroup(car);
        if (currentCategoryFilter !== 'all' && group !== currentCategoryFilter) {
            return false;
        }

        if (selectedSub !== 'all' && (car.subdivision || '').trim() !== selectedSub) {
            return false;
        }

        if (modelQuery && !normalizeModel(car.model).includes(modelQuery)) return false;
        if (vinQuery && !String(car.vin ?? '').toUpperCase().includes(vinQuery)) return false;
        if (selectedPlate !== 'all' && (car.plate || '').trim() !== selectedPlate) {
            return false;
        }

        if (!upperVal) return true;
        return (
            (car.plate || '').toUpperCase().includes(upperVal) || 
            (car.model || '').toUpperCase().includes(upperVal) ||
            (car.subdivision || '').toUpperCase().includes(upperVal) ||
            (car.fuelType || '').toUpperCase().includes(upperVal) ||
            (car.note || '').toUpperCase().includes(upperVal) ||
            (car.driver || '').toUpperCase().includes(upperVal)
        );
    });

    const isAdminOrDev = (typeof currentRole !== 'undefined' && (currentRole === 'admin' || currentRole === 'developer'));
    const reportHeaderTh = document.getElementById('cars-report-col-th');
    if (reportHeaderTh) {
        reportHeaderTh.style.display = isAdminOrDev ? '' : 'none';
    }

    filteredCars.forEach((car, index) => {
        const tr = document.createElement('tr');
        const group = getCarGroup(car);
        
        tr.innerHTML = `
            <td>${index + 1}</td>
            <td class="registry-developer-only">
                <select class="table-cell-input" onchange="updateCarVehicleType(${car.id}, this.value)" style="font-size: 11px; padding: 2px; cursor: pointer;">
                    <option value="новатор" ${group === 'новатор' ? 'selected' : ''}>НОВАТОР</option>
                    <option value="gyurza" ${group === 'gyurza' ? 'selected' : ''}>GYURZA</option>
                    <option value="легковий" ${group === 'легковий' ? 'selected' : ''}>Легковий</option>
                    <option value="вантажний" ${group === 'вантажний' ? 'selected' : ''}>Вантажний</option>
                    <option value="мотоцикл" ${group === 'мотоцикл' ? 'selected' : ''}>Мотоцикл</option>
                    <option value="hmmwv" ${group === 'hmmwv' ? 'selected' : ''}>HMMWV</option>
                    <option value="квадроцикл" ${group === 'квадроцикл' ? 'selected' : ''}>Квадроцикл</option>
                    <option value="причіп" ${group === 'причіп' ? 'selected' : ''}>Причіп</option>
                    <option value="лафета" ${group === 'лафета' ? 'selected' : ''}>Лафета</option>
                </select>
            </td>
            <td><span onclick="openCarCard(${car.id})" style="cursor: pointer; color: #000; font-weight: bold; text-decoration: none;" title="Відкрити картку авто">${car.plate || ''}</span></td>
            <td><button type="button" class="car-model-button" title="Відкрити картку авто"></button></td>
            <td>${car.subdivision || '—'}</td>
            <td>${car.consumption || 0} л</td>
            <td>${car.fuelType || '—'}</td>
            <td><input type="text" class="table-cell-input" value="${car.note || ''}" oninput="updateCarProp(${car.id}, 'note', this.value)"></td>
            <td class="registry-admin-only">${car.vin || ''}</td>
            <td>${car.year || ''}</td>
            <td>${car.transmission || ''}</td>
            <td>${car.tankCapacity || 0} л</td>
            <td>${car.drive || ''}</td>
            <td>${car.emptyWeight || 0} кг</td>
            <td>${car.totalWeight || 0} кг</td>
            <td>${car.gears || ''}</td>
            <td>${car.engineVolume || 0} см³</td>
            <td>${car.kw || 0}</td>
            <td class="registry-admin-only">${car.engineNo || ''}</td>
            <td><input type="text" class="table-cell-input" value="${car.driver || ''}" oninput="updateCarProp(${car.id}, 'driver', this.value)"></td>
            <td class="cars-passport-col"></td>
            <td class="cars-report-col" style="text-align: center; ${isAdminOrDev ? '' : 'display: none;'}"><button class="action-btn" style="padding: 2px 8px; font-size: 11px;" onclick="openCarDetails(${car.id})">Звіт</button></td>
        `;
        const modelButton = tr.querySelector('.car-model-button');
        modelButton.textContent = car.model || '';
        modelButton.hidden = !car.model;
        modelButton.onclick = () => openCarCard(car.id);
        const passportCell = tr.querySelector('.cars-passport-col');
        const passportNo = car.passportNo ?? '';
        passportCell.textContent = passportNo;
        passportCell.title = passportNo;
        tbody.appendChild(tr);
    });

    if (typeof updateRoleUI === 'function') {
        updateRoleUI();
    }
    fitRegistryPlateColumn();
}

function updateCarProp(carId, propName, val) {
    if (propName === 'fuelType' || propName === 'fuel') {
        console.warn('Паливо не редагується в Базі (Реєстр). Редагуйте через Звіт на автомобіль.');
        return;
    }
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(carId));
    if (car) {
        car[propName] = val;
        saveCarsModificationsToStorage();
        const cardView = document.getElementById('card-view');
        const cardIsVisible = cardView && cardView.classList.contains('active');
        if (cardIsVisible && Number(currentCarId) === Number(carId)) {
            loadCarCard(currentCarId);
        }
        populateCarSelector();
    }
}

function filterBaseTable(val) {
    renderCarsTable(val);
}

function populateCarSelector() {
    const datalist = document.getElementById('cars-list');
    if (!datalist) return;
    
    datalist.innerHTML = '';
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    safeCars.forEach(car => {
        if (!isItemDestroyed(car.note)) {
            const option = document.createElement('option');
            option.value = `${car.plate} — ${car.model}`;
            datalist.appendChild(option);
        }
    });
}

function handleCarSearchInput(val, event) {
    const upperVal = val.toUpperCase().trim();
    if (!upperVal) return;

    const isEnter = event && event.key === 'Enter';
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];

    let foundCar = safeCars.find(car => 
        !isItemDestroyed(car.note) && (
            String(car.plate || '').toUpperCase() === upperVal || 
            String(car.model || '').toUpperCase() === upperVal ||
            `${car.plate || ''} — ${car.model || ''}`.toUpperCase() === upperVal
        )
    );

    if (!foundCar) {
        const matches = safeCars.filter(car => 
            !isItemDestroyed(car.note) && (
                String(car.plate || '').toUpperCase().includes(upperVal) || 
                String(car.model || '').toUpperCase().includes(upperVal) ||
                `${car.plate || ''} — ${car.model || ''}`.toUpperCase().includes(upperVal)
            )
        );

        if (isEnter && matches.length > 0) {
            foundCar = matches[0];
        } else if (matches.length === 1 && upperVal.length >= 3) {
            foundCar = matches[0];
        }
    }

    if (foundCar) {
        loadCarCard(foundCar.id);
        const searchInput = document.getElementById('car-search-input');
        if (searchInput) {
            searchInput.value = "";
            searchInput.blur();
        }
    }
}

function openCarCard(carId) {
    currentCarId = Number(carId);
    switchView('card');
    loadCarCard(currentCarId);
}

function getCarCategoryDisplayName(car) {
    if (!car) return '—';
    if (typeof resolveCarCategoryKey === 'function') {
        const key = resolveCarCategoryKey(car);
        if (key && typeof VEHICLE_CATEGORIES !== 'undefined' && VEHICLE_CATEGORIES[key.toUpperCase()]) {
            return VEHICLE_CATEGORIES[key.toUpperCase()];
        }
    }
    const cat = String(car.category || '').toUpperCase();
    if (typeof VEHICLE_CATEGORIES !== 'undefined' && VEHICLE_CATEGORIES[cat]) {
        return VEHICLE_CATEGORIES[cat];
    }
    if (typeof VEHICLE_CATEGORIES !== 'undefined') {
        for (let k in VEHICLE_CATEGORIES) {
            if (k.toLowerCase() === String(car.category || '').toLowerCase()) {
                return VEHICLE_CATEGORIES[k];
            }
    if (vType === 'новатор') return 'НОВАТОР';
    if (vType === 'gyurza') return 'GYURZA';
        }
    }
    const vType = String(car.vehicleType || '').toLowerCase();
    if (vType === 'легковий') return 'Легкові автомобілі';
    if (vType === 'вантажний') return car.hasAdBlue ? 'Вантажні автомобілі з AdBlue' : 'Вантажні автомобілі';
    if (vType === 'мотоцикл') return 'Мотоцикли';
    if (vType === 'квадроцикл') return 'Квадроцикли';
    return car.category || 'Легкові автомобілі';
}
window.getCarCategoryDisplayName = getCarCategoryDisplayName;

function vehicleAgeMarkup(car, currentOdo) {
    if (car?.ageMarkupDisabled === true) return {percent: 0, description: ''};
    if (currentOdo >= 400000) return {percent: 9, description: '9% для а/м віком від 14 рок. або пробігом понад 400т.км'};
    if (currentOdo >= 250000) return {percent: 7, description: '7% для а/м віком від 11 рок. або пробігом понад 250т.км'};
    if (currentOdo >= 150000) return {percent: 5, description: '5% для а/м віком від 8 рок. або пробігом понад 150т.км'};
    return {percent: 0, description: ''};
}

function renderVehicleAgeMarkupControl(car) {
    const button = document.getElementById('vehicle-age-markup-toggle');
    if (!button) return;
    const allowed = !!car && isRegistryDeveloper();
    button.hidden = !allowed;
    button.disabled = !allowed;
    button.style.display = allowed ? 'inline-block' : 'none';
    if (!allowed) { button.onclick = null; return; }
    const off = car.ageMarkupDisabled === true;
    button.textContent = off ? 'Додати надбавку' : 'Прибрати надбавку';
    button.style.backgroundColor = off ? '#27ae60' : '#c0392b';
    button.setAttribute('aria-pressed', String(!off));
    button.onclick = () => {
        if (!isRegistryDeveloper() || Number(currentCarId) !== Number(car.id)) return;
        const disabled = car.ageMarkupDisabled !== true;
        try {
            const key = 'cars_modifications_data';
            const mods = JSON.parse(localStorage.getItem(key) || '{}');
            if (!mods || typeof mods !== 'object' || Array.isArray(mods)) throw Error('Invalid vehicle properties');
            mods[car.id] = {...mods[car.id], ageMarkupDisabled: disabled};
            localStorage.setItem(key, JSON.stringify(mods));
        } catch (_) {
            alert('Не вдалося зберегти налаштування надбавки.');
            return;
        }
        car.ageMarkupDisabled = disabled;
        updateRouteTotals();
    };
}

function renderVehicleAdBlueRate(car) {
    const row = document.getElementById('adblue-rate-row');
    if (!row) return;
    const developer = () => (window.getCurrentAppRole?.() ?? window.currentRole) === 'developer';
    row.hidden = !car?.hasAdBlue || !developer();
    row.style.display = row.hidden ? 'none' : '';
    const input = document.getElementById('vehicle-adblue-rate');
    input.disabled = row.hidden;
    if (row.hidden) return;
    const formatted = () => String(vehicleAdBlueRate(car)).replace('.', ',');
    if (document.activeElement !== input || input.dataset.carId !== String(car.id)) input.value = formatted();
    input.dataset.carId = String(car.id);
    input.onchange = () => {
        if (!developer() || !car.hasAdBlue || Number(car.id) !== Number(currentCarId)) return;
        const raw = input.value.trim().replace(',', '.');
        if (raw && (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/.test(raw) || Number(raw)>1)) {
            input.value = formatted();
            alert('Введіть коефіцієнт від 0 до 1, наприклад 0,05.');
            return;
        }
        const rate = raw ? Number(raw) : 0.05;
        try {
            const key = 'cars_modifications_data';
            const mods = JSON.parse(localStorage.getItem(key) || '{}');
            if (!mods || typeof mods !== 'object' || Array.isArray(mods)) throw Error();
            mods[car.id] = {...mods[car.id], adBlueRate: rate};
            localStorage.setItem(key, JSON.stringify(mods));
        } catch {
            input.value = formatted();
            alert('Не вдалося зберегти норму AdBlue.');
            return;
        }
        car.adBlueRate = rate;
        input.value = formatted();
        updateRouteTotals();
    };
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); } };
}

function loadCarCard(carId) {
    currentCarId = carId;
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(carId));
    if (!car) return;

    document.getElementById('card-model').textContent = car.model;
    document.getElementById('card-plate').textContent = car.plate;
    
    const searchInput = document.getElementById('car-search-input');
    if (searchInput && document.activeElement !== searchInput) {
        searchInput.value = "";
    }

    // Категорія (не активна ячейка)
    const specCat = document.getElementById('spec-category');
    if (specCat) specCat.textContent = getCarCategoryDisplayName(car);
    const cardCatSelect = document.getElementById('card-input-category');
    if (cardCatSelect) cardCatSelect.value = (typeof resolveCarCategoryKey === 'function') ? resolveCarCategoryKey(car) : (car.category || 'passenger');

    // Підрозділ, рота (переноситься з База (Реєстр))
    const specSub = document.getElementById('spec-subdivision');
    if (specSub) specSub.textContent = car.subdivision || '—';

    // Тип пального (не активна ячейка)
    const specFuel = document.getElementById('spec-fuel-type');
    if (specFuel) specFuel.textContent = car.fuelType || 'ДП';
    const cardFuelInput = document.getElementById('card-input-fuel-type');
    if (cardFuelInput) cardFuelInput.value = car.fuelType || 'ДП';
    document.getElementById('spec-note').textContent = car.note;
    document.getElementById('spec-vin').textContent = car.vin;
    document.getElementById('spec-year').textContent = car.year;
    document.getElementById('spec-transmission').textContent = car.transmission;
    document.getElementById('spec-tank').textContent = car.tankCapacity + ' л';
    document.getElementById('spec-drive').textContent = car.drive;
    document.getElementById('spec-empty-weight').textContent = car.emptyWeight + ' кг';
    document.getElementById('spec-total-weight').textContent = car.totalWeight + ' кг';
    document.getElementById('spec-gears').textContent = car.gears;
    document.getElementById('spec-engine').textContent = car.engineVolume + ' см³';
    document.getElementById('spec-kw').textContent = car.kw;
    document.getElementById('spec-engine-no').textContent = car.engineNo;
    document.getElementById('spec-driver').textContent = car.driver;
    document.getElementById('spec-consumption').textContent = car.consumption + ' л';

    const fuelReceivedLabel = document.getElementById('fuel-received-label');
    if (fuelReceivedLabel) {
        fuelReceivedLabel.textContent = `Отримано ${car.fuelType}`;
    }

    document.getElementById('fuel-start').value = "";
    document.getElementById('fuel-received').value = "";

    const adbluePanelBox = document.getElementById('adblue-panel-box');
    if (adbluePanelBox) {
        if (car.hasAdBlue) {
            adbluePanelBox.style.display = 'block';
            document.getElementById('adblue-start').value = "";
            document.getElementById('adblue-received').value = "";
        } else {
            adbluePanelBox.style.display = 'none';
        }
    }

    document.getElementById('odo-1').value = "";
    document.getElementById('odo-2').value = "";

    const truckActive = isCarTruck(car);

    renderTableHeaders(truckActive);
    initDefaultRoutes(truckActive);
    updateRouteTotals();
    if (typeof updateRoleUI === 'function') {
        updateRoleUI();
    }
}

function renderTableHeaders(isTruck) {
    const thead = document.getElementById('routes-thead');
    if (!thead) return;

    if (isTruck) {
        thead.innerHTML = `
            <tr>
                <th>Маршрути</th>
                <th>Час</th>
                <th>Вантаж</th>
                <th>Пустий</th>
                <th>Прицеп</th>
                <th>Всього</th>
                <th>Дія</th>
                <th>Груз</th>
                <th>Кількість, т</th>
                <th>Т-км</th>
                <th>Одометр</th>
            </tr>
        `;
    } else {
        thead.innerHTML = `
            <tr>
                <th>Маршрути</th>
                <th>Час</th>
                <th>Вантаж</th>
                <th>Пустий</th>
                <th>Прицеп</th>
                <th>Всього</th>
                <th>Дія</th>
                <th>Груз</th>
                <th>Одометр</th>
            </tr>
        `;
    }
}

function initDefaultRoutes(isTruck) {
    const tbody = document.getElementById('routes-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';
    
    const daily = window.isDailyRouteCalculation?.();
    for (let i = 0; i < (daily ? 1 : 7); i++) {
        addRouteRow('Виконання БЗ Харків', '8:30', '', isTruck, daily ? 1 : null);
    }
}

function addRouteRow(routeName = 'Виконання БЗ Харків', dateVal = '8:30', totalVal = '', forceIsTruck = null, routeDay = null, before = null) {
    const tbody = document.getElementById('routes-tbody');
    if (!tbody) return;
    const tr = document.createElement('tr');
    
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(currentCarId));
    const truckActive = forceIsTruck !== null ? forceIsTruck : isCarTruck(car);

    if (truckActive) {
        tr.innerHTML = `
            <td><input type="text" style="width: 190px; text-align: left; padding-left: 5px;" oninput="updateRouteTotals()"></td>
            <td><input type="text" style="width: 45px; text-align: center;"></td>
            <td><input type="text" class="row-cargo" value="" style="width: 38px;" oninput="updateRouteTotals()"></td>
            <td><input type="text" value="" style="width: 38px;" oninput="updateRouteTotals()"></td>
            <td><input type="text" class="row-trailer" value="" style="width: 38px;" oninput="updateRouteTotals()"></td>
            <td><input type="text" class="total-col" style="width: 45px;" oninput="updateManualRouteTotal(this)"></td>
            <td><button class="delete-row-btn" onclick="removeRouteRow(this)">X</button></td>
            <td><input type="text" value="о/с" style="width: 38px; text-align: center;"></td>
            <td><input type="text" class="row-tons" value="" style="width: 55px;" oninput="updateRouteTotals()"></td>
            <td><input type="text" class="row-tkm" value="" style="width: 55px;" readonly></td>
            <td><input type="text" class="row-odo" value="0" style="width: 70px;" readonly></td>
        `;
    } else {
        tr.innerHTML = `
            <td><input type="text" style="width: 340px; text-align: left; padding-left: 5px;" oninput="updateRouteTotals()"></td>
            <td><input type="text" style="width: 50px;"></td>
            <td><input type="text" class="row-cargo" value="" style="width: 40px;"></td>
            <td><input type="text" value="" style="width: 40px;"></td>
            <td><input type="text" class="row-trailer" value="" style="width: 40px;"></td>
            <td><input type="text" class="total-col" style="width: 50px;" oninput="updateManualRouteTotal(this)"></td>
            <td><button class="delete-row-btn" onclick="removeRouteRow(this)">X</button></td>
            <td><input type="text" value="о/с" style="width: 40px;"></td>
            <td><input type="text" class="row-odo" style="width: 90px;" readonly></td>
        `;
    }

    const fields = tr.querySelectorAll('input');
    fields[0].value = routeName;
    fields[1].value = dateVal;
    fields[5].value = totalVal;
    tr.addEventListener('click', () => {
        lastActiveRow = tr;
    });

    if (routeDay) tr.dataset.routeDay = routeDay;
    if (before) tbody.insertBefore(tr, before);
    else tbody.appendChild(tr);
    lastActiveRow = tr;
    updateRouteTotals();
    if (typeof updateRoleUI === 'function') {
        updateRoleUI();
    }
}

// Manual adjustment of the ordinary city/highway allocation for the designated vehicle.
function hasManualCivilCity(car) {
    const plate = String(car?.plate || '').toUpperCase().replace(/[ВКТІ]/g, ch => ({'В':'B','К':'K','Т':'T','І':'I'})[ch]).replace(/[^A-Z0-9]/g,'');
    return /^BMW\s+530$/i.test(String(car?.model || '').trim()) && plate === 'BK504GTI581G';
}
function civilCityPool(result) {
    const city=result.calculatedResults.find(item=>item.type==='city');
    const highway=result.calculatedResults.find(item=>item.type==='highway');
    if(!city || !highway || !Number.isFinite(city.km) || !Number.isFinite(highway.km) || city.km<0 || highway.km<0) return null;
    return Number((city.km+highway.km).toFixed(1));
}
function applyCivilCityOverride(result, value, rate) {
    const pool=civilCityPool(result);
    if(pool===null || value===null || value==='' || !Number.isFinite(Number(value)) || !Number.isFinite(rate)) return result;
    const city=Number(Math.max(0,Math.min(pool,Number(value))).toFixed(1));
    const highway=Number((pool-city).toFixed(1));
    let delta=0;
    const calculatedResults=result.calculatedResults.map(item=>{
        const km=item.type==='city'?city:item.type==='highway'?highway:null;
        if(km===null)return item;
        const coeff=formulaDefinitions[item.id].coeff;
        const resVal=km*rate/100*coeff;
        delta+=resVal-item.resVal;
        return {...item,km,resVal};
    });
    return {...result,calculatedResults,totalFuel:result.totalFuel+delta};
}
function updateManualCivilCity(input) {
    const car=(typeof carsData!=='undefined'?carsData:[]).find(row=>Number(row.id)===Number(currentCarId));
    if(!hasManualCivilCity(car) || !isRegistryDeveloper() || (typeof isAwaitingRouteProtection==='function'&&isAwaitingRouteProtection()))return;
    if(!input.isConnected || !input.validity.valid){input.reportValidity();return;}
    const value=input.value.trim();
    window._manualCivilCityKm=value===''?null:Number(value);
    updateRouteTotals();
    if(typeof saveCarRoutesForPeriod==='function'&&typeof getStrictActivePeriod==='function')saveCarRoutesForPeriod(getStrictActivePeriod());
}

function calculateHmmwvFuel(miles, rate, isMiles = true, bzDistance = null, car = null) {
    const multiplier = isMiles ? vehicleMileKm(car) : 1;
    const requestedBz=bzDistance==null||String(bzDistance).trim()===''?Math.round(miles*0.21):Number(String(bzDistance).replace(',','.'));
    const bzMiles = Math.max(0,Math.min(miles,Number.isFinite(requestedBz)?requestedBz:0));
    const highwayMiles = miles - bzMiles;
    const highwayFuel = highwayMiles * multiplier * rate / 100 * 0.95;
    const bzFuel = bzMiles * multiplier * rate / 100 * 1.2;
    return {highwayMiles, bzMiles, highwayFuel, bzFuel, totalFuel: highwayFuel + bzFuel, calculatedResults: []};
}

function calculateGyurzaFuel(km, bzKm) {
    const distance=Math.max(0,Number(km)||0);
    const entered=bzKm==null||String(bzKm).trim()===''?Math.round(distance*0.21):Number(String(bzKm).replace(',','.'));
    const bzMiles=Math.max(0,Math.min(distance,Number.isFinite(entered)?entered:0));
    const highwayMiles=distance-bzMiles;
    const highwayFuel=highwayMiles*19/100,bzFuel=bzMiles*24.6/100;
    return {highwayMiles,bzMiles,highwayFuel,bzFuel,totalFuel:highwayFuel+bzFuel,calculatedResults:[]};
}
function updateGyurzaBzDistance(input, commit = false) {
    if(typeof isAwaitingRouteProtection==='function'&&isAwaitingRouteProtection())return;
    const raw=input.value,normalized=raw.replace(',','.');
    input.style.width=Math.max(3,raw.length+1)+'ch';
    if(!commit)return;
    if(raw!==''&&(!Number.isFinite(Number(normalized))||Number(normalized)<0||Number(normalized)>Number(input.max))){input.setCustomValidity('БЗ має бути від 0 до загального пробігу.');input.reportValidity();return;}
    input.setCustomValidity('');
    const car=(typeof carsData!=='undefined'?carsData:[]).find(row=>Number(row.id)===Number(currentCarId));
    if(getCarGroup(car)==='gyurza'){
        window._gyurzaBzKm=raw===''?null:normalized;window._gyurzaBzManual=raw!=='';
    }else{
        window._armoredBzDistance=raw===''?null:normalized;window._armoredBzManual=raw!=='';
    }
    updateRouteTotals();
    if(typeof saveCarRoutesForPeriod==='function'&&typeof getStrictActivePeriod==='function')saveCarRoutesForPeriod(getStrictActivePeriod());
}

function applyPresetToActiveRow(text) {
    if (typeof isAwaitingRouteProtection === 'function' && isAwaitingRouteProtection()) return;
    if (!lastActiveRow || !lastActiveRow.isConnected) {
        const rows = Array.from(document.querySelectorAll('#routes-tbody tr')).filter(row => !row.dataset?.dailyDecoration);
        if (rows.length > 0) {
            lastActiveRow = rows[rows.length - 1];
        } else {
            const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
            const car = safeCars.find(c => Number(c.id) === Number(currentCarId));
            addRouteRow(text, '8:30', '', isCarTruck(car), window.isDailyRouteCalculation?.() ? 1 : null);
            saveCarRoutesForPeriod();
            return;
        }
    }

    if (typeof isProtectedRouteRow === 'function' && isProtectedRouteRow(lastActiveRow)) return;
    const input = lastActiveRow.querySelector('input[type="text"]');
    if (input) {
        input.value = text;
        updateRouteTotals();
        saveCarRoutesForPeriod();
    }
}

function removeRouteRow(button) {
    const row = button.closest('tr');
    if (typeof isRouteRowReadOnly === 'function' && isRouteRowReadOnly(row)) return;
    row.remove();
    updateRouteTotals();
    saveCarRoutesForPeriod();
}

function addEditableRouteRow() {
    if (typeof isAwaitingRouteProtection === 'function' && isAwaitingRouteProtection()) return;
    addRouteRow();
    saveCarRoutesForPeriod();
}

function updateManualRouteTotal(input) {
    const row = input.closest('tr');
    if (typeof isProtectedRouteRow === 'function' && isProtectedRouteRow(row)) return;
    delete row.dataset.driverOdometer;
    delete row.dataset.driverManualTotal;
    updateRouteTotals();
}

function updateRouteTotals(renderRestoredDays = false) {
    let totalKm = 0;
    let startOdoInput = document.getElementById('odo-1')?.value || '';
    let startOdo = evaluateExpression(startOdoInput);
    let currentOdo = startOdo;
    let hasOdometer = Boolean(startOdoInput.trim()) && (startOdo > 0 || /^0+(?:[.,]0+)?$/.test(startOdoInput.trim()));

    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(currentCarId));
    const group = getCarGroup(car);
    const armoredKm = ['новатор','gyurza'].includes(group);
    const isMilesCar = !armoredKm && (group === 'hmmwv' || !!car?.isMiles);

    const rows = Array.from(document.querySelectorAll('#routes-tbody tr')).filter(row => !row.dataset?.dailyDecoration);
    rows.forEach(row => {
        const kmInput = row.querySelector('.total-col');
        const odoInput = row.querySelector('.row-odo');
        const driverReading = typeof applyDriverOdometer === 'function'
            ? applyDriverOdometer(row, kmInput, hasOdometer ? currentOdo : null) : null;
        const tripVal = evaluateExpression(kmInput?.value);
        
        totalKm += tripVal;
        if (driverReading !== null) {
            currentOdo = driverReading;
            hasOdometer = true;
        } else {
            currentOdo += tripVal;
        }
        if (odoInput) odoInput.value = currentOdo;

        const cargoInput = row.querySelector('.row-cargo');
        const tonsInput = row.querySelector('.row-tons');
        const tkmInput = row.querySelector('.row-tkm');
        if (cargoInput && tonsInput && tkmInput) {
            const cargo = evaluateExpression(cargoInput.value);
            const tons = evaluateExpression(tonsInput.value);
            if (cargoInput.value !== '' && tonsInput.value !== '') {
                const tkm = cargo * tons;
                tkmInput.value = fmt(tkm, 1);
            } else {
                tkmInput.value = '';
            }
        }
    });

    const odo2 = document.getElementById('odo-2');
    if (odo2) {
        if (getTowedVehicleCategory(car) && odo2.dataset.trailerDistance !== undefined) {
            const base = parseTrailerOdometer(startOdoInput);
            const distance = Number(odo2.dataset.trailerDistance);
            odo2.value = base !== null || distance ? Number(((base ?? 0) + distance).toFixed(6)) : '';
        } else {
            odo2.value = hasOdometer || currentOdo > 0 ? currentOdo : "";
        }
    }

    document.querySelectorAll('#sum-km').forEach(el => {
        el.textContent = totalKm;
    });

    const fuelSummaryLine = document.querySelector('.fuel-summary-line');
    let totalFuelRounded = 0;

    let baseConsumption = car ? car.consumption : 13.0;
    let carFormulas = [1, 2, 3, 4];

    const truckActive = isCarTruck(car);
    const hasAdBlue = car && car.hasAdBlue;
    renderVehicleAdBlueRate(car);
    const adBlueRate = vehicleAdBlueRate(car);

    let presetButtonsHtml = `
        <button type="button" class="preset-btn" onclick="applyPresetToActiveRow('Виконання БЗ Харків')">Виконання БЗ Харків</button>
        <button type="button" class="preset-btn" onclick="applyPresetToActiveRow('Міста-мільйонники (Харків, Київ, Львів)')">Міста-мільйонники (Харків, Київ, Львів)</button>
        <button type="button" class="preset-btn" onclick="applyPresetToActiveRow('Харків – Київ')">Харків – Київ</button>
    `;

    if (['hmmwv','новатор','gyurza'].includes(group)) {
        presetButtonsHtml = `
            <button type="button" class="preset-btn" onclick="applyPresetToActiveRow('Виконання БЗ Харків')">Виконання БЗ Харків</button>
        `;
    } else if (group === 'мотоцикл') {
        carFormulas = [8, 9];
        presetButtonsHtml = `
            <button type="button" class="preset-btn" onclick="applyPresetToActiveRow('Виконання БЗ Харків')">Виконання БЗ Харків</button>
        `;
    } else if (group === 'квадроцикл') {
        carFormulas = [8];
        presetButtonsHtml = `
            <button type="button" class="preset-btn" onclick="applyPresetToActiveRow('Виконання БЗ Харків')">Виконання БЗ Харків</button>
        `;
    } else if (truckActive) {
        let hasMillion = false;
        rows.forEach(row => {
            const nameInput = row.querySelector('input[type="text"]');
            const routeName = nameInput ? nameInput.value.toLowerCase() : "";
            if (routeName.includes("міста-мільйонники")) {
                hasMillion = true;
            }
        });

        carFormulas = [5, 1, 2, 3];
        if (hasMillion) {
            carFormulas.push(4);
        }
        carFormulas.push(6);
        if (hasAdBlue) {
            carFormulas.push(7);
        }
    }

    const presetGroupContainer = document.querySelector('.preset-buttons-group');
    if (presetGroupContainer) {
        presetGroupContainer.innerHTML = presetButtonsHtml;
    }

    const {percent: markupPercent, description: descriptionText} = vehicleAgeMarkup(car, currentOdo);
    renderVehicleAgeMarkupControl(car);
    let baseRate = baseConsumption * (1 + markupPercent / 100);

    const hmmwvResult = group === 'gyurza' ? calculateGyurzaFuel(totalKm, window._gyurzaBzKm) : ['hmmwv','новатор'].includes(group) ? calculateHmmwvFuel(totalKm, baseConsumption, !armoredKm, window._armoredBzDistance, car) : null;
    let dailyResult = null;
    if (!hmmwvResult && window.isDailyRouteCalculation?.()) {
        const dailyFormulas = carFormulas.filter(id => id !== 7);
        if (hasAdBlue) dailyFormulas.push(7);
        dailyResult = window.calculateDailyRoutes(rows, baseRate, dailyFormulas, isMilesCar, adBlueRate);
    }
    let calcResult = hmmwvResult || dailyResult || calculateRouteFuel(rows, baseRate, carFormulas, isMilesCar, adBlueRate);
    const civilCityEnabled = !hmmwvResult && !dailyResult && !isMilesCar && hasManualCivilCity(car);
    const civilPool = civilCityEnabled ? civilCityPool(calcResult) : null;
    if (civilCityEnabled) calcResult = applyCivilCityOverride(calcResult, window._manualCivilCityKm ?? null, baseRate);
    const canEditCity = civilPool !== null && civilPool > 0 && isRegistryDeveloper();

    totalFuelRounded = Math.round(calcResult.totalFuel);

    if (fuelSummaryLine) {
        fuelSummaryLine.style.display = 'none';
        if (isMilesCar) {
            let convertedKm = totalKm * vehicleMileKm(car);
            fuelSummaryLine.innerHTML = `
                <span>Всього пройдено: <strong id="sum-km">${totalKm}</strong> mil / <strong>${fmt(convertedKm, 1).replace('.', ',')}</strong> км</span>
                <span>Витрачено <strong id="sum-fuel-copy">${calcResult.totalFuel.toFixed(2)}</strong> л &approx; <strong id="sum-fuel-round-copy">${totalFuelRounded}</strong> л</span>
            `;
        } else {
            fuelSummaryLine.innerHTML = `
                <span>Всього пройдено: <strong id="sum-km">${totalKm}</strong> км</span>
                <span>Витрачено <strong id="sum-fuel-copy">${fmt(calcResult.totalFuel, 2)}</strong> л &approx; <strong id="sum-fuel-round-copy">${totalFuelRounded}</strong> л</span>
            `;
        }
    }

    const baseLineEl = document.querySelector('.fuel-base-line');
    const subLineEl = document.querySelector('.fuel-sub-line');

    if (baseLineEl) {
        if (markupPercent > 0 && !hmmwvResult) {
            baseLineEl.innerHTML = `<span>Витрата палива базова : <span id="base-val-text">${fmt(baseConsumption, 1)}</span> л + <span class="markup-percent-text">${markupPercent}</span>% = <strong id="adjusted-base-text">${fmt(baseRate, 1).replace('.', ',')}</strong> л</span>`;
        } else {
            baseLineEl.innerHTML = `<span>Витрата палива базова : <span id="base-val-text">${fmt(baseConsumption, 1)}</span> л</span>`;
        }
    }

    if (subLineEl) {
        subLineEl.innerHTML = `<span id="markup-desc-text">${hmmwvResult ? '' : descriptionText}</span>`;
    }
    if (typeof renderRouteTrailerSummary === 'function') {
        renderRouteTrailerSummary(rows, truckActive && !getTowedVehicleCategory(car));
    }

    const formulasContainer = document.getElementById('formulas-group-container');
    const inlineTotal = document.querySelector('.total-group-inline');
    if (inlineTotal) inlineTotal.style.display = 'none';
    const slashSeparator = document.querySelector('.slash-separator');
    if (slashSeparator) slashSeparator.style.display = 'none';
    if (formulasContainer && !hmmwvResult) {
        formulasContainer.innerHTML = calcResult.calculatedResults.filter(item => item.km !== 0 || (canEditCity && item.type === 'city')).map(item => {
            if (item.type === 'work') {
                return `
                    <div class="calc-row">
                        <span class="c-label">${item.label}</span>
                        <span class="c-val-full" style="grid-column: 2 / span 5; text-align: left; font-weight: bold; padding-left: 0;">${fmt(item.resVal, 1)} т-км</span>
                    </div>
                `;
            } else if (item.type === 'cargoTransport') {
                return `
                    <div class="calc-row">
                        <span class="c-label">${item.label}</span>
                        <span class="c-km">${fmtKm(item.km, isMilesCar)}</span>
                        <span class="c-rate">* 0.9 / 100</span>
                        <span class="c-mod"></span>
                        <span class="c-eq">=</span>
                        <span class="c-val">${fmt(item.resVal, 2)} л</span>
                    </div>
                `;
            } else if (item.type === 'adblue') {
                return `
                    <div class="calc-row" data-summary-type="adblue">
                        <span class="c-label">${item.label}</span>
                        <span class="c-km">${fmtKm(item.km, isMilesCar)}</span>
                        <span class="c-rate">* ${String(adBlueRate).replace('.', ',')}</span>
                        <span class="c-mod"></span>
                        <span class="c-eq">=</span>
                        <span class="c-val">${Math.round(item.resVal)} л</span>
                    </div>
                `;
            } else {
                return `
                    <div class="calc-row">
                        <span class="c-label">${item.label}</span>
                        <span class="c-km">${canEditCity && item.type === 'city' ? `<input type="number" min="0" max="${civilPool}" step="0.1" value="${fmt(item.km, 1)}" aria-label="Пробіг містом, км" title="Вкажіть пробіг містом; порожнє поле повертає автоматичний розрахунок" style="width: 6ch; text-align: center; font: inherit;" onchange="updateManualCivilCity(this)">` : (isMilesCar ? '(' : '') + fmtKm(item.km, isMilesCar)}</span>
                        <span class="c-rate">${isMilesCar ? '× ' + String(vehicleMileKm(car)).replace('.', ',') + ') ' : ''}* <span class="current-base-rate">${fmt(baseRate, 1).replace('.', ',')}</span> / 100</span>
                        <span class="c-mod">${item.textOp}</span>
                        <span class="c-eq">=</span>
                        <span class="c-val">${fmt(item.resVal, 2)} л</span>
                    </div>
                `;
            }
        }).join('');
    }

    document.querySelectorAll('#sum-fuel, #sum-fuel-copy').forEach(el => {
        el.textContent = fmt(calcResult.totalFuel, 2);
    });
    document.querySelectorAll('#sum-fuel-round, #sum-fuel-round-copy').forEach(el => {
        el.textContent = totalFuelRounded;
    });

    let fuelStart = evaluateExpression(document.getElementById('fuel-start')?.value);
    let fuelReceived = evaluateExpression(document.getElementById('fuel-received')?.value);
    const fuelDigits = 0;
    const fuelSpent = totalFuelRounded;
    const fuelLeft = fmt(fuelReceived + fuelStart - fuelSpent, fuelDigits);
    if (dailyResult && (renderRestoredDays || !isRestoringState)) {
        window.renderDailyRoutes(dailyResult, fuelLeft);
    }

    const fuelSpentEl = document.getElementById('fuel-spent');
    if (fuelSpentEl) fuelSpentEl.textContent = fmt(fuelSpent, fuelDigits);

    const fuelLeftEl = document.getElementById('fuel-left');
    if (fuelLeftEl) fuelLeftEl.textContent = fuelLeft;

    if (formulasContainer) {
        const number = value => new Intl.NumberFormat('uk-UA', {maximumFractionDigits: 3, useGrouping: false}).format(value);
        const refills = (document.getElementById('fuel-received')?.value || '').split('+').map(v => v.trim());
        const refillText = refills.length > 1 && refills.every(v => /^\d+(?:[.,]\d+)?$/.test(v))
            ? refills.map(v => v.replace('.', ',')).join(' + ') : number(fuelReceived);
        const summaryRow = (label, value, result = '') =>
            `<div class="calc-row" style="grid-template-columns: 165px 230px 80px"><span class="c-label">${label}:</span><span style="white-space:normal;overflow-wrap:anywhere">${value}</span><span class="c-val">${result}</span></div>`;
        let fuelTotal = calcResult.calculatedResults.filter(item => !['work', 'adblue'].includes(item.type) && item.resVal !== 0).map(item => number(Number(item.resVal.toFixed(2)))).join(' + ');
        if (hmmwvResult) {
            const {highwayMiles, bzMiles, highwayFuel, bzFuel} = hmmwvResult;
            const distance = (miles, modifier, fuel) =>
                `${armoredKm ? '' : '('}${number(miles)}${armoredKm ? '' : ' × ' + String(vehicleMileKm(car)).replace('.', ',') + ')'} × ${number(baseConsumption)} / 100 ${modifier} = ${number(fuel)} л`;
            const bzInput='<input type="text" inputmode="decimal" id="gyurza-bz-km" min="0" max="'+totalKm+'" step="0.1" value="'+bzMiles+'" aria-label="Пробіг БЗ, '+(isMilesCar?'mil':'км')+'" oninput="updateGyurzaBzDistance(this)" onchange="updateGyurzaBzDistance(this,true)" onkeydown="if(event.keyCode===13){event.preventDefault();this.blur();}" style="width:'+Math.max(3,String(bzMiles).length+1)+'ch;min-width:3ch;box-sizing:content-box;text-align:left;padding:0;margin:0;border:0!important;border-radius:0;outline:none!important;box-shadow:none!important;background:#CFD0CA;color:inherit;font:inherit;line-height:inherit" '+(document.getElementById('fuel-start')?.disabled?'disabled':'')+'>';
            const highwayFormula = group === 'gyurza'
                ? number(highwayMiles) + ' × 19 / 100 = ' + number(highwayFuel) + ' л'
                : distance(highwayMiles, '− 5%', highwayFuel);
            const bzFormula = group === 'gyurza'
                ? ' × 24,6 / 100 = ' + number(bzFuel) + ' л'
                : (isMilesCar ? ' × ' + String(vehicleMileKm(car)).replace('.', ',') + ')' : '') + ' × ' + number(baseConsumption) + ' / 100 + 20% = ' + number(bzFuel) + ' л';
            formulasContainer.innerHTML = (highwayMiles ? summaryRow('Траса', highwayFormula) : '') +
                (totalKm ? summaryRow('БЗ', (isMilesCar && bzMiles && group !== 'gyurza' ? '(' : '') + bzInput + (bzMiles ? bzFormula : '')) : '');
            fuelTotal = [highwayFuel, bzFuel].filter(value => value !== 0).map(number).join(' + ');
        }
        const fuelType = /^АБ|^бензин/i.test(String(car?.fuelType ?? '').trim()) ? 'АБ' : 'ДП';
        formulasContainer.insertAdjacentHTML('afterbegin',
            summaryRow('Всього пройдено', `${number(totalKm)} ${isMilesCar ? 'mil / ' + fmt(totalKm * vehicleMileKm(car), 1).replace('.', ',') + ' км' : 'км'}`));
        const totalRow = summaryRow('Всього', `${fuelTotal ? fuelTotal + ' = ' : ''}${number(calcResult.totalFuel)} л ≈`, `${totalFuelRounded} л`);
        const adBlueSummaryRow = formulasContainer.querySelector('[data-summary-type="adblue"]');
        if (adBlueSummaryRow) adBlueSummaryRow.insertAdjacentHTML('beforebegin', totalRow);
        else formulasContainer.insertAdjacentHTML('beforeend', totalRow);
        formulasContainer.insertAdjacentHTML('beforeend',
            summaryRow(`Залишок ${fuelType}`, `${number(fuelStart)} + ${refillText} − ${fuelSpent} =`, `${fuelLeft} л`));
    }

    if (car && car.hasAdBlue) {
        const readLitres = id => {
            const el = document.getElementById(id);
            if (!el || !el.value.trim()) return 0;
            const litres = Math.round(evaluateExpression(el.value));
            if (el !== document.activeElement) {
                if (el.dataset.carryValue === el.value) el.dataset.carryValue = String(litres);
                el.value = String(litres);
            }
            return litres;
        };
        const opening = readLitres('adblue-start');
        const received = readLitres('adblue-received');
        const result = calcResult.calculatedResults.find(item => item.type === 'adblue');
        const spent = Math.round(result?.resVal || 0);
        const usedEl = document.getElementById('adblue-spent');
        const leftEl = document.getElementById('adblue-left');
        if (usedEl) usedEl.textContent = String(spent);
        if (leftEl) leftEl.textContent = String(opening + received - spent);
    }
    if (typeof refreshDriverRouteView === 'function') refreshDriverRouteView(car);
}

document.addEventListener('click', function(e) {
    const tr = e.target.closest('#routes-tbody tr');
    if (tr && !tr.dataset.dailyDecoration) {
        lastActiveRow = tr;
    }
});

document.addEventListener('input', function(e) {
    if (e.target.closest('#routes-tbody') || 
        e.target.id === 'fuel-start' || 
        e.target.id === 'fuel-received' || 
        e.target.id === 'adblue-start' || 
        e.target.id === 'adblue-received' || 
        e.target.id === 'odo-1') {
        updateRouteTotals();
    }
});

document.addEventListener('change', function(e) {
    const el = e.target;
    if (!el.matches?.('#adblue-start,#adblue-received,.report-cell-input[data-field="prevAdBlue"],.report-cell-input[data-field="refuelAdBlue"],.report-cell-input[data-field="leftAdBlue"]') || !el.value.trim()) return;
    el.value = String(Math.round(evaluateExpression(el.value)));
    if (el.id === 'adblue-start' || el.id === 'adblue-received') updateRouteTotals();
}, true);
