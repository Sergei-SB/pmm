// ==========================================
// МОДУЛЬ: УПРАВЛІННЯ ДОКУМЕНТАМИ ТА КОНСТРУКТОР А4 (documents.js)
// + ШАБЛОНИ ПО КОЖНОМУ З 5 ВИДІЛЕНИХ ФРАГМЕНТІВ ДОКУМЕНТА:
//   1) Верхня ліва шапка (leftHeader)
//   2) Верхня права шапка (rightHeader)
//   3) Заголовок документа (docTitle)
//   4) Основний текст документа (bodyText)
//   5) Хто підписав документ / Підписанти (signers)
// + Виділення фрагмента в завантаженому файлі -> Видалення (вирізання) з файла -> Збереження як шаблон + Вставка у блок А4
// ==========================================

const DOCS_STORAGE_KEY = 'saved_documents_v2';
const DOCS_TEMPLATES_STORAGE_KEY = 'doc_fragment_templates_v1';
const DOCS_IDB_NAME = 'DocumentsFilesDB_v1';
const DOCS_IDB_STORE = 'files';

let currentEditingDocId = null;
let savedSelectionRange = null;
let activeEditableBlockId = 'doc-ed-body-text';
let trackedAppRole = null;
let cutFromFileOnExtract = true;
let openTemplateManagerDrawer = {
    leftHeader: false,
    rightHeader: false,
    docTitle: false,
    bodyText: false,
    signers: false
};

const VALID_VEHICLE_CATEGORIES = [
    'Легкові автомобілі',
    'Вантажні автомобілі',
    'Вантажні автомобілі з AdBlue',
    'Позашляховики',
    'Мікроавтобуси',
    'Автомобілі з AdBlue',
    'Автомобілі з милями',
    'Штабні автомобілі',
    'Спецтехніка',
    'Мотоцикли',
    'Квадроцикли'
];

const FRAGMENT_META = {
    leftHeader: {
        key: 'leftHeader',
        title: 'Верхня ліва шапка',
        shortTitle: 'Ліва шапка',
        icon: '↖️',
        color: '#0284c7',
        bg: '#f0f9ff',
        border: '#bae6fd'
    },
    rightHeader: {
        key: 'rightHeader',
        title: 'Верхня права шапка',
        shortTitle: 'Права шапка',
        icon: '↗️',
        color: '#16a34a',
        bg: '#f0fdf4',
        border: '#bbf7d0'
    },
    docTitle: {
        key: 'docTitle',
        title: 'Заголовок документа',
        shortTitle: 'Заголовок',
        icon: '🎯',
        color: '#6d28d9',
        bg: '#f5f3ff',
        border: '#ddd6fe'
    },
    bodyText: {
        key: 'bodyText',
        title: 'Основний текст документа',
        shortTitle: 'Основний текст',
        icon: '📝',
        color: '#0f766e',
        bg: '#f0fdfa',
        border: '#99f6e4'
    },
    signers: {
        key: 'signers',
        title: 'Хто підписав документ',
        shortTitle: 'Підписанти',
        icon: '👤',
        color: '#b45309',
        bg: '#fffbeb',
        border: '#fde68a'
    }
};

const WORD_FONTS_LIST = [
    { label: 'Times New Roman (Стандарт Word)', value: "'Times New Roman', Times, serif" },
    { label: 'Calibri (Стандарт Word)', value: "Calibri, 'Segoe UI', sans-serif" },
    { label: 'Calibri Light', value: "'Calibri Light', Calibri, sans-serif" },
    { label: 'Arial', value: "Arial, Helvetica, sans-serif" },
    { label: 'Arial Narrow', value: "'Arial Narrow', Arial, sans-serif" },
    { label: 'Arial Black', value: "'Arial Black', Gadget, sans-serif" },
    { label: 'Cambria', value: "Cambria, Georgia, serif" },
    { label: 'Georgia', value: "Georgia, serif" },
    { label: 'Verdana', value: "Verdana, Geneva, sans-serif" },
    { label: 'Tahoma', value: "Tahoma, Geneva, sans-serif" },
    { label: 'Trebuchet MS', value: "'Trebuchet MS', Helvetica, sans-serif" },
    { label: 'Segoe UI', value: "'Segoe UI', Tahoma, Geneva, sans-serif" },
    { label: 'Garamond', value: "Garamond, 'Times New Roman', serif" },
    { label: 'Book Antiqua', value: "'Book Antiqua', Palatino, serif" },
    { label: 'Palatino Linotype', value: "'Palatino Linotype', 'Book Antiqua', Palatino, serif" },
    { label: 'Bookman Old Style', value: "'Bookman Old Style', serif" },
    { label: 'Century Gothic', value: "'Century Gothic', AppleGothic, sans-serif" },
    { label: 'Franklin Gothic Medium', value: "'Franklin Gothic Medium', Arial, sans-serif" },
    { label: 'Candara', value: "Candara, Calibri, sans-serif" },
    { label: 'Constantia', value: "Constantia, Georgia, serif" },
    { label: 'Corbel', value: "Corbel, Calibri, sans-serif" },
    { label: 'Sylfaen', value: "Sylfaen, 'Times New Roman', serif" },
    { label: 'Courier New', value: "'Courier New', Courier, monospace" },
    { label: 'Consolas', value: "Consolas, 'Courier New', monospace" },
    { label: 'Lucida Console', value: "'Lucida Console', Monaco, monospace" },
    { label: 'Lucida Sans Unicode', value: "'Lucida Sans Unicode', 'Lucida Grande', sans-serif" },
    { label: 'Microsoft Sans Serif', value: "'Microsoft Sans Serif', Arial, sans-serif" },
    { label: 'Impact', value: "Impact, Charcoal, sans-serif" },
    { label: 'Comic Sans MS', value: "'Comic Sans MS', cursive, sans-serif" },
    { label: 'Monotype Corsiva', value: "'Monotype Corsiva', 'Apple Chancery', cursive" },
    { label: 'Roboto', value: "Roboto, Arial, sans-serif" },
    { label: 'Open Sans', value: "'Open Sans', Arial, sans-serif" },
    { label: 'Montserrat', value: "Montserrat, Arial, sans-serif" }
];

let docLayoutState = getDefaultLayoutState();

function getDefaultLayoutState() {
    return {
        pageMargins: {
            top: 20,
            bottom: 20,
            left: 25,
            right: 18,
            headersGap: 16
        },
        leftHeader: {
            text: 'Міністерство оборони України\nВійськова частина А0000',
            html: '',
            x: 0,
            y: 0,
            width: 240,
            rotate: 0,
            fontFamily: "'Times New Roman', serif",
            fontSize: 12,
            lineHeight: 1.25,
            bold: false,
            italic: false,
            underline: false,
            align: 'center'
        },
        rightHeader: {
            text: 'Командиру військової частини А0000\n___________________________',
            html: '',
            x: 0,
            y: 0,
            width: 250,
            rotate: 0,
            fontFamily: "'Times New Roman', serif",
            fontSize: 12,
            lineHeight: 1.25,
            bold: false,
            italic: false,
            underline: false,
            align: 'right'
        },
        docTitle: {
            text: 'РАПОРТ',
            html: '',
            x: 0,
            y: 0,
            gapFromHeaders: 22,
            gapToBody: 18,
            fontFamily: "'Times New Roman', serif",
            fontSize: 16,
            lineHeight: 1.3,
            bold: true,
            italic: false,
            underline: false,
            align: 'center'
        },
        bodyStyle: {
            fontFamily: "'Times New Roman', serif",
            fontSize: 14,
            lineHeight: 1.35,
            bold: false,
            italic: false,
            underline: false,
            align: 'justify',
            paddingLeft: 0,
            paddingRight: 0
        },
        signers: {
            fontFamily: "'Times New Roman', serif",
            fontSize: 13,
            lineHeight: 1.25,
            bold: false,
            italic: false,
            underline: false,
            gapFromBody: 28,
            colGap: 16,
            rowGap: 10,
            rows: [
                { role: 'Начальник служби ПММ', name: 'Іван ІВАНЕНКО', roleHtml: '', nameHtml: '' }
            ]
        },
        signature: {
            dataUrl: '',
            originalDataUrl: '',
            x: 260,
            y: 420,
            width: 160,
            rotate: 0,
            colorMode: 'original',
            threshold: 215
        }
    };
}

// ==========================================
// СХОВИЩЕ ШАБЛОНІВ ПО КОЖНОМУ З 5 ФРАГМЕНТІВ
// ==========================================

function getDefaultFragmentTemplates() {
    return {
        leftHeader: [
            {
                id: 'tpl_lh_1',
                name: 'МОУ — Військова частина А0000',
                sourceDoc: 'Стандартний зразок',
                text: 'Міністерство оборони України\nВійськова частина А0000',
                html: 'Міністерство оборони України<br>Військова частина А0000',
                date: '11.10.2026'
            },
            {
                id: 'tpl_lh_2',
                name: 'Кутовий штамп з вих. номером',
                sourceDoc: 'Службовий бланк',
                text: 'ЗБРОЙНІ СИЛИ УКРАЇНИ\nВійськова частина А0000\n«___» __________ 2026 р.\n№ ______/____',
                html: '<b>ЗБРОЙНІ СИЛИ УКРАЇНИ</b><br>Військова частина А0000<br>«___» __________ 2026 р.<br>№ ______/____',
                date: '11.10.2026'
            }
        ],
        rightHeader: [
            {
                id: 'tpl_rh_1',
                name: 'ЗАТВЕРДЖУЮ — Командир в/ч',
                sourceDoc: 'Стандартний зразок',
                text: 'ЗАТВЕРДЖУЮ\nКомандир військової частини\n________________ Ім\'я ПРІЗВИЩЕ\n"___" ____________ 2026 р.',
                html: '<b>ЗАТВЕРДЖУЮ</b><br>Командир військової частини<br>________________ Ім\'я ПРІЗВИЩЕ<br>"___" ____________ 2026 р.',
                date: '11.10.2026'
            },
            {
                id: 'tpl_rh_2',
                name: 'Командиру військової частини (Адресат рапорту)',
                sourceDoc: 'Рапорт ПММ',
                text: 'Командиру військової частини А0000\n___________________________\n(звання, прізвище, ініціали)',
                html: 'Командиру військової частини А0000<br>___________________________<br><span style="font-size:10pt;">(звання, прізвище, ініціали)</span>',
                date: '11.10.2026'
            }
        ],
        docTitle: [
            {
                id: 'tpl_dt_1',
                name: 'РАПОРТ',
                sourceDoc: 'Рапорт на ПММ',
                text: 'РАПОРТ',
                html: '<b>РАПОРТ</b>',
                date: '11.10.2026'
            },
            {
                id: 'tpl_dt_2',
                name: 'НАКАЗ',
                sourceDoc: 'Наказ командира',
                text: 'НАКАЗ\nкомандира військової частини А0000',
                html: '<b>НАКАЗ</b><br>командира військової частини А0000',
                date: '11.10.2026'
            },
            {
                id: 'tpl_dt_3',
                name: 'АКТ списання пально-мастильних матеріалів',
                sourceDoc: 'Акт ПММ',
                text: 'АКТ\nсписання пально-мастильних матеріалів',
                html: '<b>АКТ</b><br>списання пально-мастильних матеріалів',
                date: '11.10.2026'
            },
            {
                id: 'tpl_dt_4',
                name: 'ДОВІДКА-ДОПОВІДЬ',
                sourceDoc: 'Довідка служби ПММ',
                text: 'ДОВІДКА-ДОПОВІДЬ',
                html: '<b>ДОВІДКА-ДОПОВІДЬ</b>',
                date: '11.10.2026'
            }
        ],
        bodyText: [
            {
                id: 'tpl_bt_1',
                name: 'Клопотання про виділення ПММ',
                sourceDoc: 'Рапорт на отримання ПММ',
                text: 'Прошу Вашого клопотання перед вищим командуванням щодо виділення пально-мастильних матеріалів для забезпечення виконання бойових завдань підрозділом у повному обсязі.\n\nРозрахунок потреби додається.',
                html: 'Прошу Вашого клопотання перед вищим командуванням щодо виділення пально-мастильних матеріалів для забезпечення виконання бойових завдань підрозділом у повному обсязі.<br><br>Розрахунок потреби додається.',
                date: '11.10.2026'
            },
            {
                id: 'tpl_bt_2',
                name: 'Доповідь про витрату пального за декаду',
                sourceDoc: 'Звіт за 10 днів',
                text: 'Доповідаю, що за звітний десятиденний період особовим складом та автомобільною технікою підрозділу було виконано бойові завдання згідно з бойовими розпорядженнями.\n\nФактична витрата пально-мастильних матеріалів відповідає встановленим нормам та підтверджується дорожніми листами.',
                html: 'Доповідаю, що за звітний десятиденний період особовим складом та автомобільною технікою підрозділу було виконано бойові завдання згідно з бойовими розпорядженнями.<br><br>Фактична витрата пально-мастильних матеріалів відповідає встановленим нормам та підтверджується дорожніми листами.',
                date: '11.10.2026'
            }
        ],
        signers: [
            {
                id: 'tpl_sg_1',
                name: 'Командир підрозділу — Ім\'я ПРІЗВИЩЕ',
                sourceDoc: 'Стандартний зразок',
                rows: [
                    { role: 'Командир підрозділу', name: 'Ім\'я ПРІЗВИЩЕ', roleHtml: 'Командир підрозділу', nameHtml: 'Ім\'я ПРІЗВИЩЕ' }
                ],
                date: '11.10.2026'
            },
            {
                id: 'tpl_sg_2',
                name: 'Начальник служби ПММ + Командир роти РМТЗ',
                sourceDoc: 'Зведений звіт ПММ',
                rows: [
                    { role: 'Начальник служби ПММ військової частини А0000', name: 'майор Іван ІВАНЕНКО', roleHtml: 'Начальник служби ПММ військової частини А0000', nameHtml: 'майор Іван ІВАНЕНКО' },
                    { role: 'Командир роти матеріально-технічного забезпечення', name: 'капітан Петро ПЕТРЕНКО', roleHtml: 'Командир роти матеріально-технічного забезпечення', nameHtml: 'капітан Петро ПЕТРЕНКО' }
                ],
                date: '11.10.2026'
            }
        ]
    };
}

function getFragmentTemplatesStore() {
    try {
        const raw = localStorage.getItem(DOCS_TEMPLATES_STORAGE_KEY);
        if (!raw) {
            const def = getDefaultFragmentTemplates();
            localStorage.setItem(DOCS_TEMPLATES_STORAGE_KEY, JSON.stringify(def));
            return def;
        }
        const parsed = JSON.parse(raw);
        const def = getDefaultFragmentTemplates();
        return {
            leftHeader: Array.isArray(parsed.leftHeader) ? parsed.leftHeader : def.leftHeader,
            rightHeader: Array.isArray(parsed.rightHeader) ? parsed.rightHeader : def.rightHeader,
            docTitle: Array.isArray(parsed.docTitle) ? parsed.docTitle : def.docTitle,
            bodyText: Array.isArray(parsed.bodyText) ? parsed.bodyText : def.bodyText,
            signers: Array.isArray(parsed.signers) ? parsed.signers : def.signers
        };
    } catch (e) {
        return getDefaultFragmentTemplates();
    }
}

function saveFragmentTemplatesStore(store) {
    try {
        localStorage.setItem(DOCS_TEMPLATES_STORAGE_KEY, JSON.stringify(store));
    } catch (e) {
        console.error('Помилка збереження шаблонів фрагментів:', e);
    }
}

function getCurrentDocNameForTemplate() {
    const inp = document.getElementById('doc-editor-name-input');
    if (inp && inp.value.trim()) return inp.value.trim();
    if (currentEditingDocId) {
        const docs = getSavedDocumentsList();
        const found = docs.find(d => d.id === currentEditingDocId);
        if (found) return found.name || found.title || 'Документ';
    }
    return 'Документ';
}

function buildAutoTemplateName(rawText, fallbackLabel) {
    const clean = String(rawText || '')
        .replace(/\s+/g, ' ')
        .trim();
    if (!clean) return `${fallbackLabel} (${new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })})`;
    return clean.length > 42 ? clean.slice(0, 42) + '…' : clean;
}

function showDocToast(message, bgColor = '#16a34a') {
    let old = document.getElementById('doc-template-toast');
    if (old) old.remove();

    const toast = document.createElement('div');
    toast.id = 'doc-template-toast';
    toast.style.cssText = `
        position: fixed;
        bottom: 24px;
        right: 24px;
        background: ${bgColor};
        color: #ffffff;
        padding: 12px 18px;
        border-radius: 10px;
        font-size: 13px;
        font-weight: 700;
        box-shadow: 0 8px 25px rgba(0,0,0,0.28);
        z-index: 999999;
        max-width: 440px;
        line-height: 1.4;
        transition: opacity 0.25s ease;
    `;
    toast.innerHTML = message;
    document.body.appendChild(toast);

    setTimeout(() => {
        if (toast.parentElement) {
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 260);
        }
    }, 3200);
}

// Розбір виділеного тексту у підписанти (Посада/звання зліва + Ім'я ПРІЗВИЩЕ справа)
function parseTextIntoSignerRows(rawText) {
    const lines = String(rawText || '')
        .split(/\r?\n/)
        .map(l => l.trim())
        .filter(Boolean);

    if (lines.length === 0) {
        return [{ role: 'Командир підрозділу', name: "Ім'я ПРІЗВИЩЕ", roleHtml: 'Командир підрозділу', nameHtml: "Ім'я ПРІЗВИЩЕ" }];
    }

    const rows = [];
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        // Якщо в рядку є табуляція або 2+ пробіли або тире між посадою та ПІБ
        const tabOrMultiSpace = line.split(/\t+|\s{2,}/).map(s => s.trim()).filter(Boolean);
        if (tabOrMultiSpace.length >= 2) {
            const namePart = tabOrMultiSpace.pop();
            const rolePart = tabOrMultiSpace.join(' ');
            rows.push({
                role: rolePart,
                name: namePart,
                roleHtml: escapeHtml(rolePart),
                nameHtml: escapeHtml(namePart)
            });
            continue;
        }

        // Якщо 2 рядки підряд (перший — посада, другий — звання/ПІБ, і в них немає табуляції)
        if (lines.length === 2 && i === 0 && !lines[1].match(/\t+|\s{2,}/)) {
            rows.push({
                role: lines[0],
                name: lines[1],
                roleHtml: escapeHtml(lines[0]),
                nameHtml: escapeHtml(lines[1])
            });
            break;
        }

        // Спробуємо відокремити останні 2 слова (Ім'я ПРІЗВИЩЕ), якщо рядок довгий
        const words = line.split(/\s+/);
        if (words.length >= 4) {
            const namePart = words.slice(-2).join(' ');
            const rolePart = words.slice(0, -2).join(' ');
            rows.push({
                role: rolePart,
                name: namePart,
                roleHtml: escapeHtml(rolePart),
                nameHtml: escapeHtml(namePart)
            });
        } else {
            rows.push({
                role: line,
                name: '',
                roleHtml: escapeHtml(line),
                nameHtml: ''
            });
        }
    }

    return rows;
}

// ==========================================
// ВИРІЗАННЯ ВИДІЛЕНОГО ФРАГМЕНТА З ФАЙЛА ТА ДОДАВАННЯ ЯК ШАБЛОНУ
// ==========================================

window.toggleCutFromFileMode = function (checked) {
    cutFromFileOnExtract = !!checked;
    const chk1 = document.getElementById('chk-cut-from-file-top');
    const chk2 = document.getElementById('chk-cut-from-file-float');
    if (chk1) chk1.checked = cutFromFileOnExtract;
    if (chk2) chk2.checked = cutFromFileOnExtract;
};

// Отримує виділений користувачем фрагмент на аркуші А4 (або у відкритому файлі) і за потреби видаляє його з файла
function extractSelectedFragmentFromSheet(shouldDeleteFromFile) {
    let range = null;
    const sel = window.getSelection();
    const sheet = document.getElementById('a4-paper-sheet');

    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
        const r = sel.getRangeAt(0);
        if (sheet && sheet.contains(r.commonAncestorContainer)) {
            range = r;
        }
    }

    if (!range && savedSelectionRange && !savedSelectionRange.collapsed) {
        if (sheet && sheet.contains(savedSelectionRange.commonAncestorContainer)) {
            range = savedSelectionRange;
        }
    }

    if (!range) return null;

    const text = range.toString().trim();
    if (!text) return null;

    const tempDiv = document.createElement('div');
    tempDiv.appendChild(range.cloneContents());
    const html = tempDiv.innerHTML.trim() || escapeHtml(text).replace(/\n/g, '<br>');

    if (shouldDeleteFromFile) {
        const ancestorEl = range.commonAncestorContainer.nodeType === 1
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement;
        const editableParent = ancestorEl ? ancestorEl.closest('[contenteditable="true"]') : null;

        range.deleteContents();

        // Очищуємо порожні обгортки або зайві переноси рядків, що залишилися після видалення
        if (editableParent) {
            editableParent.querySelectorAll('div, p, span').forEach(node => {
                const rawTxt = (node.textContent || '').replace(/\u00A0/g, '').trim();
                if (!rawTxt && !node.querySelector('img, table')) {
                    node.remove();
                }
            });
            // Прибираємо початкові порожні <br>
            while (editableParent.firstChild && editableParent.firstChild.nodeName === 'BR') {
                editableParent.firstChild.remove();
            }
        }

        if (sel) sel.removeAllRanges();
        savedSelectionRange = null;
        hideFloatingSelectionToolbar();

        // Оновлюємо стан після вирізання з файла
        syncAllRichBlocksToState();
    }

    return { text, html };
}

