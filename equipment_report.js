// ==========================================
// ЗВІТ ПО ОБЛАДНАННЮ (equipment_report.js)
// ==========================================

let activeEquipmentReportPeriod = "";

function canEditEquipmentReport() {
    const role = typeof window.getCurrentAppRole === 'function' ? window.getCurrentAppRole()
        : (typeof currentRole !== 'undefined' ? currentRole : 'user');
    return role === 'developer' || role === 'dev' || (typeof window.canRoleEdit === 'function'
        ? window.canRoleEdit(role, 'equipment_report') && window.canRoleDo(role, 'eq_report_edit') : role === 'admin');
}

function equipmentReportPeriod() {
    return document.getElementById('eq-report-custom-period')?.value.trim() || activeEquipmentReportPeriod || '01.10-10.10';
}

function equipmentHoursMonth(period, now = new Date()) {
    const match = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?/.exec(String(period || '').trim());
    if (!match || Number(match[2]) < 1 || Number(match[2]) > 12) return null;
    const mm = match[2].padStart(2, '0');
    const today = new Intl.DateTimeFormat('sv-SE', {year:'numeric', month:'2-digit', timeZone:'Europe/Kyiv'}).format(now);
    const currentYear = Number(today.slice(0,4));
    // Legacy reports use DD.MM-DD.MM keys. A month after the current calendar
    // month refers to the preceding year, not a future sheet with the same label.
    let year = match[3] || String(currentYear - (mm > today.slice(5,7) ? 1 : 0));
    if (!match[3] && typeof localStorage !== 'undefined') {
        const end = new Date(Date.UTC(Number(year), Number(mm), 0)).getUTCDate();
        const keys = [...new Set([String(period).trim(), '01.'+mm+'-'+end+'.'+mm])];
        const candidates = new Set();
        const add = (value) => {
            const y = String(value ?? '');
            if (/^\d{4}$/.test(y) && y+'-'+mm <= today) candidates.add(y);
        };
        for (const key of keys) {
            try {
                const raw = localStorage.getItem('equipment_report_data_'+key);
                const report = JSON.parse(raw || '{}');
                for (const row of Object.values(report || {})) {
                    const sheetMonth = String(row?._workSheet?.month || '');
                    if (sheetMonth.slice(5,7) === mm) add(sheetMonth.slice(0,4));
                    for (const n of [1,2,3]) if (row?.['p'+n+'Date']) add(row['p'+n+'DateYear']);
                }
            } catch (_) {}
        }
        // Explicit saved dates take precedence; bogus future years never do.
        if (candidates.size) year = [...candidates].sort().at(-1);
    }
    const month = year+'-'+mm;
    return {month, start: month+'-'+match[1].padStart(2,'0')};
}

function equipmentHoursKey(month, id) {
    return 'equipment_moto_hours_' + month + ':' + id;
}

function readEquipmentMonthlyHours(month, id) {
    if (!month) return null;
    try {
        return JSON.parse(localStorage.getItem(equipmentHoursKey(month, id)));
    } catch (_) {
        return null;
    }
}

function equipmentCalculatedSnapshot(calc) {
    if(!Array.isArray(calc?.rows))return null;
    const number=value=>Number(String(value??'').replace(',','.'));
    let closing=null,spent=0,used=false;
    for(const row of calc.rows){
        if(Object.hasOwn(row,'days')&&!(Number(row.days)>0)&&!(number(row.rec)>0))continue;
        if(row.end==null||String(row.end).trim()==='')continue;
        const end=number(row.end),start=number(row.start),received=number(row.rec);
        if(![end,start,received].every(Number.isFinite)||end<0)return null;
        closing=end;spent+=start+received-end;used=true;
    }
    if(!used)return null;
    const rate=number(calc.customCons);
    const actual=Array.isArray(calc.calculatedDays)?calc.calculatedDays.reduce((sum,day)=>sum+Number(day.hours||0),0):null;
    const hours=actual!==null?Math.round(actual*100)/100:(rate>0?Math.round(Math.max(0,spent)/rate*100)/100:0);
    if(Number.isFinite(calc.monthClosing))closing=calc.monthClosing;
    return {closing,hours};
}

function equipmentHoursDisplay(month,id,fallbackId=id) {
    const monthly=new Map();
    for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        const match=/^equipment_moto_hours_(\d{4}-\d{2}):(.*)$/.exec(key||'');
        if(!match||![id,fallbackId].includes(match[2]))continue;
        try {
            const record=JSON.parse(localStorage.getItem(key));
            if(record?.hours==null)continue;
            const hours=Number(record.hours);if(!Number.isFinite(hours)||hours<0)continue;
            if(!monthly.has(match[1])||match[2]===id)monthly.set(match[1],hours);
        }catch(_){}
    }
    for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        const match=/^aggregate_waybill_calculator:(\d{4}-\d{2}):(.*)$/.exec(key||'');
        if(!match||match[2]!==fallbackId)continue;
        try {const snapshot=equipmentCalculatedSnapshot(JSON.parse(localStorage.getItem(key)));if(snapshot) {const calc=JSON.parse(localStorage.getItem(key));if(Array.isArray(calc.calculatedDays)||!monthly.has(match[1]))monthly.set(match[1],snapshot.hours);}}catch(_){}
    }
    const format=value=>new Intl.NumberFormat('uk-UA',{useGrouping:false,maximumFractionDigits:2}).format(value);
    return format(monthly.get(month)||0)+'/'+format([...monthly.values()].reduce((sum,hours)=>sum+hours,0));
}

function equipmentSerialKey(value) {
    const serial = String(value ?? '').normalize('NFKC').trim().toUpperCase().replace(/\s+/g, '');
    return !serial || /^0+$|^БЕЗНОМЕР/.test(serial) ? '' : serial;
}

function generatorHoursIdentity(item) {
    const serial = equipmentSerialKey(item.serialNumber);
    if (!serial || item.category !== 'Генератор') return item.uniqueId;
    const matches = getGeneratorsList().filter(generator => equipmentSerialKey(generator.serialNumber) === serial);
    return matches.length === 1 ? 'serial:' + serial : item.uniqueId;
}

function saveEquipmentMonthlyHours(input, id, serialNumber = '', period = equipmentReportPeriod()) {
    if (!canEditEquipmentReport()) return;
    const date = equipmentHoursMonth(period);
    if (!date) return;
    const value = input.value.trim().replace(',', '.');
    const previous = readEquipmentMonthlyHours(date.month, id);
    if (value && (!/^\d+(?:\.\d+)?$/.test(value) || !Number.isFinite(Number(value)))) {
        alert('Введіть невід’ємне число мотогодин.');
        input.value = previous?.hours ?? '';
        return;
    }
    const key = equipmentHoursKey(date.month, id);
    try {
        if (value === '' && !id.startsWith('serial:')) localStorage.removeItem(key);
        else localStorage.setItem(key, JSON.stringify({
            hours: value === '' ? null : Number(value), start: previous?.start || date.start,
            ...(serialNumber ? {serialNumber} : {})
        }));
    } catch (_) {
        input.value = previous?.hours ?? '';
        alert('Не вдалося зберегти мотогодини.');
    }
}

function readEquipmentReportData(period) {
    const stored = localStorage.getItem('equipment_report_data_' + period);
    if (stored === null && isFullEquipmentMonth(period)) {
        const month = period.slice(3, 5);
        const end = period.split('-')[1];
        const merged = Object.create(null);
        for (const decade of [`01.${month}-10.${month}`, `11.${month}-20.${month}`, `21.${month}-${end}`]) {
            for (const [id, row] of Object.entries(readEquipmentReportData(decade))) {
                const target = merged[id] ||= Object.create(null);
                for (const [field, value] of Object.entries(row)) {
                    if (value === '' || value == null) continue;
                    if (['prevFuel', 'prevOil', '_autoCarried'].includes(field) && Object.hasOwn(target, field)) continue;
                    target[field] = value;
                }
            }
        }
        return merged;
    }
    const data = JSON.parse(stored || '{}');
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Неправильний формат збереженого звіту');
    return data;
}

function equipmentFullMonth(period, offset = 0) {
    const info = equipmentHoursMonth(period);
    if (!info) return '';
    const [year, month] = info.month.split('-').map(Number);
    const end = new Date(Date.UTC(year, month + offset, 0));
    const mm = String(end.getUTCMonth() + 1).padStart(2, '0');
    return `01.${mm}-${end.getUTCDate()}.${mm}`;
}

function isFullEquipmentMonth(period) {
    return !!period && equipmentFullMonth(period) === period;
}

