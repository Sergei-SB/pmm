// ==========================================
// ФІНАЛЬНИЙ РОБОЧИЙ КОД app2.js 
// (СТАРТ З 01.10-10.10, АВТОМАТИЧНА ГЕНЕРАЦІЯ ПЕРІОДІВ ТА ПЕРЕНОС ЗАЛИШКІВ)
// ==========================================
// Версія: оригінал + одна безпечна правка — обгортка навколо
// loadCarDataForActivePeriod, яка гарантовано повертає isRestoringState у false
// (інакше після будь-якої помилки авто-збереження мовчки вимикається).
// Логіка розрахунків і формул не змінена.
// ==========================================

let activeCarPeriod = getDefaultPeriodByCurrentDate();
let isRestoringState = false;
let loadedCarRouteKey = null;
const openingOverrideFields = {
    fuelStart: {input: 'fuel-start', button: 'opening-fuel-edit', label: 'Редагувати початковий залишок пального'},
    odo1: {input: 'odo-1', button: 'opening-odo-edit', label: 'Редагувати початковий одометр'}
};
let openingOverrideEdit = null;

function isOpeningOverrideDeveloper() {
    return (window.getCurrentAppRole?.() ?? window.currentRole ?? 'user') === 'developer';
}

function validOpeningOverride(value) {
    const text = String(value ?? '').trim();
    return /^\d+(?:[.,]\d+)?$/.test(text) && Number.isFinite(Number(text.replace(',', '.'))) &&
        Number(text.replace(',', '.')) <= Number.MAX_SAFE_INTEGER;
}

function refreshOpeningOverrideControls() {
    const developer = isOpeningOverrideDeveloper();
    for (const [field, spec] of Object.entries(openingOverrideFields)) {
        const input = document.getElementById(spec.input), button = document.getElementById(spec.button);
        if (!input || !button) continue;
        const editing = developer && openingOverrideEdit?.field === field && openingOverrideEdit.key === loadedCarRouteKey;
        const manual = developer && input.dataset.manualOpening === 'true';
        const ready = Boolean(loadedCarRouteKey && typeof currentCarId !== 'undefined' && currentCarId &&
            isLoadedCarRoute(currentCarId, activeCarPeriod) && !isRestoringState);
        button.hidden = !developer;
        button.disabled = !ready || input.disabled;
        button.setAttribute('aria-pressed', String(Boolean(editing)));
        button.classList.toggle('opening-override-saved', manual);
        button.title = spec.label + (manual ? ' (збережено вручну)' : '');
        input.classList.toggle('opening-override-highlight', Boolean(editing || manual));
        input.closest('td')?.classList.toggle('opening-override-highlight', Boolean(editing || manual));
        if (developer) input.readOnly = !editing;
    }
}

function finishOpeningOverride(cancel = false, save = true) {
    const edit = openingOverrideEdit;
    if (!edit) return;
    openingOverrideEdit = null;
    const spec = openingOverrideFields[edit.field], input = document.getElementById(spec.input);
    if (!input || !isOpeningOverrideDeveloper() || edit.key !== loadedCarRouteKey) {
        refreshOpeningOverrideControls(); return;
    }
    const invalid = !validOpeningOverride(input.value);
    const changed = !cancel && !invalid && edit.dirty;
    if (!changed) input.value = edit.original;
    else {
        input.value = input.value.trim();
        input.dataset.manualOpening = 'true';
        delete input.dataset.carryPeriod;
        delete input.dataset.carryValue;
        if (edit.field === 'odo1') {
            const car = typeof carsData !== 'undefined' && carsData.find(c => Number(c.id) === Number(currentCarId));
            if (document.getElementById('odo-2')?.dataset.trailerDistance !== undefined ||
                (car && typeof getTowedVehicleCategory === 'function' && getTowedVehicleCategory(car)))
                input.dataset.trailerBaseEdited = 'true';
        }
    }
    input.removeAttribute('aria-invalid');
    refreshOpeningOverrideControls();
    if (!cancel && invalid && edit.dirty) {
        const button = document.getElementById(spec.button);
        button.title = 'Некоректне значення: введіть невід’ємне число. Попереднє значення збережено.';
        button.setAttribute('aria-label', button.title);
    }
    if (typeof updateRouteTotals === 'function') updateRouteTotals();
    if (changed && save) saveCarRoutesForPeriod(activeCarPeriod, currentCarId, true);
}

function beginOpeningOverride(field) {
    const spec = openingOverrideFields[field];
    if (!spec || !isOpeningOverrideDeveloper() || isRestoringState || !loadedCarRouteKey ||
        typeof currentCarId === 'undefined' || !isLoadedCarRoute(currentCarId, activeCarPeriod)) return;
    if (openingOverrideEdit) finishOpeningOverride();
    const input = document.getElementById(spec.input);
    if (!input || input.disabled) return;
    openingOverrideEdit = {field, key: loadedCarRouteKey, original: input.value, dirty: false};
    document.getElementById(spec.button).setAttribute('aria-label', spec.label);
    refreshOpeningOverrideControls();
    input.focus(); input.select();
}