// Головна функція: бере виділений у файлі фрагмент -> видаляє з файла -> додає як шаблон -> вставляє у відповідний блок документа
window.extractSelectionToFragmentTemplate = function (fragmentKey, forceCut = null) {
    const doCut = forceCut !== null ? forceCut : cutFromFileOnExtract;
    const extracted = extractSelectedFragmentFromSheet(doCut);

    if (!extracted || !extracted.text) {
        showDocToast('⚠️ Спочатку виділіть мишкою потрібний фрагмент тексту на аркуші А4 (у файлі)!', '#d97706');
        return;
    }

    const meta = FRAGMENT_META[fragmentKey];
    const store = getFragmentTemplatesStore();
    const customNameInput = document.getElementById(`tpl-custom-name-${fragmentKey}`);
    const customName = customNameInput && customNameInput.value.trim()
        ? customNameInput.value.trim()
        : buildAutoTemplateName(extracted.text, meta.shortTitle);

    const sourceDoc = getCurrentDocNameForTemplate();
    const newTplId = `tpl_${fragmentKey}_${Date.now()}`;

    if (fragmentKey === 'signers') {
        const parsedRows = parseTextIntoSignerRows(extracted.text);
        const newTpl = {
            id: newTplId,
            name: customName,
            sourceDoc: sourceDoc,
            rows: parsedRows,
            date: new Date().toLocaleDateString('uk-UA')
        };
        store.signers.unshift(newTpl);
        saveFragmentTemplatesStore(store);

        // Вставляємо у блок підписантів на аркуші
        docLayoutState.signers.rows = parsedRows.map(r => ({ ...r }));
        renderSignerRowsSidebarAndSheet();
    } else if (fragmentKey === 'bodyText') {
        const newTpl = {
            id: newTplId,
            name: customName,
            sourceDoc: sourceDoc,
            text: extracted.text,
            html: extracted.html,
            date: new Date().toLocaleDateString('uk-UA')
        };
        store.bodyText.unshift(newTpl);
        saveFragmentTemplatesStore(store);

        const bodyEl = document.getElementById('doc-ed-body-text');
        const bodyInp = document.getElementById('inp-body-text');
        // Якщо ми вирізали весь текст або частину — оновлюємо поле бічної панелі
        if (bodyEl && bodyInp) {
            bodyInp.value = bodyEl.innerText;
        }
    } else {
        // leftHeader, rightHeader, docTitle
        const newTpl = {
            id: newTplId,
            name: customName,
            sourceDoc: sourceDoc,
            text: extracted.text,
            html: extracted.html,
            date: new Date().toLocaleDateString('uk-UA')
        };
        store[fragmentKey].unshift(newTpl);
        saveFragmentTemplatesStore(store);

        // Вставляємо у відповідний блок А4
        docLayoutState[fragmentKey].text = extracted.text;
        docLayoutState[fragmentKey].html = extracted.html;

        const elMap = {
            leftHeader: { sheetId: 'doc-ed-left-header', inpId: 'inp-left-header' },
            rightHeader: { sheetId: 'doc-ed-right-header', inpId: 'inp-right-header' },
            docTitle: { sheetId: 'doc-ed-title', inpId: 'inp-doc-title' }
        };
        const targetIds = elMap[fragmentKey];
        if (targetIds) {
            const sheetEl = document.getElementById(targetIds.sheetId);
            if (sheetEl) sheetEl.innerHTML = extracted.html;
            const sideInp = document.getElementById(targetIds.inpId);
            if (sideInp) sideInp.value = extracted.text;
        }
    }

    // Оновлюємо також поле основного тексту в сайдбарі після вирізання з файла
    const bodyElAfter = document.getElementById('doc-ed-body-text');
    const bodyInpAfter = document.getElementById('inp-body-text');
    if (bodyElAfter && bodyInpAfter) {
        bodyInpAfter.value = bodyElAfter.innerText;
    }

    if (customNameInput) customNameInput.value = '';
    refreshAllFragmentTemplateWidgets();

    showDocToast(
        `${doCut ? '✂️ Вирізано з файла' : '📋 Скопійовано з файла'}, перенесено у «${meta.shortTitle}» та збережено як шаблон!`,
        meta.color
    );
};

// Збереження поточного вмісту фрагмента (блоку) як нового шаблону
window.saveCurrentBlockAsTemplate = function (fragmentKey) {
    const meta = FRAGMENT_META[fragmentKey];
    const store = getFragmentTemplatesStore();
    const customNameInput = document.getElementById(`tpl-custom-name-${fragmentKey}`);
    const sourceDoc = getCurrentDocNameForTemplate();
    const newTplId = `tpl_${fragmentKey}_${Date.now()}`;

    if (fragmentKey === 'signers') {
        const currentRows = (docLayoutState.signers.rows || []).map((r, idx) => {
            const roleCell = document.getElementById(`signer-role-${idx}`);
            const nameCell = document.getElementById(`signer-name-${idx}`);
            return {
                role: roleCell ? roleCell.innerText.trim() : (r.role || ''),
                name: nameCell ? nameCell.innerText.trim() : (r.name || ''),
                roleHtml: roleCell ? roleCell.innerHTML : (r.roleHtml || escapeHtml(r.role || '')),
                nameHtml: nameCell ? nameCell.innerHTML : (r.nameHtml || escapeHtml(r.name || ''))
            };
        }).filter(r => r.role || r.name);

        if (currentRows.length === 0) {
            showDocToast('⚠️ Блок підписантів порожній!', '#dc2626');
            return;
        }

        const autoTitle = currentRows.map(r => `${r.role} ${r.name}`.trim()).join(' | ');
        const tplName = (customNameInput && customNameInput.value.trim())
            ? customNameInput.value.trim()
            : buildAutoTemplateName(autoTitle, 'Підписанти');

        store.signers.unshift({
            id: newTplId,
            name: tplName,
            sourceDoc: sourceDoc,
            rows: currentRows,
            date: new Date().toLocaleDateString('uk-UA')
        });
        saveFragmentTemplatesStore(store);
    } else if (fragmentKey === 'bodyText') {
        const bodyEl = document.getElementById('doc-ed-body-text');
        const text = bodyEl ? bodyEl.innerText.trim() : '';
        const html = bodyEl ? bodyEl.innerHTML.trim() : '';

        if (!text) {
            showDocToast('⚠️ Основний текст документа порожній!', '#dc2626');
            return;
        }

        const tplName = (customNameInput && customNameInput.value.trim())
            ? customNameInput.value.trim()
            : buildAutoTemplateName(text, 'Основний текст');

        store.bodyText.unshift({
            id: newTplId,
            name: tplName,
            sourceDoc: sourceDoc,
            text: text,
            html: html,
            date: new Date().toLocaleDateString('uk-UA')
        });
        saveFragmentTemplatesStore(store);
    } else {
        syncRichBlockToState(fragmentKey);
        const block = docLayoutState[fragmentKey];
        const text = (block.text || '').trim();
        const html = (block.html || escapeHtml(text).replace(/\n/g, '<br>')).trim();

        if (!text) {
            showDocToast(`⚠️ Блок «${meta.title}» порожній!`, '#dc2626');
            return;
        }

        const tplName = (customNameInput && customNameInput.value.trim())
            ? customNameInput.value.trim()
            : buildAutoTemplateName(text, meta.shortTitle);

        store[fragmentKey].unshift({
            id: newTplId,
            name: tplName,
            sourceDoc: sourceDoc,
            text: text,
            html: html,
            date: new Date().toLocaleDateString('uk-UA')
        });
        saveFragmentTemplatesStore(store);
    }

    if (customNameInput) customNameInput.value = '';
    refreshAllFragmentTemplateWidgets();
    showDocToast(`💾 Шаблон збережено у розділ «${meta.title}»!`, meta.color);
};

// Застосування збереженого шаблону до фрагмента на аркуші А4
window.applyFragmentTemplateById = function (fragmentKey, tplId, appendMode = false) {
    if (!tplId) return;
    const store = getFragmentTemplatesStore();
    const list = store[fragmentKey] || [];
    const tpl = list.find(t => t.id === tplId);
    if (!tpl) return;

    const meta = FRAGMENT_META[fragmentKey];

    if (fragmentKey === 'signers') {
        const rowsToApply = Array.isArray(tpl.rows) && tpl.rows.length
            ? tpl.rows.map(r => ({
                role: r.role || '',
                name: r.name || '',
                roleHtml: r.roleHtml || escapeHtml(r.role || ''),
                nameHtml: r.nameHtml || escapeHtml(r.name || '')
            }))
            : parseTextIntoSignerRows(tpl.text || '');

        if (appendMode) {
            docLayoutState.signers.rows.push(...rowsToApply);
        } else {
            docLayoutState.signers.rows = rowsToApply;
        }
        renderSignerRowsSidebarAndSheet();
    } else if (fragmentKey === 'bodyText') {
        const bodyEl = document.getElementById('doc-ed-body-text');
        const bodyInp = document.getElementById('inp-body-text');
        const htmlContent = tpl.html || escapeHtml(tpl.text || '').replace(/\n/g, '<br>');

        if (bodyEl) {
            if (appendMode && bodyEl.innerText.trim()) {
                bodyEl.innerHTML = bodyEl.innerHTML + '<br><br>' + htmlContent;
            } else {
                bodyEl.innerHTML = htmlContent;
            }
        }
        if (bodyInp && bodyEl) {
            bodyInp.value = bodyEl.innerText;
        }
    } else {
        docLayoutState[fragmentKey].text = tpl.text || '';
        docLayoutState[fragmentKey].html = tpl.html || escapeHtml(tpl.text || '').replace(/\n/g, '<br>');

        const elMap = {
            leftHeader: { sheetId: 'doc-ed-left-header', inpId: 'inp-left-header' },
            rightHeader: { sheetId: 'doc-ed-right-header', inpId: 'inp-right-header' },
            docTitle: { sheetId: 'doc-ed-title', inpId: 'inp-doc-title' }
        };
        const target = elMap[fragmentKey];
        if (target) {
            const sheetEl = document.getElementById(target.sheetId);
            if (sheetEl) sheetEl.innerHTML = docLayoutState[fragmentKey].html;
            const sideInp = document.getElementById(target.inpId);
            if (sideInp) sideInp.value = docLayoutState[fragmentKey].text;
        }
    }

    showDocToast(`✅ Застосовано шаблон «${escapeHtml(tpl.name)}» (${meta.shortTitle})`, meta.color);
};

// Видалення шаблону зі списку фрагмента
window.deleteFragmentTemplateById = function (fragmentKey, tplId) {
    const store = getFragmentTemplatesStore();
    if (!Array.isArray(store[fragmentKey])) return;
    store[fragmentKey] = store[fragmentKey].filter(t => t.id !== tplId);
    saveFragmentTemplatesStore(store);
    refreshAllFragmentTemplateWidgets();
    const modal = document.getElementById('all-fragment-templates-modal');
    if (modal) renderAllFragmentTemplatesModalContent();
    showDocToast('🗑️ Шаблон видалено зі списку', '#dc2626');
};

// Перейменування шаблону
window.renameFragmentTemplateById = function (fragmentKey, tplId, newName) {
    const store = getFragmentTemplatesStore();
    const list = store[fragmentKey] || [];
    const target = list.find(t => t.id === tplId);
    if (!target) return;
    target.name = String(newName || '').trim() || 'Шаблон';
    saveFragmentTemplatesStore(store);
    refreshAllFragmentTemplateWidgets();
};

window.toggleTemplateDrawer = function (fragmentKey) {
    openTemplateManagerDrawer[fragmentKey] = !openTemplateManagerDrawer[fragmentKey];
    refreshFragmentTemplateWidget(fragmentKey);
};

// Генерація HTML-блоку управління шаблонами для конкретного фрагмента в лівій панелі
function buildFragmentTemplateBoxHtml(fragmentKey) {
    const meta = FRAGMENT_META[fragmentKey];
    const store = getFragmentTemplatesStore();
    const list = store[fragmentKey] || [];
    const isOpen = !!openTemplateManagerDrawer[fragmentKey];

    const optionsHtml = list.length === 0
        ? `<option value="">— Немає збережених шаблонів (0) —</option>`
        : `<option value="">📂 Обрати збережений шаблон (${list.length})...</option>` +
          list.map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)} [${escapeHtml(t.sourceDoc || 'Документ')}]</option>`).join('');

    const extraAppendBtn = (fragmentKey === 'signers' || fragmentKey === 'bodyText')
        ? `<button type="button"
                onclick="const s=document.getElementById('tpl-select-${fragmentKey}'); if(s && s.value) applyFragmentTemplateById('${fragmentKey}', s.value, true);"
                style="background:#0284c7; color:#fff; border:none; border-radius:4px; padding:4px 8px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;"
                title="Додати вміст обраного шаблону до вже існуючого">
                ➕ Додати
           </button>`
        : '';

    const drawerItemsHtml = list.length === 0
        ? `<div style="font-size:11px; color:#64748b; text-align:center; padding:6px;">У цій категорії ще немає шаблонів. Виділіть текст у файлі та натисніть «✂️ З файла в шаблон».</div>`
        : list.map((t, idx) => {
            const previewText = fragmentKey === 'signers'
                ? (t.rows || []).map(r => `${r.role} — ${r.name}`).join('; ')
                : (t.text || '');
            return `
                <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:5px; padding:6px 8px; margin-bottom:5px; font-size:11px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:4px; margin-bottom:3px;">
                        <input type="text" value="${escapeHtml(t.name)}"
                            onchange="renameFragmentTemplateById('${fragmentKey}', '${t.id}', this.value)"
                            style="flex:1; font-weight:700; color:#0f172a; background:#fff; border:1px solid #cbd5e1; border-radius:4px; padding:2px 5px; font-size:11px;"
                            title="Назва шаблону (можна змінити)" />
                        <button type="button" onclick="applyFragmentTemplateById('${fragmentKey}', '${t.id}', false)"
                            style="background:#16a34a; color:#fff; border:none; border-radius:4px; padding:3px 7px; font-size:10px; font-weight:700; cursor:pointer;">
                            Вставити
                        </button>
                        ${(fragmentKey === 'signers' || fragmentKey === 'bodyText') ? `
                            <button type="button" onclick="applyFragmentTemplateById('${fragmentKey}', '${t.id}', true)"
                                style="background:#0284c7; color:#fff; border:none; border-radius:4px; padding:3px 6px; font-size:10px; font-weight:700; cursor:pointer;"
                                title="Додати до поточного">
                                +
                            </button>
                        ` : ''}
                        <button type="button" onclick="deleteFragmentTemplateById('${fragmentKey}', '${t.id}')"
                            style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:3px 6px; font-size:10px; font-weight:700; cursor:pointer;"
                            title="Видалити шаблон">
                            🗑️
                        </button>
                    </div>
                    <div style="color:#475569; font-size:10px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;" title="${escapeHtml(previewText)}">
                        📄 <i>${escapeHtml(t.sourceDoc || 'Документ')}:</i> ${escapeHtml(previewText)}
                    </div>
                </div>
            `;
        }).join('');

    return `
        <div style="background:#ffffff; border:1px solid ${meta.border}; border-radius:6px; padding:7px; margin-bottom:8px;">
            <div style="display:flex; gap:5px; align-items:center; margin-bottom:6px;">
                <select id="tpl-select-${fragmentKey}"
                    onchange="if(this.value) { applyFragmentTemplateById('${fragmentKey}', this.value, false); }"
                    style="flex:1; min-width:0; background:#f8fafc; color:#0f172a; border:1px solid #94a3b8; border-radius:4px; padding:5px 6px; font-size:11px; font-weight:600; cursor:pointer;">
                    ${optionsHtml}
                </select>
                ${extraAppendBtn}
                <button type="button" onclick="toggleTemplateDrawer('${fragmentKey}')"
                    style="background:${isOpen ? meta.color : '#e2e8f0'}; color:${isOpen ? '#fff' : '#0f172a'}; border:1px solid #94a3b8; border-radius:4px; padding:4px 7px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;"
                    title="Відкрити/закрити список збережених шаблонів цього фрагмента">
                    📋 (${list.length})
                </button>
            </div>

            <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap;">
                <input type="text" id="tpl-custom-name-${fragmentKey}"
                    placeholder="Назва нового шаблону (необов'язково)..."
                    style="flex:1; min-width:120px; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:4px 6px; font-size:11px;" />
                <button type="button"
                    onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('${fragmentKey}')"
                    style="background:#dc2626; color:#ffffff; border:none; border-radius:4px; padding:5px 8px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;"
                    title="Вирізати виділений у файлі текст, видалити його з файла, вставити у цей блок і зберегти як шаблон">
                    ✂️ З файла в шаблон
                </button>
                <button type="button"
                    onclick="saveCurrentBlockAsTemplate('${fragmentKey}')"
                    style="background:${meta.color}; color:#ffffff; border:none; border-radius:4px; padding:5px 8px; font-size:11px; font-weight:700; cursor:pointer; white-space:nowrap;"
                    title="Зберегти поточний текст цього блоку у шаблони">
                    💾 Зберегти
                </button>
            </div>

            ${isOpen ? `
                <div style="margin-top:7px; padding-top:6px; border-top:1px dashed #cbd5e1; max-height:175px; overflow-y:auto;">
                    ${drawerItemsHtml}
                </div>
            ` : ''}
        </div>
    `;
}

function refreshFragmentTemplateWidget(fragmentKey) {
    const container = document.getElementById(`tpl-widget-box-${fragmentKey}`);
    if (container) {
        container.innerHTML = buildFragmentTemplateBoxHtml(fragmentKey);
    }
    const quickSheetSel = document.getElementById(`sheet-quick-tpl-${fragmentKey}`);
    if (quickSheetSel) {
        const store = getFragmentTemplatesStore();
        const list = store[fragmentKey] || [];
        const meta = FRAGMENT_META[fragmentKey];
        quickSheetSel.innerHTML = `<option value="">${meta.icon} Шаблон: ${meta.shortTitle} (${list.length})</option>` +
            list.map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)}</option>`).join('');
    }
}

function refreshAllFragmentTemplateWidgets() {
    Object.keys(FRAGMENT_META).forEach(k => refreshFragmentTemplateWidget(k));
}

// ==========================================
// МОДАЛЬНЕ ВІКНО: БІБЛІОТЕКА УСІХ ШАБЛОНІВ ПО 5 ФРАГМЕНТАХ
// ==========================================

window.openAllFragmentTemplatesModal = function () {
    let old = document.getElementById('all-fragment-templates-modal');
    if (old) old.remove();

    const overlay = document.createElement('div');
    overlay.id = 'all-fragment-templates-modal';
    overlay.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(15,23,42,0.65); display:flex; justify-content:center; align-items:center; z-index:100050; padding:20px; box-sizing:border-box;';

    overlay.innerHTML = `
        <div style="background:#ffffff; width:960px; max-width:100%; max-height:90vh; border-radius:12px; display:flex; flex-direction:column; overflow:hidden; box-shadow:0 15px 40px rgba(0,0,0,0.35);">
            <div style="background:#1e293b; color:#ffffff; padding:14px 20px; display:flex; justify-content:space-between; align-items:center;">
                <div>
                    <h3 style="margin:0; font-size:17px;">📚 Банк збережених шаблонів по 5 фрагментах документа</h3>
                    <div style="font-size:12px; color:#cbd5e1; margin-top:2px;">
                        Тут зберігаються шаблони з різних документів: Ліва шапка, Права шапка, Заголовок, Основний текст та Підписанти
                    </div>
                </div>
                <button onclick="document.getElementById('all-fragment-templates-modal').remove()"
                    style="background:#ef4444; color:#fff; border:none; border-radius:6px; padding:6px 12px; font-weight:bold; cursor:pointer; font-size:14px;">✕ Закрити</button>
            </div>
            <div id="all-fragment-templates-modal-body" style="padding:18px; overflow-y:auto; flex:1; background:#f8fafc;"></div>
        </div>
    `;

    document.body.appendChild(overlay);
    renderAllFragmentTemplatesModalContent();
};

function renderAllFragmentTemplatesModalContent() {
    const body = document.getElementById('all-fragment-templates-modal-body');
    if (!body) return;

    const store = getFragmentTemplatesStore();

    body.innerHTML = Object.keys(FRAGMENT_META).map(fragmentKey => {
        const meta = FRAGMENT_META[fragmentKey];
        const list = store[fragmentKey] || [];

        const rowsHtml = list.length === 0
            ? `<div style="padding:10px; color:#64748b; font-size:12px; font-style:italic;">Немає збережених шаблонів у цій категорії.</div>`
            : list.map((t, i) => {
                const textPreview = fragmentKey === 'signers'
                    ? (t.rows || []).map(r => `${r.role} — ${r.name}`).join(' | ')
                    : (t.text || '');
                return `
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:8px 10px; background:#ffffff; border:1px solid #e2e8f0; border-radius:6px; margin-bottom:6px;">
                        <div style="flex:1; min-width:0;">
                            <div style="font-weight:700; font-size:13px; color:#0f172a;">
                                ${i + 1}. ${escapeHtml(t.name)}
                                <span style="font-size:11px; font-weight:600; color:#0284c7; background:#e0f2fe; padding:1px 6px; border-radius:4px; margin-left:6px;">
                                    📄 ${escapeHtml(t.sourceDoc || 'Документ')}
                                </span>
                            </div>
                            <div style="font-size:12px; color:#475569; margin-top:3px; white-space:pre-wrap; max-height:46px; overflow:hidden;">${escapeHtml(textPreview)}</div>
                        </div>
                        <div style="display:flex; gap:6px; flex-shrink:0;">
                            ${currentEditingDocId ? `
                                <button type="button" onclick="applyFragmentTemplateById('${fragmentKey}', '${t.id}', false); document.getElementById('all-fragment-templates-modal').remove();"
                                    style="background:#16a34a; color:#fff; border:none; border-radius:5px; padding:6px 10px; font-size:12px; font-weight:700; cursor:pointer;">
                                    ✅ Вставити в документ
                                </button>
                            ` : ''}
                            <button type="button" onclick="deleteFragmentTemplateById('${fragmentKey}', '${t.id}')"
                                style="background:#ef4444; color:#fff; border:none; border-radius:5px; padding:6px 10px; font-size:12px; font-weight:700; cursor:pointer;">
                                🗑️ Видалити
                            </button>
                        </div>
                    </div>
                `;
            }).join('');

        return `
            <div style="background:${meta.bg}; border:1px solid ${meta.border}; border-radius:8px; padding:12px; margin-bottom:14px;">
                <div style="font-weight:800; font-size:14px; color:${meta.color}; margin-bottom:8px; display:flex; justify-content:space-between; align-items:center;">
                    <span>${meta.icon} ${meta.title} (${list.length})</span>
                </div>
                ${rowsHtml}
            </div>
        `;
    }).join('');
}