function equipmentReportEscape(value) {
    return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function formatEquipmentRefuelDates(input, event) {
    if (event.isComposing || event.inputType?.startsWith('delete')) return;
    const value = input.value;
    // Leave legacy formats and edits in the middle of the field intact.
    if (input.selectionEnd !== value.length || !/^(?:\d{2},\d{2}\.\s*)*(?:\d{1,2}(?:,\d{0,2})?|\d*)$/.test(value)) return;
    const digits = value.replace(/\D/g, '');
    input.value = (digits.match(/.{1,4}/g) || []).map(date => {
        if (date.length < 2) return date;
        return date.slice(0, 2) + ',' + date.slice(2) + (date.length === 4 ? '.' : '');
    }).join(' ');
}

function collectEquipmentReportInputs(period, editedInput = null) {
    // Keep rows hidden by subdivision filters or excluded from this period.
    const data = readEquipmentReportData(period);
    document.querySelectorAll('#equipment-report-tbody .eq-rep-input').forEach(input => {
        const id = input.getAttribute('data-id'), field = input.getAttribute('data-field');
        if (!id || !field || data[id]?._periodLocked) return;
        // A hidden or stale report must never replay its numbers during autosave.
        if (field === 'waybillNumber' && (input !== editedInput || input.dataset.period !== period)) return;
        if (!Object.prototype.hasOwnProperty.call(data, id)) data[id] = {};
        if (/^p[123]Date$/.test(field) && data[id][field] !== input.value) {
            data[id][field + 'Year'] = equipmentHoursMonth(period)?.month.slice(0, 4);
            if (input.dataset) input.dataset.year = data[id][field + 'Year'] || '';
        }
        data[id][field] = input.value;
    });
    return data;
}

function isKesReportEquipment(item) {
    return item?.kesOnly === true || [item?.subdivision, item?.locationSubdivision, item?.inventoryLocation, item?.sub]
        .some(value => String(value ?? '').trim().toUpperCase() === 'КЕС');
}

function getEquipmentReportItems(period, includeExcluded = false) {
    const data = readEquipmentReportData(period);
    const items = getAllEquipmentItemsUnified().map(item => ({...item, ...data[item.uniqueId]?._equipment,
        uniqueId: item.uniqueId,
        service: item.service ?? data[item.uniqueId]?._equipment?.service ?? '',
        subdivision: item.inventoryLocation ?? data[item.uniqueId]?.subdivision ?? data[item.uniqueId]?._equipment?.subdivision ?? item.subdivision ?? '',
        serialNumber: data[item.uniqueId]?._equipment?.serialNumber ?? item.serialNumber ?? item.rawItem?.serialNumber ?? '',
        waybillNumber: data[item.uniqueId]?.waybillNumber ?? ''}));
    for (const [id, row] of Object.entries(data)) {
        if (['Генератор','Webasto','Теплова пушка','Бензопила','Помпа','Бензомолот'].includes(row?._equipment?.category) && !items.some(item => item.uniqueId === id)) {
            items.push({...row._equipment, uniqueId: id, subdivision: row.subdivision ?? row._equipment.subdivision ?? '',
                serialNumber: row.serialNumber ?? row._equipment.serialNumber ?? '', waybillNumber: row.waybillNumber ?? ''});
        }
    }
    const categoryOrder = ['Генератор','Webasto','Теплова пушка','Бензопила','Помпа','Бензомолот'];
    const rank = item => {
        const index = categoryOrder.indexOf(item.category);
        return index < 0 ? categoryOrder.length : index;
    };
    // Stable grouping keeps the existing order and distinct IDs within each category.
    items.sort((a,b) => rank(a) - rank(b));
    return items.filter(item => !isKesReportEquipment(item) && !isKesReportEquipment(data[item.uniqueId]?._equipment) &&
        (includeExcluded || data[item.uniqueId]?._excluded !== true));
}

function normalizeEquipmentGeneratorSearch(value) {
    return String(value ?? '').normalize('NFKC').toLocaleLowerCase('uk-UA').replace(/\s+/g, ' ').trim();
}

function searchEquipmentReportGenerators(period, query = '', category = 'Генератор') {
    const data = readEquipmentReportData(period), needle = normalizeEquipmentGeneratorSearch(query);
    const inventory = getAllEquipmentItemsUnified();
    return getEquipmentReportItems(period, true).filter(item => item.category === category &&
        !/знищ/ui.test(String(item.note || item.rawItem?.note || ''))).map(item => {
        const source = inventory.find(row => row.uniqueId === item.uniqueId);
        return {...item, fromInventory: !!source, sourceModel: source?.model || '',
            serialNumber: item.serialNumber ?? '',
            status: data[item.uniqueId]?._excluded ? 'restore' : 'edit'};
    }).filter(item => !needle || normalizeEquipmentGeneratorSearch(
        [item.model,item.sourceModel,item.serialNumber,item.subdivision].join(' ')).includes(needle))
        .sort((a,b) => String(a.model).localeCompare(String(b.model),'uk',{numeric:true}) ||
            String(a.serialNumber).localeCompare(String(b.serialNumber),'uk',{numeric:true}));
}

function addEquipmentReportGenerator(details, existingId = '', period = equipmentReportPeriod()) {
    if (!canEditEquipmentReport()) return false;
    const data = collectEquipmentReportInputs(period);
    let id = existingId;
    if (id) {
        const item = getEquipmentReportItems(period, true).find(item => item.uniqueId === id);
        if (!item) throw new Error('Обладнання немає в обліку або збереженому звіті');
        const changes = {};
        for (const field of ['model','serialNumber','subdivision','fuelType']) {
            if (details[field] !== undefined) changes[field] = String(details[field]).trim();
        }
        if (changes.model !== undefined && !changes.model) throw new Error('Вкажіть модель обладнання');
        if (changes.fuelType !== undefined && !['ДП','АБ'].includes(changes.fuelType)) throw new Error('Виберіть тип пального');
        data[id] = {...(data[id] || {}), _excluded: false};
        if (Object.keys(changes).length) {
            data[id]._equipment = {category:item.category,model:item.model,serialNumber:item.serialNumber,
                subdivision:item.subdivision,fuelType:item.fuelType,...(data[id]._equipment || {}),...changes};
            if (changes.serialNumber !== undefined) data[id].serialNumber = changes.serialNumber;
            if (changes.subdivision !== undefined) data[id].subdivision = changes.subdivision;
        }
    } else {
        const model = String(details.model || '').trim();
        if (!model) throw new Error('Вкажіть модель обладнання');
        const category = details.category || 'Генератор';
        if (!['Генератор','Webasto','Теплова пушка','Бензопила','Помпа','Бензомолот'].includes(category)) throw new Error('Виберіть категорію обладнання');
        id = 'report_gen_' + (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID() : Date.now() + '_' + Math.random().toString(36).slice(2));
        data[id] = {_excluded: false, serialNumber: String(details.serialNumber || '').trim(),
            _equipment: {category, model, serialNumber: String(details.serialNumber || '').trim(),
                subdivision: String(details.subdivision || '').trim(), fuelType: String(details.fuelType || 'ДП').trim()}};
    }
    localStorage.setItem('equipment_report_data_' + period, JSON.stringify(data));
    return id;
}

function setEquipmentReportGeneratorIncluded(id, included, period = equipmentReportPeriod()) {
    return setEquipmentReportItemIncluded(id, included, period);
}

function setEquipmentReportItemIncluded(id, included, period = equipmentReportPeriod()) {
    if (!canEditEquipmentReport()) return false;
    if (!getEquipmentReportItems(period, true).some(item => item.uniqueId === id)) return false;
    const data = collectEquipmentReportInputs(period);
    if(data[id]?._periodLocked)return false;
    data[id] = {...(data[id] || {}), _excluded: !included};
    // Financial values remain recoverable; the equipment registry is untouched.
    localStorage.setItem('equipment_report_data_' + period, JSON.stringify(data));
    return true;
}

function openEquipmentReportGeneratorDialog() {
    if (!canEditEquipmentReport()) return;
    document.getElementById('equipment-report-generator-dialog')?.remove();
    const period = equipmentReportPeriod(), data = readEquipmentReportData(period);
    let category = 'Генератор';
    const candidates = searchEquipmentReportGenerators(period, '', category);
    const dialog = document.createElement('dialog');
    dialog.id = 'equipment-report-generator-dialog';
    dialog.style.cssText = 'width:min(620px,94vw);max-height:90vh;overflow:auto;border:1px solid #94a3b8;border-radius:10px;padding:24px;color:#263747;font:14px Arial,sans-serif;';
    dialog.innerHTML = `<h2 style="margin-top:0">Додати обладнання у звіт</h2><p>Період: ${equipmentReportEscape(period)}. Кожна нова одиниця додається окремим рядком, навіть з однаковою назвою та серійним номером.</p>
        <form id="equipment-report-generator-form" style="display:grid;gap:12px">
        <label for="eq-generator-category">Категорія</label><select name="category" id="eq-generator-category" style="width:100%;padding:8px"><option>Генератор</option><option>Webasto</option><option>Теплова пушка</option><option>Бензопила</option><option>Помпа</option><option>Бензомолот</option></select>
        <label for="eq-generator-source">Спосіб додавання</label><select name="existingId" id="eq-generator-source" style="width:100%;padding:8px"><option value="">Новий рядок звіту</option>${candidates.map(item => `<option value="${equipmentReportEscape(item.uniqueId)}">${item.status==='restore'?'Повернути':'Редагувати'}: ${equipmentReportEscape(item.model)} · ${equipmentReportEscape(item.serialNumber || 'без серійного номера')} · ${equipmentReportEscape(item.subdivision || 'без підрозділу')}</option>`).join('')}</select>
        <div id="eq-generator-new-fields" style="display:grid;gap:12px"><div id="eq-generator-model-box" style="position:relative"><label for="eq-generator-model">Модель генератора</label><div style="display:flex;gap:6px"><input id="eq-generator-model" name="model" role="combobox" aria-autocomplete="list" aria-controls="eq-generator-suggestions" aria-expanded="false" autocomplete="off" placeholder="Почніть вводити модель або виберіть зі списку…" required style="width:100%;padding:8px;box-sizing:border-box"><button type="button" id="eq-generator-list-btn" aria-label="Показати список генераторів" title="Вибрати генератор з обліку обладнання" style="padding:5px 12px;cursor:pointer">▼</button></div><div id="eq-generator-suggestions" role="listbox" aria-label="Підказки генераторів" hidden style="position:absolute;left:0;right:0;z-index:20;max-height:210px;overflow:auto;background:#fff;border:1px solid #94a3b8;border-radius:5px;box-shadow:0 5px 18px #0002"></div></div>
        <label>Серійний номер<input name="serialNumber" style="width:100%;padding:8px;box-sizing:border-box"></label>
        <label>Підрозділ<input name="subdivision" style="width:100%;padding:8px;box-sizing:border-box"></label>
        <label>Тип пального<select name="fuelType" style="width:100%;padding:8px"><option>ДП</option><option>АБ</option></select></label></div>
        <p id="eq-generator-selection-status" aria-live="polite" style="color:#166534;margin:0;font-size:12px"></p><p id="eq-generator-error" role="status" style="color:#b91c1c;margin:0"></p><div style="display:flex;gap:12px;justify-content:flex-end"><button type="button" id="eq-generator-cancel">Скасувати</button><button type="submit" id="eq-generator-submit" style="background:#27ae60;color:white;border:0;border-radius:5px;padding:10px">Додати у звіт</button></div></form>`;
    dialog.querySelector('label[for="eq-generator-model"]').textContent = 'Модель обладнання';
    dialog.querySelector('#eq-generator-list-btn').setAttribute('aria-label','Показати список обладнання');
    dialog.querySelector('#eq-generator-list-btn').title = 'Вибрати обладнання з обліку';
    dialog.querySelector('#eq-generator-suggestions').setAttribute('aria-label','Підказки обладнання');
    const copyButton = document.createElement('button');
    copyButton.type = 'button'; copyButton.id = 'eq-generator-copy'; copyButton.hidden = true;
    copyButton.textContent = 'Додати ще одну таку одиницю';
    dialog.querySelector('#eq-generator-selection-status').after(copyButton);
    document.body.appendChild(dialog); dialog.showModal();
    const form = dialog.querySelector('form');
    const modelInput = form.elements.model, sourceSelect = form.elements.existingId;
    const suggestions = dialog.querySelector('#eq-generator-suggestions');
    const status = dialog.querySelector('#eq-generator-selection-status');
    let selectedSnapshot = null, matches = [], activeIndex = -1;
    function hideSuggestions() {
        suggestions.hidden = true; modelInput.setAttribute('aria-expanded','false');
        modelInput.removeAttribute('aria-activedescendant'); activeIndex = -1;
    }
    function selectGenerator(id) {
        const item = searchEquipmentReportGenerators(period, '', category).find(row => row.uniqueId === id);
        if (!item) return;
        sourceSelect.value = id;
        selectedSnapshot = {};
        for (const field of ['model','serialNumber','subdivision','fuelType']) {
            const value = String(item[field] ?? '');
            if (field === 'fuelType' && !Array.from(form.elements[field].options).some(option=>option.value===value)) {
                const option = document.createElement('option'); option.value=value; option.textContent=value || 'Не вказано';
                form.elements[field].appendChild(option);
            }
            form.elements[field].value = value; selectedSnapshot[field] = value;
        }
        status.textContent = item.status==='restore'
            ? 'Обладнання буде повернуто до цього звіту зі збереженими цифрами. Або натисніть «Додати ще одну таку одиницю» для нового рядка.'
            : 'Вибрано існуючий рядок для редагування. Для окремої одиниці натисніть «Додати ще одну таку одиницю».';
        copyButton.hidden = false;
        dialog.querySelector('#eq-generator-submit').textContent = item.status==='restore'?'Повернути у звіт':'Зберегти зміни у звіті';
        dialog.querySelector('#eq-generator-error').textContent = '';
        hideSuggestions();
    }
    function showSuggestions(query) {
        const all = searchEquipmentReportGenerators(period,query,category);
        matches = all.slice(0,30); activeIndex = -1; suggestions.replaceChildren();
        for (const [index,item] of matches.entries()) {
            const option = document.createElement('button');
            option.type = 'button'; option.id = 'eq-gen-option-'+index;
            option.setAttribute('role','option'); option.setAttribute('aria-selected','false'); option.tabIndex = -1;
            option.style.cssText = 'display:block;width:100%;padding:10px;text-align:left;border:0;border-bottom:1px solid #e2e8f0;background:#fff;color:#263747;cursor:pointer;font:13px Arial,sans-serif';
            option.textContent = [item.model,item.serialNumber || 'без серійного номера',item.subdivision || 'без підрозділу',item.fromInventory?'Облік обладнання':'Рядок звіту',item.status==='restore'?'Повернути у звіт':'У звіті — редагувати'].join(' · ');
            option.onmousedown = event => event.preventDefault();
            option.onclick = () => selectGenerator(item.uniqueId);
            suggestions.appendChild(option);
        }
        if (!matches.length || all.length > matches.length) {
            const note = document.createElement('div'); note.style.cssText = 'padding:10px;font-size:12px;color:#64748b';
            note.textContent = !matches.length
                ? 'Збігів немає. Можна додати новий рядок або змінити назву вибраного обладнання.'
                : 'Показано перші 30 збігів із '+all.length+'. Уточніть модель, серійний номер або підрозділ.';
            suggestions.appendChild(note);
        }
        suggestions.hidden = false; modelInput.setAttribute('aria-expanded','true');
    }
    dialog.querySelector('#eq-generator-cancel').onclick = () => dialog.remove();
    copyButton.onclick = () => {
        sourceSelect.value = ''; selectedSnapshot = null; copyButton.hidden = true;
        status.textContent = 'Буде додано окрему одиницю обладнання. Існуючий рядок та його цифри залишаться без змін.';
        dialog.querySelector('#eq-generator-submit').textContent = 'Додати у звіт';
        hideSuggestions();
    };
    dialog.querySelector('#eq-generator-category').onchange = event => {
        category = event.target.value;
        sourceSelect.innerHTML = '<option value="">Новий рядок звіту</option>' + searchEquipmentReportGenerators(period, '', category)
            .map(item => `<option value="${equipmentReportEscape(item.uniqueId)}">${item.status==='restore'?'Повернути':'Редагувати'}: ${equipmentReportEscape(item.model)} · ${equipmentReportEscape(item.serialNumber || 'без серійного номера')} · ${equipmentReportEscape(item.subdivision || 'без підрозділу')}</option>`).join('');
        sourceSelect.onchange({target:sourceSelect});
    };
    dialog.querySelector('#eq-generator-source').onchange = event => {
        if (event.target.value) selectGenerator(event.target.value);
        else {
            selectedSnapshot = null;
            copyButton.hidden = true;
            for (const field of ['model','serialNumber','subdivision']) form.elements[field].value = '';
            form.elements.fuelType.value = 'ДП'; status.textContent = '';
            dialog.querySelector('#eq-generator-submit').textContent = 'Додати у звіт';
            hideSuggestions(); modelInput.focus();
        }
    };
    modelInput.oninput = () => {dialog.querySelector('#eq-generator-error').textContent = ''; showSuggestions(modelInput.value);};
    modelInput.onfocus = () => showSuggestions(modelInput.value);
    dialog.querySelector('#eq-generator-list-btn').onclick = () => {modelInput.focus();showSuggestions('');};
    modelInput.onkeydown = event => {
        if (event.key==='Escape'&&!suggestions.hidden) {event.preventDefault();event.stopPropagation();hideSuggestions();return;}
        if (event.key==='ArrowDown'||event.key==='ArrowUp') {
            event.preventDefault();if(suggestions.hidden)showSuggestions(modelInput.value);
            if(!matches.length)return;
            activeIndex = (activeIndex+(event.key==='ArrowDown'?1:-1)+matches.length)%matches.length;
            suggestions.querySelectorAll('[role="option"]').forEach((option,index)=>{
                option.setAttribute('aria-selected',String(index===activeIndex));option.style.background=index===activeIndex?'#e8f8f5':'#fff';
            });
            const option=suggestions.children[activeIndex];modelInput.setAttribute('aria-activedescendant',option.id);option.scrollIntoView({block:'nearest'});
        } else if(event.key==='Enter'&&!suggestions.hidden&&activeIndex>=0) {
            event.preventDefault();selectGenerator(matches[activeIndex].uniqueId);
        }
    };
    form.addEventListener('focusout',event=>{if(!dialog.querySelector('#eq-generator-model-box').contains(event.relatedTarget))hideSuggestions();});
    form.onsubmit = event => {
        event.preventDefault();
        try {
            const values = Object.fromEntries(new FormData(form));
            const changes = selectedSnapshot && values.existingId
                ? Object.fromEntries(['model','serialNumber','subdivision','fuelType'].filter(field=>String(values[field]).trim()!==selectedSnapshot[field]).map(field=>[field,values[field]]))
                : values;
            const id = addEquipmentReportGenerator(changes, values.existingId, period);
            if (!id) return;
            dialog.remove();
            const filter = document.getElementById('equipment-subdivision-filter');
            if (filter) filter.value = 'all';
            for (const fieldId of ['eq-report-model-search','eq-report-serial-search','eq-report-waybill-search','eq-report-service-search']) {
                const input = document.getElementById(fieldId); if (input) input.value = '';
            }
            renderEquipmentReportView();
            const row = Array.from(document.querySelectorAll('#equipment-report-tbody tr')).find(row=>row.querySelector('.eq-rep-input')?.dataset.id===id);
            if(row){row.scrollIntoView({block:'center',behavior:'smooth'});row.querySelector('.eq-rep-input')?.focus({preventScroll:true});}
        } catch (error) {dialog.querySelector('#eq-generator-error').textContent = error.message;}
    };
}

function removeEquipmentReportItem(id) {
    if (!canEditEquipmentReport()) return;
    const period = equipmentReportPeriod();
    const item = getEquipmentReportItems(period).find(item => item.uniqueId === id);
    if (!item) return;
    const dialog = document.createElement('dialog');
    dialog.style.cssText = 'max-width:520px;border:1px solid #94a3b8;border-radius:10px;padding:24px;font:14px Arial,sans-serif;';
    dialog.innerHTML = `<h2>Видалити обладнання зі звіту?</h2><p>${equipmentReportEscape(item.category)} · ${equipmentReportEscape(item.model)} · ${equipmentReportEscape(period)}</p><p>Рядок буде прибрано лише з цього звіту. Основний облік обладнання не зміниться. Значення рядка збережуться для повернення через «Повернути видалене».</p><button id="eq-remove-cancel">Скасувати</button> <button id="eq-remove-confirm">Видалити зі звіту</button>`;
    document.body.appendChild(dialog); dialog.showModal();
    dialog.querySelector('#eq-remove-cancel').onclick = () => dialog.remove();
    dialog.querySelector('#eq-remove-confirm').onclick = () => {setEquipmentReportItemIncluded(id, false, period);dialog.remove();renderEquipmentReportView();};
}

function openEquipmentReportRestoreDialog() {
    if (!canEditEquipmentReport()) return;
    const period = equipmentReportPeriod(), data = readEquipmentReportData(period);
    const excluded = getEquipmentReportItems(period, true).filter(item => data[item.uniqueId]?._excluded === true);
    const dialog = document.createElement('dialog');
    dialog.style.cssText = 'max-width:620px;max-height:80vh;overflow:auto;border:1px solid #94a3b8;border-radius:10px;padding:24px;font:14px Arial,sans-serif;';
    dialog.innerHTML = `<h2>Повернути обладнання у звіт</h2><p>Період: ${equipmentReportEscape(period)}. Попередні значення рядків будуть збережені.</p><div>${excluded.map(item => `<p>${equipmentReportEscape(item.category)} · ${equipmentReportEscape(item.model)} · ${equipmentReportEscape(item.serialNumber)} <button type="button" data-restore-eq-id="${equipmentReportEscape(item.uniqueId)}">Повернути у звіт</button></p>`).join('') || '<p>У цьому звіті немає видалених позицій.</p>'}</div><button type="button" id="eq-restore-close">Закрити</button>`;
    document.body.appendChild(dialog); dialog.showModal();
    dialog.querySelector('#eq-restore-close').onclick = () => dialog.remove();
    dialog.querySelectorAll('[data-restore-eq-id]').forEach(button => {
        button.onclick = () => {
            if (setEquipmentReportItemIncluded(button.getAttribute('data-restore-eq-id'), true, period)) {
                dialog.remove(); renderEquipmentReportView();
            }
        };
    });
}

document.addEventListener("DOMContentLoaded", () => {
    setTimeout(() => {
        initEqReportPeriodDropdown();
        renderEquipmentReportView();
    }, 120);
});

function getSavedEquipmentPeriodsList() {
    let periods = [];
    if (typeof getSavedPeriodsList === 'function') {
        try {
            periods = [...getSavedPeriodsList()];
        } catch(e) {}
    } else if (typeof getSortedPeriods === 'function') {
        try {
            periods = [...getSortedPeriods()];
        } catch(e) {}
    }
    if (!periods || periods.length === 0) {
        periods = ["01.10-10.10"];
    }

    try {
        const stored = localStorage.getItem('app_saved_periods_list');
        if (stored) {
            const list = JSON.parse(stored);
            if (Array.isArray(list)) {
                list.forEach(p => { if (p && !periods.includes(p)) periods.push(p); });
            }
        }
    } catch(e) {}

    try {
        const eqStored = localStorage.getItem('eq_saved_periods_list');
        if (eqStored) {
            const list = JSON.parse(eqStored);
            if (Array.isArray(list)) {
                list.forEach(p => { if (p && !periods.includes(p)) periods.push(p); });
            }
        }
    } catch(e) {}

    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('equipment_report_data_')) {
            const p = key.replace('equipment_report_data_', '');
            if (p && !periods.includes(p)) periods.push(p);
        }
    }
    return [...new Set(periods.map(period => equipmentFullMonth(period)).filter(Boolean))];
}