function initOpeningOverrideControls() {
    for (const [field, spec] of Object.entries(openingOverrideFields)) {
        const input = document.getElementById(spec.input), button = document.getElementById(spec.button);
        if (!input || !button) continue;
        button.addEventListener('click', () => beginOpeningOverride(field));
        input.addEventListener('input', event => {
            if (openingOverrideEdit?.field !== field || !isOpeningOverrideDeveloper()) return;
            // A partly typed number must never enter the autosave or carry path.
            event.stopImmediatePropagation();
            openingOverrideEdit.dirty = true;
            if (validOpeningOverride(input.value)) {
                input.removeAttribute('aria-invalid');
                if (typeof updateRouteTotals === 'function') updateRouteTotals();
            } else input.setAttribute('aria-invalid', 'true');
        });
        input.addEventListener('blur', () => {
            if (openingOverrideEdit?.field === field) finishOpeningOverride();
        });
        input.addEventListener('keydown', event => {
            if (openingOverrideEdit?.field !== field || !['Enter','Escape'].includes(event.key)) return;
            event.preventDefault();
            if (event.key === 'Escape') finishOpeningOverride(true);
            input.blur();
        });
    }
    refreshOpeningOverrideControls();
}

function getDefaultPeriodByCurrentDate() {
    const now = new Date();
    const day = now.getDate();
    const month = now.getMonth() + 1;
    const year = now.getFullYear();

    if (year < 2026 || (year === 2026 && month < 10)) {
        return "01.10-10.10";
    }

    const mm = String(month).padStart(2, '0');
    const lastDayOfMonth = new Date(year, month, 0).getDate();

    if (day <= 10) {
        return `01.${mm}-10.${mm}`;
    } else if (day <= 20) {
        return `11.${mm}-20.${mm}`;
    } else {
        return `21.${mm}-${lastDayOfMonth}.${mm}`;
    }
}

function getNextTenDayPeriod(periodStr, yearHint = 2026) {
    if (!periodStr) return "01.10-10.10";
    const startPart = periodStr.split('-')[0].trim();
    const parts = startPart.split('.');
    const day = parseInt(parts[0], 10);
    let month = parseInt(parts[1], 10);
    let year = parts[2] ? parseInt(parts[2], 10) : yearHint;

    const mm = String(month).padStart(2, '0');

    if (day === 1) {
        return `11.${mm}-20.${mm}`;
    } else if (day === 11) {
        const lastDay = new Date(year, month, 0).getDate();
        return `21.${mm}-${lastDay}.${mm}`;
    } else {
        month += 1;
        if (month > 12) {
            month = 1;
            year += 1;
        }
        const nextMm = String(month).padStart(2, '0');
        return `01.${nextMm}-10.${nextMm}`;
    }
}

function parsePeriodDateVal(periodStr) {
    if (!periodStr) return 0;
    const cleanStr = periodStr.split('-')[0].trim();
    const parts = cleanStr.split('.');
    if (parts.length >= 2) {
        const day = parseInt(parts[0], 10) || 0;
        const month = parseInt(parts[1], 10) || 0;
        const defaultYear = month >= 10 ? 2026 : 2027;
        const year = parts[2] ? parseInt(parts[2], 10) : defaultYear;
        return year * 10000 + month * 100 + day;
    }
    return 0;
}

function isValidPeriodFromOctober(periodStr) {
    if (!periodStr || !periodStr.includes('-')) return false;
    const cleanStr = periodStr.split('-')[0].trim();
    const parts = cleanStr.split('.');
    if (parts.length < 2) return false;
    const month = parseInt(parts[1], 10);
    return month >= 10;
}

function getSortedPeriods() {
    let periods = ["01.10-10.10"];
    const targetCurrent = getDefaultPeriodByCurrentDate();

    let curr = "01.10-10.10";
    let safetyCounter = 0;
    while (parsePeriodDateVal(curr) < parsePeriodDateVal(targetCurrent) && safetyCounter < 36) {
        curr = getNextTenDayPeriod(curr);
        if (!periods.includes(curr)) {
            periods.push(curr);
        }
        safetyCounter++;
    }

    try {
        const stored = localStorage.getItem('app_saved_periods_list');
        if (stored) {
            const customList = JSON.parse(stored);
            if (Array.isArray(customList)) {
                customList.forEach(p => {
                    if (isValidPeriodFromOctober(p) && !periods.includes(p)) {
                        periods.push(p);
                    }
                });
            }
        }
    } catch (e) {}

    periods.sort((a, b) => parsePeriodDateVal(a) - parsePeriodDateVal(b));
    localStorage.setItem('app_saved_periods_list', JSON.stringify(periods));
    return periods;
}

function getPrevPeriodKey(currPeriod) {
    const periods = getSortedPeriods();
    const idx = periods.indexOf((currPeriod || "").trim());
    if (idx > 0) return periods[idx - 1];
    return null;
}

function getRoutesKey(carId, period) {
    if (window.vehicleCardSharing) return window.vehicleCardSharing.storageKey(carId, period);
    return `isolated_car_routes_${period}_${carId}`;
}

function isLoadedCarRoute(carId, period) {
    return loadedCarRouteKey === getRoutesKey(carId, period);
}

function getStrictActivePeriod() {
    const selectEl = document.getElementById('card-period-select') || document.getElementById('car-period-select');
    if (selectEl && selectEl.value) {
        activeCarPeriod = selectEl.value;
    }
    return activeCarPeriod;
}

function isCardSaveRoleAllowed() {
    const r = (typeof currentRole !== 'undefined' && currentRole) ? String(currentRole).toLowerCase().trim() : 'user';
    return (r === 'admin' || r === 'developer' || r === 'dev');
}