// ==========================================
// СПЛИВАЮЧА ПАНЕЛЬ ШВИДКОГО СТВОРЕННЯ ШАБЛОНУ ПРИ ВИДІЛЕННІ ТЕКСТУ В ФАЙЛІ
// ==========================================

function ensureFloatingSelectionToolbar() {
    let bar = document.getElementById('doc-floating-extract-bar');
    if (bar) return bar;

    bar = document.createElement('div');
    bar.id = 'doc-floating-extract-bar';
    bar.style.cssText = `
        display: none;
        position: fixed;
        z-index: 100020;
        background: #0f172a;
        color: #ffffff;
        padding: 8px 10px;
        border-radius: 10px;
        box-shadow: 0 10px 28px rgba(0,0,0,0.38);
        border: 1px solid #334155;
        font-family: Arial, sans-serif;
        user-select: none;
    `;

    bar.innerHTML = `
        <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom:6px; font-size:11px; color:#93c5fd; font-weight:700;">
            <span>✂️ Перенести виділений фрагмент з файла у шаблон + блок А4:</span>
            <label style="display:inline-flex; align-items:center; gap:4px; color:#fde047; cursor:pointer; font-weight:700;">
                <input type="checkbox" id="chk-cut-from-file-float" checked onchange="toggleCutFromFileMode(this.checked)" style="cursor:pointer;" />
                Видалити з файла
            </label>
        </div>
        <div style="display:flex; gap:5px; flex-wrap:wrap;">
            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('leftHeader')"
                style="background:#0284c7; color:#fff; border:none; border-radius:5px; padding:5px 9px; font-size:11px; font-weight:700; cursor:pointer;">
                ↖️ Ліва шапка
            </button>
            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('rightHeader')"
                style="background:#16a34a; color:#fff; border:none; border-radius:5px; padding:5px 9px; font-size:11px; font-weight:700; cursor:pointer;">
                ↗️ Права шапка
            </button>
            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('docTitle')"
                style="background:#7c3aed; color:#fff; border:none; border-radius:5px; padding:5px 9px; font-size:11px; font-weight:700; cursor:pointer;">
                🎯 Заголовок
            </button>
            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('bodyText')"
                style="background:#0f766e; color:#fff; border:none; border-radius:5px; padding:5px 9px; font-size:11px; font-weight:700; cursor:pointer;">
                📝 Основний текст
            </button>
            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('signers')"
                style="background:#d97706; color:#fff; border:none; border-radius:5px; padding:5px 9px; font-size:11px; font-weight:700; cursor:pointer;">
                👤 Підписанти
            </button>
        </div>
    `;

    document.body.appendChild(bar);
    return bar;
}

function hideFloatingSelectionToolbar() {
    const bar = document.getElementById('doc-floating-extract-bar');
    if (bar) bar.style.display = 'none';
}

function updateFloatingSelectionToolbarPosition() {
    const sel = window.getSelection();
    const sheet = document.getElementById('a4-paper-sheet');
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !sheet) {
        hideFloatingSelectionToolbar();
        return;
    }

    const range = sel.getRangeAt(0);
    if (!sheet.contains(range.commonAncestorContainer) || !range.toString().trim()) {
        hideFloatingSelectionToolbar();
        return;
    }

    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) {
        hideFloatingSelectionToolbar();
        return;
    }

    const bar = ensureFloatingSelectionToolbar();
    bar.style.display = 'block';

    const chk = document.getElementById('chk-cut-from-file-float');
    if (chk) chk.checked = cutFromFileOnExtract;

    const topPos = Math.max(10, rect.top - 72);
    const leftPos = Math.min(window.innerWidth - 520, Math.max(12, rect.left));

    bar.style.top = `${topPos}px`;
    bar.style.left = `${leftPos}px`;
}

// ==========================================
// ОЧИЩЕННЯ КАТЕГОРІЙ ("ШТАБНІ АВТОМОБІЛІ") ТА ВІДОКРЕМЛЕННЯ ФОРМУЛ ADBLUE
// ==========================================

function isAdBlueTerm(str) {
    const s = String(str || '').toLowerCase();
    return s.includes('adblue') || s.includes('адблю') || s.includes('адеблю') || s.includes('сечовин');
}

function cleanCargoObjectFromAdBlue(obj) {
    if (!obj || typeof obj !== 'object') return false;
    let changed = false;

    if (Array.isArray(obj)) {
        for (let i = obj.length - 1; i >= 0; i--) {
            const item = obj[i];
            const itemStr = typeof item === 'string' ? item : JSON.stringify(item || '');
            if (isAdBlueTerm(itemStr)) {
                obj.splice(i, 1);
                changed = true;
            }
        }
        return changed;
    }

    for (const key of Object.keys(obj)) {
        if (isAdBlueTerm(key)) {
            if (typeof obj[key] === 'boolean') {
                if (obj[key] !== false) {
                    obj[key] = false;
                    changed = true;
                }
            } else {
                delete obj[key];
                changed = true;
            }
            continue;
        }

        const val = obj[key];
        if (typeof val === 'string' && isAdBlueTerm(val)) {
            const cleanedLines = val
                .split('\n')
                .filter(line => !isAdBlueTerm(line))
                .join('\n');
            if (cleanedLines !== val) {
                obj[key] = cleanedLines;
                changed = true;
            }
        } else if (Array.isArray(val)) {
            if (cleanCargoObjectFromAdBlue(val)) changed = true;
        } else if (val && typeof val === 'object') {
            if (cleanCargoObjectFromAdBlue(val)) changed = true;
        }
    }
    return changed;
}

function sanitizeCategoriesAndFormulasInStorage() {
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || key === DOCS_STORAGE_KEY || key === DOCS_TEMPLATES_STORAGE_KEY) continue;
            const raw = localStorage.getItem(key);
            if (!raw || (!raw.startsWith('{') && !raw.startsWith('['))) continue;

            try {
                const parsed = JSON.parse(raw);
                let modified = false;

                function walkAndFix(node) {
                    if (!node || typeof node !== 'object') return;

                    if (Array.isArray(node)) {
                        for (let j = node.length - 1; j >= 0; j--) {
                            const el = node[j];
                            if (typeof el === 'string' && el.toLowerCase().includes('штабн')) {
                                node.splice(j, 1);
                                modified = true;
                            } else if (el && typeof el === 'object') {
                                const nameField = String(el.name || el.category || el.title || el.label || '').toLowerCase();
                                if (nameField.includes('штабн') && !el.plate && !el.number && !el.vin) {
                                    node.splice(j, 1);
                                    modified = true;
                                } else {
                                    if (el.category && String(el.category).toLowerCase().includes('штабн')) {
                                        el.category = 'Легкові автомобілі';
                                        modified = true;
                                    }
                                    const catName = String(el.category || el.name || el.title || '').trim();
                                    if (catName === 'Вантажні автомобілі' || (catName === 'Вантажний' && el.category !== 'Автомобілі з AdBlue' && el.category !== 'Вантажні автомобілі з AdBlue')) {
                                        if (el.hasAdBlue === true) { el.hasAdBlue = false; modified = true; }
                                        if (el.useAdBlue === true) { el.useAdBlue = false; modified = true; }
                                        if (el.adBlue === true) { el.adBlue = false; modified = true; }
                                        if (el.formulas && cleanCargoObjectFromAdBlue(el.formulas)) modified = true;
                                        if (el.fields && cleanCargoObjectFromAdBlue(el.fields)) modified = true;
                                    }
                                    walkAndFix(el);
                                }
                            }
                        }
                        return;
                    }

                    for (const k of Object.keys(node)) {
                        if (k.toLowerCase().includes('штабн')) {
                            delete node[k];
                            modified = true;
                            continue;
                        }
                        if (k === 'Вантажні автомобілі' || k === 'Вантажні') {
                            if (cleanCargoObjectFromAdBlue(node[k])) {
                                modified = true;
                            }
                        } else {
                            walkAndFix(node[k]);
                        }
                    }
                }

                walkAndFix(parsed);

                if (modified) {
                    localStorage.setItem(key, JSON.stringify(parsed));
                }
            } catch (e) {}
        }
    } catch (err) {}
}

function syncCategorySelectsAndAdBlueDOM() {
    // Синхронізація списку номерів авто (#base-plate-filter) відповідно до обраного підрозділу (#base-subdivision-filter)
    const subFilterEl = document.getElementById('base-subdivision-filter');
    const plateFilterEl = document.getElementById('base-plate-filter');
    if (subFilterEl && plateFilterEl && typeof carsData !== 'undefined' && Array.isArray(carsData)) {
        const selectedSub = subFilterEl.value || 'all';
        const currentPlate = plateFilterEl.value || 'all';
        const activeCat = (typeof currentCategoryFilter !== 'undefined') ? currentCategoryFilter : 'all';

        const validPlates = [];
        carsData.forEach(car => {
            if (typeof isItemDestroyed === 'function' && isItemDestroyed(car.note)) return;
            const p = (car.plate || '').trim();
            if (!p || p === '—') return;
            if (selectedSub !== 'all' && (car.subdivision || '').trim() !== selectedSub) return;
            if (activeCat !== 'all' && typeof getCarGroup === 'function' && getCarGroup(car) !== activeCat) return;
            if (!validPlates.includes(p)) validPlates.push(p);
        });

        const existingOpts = Array.from(plateFilterEl.options).slice(1).map(o => o.value);
        if (existingOpts.join('|') !== validPlates.join('|')) {
            plateFilterEl.innerHTML = '<option value="all">Усі</option>' +
                validPlates.map(p => `<option value="${p}">${p}</option>`).join('');
            if (currentPlate !== 'all' && validPlates.includes(currentPlate)) {
                plateFilterEl.value = currentPlate;
            } else if (currentPlate !== 'all') {
                plateFilterEl.value = 'all';
                if (typeof renderCarsTable === 'function') renderCarsTable();
            }
        }
    }

    const selects = Array.from(document.querySelectorAll('select'));
    let activeCardCategory = null;

    selects.forEach(sel => {
        if (sel.closest('#documents-main-section')) return;

        const options = Array.from(sel.options);
        const isCategorySelect = options.some(o =>
            o.text.includes('Вантажні автомобілі') ||
            o.text.includes('Автомобілі з AdBlue') ||
            o.text.includes('Позашляховики')
        );

        options.forEach(opt => {
            const t = (opt.textContent || '').toLowerCase();
            const v = (opt.value || '').toLowerCase();
            if (t.includes('штабн') || v.includes('штабн')) {
                if (sel.value === opt.value) {
                    sel.value = 'Легкові автомобілі';
                }
                opt.remove();
            }
        });

        if (isCategorySelect) {
            const rowText = (sel.closest('tr')?.textContent || sel.parentElement?.textContent || '').toLowerCase();
            if (rowText.includes('категорія') || !activeCardCategory) {
                activeCardCategory = (sel.options[sel.selectedIndex]?.text || sel.value || '').trim();
            }
        }
    });

    if (activeCardCategory) {
        const isExplicitAdBlueCategory = activeCardCategory === 'Автомобілі з AdBlue' || activeCardCategory === 'Вантажні автомобілі з AdBlue';

        // Відновлюємо всі випадково приховані рядки таблиць у звітах та підрозділах
        document.querySelectorAll('tr[data-hidden-by-ad-blue-fix="true"], thead tr').forEach(tr => {
            if (!tr.closest('#card-view')) {
                tr.style.display = '';
                delete tr.dataset.hiddenByAdBlueFix;
            }
        });

        // Приховуємо AdBlue-рядки виключно всередині Картки авто (#card-view)
        const cardScope = document.getElementById('card-view');
        const allRowsAndBlocks = cardScope
            ? Array.from(cardScope.querySelectorAll('.formula-row, .calc-row, .field-row, .form-group, .param-row'))
            : [];
        allRowsAndBlocks.forEach(el => {
            if (el.closest('#documents-main-section')) return;
            if (el.querySelector('select')) return;

            const txt = (el.textContent || '').trim();
            if (isAdBlueTerm(txt)) {
                if (txt.length < 220) {
                    if (isExplicitAdBlueCategory) {
                        if (el.dataset.hiddenByAdBlueFix === 'true') {
                            el.style.display = '';
                            delete el.dataset.hiddenByAdBlueFix;
                        }
                    } else {
                        if (window.getComputedStyle(el).display !== 'none') {
                            el.dataset.hiddenByAdBlueFix = 'true';
                            el.style.display = 'none';
                        }
                    }
                }
            }
        });
    }

    ensureSubdivisionsTableNarrowColumn();
}

function ensureSubdivisionsTableNarrowColumn() {
    let st = document.getElementById('subdivisions-narrow-col-style');
    if (!st) {
        st = document.createElement('style');
        st.id = 'subdivisions-narrow-col-style';
        document.head.appendChild(st);
    }
    st.textContent = `
        #subdivisions-view table th:first-child,
        #subdivisions-view table td[rowspan] {
            width: 220px !important;
            min-width: 210px !important;
            max-width: 240px !important;
            white-space: nowrap !important;
            text-align: center !important;
            vertical-align: middle !important;
            padding: 8px 10px !important;
        }
        #subdivisions-view table td[rowspan] select,
        #subdivisions-view table td:first-child select {
            width: auto !important;
            min-width: 0 !important;
            padding: 2px 6px !important;
            font-size: 12px !important;
        }
    `;

    const subView = document.getElementById('subdivisions-view');
    if (!subView) return;

    subView.querySelectorAll('table').forEach(tbl => {
        const txt = (tbl.textContent || '');
        if (txt.includes('Обраний період') || txt.includes('Всього за всі періоди') || txt.includes('30 днів')) {
            const headFirst = tbl.querySelector('thead th:first-child');
            if (headFirst) {
                headFirst.style.setProperty('width', '220px', 'important');
                headFirst.style.setProperty('min-width', '210px', 'important');
                headFirst.style.setProperty('max-width', '240px', 'important');
                headFirst.style.setProperty('white-space', 'nowrap', 'important');
            }

            tbl.querySelectorAll('tr').forEach(tr => {
                if (tr.style.display === 'none') {
                    tr.style.display = '';
                }
                const firstCell = tr.children[0];
                if (!firstCell) return;

                const cellTxt = (firstCell.textContent || '');
                const isPeriodCell =
                    firstCell.hasAttribute('rowspan') ||
                    cellTxt.includes('Обраний період') ||
                    cellTxt.includes('30 днів') ||
                    cellTxt.includes('Всього за всі періоди');

                if (isPeriodCell) {
                    firstCell.style.setProperty('width', '220px', 'important');
                    firstCell.style.setProperty('min-width', '210px', 'important');
                    firstCell.style.setProperty('max-width', '240px', 'important');
                    firstCell.style.setProperty('white-space', 'nowrap', 'important');
                    firstCell.style.setProperty('text-align', 'center', 'important');
                    firstCell.style.setProperty('vertical-align', 'middle', 'important');
                    firstCell.style.setProperty('padding', '8px 10px', 'important');

                    firstCell.querySelectorAll('div').forEach(div => {
                        if (div.querySelector('div')) {
                            div.style.setProperty('display', 'flex', 'important');
                            div.style.setProperty('flex-direction', 'column', 'important');
                            div.style.setProperty('align-items', 'center', 'important');
                            div.style.setProperty('justify-content', 'center', 'important');
                            div.style.setProperty('gap', '6px', 'important');
                            div.style.setProperty('width', '100%', 'important');
                        } else if (div.querySelector('select')) {
                            div.style.setProperty('display', 'flex', 'important');
                            div.style.setProperty('flex-direction', 'row', 'important');
                            div.style.setProperty('align-items', 'center', 'important');
                            div.style.setProperty('justify-content', 'center', 'important');
                            div.style.setProperty('gap', '6px', 'important');
                            div.style.setProperty('width', 'fit-content', 'important');
                            div.style.setProperty('margin', '6px auto 0 auto', 'important');
                            div.style.setProperty('white-space', 'nowrap', 'important');
                        } else {
                            div.style.setProperty('display', 'block', 'important');
                            div.style.setProperty('text-align', 'center', 'important');
                        }
                    });

                    const innerSelect = firstCell.querySelector('select');
                    if (innerSelect) {
                        innerSelect.style.setProperty('width', 'auto', 'important');
                        innerSelect.style.setProperty('min-width', '0', 'important');
                        innerSelect.style.setProperty('padding', '2px 6px', 'important');
                    }
                } else {
                    firstCell.style.removeProperty('width');
                    firstCell.style.removeProperty('max-width');
                }
            });
        }
    });
}

// ==========================================
// ВИЗНАЧЕННЯ АКТИВНОЇ РОЛІ ТА ВІДНОВЛЕННЯ КНОПКИ "+ ДОДАТИ АВТОМОБІЛЬ"
// ==========================================

function detectActiveUserRole() {
    if (typeof window.getCurrentAppRole === 'function') {
        const r = window.getCurrentAppRole();
        if (r) return (r === 'dev' ? 'developer' : r);
    }
    if (typeof currentRole !== 'undefined' && currentRole) {
        const cr = String(currentRole).toLowerCase().trim();
        if (cr === 'developer' || cr === 'dev') return 'developer';
        if (cr === 'admin') return 'admin';
        if (cr === 'moderator') return 'moderator';
        if (cr === 'user') return 'user';
    }

    const roleBtns = [
        { id: 'role-btn-developer', code: 'developer' },
        { id: 'role-btn-admin', code: 'admin' },
        { id: 'role-btn-moderator', code: 'moderator' },
        { id: 'role-btn-user', code: 'user' }
    ];
    for (const rb of roleBtns) {
        const el = document.getElementById(rb.id);
        if (el) {
            const bg = (el.style.background || el.style.backgroundColor || '').toLowerCase();
            if (bg && bg !== 'transparent' && bg !== 'none' && !bg.includes('52, 73, 94') && !bg.includes('#34495e')) {
                return rb.code;
            }
        }
    }

    if (trackedAppRole) return (trackedAppRole === 'dev' ? 'developer' : trackedAppRole);

    const stored = String(
        window.currentRole ||
        localStorage.getItem('currentRole') ||
        localStorage.getItem('app_current_role') ||
        localStorage.getItem('userRole') ||
        localStorage.getItem('role') ||
        ''
    ).toLowerCase().trim();

    if (stored.includes('dev') || stored.includes('розробник')) return 'developer';
    if (stored.includes('admin') || stored.includes('адмін')) return 'admin';
    if (stored.includes('mod') || stored.includes('модератор')) return 'moderator';
    if (stored.includes('user') || stored.includes('юзер')) return 'user';

    return 'user';
}

function getCurrentUserRoleForDocs() {
    if (typeof window.getCurrentAppRole === 'function') {
        const r = window.getCurrentAppRole();
        if (r) return (r === 'dev' ? 'developer' : r);
    }
    return detectActiveUserRole();
}

function findRegistryTableElement() {
    const tables = Array.from(document.querySelectorAll('table'));
    for (const tbl of tables) {
        if (tbl.closest('#documents-main-section')) continue;
        const headerText = (tbl.textContent || '').toLowerCase();
        if (
            (headerText.includes('тип авто') && headerText.includes('модель')) ||
            (headerText.includes('підрозділ') && headerText.includes('він код'))
        ) {
            return tbl;
        }
    }
    return null;
}

function findExistingAddCarButton() {
    const byId = document.getElementById('add-car-btn') ||
        document.getElementById('btn-add-car') ||
        document.getElementById('addCarBtn') ||
        document.getElementById('add-vehicle-btn') ||
        document.getElementById('restored-add-car-btn');
    if (byId) return byId;

    const buttons = Array.from(document.querySelectorAll('button, a.btn, input[type="button"]'));
    for (const btn of buttons) {
        if (btn.closest('#documents-main-section')) continue;
        const txt = (btn.textContent || btn.value || '').trim().toLowerCase();
        const onclickAttr = (btn.getAttribute('onclick') || '').toLowerCase();
        if (
            txt.includes('додати автомобіль') ||
            txt.includes('додати авто') ||
            onclickAttr.includes('addcar') ||
            onclickAttr.includes('addvehicle')
        ) {
            return btn;
        }
    }
    return null;
}

function triggerAddCarAction() {
    const fnNames = ['addCar', 'addVehicle', 'addNewCar', 'addNewVehicle', 'addCarRow', 'openAddCarModal', 'showAddCarModal'];
    for (const name of fnNames) {
        if (typeof window[name] === 'function') {
            window[name]();
            return;
        }
    }

    if (typeof tryAddCarRow === 'function') {
        tryAddCarRow();
        return;
    }
}