function initEqReportPeriodDropdown() {
    const select = document.getElementById('eq-report-period-select');
    if (!select) return;
    const periods = getSavedEquipmentPeriodsList();
    
    if (!activeEquipmentReportPeriod) {
        activeEquipmentReportPeriod = (typeof activeReportPeriod !== 'undefined' && activeReportPeriod)
            ? equipmentFullMonth(activeReportPeriod)
            : (periods[periods.length - 1] || equipmentFullMonth('01.10'));
    }

    let html = '';
    periods.forEach(p => {
        html += `<option value="${p}" ${p === activeEquipmentReportPeriod ? 'selected' : ''}>${p}</option>`;
    });
    select.innerHTML = html;
    if (periods.includes(activeEquipmentReportPeriod)) {
        select.value = activeEquipmentReportPeriod;
    }

    const customInput = document.getElementById('eq-report-custom-period');
    if (customInput) {
        customInput.value = activeEquipmentReportPeriod;
    }

    updateEquipmentReportHeaders();
}

function updateEquipmentReportHeaders() {
    const periodInput = document.getElementById('eq-report-custom-period');
    const periodStr = periodInput ? periodInput.value.trim() : (activeEquipmentReportPeriod || "01.10-10.10");
    const hoursMonth = equipmentHoursMonth(periodStr)?.month;
    const hoursHeading = document.getElementById('eq-report-hours-month');
    if (hoursHeading) hoursHeading.textContent = hoursMonth ? hoursMonth.slice(5) + '.' + hoursMonth.slice(0, 4) : '';
    let parts = periodStr.split('-');
    let startDate = parts[0] ? parts[0].trim() : "01.10";
    let endDate = parts[1] ? parts[1].trim() : startDate;

    let monthNum = 10;
    if (startDate.includes('.')) {
        monthNum = parseInt(startDate.split('.')[1], 10) || 10;
    } else if (endDate.includes('.')) {
        monthNum = parseInt(endDate.split('.')[1], 10) || 10;
    }
    const mm = String(monthNum).padStart(2, '0');

    // Кількість днів у місяці (31, 30, 28/29)
    const curYear = Number(hoursMonth?.slice(0,4)) || new Date().getFullYear();
    const daysInMonth = new Date(curYear, monthNum, 0).getDate() || 31;

    const p1Label = `1-10.${mm}`;
    const p2Label = `11-20.${mm}`;
    const p3Label = `21-${daysInMonth}.${mm}`;

    // Розраховуємо початок наступного періоду
    let nextStartDate = "";
    if (isFullEquipmentMonth(periodStr)) {
        nextStartDate = equipmentFullMonth(periodStr, 1).split('-')[0];
    } else if (typeof getNextTenDayPeriod === 'function') {
        const nextP = getNextTenDayPeriod(periodStr);
        if (nextP && nextP.includes('-')) {
            nextStartDate = nextP.split('-')[0].trim();
        }
    }
    if (!nextStartDate) {
        const startDay = parseInt(startDate.split('.')[0], 10) || 1;
        if (startDay === 1) nextStartDate = `11.${mm}`;
        else if (startDay === 11) nextStartDate = `21.${mm}`;
        else {
            const nextM = (monthNum % 12) + 1;
            nextStartDate = `01.${String(nextM).padStart(2, '0')}`;
        }
    }

    document.querySelectorAll('.eq-rep-start').forEach(el => el.textContent = `01.${mm}`);
    document.querySelectorAll('.eq-rep-end').forEach(el => el.textContent = endDate);
    document.querySelectorAll('.eq-rep-next-start').forEach(el => el.textContent = nextStartDate);
    document.querySelectorAll('.eq-rep-p1-label').forEach(el => el.textContent = p1Label);
    document.querySelectorAll('.eq-rep-p2-label').forEach(el => el.textContent = p2Label);
    document.querySelectorAll('.eq-rep-p3-label').forEach(el => el.textContent = p3Label);
}