function ensureCardSaveChangesButton() {
    const periodBox = document.querySelector('#card-view .card-period-box');
    if (!periodBox) return;

    let saveBtn = document.getElementById('card-save-btn');
    if (!saveBtn) {
        saveBtn = document.createElement('button');
        saveBtn.id = 'card-save-btn';
        saveBtn.type = 'button';
        saveBtn.className = 'action-btn';
        periodBox.appendChild(saveBtn);
    }

    saveBtn.onclick = window.saveActiveCardPeriodData;
    if (!saveBtn.dataset.initializedLabel) {
        saveBtn.innerHTML = '💾 Зберегти зміни';
        saveBtn.dataset.initializedLabel = '1';
    }
    const canSee = isCardSaveRoleAllowed();
    saveBtn.style.cssText = `background-color: #27ae60; color: white; border: none; padding: 6px 14px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; display: ${canSee ? 'inline-flex' : 'none'} !important; align-items: center; gap: 6px; box-shadow: 0 2px 4px rgba(0,0,0,0.15); white-space: nowrap; margin-left: 4px;`;
}

window.initCardPeriodsSelect = function() {
    ensureCardSaveChangesButton();
    const selectEl = document.getElementById('card-period-select') || document.getElementById('car-period-select');
    if (!selectEl) return;

    const periods = getSortedPeriods();
    if (!periods.includes(activeCarPeriod)) {
        activeCarPeriod = periods[0] || "01.10-10.10";
    }

    selectEl.innerHTML = periods.map(p => `<option value="${p}" ${p === activeCarPeriod ? 'selected' : ''}>${p}</option>`).join('');
    selectEl.value = activeCarPeriod;
};

window.onCardPeriodChange = function(val) {
    if (!val) return;
    saveCarRoutesForPeriod(activeCarPeriod);
    activeCarPeriod = val;
    const selectEl = document.getElementById('card-period-select') || document.getElementById('car-period-select');
    if (selectEl) selectEl.value = activeCarPeriod;
    loadCarDataForActivePeriod();
};
window.onCarPeriodChange = window.onCardPeriodChange;

window.navigateCardPeriod = function(direction) {
    saveCarRoutesForPeriod(activeCarPeriod);

    let periods = getSortedPeriods();
    let idx = periods.indexOf(activeCarPeriod);
    if (idx === -1) idx = 0;

    let newIdx = idx + direction;

    if (direction > 0 && newIdx >= periods.length) {
        const nextPeriod = getNextTenDayPeriod(periods[periods.length - 1]);
        if (!periods.includes(nextPeriod)) {
            periods.push(nextPeriod);
            localStorage.setItem('app_saved_periods_list', JSON.stringify(periods));
            initCardPeriodsSelect();
            if (typeof populatePeriodDropdown === 'function') {
                populatePeriodDropdown(nextPeriod);
            }
        }
        newIdx = periods.indexOf(nextPeriod);
    }

    if (newIdx >= 0 && newIdx < periods.length) {
        activeCarPeriod = periods[newIdx];
        const selectEl = document.getElementById('card-period-select') || document.getElementById('car-period-select');
        if (selectEl) selectEl.value = activeCarPeriod;
        loadCarDataForActivePeriod();
    }
};
window.shiftCarPeriod = window.navigateCardPeriod;

window.saveActiveCardPeriodData = function() {
    isRestoringState = false;
    const period = getStrictActivePeriod();
    const targetCarId = (typeof currentCarId !== 'undefined' && currentCarId) ? currentCarId : 1;

    if (typeof updateRouteTotals === 'function') {
        updateRouteTotals();
    }

    saveCarRoutesForPeriod(period, targetCarId, true);
    if (window.vehicleCardSharing?.personalMode?.()) return;

    if (typeof saveCarsModificationsToStorage === 'function') {
        saveCarsModificationsToStorage();
    }

    if (window.vehicleCardSharing?.syncCurrent) return window.vehicleCardSharing.syncCurrent(targetCarId, period);
    const fuelLeft = document.getElementById('fuel-left')?.textContent?.trim() || '0';
    const odoEnd = document.getElementById('odo-2')?.value || document.getElementById('odo-1')?.value || '0';
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(targetCarId));
    const carLabel = car ? `${car.plate} (${car.model})` : `ID #${targetCarId}`;

    const saveBtn = document.getElementById('card-save-btn');
    if (saveBtn) {
        saveBtn.innerHTML = '✅ Збережено!';
        saveBtn.style.backgroundColor = '#1e8449';
        setTimeout(() => {
            saveBtn.innerHTML = '💾 Зберегти зміни';
            saveBtn.style.backgroundColor = '#27ae60';
        }, 1800);
    }

    const msg = `✅ Зміни для авто <b>${carLabel}</b> за період <b>${period}</b> збережено!<br>Залишок палива: <b>${fuelLeft} л</b> | Одометр: <b>${odoEnd}</b>`;
    if (typeof showDevNotification === 'function') {
        showDevNotification(msg, '#27ae60');
    } else {
        let toast = document.getElementById('card-save-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'card-save-toast';
            document.body.appendChild(toast);
        }
        toast.style.cssText = 'position:fixed; bottom:24px; right:24px; background:#27ae60; color:#fff; padding:12px 20px; border-radius:8px; font-size:13px; font-weight:bold; box-shadow:0 6px 20px rgba(0,0,0,0.25); z-index:999999; line-height:1.4;';
        toast.innerHTML = msg;
        setTimeout(() => {
            if (toast.parentElement) toast.remove();
        }, 3000);
    }
};

