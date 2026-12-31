// ==========================================
// ЛОГІКА ОБЛІКУ ГЕНЕРАТОРІВ (generators.js)
// ==========================================

let defaultGeneratorsData = [
    { id: 1, model: "Firman SDG 8500 CLE", kw: "6", fuelType: "ДП", consumption: "3.33", max5Days: "199.80", max10Days: "399.6", max30Days: "1198.8", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "ВТО", responsiblePerson: "Беспалько М. О.", locationSubdivision: "ВТО", serialNumber: "SDG2012M2690", note: "" },
    { id: 2, model: "EnterSol ES208G", kw: "3", fuelType: "АБ", consumption: "0.35", max5Days: "21.00", max10Days: "42.0", max30Days: "126.0", motoHoursDay: "12", oilNorm10Days: "1.00", subdivision: "", responsiblePerson: "Беспалько М. О.", locationSubdivision: "", serialNumber: "M0-2210310018", note: "" },
    { id: 3, model: "GSEm 10000 SDE", kw: "11", fuelType: "ДП", consumption: "2.20", max5Days: "132.00", max10Days: "264.0", max30Days: "792.0", motoHoursDay: "12", oilNorm10Days: "1.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "SC2022120045", note: "" },
    { id: 4, model: "Gucbir GJD10000S", kw: "8", fuelType: "ДП", consumption: "2.00", max5Days: "120.00", max10Days: "240.0", max30Days: "720.0", motoHoursDay: "12", oilNorm10Days: "2.00", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "110022/203014", note: "" },
    { id: 5, model: "Konner&Sohnen KS8102HDE", kw: "7", fuelType: "ДП", consumption: "1.80", max5Days: "108.00", max10Days: "216.0", max30Days: "648.0", motoHoursDay: "12", oilNorm10Days: "1.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "202302074", note: "" },
    { id: 6, model: "Konner&Sohnen KS 9300DE-1/3 ATSR", kw: "7", fuelType: "ДП", consumption: "1.80", max5Days: "108.00", max10Days: "216.0", max30Days: "648.0", motoHoursDay: "12", oilNorm10Days: "1.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "20221122538", note: "" },
    { id: 7, model: "MSW-AVR 8500F", kw: "8", fuelType: "ДП", consumption: "2.70", max5Days: "162.00", max10Days: "324.0", max30Days: "972.0", motoHoursDay: "12", oilNorm10Days: "1.50", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "ICDBA0132", note: "" },
    { id: 8, model: "Y-BOX KDE 8500E", kw: "6", fuelType: "ДП", consumption: "1.60", max5Days: "96.00", max10Days: "192.0", max30Days: "576.0", motoHoursDay: "12", oilNorm10Days: "1.20", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "HR192FD21083417", note: "" },
    { id: 9, model: "CROSS TOOLS CPG3000V", kw: "4", fuelType: "АБ", consumption: "1.20", max5Days: "72.00", max10Days: "144.0", max30Days: "432.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "2215CT0257", note: "" },
    { id: 10, model: "ENDRESS GT LINE", kw: "6", fuelType: "АБ", consumption: "2.00", max5Days: "120.00", max10Days: "240.0", max30Days: "720.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "EX40a404L0079927", note: "" },
    { id: 11, model: "EXPERT, NXG2900", kw: "3", fuelType: "АБ", consumption: "2.00", max5Days: "120.00", max10Days: "240.0", max30Days: "720.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "1006016", note: "" },
    { id: 12, model: "EXPERT, NXG3400", kw: "3", fuelType: "АБ", consumption: "1.50", max5Days: "90.00", max10Days: "180.0", max30Days: "540.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "9330002", note: "" },
    { id: 13, model: "GUDE GSE 4701 RS", kw: "8", fuelType: "АБ", consumption: "1.25", max5Days: "75.00", max10Days: "150.0", max30Days: "450.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "80700-2301-0303", note: "" },
    { id: 14, model: "Hoteche G820004", kw: "5", fuelType: "АБ", consumption: "2.00", max5Days: "120.00", max10Days: "240.0", max30Days: "720.0", motoHoursDay: "12", oilNorm10Days: "1.00", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "39019T040040", note: "" },
    { id: 15, model: "Predator 3500", kw: "3,0", fuelType: "АБ", consumption: "0.70", max5Days: "42.00", max10Days: "84.0", max30Days: "252.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "1807800350001 (1)", note: "" },
    { id: 16, model: "Predator 4000 (4375/3500)", kw: "4,0", fuelType: "АБ", consumption: "0.77", max5Days: "46.20", max10Days: "92.4", max30Days: "277.2", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "A2107038254", note: "" },
    { id: 17, model: "Predator 9000", kw: "7,2", fuelType: "АБ", consumption: "2.60", max5Days: "156.00", max10Days: "312.0", max30Days: "936.0", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "G420FDA370152114", note: "" },
    { id: 18, model: "FELISATTI F93500/ІБГ -3500К", kw: "2.8 кВт", fuelType: "АБ", consumption: "0.60", max5Days: "36.00", max10Days: "72.0", max30Days: "216.0", motoHoursDay: "12", oilNorm10Days: "0.50", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "KM165FX2408095328", note: "" },
    { id: 19, model: "SENCI SC8000C", kw: "6.5 кВт", fuelType: "ДП", consumption: "1.50", max5Days: "90.00", max10Days: "180.0", max30Days: "540.0", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "KDFG03031640", note: "" },
    { id: 20, model: "KOMPAK KS100SE-3", kw: "6.9 кВт", fuelType: "ДП", consumption: "1.20", max5Days: "72.00", max10Days: "144.0", max30Days: "432.0", motoHoursDay: "12", oilNorm10Days: "1.65", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "D400CCBB2693Z", note: "" },
    { id: 21, model: "ZIPPER ZI-STE6700DH", kw: "4.6 кВт", fuelType: "ДП", consumption: "1.80", max5Days: "108.00", max10Days: "216.0", max30Days: "648.0", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "HP186FAЕНP22100320", note: "" },
    { id: 22, model: "EnerSol GP 1400F-E", kw: "4,0", fuelType: "АБ", consumption: "1.40", max5Days: "84.00", max10Days: "168.0", max30Days: "504.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Паламарчук Ігор", locationSubdivision: "", serialNumber: "Без номера 17", note: "" },
    { id: 23, model: "FOGO F3001IS", kw: "2,8", fuelType: "АБ", consumption: "1.10", max5Days: "66.00", max10Days: "132.0", max30Days: "396.0", motoHoursDay: "12", oilNorm10Days: "0.40", subdivision: "", responsiblePerson: "Савоненко С.", locationSubdivision: "", serialNumber: "Без номера", note: "" },
    { id: 24, model: "Predator 6500", kw: "6,0", fuelType: "АБ", consumption: "2.08", max5Days: "124.80", max10Days: "249.6", max30Days: "748.8", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Савоненко С.", locationSubdivision: "", serialNumber: "370152128", note: "" },
    { id: 25, model: "Scheppach SG5200D", kw: "5,0", fuelType: "АБ", consumption: "1.45", max5Days: "87.00", max10Days: "174.0", max30Days: "522.0", motoHoursDay: "12", oilNorm10Days: "1.65", subdivision: "", responsiblePerson: "Матеуш Сергій", locationSubdivision: "", serialNumber: "D53S679Z", note: "" },
    { id: 26, model: "Scheppach SG2500i", kw: "1,6", fuelType: "АБ", consumption: "1.07", max5Days: "64.20", max10Days: "128.4", max30Days: "385.2", motoHoursDay: "12", oilNorm10Days: "0.30", subdivision: "", responsiblePerson: "Пась П.", locationSubdivision: "", serialNumber: "80/22112400499", note: "" },
    { id: 27, model: "CROSS TOOLS,CPG3000V", kw: "3,8", fuelType: "АБ", consumption: "1.20", max5Days: "72.00", max10Days: "144.0", max30Days: "432.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Ковальов В.В.", locationSubdivision: "", serialNumber: "2301CT0342", note: "" },
    { id: 28, model: "RNG Power DG10000E", kw: "7,0", fuelType: "ДП", consumption: "2.46", max5Days: "147.60", max10Days: "295.2", max30Days: "885.6", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Патрікєєв О.", locationSubdivision: "", serialNumber: "HR186FA22094821", note: "" },
    { id: 29, model: "Champion 6800 (5500)", kw: "5,5", fuelType: "АБ", consumption: "2.65", max5Days: "159.00", max10Days: "318.0", max30Days: "954.0", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Патрікєєв О.", locationSubdivision: "", serialNumber: "1109C1101991", note: "" },
    { id: 30, model: "EnerSol ES-210G", kw: "2,8", fuelType: "АБ", consumption: "0.87", max5Days: "52.20", max10Days: "104.4", max30Days: "313.2", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: " ", responsiblePerson: "Патрікєєв О.", locationSubdivision: "", serialNumber: "S/07606", note: "" },
    { id: 31, model: "Konner&Sohnen KS 9100DE-1/3 ATSR", kw: "7,0", fuelType: "ДП", consumption: "1.80", max5Days: "108.00", max10Days: "216.0", max30Days: "648.0", motoHoursDay: "12", oilNorm10Days: "1.60", subdivision: "", responsiblePerson: "Даценко Роман", locationSubdivision: "", serialNumber: "20251115099", note: "" },
    { id: 32, model: "Genecet RZ3900CX/E", kw: "2,8/3,1", fuelType: "АБ", consumption: "1.77", max5Days: "106.20", max10Days: "212.4", max30Days: "637.2", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Даценко Роман", locationSubdivision: "", serialNumber: "Без номера 10", note: "" },
    { id: 33, model: "GENERGY ISASA", kw: "1,0", fuelType: "АБ", consumption: "0.44", max5Days: "26.40", max10Days: "52.8", max30Days: "158.4", motoHoursDay: "12", oilNorm10Days: "0.30", subdivision: "", responsiblePerson: "Даценко Роман", locationSubdivision: "", serialNumber: "Без номера 11", note: "" },
    { id: 34, model: "Gucbir GJD7000H", kw: "6,0", fuelType: "ДП", consumption: "1.97", max5Days: "118.20", max10Days: "236.4", max30Days: "709.2", motoHoursDay: "12", oilNorm10Days: "1.70", subdivision: "", responsiblePerson: "Жоргло В.", locationSubdivision: "", serialNumber: "8KDFE11134842", note: "" },
    { id: 35, model: "TMG Power DG7500ME", kw: "7,5", fuelType: "ДП", consumption: "1.60", max5Days: "96.00", max10Days: "192.0", max30Days: "576.0", motoHoursDay: "12", oilNorm10Days: "1.60", subdivision: "", responsiblePerson: "Жоргло В.", locationSubdivision: "", serialNumber: "Без номера 13", note: "" },
    { id: 36, model: "Predator 4375/3500", kw: "3,5", fuelType: "АБ", consumption: "1.14", max5Days: "68.40", max10Days: "136.8", max30Days: "410.4", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Мельниченко", locationSubdivision: "", serialNumber: "G300FP370152137", note: "" },
    { id: 37, model: "Tagret AVR 3500W", kw: "3,5", fuelType: "АБ", consumption: "0.70", max5Days: "42.00", max10Days: "84.0", max30Days: "252.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Мельниченко", locationSubdivision: "", serialNumber: "Без номера 14", note: "" },
    { id: 38, model: "HYUNDAI DIYI 8000 LE", kw: "6,0", fuelType: "ДП", consumption: "2.40", max5Days: "144.00", max10Days: "288.0", max30Days: "864.0", motoHoursDay: "12", oilNorm10Days: "1.30", subdivision: "", responsiblePerson: "Позняк Олександр", locationSubdivision: "", serialNumber: "1014068160/XP12120434X", note: "" },
    { id: 39, model: "FORTE FG6500", kw: "5/5,5", fuelType: "АБ", consumption: "2.30", max5Days: "138.00", max10Days: "276.0", max30Days: "828.0", motoHoursDay: "12", oilNorm10Days: "1.10", subdivision: "", responsiblePerson: "Позняк Олександр", locationSubdivision: "", serialNumber: "FG20070250060", note: "" },
    { id: 40, model: "EF Power YH9000AE", kw: "7,0", fuelType: "ДП", consumption: "2.64", max5Days: "158.40", max10Days: "316.8", max30Days: "950.4", motoHoursDay: "12", oilNorm10Days: "1.70", subdivision: "", responsiblePerson: "Шарапов О.", locationSubdivision: "", serialNumber: "YH192F/A-E / 1523010975", note: "" },
    { id: 41, model: "EnerSol SKD-5EB", kw: "5,0", fuelType: "ДП", consumption: "1.40", max5Days: "84.00", max10Days: "168.0", max30Days: "504.0", motoHoursDay: "12", oilNorm10Days: "1.65", subdivision: "", responsiblePerson: "Шарапов О.", locationSubdivision: "", serialNumber: "HR186FA/23093608", note: "" },
    { id: 42, model: "AL-KO 2500 C 2кВт", kw: "2,0", fuelType: "АБ", consumption: "0.70", max5Days: "42.00", max10Days: "84.0", max30Days: "252.0", motoHoursDay: "12", oilNorm10Days: "0.60", subdivision: "", responsiblePerson: "Шарапов О.", locationSubdivision: "", serialNumber: "G1041048", note: "" },
    { id: 43, model: "Konner&Sohnen BASIC KSB 22iS", kw: "2,0", fuelType: "АБ", consumption: "0.70", max5Days: "42.00", max10Days: "84.0", max30Days: "252.0", motoHoursDay: "12", oilNorm10Days: "0.35", subdivision: "", responsiblePerson: "Паламарчук Ігор", locationSubdivision: "", serialNumber: "sn202212030089", note: "" },
];
let generatorsFilters = { model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "", serialNumber: "" };
let currentEquipmentTabName = 'generators';

function getGeneratorsList() {
    try {
        const stored = localStorage.getItem('generators_custom_data');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(item => {if(typeof applyEquipmentFuelLimits==='function')applyEquipmentFuelLimits(item);return typeof applyEquipmentPlanning==='function'?applyEquipmentPlanning(item):item;});
        }
    } catch(e) {}
    localStorage.setItem('generators_custom_data', JSON.stringify(defaultGeneratorsData));
    return defaultGeneratorsData.map(item=>typeof applyEquipmentPlanning==='function'?applyEquipmentPlanning(item):item);
}

function saveGeneratorsList(list) {
    localStorage.setItem('generators_custom_data', JSON.stringify(list));
}

const equipmentWriteOffGuideKey = 'equipment_write_off_guide';

function canEditEquipmentWriteOffGuide() {
    const role = window.getCurrentAppRole?.() || (typeof currentRole !== 'undefined' ? currentRole : 'user');
    return role === 'developer' || role === 'dev' || !!window.canRoleEdit?.(role, 'equipment');
}

function setEquipmentWriteOffEditing(editing) {
    document.getElementById('equipment-write-off-text').hidden = editing;
    document.getElementById('equipment-write-off-editor-label').hidden = !editing;
    document.getElementById('equipment-write-off-edit').hidden = editing || !canEditEquipmentWriteOffGuide();
    document.getElementById('equipment-write-off-save').hidden = !editing;
}

function openEquipmentWriteOffGuide() {
    const dialog = document.getElementById('equipment-write-off-guide');
    const text = document.getElementById('equipment-write-off-text');
    const status = document.getElementById('equipment-write-off-status');
    status.textContent = '';
    try {
        const saved = localStorage.getItem(equipmentWriteOffGuideKey);
        if (saved !== null) text.textContent = saved;
    } catch {
        status.textContent = 'Не вдалося прочитати збережену довідку.';
    }
    setEquipmentWriteOffEditing(false);
    dialog.showModal();
}

function editEquipmentWriteOffGuide() {
    if (!canEditEquipmentWriteOffGuide()) return;
    const editor = document.getElementById('equipment-write-off-editor');
    editor.value = document.getElementById('equipment-write-off-text').textContent;
    document.getElementById('equipment-write-off-status').textContent = '';
    setEquipmentWriteOffEditing(true);
    editor.focus();
}

function saveEquipmentWriteOffGuide() {
    if (!canEditEquipmentWriteOffGuide()) return;
    const editor = document.getElementById('equipment-write-off-editor');
    const status = document.getElementById('equipment-write-off-status');
    const value = editor.value.trim();
    if (!value) {
        status.textContent = 'Введіть текст довідки.';
        editor.focus();
        return;
    }
    try {
        localStorage.setItem(equipmentWriteOffGuideKey, value);
    } catch {
        status.textContent = 'Не вдалося зберегти зміни в браузері.';
        return;
    }
    document.getElementById('equipment-write-off-text').textContent = value;
    setEquipmentWriteOffEditing(false);
    status.textContent = 'Довідку збережено.';
    document.getElementById('equipment-write-off-edit').focus();
}

function switchEquipmentTab(tabName) {
    currentEquipmentTabName = tabName;
    document.querySelectorAll('.eq-tab-btn').forEach(btn => btn.classList.remove('active'));
    const targetBtn = document.getElementById('tab-' + tabName);
    if (targetBtn) targetBtn.classList.add('active');

    if (tabName === 'generators') renderGeneratorsView();
    else if (tabName === 'webasto' && typeof renderWebastoView === 'function') renderWebastoView();
    else if (tabName === 'heaters' && typeof renderHeatersView === 'function') renderHeatersView();
    else if (tabName === 'chainsaws' && typeof renderChainsawsView === 'function') renderChainsawsView();
    else if (tabName === 'pumps' && typeof renderPumpsView === 'function') renderPumpsView();
    else if (tabName === 'hammers' && typeof renderHammersView === 'function') renderHammersView();
}

function addCurrentEquipmentRow() {
    if (currentEquipmentTabName === 'generators' && typeof addGeneratorRow === 'function') addGeneratorRow();
    else if (currentEquipmentTabName === 'webasto' && typeof addWebastoRow === 'function') addWebastoRow();
    else if (currentEquipmentTabName === 'heaters' && typeof addHeatersRow === 'function') addHeatersRow();
    else if (currentEquipmentTabName === 'chainsaws' && typeof addChainsawsRow === 'function') addChainsawsRow();
    else if (currentEquipmentTabName === 'pumps' && typeof addPumpsRow === 'function') addPumpsRow();
    else if (currentEquipmentTabName === 'hammers' && typeof addHammersRow === 'function') addHammersRow();
}

function printCurrentEquipmentTable() {
    if (currentEquipmentTabName === 'generators') {
        printGeneratorsTable();
    } else if (currentEquipmentTabName === 'webasto' && typeof printWebastoTable === 'function') {
        printWebastoTable();
    } else if (currentEquipmentTabName === 'heaters' && typeof printHeatersTable === 'function') {
        printHeatersTable();
    } else if (currentEquipmentTabName === 'chainsaws' && typeof printChainsawsTable === 'function') {
        printChainsawsTable();
    } else if (currentEquipmentTabName === 'hammers' && typeof printHammersTable === 'function') {
        printHammersTable();
    } else if (currentEquipmentTabName === 'pumps' && typeof printPumpsTable === 'function') {
        printPumpsTable();
    }
}

function generatorSerialIndex(items) {
    const ids = new Map();
    for (const item of items) {
        const serial = equipmentSerialKey(item.serialNumber);
        if (serial) ids.set(serial, ids.has(serial) ? null : String(item.id));
    }
    return ids;
}

function generatorHoursTotals() {
    const items = getGeneratorsList();
    const ids = new Set(items.map(item => String(item.id)));
    const serials = generatorSerialIndex(items);
    const aliases = new Map();
    const reportPrefix = 'equipment_report_data_';
    for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key?.startsWith(reportPrefix)) continue;
        const period = key.slice(reportPrefix.length);
        const month = equipmentHoursMonth(period)?.month.slice(5);
        if (!month) continue;
        try {
            for (const [id, row] of Object.entries(readEquipmentReportData(period))) {
                if (!id.startsWith('Генератор_') && row?._equipment?.category !== 'Генератор') continue;
                const serial = equipmentSerialKey(row?.serialNumber || row?._equipment?.serialNumber);
                if (!serial) continue;
                const alias = month + ':' + id;
                aliases.set(alias, !aliases.has(alias) || aliases.get(alias) === serial ? serial : null);
            }
        } catch (_) {}
    }
    const months = new Map();
    for (let index = 0; index < localStorage.length; index++) {
        const match = /^equipment_moto_hours_(\d{4}-\d{2}):(.+)$/.exec(localStorage.key(index) || '');
        if (!match) continue;
        const [, month, identity] = match;
        const record = readEquipmentMonthlyHours(month, identity);
        if (!record || (record.hours !== null && (!Number.isFinite(record.hours) || record.hours < 0))) continue;
        const bySerial = identity.startsWith('serial:');
        const directId = identity.startsWith('Генератор_') ? identity.slice('Генератор_'.length) : '';
        if (!bySerial && !directId && !identity.startsWith('report_gen_')) continue;
        const serial = bySerial ? identity.slice(7)
            : equipmentSerialKey(record.serialNumber) || aliases.get(month.slice(5) + ':' + identity);
        const id = (serial && serials.get(serial)) || (ids.has(directId) ? directId : null);
        if (!id) continue;
        const key = month + ':' + id;
        const priority = bySerial ? 3 : directId === id ? 2 : 1;
        if ((months.get(key)?.priority || 0) < priority) months.set(key, {id, hours: record.hours, priority});
    }
    const totals = new Map();
    for (const {id, hours} of months.values()) {
        if (hours !== null) totals.set(id, {hours: (totals.get(id)?.hours || 0) + hours});
    }
    return totals;
}

function generatorFirstRefuelDates() {
    const dates = new Map();
    const serials = generatorSerialIndex(getGeneratorsList());
    const prefix = 'equipment_report_data_';
    for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key?.startsWith(prefix)) continue;
        const period = key.slice(prefix.length);
        const reportMonth = equipmentHoursMonth(period);
        if (!reportMonth) continue;
        let rows, reportItems;
        try {
            rows = readEquipmentReportData(period);
            reportItems = new Map(getEquipmentReportItems(period, true).map(item => [item.uniqueId, item]));
        } catch (_) { continue; }
        for (const [id, row] of Object.entries(rows)) {
            const item = reportItems.get(id);
            if (!row || (!id.startsWith('Генератор_') && (item?.category || row._equipment?.category) !== 'Генератор')) continue;
            const serial = equipmentSerialKey(item?.serialNumber || row.serialNumber || row._equipment?.serialNumber);
            const generatorId = serials.get(serial) || (id.startsWith('Генератор_') ? id.slice('Генератор_'.length) : null);
            if (!generatorId) continue;
            for (let group = 1; group <= 3; group++) {
                const field = 'p' + group + 'Date';
                const fallbackYear = row[field + 'Year'] || reportMonth.month.slice(0, 4);
                const dateParts = String(row[field] ?? '').matchAll(/\b(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[.,](\d{1,2})(?:[.,](\d{4}))?)\b/g);
                for (const [, isoYear, isoMonth, isoDay, day, month, explicitYear] of dateParts) {
                    const year = isoYear || explicitYear || fallbackYear;
                    if (!/^\d{4}$/.test(year)) continue;
                    const date = year + '-' + (isoMonth || month).padStart(2, '0') + '-' + (isoDay || day).padStart(2, '0');
                    const parsed = new Date(date + 'T00:00:00Z');
                    if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== date) continue;
                    if (!dates.has(generatorId) || date < dates.get(generatorId)) dates.set(generatorId, date);
                }
            }
        }
    }
    return dates;
}

function generatorHoursText(item, totals) {
    const monthly = totals.get(String(item.id));
    if (!monthly) return String(item.motoHours ?? '') || '0';
    const baseline = equipmentLimitNumber(item.motoHours) ?? 0;
    return new Intl.NumberFormat('uk-UA', {useGrouping: false, maximumFractionDigits: 6}).format(baseline + monthly.hours);
}

function printGeneratorsTable() {
    const hoursTotals = generatorHoursTotals();
    const printWindow = window.open('', '_blank');
    let list = getGeneratorsList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item).filter(item => !/знищ/ui.test(String(item.note || item.comment || '')));
    let html = `
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="utf-8"><title>Облік генераторів</title>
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
            <h2>ОБЛІК ТА НОРМИ ВИТРАТ ПАЛИВА І МАСТИЛ ГЕНЕРАТОРІВ</h2>
            <table>
                <thead>
                    <tr>
                        <th>№</th><th>Модель</th><th>кВт</th><th>Тип пал.</th><th>літ/год</th><th>Oil</th>
                        <th>Кількість днів</th><th>Мотогодин на день</th><th>Потрібно пального, л</th><th>№ А/Л</th>
                        <th>Служба</th><th>Підрозділ</th><th>Командир підрозділу</th><th>Мат. Відп. Особа</th><th>Моторист</th><th>Де знаходиться</th><th>Серійний номер</th><th>Мотогодини</th><th>Примітка</th>
                    </tr>
                </thead>
                <tbody>
    `;
    list.forEach((item, index) => {
        html += `<tr>
            <td>${index + 1}</td><td>${item.model || ''}</td><td>${item.kw || ''}</td><td>${item.fuelType || ''}</td>
            <td>${item.consumption || ''}</td><td>${item.oilNorm10Days || ''}</td><td>${escapeHtml(equipmentPlanningValues(item).planningDays)}</td>
            <td>${item.motoHoursDay ?? ''}</td><td>${equipmentPlanningValues(item).planningFuel}</td>
            <td>${escapeHtml(generatorReportWaybills().get(`Генератор_${item.id}`) || '')}</td><td>${escapeHtml(item.service || '')}</td><td>${item.subdivision || ''}</td><td>${escapeHtml(item.unitCommander || '')}</td><td>${item.responsiblePerson || ''}</td><td>${escapeHtml(item.motorist || '')}</td><td>${item.locationSubdivision || ''}</td>
            <td>${item.serialNumber || ''}</td><td>${escapeHtml(generatorHoursText(item, hoursTotals))}</td><td>${item.note || ''}</td>
        </tr>`;
    });
    html += `</tbody></table></body></html>`;
    printWindow.document.write(html);
    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => { printWindow.print(); printWindow.close(); }, 250);
}

function generatorOrderActUrl(value) {
    const candidate = String(value ?? '').match(/https?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+/i)?.[0];
    if (!candidate) return '';
    try {
        const url = new URL(/^www\./i.test(candidate) ? 'https://' + candidate : candidate);
        return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch {
        return '';
    }
}

function updateGeneratorOrderActLink(input) {
    const link = input.nextElementSibling;
    const url = generatorOrderActUrl(input.value);
    if (url) link.href = url;
    else link.removeAttribute('href');
    link.hidden = !url;
}

function getGeneratorOrderAct(model, orderActsByModel) {
    const values = orderActsByModel.get(String(model ?? '').trim().toLowerCase());
    return values?.size === 1 ? values.values().next().value : '';
}

function inventoryNumberedOnly(category) {
    return localStorage.getItem('inventory_numbered_only_'+category)==='true';
}
function toggleInventoryNumberedOnly(category) {
    localStorage.setItem('inventory_numbered_only_'+category,String(!inventoryNumberedOnly(category)));
    triggerCategoryRerender(category);
}
function inventoryNumberedToggle(category) {
    const active=inventoryNumberedOnly(category);
    const title=active?'Показати також агрегати без № А/Л':'Приховати агрегати без № А/Л';
    return '<button type="button" onclick="toggleInventoryNumberedOnly(\''+category+'\')" title="'+title+'" aria-label="'+title+'" aria-pressed="'+active+'" style="display:inline-block;vertical-align:middle;width:13px;height:13px;min-width:13px;padding:0;margin:0 0 0 3px;border:1px solid white;border-radius:50%;background:'+(active?'#f1c40f':'transparent')+';cursor:pointer;box-sizing:border-box"></button>';
}
function inventoryReportPeriods() {
    const periods=[...new Set(getSavedEquipmentPeriodsList().map(p=>equipmentFullMonth(p)))];
    return periods.sort((a,b)=>(equipmentHoursMonth(a)?.month||'').localeCompare(equipmentHoursMonth(b)?.month||''));
}
function inventoryReportPeriod() {
    const periods=inventoryReportPeriods(),saved=localStorage.getItem('equipment_inventory_period');
    return periods.includes(saved)?saved:(periods.at(-1)||equipmentFullMonth(equipmentReportPeriod()));
}
function changeInventoryReportPeriod(value) {
    localStorage.setItem('equipment_inventory_period',value);
    triggerCategoryRerender(currentEquipmentTabName);
}
function stepInventoryReportPeriod(step) {
    const periods=inventoryReportPeriods(),index=periods.indexOf(inventoryReportPeriod());
    changeInventoryReportPeriod(periods[Math.max(0,Math.min(periods.length-1,index+step))]||inventoryReportPeriod());
}
function inventoryPeriodToolbar() {
    const period=inventoryReportPeriod(),periods=inventoryReportPeriods();
    const html='<div style="display:flex;align-items:center;margin:0 0 0 16px"><div style="display:flex;align-items:center;gap:7px;padding:4px 7px;font-size:12px;white-space:nowrap;border:1px solid #bdc3c7;border-radius:4px;background:#ecf0f1"><strong>Період:</strong> <button type="button" onclick="stepInventoryReportPeriod(-1)" style="background:#34495e;color:white;border:0;border-radius:2px;padding:2px 7px;font-size:12px;cursor:pointer">◀</button><select style="height:25px;padding:2px 5px;border:1px solid #95a5a6;border-radius:3px;background:white;color:#2c3e50;font-size:12px" aria-label="Період обліку обладнання" onchange="changeInventoryReportPeriod(this.value)">'+periods.map(p=>'<option value="'+escapeHtml(p)+'" '+(p===period?'selected':'')+'>'+escapeHtml(p)+'</option>').join('')+'</select><button type="button" onclick="stepInventoryReportPeriod(1)" style="background:#34495e;color:white;border:0;border-radius:2px;padding:2px 7px;font-size:12px;cursor:pointer">▶</button></div></div>';
    const tabs=document.getElementById('equipment-tabs-container');
    if(tabs){
        tabs.style.flexWrap='wrap';
        let host=document.getElementById('inventory-period-toolbar');
        if(!host){host=document.createElement('div');host.id='inventory-period-toolbar';tabs.append(host);}
        host.innerHTML=html;
    }
    return '';
}

function inventoryReportMatch(items,category,gen,requireNumber = true) {
    const normalizeService=value=>String(value??'').normalize('NFKC').toLocaleLowerCase('uk-UA').replace(/\s+/g,' ').trim();
    const service = normalizeService(gen.service);
    const matching = items.filter(item => item.category === category &&
        (!requireNumber || String(item.waybillNumber ?? '').trim()));
    const prefixes={'Генератор':['Генератор','gen'],'Webasto':['Webasto','web'],'Теплова пушка':['Теплова пушка','heat'],'Бензопила':['Бензопила','saw'],'Помпа':['Помпа','pump'],'Бензомолот':['Бензомолот','hammer']};
    const identities=(prefixes[category]||[category]).map(prefix=>prefix+'_'+gen.id);
    const exact=matching.find(item=>identities.includes(String(item.uniqueId)))
        || matching.find(item=>item.rawItem?.id!=null&&String(item.rawItem.id)===String(gen.id));
    if(exact){
        const norm=v=>String(v??'').trim().toUpperCase().replace(/\s+/g,'');
        const a=norm(gen.serialNumber), b=norm(exact.serialNumber);
        if(!a||!b||a===b)return exact;
    }
    const serial=value=>String(value??'').trim().toUpperCase().replace(/\s+/g,'');
    const matches=serial(gen.serialNumber)?matching.filter(item => serial(item.serialNumber) === serial(gen.serialNumber) &&
        normalizeService(item.service ?? item.rawItem?.service) === service):[];
    return matches.length===1?matches[0]:null;
}
function generatorReportWaybills(category='Генератор', inventory=getGeneratorsList()) {
    const numbers=new Map();
    try {
        const items=getEquipmentReportItems(inventoryReportPeriod());
        for(const gen of inventory){const item=inventoryReportMatch(items,category,gen,false);if(String(item?.waybillNumber??"").trim())numbers.set(category+'_'+gen.id,String(item.waybillNumber??""));}
    }catch(_){}
    return numbers;
}
function inventoryWaybillInput(category, item, numbers) {
    const value = escapeHtml(numbers.get(category + '_' + item.id) ?? '');
    if (!canEditEquipmentReport()) return value;
    return `<input type="text" class="table-cell-input" aria-label="№ А/Л" value="${value}"
        data-category="${escapeHtml(category)}" data-item-id="${escapeHtml(item.id)}" data-serial="${escapeHtml(item.serialNumber ?? '')}"
        data-service="${escapeHtml(item.service ?? '')}" data-period="${escapeHtml(inventoryReportPeriod())}" onchange="saveInventoryWaybillNumber(this)"
        style="width:100%;min-width:0;box-sizing:border-box;text-align:center">`;
}

function saveInventoryWaybillNumber(input) {
    const {category, itemId, serial, period, service} = input.dataset;
    try {
        const items = getEquipmentReportItems(period, true);
        const identity = {id: itemId, serialNumber: serial, service};
        const match = inventoryReportMatch(items, category, identity, false);
        const reportId = match?.uniqueId;
        const data = readEquipmentReportData(period);
        const row = data[reportId] ?? {};
        if (!canEditEquipmentReport() || row._periodLocked || !match) {
            throw new Error('Редагування номера недоступне для цього обладнання або періоду.');
        }
        const value = input.value.trim();
        const stored = String(row.waybillNumber ?? '').trim();
        if (stored !== input.defaultValue.trim() && stored !== value) {
            input.defaultValue = stored;
            throw new Error('Номер уже змінився на іншому пристрої. Перевірте актуальний № А/Л.');
        }
        data[reportId] = {...row, waybillNumber: value};
        localStorage.setItem('equipment_report_data_' + period, JSON.stringify(data));
        input.value = value;
        input.defaultValue = value;
    } catch (error) {
        input.value = input.defaultValue;
        alert(error.message || 'Не вдалося зберегти № А/Л.');
    }
}

function inventoryFirstWaybillPeriods(category,inventory) {
    const first=new Map();
    for(const period of inventoryReportPeriods()){
        const items=getEquipmentReportItems(period);
        for(const gen of inventory){const key=category+'_'+gen.id;if(!first.has(key)&&inventoryReportMatch(items,category,gen))first.set(key,period);}
    }
    return first;
}

function renderGeneratorsView() {
    const hoursTotals = generatorHoursTotals();
    const firstRefuels = generatorFirstRefuelDates();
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
            let resetBtn = document.getElementById('reset-gen-filters-btn');
            const hasFilters = (typeof hasAnyActiveExcelFilters === 'function' && hasAnyActiveExcelFilters('generators')) || 
                               generatorsFilters.model || generatorsFilters.subdivision || generatorsFilters.responsiblePerson || generatorsFilters.locationSubdivision || generatorsFilters.serialNumber;
            
            if (hasFilters) {
                if (!resetBtn) {
                    resetBtn = document.createElement('button');
                    resetBtn.id = 'reset-gen-filters-btn';
                    resetBtn.className = 'action-btn';
                    parentBar.insertBefore(resetBtn, addBtn);
                }
                resetBtn.style.cssText = 'background-color: #e67e22; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-size: 13px; font-weight: bold; margin-left: auto; margin-right: 10px; display: inline-flex; align-items: center; gap: 4px;';
                resetBtn.innerHTML = '<span>🔄</span> Скинути фільтри';
                resetBtn.onclick = () => {
                    generatorsFilters = { model: "", subdivision: "", responsiblePerson: "", locationSubdivision: "", serialNumber: "" };
                    if (typeof clearAllExcelFiltersForCategory === 'function') clearAllExcelFiltersForCategory('generators');
                    renderGeneratorsView();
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

    const efBtn = (colKey, title) => typeof renderExcelHeaderFilterButton === 'function' ? renderExcelHeaderFilterButton('generators', colKey, title) : '';

    wrapper.innerHTML = `
        ${inventoryPeriodToolbar()}
        <style>#generators-table th:nth-child(5),#generators-table td:nth-child(5){width:78px!important;min-width:78px!important;max-width:78px!important}#generators-table th:nth-child(6),#generators-table td:nth-child(6){width:46px!important;min-width:46px!important;max-width:46px!important}#generators-table th:nth-child(10),#generators-table td:nth-child(10){width:68px!important;min-width:68px!important;max-width:68px!important}#generators-table td:nth-child(5) input,#generators-table td:nth-child(6) input,#generators-table td:nth-child(10) input{min-width:0!important}#generators-table th:nth-child(11),#generators-table td:nth-child(11){width:78px!important;min-width:78px!important;white-space:normal!important;overflow:visible!important}</style>
        <datalist id="generator-service-options"><option value="КЕС"></option><option value="ІС 3122"></option><option value="ІС 3102"></option></datalist>
        <table id="generators-table" class="compact-base-table" style="width: 100%; border-collapse: collapse; background: white; font-size: 12px;">
            <thead>
                <tr style="background-color: #2e7d32; color: white;">
                    <th style="padding: 6px 4px; width: 35px;">№</th>
                    <th style="padding: 6px 4px; min-width: 190px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Модель</span>
                            ${efBtn('model', 'Модель')}
                        </div>
                        <input type="text" id="filter-gen-model" placeholder="Фільтр..." value="${generatorsFilters.model}" oninput="updateGenFilter('model', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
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
                    <th style="padding: 6px 4px; width: 54px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Oil</span>
                            ${efBtn('oilNorm10Days', 'Норма мастил')}
                        </div>
                    </th>
                    ${equipmentPlanningHeader('planningDays','Кількість днів','generators')}
                    ${equipmentPlanningHeader('motoHoursDay','Мотогодин на день','generators')}
                    <th style="padding:6px 4px;min-width:96px;white-space:normal"><span>Потрібно пального, л</span> ${efBtn('planningFuel','Потрібно пального, л')}</th>
                    <th style="padding:6px 2px;width:78px;min-width:78px;white-space:normal;overflow:visible;">№ А/Л${inventoryNumberedToggle('generators')}<input type="search" id="filter-gen-waybill" aria-label="Пошук за номером агрегатного листа" placeholder="Фільтр..." value="${escapeHtml(generatorsFilters.waybillNumber || '')}" oninput="updateGenFilter('waybillNumber',this.value)" style="display:block!important;width:100%;min-width:0;box-sizing:border-box;font-size:11px;margin-top:4px;height:21px"></th>
                    <th style="padding:6px 4px;min-width:100px;width:100px;white-space:normal!important;overflow:visible!important"><div style="display:flex;justify-content:center;align-items:center;gap:4px">Служба ${efBtn('service','Служба')}</div><input type="search" id="filter-gen-service" aria-label="Фільтр за службою" list="generator-service-options" placeholder="Фільтр..." value="${escapeHtml(generatorsFilters.service || '')}" oninput="updateGenFilter('service',this.value)" style="display:block!important;width:100%;min-width:0;box-sizing:border-box;font-size:11px;padding:2px;margin-top:3px;height:21px;border:1px solid #1b5e20;border-radius:2px"></th>
                    <th style="padding: 6px 4px; width: 90px; min-width: 90px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Підрозділ</span>
                            ${efBtn('subdivision', 'Підрозділ')}
                        </div>
                        <input type="text" id="filter-gen-sub" placeholder="Фільтр..." value="${generatorsFilters.subdivision}" oninput="updateGenFilter('subdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">Командир підрозділу ${efBtn('unitCommander', 'Командир підрозділу')}</th>
                    <th style="padding: 6px 4px; min-width: 130px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span>Мат. Відп. Особа</span>
                            ${efBtn('responsiblePerson', 'Відповідальна особа')}
                        </div>
                        <input type="text" id="filter-gen-resp" placeholder="Фільтр..." value="${generatorsFilters.responsiblePerson}" oninput="updateGenFilter('responsiblePerson', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 130px;">Моторист ${efBtn('motorist', 'Моторист')}</th>
                    <th style="padding: 6px 4px; width: 90px; min-width: 90px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 4px;">
                            <span style="white-space: normal;">Де знаходиться</span>
                            ${efBtn('locationSubdivision', 'Де знаходиться')}
                        </div>
                        <input type="text" id="filter-gen-loc" placeholder="Фільтр..." value="${generatorsFilters.locationSubdivision}" oninput="updateGenFilter('locationSubdivision', this.value)" style="width: 100%; font-size: 11px; padding: 2px; border-radius: 2px; border: 1px solid #1b5e20; box-sizing: border-box; margin-top: 2px;">
                    </th>
                    <th style="padding: 6px 4px; min-width: 120px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Серійний номер</span>
                            
                        </div>
                        <input type="search" id="filter-gen-serial" aria-label="Пошук за серійним номером" placeholder="Фільтр..." value="${String(generatorsFilters.serialNumber || '').replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" oninput="updateGenFilter('serialNumber', this.value)" style="width:100%;font-size:11px;padding:2px;border-radius:2px;border:1px solid #1b5e20;box-sizing:border-box;margin-top:2px">
                    </th>
                    <th style="width: 68px; padding: 6px 2px; overflow-wrap: anywhere;">Мотогодини<br></th>
                    <th style="padding: 6px 4px; min-width: 80px;">
                        <div style="display: flex; align-items: center; justify-content: center; gap: 2px;">
                            <span>Примітка</span>
                            
                        </div>
                    </th>
                    <th style="padding: 6px 4px; min-width: 180px;">Наказ/ Акт</th>
                    <th style="padding: 6px 4px; width: 60px;">Дія</th>
                </tr>
            </thead>
            <tbody id="generators-tbody"></tbody>
        </table>
        <datalist id="generators-model-datalist">
            ${defaultGeneratorsData.map(item => `<option value="${item.model}">`).join('')}
        </datalist>
    `;

    const tbody = document.getElementById('generators-tbody');
    if (!tbody) return;
    tbody.innerHTML = '';

    let list = getGeneratorsList().filter(item => window.isEquipmentVisibleInCurrentInventory?.(item) !== false).map(item => window.kesEquipmentView?.(item) ?? item);
    const orderActsByModel = new Map();
    for (const item of list) {
        const model = String(item.model ?? '').trim().toLowerCase();
        const orderAct = String(item.orderAct ?? '').trim();
        if (!model || !orderAct) continue;
        if (!orderActsByModel.has(model)) orderActsByModel.set(model, new Set());
        orderActsByModel.get(model).add(orderAct);
    }
    if(['max5Days','max10Days','max30Days'].includes(window.excelSortState?.generators?.colKey))window.excelSortState.generators=null;
    if (typeof applyCategoryExcelSort === 'function') {
        list = applyCategoryExcelSort(list, 'generators');
    }

    const waybillNumbers=generatorReportWaybills();
    if(window.excelFiltersState?.generators){for(const key of ['serialNumber','motoHours','note','max5Days','max10Days','max30Days'])delete window.excelFiltersState.generators[key];}
    const filtered = list.filter(item => {
        if(inventoryNumberedOnly('generators')&&!String(waybillNumbers.get(`Генератор_${item.id}`)||'').trim())return false;
        if(generatorsFilters.service&&!String(item.service||'').toLocaleLowerCase().includes(generatorsFilters.service.trim().toLocaleLowerCase()))return false;
        if(generatorsFilters.waybillNumber&&!String(waybillNumbers.get(`Генератор_${item.id}`)||'').toLocaleLowerCase().includes(generatorsFilters.waybillNumber.trim().toLocaleLowerCase()))return false;
        if (/знищ/ui.test(String(item.note || item.comment || ''))) return false;

        // Построковий текстовий пошук (швидкий)
        if (generatorsFilters.serialNumber && !String(item.serialNumber ?? '').toLocaleLowerCase().includes(generatorsFilters.serialNumber.trim().toLocaleLowerCase())) return false;
        if (generatorsFilters.model && !String(item.model || "").toLowerCase().includes(generatorsFilters.model.toLowerCase())) return false;
        if (generatorsFilters.subdivision && !String(item.subdivision || "").toLowerCase().includes(generatorsFilters.subdivision.toLowerCase())) return false;
        if (generatorsFilters.responsiblePerson && !String(item.responsiblePerson || "").toLowerCase().includes(generatorsFilters.responsiblePerson.toLowerCase())) return false;
        if (generatorsFilters.locationSubdivision && !String(item.locationSubdivision || "").toLowerCase().includes(generatorsFilters.locationSubdivision.toLowerCase())) return false;

        // Excel-фільтри (мультиселект чекбокси)
        if (typeof itemMatchesExcelFilters === 'function' && !itemMatchesExcelFilters(item, 'generators')) return false;

        return true;
    });


    filtered.forEach((item, index) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="text-align: center; padding: 3px 4px;">${index + 1}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" list="generators-model-datalist" value="${item.model || ''}" onchange="updateGeneratorProp(${item.id}, 'model', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.kw || ''}" oninput="updateGeneratorProp(${item.id}, 'kw', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.fuelType || ''}" oninput="updateGeneratorProp(${item.id}, 'fuelType', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; background-color: #fff9c4; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.consumption || ''}" oninput="updateGeneratorProp(${item.id}, 'consumption', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.oilNorm10Days || ''}" oninput="updateGeneratorProp(${item.id}, 'oilNorm10Days', this.value)"></td>
            <td style="padding:3px 4px"><input type="number" class="table-cell-input" min="0" step="1" aria-label="Кількість днів" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${escapeHtml(equipmentPlanningValues(item).planningDays)}" oninput="updateGeneratorProp(${item.id}, 'planningDays', this.value)"></td>
            <td style="padding:3px 4px"><input type="number" class="table-cell-input" min="0" max="24" step="0.1" aria-label="Мотогодин на день" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${escapeHtml(item.motoHoursDay ?? '')}" oninput="updateGeneratorProp(${item.id}, 'motoHoursDay', this.value)"></td>
            <td style="padding:3px 4px"><input type="text" class="table-cell-input" readonly aria-label="Потрібно пального, л" title="літ/год × мотогодин на день × кількість днів" data-planning-handler="updateGeneratorProp" data-planning-id="${item.id}" style="text-align:center;width:100%;box-sizing:border-box;padding:3px" value="${equipmentPlanningValues(item).planningFuel}"></td>
            <td style="text-align:center;padding:3px 2px;" title="Номер зі звіту по обладнанню">${inventoryWaybillInput("Генератор", item, waybillNumbers)}</td>
            <td style="padding:3px 4px;"><input type="text" class="table-cell-input" aria-label="Служба" list="generator-service-options" value="${escapeHtml(item.service || '')}" oninput="updateGeneratorProp(${item.id}, 'service', this.value)" style="width:100%;min-width:0;box-sizing:border-box;text-align:center;padding:3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.subdivision || ''}" oninput="updateGeneratorProp(${item.id}, 'subdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" aria-label="Командир підрозділу" value="${escapeHtml(item.unitCommander || '')}" oninput="updateGeneratorProp(${item.id}, 'unitCommander', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.responsiblePerson || ''}" oninput="updateGeneratorProp(${item.id}, 'responsiblePerson', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" aria-label="Моторист" value="${escapeHtml(item.motorist || '')}" oninput="updateGeneratorProp(${item.id}, 'motorist', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" style="text-align:center; width: 100%; box-sizing: border-box; padding: 3px;" value="${item.locationSubdivision || ''}" oninput="updateGeneratorProp(${item.id}, 'locationSubdivision', this.value)"></td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.serialNumber || ''}" oninput="updateGeneratorProp(${item.id}, 'serialNumber', this.value)" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td title="${firstRefuels.has(String(item.id)) ? 'Введено в експлуатацію (перша заправка): ' + firstRefuels.get(String(item.id)).split('-').reverse().join('.') : 'У звітах немає дати першої заправки'}">${escapeHtml(generatorHoursText(item, hoursTotals))}</td>
            <td style="padding: 3px 4px;"><input type="text" class="table-cell-input" value="${item.note || ''}" oninput="updateGeneratorProp(${item.id}, 'note', this.value); if(/знищ/ui.test(this.value)) { renderGeneratorsView(); }" style="width: 100%; box-sizing: border-box; padding: 3px;"></td>
            <td style="padding: 3px 4px;"><div style="display: flex; align-items: center; gap: 4px;"><input type="text" class="table-cell-input" aria-label="Наказ/ Акт" data-order-act-id="${Number(item.id)}" value="${(String(item.orderAct ?? '').trim() || getGeneratorOrderAct(item.model, orderActsByModel)).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}" oninput="updateGeneratorProp(${item.id}, 'orderAct', this.value); updateGeneratorOrderActLink(this)" style="flex: 1; min-width: 0; box-sizing: border-box; padding: 3px;"><a href="${generatorOrderActUrl(String(item.orderAct ?? '').trim() || getGeneratorOrderAct(item.model, orderActsByModel)).replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" target="_blank" rel="noopener noreferrer" title="Відкрити посилання" aria-label="Відкрити посилання" style="padding: 0 3px;"${generatorOrderActUrl(String(item.orderAct ?? '').trim() || getGeneratorOrderAct(item.model, orderActsByModel)) ? '' : ' hidden'}>↗</a></div></td>
            <td style="text-align: center; padding: 3px 4px;"><button class="delete-row-btn" style="padding: 2px 6px; font-size: 10px;" onclick="deleteGeneratorRow(${item.id})">Видалити</button>${window.kesEquipmentPublishButton?.('generators', item) || ''}</td>
        `;
        window.decorateKesEquipmentRow?.(tr, item);
        tbody.appendChild(tr);
    });
    window.showKesEquipmentNotice?.(tbody, getGeneratorsList());
}

function updateGenFilter(field, val) {
    generatorsFilters[field] = val;
    renderGeneratorsView();
    setTimeout(() => {
        const inputMap = { service: 'filter-gen-service', waybillNumber: 'filter-gen-waybill', model: 'filter-gen-model', subdivision: 'filter-gen-sub', responsiblePerson: 'filter-gen-resp', locationSubdivision: 'filter-gen-loc', serialNumber: 'filter-gen-serial' };
        const el = document.getElementById(inputMap[field]);
        if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    }, 0);
}

function updateGeneratorProp(id, prop, val) {
    let list = getGeneratorsList();
    const item = list.find(i => Number(i.id) === Number(id));
    if (item) {
        if (window.recordKesEquipmentChange?.(item, prop, val)) {
            saveGeneratorsList(list);
            if (prop === 'model') renderGeneratorsView();
            return;
        }
        item[prop] = val;
        if (prop === 'locationSubdivision') item.subdivision = val;
        const sharedFields = ['kw', 'fuelType', 'consumption', 'oilNorm10Days', 'orderAct'];
        const model = String(item.model ?? '').trim().toLowerCase();
        const sharedEdit = sharedFields.includes(prop);
        const matches = model && (prop === 'model' || sharedEdit)
            ? list.filter(other => other !== item && Boolean(other.kesOnly) === Boolean(item.kesOnly) && String(other.model ?? '').trim().toLowerCase() === model)
            : [];
        if (prop === 'model') {
            for (const field of sharedFields) {
                if (String(item[field] ?? '').trim()) continue;
                const values = new Set(matches.map(other => String(other[field] ?? '').trim()).filter(Boolean));
                if (values.size === 1) item[field] = values.values().next().value;
            }
        }
        if (['consumption','motoHoursDay'].includes(prop) && typeof applyEquipmentFuelLimits === 'function') {
            applyEquipmentFuelLimits(item, 12, true);
            updateEquipmentFuelLimitCells(item, 'updateGeneratorProp');
        }
        if (sharedEdit) {
            for (const duplicate of matches) {
                duplicate[prop] = val;
                if (prop === 'consumption' && typeof applyEquipmentFuelLimits === 'function') {
                    applyEquipmentFuelLimits(duplicate, 12, true);
                    updateEquipmentFuelLimitCells(duplicate, 'updateGeneratorProp');
                    if(typeof updateEquipmentPlanningCells==='function')updateEquipmentPlanningCells(duplicate,'updateGeneratorProp');
                }
                const cell = prop === 'orderAct'
                    ? document.querySelector?.(`#generators-tbody input[data-order-act-id="${Number(duplicate.id)}"]`)
                    : document.querySelector?.(`#generators-tbody input[oninput="updateGeneratorProp(${Number(duplicate.id)}, '${prop}', this.value)"]`);
                if (cell) {
                    cell.value = val;
                    if (prop === 'orderAct') updateGeneratorOrderActLink(cell);
                }
            }
        }
        if(typeof updateEquipmentPlanningCells==='function')updateEquipmentPlanningCells(item,'updateGeneratorProp');
        saveGeneratorsList(list);
        if (prop === 'model') renderGeneratorsView();
    }
}

function addGeneratorRow() {
    let list = getGeneratorsList();
    const newId = list.length > 0 ? Math.max(...list.map(i => i.id)) + 1 : 1;
    list.push({ id: newId, model: "", ...(window.isKesCabinetActive?.() ? {kesOnly: true} : {}), kw: "", fuelType: "", consumption: "", max5Days: "", max10Days: "", max30Days: "", motoHoursDay: "", oilNorm10Days: "", subdivision: window.isKesCabinetActive?.() ? "КЕС" : "", responsiblePerson: "", locationSubdivision: "", serialNumber: "", note: "" });
    saveGeneratorsList(list);
    renderGeneratorsView();
}

function deleteGeneratorRow(id) {
    if (!confirm("Ви впевнені, що хочете видалити цей запис?")) return;
    let list = getGeneratorsList();
    if (window.isKesCabinetActive?.()) {
        const item = list.find(row => Number(row.id) === Number(id));
        if (!item) return;
        item.kesHidden = true;
    } else {
        list = list.filter(i => Number(i.id) !== Number(id));
    }
    saveGeneratorsList(list);
    renderGeneratorsView();
}