function getPreviousEquipmentPeriodKey(currentPeriod) {
    if (isFullEquipmentMonth(currentPeriod)) return equipmentFullMonth(currentPeriod, -1);
    if (typeof getPrevPeriodKey === 'function') {
        const p = getPrevPeriodKey(currentPeriod);
        if (p) return p;
    }
    const periods = getSavedEquipmentPeriodsList();
    const cleanCurrent = (currentPeriod || "").trim();
    const idx = periods.indexOf(cleanCurrent);
    if (idx > 0) return periods[idx - 1];

    const parts = cleanCurrent.split('-');
    const startDate = parts[0] ? parts[0].trim() : "";
    if (startDate.includes('.')) {
        const d = parseInt(startDate.split('.')[0], 10);
        const m = parseInt(startDate.split('.')[1], 10);
        const mm = String(m).padStart(2, '0');
        if (d === 11) return `01.${mm}-10.${mm}`;
        if (d === 21) return `11.${mm}-20.${mm}`;
        if (d === 1) {
            const prevM = m === 1 ? 12 : m - 1;
            const prevMm = String(prevM).padStart(2, '0');
            const prevDays = new Date(2024, prevM, 0).getDate();
            return `21.${prevMm}-${prevDays}.${prevMm}`;
        }
    }
    return null;
}

// Keep calendar totals separate from the balance available after the planned interval.
function equipmentWholeCarry(value) {
    if(value==null||String(value).trim()==='')return value;
    const liters=Number(String(value).replace(',','.'));
    return Number.isFinite(liters)?Math.round(liters):value;
}
function equipmentPlanCarry(month,id,entry,plan) {
    if(!month)return equipmentWholeCarry(entry?.nextFuel);
    if(!plan){
        const key='aggregate_waybill_calculator:'+month+':'+id;
        try{
            const local=JSON.parse(localStorage.getItem(key)||'null');
            plan=aggregateSharedRecord(key,local,window.pmmSharedStateSnapshot,JSON.parse(localStorage.getItem('__sync_pending_v1')||'{}'));
        }catch(_){}
    }
    plan=plan||entry?._workSheet?.calculator;
    if(plan?.futureDays?.length && Array.isArray(plan.rows)){
        for(let i=plan.rows.length-1;i>=0;i--){
            const r=plan.rows[i];
            if(!(Number(r.days)>0||Number(r.rec)>0)||!String(r.end??'').trim())continue;
            const balance=Number(String(r.end).replace(',','.'));
            if(Number.isFinite(balance)&&balance>=0)return equipmentWholeCarry(balance);
            break;
        }
    }
    return equipmentWholeCarry(entry?.nextFuel);
}
function propagateNextFuelToNextPeriod(periodStr, reportData) {
    if (!periodStr || !reportData) return;
    let nextPeriodKey = null;
    if (isFullEquipmentMonth(periodStr)) {
        nextPeriodKey = equipmentFullMonth(periodStr, 1);
    } else if (typeof getNextTenDayPeriod === 'function') {
        nextPeriodKey = getNextTenDayPeriod(periodStr);
    }
    if (!nextPeriodKey) {
        const parts = periodStr.split('-');
        const s = parts[0] ? parts[0].trim() : "";
        if (s.includes('.')) {
            const d = parseInt(s.split('.')[0], 10);
            const m = parseInt(s.split('.')[1], 10);
            const mm = String(m).padStart(2, '0');
            if (d === 1) nextPeriodKey = `11.${mm}-20.${mm}`;
            else if (d === 11) {
                const daysInM = new Date(2024, m, 0).getDate();
                nextPeriodKey = `21.${mm}-${daysInM}.${mm}`;
            } else {
                const nextM = (m % 12) + 1;
                const nextMm = String(nextM).padStart(2, '0');
                nextPeriodKey = `01.${nextMm}-10.${nextMm}`;
            }
        }
    }
    if (!nextPeriodKey) return;

    try {
        const nextKey = `equipment_report_data_${nextPeriodKey}`;
        const nextData = readEquipmentReportData(nextPeriodKey);

        let changed = false;
        for (let uid in reportData) {
            if (reportData[uid]?._excluded || nextData[uid]?._periodLocked) continue;
            const nextVal = isFullEquipmentMonth(periodStr) ? equipmentPlanCarry(equipmentHoursMonth(periodStr)?.month,uid,reportData[uid]) : reportData[uid]?.nextFuel;
            if (nextVal !== undefined && nextVal !== null && String(nextVal).trim() !== '') {
                if (!nextData[uid]) {
                    nextData[uid] = { prevFuel: '', prevOil: '', p1Fuel: '', p1Oil: '', p2Fuel: '', p2Oil: '', p3Fuel: '', p3Oil: '', nextFuel: '' };
                }
                nextData[uid].prevFuel = String(nextVal).trim();
                nextData[uid]._autoCarried = true;
                changed = true;
            }
        }
        if (changed) {
            localStorage.setItem(nextKey, JSON.stringify(nextData));
        }
    } catch(e) {}
}