function hookIntoLoadCarCard() {
    if (typeof window.loadCarCard === 'function' && !window._loadCarCardHooked) {
        window._loadCarCardHooked = true;
        const originalLoadCarCard = window.loadCarCard;
        window.loadCarCard = function(carId) {
            if (!isRestoringState && typeof currentCarId !== 'undefined' && currentCarId && Number(currentCarId) !== Number(carId)) {
                saveCarRoutesForPeriod(activeCarPeriod, currentCarId);
            }
            originalLoadCarCard.apply(this, arguments);
            if (!isRestoringState) {
                loadCarDataForActivePeriod();
            }
        };
    }
}

function getSavedCardRouteRows(rows, daily) {
    if (!Array.isArray(rows)) return [];
    const isBlankStarter = row => {
        if (!row || row.name !== 'Виконання БЗ Харків' || row.time !== '8:30' ||
            row.trailer || String(row.driverOdometer ?? '').trim() ||
            String(row.driverManualTotal ?? '').trim()) return false;
        const inputs = row.inputs;
        if (!Array.isArray(inputs) || ![8, 10].includes(inputs.length)) return false;
        return inputs[0] === row.name && inputs[1] === row.time &&
            inputs.slice(2, 6).every(value => value === '') && inputs[6] === 'о/с' &&
            (inputs.length === 8 || inputs.slice(7, 9).every(value => value === '' || /^0+(?:[.,]0+)?$/.test(value)));
    };

    // Older saves can contain a full set of generated rows even when no trip was entered.
    if (daily && rows.length === 7 && rows.every(row => row && row.routeDay == null && isBlankStarter(row))) {
        return rows.filter(row => row.routeLock);
    }
    if (!daily && rows.length === 1 && rows[0]?.routeDay === 1 && !rows[0].routeLock && isBlankStarter(rows[0])) {
        return [];
    }
    return rows;
}

function restoreSavedRouteDriverState(row, saved) {
    // The saved total in inputs[5] is authoritative for a manually entered row.
    // Older server previews supplied empty placeholders for optional driver
    // fields. Treat those as absent, not as a command to erase the route total.
    const reading = (typeof saved.driverOdometer === 'string' || typeof saved.driverOdometer === 'number')
        ? String(saved.driverOdometer).trim() : '';
    delete row.dataset.driverOdometer;
    delete row.dataset.driverManualTotal;
    if (!reading) return;
    row.dataset.driverOdometer = reading;
    if (typeof saved.driverManualTotal === 'string' || typeof saved.driverManualTotal === 'number') {
        row.dataset.driverManualTotal = String(saved.driverManualTotal);
    }
}

function resolveCardPeriodCarry(previous, current, previousPeriod) {
    if (!previous?.topFields) return current;
    const before = previous.topFields;
    const next = current ? JSON.parse(JSON.stringify(current)) : {topFields: {}, rows: []};
    const top = next.topFields ||= {};
    const number = value => Number(String(value ?? '').replace(',', '.'));
    const equal = (a,b) => a !== '' && a != null && b !== '' && b != null && number(a) === number(b);
    const noActivity = !(next.rows || []).some(row =>
        row.inputs?.slice(2, 6).some(value => evaluateExpression(value) !== 0) ||
        (row.driverOdometer && !equal(row.driverOdometer, before.odo2)) ||
        (row.inputs?.length > 8 && row.inputs.slice(7, 9).some(value => evaluateExpression(value) !== 0)));
    // Repair the old empty-period clone only when all duplicated balances match.
    // An independent receipt or a period with recorded driving is retained.
    const clonedEmptyPeriod = Boolean(current && noActivity && !top.manualOpening?.fuelStart && !top.manualOpening?.odo1 &&
        equal(top.odo1, before.odo2) && equal(top.odo2, before.odo2) &&
        equal(top.fuelStart, before.fuelStart) && equal(top.fuelReceived, before.fuelReceived) &&
        evaluateExpression(before.fuelSpent) !== 0 && evaluateExpression(top.fuelSpent) === 0 &&
        equal(top.savedFuelLeft, evaluateExpression(top.fuelStart) + evaluateExpression(top.fuelReceived)));
    if (clonedEmptyPeriod) {
        top.fuelStart = ''; top.fuelReceived = '';
        if (equal(top.adblueStart, before.adblueStart) && equal(top.adblueReceived, before.adblueReceived)) {
            top.adblueStart = ''; top.adblueReceived = '';
        }
    }
    for (const [opening, closing, source] of [
        ['fuelStart','savedFuelLeft','savedFuelLeft'],
        ['adblueStart','savedAdblueLeft','savedAdblueLeft'],
        ['odo1','odo2','odo2']
    ]) {
        if (top.manualOpening?.[opening] === true) continue;
        const value = before[source];
        if (value === '' || value == null) continue;
        const marker = top.carry?.[opening];
        const automatic = marker?.period === previousPeriod && equal(top[opening], marker.value);
        if (top[opening] === '' || top[opening] == null || automatic || (clonedEmptyPeriod && opening === 'odo1')) {
            top[opening] = value;
            (top.carry ||= {})[opening] = {period: previousPeriod, value};
            if (!current || clonedEmptyPeriod) top[closing] = value;
        }
    }
    if (!current) { top.fuelReceived = ''; top.adblueReceived = ''; top.fuelSpent = '0'; }
    return next;
}