function ensureTransferDataButtonAndDevImportButton() {
    const role = detectActiveUserRole();
    const isDevOrAdmin = (role === 'dev' || role === 'admin');

    // 1. Відновлення та відображення кнопки "Перенесення даних" у Картці авто (тільки для Розробника та Адміна)
    const topStatsRow = document.querySelector('#card-view .top-stats-row') || document.querySelector('.top-stats-row');
    if (topStatsRow) {
        let transferContainer = topStatsRow.querySelector('.transfer-btn-container');
        if (!transferContainer) {
            transferContainer = document.createElement('div');
            transferContainer.className = 'transfer-btn-container';
            const odoPanel = topStatsRow.querySelector('.odometer-panel');
            if (odoPanel) {
                topStatsRow.insertBefore(transferContainer, odoPanel);
            } else {
                topStatsRow.appendChild(transferContainer);
            }
        }
        transferContainer.style.cssText = 'display: flex; align-items: center; justify-content: center; flex: 1; min-width: 180px;';

        let transferBtn = document.getElementById('transfer-data-btn');
        if (!transferBtn) {
            transferBtn = document.createElement('button');
            transferBtn.id = 'transfer-data-btn';
            transferBtn.type = 'button';
            transferBtn.className = 'action-btn transfer-btn';
            transferContainer.appendChild(transferBtn);
        }

        if (!transferBtn.dataset.transferHooked) {
            transferBtn.dataset.transferHooked = 'true';
            if (!transferBtn.textContent.trim() || transferBtn.textContent.trim() === 'Перенос даних') {
                transferBtn.innerHTML = '📤 Перенесення даних у Звіт (10 днів)';
            }
            transferBtn.style.backgroundColor = '#2980b9';
            transferBtn.style.color = '#ffffff';
            transferBtn.style.padding = '7px 12px';
            transferBtn.style.borderRadius = '6px';
            transferBtn.style.fontSize = '12px';
            transferBtn.style.fontWeight = 'bold';
            transferBtn.style.cursor = 'pointer';
            transferBtn.style.boxShadow = '0 3px 8px rgba(41, 128, 185, 0.3)';
            transferBtn.style.whiteSpace = 'nowrap';
            transferBtn.onclick = function (e) {
                e.preventDefault();
                executeTransferCarDataToReport();
            };
        }

        if (isDevOrAdmin) {
            transferBtn.style.setProperty('display', 'inline-flex', 'important');
            transferBtn.style.alignItems = 'center';
            transferBtn.style.justifyContent = 'center';
            transferBtn.style.gap = '6px';
        } else {
            transferBtn.style.setProperty('display', 'none', 'important');
        }
    }

    // 2. Додавання кнопки "📤 Імпортувати Бекап (JSON)" у Панелі розробника поруч із "📥 Скачати Бекап Бази" (суворо 1 кнопка без дублікатів)
    const devHeaders = Array.from(document.querySelectorAll('#dev-panel-view .card-header-panel, #developer-panel-view .card-header-panel, .card-header-panel'));
    devHeaders.forEach(hdr => {
        if (hdr.closest('#documents-main-section')) return;
        const buttonsInHdr = Array.from(hdr.querySelectorAll('button'));
        const backupDownloadBtn = buttonsInHdr.find(b => {
            const t = (b.textContent || '').trim();
            return t.includes('Скачати Бекап') || t.includes('Бекап Бази');
        });

        if (backupDownloadBtn && backupDownloadBtn.parentElement) {
            const btnParent = backupDownloadBtn.parentElement;
            btnParent.style.display = 'flex';
            btnParent.style.alignItems = 'center';
            btnParent.style.gap = '8px';
            btnParent.style.flexWrap = 'wrap';

            const existingImportBtns = Array.from(btnParent.querySelectorAll('button')).filter(b => {
                const t = (b.textContent || '').trim();
                return t.includes('Імпортувати Бекап') || b.id === 'btn-dev-import-backup' || b.classList.contains('dev-json-import-btn');
            });

            // Якщо раптом є дублікат — видаляємо зайві, залишаючи рівно одну кнопку
            if (existingImportBtns.length > 1) {
                for (let i = 1; i < existingImportBtns.length; i++) {
                    existingImportBtns[i].remove();
                }
            }

            if (existingImportBtns.length === 0) {
                const importBtn = document.createElement('button');
                importBtn.type = 'button';
                importBtn.id = 'btn-dev-import-backup';
                importBtn.className = backupDownloadBtn.className || 'action-btn';
                importBtn.classList.add('dev-json-import-btn');
                importBtn.innerHTML = '📤 Імпортувати Бекап (JSON)';
                importBtn.style.cssText = 'background-color: #e67e22; color: #ffffff; border: none; padding: 8px 14px; border-radius: 5px; font-size: 13px; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; box-shadow: 0 2px 5px rgba(0,0,0,0.15);';
                importBtn.title = 'Імпортувати збережені файли .json у базу даних';
                importBtn.onclick = function (e) {
                    e.preventDefault();
                    openUniversalJsonImportPicker();
                };

                if (backupDownloadBtn.nextSibling) {
                    btnParent.insertBefore(importBtn, backupDownloadBtn.nextSibling);
                } else {
                    btnParent.appendChild(importBtn);
                }
            } else {
                const singleBtn = existingImportBtns[0];
                singleBtn.classList.add('dev-json-import-btn');
                if (!singleBtn.onclick && !singleBtn.getAttribute('onclick')) {
                    singleBtn.onclick = function (e) {
                        e.preventDefault();
                        openUniversalJsonImportPicker();
                    };
                }
            }
        }
    });
}

window.executeTransferCarDataToReport = async function () {
    const transferRole = window.getCurrentAppRole?.() ?? window.currentRole;
    if (!['developer','admin'].includes(transferRole)) return;
    const period = (typeof getStrictActivePeriod === 'function')
        ? getStrictActivePeriod()
        : (document.getElementById('card-period-select')?.value || document.getElementById('car-period-select')?.value || '01.10-10.10');
    const carId = typeof currentCarId !== 'undefined' ? currentCarId : null;
    const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData)) ? carsData : [];
    const car = safeCars.find(c => Number(c.id) === Number(carId));
    if (!car || !period || (typeof isLoadedCarRoute === 'function' && !isLoadedCarRoute(carId, period))) {
        showDocToast('Відкрийте картку потрібного авто за вибраний період і повторіть перенесення.', '#dc2626');
        return;
    }
    if (typeof updateRouteTotals === 'function') updateRouteTotals();
    if ((window.getCurrentAppRole?.() ?? window.currentRole) === 'developer') {
        const btn=document.getElementById('transfer-data-btn');
        if(btn?.disabled)return;
        if(btn)btn.disabled=true;
        try {
            const saved=await window.vehicleCardSharing.transfer(carId,period,car.note||'');
            try {
                await window.refreshPmmSharedState();
                if(!JSON.parse(localStorage.getItem('report_data_'+period)||'{}')[carId]?.readingsTransferred)throw Error();
                if(typeof activeReportPeriod!=='undefined') activeReportPeriod=period;
                if(typeof populatePeriodDropdown==='function')populatePeriodDropdown(period);
                if(typeof renderReportTable==='function')renderReportTable();
                showDocToast('✅ '+escapeHtml(car.plate)+' · '+escapeHtml(period)+' · Картку та Звіт (10 днів) збережено на сервері.','#16a34a');
            }catch{showDocToast('Картку та звіт збережено на сервері. Оновіть сторінку для перегляду звіту.','#b45309');}
        }catch(e){
            if(window.vehicleCardSharing?.needsLogin?.()){
                const status = document.querySelector('.card-period-box [role="status"]');
                if(status){
                    status.hidden=false;
                    status.textContent='Дані не перенесено. Увійдіть у свою роль через меню.';
                }
                return;
            }
            showDocToast('Перенесення не підтверджено. '+escapeHtml(e.message),'#dc2626');
        }finally{if(btn)btn.disabled=false;}
        return;
    }
    if (typeof saveCarRoutesForPeriod === 'function') saveCarRoutesForPeriod(period, carId);

    const fuelStartVal = document.getElementById('fuel-start')?.value?.trim() || '';
    const fuelRecVal = document.getElementById('fuel-received')?.value?.trim() || '';
    const fuelLeftVal = document.getElementById('fuel-left')?.textContent?.trim() || '0';

    const adblueStartVal = document.getElementById('adblue-start')?.value?.trim() || '';
    const adblueRecVal = document.getElementById('adblue-received')?.value?.trim() || '';
    const adblueLeftVal = (car && car.hasAdBlue) ? (document.getElementById('adblue-left')?.textContent?.trim() || '') : '';

    const odoStartVal = document.getElementById('odo-1')?.value?.trim() || '';
    let odoEndVal = document.getElementById('odo-2')?.value?.trim() || '';
    if (!odoEndVal && odoStartVal) {
        odoEndVal = odoStartVal;
    }

    let reportStore = {};
    try {
        const raw = localStorage.getItem('report_data_' + period);
        if (raw) reportStore = JSON.parse(raw) || {};
    } catch (e) {
        reportStore = {};
    }

    if (!reportStore[carId]) reportStore[carId] = {};
    reportStore[carId].prevFuel = fuelStartVal;
    reportStore[carId].refuelFuel = fuelRecVal;
    reportStore[carId].leftFuel = fuelLeftVal;
    reportStore[carId].spentFuel = document.getElementById('fuel-spent')?.textContent?.trim() || '';

    reportStore[carId].prevAdBlue = car?.hasAdBlue ? adblueStartVal : '';
    reportStore[carId].refuelAdBlue = car?.hasAdBlue ? adblueRecVal : '';
    reportStore[carId].leftAdBlue = adblueLeftVal;

    reportStore[carId].prevOdo = odoStartVal;
    reportStore[carId].odo = odoEndVal;
    reportStore[carId].readingsTransferred = true;
    if (reportStore[carId].note === undefined && car) {
        reportStore[carId].note = car.note || '';
    }

    localStorage.setItem('report_data_' + period, JSON.stringify(reportStore));

    if (typeof activeReportPeriod !== 'undefined') {
        activeReportPeriod = period;
    }
    if (typeof populatePeriodDropdown === 'function') {
        populatePeriodDropdown(period);
    }
    if (typeof renderReportTable === 'function') {
        renderReportTable();
    }

    const plateStr = car ? `${car.plate} (${car.model})` : `Авто #${carId}`;
    showDocToast(
        `✅ Перенесено у «Звіт (10 днів)» [${period}]:<br>${escapeHtml(plateStr)} — Залишок: <b>${escapeHtml(fuelLeftVal)} л</b>, Одометр: <b>${escapeHtml(odoEndVal || '0')}</b>`,
        '#16a34a'
    );
};

window.transferDataToReport = window.executeTransferCarDataToReport;

window.openUniversalJsonImportPicker = function () {
    let fileInp = document.getElementById('universal-json-backup-input');
    if (!fileInp) {
        fileInp = document.createElement('input');
        fileInp.type = 'file';
        fileInp.id = 'universal-json-backup-input';
        fileInp.accept = '.json,application/json';
        fileInp.multiple = true;
        fileInp.style.display = 'none';
        fileInp.onchange = async function (ev) {
            const files = Array.from(ev.target.files || []);
            if (!files.length) return;

            let restoredKeysCount = 0;
            let loadedNames = [];

            for (const file of files) {
                try {
                    const text = await readFileAsTextAsync(file);
                    const parsed = JSON.parse(text);
                    if (parsed && typeof parsed === 'object') {
                        const map = parsed.localStorageData || parsed.localStorage || parsed.storage ||
                            (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : null);

                        if (map && typeof map === 'object' && !Array.isArray(map)) {
                            Object.keys(map).forEach(k => {
                                const v = map[k];
                                if (v !== undefined && v !== null) {
                                    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                                    restoredKeysCount++;
                                }
                            });
                            loadedNames.push(file.name);
                        } else if (Array.isArray(parsed)) {
                            if (parsed.length > 0 && parsed[0] && (parsed[0].layout || String(parsed[0].id || '').startsWith('doc_'))) {
                                localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(parsed));
                                restoredKeysCount++;
                                loadedNames.push(file.name);
                            } else if (parsed.length > 0 && parsed[0] && (parsed[0].plate || parsed[0].fuelType)) {
                                if (typeof carsData !== 'undefined' && Array.isArray(carsData)) {
                                    carsData.length = 0;
                                    parsed.forEach(c => carsData.push(c));
                                    if (typeof saveCarsModificationsToStorage === 'function') saveCarsModificationsToStorage();
                                }
                                restoredKeysCount++;
                                loadedNames.push(file.name);
                            }
                        } else if (parsed.leftHeader && parsed.rightHeader && parsed.docTitle) {
                            localStorage.setItem(DOCS_TEMPLATES_STORAGE_KEY, JSON.stringify(parsed));
                            restoredKeysCount++;
                            loadedNames.push(file.name);
                        } else {
                            const skip = new Set(['app', 'version', 'exportDate', 'exportDateLocale']);
                            Object.keys(parsed).forEach(k => {
                                if (skip.has(k)) return;
                                const v = parsed[k];
                                if (v !== undefined && v !== null) {
                                    localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                                    restoredKeysCount++;
                                }
                            });
                            loadedNames.push(file.name);
                        }
                    }
                } catch (err) {
                    console.error('Помилка читання JSON:', err);
                }
            }

            fileInp.value = '';

            if (loadedNames.length > 0) {
                if (typeof loadCarsModifications === 'function') loadCarsModifications();
                if (typeof initCardPeriodsSelect === 'function') initCardPeriodsSelect();
                if (typeof loadCarDataForActivePeriod === 'function') loadCarDataForActivePeriod();
                if (typeof renderCarsTable === 'function') renderCarsTable();
                if (typeof renderReportTable === 'function') renderReportTable();
                if (typeof renderDeveloperPanel === 'function') renderDeveloperPanel();
                if (typeof renderDevPanelView === 'function') renderDevPanelView();
                renderDocumentsMainView();
                refreshAllFragmentTemplateWidgets();

                showDocToast(
                    `✅ Імпортовано JSON (${escapeHtml(loadedNames.join(', '))})! Відновлено розділів: ${restoredKeysCount}.`,
                    '#16a34a'
                );
            } else {
                showDocToast('⚠️ Не вдалося розпізнати структуру вибраного файлу .json!', '#dc2626');
            }
        };
        document.body.appendChild(fileInp);
    }
    fileInp.value = '';
    fileInp.click();
};

function syncAddCarButtonVisibility() {
    const role = detectActiveUserRole();
    const canSeeAddCar = (role === 'dev' || role === 'admin');

    ensureTransferDataButtonAndDevImportButton();

    let addCarBtn = findExistingAddCarButton();
    const registryTable = findRegistryTableElement();

    if (!addCarBtn && registryTable) {
        const scrollWrapper = registryTable.parentElement;
        const registryContainer = (scrollWrapper && scrollWrapper.parentElement) ? scrollWrapper.parentElement : registryTable.parentElement;

        if (registryContainer) {
            const btnWrap = document.createElement('div');
            btnWrap.id = 'restored-add-car-wrap';
            btnWrap.style.cssText = 'margin-top: 14px; margin-bottom: 10px; display: flex; align-items: center; justify-content: flex-start;';

            addCarBtn = document.createElement('button');
            addCarBtn.id = 'restored-add-car-btn';
            addCarBtn.type = 'button';
            addCarBtn.innerHTML = '+ Додати автомобіль';
            addCarBtn.style.cssText = [
                'background: #22a559',
                'color: #ffffff',
                'border: none',
                'border-radius: 6px',
                'padding: 10px 20px',
                'font-size: 14px',
                'font-weight: 700',
                'cursor: pointer',
                'box-shadow: 0 2px 6px rgba(34, 165, 89, 0.25)',
                'transition: background 0.15s ease'
            ].join(';');

            addCarBtn.onmouseenter = () => { addCarBtn.style.background = '#16a34a'; };
            addCarBtn.onmouseleave = () => { addCarBtn.style.background = '#22a559'; };
            addCarBtn.onclick = () => triggerAddCarAction();

            btnWrap.appendChild(addCarBtn);

            if (scrollWrapper && scrollWrapper.nextSibling) {
                registryContainer.insertBefore(btnWrap, scrollWrapper.nextSibling);
            } else {
                registryContainer.appendChild(btnWrap);
            }
        }
    }

    if (addCarBtn) {
        const wrap = document.getElementById('restored-add-car-wrap');
        if (canSeeAddCar) {
            addCarBtn.style.setProperty('display', 'inline-flex', 'important');
            addCarBtn.style.setProperty('align-items', 'center', 'important');
            addCarBtn.style.setProperty('gap', '6px', 'important');
            addCarBtn.style.removeProperty('visibility');
            addCarBtn.hidden = false;
            if (wrap) wrap.style.setProperty('display', 'flex', 'important');
        } else {
            addCarBtn.style.setProperty('display', 'none', 'important');
            if (wrap) wrap.style.setProperty('display', 'none', 'important');
        }
    }
}

// ==========================================
// БАЗА ДАНИХ INDEXEDDB ДЛЯ ФАЙЛІВ БУДЬ-ЯКОГО РОЗМІРУ
// ==========================================

function openDocsIndexedDB() {
    return new Promise((resolve) => {
        if (!window.indexedDB) {
            resolve(null);
            return;
        }
        const req = window.indexedDB.open(DOCS_IDB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(DOCS_IDB_STORE)) {
                db.createObjectStore(DOCS_IDB_STORE, { keyPath: 'id' });
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
    });
}

async function saveDocBinaryToIDB(docId, dataObj, fromServer = false) {
    const db = await openDocsIndexedDB();
    if (!db) return false;
    if (typeof window.archiveLocalSiteChange === 'function') {
        try { await window.archiveLocalSiteChange('DocumentsFilesDB_v1', docId, await getDocBinaryFromIDB(docId), { id: docId, ...dataObj }); }
        catch (error) { console.error(error); return false; }
    }
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(DOCS_IDB_STORE, 'readwrite');
            const store = tx.objectStore(DOCS_IDB_STORE);
            store.put({ id: docId, ...dataObj });
            tx.oncomplete = () => {
                if (!fromServer && typeof window.notifyPmmDocumentChange === 'function') window.notifyPmmDocumentChange(docId, false);
                resolve(true);
            };
            tx.onerror = () => resolve(false);
        } catch (err) {
            resolve(false);
        }
    });
}

async function getDocBinaryFromIDB(docId) {
    const db = await openDocsIndexedDB();
    if (!db) return null;
    return new Promise((resolve) => {
        try {
            const tx = db.transaction(DOCS_IDB_STORE, 'readonly');
            const store = tx.objectStore(DOCS_IDB_STORE);
            const req = store.get(docId);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        } catch (err) {
            resolve(null);
        }
    });
}

async function deleteDocBinaryFromIDB(docId, fromServer = false) {
    if (typeof window.archiveLocalSiteChange === 'function') {
        await window.archiveLocalSiteChange('DocumentsFilesDB_v1', docId, await getDocBinaryFromIDB(docId), null);
    }
    const db = await openDocsIndexedDB();
    if (!db) throw new Error('Сховище документів недоступне');
    return new Promise((resolve, reject) => {
        const tx = db.transaction(DOCS_IDB_STORE, 'readwrite');
        tx.objectStore(DOCS_IDB_STORE).delete(docId);
        tx.oncomplete = () => {
            if (!fromServer && typeof window.notifyPmmDocumentChange === 'function') window.notifyPmmDocumentChange(docId, true);
            resolve();
        };
        tx.onerror = tx.onabort = () => reject(new Error('Документ не видалено зі сховища'));
    });
}

function getSavedDocumentsList() {
    try {
        const raw = localStorage.getItem(DOCS_STORAGE_KEY);
        if (!raw) return getInitialSampleDocuments();
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : getInitialSampleDocuments();
    } catch (e) {
        return getInitialSampleDocuments();
    }
}

function saveDocumentsList(list) {
    try {
        localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(list));
        return true;
    } catch (err) {
        try {
            const slimList = list.map(d => ({
                ...d,
                fileDataUrl: ''
            }));
            localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(slimList));
            return true;
        } catch (e2) {
            showDocToast('Перевищено ліміт пам\'яті браузера. Видаліть старі документи.', '#dc2626');
            return false;
        }
    }
}

function getInitialSampleDocuments() {
    const sample = [
        {
            id: 'doc_sample_1',
            name: 'Рапорт на отримання ПММ (Зразок)',
            type: 'Шаблон А4',
            originalFormat: 'a4',
            date: new Date().toLocaleDateString('uk-UA'),
            content: 'Прошу Вашого клопотання перед вищим командуванням щодо виділення пально-мастильних матеріалів для забезпечення виконання бойових завдань підрозділом у повному обсязі.\n\nРозрахунок потреби додається.',
            bodyHtml: '',
            layout: getDefaultLayoutState()
        }
    ];
    localStorage.setItem(DOCS_STORAGE_KEY, JSON.stringify(sample));
    return sample;
}

// ==========================================
// РОЗПАКОВКА ТА КОНВЕРТАЦІЯ ФАЙЛІВ WORD (.DOCX) У ЧИСТИЙ ФОРМАТОВАНИЙ HTML
// ==========================================