function saveCurrentEquipmentReportSilently() {
    if (!canEditEquipmentReport()) return;
    const periodInput = document.getElementById('eq-report-custom-period');
    const periodStr = periodInput ? periodInput.value.trim() : (activeEquipmentReportPeriod || "01.10-10.10");
    if (!periodStr) return;

    const rows = document.querySelectorAll('#equipment-report-tbody tr');
    if (rows.length === 0) return;

    const storageKey = `equipment_report_data_${periodStr}`;
    const reportData = collectEquipmentReportInputs(periodStr);

    localStorage.setItem(storageKey, JSON.stringify(reportData));
    propagateNextFuelToNextPeriod(periodStr, reportData);
}

function changeEqReportPeriod(val) {
    if (!val) return;
    saveCurrentEquipmentReportSilently();
    activeEquipmentReportPeriod = equipmentFullMonth(val) || val;
    const customInput = document.getElementById('eq-report-custom-period');
    if (customInput) customInput.value = activeEquipmentReportPeriod;
    updateEquipmentReportHeaders();
    renderEquipmentReportView();
    if (typeof applyModeratorReportLock === 'function') {
        applyModeratorReportLock();
    }
}

window.navigateEquipmentReportPeriod = function(direction) {
    saveCurrentEquipmentReportSilently();

    let periods = getSavedEquipmentPeriodsList();
    const selectEl = document.getElementById('eq-report-period-select');
    let current = (selectEl && selectEl.value) ? selectEl.value : activeEquipmentReportPeriod;
    let idx = periods.indexOf(current);
    if (idx === -1) idx = periods.length - 1;

    let newIdx = idx + direction;

    if (direction > 0 && newIdx >= periods.length) {
        let nextPeriod = null;
        nextPeriod = equipmentFullMonth(current || periods.at(-1), 1);
        if (nextPeriod && !periods.includes(nextPeriod)) {
            periods.push(nextPeriod);
            localStorage.setItem('eq_saved_periods_list', JSON.stringify(periods));
        }
        if (nextPeriod) {
            newIdx = periods.indexOf(nextPeriod);
        }
    }

    if (newIdx >= 0 && newIdx < periods.length) {
        activeEquipmentReportPeriod = periods[newIdx];
        const customInput = document.getElementById('eq-report-custom-period');
        if (customInput) customInput.value = activeEquipmentReportPeriod;
        initEqReportPeriodDropdown();
        renderEquipmentReportView();
        if (typeof applyModeratorReportLock === 'function') {
            applyModeratorReportLock();
        }
    }
};

function getAllEquipmentItemsUnified() {
    let allItems = [];
    
    let gens = [];
    try { if (typeof getGeneratorsList === 'function') gens = getGeneratorsList(); } catch(e) {}
    if (!gens || gens.length === 0) gens = window.generatorsData || window.generators || [];

    let webs = [];
    try { if (typeof getWebastoList === 'function') webs = getWebastoList(); } catch(e) {}
    if (!webs || webs.length === 0) webs = window.webastoData || window.webasto || [];

    let heats = [];
    try { if (typeof getHeatersList === 'function') heats = getHeatersList(); } catch(e) {}
    if (!heats || heats.length === 0) heats = window.heatersData || window.heaters || [];

    let chains = [];
    try { if (typeof getChainsawsList === 'function') chains = getChainsawsList(); } catch(e) {}
    if (!chains || chains.length === 0) chains = window.chainsawsData || window.chainsaws || [];

    let pumps = [];
    try { if (typeof getPumpsList === 'function') pumps = getPumpsList(); } catch(e) {}

    let hammers = [];
    try { if (typeof getHammersList === 'function') hammers = getHammersList(); } catch(e) {}
    const sources = [
        { type: 'Генератор', data: gens },
        { type: 'Webasto', data: webs },
        { type: 'Теплова пушка', data: heats },
        { type: 'Бензопила', data: chains },
        { type: 'Помпа', data: pumps },
        { type: 'Бензомолот', data: hammers }
    ];

    sources.forEach(src => {
        if (Array.isArray(src.data)) {
            src.data.forEach((item, index) => {
                if (isKesReportEquipment(item)) return;
                const noteStr = String(item.note || "").toLowerCase();
                if (noteStr.includes('знищ')) return; // Пропускаємо знищені позиції

                const actualSub = [item.locationSubdivision, item.subdivision, item.sub]
                    .map(value => String(value ?? '').trim()).find(value => value && !/^[-–—]+$/.test(value)) || '';
                allItems.push({
                    uniqueId: `${src.type}_${item.id ?? index}`,
                    category: src.type,
                    subdivision: actualSub,
                    inventoryLocation: actualSub,
                    service: item.service ?? '',
                    model: item.model || item.name || `Пристрій #${index + 1}`,
                    fuelType: item.fuelType || item.fuel || 'Бензин', serialNumber: item.serialNumber || ''
                });
            });
        }
    });

    return allItems;
}

function evaluateExpression(expr) {
    if (!expr) return 0;
    if (typeof expr === 'number') return expr;
    let str = String(expr).trim().replace(',', '.');
    if (str === '' || str === '-') return 0;
    try {
        let sanitized = str.replace(/[^0-9+\-*/().]/g, '');
        if (!sanitized) return 0;
        let result = Function('"use strict"; return (' + sanitized + ')')();
        return isNaN(result) ? 0 : Number(result);
    } catch (e) {
        return 0;
    }
}

function parseFluidEntries(val) {
    if (val === undefined || val === null) return {};
    const str = String(val).trim();
    if (!str) return {};

    let result = {};
    const regex = /([0-9.,+\-*/()]+)\s*\(([^)]+)\)/g;
    let match;
    let foundAny = false;

    while ((match = regex.exec(str)) !== null) {
        foundAny = true;
        let qtyExpr = match[1].trim();
        let qty = evaluateExpression(qtyExpr);
        let type = match[2].trim().toLowerCase();
        if (qty > 0) {
            result[type] = (result[type] || 0) + qty;
        }
    }

    if (!foundAny) {
        let qty = evaluateExpression(str);
        if (qty > 0) {
            result[''] = (result[''] || 0) + qty;
        }
    }

    return result;
}

function formatFluidBreakdown(fluidMap) {
    if (!fluidMap) return '0';
    let parts = [];
    let keys = Object.keys(fluidMap).sort();
    
    for (let type of keys) {
        let qty = fluidMap[type];
        if (qty > 0) {
            if (type === '') {
                parts.push(qty.toFixed(1));
            } else {
                parts.push(`${qty.toFixed(1)} (${type})`);
            }
        }
    }
    return parts.length > 0 ? parts.join(', ') : '0';
}

function mergeFluidMaps(targetMap, sourceMap) {
    for (let t in sourceMap) {
        targetMap[t] = (targetMap[t] || 0) + sourceMap[t];
    }
    return targetMap;
}

function equipmentReportNumberedOnly() {
    return localStorage.getItem('equipment_report_numbered_only') === 'true';
}
function toggleEquipmentReportNumberedOnly() {
    saveCurrentEquipmentReportSilently();
    localStorage.setItem('equipment_report_numbered_only', String(!equipmentReportNumberedOnly()));
    renderEquipmentReportView();
}
function updateEquipmentReportNumberedToggle() {
    const button = document.getElementById('eq-report-numbered-toggle');
    if (!button) return;
    const active = equipmentReportNumberedOnly();
    const title = active ? 'Показати також агрегати без № А/Л' : 'Приховати агрегати без № А/Л';
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', title);
    button.title = title;
    button.style.background = active ? '#f1c40f' : 'transparent';
}

function filterEquipmentReportItems(items, subdivision = 'all', model = '', serial = '', waybill = '', category = 'all', numberedOnly = false, fuel = 'all', service = '') {
    const normalize = normalizeEquipmentGeneratorSearch;
    const waybillQuery = normalize(waybill);
    const serviceQuery = normalize(service);
    return items.filter(item => {
        const unit = String(item.subdivision || '').trim();
        return (!numberedOnly || String(item.waybillNumber ?? '').trim() !== '') &&
            (category === 'all' || item.category === category) &&
            (fuel === 'all' || String(item.fuelType ?? '').trim() === fuel) &&
            (subdivision === 'all' || (subdivision === '__unassigned__' ? !unit : unit === subdivision)) &&
            normalize(item.model).includes(normalize(model)) && normalize(item.serialNumber).includes(normalize(serial)) &&
            normalize(item.waybillNumber).includes(waybillQuery) && normalize(item.service).includes(serviceQuery);
    });
}