function loadCarDataForActivePeriod() {
    loadedCarRouteKey = null;
    openingOverrideEdit = null;
    if (typeof currentCarId === 'undefined' || !currentCarId) return;
    isRestoringState = true;

    const period = getStrictActivePeriod();
    const dataKey = getRoutesKey(currentCarId, period);
    let periodData = null;

    try {
        const sharing = window.vehicleCardSharing;
        const received = sharing?.read(currentCarId, period);
        const stored = (sharing?.personalMode?.() || sharing?.showingPreview?.()) ? received : localStorage.getItem(dataKey) || received;
        if (stored) periodData = JSON.parse(stored);
    } catch (e) {}

    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(currentCarId));
    const truckActive = (car && typeof isCarTruck === 'function') ? isCarTruck(car) : false;
    const trailerReadings = !window.vehicleCardSharing && getTowedVehicleCategory(car)
        ? getTrailerMileageForPeriod(period, safeCars).get(String(car.id)) : null;

    const tbody = document.getElementById('routes-tbody');
    if (tbody) {
        const savedRows = getSavedCardRouteRows(periodData?.rows, window.isDailyRouteCalculation?.());
        if (savedRows.length > 0) {
            tbody.innerHTML = '';
            savedRows.forEach(rData => {
                if (typeof addRouteRow === 'function') {
                    addRouteRow(rData.name || 'Виконання БЗ Харків', rData.time || '8:30', '', truckActive, rData.routeDay);
                    const lastRow = tbody.lastElementChild;
                    if (lastRow && rData.routeLock?.id && rData.routeLock?.by) {
                        lastRow.dataset.routeLockId = rData.routeLock.id;
                        lastRow.dataset.routeLockBy = rData.routeLock.by;
                    }
                    if (lastRow) restoreSavedRouteDriverState(lastRow, rData);
                    if (lastRow && Array.isArray(rData.inputs)) {
                        const inputs = lastRow.querySelectorAll('input');
                        rData.inputs.forEach((val, idx) => {
                            if (inputs[idx] && !inputs[idx].hasAttribute('readonly')) {
                                inputs[idx].value = val;
                            }
                        });
                    }
                    if (lastRow && rData.trailer) setRouteTrailer(lastRow, rData.trailer);
                }
            });
        } else {
            if (typeof initDefaultRoutes === 'function') {
                initDefaultRoutes(truckActive);
            }
        }
    }

    if (typeof applyRouteRowLocks === 'function') applyRouteRowLocks();
    const prevKey = getPrevPeriodKey(period);
    let prevEndOdo = '';
    let prevLeftFuel = '';
    let prevLeftAdblue = '';
    let previousSnapshot = null;

    if (prevKey) {
        try {
            const sharing = window.vehicleCardSharing;
            const sharedPrevious = sharing?.previous(currentCarId, prevKey);
            const prevStored = sharedPrevious || localStorage.getItem(getRoutesKey(currentCarId, prevKey));
            if (prevStored) {
                const prevData = JSON.parse(prevStored);
                if (prevData && prevData.topFields) {
                    previousSnapshot = prevData;
                    if (prevData.topFields.odo2 !== undefined && prevData.topFields.odo2 !== '') {
                        prevEndOdo = prevData.topFields.odo2;
                    }
                    if (prevData.topFields.savedFuelLeft !== undefined && prevData.topFields.savedFuelLeft !== '') {
                        prevLeftFuel = prevData.topFields.savedFuelLeft;
                    }
                    if (prevData.topFields.savedAdblueLeft !== undefined && prevData.topFields.savedAdblueLeft !== '') {
                        prevLeftAdblue = prevData.topFields.savedAdblueLeft;
                    }
                }
            }
        } catch (e) {}

        try {
            const repStored = window.vehicleCardSharing ? null : localStorage.getItem('report_data_' + prevKey);
            if (repStored) {
                const repData = JSON.parse(repStored);
                if (repData && repData[currentCarId]) {
                    if (repData[currentCarId].leftFuel !== undefined && repData[currentCarId].leftFuel !== '') {
                        prevLeftFuel = repData[currentCarId].leftFuel;
                    }
                    if (repData[currentCarId].odo !== undefined && repData[currentCarId].odo !== '') {
                        prevEndOdo = repData[currentCarId].odo;
                    }
                    if (repData[currentCarId].leftAdBlue !== undefined && repData[currentCarId].leftAdBlue !== '') {
                        prevLeftAdblue = repData[currentCarId].leftAdBlue;
                    }
                }
            }
        } catch (e) {}
    }

    periodData = resolveCardPeriodCarry(previousSnapshot, periodData, prevKey);
    window._armoredBzManual = periodData?.topFields?.armoredBzManual === true;
    window._armoredBzDistance = window._armoredBzManual ? (periodData?.topFields?.armoredBzDistance ?? null) : null;
    window._gyurzaBzManual = periodData?.topFields?.gyurzaBzManual === true;
    window._gyurzaBzKm = window._gyurzaBzManual ? (periodData?.topFields?.gyurzaBzKm ?? null) : null;
    for (const [field, id] of [['fuelStart','fuel-start'],['adblueStart','adblue-start'],['odo1','odo-1']]) {
        const element = document.getElementById(id);
        if (!element) continue;
        const marker = periodData?.topFields?.carry?.[field];
        if (marker) { element.dataset.carryPeriod = marker.period; element.dataset.carryValue = String(marker.value); }
        else { delete element.dataset.carryPeriod; delete element.dataset.carryValue; }
        if (periodData?.topFields?.manualOpening?.[field] === true) element.dataset.manualOpening = 'true';
        else delete element.dataset.manualOpening;
    }
    const odo1El = document.getElementById('odo-1');
    if (odo1El) {
        delete odo1El.dataset.trailerBaseEdited;
        if (trailerReadings) {
            odo1El.value = trailerReadings.prevOdo;
        } else if (periodData && periodData.topFields && periodData.topFields.odo1 !== undefined && periodData.topFields.odo1 !== '') {
            odo1El.value = periodData.topFields.odo1;
        } else if (prevEndOdo !== '') {
            odo1El.value = prevEndOdo;
        } else {
            odo1El.value = '';
        }
    }

    const fuelStartEl = document.getElementById('fuel-start');
    if (fuelStartEl) {
        if (periodData && periodData.topFields && periodData.topFields.fuelStart !== undefined && periodData.topFields.fuelStart !== '') {
            fuelStartEl.value = periodData.topFields.fuelStart;
        } else if (prevLeftFuel !== '') {
            fuelStartEl.value = prevLeftFuel;
        } else {
            fuelStartEl.value = '';
        }
    }

    const fuelRecEl = document.getElementById('fuel-received');
    if (fuelRecEl) {
        fuelRecEl.value = (periodData && periodData.topFields) ? (periodData.topFields.fuelReceived || '') : '';
    }

    const adBlueStartEl = document.getElementById('adblue-start');
    if (adBlueStartEl) {
        if (periodData && periodData.topFields && periodData.topFields.adblueStart !== undefined && periodData.topFields.adblueStart !== '') {
            adBlueStartEl.value = periodData.topFields.adblueStart;
        } else if (prevLeftAdblue !== '') {
            adBlueStartEl.value = prevLeftAdblue;
        } else {
            adBlueStartEl.value = '';
        }
    }

    const adBlueRecEl = document.getElementById('adblue-received');
    if (adBlueRecEl) {
        adBlueRecEl.value = (periodData && periodData.topFields) ? (periodData.topFields.adblueReceived || '') : '';
    }

    const odo2El = document.getElementById('odo-2');
    if (odo2El) {
        odo2El.readOnly = Boolean(trailerReadings);
        if (trailerReadings) odo2El.dataset.trailerDistance = trailerReadings.distance;
        else delete odo2El.dataset.trailerDistance;
    }

    if (typeof updateRouteTotals === 'function') {
        updateRouteTotals(true);
    }

    if (!trailerReadings && odo2El && !odo2El.value && periodData && periodData.topFields && periodData.topFields.odo2) {
        odo2El.value = periodData.topFields.odo2;
    }

    loadedCarRouteKey = dataKey;
    isRestoringState = false;
    refreshOpeningOverrideControls();
}