function normalizeWordFontName(rawFont) {
    if (!rawFont) return "'Times New Roman', Times, serif";
    const cleaned = String(rawFont).replace(/['"]/g, '').trim();
    const lower = cleaned.toLowerCase();

    if (lower.includes('times')) return "'Times New Roman', Times, serif";
    if (lower.includes('calibri light')) return "'Calibri Light', Calibri, sans-serif";
    if (lower.includes('calibri') || lower.includes('+mn') || lower.includes('body')) return "Calibri, 'Segoe UI', sans-serif";
    if (lower.includes('cambria') || lower.includes('+mj') || lower.includes('heading')) return "Cambria, Georgia, serif";
    if (lower.includes('arial black')) return "'Arial Black', Gadget, sans-serif";
    if (lower.includes('arial narrow')) return "'Arial Narrow', Arial, sans-serif";
    if (lower.includes('arial') || lower.includes('helvetica')) return "Arial, Helvetica, sans-serif";
    if (lower.includes('georgia')) return "Georgia, serif";
    if (lower.includes('verdana')) return "Verdana, Geneva, sans-serif";
    if (lower.includes('tahoma')) return "Tahoma, Geneva, sans-serif";
    if (lower.includes('trebuchet')) return "'Trebuchet MS', Helvetica, sans-serif";
    if (lower.includes('segoe')) return "'Segoe UI', Tahoma, Geneva, sans-serif";
    if (lower.includes('garamond')) return "Garamond, 'Times New Roman', serif";
    if (lower.includes('courier')) return "'Courier New', Courier, monospace";
    if (lower.includes('consolas')) return "Consolas, 'Courier New', monospace";
    if (lower.includes('century gothic')) return "'Century Gothic', AppleGothic, sans-serif";
    if (lower.includes('book antiqua')) return "'Book Antiqua', Palatino, serif";
    if (lower.includes('palatino')) return "'Palatino Linotype', 'Book Antiqua', Palatino, serif";
    if (lower.includes('sylfaen')) return "Sylfaen, 'Times New Roman', serif";

    const found = WORD_FONTS_LIST.find(f => f.label.toLowerCase().startsWith(lower));
    if (found) return found.value;

    return `'${cleaned}', 'Times New Roman', Times, serif`;
}

async function extractDocxRichHtmlAndText(arrayBuffer) {
    try {
        const bytes = new Uint8Array(arrayBuffer);
        const view = new DataView(arrayBuffer);

        let eocdOffset = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
            if (view.getUint32(i, true) === 0x06054b50) {
                eocdOffset = i;
                break;
            }
        }
        if (eocdOffset === -1) return null;

        const cdCount = view.getUint16(eocdOffset + 10, true);
        const cdOffset = view.getUint32(eocdOffset + 16, true);

        let ptr = cdOffset;
        let docXmlCompressed = null;
        let compressionMethod = 0;

        for (let i = 0; i < cdCount; i++) {
            if (ptr + 46 > bytes.length) break;
            if (view.getUint32(ptr, true) !== 0x02014b50) break;

            const method = view.getUint16(ptr + 10, true);
            const compSize = view.getUint32(ptr + 20, true);
            const nameLen = view.getUint16(ptr + 28, true);
            const extraLen = view.getUint16(ptr + 30, true);
            const commentLen = view.getUint16(ptr + 32, true);
            const localHeaderOffset = view.getUint32(ptr + 42, true);

            const nameBytes = bytes.slice(ptr + 46, ptr + 46 + nameLen);
            const fileName = new TextDecoder('utf-8').decode(nameBytes);

            if (fileName === 'word/document.xml') {
                const lNameLen = view.getUint16(localHeaderOffset + 26, true);
                const lExtraLen = view.getUint16(localHeaderOffset + 28, true);
                const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
                docXmlCompressed = bytes.slice(dataStart, dataStart + compSize);
                compressionMethod = method;
                break;
            }
            ptr += 46 + nameLen + extraLen + commentLen;
        }

        if (!docXmlCompressed) return null;

        let xmlString = '';
        if (compressionMethod === 0) {
            xmlString = new TextDecoder('utf-8').decode(docXmlCompressed);
        } else if (compressionMethod === 8 && typeof DecompressionStream !== 'undefined') {
            const ds = new DecompressionStream('deflate-raw');
            const writer = ds.writable.getWriter();
            writer.write(docXmlCompressed);
            writer.close();
            const resp = new Response(ds.readable);
            const decompressedBuffer = await resp.arrayBuffer();
            xmlString = new TextDecoder('utf-8').decode(decompressedBuffer);
        } else {
            return null;
        }

        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(xmlString, 'application/xml');
        const bodyNode = xmlDoc.getElementsByTagName('w:body')[0] || xmlDoc.documentElement;

        let htmlParts = [];
        let plainParts = [];

        function parseRun(rNode) {
            let text = '';
            const children = Array.from(rNode.childNodes);
            children.forEach(ch => {
                if (ch.nodeName === 'w:t') {
                    text += ch.textContent || '';
                } else if (ch.nodeName === 'w:tab') {
                    text += '\u00A0\u00A0\u00A0\u00A0';
                } else if (ch.nodeName === 'w:br' || ch.nodeName === 'w:cr') {
                    text += '\n';
                }
            });
            if (!text) return { html: '', text: '' };

            let styles = [];
            const rPr = rNode.getElementsByTagName('w:rPr')[0];
            if (rPr) {
                const b = rPr.getElementsByTagName('w:b')[0];
                if (b && b.getAttribute('w:val') !== '0' && b.getAttribute('w:val') !== 'false') {
                    styles.push('font-weight:bold');
                }
                const i = rPr.getElementsByTagName('w:i')[0];
                if (i && i.getAttribute('w:val') !== '0' && i.getAttribute('w:val') !== 'false') {
                    styles.push('font-style:italic');
                }
                const u = rPr.getElementsByTagName('w:u')[0];
                if (u && u.getAttribute('w:val') !== 'none') {
                    styles.push('text-decoration:underline');
                }
                const sz = rPr.getElementsByTagName('w:sz')[0];
                if (sz) {
                    const halfPt = parseInt(sz.getAttribute('w:val'), 10);
                    if (!isNaN(halfPt) && halfPt > 8 && halfPt < 140) {
                        styles.push(`font-size:${Math.round(halfPt / 2)}pt`);
                    }
                }
                const rFonts = rPr.getElementsByTagName('w:rFonts')[0];
                if (rFonts) {
                    const fontAttr = rFonts.getAttribute('w:ascii') || rFonts.getAttribute('w:hAnsi') || rFonts.getAttribute('w:cs');
                    if (fontAttr) {
                        styles.push(`font-family:${normalizeWordFontName(fontAttr)}`);
                    }
                }
            }

            const safeHtmlText = escapeHtml(text).replace(/\n/g, '<br>');
            if (styles.length > 0) {
                return { html: `<span style="${styles.join(';')}">${safeHtmlText}</span>`, text };
            }
            return { html: safeHtmlText, text };
        }

        function parseParagraph(pNode) {
            let align = 'left';
            const pPr = pNode.getElementsByTagName('w:pPr')[0];
            if (pPr) {
                const jc = pPr.getElementsByTagName('w:jc')[0];
                if (jc) {
                    const val = jc.getAttribute('w:val');
                    if (val === 'center') align = 'center';
                    else if (val === 'right' || val === 'end') align = 'right';
                    else if (val === 'both' || val === 'distribute') align = 'justify';
                }
            }

            const runs = Array.from(pNode.getElementsByTagName('w:r'));
            let pHtml = '';
            let pText = '';
            runs.forEach(r => {
                const res = parseRun(r);
                pHtml += res.html;
                pText += res.text;
            });

            if (!pText.trim()) {
                return { html: '<div style="min-height:1em;">&nbsp;</div>', text: '' };
            }
            return {
                html: `<div style="text-align:${align}; margin-bottom:4px;">${pHtml}</div>`,
                text: pText
            };
        }

        function collectBlocks(containerNode) {
            Array.from(containerNode.childNodes).forEach(node => {
                const name = (node.nodeName || '').toLowerCase();
                if (name === 'w:p') {
                    const res = parseParagraph(node);
                    htmlParts.push(res.html);
                    if (res.text) plainParts.push(res.text);
                } else if (name === 'w:tbl') {
                    let tblHtml = '<table style="width:100%; border-collapse:collapse; margin:8px 0; border:1px solid #475569;">';
                    const rows = Array.from(node.getElementsByTagName('w:tr'));
                    rows.forEach(tr => {
                        tblHtml += '<tr>';
                        const cells = Array.from(tr.getElementsByTagName('w:tc'));
                        cells.forEach(tc => {
                            let cellHtml = '';
                            let cellText = [];
                            const ps = Array.from(tc.getElementsByTagName('w:p'));
                            ps.forEach(p => {
                                const pRes = parseParagraph(p);
                                cellHtml += pRes.html;
                                if (pRes.text) cellText.push(pRes.text);
                            });
                            plainParts.push(cellText.join(' '));
                            tblHtml += `<td style="border:1px solid #64748b; padding:4px 6px; vertical-align:top;">${cellHtml}</td>`;
                        });
                        tblHtml += '</tr>';
                    });
                    tblHtml += '</table>';
                    htmlParts.push(tblHtml);
                } else if (name.includes('sdt') || name.includes('customxml') || name.includes('smarttag') || name.includes('content') || name.includes('drawing') || name.includes('txbx')) {
                    collectBlocks(node);
                }
            });
        }
        collectBlocks(bodyNode);

        return {
            html: htmlParts.join(''),
            text: plainParts.join('\n').trim()
        };
    } catch (e) {
        return null;
    }
}

// ==========================================
// ІНТЕГРАЦІЯ КНОПКИ "ДОКУМЕНТИ" У ВЕРХНЄ МЕНЮ
// ==========================================

function syncDocumentsButtonVisibility() {
    const role = getCurrentUserRoleForDocs();
    const isDevUser = (role === 'developer' || role === 'dev');
    const canAccess = isDevUser || (typeof window.canRoleAccess === 'function' ? window.canRoleAccess(role, 'documents') : (role === 'admin'));

    const docsBtn = document.getElementById('nav-btn-documents');
    if (docsBtn) {
        docsBtn.style.setProperty('display', canAccess ? 'inline-flex' : 'none', 'important');
    }
}

function openDocumentsTabView() {
    if (typeof switchView === 'function') {
        switchView('documents');
    } else {
        initDocumentsModule();
        const sec = document.getElementById('documents-view') || document.getElementById('documents-main-section');
        if (sec) sec.style.display = 'block';
    }
}
window.openDocumentsTabView = openDocumentsTabView;

function closeDocumentsTabView() {
    hideFloatingSelectionToolbar();
    const viewSec = document.getElementById('documents-view');
    if (viewSec) {
        viewSec.classList.remove('active');
        viewSec.style.removeProperty('display');
    }
    const section = document.getElementById('documents-main-section');
    if (section) {
        section.style.display = 'none';
    }
    const docsBtn = document.getElementById('nav-btn-documents');
    if (docsBtn) {
        docsBtn.classList.remove('active');
    }
}
window.closeDocumentsTabView = closeDocumentsTabView;

function setupDocumentsRoleWatcher() {
    sanitizeCategoriesAndFormulasInStorage();
    syncDocumentsButtonVisibility();

    if (typeof window.updateRoleUI === 'function' && !window._docsPatchedUpdateRole) {
        const orig = window.updateRoleUI;
        window.updateRoleUI = function (...args) {
            const res = orig.apply(this, args);
            setTimeout(syncDocumentsButtonVisibility, 30);
            return res;
        };
        window._docsPatchedUpdateRole = true;
    }

    if (typeof window.selectRole === 'function' && !window._docsPatchedSelectRole) {
        const origSelect = window.selectRole;
        window.selectRole = function (roleArg, ...rest) {
            if (roleArg) trackedAppRole = String(roleArg).toLowerCase();
            const res = origSelect.call(this, roleArg, ...rest);
            setTimeout(syncDocumentsButtonVisibility, 30);
            return res;
        };
        window._docsPatchedSelectRole = true;
    }

    document.addEventListener('click', (e) => {
        const btn = e.target.closest('button, span, a');
        if (btn) {
            const txt = (btn.textContent || '').trim().toLowerCase();
            if (txt === 'розробник') trackedAppRole = 'developer';
            else if (txt === 'адмін') trackedAppRole = 'admin';
            else if (txt === 'модератор') trackedAppRole = 'moderator';
            else if (txt === 'юзер') trackedAppRole = 'user';
            else if (txt.includes('вийти')) trackedAppRole = null;
        }
        setTimeout(syncDocumentsButtonVisibility, 50);
    }, true);

    document.addEventListener('selectionchange', () => {
        const ws = document.getElementById('doc-editor-workspace');
        if (ws && ws.style.display !== 'none') {
            preserveCurrentSelection();
            updateFloatingSelectionToolbarPosition();
        } else {
            hideFloatingSelectionToolbar();
        }
    });
}

// ==========================================
// ІНІЦІАЛІЗАЦІЯ СЕКЦІЇ ДОКУМЕНТІВ
// ==========================================

function initDocumentsModule() {
    syncDocumentsButtonVisibility();

    let viewSec = document.getElementById('documents-view');
    if (!viewSec) {
        viewSec = document.createElement('section');
        viewSec.id = 'documents-view';
        viewSec.className = 'view-section';
        const main = document.querySelector('.main-container') || document.body;
        main.appendChild(viewSec);
    }

    let section = document.getElementById('documents-main-section');
    if (!section) {
        section = document.createElement('div');
        section.id = 'documents-main-section';
        section.style.cssText = 'padding: 10px; background: #ffffff; border-radius: 12px; margin: 0 auto; max-width: 1450px; color: #1e293b; box-shadow: 0 4px 20px rgba(0,0,0,0.08); border: 1px solid #e2e8f0;';
        viewSec.appendChild(section);
    } else if (section.parentElement !== viewSec) {
        viewSec.appendChild(section);
    }

    section.style.display = 'block';
    renderDocumentsMainView();
}
window.initDocumentsModule = initDocumentsModule;

function renderDocumentsMainView() {
    const section = document.getElementById('documents-main-section');
    if (!section) return;

    const docs = getSavedDocumentsList();
    const tplStore = getFragmentTemplatesStore();
    const totalTemplatesCount = Object.keys(FRAGMENT_META).reduce((acc, k) => acc + ((tplStore[k] || []).length), 0);

    section.innerHTML = `
        <div id="documents-content-wrapper">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:20px; border-bottom:2px solid #e2e8f0; padding-bottom:14px;">
                <div>
                    <h2 style="margin:0; font-size:22px; color:#0f172a; display:flex; align-items:center; gap:10px; font-weight:800;">
                        📄 Управління документами та конструктор А4
                    </h2>
                    <p style="margin:4px 0 0 0; font-size:13px; color:#64748b;">
                        Виділяйте будь-який фрагмент у завантаженому файлі — він автоматично вирізається з файла і зберігається як шаблон відповідного блоку А4
                    </p>
                </div>
                <div style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <button type="button" id="doc-template-bank-btn" class="doc-green-btn" onclick="openAllFragmentTemplatesModal()">
                        📚 Банк шаблонів фрагментів (${totalTemplatesCount})
                    </button>
                    <label for="doc-upload-input" class="doc-green-btn">
                        ➕ Додати документи (З файлу)
                    </label>
                    <input type="file" id="doc-upload-input" multiple accept=".txt,.doc,.docx,.pdf,.rtf,.html,.xlsx,.xls,.csv,.tsv,.png,.jpg,.jpeg,.webp,.jfif,.svg,*/*" style="display:none;" onchange="handleUploadDocumentFile(event)">
                    <button type="button" id="btn-new-doc-a4" class="doc-green-btn" onclick="createNewBlankDocument()">
                        📝 Створити новий документ А4
                    </button>
                    <button type="button" class="doc-green-btn" onclick="window.openPdfLinks()">📄 PDF</button>
                </div>
            </div>

            <div style="overflow-x:auto; background:#ffffff; border-radius:10px; border:1px solid #cbd5e1; box-shadow:0 1px 4px rgba(0,0,0,0.04);">
                <table style="width:100%; border-collapse:collapse; text-align:left; font-size:14px; color:#1e293b;">
                    <thead>
                        <tr style="background:#2e7d32; color:#ffffff;">
                            <th style="padding:12px 14px; border-right:1px solid rgba(255,255,255,0.15); width:50px; text-align:center;">№</th>
                            <th style="padding:12px 14px; border-right:1px solid rgba(255,255,255,0.15);">Назва документа (можна редагувати)</th>
                            <th style="padding:12px 14px; border-right:1px solid rgba(255,255,255,0.15); width:160px;">Формат / Тип</th>
                            <th style="padding:12px 14px; border-right:1px solid rgba(255,255,255,0.15); width:110px;">Дата</th>
                            <th style="padding:12px 14px; width:430px; text-align:center;">Дії</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${docs.length === 0 ? `
                            <tr>
                                <td colspan="5" style="padding:28px; text-align:center; color:#64748b; background:#f8fafc;">
                                    Немає збережених документів. Натисніть «➕ Додати документи» або «📝 Створити новий документ А4».
                                </td>
                            </tr>
                        ` : docs.map((doc, idx) => `
                            <tr style="border-bottom:1px solid #e2e8f0; background:${idx % 2 === 0 ? '#ffffff' : '#f8fafc'};">
                                <td style="padding:10px 14px; color:#475569; font-weight:700; text-align:center; border-right:1px solid #e2e8f0;">${idx + 1}</td>
                                <td style="padding:10px 14px; border-right:1px solid #e2e8f0;">
                                    <input type="text"
                                        value="${escapeHtml(doc.name || doc.title || 'Без назви')}"
                                        onchange="updateDocumentTitleInline('${doc.id}', this.value)"
                                        style="width:100%; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:6px; padding:7px 10px; font-size:14px; font-weight:600;"
                                        title="Натисніть, щоб змінити назву документа"
                                    />
                                </td>
                                <td style="padding:10px 14px; border-right:1px solid #e2e8f0;">
                                    <span style="background:#dcfce7; color:#166534; border:1px solid #86efac; padding:4px 10px; border-radius:6px; font-size:12px; font-weight:700; display:inline-block;">
                                        ${escapeHtml(doc.type || 'Документ А4')}
                                    </span>
                                </td>
                                <td style="padding:10px 14px; color:#475569; font-weight:500; border-right:1px solid #e2e8f0;">${escapeHtml(doc.date || '—')}</td>
                                <td style="padding:10px 14px; text-align:center;">
                                    <div style="display:flex; gap:6px; justify-content:center; flex-wrap:wrap; align-items:center;">
                                        <button onclick="previewDocumentInNativeFormat('${doc.id}')"
                                            style="background:#0284c7; color:#fff; border:none; padding:7px 12px; border-radius:6px; cursor:pointer; font-size:12px; font-weight:700; display:inline-flex; align-items:center; gap:4px; box-shadow:0 1px 4px rgba(2,132,199,0.25);"
                                            title="Переглянути оригінальний документ у його рідному форматі (${(doc.originalFormat || 'файл').toUpperCase()})">
                                            👁️ Переглянути оригінал
                                        </button>
                                        <button onclick="openDocumentEditorModal('${doc.id}')"
                                            style="background:#2563eb; color:#fff; border:none; padding:7px 12px; border-radius:6px; cursor:pointer; font-size:12px; font-weight:600; display:inline-flex; align-items:center; gap:4px;"
                                            title="Відкрити конструктор А4 (шаблони, друк А4, підписи)">
                                            📝 Конструктор А4
                                        </button>
                                        <button onclick="downloadOriginalDocFile('${doc.id}')"
                                            style="background:#059669; color:#fff; border:none; padding:7px 11px; border-radius:6px; cursor:pointer; font-size:12px; font-weight:600; display:inline-flex; align-items:center; gap:4px;"
                                            title="Завантажити у тому форматі, в якому файл був завантажений">
                                            📥 Скачати
                                        </button>
                                        <button onclick="deleteDocumentById('${doc.id}')"
                                            style="background:#ef4444; color:#fff; border:none; padding:7px 10px; border-radius:6px; cursor:pointer; font-size:12px; font-weight:600;"
                                            title="Видалити документ">
                                            🗑️
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div id="doc-editor-workspace" style="display:none; margin-top:24px;"></div>
        </div>
    `;
}
window.renderDocumentsMainView = renderDocumentsMainView;

// ==========================================
// ЗАВАНТАЖЕННЯ ФАЙЛІВ ІЗ ЗБЕРЕЖЕННЯМ ОРИГІНАЛЬНОГО ФОРМАТУ
// ==========================================

window.updateDocumentTitleInline = function (docId, newName) {
    const docs = getSavedDocumentsList();
    const target = docs.find(d => d.id === docId);
    if (!target) return;
    target.name = newName.trim() || 'Без назви';
    target.title = target.name;
    saveDocumentsList(docs);
};

window.previewDocumentInNativeFormat = async function (docId) {
    const docs = getSavedDocumentsList();
    const doc = docs.find(d => d.id === docId);
    if (!doc) return;

    let dataUrl = doc.fileDataUrl || '';
    let fileName = doc.originalFileName || doc.name || doc.title || 'Документ';
    let ext = (doc.originalFormat || (fileName.includes('.') ? fileName.split('.').pop() : '') || 'a4').toLowerCase();

    if (!dataUrl) {
        const idbRecord = await getDocBinaryFromIDB(docId);
        if (idbRecord && idbRecord.fileDataUrl) {
            dataUrl = idbRecord.fileDataUrl;
            if (idbRecord.originalFileName) fileName = idbRecord.originalFileName;
            if (idbRecord.ext) ext = idbRecord.ext.toLowerCase();
        }
    }

    if (typeof openUniversalFilePreviewModal === 'function') {
        openUniversalFilePreviewModal({
            name: fileName,
            ext: ext,
            dataUrl: dataUrl,
            bodyHtml: doc.bodyHtml || '',
            content: doc.content || '',
            date: doc.date || ''
        });
    } else {
        alert('Помилка: модуль перегляду недоступний.');
    }
};

window.handleUploadDocumentFile = async function (event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    const docs = getSavedDocumentsList();

    for (const file of files) {
        const ext = (file.name.includes('.') ? file.name.split('.').pop() : '').toLowerCase();
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const newDocId = 'doc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);

        let bodyText = '';
        let bodyHtml = '';
        let originalFormat = ext || 'a4';
        const dataUrl = await readFileAsDataURLAsync(file);

        const binarySaved = await saveDocBinaryToIDB(newDocId, {
            fileDataUrl: dataUrl,
            originalFileName: file.name,
            mimeType: file.type || 'application/octet-stream',
            ext: ext
        });
        if (!binarySaved) { showDocToast('Файл не збережено. Перевірте вільне місце у браузері.', '#dc2626'); continue; }

        if (ext === 'txt' || ext === 'html' || ext === 'rtf' || ext === 'md' || ext === 'json' || ext === 'xml' || ext === 'log') {
            bodyText = await readFileAsTextAsync(file);
            if (ext === 'html') {
                bodyHtml = bodyText;
            }
        } else if (ext === 'docx') {
            const buffer = await readFileAsArrayBufferAsync(file);
            if (typeof window.mammoth !== 'undefined' && window.mammoth.convertToHtml) {
                try {
                    const mRes = await window.mammoth.convertToHtml({ arrayBuffer: buffer });
                    if (mRes && mRes.value) bodyHtml = mRes.value;
                } catch(e) {}
            }
            const parsed = await extractDocxRichHtmlAndText(buffer);
            if (parsed && (parsed.html || parsed.text)) {
                if (!bodyHtml) bodyHtml = parsed.html;
                bodyText = parsed.text;
            } else {
                bodyText = `Документ Word: «${file.name}».\nВи можете редагувати текст на аркуші А4 або завантажити оригінал кнопкою «📥 Скачати».`;
            }
        } else if (ext === 'doc') {
            const buffer = await readFileAsArrayBufferAsync(file);
            if (typeof extractDocBinaryText === 'function') {
                bodyText = extractDocBinaryText(buffer);
            }
            if (!bodyText) bodyText = `Документ Word (.DOC): «${file.name}».`;
        } else if (ext === 'xlsx' || ext === 'xls') {
            const buffer = await readFileAsArrayBufferAsync(file);
            if (typeof window.XLSX !== 'undefined') {
                try {
                    const wb = window.XLSX.read(buffer, { type: 'array' });
                    const firstSheetName = wb.SheetNames[0];
                    if (firstSheetName) {
                        const s = wb.Sheets[firstSheetName];
                        bodyHtml = window.XLSX.utils.sheet_to_html(s, { header: '', footer: '' });
                        bodyText = window.XLSX.utils.sheet_to_csv(s);
                    }
                } catch(e) {}
            }
            if (!bodyText) bodyText = `Таблиця Excel: «${file.name}»`;
        } else if (ext === 'csv' || ext === 'tsv') {
            bodyText = await readFileAsTextAsync(file);
            const lines = bodyText.trim().split(/\r?\n/);
            const delim = ext === 'tsv' ? '\t' : (lines[0] && lines[0].includes(';') ? ';' : ',');
            let tHtml = '<table style="width:100%; border-collapse:collapse; font-size:12px;">';
            lines.slice(0, 150).forEach((line, rIdx) => {
                const cells = line.split(delim);
                const tag = rIdx === 0 ? 'th' : 'td';
                tHtml += `<tr style="${rIdx === 0 ? 'background:#e2e8f0; font-weight:bold;' : ''}">`;
                cells.forEach(c => { tHtml += `<${tag} style="border:1px solid #cbd5e1; padding:4px 6px;">${escapeHtml(c.trim())}</${tag}>`; });
                tHtml += '</tr>';
            });
            tHtml += '</table>';
            bodyHtml = tHtml;
        } else if (ext === 'pdf') {
            bodyText = `PDF-документ: «${file.name}»`;
        } else if (['png', 'jpg', 'jpeg', 'webp', 'jfif', 'svg', 'gif', 'bmp'].includes(ext)) {
            bodyHtml = `<div style="text-align:center;"><img src="${dataUrl}" style="max-width:100%; height:auto;" /></div>`;
            bodyText = '';
        } else {
            bodyText = `Файл «${file.name}» (${ext.toUpperCase()}) завантажено.`;
        }

        const newDoc = {
            id: newDocId,
            name: cleanName,
            title: cleanName,
            originalFileName: file.name,
            originalFormat: originalFormat,
            type: `Файл .${ext.toUpperCase() || 'DOC'}`,
            date: new Date().toLocaleDateString('uk-UA'),
            content: bodyText,
            bodyHtml: bodyHtml,
            hasOriginalBinary: true,
            fileDataUrl: dataUrl.length < 250000 ? dataUrl : '',
            layout: getDefaultLayoutState()
        };
        newDoc.layout.docTitle.text = cleanName.toUpperCase();
        docs.unshift(newDoc);
    }

    saveDocumentsList(docs);
    event.target.value = '';
    renderDocumentsMainView();

    if (docs[0]) {
        openDocumentEditorModal(docs[0].id);
    }
};

window.downloadOriginalDocFile = async function (docId) {
    const docs = getSavedDocumentsList();
    const doc = docs.find(d => d.id === docId);
    if (!doc) return;

    let dataUrl = doc.fileDataUrl;
    let fileName = doc.originalFileName || ((doc.name || 'document') + '.' + (doc.originalFormat || 'docx'));

    if (!dataUrl) {
        const idbRecord = await getDocBinaryFromIDB(docId);
        if (idbRecord && idbRecord.fileDataUrl) {
            dataUrl = idbRecord.fileDataUrl;
            if (idbRecord.originalFileName) fileName = idbRecord.originalFileName;
        }
    }

    if (!dataUrl) {
        showDocToast('Оригінальний бінарний файл не знайдено. Ви можете роздрукувати документ через «🖨️ Друк А4».', '#d97706');
        return;
    }

    downloadUniversalFile(encodeURIComponent(dataUrl), encodeURIComponent(fileName));
};

function readFileAsTextAsync(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(String(e.target.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsText(file, 'UTF-8');
    });
}

function readFileAsDataURLAsync(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(String(e.target.result || ''));
        reader.onerror = () => resolve('');
        reader.readAsDataURL(file);
    });
}

function readFileAsArrayBufferAsync(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = (e) => resolve(e.target.result);
        reader.onerror = () => resolve(new ArrayBuffer(0));
        reader.readAsArrayBuffer(file);
    });
}

window.createNewBlankDocument = function () {
    const docs = getSavedDocumentsList();
    const newDoc = {
        id: 'doc_' + Date.now(),
        name: 'Новий документ А4',
        title: 'Новий документ А4',
        originalFormat: 'a4',
        type: 'Конструктор А4',
        date: new Date().toLocaleDateString('uk-UA'),
        content: 'Введіть основний текст документа тут...',
        bodyHtml: '',
        layout: getDefaultLayoutState()
    };
    docs.unshift(newDoc);
    saveDocumentsList(docs);
    renderDocumentsMainView();
    openDocumentEditorModal(newDoc.id);
};

// ==========================================
// КОНСТРУКТОР А4 ТА ПАНЕЛЬ ШАБЛОНІВ ПО 5 ФРАГМЕНТАХ
// ==========================================

window.openDocumentEditorModal = async function (docId) {
    if (currentEditingDocId && currentEditingDocId !== docId && typeof window.saveDocumentEditorDraft === 'function') window.saveDocumentEditorDraft();
    if (documentAutoSaveObserver) documentAutoSaveObserver.disconnect();
    clearTimeout(documentAutoSaveTimer);
    const docs = getSavedDocumentsList();
    const doc = docs.find(d => d.id === docId);
    if (!doc) return;

    currentEditingDocId = docId;
    documentEditorLoading = true;

    let binaryDataUrl = doc.fileDataUrl || '';
    if (!binaryDataUrl && doc.hasOriginalBinary) {
        const idbData = await getDocBinaryFromIDB(docId);
        if (idbData && idbData.fileDataUrl) {
            binaryDataUrl = idbData.fileDataUrl;
        }
    }

    const def = getDefaultLayoutState();
    const savedLayout = doc.layout || {};

    docLayoutState = {
        leftHeader: { ...def.leftHeader, ...(savedLayout.leftHeader || {}) },
        rightHeader: { ...def.rightHeader, ...(savedLayout.rightHeader || {}), rotate: 0 },
        docTitle: {
            ...def.docTitle,
            ...(savedLayout.docTitle || {}),
            rotate: 0,
            gapFromHeaders: typeof savedLayout.docTitle?.gapFromHeaders === 'number' ? savedLayout.docTitle.gapFromHeaders : 22,
            gapToBody: typeof savedLayout.docTitle?.gapToBody === 'number' ? savedLayout.docTitle.gapToBody : 18
        },
        bodyStyle: { ...def.bodyStyle, ...(savedLayout.bodyStyle || {}) },
        signers: {
            ...def.signers,
            ...(savedLayout.signers || {}),
            rotate: 0,
            rows: Array.isArray(savedLayout.signers?.rows) && savedLayout.signers.rows.length
                ? savedLayout.signers.rows.map(r => ({ ...r }))
                : [{ role: 'Командир підрозділу', name: 'Ім\'я ПРІЗВИЩЕ', roleHtml: '', nameHtml: '' }]
        },
        signature: { ...def.signature, ...(savedLayout.signature || {}) }
    };

    docLayoutState.leftHeader.fontFamily = normalizeWordFontName(docLayoutState.leftHeader.fontFamily);
    docLayoutState.rightHeader.fontFamily = normalizeWordFontName(docLayoutState.rightHeader.fontFamily);
    docLayoutState.docTitle.fontFamily = normalizeWordFontName(docLayoutState.docTitle.fontFamily);
    docLayoutState.bodyStyle.fontFamily = normalizeWordFontName(docLayoutState.bodyStyle.fontFamily);
    docLayoutState.signers.fontFamily = normalizeWordFontName(docLayoutState.signers.fontFamily);

    const workspace = document.getElementById('doc-editor-workspace');
    if (!workspace) return;
    workspace.style.display = 'block';

    const ext = (doc.originalFormat || '').toLowerCase();
    const isPdf = ext === 'pdf' && binaryDataUrl;

    const fontOptionsHtml = WORD_FONTS_LIST.map(f =>
        `<option value="${escapeHtml(f.value)}">${escapeHtml(f.label)}</option>`
    ).join('');

    const tplStore = getFragmentTemplatesStore();

    workspace.innerHTML = `
        <div style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:12px; padding:18px; color:#0f172a; box-shadow:0 4px 16px rgba(0,0,0,0.06);">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; padding-bottom:14px; border-bottom:1px solid #cbd5e1; margin-bottom:16px;">
                <div style="display:flex; align-items:center; gap:10px; flex:1; min-width:280px;">
                    <span style="font-weight:700; color:#334155; white-space:nowrap;">📝 Назва документа:</span>
                    <input type="text" id="doc-editor-name-input" value="${escapeHtml(doc.name || doc.title || '')}"
                        style="flex:1; max-width:420px; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:8px; padding:8px 12px; font-size:15px; font-weight:700;"
                    />
                    <span style="background:#e2e8f0; color:#334155; padding:5px 10px; border-radius:6px; font-size:12px; font-weight:700;">
                        Формат: ${(ext || 'A4').toUpperCase()}
                    </span>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" onclick="previewDocumentInNativeFormat('${doc.id}')"
                        style="background:#0284c7; color:#fff; border:none; padding:9px 15px; border-radius:8px; cursor:pointer; font-weight:700; font-size:13px; display:inline-flex; align-items:center; gap:6px; box-shadow:0 2px 8px rgba(2,132,199,0.3);">
                        👁️ Переглянути оригінал (${(ext || 'файл').toUpperCase()})
                    </button>
                    <button type="button" onclick="openAllFragmentTemplatesModal()" style="background:#7c3aed; color:#fff; border:none; padding:9px 14px; border-radius:8px; cursor:pointer; font-weight:700; font-size:13px;">
                        📚 Усі шаблони фрагментів
                    </button>
                    ${binaryDataUrl ? `
                        <button onclick="downloadOriginalDocFile('${doc.id}')" style="background:#059669; color:#fff; border:none; padding:9px 15px; border-radius:8px; cursor:pointer; font-weight:700; font-size:13px;">
                            📥 Завантажити (${(ext || 'файл').toUpperCase()})
                        </button>
                    ` : ''}
                    <button onclick="saveCurrentDocumentFromEditor()" style="background:#16a34a; color:#fff; border:none; padding:9px 18px; border-radius:8px; cursor:pointer; font-weight:700; font-size:14px;">
                        💾 Зберегти зміни
                    </button>
                    <button onclick="printCurrentA4Document()" style="background:#2563eb; color:#fff; border:none; padding:9px 16px; border-radius:8px; cursor:pointer; font-weight:700; font-size:14px;">
                        🖨️ Друк А4
                    </button>
                    <button onclick="closeDocumentEditorWorkspace()" style="background:#64748b; color:#fff; border:none; padding:9px 15px; border-radius:8px; cursor:pointer; font-weight:600; font-size:14px;">
                        ✖ Закрити
                    </button>
                </div>
            </div>

            ${isPdf ? `
                <div style="margin-bottom:18px; background:#ffffff; border:1px solid #cbd5e1; border-radius:10px; padding:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                        <strong style="color:#0f172a; font-size:14px;">📄 Перегляд оригінального PDF-файлу: ${escapeHtml(doc.originalFileName || doc.name)}</strong>
                        <span style="font-size:12px; color:#64748b;">Відкрито у рідному форматі PDF</span>
                    </div>
                    <iframe src="${binaryDataUrl}" style="width:100%; height:780px; border:1px solid #cbd5e1; border-radius:8px; background:#fff;"></iframe>
                </div>
            ` : ''}

            <div style="display:grid; grid-template-columns: 430px 1fr; gap:20px; align-items:start;">
                
                <!-- ЛІВА ПАНЕЛЬ НАЛАШТУВАНЬ ТА ШАБЛОНІВ ПО КОЖНОМУ ФРАГМЕНТУ -->
                <div style="background:#ffffff; border:1px solid #cbd5e1; border-radius:10px; padding:14px; max-height:980px; overflow-y:auto; display:block; box-shadow:0 1px 4px rgba(0,0,0,0.04);">
                    
                    <!-- Блок Шрифтів -->
                    <div style="background:#eff6ff; border:1px solid #93c5fd; border-radius:8px; padding:12px; margin-bottom:14px;">
                        <div style="font-weight:800; font-size:13px; color:#1e40af; margin-bottom:6px;">
                            🔤 Шрифт і форматування (Слово або весь блок)
                        </div>
                        <div style="font-size:11px; color:#334155; margin-bottom:8px; line-height:1.35;">
                            Виділіть <b>одне слово/фразу</b> на аркуші А4 — зміниться тільки виділене. Якщо нічого не виділено — зміниться весь активний блок.
                        </div>

                        <div style="display:grid; grid-template-columns: 1fr 78px 78px; gap:6px; margin-bottom:8px;">
                            <div>
                                <label style="font-size:11px; color:#475569; font-weight:600; display:block; margin-bottom:2px;">Шрифт (усі шрифти Word)</label>
                                <select id="ctrl-font-family"
                                    onmousedown="preserveCurrentSelection()"
                                    onchange="applyFormattingControl('fontFamily', this.value)"
                                    style="width:100%; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:5px; font-size:12px;">
                                    ${fontOptionsHtml}
                                </select>
                            </div>
                            <div>
                                <label style="font-size:11px; color:#475569; font-weight:600; display:block; margin-bottom:2px;">Розмір</label>
                                <input type="number" id="ctrl-font-size" min="8" max="72" value="${docLayoutState.bodyStyle.fontSize}"
                                    onmousedown="preserveCurrentSelection()"
                                    oninput="applyFormattingControl('fontSize', this.value)"
                                    style="width:100%; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:5px; font-size:12px;" />
                            </div>
                            <div>
                                <label style="font-size:11px; color:#475569; font-weight:600; display:block; margin-bottom:2px;">Інтервал</label>
                                <input type="number" id="ctrl-line-height" min="0.8" max="3.0" step="0.05" value="${docLayoutState.bodyStyle.lineHeight}"
                                    onmousedown="preserveCurrentSelection()"
                                    oninput="applyFormattingControl('lineHeight', this.value)"
                                    style="width:100%; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:5px; font-size:12px;" />
                            </div>
                        </div>

                        <div style="display:flex; gap:5px; flex-wrap:wrap;">
                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('bold')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; font-weight:bold; font-size:13px;">B</button>
                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('italic')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; font-style:italic; font-size:13px;">I</button>
                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('underline')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; text-decoration:underline; font-size:13px;">U</button>

                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('align', 'left')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; font-size:12px;">⬅</button>
                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('align', 'center')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; font-size:12px;">↔</button>
                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('align', 'right')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; font-size:12px;">➡</button>
                            <button type="button" onmousedown="event.preventDefault(); applyFormattingControl('align', 'justify')"
                                style="flex:1; background:#ffffff; color:#0f172a; border:1px solid #94a3b8; border-radius:5px; padding:6px 8px; cursor:pointer; font-size:12px;">☰</button>
                        </div>
                    </div>

                    <!-- ФРАГМЕНТ 1: ВЕРХНЯ ЛІВА ШАПКА + ШАБЛОНИ -->
                    <div style="background:#f0f9ff; border:1px solid #7dd3fc; border-radius:8px; padding:10px; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <span style="font-weight:800; font-size:13px; color:#0284c7;">↖️ 1. Верхня ліва шапка (Шаблони):</span>
                            <button type="button" onclick="resetBlockPosition('leftHeader')" style="background:#e0f2fe; color:#0369a1; border:1px solid #7dd3fc; border-radius:4px; padding:2px 8px; font-size:11px; cursor:pointer; font-weight:700;">
                                📍 На місце
                            </button>
                        </div>
                        <div id="tpl-widget-box-leftHeader">${buildFragmentTemplateBoxHtml('leftHeader')}</div>
                        <textarea id="inp-left-header" rows="2"
                            onfocus="setActiveBlockForFormatting('doc-ed-left-header')"
                            oninput="updateBlockTextFromSidebar('leftHeader', this.value)"
                            style="width:100%; box-sizing:border-box; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:6px; padding:6px; font-size:12px; resize:vertical;">${escapeHtml(docLayoutState.leftHeader.text)}</textarea>
                        <div style="display:flex; align-items:center; gap:8px; margin-top:6px;">
                            <span style="font-size:11px; color:#475569; white-space:nowrap;">🔄 Поворот: <b id="lbl-rot-left">${docLayoutState.leftHeader.rotate}°</b></span>
                            <input type="range" min="-180" max="180" value="${docLayoutState.leftHeader.rotate}"
                                oninput="updateBlockRotation('leftHeader', this.value)" style="flex:1;" />
                            <button type="button" onclick="updateBlockRotation('leftHeader', 0)" style="background:#e2e8f0; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; font-size:11px; cursor:pointer;">0°</button>
                        </div>
                    </div>

                    <!-- ФРАГМЕНТ 2: ВЕРХНЯ ПРАВА ШАПКА + ШАБЛОНИ -->
                    <div style="background:#f0fdf4; border:1px solid #86efac; border-radius:8px; padding:10px; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <span style="font-weight:800; font-size:13px; color:#16a34a;">↗️ 2. Верхня права шапка (Шаблони):</span>
                        </div>
                        <div id="tpl-widget-box-rightHeader">${buildFragmentTemplateBoxHtml('rightHeader')}</div>
                        <textarea id="inp-right-header" rows="3"
                            onfocus="setActiveBlockForFormatting('doc-ed-right-header')"
                            oninput="updateBlockTextFromSidebar('rightHeader', this.value)"
                            style="width:100%; box-sizing:border-box; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:6px; padding:6px; font-size:12px; resize:vertical;">${escapeHtml(docLayoutState.rightHeader.text)}</textarea>
                    </div>

                    <!-- ФРАГМЕНТ 3: ЗАГОЛОВОК ДОКУМЕНТА + ШАБЛОНИ + ВІДСТУПИ -->
                    <div style="background:#f5f3ff; border:1px solid #c4b5fd; border-radius:8px; padding:10px; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <span style="font-weight:800; font-size:13px; color:#6d28d9;">🎯 3. Заголовок документа (Шаблони):</span>
                        </div>
                        <div id="tpl-widget-box-docTitle">${buildFragmentTemplateBoxHtml('docTitle')}</div>
                        <input type="text" id="inp-doc-title" value="${escapeHtml(docLayoutState.docTitle.text)}"
                            onfocus="setActiveBlockForFormatting('doc-ed-title')"
                            oninput="updateBlockTextFromSidebar('docTitle', this.value)"
                            style="width:100%; box-sizing:border-box; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:6px; padding:7px; font-size:13px; font-weight:700; margin-bottom:10px;" />

                        <!-- Проміжок між верхніми шапками та Заголовком документа -->
                        <div style="background:#ffffff; border:1px solid #ddd6fe; border-radius:6px; padding:8px; margin-bottom:6px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                                <span style="font-size:11px; font-weight:700; color:#4c1d95;">
                                    ↕️ Проміжок від шапок до заголовка: <b id="lbl-gap-headers-title">${docLayoutState.docTitle.gapFromHeaders}px</b>
                                </span>
                                <button type="button" onclick="updateTitleGapFromHeaders(22)"
                                    style="background:#ede9fe; color:#5b21b6; border:1px solid #c4b5fd; border-radius:4px; padding:1px 6px; font-size:10px; cursor:pointer; font-weight:600;">
                                    Скинути
                                </button>
                            </div>
                            <div style="display:flex; align-items:center; gap:6px;">
                                <button type="button" onclick="stepTitleGapFromHeaders(-5)"
                                    style="background:#e2e8f0; color:#0f172a; border:1px solid #94a3b8; border-radius:4px; width:26px; height:26px; cursor:pointer; font-weight:bold; font-size:14px; line-height:1;">−</button>
                                <input type="range" id="rng-gap-headers-title" min="0" max="250" step="1" value="${docLayoutState.docTitle.gapFromHeaders}"
                                    oninput="updateTitleGapFromHeaders(this.value)" style="flex:1;" />
                                <button type="button" onclick="stepTitleGapFromHeaders(5)"
                                    style="background:#e2e8f0; color:#0f172a; border:1px solid #94a3b8; border-radius:4px; width:26px; height:26px; cursor:pointer; font-weight:bold; font-size:14px; line-height:1;">+</button>
                                <input type="number" id="num-gap-headers-title" min="0" max="350" value="${docLayoutState.docTitle.gapFromHeaders}"
                                    oninput="updateTitleGapFromHeaders(this.value)"
                                    style="width:54px; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:3px 5px; font-size:12px; text-align:center;" />
                            </div>
                        </div>

                        <!-- Відступ від Заголовка до основного тексту -->
                        <div style="background:#ffffff; border:1px solid #ddd6fe; border-radius:6px; padding:8px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                                <span style="font-size:11px; font-weight:700; color:#4c1d95;">
                                    ↕️ Проміжок від заголовка до тексту: <b id="lbl-gap-title-body">${docLayoutState.docTitle.gapToBody}px</b>
                                </span>
                                <button type="button" onclick="updateTitleGapToBody(18)"
                                    style="background:#ede9fe; color:#5b21b6; border:1px solid #c4b5fd; border-radius:4px; padding:1px 6px; font-size:10px; cursor:pointer; font-weight:600;">
                                    Скинути
                                </button>
                            </div>
                            <div style="display:flex; align-items:center; gap:6px;">
                                <button type="button" onclick="stepTitleGapToBody(-5)"
                                    style="background:#e2e8f0; color:#0f172a; border:1px solid #94a3b8; border-radius:4px; width:26px; height:26px; cursor:pointer; font-weight:bold; font-size:14px; line-height:1;">−</button>
                                <input type="range" id="rng-gap-title-body" min="0" max="200" step="1" value="${docLayoutState.docTitle.gapToBody}"
                                    oninput="updateTitleGapToBody(this.value)" style="flex:1;" />
                                <button type="button" onclick="stepTitleGapToBody(5)"
                                    style="background:#e2e8f0; color:#0f172a; border:1px solid #94a3b8; border-radius:4px; width:26px; height:26px; cursor:pointer; font-weight:bold; font-size:14px; line-height:1;">+</button>
                                <input type="number" id="num-gap-title-body" min="0" max="300" value="${docLayoutState.docTitle.gapToBody}"
                                    oninput="updateTitleGapToBody(this.value)"
                                    style="width:54px; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:3px 5px; font-size:12px; text-align:center;" />
                            </div>
                        </div>
                    </div>

                    <!-- ФРАГМЕНТ 4: ОСНОВНИЙ ТЕКСТ ДОКУМЕНТА + ШАБЛОНИ -->
                    <div style="background:#f0fdfa; border:1px solid #5eead4; border-radius:8px; padding:10px; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <span style="font-weight:800; font-size:13px; color:#0f766e;">📝 4. Основний текст документа (Шаблони):</span>
                        </div>
                        <div id="tpl-widget-box-bodyText">${buildFragmentTemplateBoxHtml('bodyText')}</div>
                        <textarea id="inp-body-text" rows="4"
                            onfocus="setActiveBlockForFormatting('doc-ed-body-text')"
                            oninput="updateBodyTextFromSidebar(this.value)"
                            placeholder="Основний текст документа..."
                            style="width:100%; box-sizing:border-box; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:6px; padding:6px; font-size:12px; resize:vertical;">${escapeHtml(doc.content || '')}</textarea>
                    </div>

                    <!-- ФРАГМЕНТ 5: ХТО ПІДПИСАВ ДОКУМЕНТ + ШАБЛОНИ -->
                    <div style="background:#fffbeb; border:2px solid #f59e0b; border-radius:8px; padding:12px; margin-bottom:12px; height:auto; overflow:visible;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; flex-wrap:wrap; gap:6px;">
                            <span style="font-weight:800; font-size:13px; color:#b45309;">👤 5. Хто підписав документ (Шаблони):</span>
                            <button type="button" onclick="addSignerRow()" style="background:#f59e0b; color:#ffffff; border:none; border-radius:5px; padding:5px 10px; font-size:12px; font-weight:700; cursor:pointer;">
                                ➕ Додати рядок
                            </button>
                        </div>
                        <div id="tpl-widget-box-signers">${buildFragmentTemplateBoxHtml('signers')}</div>
                        <div id="signers-rows-container" style="display:flex; flex-direction:column; gap:10px; height:auto; overflow:visible;"></div>
                    </div>

                    <!-- 6. ДОДАТИ ПІДПИС (З ФАЙЛУ) -->
                    <div style="background:#fdf2f8; border:1px solid #f472b6; border-radius:8px; padding:10px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                            <span style="font-weight:700; font-size:13px; color:#be185d;">✍️ Додати графічний підпис (з файлу):</span>
                            ${docLayoutState.signature.dataUrl ? `
                                <button type="button" onclick="removeSignatureImage()" style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 8px; font-size:11px; cursor:pointer;">Видалити</button>
                            ` : ''}
                        </div>
                        <input type="file" accept="image/*" onchange="handleSignatureFileUpload(event)"
                            style="width:100%; font-size:12px; color:#334155; margin-bottom:8px;" />

                        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:6px; margin-bottom:6px;">
                            <div>
                                <label style="font-size:11px; color:#475569; display:block;">Колір підпису:</label>
                                <select id="sig-color-select" onchange="changeSignatureColor(this.value)"
                                    style="width:100%; background:#ffffff; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:4px; font-size:12px;">
                                    <option value="original" ${docLayoutState.signature.colorMode === 'original' ? 'selected' : ''}>Оригінал (прозорий фон)</option>
                                    <option value="#0033cc" ${docLayoutState.signature.colorMode === '#0033cc' ? 'selected' : ''}>Синя ручка</option>
                                    <option value="#1e1b4b" ${docLayoutState.signature.colorMode === '#1e1b4b' ? 'selected' : ''}>Темно-синій</option>
                                    <option value="#000000" ${docLayoutState.signature.colorMode === '#000000' ? 'selected' : ''}>Чорний</option>
                                    <option value="#6d28d9" ${docLayoutState.signature.colorMode === '#6d28d9' ? 'selected' : ''}>Фіолетовий</option>
                                </select>
                            </div>
                            <div>
                                <label style="font-size:11px; color:#475569; display:block;">Ширина: <b id="lbl-sig-width">${docLayoutState.signature.width}px</b></label>
                                <input type="range" min="60" max="380" value="${docLayoutState.signature.width}"
                                    oninput="updateSignatureSize(this.value)" style="width:100%;" />
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; gap:8px;">
                            <span style="font-size:11px; color:#475569;">🔄 Поворот: <b id="lbl-sig-rot">${docLayoutState.signature.rotate}°</b></span>
                            <input type="range" min="-180" max="180" value="${docLayoutState.signature.rotate}"
                                oninput="updateSignatureRotation(this.value)" style="flex:1;" />
                            <button type="button" onclick="updateSignatureRotation(0)" style="background:#e2e8f0; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:2px 6px; font-size:11px; cursor:pointer;">0°</button>
                        </div>
                    </div>

                </div>

                <!-- ПРАВА ЧАСТИНА: ПАНЕЛЬ ШВИДКОГО ВИРІЗАННЯ З ФАЙЛА + АРКУШ А4 -->
                <div style="display:flex; flex-direction:column; gap:12px;">
                    
                    <!-- Верхня панель швидкого вилучення виділеного фрагмента з файла у шаблон -->
                    <div style="background:#1e293b; color:#ffffff; border-radius:10px; padding:12px 16px; box-shadow:0 3px 10px rgba(0,0,0,0.12);">
                        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
                            <div style="font-size:13px; font-weight:700; color:#f8fafc; display:flex; align-items:center; gap:6px;">
                                <span>✂️ Швидке створення шаблону з файла:</span>
                                <span style="font-size:12px; font-weight:400; color:#cbd5e1;">Виділіть мишкою потрібний текст на аркуші А4 нижче та натисніть, куди його перенести:</span>
                            </div>
                            <label style="display:inline-flex; align-items:center; gap:6px; background:#334155; padding:4px 10px; border-radius:6px; font-size:12px; color:#fde047; font-weight:700; cursor:pointer;">
                                <input type="checkbox" id="chk-cut-from-file-top" ${cutFromFileOnExtract ? 'checked' : ''} onchange="toggleCutFromFileMode(this.checked)" style="cursor:pointer;" />
                                Видаляти виділений фрагмент з файла і додавати як шаблон
                            </label>
                        </div>
                        <div style="display:grid; grid-template-columns: repeat(5, 1fr); gap:8px;">
                            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('leftHeader')"
                                style="background:#0284c7; color:#fff; border:none; border-radius:6px; padding:8px 10px; font-size:12px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px;">
                                ↖️ 1. В Ліву шапку
                            </button>
                            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('rightHeader')"
                                style="background:#16a34a; color:#fff; border:none; border-radius:6px; padding:8px 10px; font-size:12px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px;">
                                ↗️ 2. В Праву шапку
                            </button>
                            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('docTitle')"
                                style="background:#7c3aed; color:#fff; border:none; border-radius:6px; padding:8px 10px; font-size:12px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px;">
                                🎯 3. В Заголовок
                            </button>
                            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('bodyText')"
                                style="background:#0f766e; color:#fff; border:none; border-radius:6px; padding:8px 10px; font-size:12px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px;">
                                📝 4. В Основний текст
                            </button>
                            <button type="button" onmousedown="event.preventDefault(); extractSelectionToFragmentTemplate('signers')"
                                style="background:#d97706; color:#fff; border:none; border-radius:6px; padding:8px 10px; font-size:12px; font-weight:700; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:5px;">
                                👤 5. В Підписанти
                            </button>
                        </div>
                    </div>

                    <!-- Контейнер Аркуша А4 -->
                    <div style="background:#e2e8f0; border:1px solid #cbd5e1; border-radius:10px; padding:24px; overflow:auto; display:flex; justify-content:center;">
                        <div id="a4-paper-sheet" style="width:210mm; min-height:297mm; height:auto; background:#ffffff; color:#000000; padding:20mm 18mm 20mm 25mm; box-sizing:border-box; box-shadow:0 8px 30px rgba(0,0,0,0.18); position:relative; overflow:visible;">
                            
                            <!-- Верхній рядок шапок (1. Ліва шапка + 2. Права шапка) -->
                            <div id="doc-ed-headers-row" style="display:${(!docLayoutState.leftHeader.text && !docLayoutState.leftHeader.html && !docLayoutState.rightHeader.text && !docLayoutState.rightHeader.html && (doc.bodyHtml || doc.content)) ? 'none' : 'flex'}; justify-content:space-between; align-items:flex-start; gap:16px; margin-bottom:${docLayoutState.docTitle.gapFromHeaders}px; position:relative; min-height:${(!docLayoutState.leftHeader.text && !docLayoutState.rightHeader.text) ? '0px' : '45px'};">
                                
                                <!-- 1. ВЕРХНЯ ЛІВА ШАПКА -->
                                <div id="doc-ed-left-header-wrap"
                                    style="position:relative; width:${docLayoutState.leftHeader.width}px; transform:translate(${docLayoutState.leftHeader.x}px, ${docLayoutState.leftHeader.y}px) rotate(${docLayoutState.leftHeader.rotate}deg); transform-origin:center center; z-index:5;">
                                    <div class="a4-non-print-helper" style="display:flex; align-items:center; gap:4px; margin-bottom:3px; flex-wrap:wrap;">
                                        <div id="doc-ed-left-header-handle"
                                            title="Потягніть мишкою, щоб перемістити ліву шапку"
                                            style="display:inline-block; background:#e0f2fe; color:#0369a1; border:1px dashed #0284c7; border-radius:4px; padding:1px 6px; font-size:10px; cursor:move; user-select:none;">
                                            ✥ Перемістити
                                        </div>
                                        <select id="sheet-quick-tpl-leftHeader"
                                            onchange="if(this.value){ applyFragmentTemplateById('leftHeader', this.value, false); this.value=''; }"
                                            style="max-width:145px; background:#f0f9ff; color:#0369a1; border:1px solid #7dd3fc; border-radius:4px; font-size:10px; padding:1px 3px; cursor:pointer;"
                                            title="Швидкий вибір шаблону лівої шапки">
                                            <option value="">↖️ Шаблон: Ліва (${(tplStore.leftHeader || []).length})</option>
                                            ${(tplStore.leftHeader || []).map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)}</option>`).join('')}
                                        </select>
                                    </div>
                                    <div id="doc-ed-left-header"
                                        contenteditable="true"
                                        onfocus="setActiveBlockForFormatting('doc-ed-left-header')"
                                        onmouseup="preserveCurrentSelection()"
                                        onkeyup="preserveCurrentSelection(); syncRichBlockToState('leftHeader')"
                                        style="outline:none; min-height:36px; white-space:pre-wrap; word-break:break-word; padding:3px; border:1px dashed transparent; font-family:${docLayoutState.leftHeader.fontFamily}; font-size:${docLayoutState.leftHeader.fontSize}pt; line-height:${docLayoutState.leftHeader.lineHeight}; text-align:${docLayoutState.leftHeader.align}; font-weight:${docLayoutState.leftHeader.bold ? 'bold' : 'normal'}; font-style:${docLayoutState.leftHeader.italic ? 'italic' : 'normal'}; text-decoration:${docLayoutState.leftHeader.underline ? 'underline' : 'none'};"
                                    >${docLayoutState.leftHeader.html || escapeHtml(docLayoutState.leftHeader.text)}</div>
                                </div>

                                <!-- 2. ВЕРХНЯ ПРАВА ШАПКА -->
                                <div id="doc-ed-right-header-wrap" style="width:${docLayoutState.rightHeader.width}px; margin-left:auto;">
                                    <div class="a4-non-print-helper" style="display:flex; justify-content:flex-end; align-items:center; gap:4px; margin-bottom:3px;">
                                        <select id="sheet-quick-tpl-rightHeader"
                                            onchange="if(this.value){ applyFragmentTemplateById('rightHeader', this.value, false); this.value=''; }"
                                            style="max-width:190px; background:#f0fdf4; color:#15803d; border:1px solid #86efac; border-radius:4px; font-size:10px; padding:1px 4px; cursor:pointer;"
                                            title="Швидкий вибір шаблону правої шапки">
                                            <option value="">↗️ Шаблон: Права шапка (${(tplStore.rightHeader || []).length})</option>
                                            ${(tplStore.rightHeader || []).map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)}</option>`).join('')}
                                        </select>
                                    </div>
                                    <div id="doc-ed-right-header"
                                        contenteditable="true"
                                        onfocus="setActiveBlockForFormatting('doc-ed-right-header')"
                                        onmouseup="preserveCurrentSelection()"
                                        onkeyup="preserveCurrentSelection(); syncRichBlockToState('rightHeader')"
                                        style="outline:none; min-height:46px; white-space:pre-wrap; word-break:break-word; padding:3px; font-family:${docLayoutState.rightHeader.fontFamily}; font-size:${docLayoutState.rightHeader.fontSize}pt; line-height:${docLayoutState.rightHeader.lineHeight}; text-align:${docLayoutState.rightHeader.align}; font-weight:${docLayoutState.rightHeader.bold ? 'bold' : 'normal'}; font-style:${docLayoutState.rightHeader.italic ? 'italic' : 'normal'}; text-decoration:${docLayoutState.rightHeader.underline ? 'underline' : 'none'};"
                                    >${docLayoutState.rightHeader.html || escapeHtml(docLayoutState.rightHeader.text)}</div>
                                </div>
                            </div>

                            <!-- 3. ЗАГОЛОВОК ДОКУМЕНТА -->
                            <div class="a4-non-print-helper" style="display:flex; justify-content:center; margin-bottom:2px;">
                                <select id="sheet-quick-tpl-docTitle"
                                    onchange="if(this.value){ applyFragmentTemplateById('docTitle', this.value, false); this.value=''; }"
                                    style="max-width:230px; background:#f5f3ff; color:#6d28d9; border:1px solid #c4b5fd; border-radius:4px; font-size:10px; padding:1px 6px; cursor:pointer;"
                                    title="Швидкий вибір шаблону заголовка документа">
                                    <option value="">🎯 Шаблон: Заголовок (${(tplStore.docTitle || []).length})</option>
                                    ${(tplStore.docTitle || []).map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)}</option>`).join('')}
                                </select>
                            </div>
                            <div id="doc-ed-title"
                                contenteditable="true"
                                onfocus="setActiveBlockForFormatting('doc-ed-title')"
                                onmouseup="preserveCurrentSelection()"
                                onkeyup="preserveCurrentSelection(); syncRichBlockToState('docTitle')"
                                style="outline:none; margin:0 0 ${docLayoutState.docTitle.gapToBody}px 0; padding:4px; white-space:pre-wrap; word-break:break-word; font-family:${docLayoutState.docTitle.fontFamily}; font-size:${docLayoutState.docTitle.fontSize}pt; line-height:${docLayoutState.docTitle.lineHeight}; text-align:${docLayoutState.docTitle.align}; font-weight:${docLayoutState.docTitle.bold ? 'bold' : 'normal'}; font-style:${docLayoutState.docTitle.italic ? 'italic' : 'normal'}; text-decoration:${docLayoutState.docTitle.underline ? 'underline' : 'none'};"
                            >${docLayoutState.docTitle.html || escapeHtml(docLayoutState.docTitle.text)}</div>

                            <!-- 4. ОСНОВНИЙ ТЕКСТ ДОКУМЕНТА -->
                            <div class="a4-non-print-helper" style="display:flex; justify-content:flex-start; margin-bottom:2px;">
                                <select id="sheet-quick-tpl-bodyText"
                                    onchange="if(this.value){ applyFragmentTemplateById('bodyText', this.value, false); this.value=''; }"
                                    style="max-width:250px; background:#f0fdfa; color:#0f766e; border:1px solid #99f6e4; border-radius:4px; font-size:10px; padding:1px 6px; cursor:pointer;"
                                    title="Швидкий вибір шаблону основного тексту">
                                    <option value="">📝 Шаблон: Основний текст (${(tplStore.bodyText || []).length})</option>
                                    ${(tplStore.bodyText || []).map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)}</option>`).join('')}
                                </select>
                            </div>
                            <div id="doc-ed-body-text"
                                contenteditable="true"
                                onfocus="setActiveBlockForFormatting('doc-ed-body-text')"
                                onmouseup="preserveCurrentSelection()"
                                onkeyup="preserveCurrentSelection(); syncBodyTextToSidebar()"
                                style="outline:none; min-height:360px; width:100%; box-sizing:border-box; white-space:${doc.bodyHtml ? 'normal' : 'pre-wrap'}; word-break:break-word; padding:4px 0; font-family:${docLayoutState.bodyStyle.fontFamily}; font-size:${docLayoutState.bodyStyle.fontSize}pt; line-height:${docLayoutState.bodyStyle.lineHeight || 1.4}; text-align:${docLayoutState.bodyStyle.align}; font-weight:${docLayoutState.bodyStyle.bold ? 'bold' : 'normal'}; font-style:${docLayoutState.bodyStyle.italic ? 'italic' : 'normal'}; text-decoration:${docLayoutState.bodyStyle.underline ? 'underline' : 'none'};"
                            >${doc.bodyHtml ? doc.bodyHtml : escapeHtml(doc.content || '')}</div>

                            <!-- 5. БЛОК ПІДПИСАНТІВ -->
                            <div id="doc-ed-signers-wrap"
                                style="margin-top:28px; width:100%; max-width:100%; box-sizing:border-box; overflow:hidden; font-family:${docLayoutState.signers.fontFamily}; font-size:${docLayoutState.signers.fontSize}pt; line-height:${docLayoutState.signers.lineHeight}; font-weight:${docLayoutState.signers.bold ? 'bold' : 'normal'}; font-style:${docLayoutState.signers.italic ? 'italic' : 'normal'}; text-decoration:${docLayoutState.signers.underline ? 'underline' : 'none'};">
                                <div class="a4-non-print-helper" style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">
                                    <select id="sheet-quick-tpl-signers"
                                        onchange="if(this.value){ applyFragmentTemplateById('signers', this.value, false); this.value=''; }"
                                        style="max-width:250px; background:#fffbeb; color:#b45309; border:1px solid #fde68a; border-radius:4px; font-size:10px; padding:1px 6px; cursor:pointer;"
                                        title="Швидкий вибір шаблону підписантів">
                                        <option value="">👤 Шаблон: Підписанти (${(tplStore.signers || []).length})</option>
                                        ${(tplStore.signers || []).map((t, i) => `<option value="${escapeHtml(t.id)}">${i + 1}. ${escapeHtml(t.name)}</option>`).join('')}
                                    </select>
                                </div>
                                <div id="doc-ed-signers-list" style="width:100%; box-sizing:border-box;"></div>
                            </div>

                            <!-- Плаваючий підпис -->
                            <div id="doc-ed-signature-floating"
                                style="display:${docLayoutState.signature.dataUrl ? 'block' : 'none'}; position:absolute; left:${docLayoutState.signature.x}px; top:${docLayoutState.signature.y}px; width:${docLayoutState.signature.width}px; transform:rotate(${docLayoutState.signature.rotate}deg); transform-origin:center center; cursor:move; z-index:20; user-select:none;"
                                title="Перетягніть підпис мишкою у потрібне місце">
                                <img id="doc-ed-signature-img" src="${docLayoutState.signature.dataUrl || ''}"
                                    style="width:100%; height:auto; display:block; pointer-events:none;" />
                            </div>

                        </div>
                    </div>
                </div>

            </div>
        </div>
    `;

    const fontSelect = document.getElementById('ctrl-font-family');
    if (fontSelect) {
        fontSelect.value = docLayoutState.bodyStyle.fontFamily;
    }

    renderSignerRowsSidebarAndSheet();
    initDraggableLeftHeader();
    initDraggableSignature();
    documentEditorLoading = false;
    installDocumentAutoSave();
};

// ==========================================
// СИНХРОНІЗАЦІЯ ОСНОВНОГО ТЕКСТУ МІЖ САЙДБАРОМ ТА АРКУШЕМ А4
// ==========================================

window.updateBodyTextFromSidebar = function (val) {
    const bodyEl = document.getElementById('doc-ed-body-text');
    if (bodyEl) {
        bodyEl.innerText = val;
    }
};

window.syncBodyTextToSidebar = function () {
    const bodyEl = document.getElementById('doc-ed-body-text');
    const inp = document.getElementById('inp-body-text');
    if (bodyEl && inp && document.activeElement !== inp) {
        inp.value = bodyEl.innerText;
    }
};

// ==========================================
// РЕГУЛЮВАННЯ ПРОМІЖКУ МІЖ ВЕРХНІМИ ШАПКАМИ ТА ЗАГОЛОВКОМ ДОКУМЕНТА
// ==========================================

window.updateTitleGapFromHeaders = function (val) {
    const px = Math.max(0, Math.min(350, parseInt(val, 10) || 0));
    docLayoutState.docTitle.gapFromHeaders = px;

    const headersRow = document.getElementById('doc-ed-headers-row');
    if (headersRow) {
        headersRow.style.marginBottom = px + 'px';
    }

    const lbl = document.getElementById('lbl-gap-headers-title');
    if (lbl) lbl.textContent = px + 'px';

    const rng = document.getElementById('rng-gap-headers-title');
    if (rng && document.activeElement !== rng) rng.value = px;

    const num = document.getElementById('num-gap-headers-title');
    if (num && document.activeElement !== num) num.value = px;
};

window.stepTitleGapFromHeaders = function (delta) {
    const current = docLayoutState.docTitle.gapFromHeaders || 0;
    window.updateTitleGapFromHeaders(current + delta);
};

window.updateTitleGapToBody = function (val) {
    const px = Math.max(0, Math.min(300, parseInt(val, 10) || 0));
    docLayoutState.docTitle.gapToBody = px;

    const titleEl = document.getElementById('doc-ed-title');
    if (titleEl) {
        titleEl.style.marginBottom = px + 'px';
    }

    const lbl = document.getElementById('lbl-gap-title-body');
    if (lbl) lbl.textContent = px + 'px';

    const rng = document.getElementById('rng-gap-title-body');
    if (rng && document.activeElement !== rng) rng.value = px;

    const num = document.getElementById('num-gap-title-body');
    if (num && document.activeElement !== num) num.value = px;
};

window.stepTitleGapToBody = function (delta) {
    const current = docLayoutState.docTitle.gapToBody || 0;
    window.updateTitleGapToBody(current + delta);
};

// ==========================================
// ПОСЛОВНЕ ТА БЛОКОВЕ ФОРМАТУВАННЯ ШРИФТІВ
// ==========================================

window.preserveCurrentSelection = function () {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    const sheet = document.getElementById('a4-paper-sheet');
    if (sheet && sheet.contains(range.commonAncestorContainer)) {
        savedSelectionRange = range.cloneRange();
        const editableParent = (range.commonAncestorContainer.nodeType === 1
            ? range.commonAncestorContainer
            : range.commonAncestorContainer.parentElement
        )?.closest('[contenteditable="true"]');
        if (editableParent && editableParent.id) {
            activeEditableBlockId = editableParent.id;
        }
    }
};

window.setActiveBlockForFormatting = function (blockId) {
    activeEditableBlockId = blockId;
};

function restoreSavedSelection() {
    if (!savedSelectionRange) return false;
    const sheet = document.getElementById('a4-paper-sheet');
    if (!sheet || !sheet.contains(savedSelectionRange.commonAncestorContainer)) return false;
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(savedSelectionRange);
    return !savedSelectionRange.collapsed;
}

function applyStyleToSelectedRange(styleProp, styleValue) {
    if (!restoreSavedSelection()) return false;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;

    const range = sel.getRangeAt(0);
    const selectedText = range.toString();
    if (!selectedText) return false;

    if (styleProp === 'bold') {
        document.execCommand('bold', false, null);
        preserveCurrentSelection();
        return true;
    }
    if (styleProp === 'italic') {
        document.execCommand('italic', false, null);
        preserveCurrentSelection();
        return true;
    }
    if (styleProp === 'underline') {
        document.execCommand('underline', false, null);
        preserveCurrentSelection();
        return true;
    }

    if (styleProp === 'align') {
        const spanAlign = document.createElement('span');
        spanAlign.style.display = 'inline-block';
        spanAlign.style.width = '100%';
        spanAlign.style.textAlign = styleValue;
        try {
            spanAlign.appendChild(range.extractContents());
            range.insertNode(spanAlign);
            sel.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(spanAlign);
            sel.addRange(newRange);
            savedSelectionRange = newRange.cloneRange();
            return true;
        } catch (e) {
            return false;
        }
    }

    const span = document.createElement('span');
    if (styleProp === 'fontFamily') span.style.fontFamily = styleValue;
    if (styleProp === 'fontSize') span.style.fontSize = styleValue + 'pt';
    if (styleProp === 'lineHeight') span.style.lineHeight = styleValue;

    try {
        const fragment = range.extractContents();
        span.querySelectorAll?.('*').forEach(el => {
            if (styleProp === 'fontFamily') el.style.fontFamily = '';
            if (styleProp === 'fontSize') el.style.fontSize = '';
            if (styleProp === 'lineHeight') el.style.lineHeight = '';
        });
        span.appendChild(fragment);
        range.insertNode(span);

        sel.removeAllRanges();
        const newRange = document.createRange();
        newRange.selectNodeContents(span);
        sel.addRange(newRange);
        savedSelectionRange = newRange.cloneRange();
        return true;
    } catch (e) {
        return false;
    }
}

window.applyFormattingControl = function (prop, value) {
    const appliedToSelection = applyStyleToSelectedRange(prop, value);
    if (appliedToSelection) {
        syncAllRichBlocksToState();
        return;
    }

    const targetEl = document.getElementById(activeEditableBlockId) || document.getElementById('doc-ed-body-text');
    if (!targetEl) return;

    let stateObj = docLayoutState.bodyStyle;
    if (activeEditableBlockId === 'doc-ed-left-header') stateObj = docLayoutState.leftHeader;
    else if (activeEditableBlockId === 'doc-ed-right-header') stateObj = docLayoutState.rightHeader;
    else if (activeEditableBlockId === 'doc-ed-title') stateObj = docLayoutState.docTitle;
    else if (activeEditableBlockId && activeEditableBlockId.startsWith('signer-')) stateObj = docLayoutState.signers;

    if (prop === 'fontFamily') {
        stateObj.fontFamily = value;
        targetEl.style.fontFamily = value;
        targetEl.querySelectorAll('*').forEach(el => { el.style.fontFamily = value; });
    } else if (prop === 'fontSize') {
        const num = parseFloat(value) || 14;
        stateObj.fontSize = num;
        targetEl.style.fontSize = num + 'pt';
        targetEl.querySelectorAll('*').forEach(el => { el.style.fontSize = num + 'pt'; });
    } else if (prop === 'lineHeight') {
        const num = parseFloat(value) || 1.35;
        stateObj.lineHeight = num;
        targetEl.style.lineHeight = num;
    } else if (prop === 'bold') {
        stateObj.bold = !stateObj.bold;
        targetEl.style.fontWeight = stateObj.bold ? 'bold' : 'normal';
    } else if (prop === 'italic') {
        stateObj.italic = !stateObj.italic;
        targetEl.style.fontStyle = stateObj.italic ? 'italic' : 'normal';
    } else if (prop === 'underline') {
        stateObj.underline = !stateObj.underline;
        targetEl.style.textDecoration = stateObj.underline ? 'underline' : 'none';
    } else if (prop === 'align') {
        stateObj.align = value;
        targetEl.style.textAlign = value;
        targetEl.querySelectorAll('div, p').forEach(el => { el.style.textAlign = value; });
    }

    if (stateObj === docLayoutState.signers) {
        const wrap = document.getElementById('doc-ed-signers-wrap');
        if (wrap) {
            wrap.style.fontFamily = stateObj.fontFamily;
            wrap.style.fontSize = stateObj.fontSize + 'pt';
            wrap.style.lineHeight = stateObj.lineHeight;
            wrap.style.fontWeight = stateObj.bold ? 'bold' : 'normal';
            wrap.style.fontStyle = stateObj.italic ? 'italic' : 'normal';
            wrap.style.textDecoration = stateObj.underline ? 'underline' : 'none';
        }
    }
};

function syncAllRichBlocksToState() {
    syncRichBlockToState('leftHeader');
    syncRichBlockToState('rightHeader');
    syncRichBlockToState('docTitle');
    syncBodyTextToSidebar();
}

window.syncRichBlockToState = function (blockKey) {
    const map = {
        leftHeader: { elId: 'doc-ed-left-header', inpId: 'inp-left-header' },
        rightHeader: { elId: 'doc-ed-right-header', inpId: 'inp-right-header' },
        docTitle: { elId: 'doc-ed-title', inpId: 'inp-doc-title' }
    };
    const item = map[blockKey];
    if (!item) return;
    const el = document.getElementById(item.elId);
    if (!el) return;

    docLayoutState[blockKey].html = el.innerHTML;
    docLayoutState[blockKey].text = el.innerText;

    const inp = document.getElementById(item.inpId);
    if (inp && document.activeElement !== inp) {
        inp.value = el.innerText;
    }
};

window.updateBlockTextFromSidebar = function (blockKey, val) {
    docLayoutState[blockKey].text = val;
    docLayoutState[blockKey].html = escapeHtml(val);

    const idMap = {
        leftHeader: 'doc-ed-left-header',
        rightHeader: 'doc-ed-right-header',
        docTitle: 'doc-ed-title'
    };
    const el = document.getElementById(idMap[blockKey]);
    if (el) {
        el.innerText = val;
    }
};

window.updateBlockRotation = function (blockKey, deg) {
    if (blockKey !== 'leftHeader') return;
    const val = parseInt(deg, 10) || 0;
    docLayoutState.leftHeader.rotate = val;
    const lbl = document.getElementById('lbl-rot-left');
    if (lbl) lbl.textContent = val + '°';

    const wrap = document.getElementById('doc-ed-left-header-wrap');
    if (wrap) {
        wrap.style.transform = `translate(${docLayoutState.leftHeader.x}px, ${docLayoutState.leftHeader.y}px) rotate(${val}deg)`;
    }
};

window.resetBlockPosition = function (blockKey) {
    if (blockKey === 'leftHeader') {
        docLayoutState.leftHeader.x = 0;
        docLayoutState.leftHeader.y = 0;
        docLayoutState.leftHeader.rotate = 0;
        const wrap = document.getElementById('doc-ed-left-header-wrap');
        if (wrap) wrap.style.transform = 'translate(0px, 0px) rotate(0deg)';
        const lbl = document.getElementById('lbl-rot-left');
        if (lbl) lbl.textContent = '0°';
    }
};

// ==========================================
// СТОВПЧИК ПІДПИСАНТІВ ("ХТО ПІДПИСАВ ДОКУМЕНТ")
// ==========================================

function renderSignerRowsSidebarAndSheet() {
    const sidebarContainer = document.getElementById('signers-rows-container');
    const sheetList = document.getElementById('doc-ed-signers-list');
    if (!sidebarContainer || !sheetList) return;

    const rows = docLayoutState.signers.rows;

    sidebarContainer.innerHTML = rows.map((row, idx) => `
        <div style="background:#ffffff; border:1px solid #fcd34d; border-radius:6px; padding:8px; display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; justify-content:space-between; align-items:center;">
                <span style="font-size:11px; color:#b45309; font-weight:700;">Підписант №${idx + 1}</span>
                ${rows.length > 1 ? `
                    <button type="button" onclick="removeSignerRow(${idx})"
                        style="background:#ef4444; color:#fff; border:none; border-radius:4px; padding:2px 7px; cursor:pointer; font-size:11px;">
                        ✕ Видалити
                    </button>
                ` : ''}
            </div>
            <input type="text" placeholder="Посада / звання" value="${escapeHtml(row.role)}"
                oninput="updateSignerRowField(${idx}, 'role', this.value)"
                style="width:100%; box-sizing:border-box; background:#f8fafc; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:6px 8px; font-size:12px;" />
            <input type="text" placeholder="Ім'я ПРІЗВИЩЕ" value="${escapeHtml(row.name)}"
                oninput="updateSignerRowField(${idx}, 'name', this.value)"
                style="width:100%; box-sizing:border-box; background:#f8fafc; color:#0f172a; border:1px solid #cbd5e1; border-radius:4px; padding:6px 8px; font-size:12px; font-weight:700;" />
        </div>
    `).join('');

    sheetList.innerHTML = rows.map((row, idx) => `
        <div style="display:grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap:16px; align-items:end; width:100%; max-width:100%; box-sizing:border-box; margin-bottom:10px;">
            <div id="signer-role-${idx}"
                contenteditable="true"
                onfocus="setActiveBlockForFormatting('signer-role-${idx}')"
                onmouseup="preserveCurrentSelection()"
                onkeyup="preserveCurrentSelection(); syncSignerCellFromSheet(${idx}, 'role', this)"
                style="outline:none; text-align:left; word-break:break-word; overflow-wrap:anywhere;">${row.roleHtml || escapeHtml(row.role)}</div>
            <div id="signer-name-${idx}"
                contenteditable="true"
                onfocus="setActiveBlockForFormatting('signer-name-${idx}')"
                onmouseup="preserveCurrentSelection()"
                onkeyup="preserveCurrentSelection(); syncSignerCellFromSheet(${idx}, 'name', this)"
                style="outline:none; text-align:right; word-break:break-word; overflow-wrap:anywhere;">${row.nameHtml || escapeHtml(row.name)}</div>
        </div>
    `).join('');
}

window.addSignerRow = function () {
    docLayoutState.signers.rows.push({
        role: 'Посада / звання',
        name: 'Ім\'я ПРІЗВИЩЕ',
        roleHtml: '',
        nameHtml: ''
    });
    renderSignerRowsSidebarAndSheet();
};

window.removeSignerRow = function (idx) {
    if (docLayoutState.signers.rows.length <= 1) return;
    docLayoutState.signers.rows.splice(idx, 1);
    renderSignerRowsSidebarAndSheet();
};

window.updateSignerRowField = function (idx, field, val) {
    const row = docLayoutState.signers.rows[idx];
    if (!row) return;
    row[field] = val;
    row[field + 'Html'] = escapeHtml(val);

    const cell = document.getElementById(`signer-${field}-${idx}`);
    if (cell) {
        cell.innerText = val;
    }
};

window.syncSignerCellFromSheet = function (idx, field, el) {
    const row = docLayoutState.signers.rows[idx];
    if (!row || !el) return;
    row[field] = el.innerText;
    row[field + 'Html'] = el.innerHTML;
};

// ==========================================
// ПЕРЕТЯГУВАННЯ ЛІВОЇ ШАПКИ ТА ПІДПИСУ МИШКОЮ
// ==========================================

function initDraggableLeftHeader() {
    const handle = document.getElementById('doc-ed-left-header-handle');
    const wrap = document.getElementById('doc-ed-left-header-wrap');
    if (!handle || !wrap) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origX = 0;
    let origY = 0;

    handle.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        origX = docLayoutState.leftHeader.x || 0;
        origY = docLayoutState.leftHeader.y || 0;
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        docLayoutState.leftHeader.x = origX + dx;
        docLayoutState.leftHeader.y = origY + dy;
        wrap.style.transform = `translate(${docLayoutState.leftHeader.x}px, ${docLayoutState.leftHeader.y}px) rotate(${docLayoutState.leftHeader.rotate}deg)`;
    });

    document.addEventListener('mouseup', () => {
        dragging = false;
    });
}

function initDraggableSignature() {
    const sigBox = document.getElementById('doc-ed-signature-floating');
    const sheet = document.getElementById('a4-paper-sheet');
    if (!sigBox || !sheet) return;

    let dragging = false;
    let startX = 0;
    let startY = 0;
    let origLeft = 0;
    let origTop = 0;

    sigBox.addEventListener('mousedown', (e) => {
        e.preventDefault();
        dragging = true;
        startX = e.clientX;
        startY = e.clientY;
        origLeft = docLayoutState.signature.x || 0;
        origTop = docLayoutState.signature.y || 0;
    });

    document.addEventListener('mousemove', (e) => {
        if (!dragging) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        docLayoutState.signature.x = origLeft + dx;
        docLayoutState.signature.y = origTop + dy;
        sigBox.style.left = docLayoutState.signature.x + 'px';
        sigBox.style.top = docLayoutState.signature.y + 'px';
    });

    document.addEventListener('mouseup', () => {
        dragging = false;
    });
}

// ==========================================
// ОБРОБКА ПІДПИСУ: АВТОМАТИЧНЕ ВИДАЛЕННЯ ФОНУ ТА ЗМІНА КОЛЬОРУ
// ==========================================

window.handleSignatureFileUpload = function (event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
        docLayoutState.signature.originalDataUrl = e.target.result;
        processSignatureImageWithColorAndTransparency();
    };
    reader.readAsDataURL(file);
};

function processSignatureImageWithColorAndTransparency() {
    const src = docLayoutState.signature.originalDataUrl;
    if (!src) return;

    const img = new Image();
    img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);

        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imgData.data;
        const mode = docLayoutState.signature.colorMode || 'original';
        const threshold = docLayoutState.signature.threshold || 215;

        let targetR = 0, targetG = 51, targetB = 204;
        if (mode !== 'original' && mode.startsWith('#')) {
            targetR = parseInt(mode.slice(1, 3), 16);
            targetG = parseInt(mode.slice(3, 5), 16);
            targetB = parseInt(mode.slice(5, 7), 16);
        }

        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const brightness = (r + g + b) / 3;

            if (brightness > threshold) {
                data[i + 3] = 0;
            } else if (mode !== 'original') {
                data[i] = targetR;
                data[i + 1] = targetG;
                data[i + 2] = targetB;
                data[i + 3] = Math.min(255, Math.round((255 - brightness) * 1.6));
            }
        }

        ctx.putImageData(imgData, 0, 0);
        const processedUrl = canvas.toDataURL('image/png');
        docLayoutState.signature.dataUrl = processedUrl;

        const sigBox = document.getElementById('doc-ed-signature-floating');
        const sigImg = document.getElementById('doc-ed-signature-img');
        if (sigBox && sigImg) {
            sigImg.src = processedUrl;
            sigBox.style.display = 'block';
        }
    };
    img.src = src;
}

window.changeSignatureColor = function (colorMode) {
    docLayoutState.signature.colorMode = colorMode;
    if (docLayoutState.signature.originalDataUrl) {
        processSignatureImageWithColorAndTransparency();
    }
};

window.updateSignatureSize = function (widthPx) {
    const w = parseInt(widthPx, 10) || 160;
    docLayoutState.signature.width = w;
    const lbl = document.getElementById('lbl-sig-width');
    if (lbl) lbl.textContent = w + 'px';
    const sigBox = document.getElementById('doc-ed-signature-floating');
    if (sigBox) sigBox.style.width = w + 'px';
};

window.updateSignatureRotation = function (deg) {
    const r = parseInt(deg, 10) || 0;
    docLayoutState.signature.rotate = r;
    const lbl = document.getElementById('lbl-sig-rot');
    if (lbl) lbl.textContent = r + '°';
    const sigBox = document.getElementById('doc-ed-signature-floating');
    if (sigBox) sigBox.style.transform = `rotate(${r}deg)`;
};

window.removeSignatureImage = function () {
    docLayoutState.signature.dataUrl = '';
    docLayoutState.signature.originalDataUrl = '';
    const sigBox = document.getElementById('doc-ed-signature-floating');
    if (sigBox) sigBox.style.display = 'none';
};

// ==========================================
// ЗБЕРЕЖЕННЯ, ДРУК ТА ВИДАЛЕННЯ ДОКУМЕНТА
// ==========================================

window.saveDocumentEditorDraft = function () {
    if (!currentEditingDocId || documentEditorLoading) return false;
    const docs = getSavedDocumentsList();
    const doc = docs.find(d => d.id === currentEditingDocId);
    if (!doc) return false;

    const before = JSON.stringify(doc);

    const nameInp = document.getElementById('doc-editor-name-input');
    const bodyEl = document.getElementById('doc-ed-body-text');
    syncAllRichBlocksToState();

    if (nameInp && nameInp.value.trim()) {
        doc.name = nameInp.value.trim();
        doc.title = doc.name;
    }
    if (bodyEl) {
        doc.content = bodyEl.innerText;
        doc.bodyHtml = bodyEl.innerHTML;
    }

    doc.layout = JSON.parse(JSON.stringify(docLayoutState));
    if (before === JSON.stringify(doc)) return true;
    doc.date = new Date().toLocaleDateString('uk-UA');
    return saveDocumentsList(docs);
};

let documentAutoSaveObserver = null;
let documentAutoSaveTimer = null;
let documentEditorLoading = false;
function installDocumentAutoSave() {
    if (documentAutoSaveObserver) documentAutoSaveObserver.disconnect();
    const sheet = document.getElementById('a4-paper-sheet');
    if (!sheet || typeof MutationObserver === 'undefined') return;
    documentAutoSaveObserver = new MutationObserver(() => {
        clearTimeout(documentAutoSaveTimer);
        documentAutoSaveTimer = setTimeout(() => window.saveDocumentEditorDraft(), 120);
    });
    documentAutoSaveObserver.observe(sheet, { subtree: true, childList: true, characterData: true, attributes: true });
}
['input', 'change', 'mouseup', 'click'].forEach(type => {
    document.addEventListener(type, event => {
        if (event.target.closest?.('#doc-editor-workspace')) window.saveDocumentEditorDraft();
    });
});
window.addEventListener('pagehide', () => window.saveDocumentEditorDraft());

window.saveCurrentDocumentFromEditor = function () {
    if (!window.saveDocumentEditorDraft()) return;
    renderDocumentsMainView();
    openDocumentEditorModal(currentEditingDocId);
    showDocToast('💾 Документ успішно збережено!', '#16a34a');
};

window.closeDocumentEditorWorkspace = function () {
    window.saveDocumentEditorDraft();
    if (documentAutoSaveObserver) documentAutoSaveObserver.disconnect();
    hideFloatingSelectionToolbar();
    const ws = document.getElementById('doc-editor-workspace');
    if (ws) ws.style.display = 'none';
    currentEditingDocId = null;
};

window.printCurrentA4Document = function () {
    const sheet = document.getElementById('a4-paper-sheet');
    if (!sheet) return;

    const clone = sheet.cloneNode(true);
    const handle = clone.querySelector('#doc-ed-left-header-handle');
    if (handle) handle.remove();
    clone.querySelectorAll('.a4-non-print-helper').forEach(el => el.remove());

    const win = window.open('', '_blank', 'width=900,height=1100');
    if (!win) return;

    win.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <meta charset="UTF-8">
            <title>Друк документа А4</title>
            <style>
                @page { size: A4 portrait; margin: 15mm 15mm 15mm 20mm; }
                body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
                #a4-paper-sheet { box-shadow: none !important; margin: 0 !important; width: 100% !important; min-height: auto !important; height: auto !important; overflow: visible !important; padding: 0 !important; }
                .a4-non-print-helper { display: none !important; }
            </style>
        </head>
        <body>${clone.outerHTML}</body>
        </html>
    `);
    win.document.close();
    win.focus();
    setTimeout(() => {
        win.print();
    }, 350);
};

window.deleteDocumentById = async function (docId) {
    const docs = getSavedDocumentsList();
    const target = docs.find(d => d.id === docId);
    if (!target) return;

    await deleteDocBinaryFromIDB(docId);
    saveDocumentsList(docs.filter(d => d.id !== docId));
    renderDocumentsMainView();
    showDocToast('🗑️ Документ видалено', '#dc2626');
};

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setTimeout(setupDocumentsRoleWatcher, 100);
    });
} else {
    setTimeout(setupDocumentsRoleWatcher, 100);
}
setInterval(syncDocumentsButtonVisibility, 600);