function changeEquipmentReportFilter(kind, value) {
    // Persist editable cells before replacing the visible rows. Hidden rows remain in storage.
    saveCurrentEquipmentReportSilently();
    if (kind === 'subdivision') {
        const toolbar = document.getElementById('equipment-subdivision-filter');
        if (toolbar) toolbar.value = value;
    }
    renderEquipmentReportView();
}

function renderEquipmentReportView() {
    const tbody = document.getElementById('equipment-report-tbody');
    if (!tbody) return;

    const periodInput = document.getElementById('eq-report-custom-period');
    const periodStr = periodInput ? periodInput.value.trim() : (activeEquipmentReportPeriod || "01.10-10.10");
    updateEquipmentReportHeaders();

    const items = getEquipmentReportItems(periodStr);

    const subFilterEl = document.getElementById('equipment-subdivision-filter');
    const currentSubVal = subFilterEl ? subFilterEl.value : 'all';

    if (subFilterEl) {
        const subs = new Set();
        items.forEach(i => { if (i.subdivision) subs.add(i.subdivision.trim()); });
        let opts = '<option value="all">Усі</option>';
        const hasUnassigned = items.some(item => !String(item.subdivision || '').trim());
        if (hasUnassigned) opts += '<option value="__unassigned__">Без підрозділу</option>';
        subs.forEach(sub => {
            opts += `<option value="${equipmentReportEscape(sub)}">${equipmentReportEscape(sub)}</option>`;
        });
        subFilterEl.innerHTML = opts;
        if (subs.has(currentSubVal) || currentSubVal === 'all' || (hasUnassigned && currentSubVal === '__unassigned__')) {
            subFilterEl.value = currentSubVal;
        }
    }
    const selectedSub = subFilterEl ? subFilterEl.value : 'all';

    const headerSub = document.getElementById('eq-report-subdivision-search');
    if (headerSub && subFilterEl) {headerSub.innerHTML = subFilterEl.innerHTML; headerSub.value = selectedSub;}
    const unitOptions = document.getElementById('eq-report-subdivision-options');
    if (unitOptions) unitOptions.innerHTML = [...new Set([...getAllEquipmentItemsUnified(), ...items]
        .map(item => String(item.subdivision || '').trim()).filter(Boolean))]
        .sort((a,b) => a.localeCompare(b,'uk')).map(unit => `<option value="${equipmentReportEscape(unit)}"></option>`).join('');
    const models = document.getElementById('eq-report-model-options');
    const categoryQuery = document.getElementById('eq-report-category-search')?.value || 'all';
    const modelOptions = [...new Set(filterEquipmentReportItems(items, selectedSub, '', '', '', categoryQuery).map(item => item.model).filter(Boolean))]
        .sort((a,b) => String(a).localeCompare(String(b),'uk',{numeric:true}))
        .map(model => `<option value="${equipmentReportEscape(model)}"></option>`).join('');
    if (models && models.innerHTML !== modelOptions) models.innerHTML = modelOptions;
    const modelQuery = document.getElementById('eq-report-model-search')?.value || '';
    const serialQuery = document.getElementById('eq-report-serial-search')?.value || '';
    const waybillQuery = document.getElementById('eq-report-waybill-search')?.value || '';
    const fuelFilter = document.getElementById('eq-report-fuel-search');
    const selectedFuel = fuelFilter?.value || 'all';
    if (fuelFilter) {
        const fuels = [...new Set(items.map(item => String(item.fuelType ?? '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'uk'));
        fuelFilter.innerHTML = '<option value="all">Усі</option>' + fuels.map(fuel => `<option value="${equipmentReportEscape(fuel)}">${equipmentReportEscape(fuel)}</option>`).join('');
        fuelFilter.value = fuels.includes(selectedFuel) ? selectedFuel : 'all';
    }
    updateEquipmentReportNumberedToggle();
    const serviceQuery = document.getElementById('eq-report-service-search')?.value || '';
    const filteredItems = filterEquipmentReportItems(items, selectedSub, modelQuery, serialQuery, waybillQuery, categoryQuery, equipmentReportNumberedOnly(), fuelFilter?.value || 'all', serviceQuery);
    const resultStatus = document.getElementById('eq-report-search-status');
    if (resultStatus) resultStatus.textContent = `Знайдено: ${filteredItems.length} із ${items.length}` + (filteredItems.length ? '' : '. Змініть або очистьте фільтри.');

    let savedData = {};
    try {
        savedData = readEquipmentReportData(periodStr);
    } catch(e) {}

    // Читаємо дані попереднього періоду для автоматичного перенесення залишку палива
    const prevPeriodKey = getPreviousEquipmentPeriodKey(periodStr);
    let prevPeriodSavedData = {};
    if (prevPeriodKey) {
        try {
            prevPeriodSavedData = readEquipmentReportData(prevPeriodKey);
        } catch(e) {}
    }

    tbody.innerHTML = '';

    filteredItems.forEach((item, idx) => {
        let itemData = savedData[item.uniqueId] || {
            prevFuel: '', prevOil: '',
            p1Fuel: '', p1Oil: '',
            p2Fuel: '', p2Oil: '',
            p3Fuel: '', p3Oil: '',
            nextFuel: ''
        };

        // Перевіряємо залишок з попереднього періоду (nextFuel попереднього стає prevFuel поточного)
        if (!itemData._periodLocked && prevPeriodSavedData && prevPeriodSavedData[item.uniqueId] && !prevPeriodSavedData[item.uniqueId]._excluded) {
            const carriedFuel = isFullEquipmentMonth(periodStr) ? equipmentPlanCarry(equipmentHoursMonth(prevPeriodKey)?.month,item.uniqueId,prevPeriodSavedData[item.uniqueId]) : prevPeriodSavedData[item.uniqueId].nextFuel;
            if (carriedFuel !== undefined && carriedFuel !== null && String(carriedFuel).trim() !== '') {
                if (isFullEquipmentMonth(periodStr) || itemData.prevFuel === '' || itemData.prevFuel === undefined || itemData._autoCarried) {
                    itemData.prevFuel = String(carriedFuel).trim();
                    itemData._autoCarried = true;
                }
            }
        }

        const curRole = (typeof window.getCurrentAppRole === 'function')
            ? window.getCurrentAppRole()
            : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
        const canEditEq = !itemData._periodLocked && ((curRole === 'developer') || (typeof window.canRoleEdit === 'function' ? (window.canRoleEdit(curRole, 'equipment_report') && window.canRoleDo(curRole, 'eq_report_edit')) : (curRole === 'admin')));
        const eqLock = canEditEq ? '' : 'disabled readonly style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px; background-color: #f1f2f6; cursor: not-allowed; color: #2c3e50;" title="Редагування доступне тільки для Адміна та Розробника"';

        const tr = document.createElement('tr');
        const hoursId = generatorHoursIdentity(item);
        const month = equipmentHoursMonth(periodStr)?.month;
        const calculatorHref = month ? '#aggregate-work-sheet?' + new URLSearchParams({id: item.uniqueId, month}) : '';
        const calculatorLink = value => {
            const label = equipmentReportEscape(value ?? '');
            return calculatorHref && label.trim()
                ? `<a style="color:inherit;text-decoration:none" href="${equipmentReportEscape(calculatorHref)}" title="Відкрити калькулятор агрегата" onclick="saveCurrentEquipmentReportSilently()">${label}</a>`
                : label;
        };
        const hoursRecord = readEquipmentMonthlyHours(month, hoursId) ?? readEquipmentMonthlyHours(month, item.uniqueId);
        try {
            const calculated=equipmentCalculatedSnapshot(JSON.parse(localStorage.getItem('aggregate_waybill_calculator:'+month+':'+item.uniqueId)||'null'));
            if(calculated&&!itemData._periodLocked)itemData.nextFuel=String(calculated.closing);
            else if(itemData.nextFuel==null||String(itemData.nextFuel).trim()==='')itemData.nextFuel=String(evaluateExpression(itemData.prevFuel));
        }catch(_){}
        tr.setAttribute('data-fuel-type', (item.fuelType || '').toUpperCase());
        tr.innerHTML = `
            <td style="text-align: center;">${idx + 1}</td>
            <td><span style="background: #e8f8f5; padding: 2px 6px; border-radius: 4px; font-size: 11px; color: #16a085; font-weight: bold;">${equipmentReportEscape(item.category)}</span></td>
            <td class="eq-report-identifier">${equipmentReportEscape(item.subdivision)}</td>
            <td><strong>${calculatorLink(item.model)}</strong></td>
            <td class="eq-report-identifier">${calculatorLink(item.serialNumber)}</td>
            <td style="text-align: center;" class="eq-row-fuel-type">${equipmentReportEscape(item.fuelType)}</td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="prevFuel" value="${itemData.prevFuel || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px; ${itemData._autoCarried ? 'background-color: #f0fdf4;' : ''}" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="prevOil" value="${itemData.prevOil || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input table-cell-input" data-id="${equipmentReportEscape(item.uniqueId)}" data-field="waybillNumber" data-period="${equipmentReportEscape(periodStr)}" aria-label="№ А/Л" value="${equipmentReportEscape(itemData.waybillNumber)}" ${eqLock}></td>
            <td>${equipmentReportEscape(item.service)}</td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="p1Fuel" value="${itemData.p1Fuel || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="p1Oil" value="${itemData.p1Oil || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input eq-refuel-date" inputmode="numeric" oninput="formatEquipmentRefuelDates(this, event)" autocomplete="off" data-id="${equipmentReportEscape(item.uniqueId)}" data-field="p1Date" data-year="${equipmentReportEscape(itemData.p1DateYear)}" aria-label="Дати заправок за 1-й період" value="${equipmentReportEscape(itemData.p1Date)}" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="p2Fuel" value="${itemData.p2Fuel || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="p2Oil" value="${itemData.p2Oil || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input eq-refuel-date" inputmode="numeric" oninput="formatEquipmentRefuelDates(this, event)" autocomplete="off" data-id="${equipmentReportEscape(item.uniqueId)}" data-field="p2Date" data-year="${equipmentReportEscape(itemData.p2DateYear)}" aria-label="Дати заправок за 2-й період" value="${equipmentReportEscape(itemData.p2Date)}" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="p3Fuel" value="${itemData.p3Fuel || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="p3Oil" value="${itemData.p3Oil || ''}" style="width: 100%; text-align: center; border: 1px solid #ccc; padding: 4px;" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input eq-refuel-date" inputmode="numeric" oninput="formatEquipmentRefuelDates(this, event)" autocomplete="off" data-id="${equipmentReportEscape(item.uniqueId)}" data-field="p3Date" data-year="${equipmentReportEscape(itemData.p3DateYear)}" aria-label="Дати заправок за 3-й період" value="${equipmentReportEscape(itemData.p3Date)}" ${eqLock}></td>
            <td><input type="text" class="eq-rep-input" data-id="${item.uniqueId}" data-field="nextFuel" value="${itemData.nextFuel || ''}" style="width: 100%; text-align: center; border: 1px solid #27ae60; background: #f0fdf4; padding: 4px; font-weight: bold; color: #166534;" placeholder="0.0" ${eqLock}></td>
            <td><input type="text" inputmode="decimal" class="eq-rep-input" data-equipment-month-hours aria-label="Мотогодини за місяць" value="${equipmentReportEscape(equipmentHoursDisplay(month,hoursId,item.uniqueId))}" title="Мотогодини за період / за всі періоди" style="width:100%;border:1px solid #ccc;text-align:center;" ${eqLock}></td>
            <td class="eq-report-action"><button type="button" data-remove-eq-id="${equipmentReportEscape(item.uniqueId)}" ${canEditEq?'':'disabled'} style="background:#c0392b;color:white;border:0;border-radius:4px;padding:6px;cursor:pointer">Видалити</button></td>
        `;
        tbody.appendChild(tr);
        const hoursInput = tr.querySelector('[data-equipment-month-hours]');
        if (hoursInput && !itemData._periodLocked) {
            hoursInput.addEventListener('focus',()=>{hoursInput.value=String((readEquipmentMonthlyHours(month,hoursId)??readEquipmentMonthlyHours(month,item.uniqueId))?.hours??'');});
            hoursInput.addEventListener('change',()=>saveEquipmentMonthlyHours(hoursInput,hoursId,item.serialNumber,periodStr));
            hoursInput.addEventListener('blur',()=>{hoursInput.value=equipmentHoursDisplay(month,hoursId,item.uniqueId);});
        }
        tr.querySelector('[data-remove-eq-id]')?.addEventListener('click', () => removeEquipmentReportItem(item.uniqueId));
    });

    const curRole2 = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
    const canEditEq2 = (curRole2 === 'developer') || (typeof window.canRoleEdit === 'function' ? window.canRoleEdit(curRole2, 'equipment_report') : (curRole2 === 'admin'));
    const eqSaveBtn = document.querySelector('button[onclick="saveEquipmentReportData()"]');
    if (eqSaveBtn) eqSaveBtn.style.setProperty('display', canEditEq2 ? 'inline-flex' : 'none', 'important');
    const addGeneratorBtn = document.getElementById('eq-report-add-generator-btn');
    if (addGeneratorBtn) addGeneratorBtn.style.display = canEditEquipmentReport() ? 'inline-block' : 'none';
    const restoreBtn = document.getElementById('eq-report-restore-btn');
    if (restoreBtn) restoreBtn.style.display = canEditEquipmentReport() ? 'inline-block' : 'none';

    updateEquipmentReportTotals();
}

let equipmentSummaryRange = null;

function setEquipmentSummaryRange(form) {
    const from = form.elements.from.value;
    const to = form.elements.to.value;
    if (!from || !to || from > to) {
        form.querySelector('[role="status"]').textContent = 'Вкажіть обидві дати. Дата «До» має бути не раніше дати «Від».';
        return;
    }
    equipmentSummaryRange = {period: equipmentReportPeriod(), from, to};
    updateEquipmentReportTotals();
}

function equipmentDatedAmounts(value, dates, range, parseAmount) {
    const text = String(value ?? '').trim();
    if (!text || text === '-') return {amounts: [], skipped: false};
    const parts = dates.length === 1 ? [text] : text.split(/\+(?![^()]*\))/).map(part => part.trim());
    if (!dates.length || dates.length !== parts.length || parts.some(part => !part)) {
        return {amounts: [], skipped: true};
    }
    return {
        amounts: parts.flatMap((part, i) => dates[i] >= range.from && dates[i] <= range.to ? [parseAmount(part)] : []),
        skipped: false
    };
}

function equipmentSummaryDates(value, year) {
    const text = String(value ?? '').trim();
    const matches = [...text.matchAll(/(\d{1,2})[.,/](\d{1,2})(?:[./](\d{4}))?\.?/g)];
    if (!year || text.replace(/(\d{1,2})[.,/](\d{1,2})(?:[./](\d{4}))?\.?/g, '').replace(/[\s,;]+/g, '')) return [];
    const dates = matches.map(([, day, month, explicitYear]) => {
        const iso = (explicitYear || year) + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0');
        const date = new Date(iso + 'T00:00:00Z');
        return Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso ? iso : null;
    });
    return dates.includes(null) ? [] : dates;
}

function updateEquipmentReportTotals() {
    let table = document.getElementById('equipment-report-table');
    if (!table) return;
    let tfoot = table.querySelector('tfoot');
    if (!tfoot) {
        tfoot = document.createElement('tfoot');
        table.appendChild(tfoot);
    }

    let dpPrevFuel = 0, abPrevFuel = 0;
    let dpP1Fuel = 0, abP1Fuel = 0;
    let dpP2Fuel = 0, abP2Fuel = 0;
    let dpP3Fuel = 0, abP3Fuel = 0;
    let dpNextFuel = 0, abNextFuel = 0;

    let sumPrevOilMap = {};
    let sumP1OilMap = {};
    let sumP2OilMap = {};
    let sumP3OilMap = {};
    const period = equipmentReportPeriod();
    const range = equipmentSummaryRange?.period === period ? equipmentSummaryRange : null;
    const month = equipmentHoursMonth(period)?.month;
    const rangeOil = {};
    let rangeDp = 0, rangeAb = 0, skipped = 0;

    document.querySelectorAll('#equipment-report-tbody tr').forEach(row => {
        const fuelTypeCell = row.querySelector('.eq-row-fuel-type');
        const fType = fuelTypeCell ? fuelTypeCell.textContent.trim().toUpperCase() : '';
        
        const prevF = evaluateExpression(row.querySelector('.eq-rep-input[data-field="prevFuel"]')?.value);
        const p1F = evaluateExpression(row.querySelector('.eq-rep-input[data-field="p1Fuel"]')?.value);
        const p2F = evaluateExpression(row.querySelector('.eq-rep-input[data-field="p2Fuel"]')?.value);
        const p3F = evaluateExpression(row.querySelector('.eq-rep-input[data-field="p3Fuel"]')?.value);
        const nextF = evaluateExpression(row.querySelector('.eq-rep-input[data-field="nextFuel"]')?.value);

        if (fType.includes('ДП')) {
            dpPrevFuel += prevF;
            dpP1Fuel += p1F;
            dpP2Fuel += p2F;
            dpP3Fuel += p3F;
            dpNextFuel += nextF;
        } else {
            abPrevFuel += prevF;
            abP1Fuel += p1F;
            abP2Fuel += p2F;
            abP3Fuel += p3F;
            abNextFuel += nextF;
        }

        mergeFluidMaps(sumPrevOilMap, parseFluidEntries(row.querySelector('.eq-rep-input[data-field="prevOil"]')?.value));
        mergeFluidMaps(sumP1OilMap, parseFluidEntries(row.querySelector('.eq-rep-input[data-field="p1Oil"]')?.value));
        mergeFluidMaps(sumP2OilMap, parseFluidEntries(row.querySelector('.eq-rep-input[data-field="p2Oil"]')?.value));
        mergeFluidMaps(sumP3OilMap, parseFluidEntries(row.querySelector('.eq-rep-input[data-field="p3Oil"]')?.value));
        if (range) {
            for (const prefix of ['p1', 'p2', 'p3']) {
                const input = field => row.querySelector(`.eq-rep-input[data-field="${prefix}${field}"]`);
                const dateInput = input('Date');
                const dates = equipmentSummaryDates(dateInput?.value, dateInput?.dataset.year || month?.slice(0, 4));
                const fuel = equipmentDatedAmounts(input('Fuel')?.value, dates, range, evaluateExpression);
                const oil = equipmentDatedAmounts(input('Oil')?.value, dates, range, parseFluidEntries);
                const liters = fuel.amounts.reduce((total, amount) => total + amount, 0);
                if (fType.includes('ДП')) rangeDp += liters;
                else rangeAb += liters;
                for (const amounts of oil.amounts) mergeFluidMaps(rangeOil, amounts);
                skipped += Number(fuel.skipped) + Number(oil.skipped);
            }
        }
    });

    const subFilterEl = document.getElementById('equipment-subdivision-filter');
    let footerLabel = 'ВСЬОГО ПО ОБЛАДНАННЮ:';
    if (subFilterEl && subFilterEl.value !== 'all') {
        footerLabel = `ВСЬОГО ПО ПІДРОЗДІЛУ (${subFilterEl.value === '__unassigned__' ? 'Без підрозділу' : equipmentReportEscape(subFilterEl.value)}):`;
    }
    if (equipmentReportNumberedOnly() || document.getElementById('eq-report-model-search')?.value || document.getElementById('eq-report-serial-search')?.value ||
        document.getElementById('eq-report-waybill-search')?.value || document.getElementById('eq-report-service-search')?.value ||
        (document.getElementById('eq-report-category-search')?.value || 'all') !== 'all') {
        footerLabel = 'ВСЬОГО ЗА ФІЛЬТРОМ:';
    }

    const totalDpPeriod = dpP1Fuel + dpP2Fuel + dpP3Fuel;
    const totalAbPeriod = abP1Fuel + abP2Fuel + abP3Fuel;

    let totalOilPeriodMap = {};
    mergeFluidMaps(totalOilPeriodMap, sumP1OilMap);
    mergeFluidMaps(totalOilPeriodMap, sumP2OilMap);
    mergeFluidMaps(totalOilPeriodMap, sumP3OilMap);
    const formatDate = iso => iso.split('-').reverse().join('.');
    const firstDay = month ? month + '-01' : '';
    const lastDay = month ? month + '-' + new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate() : '';
    const from = range?.from || firstDay;
    const to = range?.to || lastDay;

    tfoot.innerHTML = `
        <tr style="background-color: #eaeaea; font-weight: bold; border-top: 2px solid #bdc3c7;">
            <td colspan="6" style="text-align: right; padding-right: 10px; border-bottom: 1px solid #dcdcdc;">${footerLabel} (ДП)</td>
            <td style="text-align: center; color: #27ae60; border-bottom: 1px solid #dcdcdc;">${dpPrevFuel !== 0 ? dpPrevFuel.toFixed(1) + ' л' : '0 л'}</td>
            <td rowspan="2" style="text-align: center; vertical-align: middle; border-left: 1px solid #dcdcdc; border-right: 1px solid #dcdcdc; font-size: 11px;">${formatFluidBreakdown(sumPrevOilMap)}</td>
            <td rowspan="2" colspan="2"></td>
            <td style="text-align: center; color: #27ae60; border-bottom: 1px solid #dcdcdc;">${dpP1Fuel !== 0 ? dpP1Fuel.toFixed(1) + ' л' : '0 л'}</td>
            <td rowspan="2" style="text-align: center; vertical-align: middle; border-left: 1px solid #dcdcdc; border-right: 1px solid #dcdcdc; font-size: 11px;">${formatFluidBreakdown(sumP1OilMap)}</td>
            <td rowspan="2"></td>
            <td style="text-align: center; color: #27ae60; border-bottom: 1px solid #dcdcdc;">${dpP2Fuel !== 0 ? dpP2Fuel.toFixed(1) + ' л' : '0 л'}</td>
            <td rowspan="2" style="text-align: center; vertical-align: middle; border-left: 1px solid #dcdcdc; border-right: 1px solid #dcdcdc; font-size: 11px;">${formatFluidBreakdown(sumP2OilMap)}</td>
            <td rowspan="2"></td>
            <td style="text-align: center; color: #27ae60; border-bottom: 1px solid #dcdcdc;">${dpP3Fuel !== 0 ? dpP3Fuel.toFixed(1) + ' л' : '0 л'}</td>
            <td rowspan="2" style="text-align: center; vertical-align: middle; border-left: 1px solid #dcdcdc; border-right: 1px solid #dcdcdc; font-size: 11px;">${formatFluidBreakdown(sumP3OilMap)}</td>
            <td rowspan="2"></td>
            <td style="text-align: center; color: #27ae60; border-bottom: 1px solid #dcdcdc; font-weight: bold;">${dpNextFuel !== 0 ? dpNextFuel.toFixed(1) + ' л' : '0 л'}</td>
            <td rowspan="2"></td><td class="eq-report-action" rowspan="2"></td>
        </tr>
        <tr style="background-color: #eaeaea; font-weight: bold; border-bottom: 2px solid #bdc3c7;">
            <td colspan="6" style="text-align: right; padding-right: 10px; border-bottom: 2px solid #bdc3c7;">${footerLabel} (АБ)</td>
            <td style="text-align: center; color: #2980b9; border-bottom: 2px solid #bdc3c7;">${abPrevFuel !== 0 ? abPrevFuel.toFixed(1) + ' л' : '0 л'}</td>
            <td style="text-align: center; color: #2980b9; border-bottom: 2px solid #bdc3c7;">${abP1Fuel !== 0 ? abP1Fuel.toFixed(1) + ' л' : '0 л'}</td>
            <td style="text-align: center; color: #2980b9; border-bottom: 2px solid #bdc3c7;">${abP2Fuel !== 0 ? abP2Fuel.toFixed(1) + ' л' : '0 л'}</td>
            <td style="text-align: center; color: #2980b9; border-bottom: 2px solid #bdc3c7;">${abP3Fuel !== 0 ? abP3Fuel.toFixed(1) + ' л' : '0 л'}</td>
            <td style="text-align: center; color: #2980b9; border-bottom: 2px solid #bdc3c7; font-weight: bold;">${abNextFuel !== 0 ? abNextFuel.toFixed(1) + ' л' : '0 л'}</td>
        </tr>
        <tr style="background-color: #d5f5e3; font-weight: bold; border-top: 2px solid #27ae60; border-bottom: 2px solid #27ae60;">
            <td colspan="6" style="padding: 6px 10px; color: #145a32;">
                <strong>${range ? formatDate(from) + ' – ' + formatDate(to) : 'ВСЬОГО ЗА ПЕРІУД'}</strong>
                <form class="eq-report-search" onsubmit="event.preventDefault(); setEquipmentSummaryRange(this)" style="display:flex; flex-wrap:wrap; align-items:center; gap:6px; margin-top:4px;">
                    <button type="button" onclick="equipmentSummaryRange = null; updateEquipmentReportTotals()">За весь період</button>
                    <label>Від <input type="date" name="from" value="${from}" min="${firstDay}" max="${lastDay}" required></label>
                    <label>До <input type="date" name="to" value="${to}" min="${firstDay}" max="${lastDay}" required></label>
                    <button type="submit">За датами</button>
                    <span role="status"></span>
                </form>
            </td>
            <td colspan="2" style="text-align: center; color: #27ae60;">${range ? '' : `Початковий: ДП ${dpPrevFuel.toFixed(1)} л | АБ ${abPrevFuel.toFixed(1)} л`}</td>
            <td colspan="2"></td>
            <td colspan="9" style="text-align: left; padding-left: 15px; color: #2c3e50;">Заправка: ДП <strong style="color: #27ae60;">${(range ? rangeDp : totalDpPeriod).toFixed(1)} л</strong> | АБ <strong style="color: #2980b9;">${(range ? rangeAb : totalAbPeriod).toFixed(1)} л</strong> | Мастило <strong style="color: #8e44ad;">${formatFluidBreakdown(range ? rangeOil : totalOilPeriodMap)}</strong>
                ${range && skipped ? `<div>Пропущено полів без однозначної відповідності дат і обсягів: ${skipped}.</div>` : ''}
            </td>
            <td style="text-align: center; color: #145a32; font-weight: bold;">${range ? '' : (dpNextFuel + abNextFuel).toFixed(1) + ' л'}</td>
            <td></td><td class="eq-report-action"></td>
        </tr>
    `;
}

function saveEquipmentReportData() {
    if (!canEditEquipmentReport()) return;
    const periodInput = document.getElementById('eq-report-custom-period');
    const periodStr = periodInput ? periodInput.value.trim() : "01.10-10.10";

    let periods = getSavedEquipmentPeriodsList();
    if (!periods.includes(periodStr)) {
        periods.push(periodStr);
        localStorage.setItem('eq_saved_periods_list', JSON.stringify(periods));
    }
    initEqReportPeriodDropdown();

    const storageKey = `equipment_report_data_${periodStr}`;
    const reportData = collectEquipmentReportInputs(periodStr);

    localStorage.setItem(storageKey, JSON.stringify(reportData));
    propagateNextFuelToNextPeriod(periodStr, reportData);
    alert(`Звіт по обладнанню за період "${periodStr}" успішно збережено!`);
}

function printEquipmentReport() {
    const table = document.getElementById('equipment-report-table');
    if (!table) {
        window.print();
        return;
    }
    // Синхронізуємо атрибути value для коректного відображення у вікні друку
    table.querySelectorAll('input').forEach(inp => inp.setAttribute('value', inp.value));

    const periodInput = document.getElementById('eq-report-custom-period');
    const periodStr = periodInput ? periodInput.value.trim() : "01.10-10.10";
    const subFilterEl = document.getElementById('equipment-subdivision-filter');
    const subVal = subFilterEl ? subFilterEl.value : 'all';
    const subLabel = subVal !== 'all' ? ` (Підрозділ: ${equipmentReportEscape(subVal)})` : '';

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        window.print();
        return;
    }
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8">
            <title>Звіт по обладнанню (${periodStr})</title>
            <style>
                body { font-family: Arial, sans-serif; font-size: 11px; color: #000; margin: 10px; }
                h2 { text-align: center; margin-bottom: 12px; font-size: 14px; color: #2c3e50; }
                table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 10px; }
                th, td { border: 1px solid #333; padding: 4px 5px; text-align: center; }
                th { background-color: #2e7d32 !important; color: white !important; font-size: 10px; }
                td:nth-child(4) { text-align: left; }
                .eq-report-action, .eq-report-search { display:none !important; }
                input { border: none; text-align: center; width: 100%; font-size: 10px; background: transparent; }
                tfoot tr { font-weight: bold; background: #eee; }
                @media print {
                    @page { size: landscape; margin: 6mm; }
                    body { -webkit-print-color-adjust: exact; }
                }
            </style>
        </head>
        <body>
            <h2>МІСЯЧНИЙ ЗВІТ ПО ОБЛАДНАННЮ${subLabel} — Період: ${periodStr}</h2>
            ${table.outerHTML}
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

document.addEventListener('input', function(e) {
    if (e.target.classList.contains('eq-rep-input')) {
        if (!canEditEquipmentReport()) return;
        const periodInput = document.getElementById('eq-report-custom-period');
        const periodStr = periodInput ? periodInput.value.trim() : "01.10-10.10";
        const storageKey = `equipment_report_data_${periodStr}`;
        
        const reportData = collectEquipmentReportInputs(periodStr, e.target);

        localStorage.setItem(storageKey, JSON.stringify(reportData));
        propagateNextFuelToNextPeriod(periodStr, reportData);
        updateEquipmentReportTotals();
    }
});