// Обгортка: гарантує повернення isRestoringState у false навіть при помилці
// (інакше авто-збереження мовчки перестає працювати до перезавантаження).
const _loadCarDataForActivePeriodOriginal = loadCarDataForActivePeriod;
loadCarDataForActivePeriod = function () {
    try {
        return _loadCarDataForActivePeriodOriginal.apply(this, arguments);
    } finally {
        isRestoringState = false;
    }
};

function writeCarRouteSnapshot(dataKey, topFields, rowsData) {
    const snapshot = {topFields: topFields, rows: rowsData};
    function content(value) {
        if (!value || !value.topFields || !Array.isArray(value.rows)) return null;
        const copy = {...value, topFields: {...value.topFields}};
        delete copy.topFields.updatedAt;
        function ordered(item) {
            if (Array.isArray(item)) return item.map(ordered);
            if (!item || typeof item !== 'object') return item;
            const result = Object.create(null);
            Object.keys(item).sort().forEach(key => {result[key] = ordered(item[key]);});
            return result;
        }
        return JSON.stringify(ordered(copy));
    }
    try {
        const previous = JSON.parse(localStorage.getItem(dataKey) || 'null');
        if (previous && content(previous) === content(snapshot)) return false;
    } catch (_) { /* Keep the normal write path for a missing/invalid old record. */ }
    localStorage.setItem(dataKey, JSON.stringify(snapshot));
    return true;
}

function saveCarRoutesForPeriod(periodToSave, carIdToSave, isManualSave = false) {
    if (isRestoringState) return;
    if (openingOverrideEdit) return; // finishOpeningOverride commits the complete number, not its intermediate text.
    const targetCarId = carIdToSave || (typeof currentCarId !== 'undefined' ? currentCarId : null);
    if (!targetCarId) return;

    const period = periodToSave || getStrictActivePeriod();
    if (!period || !isLoadedCarRoute(targetCarId, period)) return;
    const sharing = window.vehicleCardSharing;
    if (typeof isAwaitingRouteProtection === 'function' && isAwaitingRouteProtection()) return;

    if (typeof updateRouteTotals === 'function') {
        updateRouteTotals();
    }

    const dataKey = getRoutesKey(targetCarId, period);
    const rowsData = [];
    const rows = Array.from(document.querySelectorAll('#routes-tbody tr')).filter(row => !row.dataset?.dailyDecoration);

    rows.forEach(row => {
        const inputs = row.querySelectorAll('input');
        const inputValues = Array.from(inputs).map(inp => inp.value);
        const savedRow = {
            name: inputs[0] ? inputs[0].value : '',
            time: inputs[1] ? inputs[1].value : '8:30',
            inputs: inputValues
        };
        if (row.dataset?.driverOdometer) savedRow.driverOdometer = row.dataset.driverOdometer;
        if (row.dataset?.routeDay) savedRow.routeDay = Number(row.dataset.routeDay);
        if (row.dataset?.driverManualTotal !== undefined) savedRow.driverManualTotal = row.dataset.driverManualTotal;
        if (row.dataset?.routeTrailer) savedRow.trailer = JSON.parse(row.dataset.routeTrailer);
        if (row.dataset?.routeLockId) savedRow.routeLock = { id: row.dataset.routeLockId, by: row.dataset.routeLockBy };
        rowsData.push(savedRow);
    });

    const odo1Val = document.getElementById('odo-1')?.value || '';
    let odo2Val = document.getElementById('odo-2')?.value || '';
    if (!odo2Val && odo1Val) {
        odo2Val = odo1Val;
    }

    const savedFuelLeftVal = document.getElementById('fuel-left')?.textContent?.trim() || '';
    const savedFuelSpentVal = document.getElementById('fuel-spent')?.textContent?.trim() || '';
    const hasAdBlue = typeof carsData !== 'undefined' && Array.isArray(carsData) &&
        carsData.some(car => Number(car.id) === Number(targetCarId) && car.hasAdBlue);
    const savedAdblueLeftVal = hasAdBlue ? (document.getElementById('adblue-left')?.textContent?.trim() || '') : '';

    const topFields = {
        armoredBzDistance: window._armoredBzManual ? (window._armoredBzDistance ?? null) : null,
        armoredBzManual: window._armoredBzManual === true,
        gyurzaBzKm: window._gyurzaBzManual ? (window._gyurzaBzKm ?? null) : null,
        gyurzaBzManual: window._gyurzaBzManual === true,
        fuelStart: document.getElementById('fuel-start')?.value || '',
        fuelReceived: document.getElementById('fuel-received')?.value || '',
        fuelSpent: savedFuelSpentVal,
        odo1: odo1Val,
        odo2: odo2Val,
        savedFuelLeft: savedFuelLeftVal,
        adblueStart: hasAdBlue ? (document.getElementById('adblue-start')?.value || '') : '',
        adblueReceived: hasAdBlue ? (document.getElementById('adblue-received')?.value || '') : '',
        savedAdblueLeft: savedAdblueLeftVal,
        updatedAt: new Date().toISOString()
    };
    for (const [field, id] of [['fuelStart','fuel-start'],['adblueStart','adblue-start'],['odo1','odo-1']]) {
        const element = document.getElementById(id);
        if (isOpeningOverrideDeveloper() && openingOverrideFields[field] && element?.dataset?.manualOpening === 'true') {
            (topFields.manualOpening ||= {})[field] = true;
            continue;
        }
        if (element?.dataset?.carryPeriod && element.value === element.dataset.carryValue) {
            (topFields.carry ||= {})[field] = {period: element.dataset.carryPeriod, value: element.value};
        }
    }

    const isTowed = typeof getTowedVehicleCategory === 'function' &&
        getTowedVehicleCategory(carsData.find(car => Number(car.id) === Number(targetCarId)));
    if (isTowed) {
        const previous = (readTrailerRouteSnapshot(dataKey) ||
            JSON.parse(sharing?.previous(targetCarId, period) || 'null'))?.topFields || {};
        if (document.getElementById('odo-1')?.dataset.trailerBaseEdited) {
            const base = parseTrailerOdometer(odo1Val);
            if (odo1Val.trim() !== '' && base === null) return;
            topFields.trailerOdometerBase = base === null ? '' : String(base);
            topFields.odo1 = topFields.trailerOdometerBase;
        } else {
            topFields.odo1 = previous.odo1 ?? '';
            if (Object.hasOwn(previous, 'trailerOdometerBase')) topFields.trailerOdometerBase = previous.trailerOdometerBase;
        }
    }
    if (sharing?.personalMode?.()) {
        if (isManualSave) sharing.markPersonalEdit?.(targetCarId, period);
        sharing.save(targetCarId, period, {topFields, rows: rowsData});
        return;
    }
    if (sharing?.showingPreview?.()) {
        if (isManualSave) sharing.markPersonalEdit(targetCarId, period);
        sharing.save(targetCarId, period, {topFields, rows: rowsData});
        return;
    }
    writeCarRouteSnapshot(dataKey, topFields, rowsData);
    if (sharing?.canSave(targetCarId, period)) sharing.save(targetCarId, period, {topFields, rows: rowsData});
    if (isTowed) return;

    const periods = getSortedPeriods();
    const curIdx = periods.indexOf(period);
    if (curIdx >= 0 && curIdx + 1 < periods.length) {
        const nextPeriodKey = periods[curIdx + 1];
        const nextStorageKey = getRoutesKey(targetCarId, nextPeriodKey);
        try {
            const nextRaw = localStorage.getItem(nextStorageKey);
            if (nextRaw) {
                const nextObj = JSON.parse(nextRaw);
                if (nextObj && nextObj.topFields) {
                    const next = nextObj.topFields;
                    const hasRoutes = nextObj.rows?.some(row => row.driverOdometer ||
                        row.inputs?.slice(2, 6).some(value => evaluateExpression(value) !== 0));
                    // A later snapshot with activity keeps its own opening and closing.
                    // When it only carries a balance, advance the two readings together.
                    if (hasRoutes) return;
                    function carryBalance(start, end, value) {
                        if (next.manualOpening?.[start] === true) return;
                        const opening = next[start] ?? '';
                        const closing = next[end] ?? '';
                        if (value === '' || (closing !== '' &&
                            (opening === '' || evaluateExpression(opening) !== evaluateExpression(closing)))) return;
                        next[start] = value;
                        next[end] = value;
                    }
                    carryBalance('odo1', 'odo2', odo2Val);
                    if (!evaluateExpression(next.fuelReceived) && !evaluateExpression(next.fuelSpent)) {
                        carryBalance('fuelStart', 'savedFuelLeft', savedFuelLeftVal);
                    }
                    if (!evaluateExpression(next.adblueReceived)) {
                        carryBalance('adblueStart', 'savedAdblueLeft', savedAdblueLeftVal);
                    }
                    const nextValue = JSON.stringify(nextObj);
                    if (nextValue !== nextRaw) localStorage.setItem(nextStorageKey, nextValue);
                }
            }
        } catch (e) {}
    }
}

function manualSaveCarRoutes() {
    saveCarRoutesForPeriod(getStrictActivePeriod());
}

document.addEventListener('input', function(e) {
    if (isRestoringState) return;
    if (e.target.id === 'odo-1' && document.getElementById('odo-2')?.dataset.trailerDistance !== undefined) {
        e.target.dataset.trailerBaseEdited = 'true';
    }
    if (
        e.target.closest('#routes-tbody') ||
        e.target.id === 'fuel-start' ||
        e.target.id === 'fuel-received' ||
        e.target.id === 'adblue-start' ||
        e.target.id === 'adblue-received' ||
        e.target.id === 'odo-1' ||
        e.target.id === 'odo-2'
    ) {
        saveCarRoutesForPeriod(getStrictActivePeriod());
    }
});

document.addEventListener("DOMContentLoaded", () => {
    initOpeningOverrideControls();
    initCardPeriodsSelect();
    hookIntoLoadCarCard();
    setTimeout(() => {
        loadCarDataForActivePeriod();
    }, 150);
});

window.switchView = function(viewName) {
    if (viewName === 'deputy-tech-report' && !canViewDeputyTechReport()) return;

    const viewMapping = {
        'base': 'base-view',
        'card': 'card-view',
        'report': 'report-view',
        'subdivisions': 'subdivisions-view',
        'generators': 'generators-view',
        'aggregates-calc': 'aggregates-calc-view',
        'destroyed': 'destroyed-view',
        'dev-panel': 'dev-panel-view',
        'car-details': 'car-details-view'
    };

    let targetSectionId = viewMapping[viewName] || (viewName + '-view');

    document.querySelectorAll('.view-section').forEach(section => {
        section.classList.remove('active');
        section.style.display = 'none';
    });

    let targetSection = document.getElementById(targetSectionId);
    if (targetSection) {
        targetSection.classList.add('active');
        targetSection.style.display = 'block';
    }

    document.querySelectorAll('.top-nav .nav-btn').forEach(btn => {
        btn.classList.remove('active');
        const onclickAttr = btn.getAttribute('onclick') || '';
        if (onclickAttr.includes(`'${viewName}'`) || onclickAttr.includes(`"${viewName}"`)) {
            btn.classList.add('active');
        }
    });

    const topSearchBox = document.getElementById('top-search-box');
    if (topSearchBox) {
        topSearchBox.style.display = (viewName === 'base') ? 'flex' : 'none';
    }

    if (viewName === 'base' && typeof renderCarsTable === 'function') {
        renderCarsTable();
    } else if (viewName === 'card') {
        initCardPeriodsSelect();
        loadCarDataForActivePeriod();
    } else if (viewName === 'subdivisions' && typeof renderSubdivisionsView === 'function') {
        renderSubdivisionsView();
    } else if (viewName === 'deputy-tech-report') {
        renderDeputyTechReport();
    } else if (viewName === 'generators' && typeof switchEquipmentTab === 'function') {
        switchEquipmentTab('generators');
    } else if (viewName === 'report' && typeof renderReportTable === 'function') {
        renderReportTable();
    } else if (viewName === 'aggregates-calc' && typeof renderAggregatesCalcView === 'function') {
        renderAggregatesCalcView();
    } else if (viewName === 'destroyed' && typeof renderDestroyedEquipmentView === 'function') {
        renderDestroyedEquipmentView();
    } else if (viewName === 'dev-panel' && typeof renderDevPanelView === 'function') {
        renderDevPanelView();
    } else if (viewName === 'dev-panel' && typeof renderDeveloperPanel === 'function') {
        renderDeveloperPanel();
    }
};
