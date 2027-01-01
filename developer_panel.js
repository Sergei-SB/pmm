// =========================================================================
// ФІНАЛЬНИЙ КОД developer_panel.js (З ПОВНИМ ЕКСПОРТОМ ТА ІМПОРТОМ БЕКАПІВ JSON)
// =========================================================================

let currentDevSubTab = 'dashboard';

window.isDeveloperLoggedIn = (localStorage.getItem('isDeveloperLoggedIn') === 'true') ||
    (localStorage.getItem('app_current_role') === 'developer') ||
    (localStorage.getItem('currentRole') === 'developer') || false;

window.togglePasswordVisibility = function(inputId, btnEl) {
    const input = document.getElementById(inputId);
    if (!input) return;
    if (input.type === 'password') {
        input.type = 'text';
        if (btnEl) btnEl.innerHTML = '🙈';
    } else {
        input.type = 'password';
        if (btnEl) btnEl.innerHTML = '👁️';
    }
};


function getRoleSecurityConfig() {
    const defaultCfg = {
        lockUser: false,
        lockModerator: false,
        lockAdmin: false,
        moderatorCanEditReport: false
    };
    try {
        const saved = JSON.parse(localStorage.getItem('dev_role_security_config') || '{}');
        return Object.assign({}, defaultCfg, saved);
    } catch (e) {
        return defaultCfg;
    }
}

// =========================================================================
// ДЕТАЛЬНА МАТРИЦЯ ПРАВ ТА ДОСТУПУ ДО СТОРІНОК (dev_page_permissions_matrix_v1)
// =========================================================================

const DEFAULT_PAGE_PERMISSIONS_MATRIX = {
    base: {
        id: "base",
        name: "База (Реєстр авто)",
        desc: "Реєстр авто, пошук, фільтрація категорій, характеристики",
        icon: "🚗",
        admin: { access: true, view: true, edit: true },
        moderator: { access: true, view: true, edit: false },
        user: { access: true, view: true, edit: false }
    },
    card: {
        id: "card",
        name: "Картка авто та Маршрути",
        desc: "Маршрути, час, одометри, заправки, залишки палива, AdBlue",
        icon: "📋",
        admin: { access: true, view: true, edit: true },
        moderator: { access: true, view: true, edit: false },
        user: { access: true, view: true, edit: false }
    },
    car_details: {
        id: "car_details",
        name: "Детальна картка (ТТХ та Документи)",
        desc: "Характеристики авто, примітки ТО, папка документів та сканів",
        icon: "📑",
        admin: { access: true, view: true, edit: true },
        moderator: { access: false, view: false, edit: false },
        user: { access: false, view: false, edit: false }
    },
    report: {
        id: "report",
        name: "Звіт (10 днів)",
        desc: "Зведена відомість палива за декади, залишки та видача",
        icon: "📊",
        admin: { access: true, view: true, edit: true },
        moderator: { access: true, view: true, edit: false },
        user: { access: false, view: false, edit: false }
    },
    subdivisions: {
        id: "subdivisions",
        name: "Звіт по підрозділах",
        desc: "Аналітика та облік палива в розрізі військових підрозділів",
        icon: "🏢",
        admin: { access: true, view: true, edit: true },
        moderator: { access: false, view: false, edit: false },
        user: { access: false, view: false, edit: false }
    },
    equipment: {
        id: "equipment",
        name: "Облік обладнання",
        desc: "Генератори, Webasto, обігрівачі, мотопили, помпи, мотогодини",
        icon: "⚡",
        admin: { access: true, view: true, edit: true },
        moderator: { access: false, view: false, edit: false },
        user: { access: false, view: false, edit: false }
    },
    equipment_report: {
        id: "equipment_report",
        name: "Звіт по обладнанню",
        desc: "Відомість напрацювання мотогодин, палива та мастила обладнання",
        icon: "⏱️",
        admin: { access: true, view: true, edit: true },
        moderator: { access: true, view: true, edit: false },
        user: { access: false, view: false, edit: false }
    },
    aggregates_calc: {
        id: "aggregates_calc",
        name: "Розрахунок агрегатів",
        desc: "Калькулятор мотогодин, норми, збереження розрахунків",
        icon: "🧮",
        admin: { access: true, view: true, edit: true },
        moderator: { access: true, view: true, edit: true },
        user: { access: true, view: true, edit: true }
    },
    destroyed: {
        id: "destroyed",
        name: "Знищена техніка",
        desc: "Журнал знищеної та списаної техніки, відновлення техніки",
        icon: "💥",
        admin: { access: true, view: true, edit: true },
        moderator: { access: false, view: false, edit: false },
        user: { access: false, view: false, edit: false }
    },
    documents: {
        id: "documents",
        name: "Документи та Шаблони А4",
        desc: "Конструктор документів А4, шаблони, завантаження оригіналів",
        icon: "📄",
        admin: { access: true, view: true, edit: true },
        moderator: { access: false, view: false, edit: false },
        user: { access: false, view: false, edit: false }
    },
    mail: {
        id: "mail",
        name: "Системна пошта (✉️)",
        desc: "Вхідні листи керівництва, написання та відправка нових листів",
        icon: "✉️",
        admin: { access: true, view: true, edit: true },
        moderator: { access: true, view: true, edit: false },
        user: { access: true, view: true, edit: false }
    },
    header_backup: {
        id: "header_backup",
        name: "Швидкий бекап (💾 / 📂)",
        desc: "Кнопки прямого збереження та завантаження JSON у шапці сайту",
        icon: "💾",
        admin: { access: true, view: true, edit: true },
        moderator: { access: false, view: false, edit: false },
        user: { access: false, view: false, edit: false }
    }
};

const DEFAULT_GRANULAR_PERMISSIONS = {
    user_callsign: { name: 'Позивний: вказати', group: 'base', admin: true, moderator: true, user: true },
    base_add_car: { name: "Кнопка «+ Додати автомобіль» у Базі", admin: true, moderator: false, user: false },
    base_delete_car: { name: "Кнопка видалення авто з реєстру (🗑️)", admin: true, moderator: false, user: false },
    base_report_col: { name: "Стовпчик «Звіт» у таблиці Бази авто", admin: true, moderator: false, user: false },
    base_transfer_btn: { name: "Кнопка «Перенесення даних» між авто", admin: true, moderator: false, user: false },
    card_save_btn: { name: "Кнопка «💾 Зберегти зміни» у Картці авто", admin: true, moderator: false, user: false },
    card_routes_edit: { name: "Редагування одометрів, маршрутів та палива", admin: true, moderator: false, user: false },
    card_clear_btn: { name: "Кнопка «🔄 Очистити маршрути»", admin: true, moderator: false, user: false },
    car_details_edit: { name: "Редагування ТТХ авто та приміток ТО", admin: true, moderator: false, user: false },
    car_details_docs: { name: "Завантаження та видалення документів авто", admin: true, moderator: false, user: false },
    report_edit_cells: { name: "Введення чисел у комірки «Звіт (10 днів)»", admin: true, moderator: false, user: false },
    report_save_btn: { name: "Кнопка «Зберегти» у «Звіт (10 днів)»", admin: true, moderator: false, user: false },
    eq_add_item: { name: "Додавання нового обладнання (+ Генератор/Вебасто)", admin: true, moderator: false, user: false },
    eq_edit_hours: { name: "Редагування напрацювання мотогодин обладнання", admin: true, moderator: false, user: false },
    eq_report_edit: { name: "Редагування комірок «Звіт по обладнанню»", admin: true, moderator: false, user: false },
    destroyed_restore: { name: "Відновлення знищеного авто в робочу базу", admin: true, moderator: false, user: false },
    docs_create_a4: { name: "Створення та редагування документів у Конструкторі А4", admin: true, moderator: false, user: false },
    docs_upload_file: { name: "Завантаження та видалення оригіналів документів", admin: true, moderator: false, user: false },
    mail_send_new: { name: "Написання та відправка нових листів у Пошті", admin: true, moderator: false, user: false }
};

function getPagePermissionsMatrix() {
    try {
        const raw = localStorage.getItem('dev_page_permissions_matrix_v1');
        if (!raw) return JSON.parse(JSON.stringify(DEFAULT_PAGE_PERMISSIONS_MATRIX));
        const saved = JSON.parse(raw);
        const merged = JSON.parse(JSON.stringify(DEFAULT_PAGE_PERMISSIONS_MATRIX));
        Object.keys(merged).forEach(k => {
            if (saved[k]) {
                ['admin', 'moderator', 'user'].forEach(r => {
                    if (saved[k][r]) {
                        merged[k][r] = Object.assign({}, merged[k][r], saved[k][r]);
                    }
                });
            }
        });
        return merged;
    } catch (e) {
        return JSON.parse(JSON.stringify(DEFAULT_PAGE_PERMISSIONS_MATRIX));
    }
}

function savePagePermissionsMatrix(matrix) {
    try {
        localStorage.setItem('dev_page_permissions_matrix_v1', JSON.stringify(matrix));
    } catch (e) {}
}

function getGranularPermissions() {
    const defaults = Object.assign({}, DEFAULT_GRANULAR_PERMISSIONS,
        typeof window.getAutoFeatureDefaults === 'function' ? window.getAutoFeatureDefaults() : {});
    try {
        const raw = localStorage.getItem('dev_granular_permissions_v1');
        if (!raw) return JSON.parse(JSON.stringify(defaults));
        const saved = JSON.parse(raw);
        const merged = JSON.parse(JSON.stringify(defaults));
        Object.keys(merged).forEach(k => {
            if (saved[k]) {
                ['admin', 'moderator', 'user'].forEach(r => {
                    if (typeof saved[k][r] !== 'undefined') {
                        merged[k][r] = !!saved[k][r];
                    }
                });
            }
        });
        return merged;
    } catch (e) {
        return JSON.parse(JSON.stringify(defaults));
    }
}

function saveGranularPermissions(perms) {
    try {
        localStorage.setItem('dev_granular_permissions_v1', JSON.stringify(perms));
    } catch (e) {}
}

window.canRoleAccess = function(role, moduleKey) {
    if (!role || role === 'developer' || role === 'dev') return true;
    const normRole = (role === 'dev') ? 'developer' : role;
    if (normRole === 'developer') return true;
    const matrix = getPagePermissionsMatrix();
    return matrix[moduleKey]?.[normRole]?.access === true;
};

window.canRoleView = function(role, moduleKey) {
    if (!role || role === 'developer' || role === 'dev') return true;
    const normRole = (role === 'dev') ? 'developer' : role;
    if (normRole === 'developer') return true;
    const matrix = getPagePermissionsMatrix();
    return matrix[moduleKey]?.[normRole]?.view === true;
};

window.canRoleEdit = function(role, moduleKey) {
    if (!role || role === 'developer' || role === 'dev') return true;
    const normRole = (role === 'dev') ? 'developer' : role;
    if (normRole === 'developer') return true;
    const matrix = getPagePermissionsMatrix();
    if (matrix[moduleKey]?.[normRole]?.edit === true) return true;
    if (moduleKey === 'report' && normRole === 'moderator') {
        const secCfg = getRoleSecurityConfig();
        if (secCfg.moderatorCanEditReport) return true;
    }
    return false;
};

window.canRoleDo = function(role, featureKey) {
    if (!role || role === 'developer' || role === 'dev') return true;
    const normRole = (role === 'dev') ? 'developer' : role;
    if (normRole === 'developer') return true;
    const perms = getGranularPermissions();
    return perms[featureKey]?.[normRole] === true;
};

window.canCurrentRoleAccess = function(moduleKey) {
    const role = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
    return window.canRoleAccess(role, moduleKey);
};

window.canCurrentRoleView = function(moduleKey) {
    const role = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
    return window.canRoleView(role, moduleKey);
};

window.canCurrentRoleEdit = function(moduleKey) {
    const role = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
    return window.canRoleEdit(role, moduleKey);
};

window.canCurrentRoleDo = function(featureKey) {
    const role = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
    return window.canRoleDo(role, featureKey);
};

window.getModuleNameUkrainian = function(moduleKey) {
    const matrix = getPagePermissionsMatrix();
    return matrix[moduleKey]?.name || moduleKey;
};

function addSecurityLog(type, title, details) {
    try {
        const logs = JSON.parse(localStorage.getItem('dev_security_logs_v2') || '[]');
        logs.unshift({
            id: Date.now() + Math.random(),
            time: new Date().toLocaleString('uk-UA'),
            type: type,
            title: title,
            details: details || ''
        });
        if (logs.length > 150) logs.length = 150;
        localStorage.setItem('dev_security_logs_v2', JSON.stringify(logs));
    } catch (e) {}
}

function getRoleDisplayName(role) {
    if (role === 'developer') return 'Розробник';
    if (role === 'admin') return 'Адмін';
    if (role === 'moderator') return 'Модератор';
    return 'Юзер';
}


window.selectRole = async function(role) {
    if (typeof currentRole !== 'undefined' && role === currentRole && role !== 'developer') {
        updateRoleUI();
        return;
    }

    const secCfg = getRoleSecurityConfig();


    let developerAuthorized = window.isDeveloperLoggedIn;
    if (developerAuthorized && role === 'developer' && window.vehicleCardSharing) {
        const verified = await window.vehicleCardSharing.validateDeveloperSession();
        if (verified === false) developerAuthorized = false;
    }
    if (developerAuthorized) {
        window.currentRole = role;
        currentRole = role;
        try {
            localStorage.setItem('currentRole', role);
            localStorage.setItem('app_current_role', role);
        } catch(e) {}
        addSecurityLog('info', `Швидкий перехід Розробника`, `Перехід у кабінет: ${getRoleDisplayName(role)}`);
        updateRoleUI();
        return;
    }

    if (role === "moderator" && secCfg.lockModerator) {
        alert("⛔ Доступ до кабінету «Модератор» тимчасово заблоковано Розробником!");
        addSecurityLog('warning', 'Спроба входу в заблокований кабінет', 'Модератор');
        return;
    }
    if (role === "admin" && secCfg.lockAdmin) {
        alert("⛔ Доступ до кабінету «Адмін» тимчасово заблоковано Розробником!");
        addSecurityLog('warning', 'Спроба входу в заблокований кабінет', 'Адмін');
        return;
    }

    if (role === "user") {
        window.currentRole = "user";
        currentRole = "user";
        try {
            localStorage.setItem('currentRole', 'user');
            localStorage.setItem('app_current_role', 'user');
        } catch(e) {}
        updateRoleUI();
        return;
    }

    if (role === "moderator") {
        showCustomPasswordModal("Введіть пароль Модератора:", async (pwd) => {
            if (pwd === null) return;
            const verified = await verifyRolePassword('moderator', pwd);
            if (verified === null) return;
            if (verified) {
                window.currentRole = "moderator";
                currentRole = "moderator";
                try {
                    localStorage.setItem('currentRole', 'moderator');
                    localStorage.setItem('app_current_role', 'moderator');
                } catch(e) {}
                addSecurityLog('success', 'Успішний вхід: Модератор', 'Авторизація пройдена');
                updateRoleUI();
            } else {
                addSecurityLog('danger', 'Пароль відхилено сервером');
                alert("❌ Невірний пароль Модератора!");
            }
        });
    } else if (role === "admin") {
        showCustomPasswordModal("Введіть пароль Адміна:", async (pwd) => {
            if (pwd === null) return;
            const verified = await verifyRolePassword('admin', pwd);
            if (verified === null) return;
            if (verified) {
                window.currentRole = "admin";
                currentRole = "admin";
                try {
                    localStorage.setItem('currentRole', 'admin');
                    localStorage.setItem('app_current_role', 'admin');
                } catch(e) {}
                addSecurityLog('success', 'Успішний вхід: Адмін', 'Авторизація пройдена');
                updateRoleUI();
            } else {
                addSecurityLog('danger', 'Пароль відхилено сервером');
                alert("❌ Невірний пароль Адміна!");
            }
        });
    } else if (role === "developer") {
        showCustomPasswordModal("Введіть пароль Розробника:", async (pwd) => {
            if (pwd === null) return;
            const verified = await verifyRolePassword('developer', pwd);
            if (verified === null) return;
            if (verified) {
                window.currentRole = "developer";
                currentRole = "developer";
                window.isDeveloperLoggedIn = true;
                try {
                    localStorage.setItem('currentRole', 'developer');
                    localStorage.setItem('app_current_role', 'developer');
                    localStorage.setItem('isDeveloperLoggedIn', 'true');
                } catch(e) {}
                addSecurityLog('success', 'Успішний вхід: Розробник (Супер-доступ)', 'Активовано вільний перехід між кабінетами');
                updateRoleUI();
            } else {
                addSecurityLog('danger', 'Пароль відхилено сервером');
                alert("❌ Невірний пароль Розробника!");
            }
        });
    }
};

window.logoutDeveloperSession = function() {
    window.vehicleCardSharing?.setSession('developer', null);
    window.isDeveloperLoggedIn = false;
    currentRole = "user";
    try {
        localStorage.setItem('currentRole', 'user');
        localStorage.setItem('app_current_role', 'user');
        localStorage.setItem('isDeveloperLoggedIn', 'false');
    } catch(e) {}
    addSecurityLog('info', 'Вихід із режиму Розробника', 'Сесію супер-доступу завершено');
    updateRoleUI();
};

window.applyCarsReportColumnRoleStyle = function(canShowReportCol) {
    let styleEl = document.getElementById('cars-report-col-role-style');
    if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'cars-report-col-role-style';
        document.head.appendChild(styleEl);
    }
    if (canShowReportCol) {
        styleEl.textContent = `
            #cars-table thead tr th:last-child,
            #cars-table tbody tr td:last-child,
            #cars-table .cars-report-col,
            #cars-report-col-th {
                display: table-cell !important;
            }
            #cars-table tbody tr td:last-child button,
            #cars-table .cars-report-col button {
                display: inline-block !important;
                visibility: visible !important;
                opacity: 1 !important;
            }
        `;
    } else {
        styleEl.textContent = `
            #cars-table thead tr th:last-child,
            #cars-table tbody tr td:last-child,
            #cars-table .cars-report-col,
            #cars-report-col-th {
                display: none !important;
            }
        `;
    }
};

window.updateRoleUI = function() {
    window.vehicleCardSharing?.refreshRole();
    if (typeof syncRegistryDeveloperVisibility === 'function') syncRegistryDeveloperVisibility();
    const role = (typeof window.getCurrentAppRole === 'function')
        ? window.getCurrentAppRole()
        : ((typeof currentRole !== 'undefined') ? currentRole : 'user');
    const isDev = (role === "developer");

    // 0. Стовпчик «Звіт» у реєстрі авто
    const showReportCol = isDev || (typeof window.canRoleDo === 'function' ? window.canRoleDo(role, 'base_report_col') : (role === 'admin'));
    window.applyCarsReportColumnRoleStyle(showReportCol);

    // Візуальне підсвічування кнопок ролей у шапці
    const roles = ["user", "moderator", "admin", "developer"];
    const activeColors = {
        user: "#3498db",
        moderator: "#16a085",
        admin: "#e74c3c",
        developer: "#8e44ad"
    };

    roles.forEach(r => {
        const btn = document.getElementById(`role-btn-${r}`);
        if (btn) {
            if (r === role) {
                btn.style.background = activeColors[r];
                btn.style.color = "white";
                btn.style.boxShadow = "0 0 8px " + activeColors[r];
            } else {
                btn.style.background = "transparent";
                btn.style.color = "#bdc3c7";
                btn.style.boxShadow = "none";
            }
        }
    });

    // Бейдж супер-доступу Розробника
    let devBadge = document.getElementById('dev-super-badge');
    const roleSwitchContainer = document.getElementById('role-btn-developer')?.parentElement;
    if (window.isDeveloperLoggedIn && roleSwitchContainer) {
        if (!devBadge) {
            devBadge = document.createElement('button');
            devBadge.id = 'dev-super-badge';
            devBadge.title = 'Ви увійшли як Розробник (перехід у всі кабінети без паролів). Натисніть, щоб вийти.';
            devBadge.style.cssText = 'background:#2c3e50; color:#f1c40f; border:1px solid #f1c40f; border-radius:4px; padding:4px 8px; font-size:11px; font-weight:bold; cursor:pointer; margin-left:4px;';
            devBadge.innerHTML = '🔓 DEV (Вийти)';
            devBadge.onclick = window.logoutDeveloperSession;
            roleSwitchContainer.appendChild(devBadge);
        }
        devBadge.style.display = 'inline-block';
    } else if (devBadge) {
        devBadge.style.display = 'none';
    }

    // 1. Управління видимістю кнопок навігації у шапці (ЗАХОДИТИ / ACCESS)
    const setNavBtnDisplay = (id, shouldShow, flex = false) => {
        const btn = document.getElementById(id);
        if (btn) {
            btn.style.setProperty('display', shouldShow ? (flex ? 'inline-flex' : 'inline-block') : 'none', 'important');
        }
    };

    setNavBtnDisplay("nav-btn-base", isDev || window.canRoleAccess(role, 'base'));
    setNavBtnDisplay("nav-btn-card", isDev || window.canRoleAccess(role, 'card'));
    setNavBtnDisplay("nav-btn-report", isDev || window.canRoleAccess(role, 'report'));
    setNavBtnDisplay("nav-btn-deputy-tech-report", canViewDeputyTechReport());
    setNavBtnDisplay("nav-btn-subdivisions", isDev || window.canRoleAccess(role, 'subdivisions'));
    setNavBtnDisplay("nav-btn-equipment", isDev || window.canRoleAccess(role, 'equipment'));
    setNavBtnDisplay("nav-btn-equipment-report", isDev || window.canRoleAccess(role, 'equipment_report'));
    setNavBtnDisplay("nav-btn-aggregates-calc", isDev || window.canRoleAccess(role, 'aggregates_calc'));
    setNavBtnDisplay("nav-btn-destroyed", isDev || window.canRoleAccess(role, 'destroyed'));
    setNavBtnDisplay("nav-btn-documents", isDev || window.canRoleAccess(role, 'documents'), true);
    setNavBtnDisplay("nav-btn-dev-panel", isDev);

    const faviconUploadBtn = document.getElementById("header-favicon-upload-btn");
    if (faviconUploadBtn) {
        faviconUploadBtn.style.setProperty("display", isDev ? "inline-flex" : "none", "important");
    }

    const envelopeBtn = document.getElementById("broadcast-envelope-btn");
    if (envelopeBtn) {
        envelopeBtn.style.setProperty("display", (isDev || window.canRoleAccess(role, 'mail')) ? "inline-flex" : "none", "important");
    }

    // Кнопки прямого збереження/імпорту у шапці видалено на вимогу користувача

    // 2. Безпечне перенаправлення, якщо активний розділ заборонений для поточної ролі
    const checkRedirect = (viewId, modKey) => {
        const viewEl = document.getElementById(viewId);
        if (viewEl && (viewEl.classList.contains("active") || (viewEl.style.display && viewEl.style.display !== "none"))) {
            if (!isDev && !window.canRoleAccess(role, modKey)) {
                if (typeof switchView === "function") switchView("base");
            }
        }
    };

    checkRedirect("report-view", "report");
    checkRedirect("subdivisions-view", "subdivisions");
    if (!canViewDeputyTechReport() && document.getElementById("deputy-tech-report-view")?.classList.contains("active")) switchView("base");
    checkRedirect("generators-view", "equipment");
    checkRedirect("equipment-report-view", "equipment_report");
    checkRedirect("destroyed-view", "destroyed");
    checkRedirect("card-view", "card");
    checkRedirect("car-details-view", "car_details");
    checkRedirect("aggregates-calc-view", "aggregates_calc");
    checkRedirect("documents-view", "documents");

    const devPanelView = document.getElementById("dev-panel-view") || document.getElementById("developer-panel-view");
    if (devPanelView && (devPanelView.classList.contains("active") || (devPanelView.style.display && devPanelView.style.display !== "none")) && !isDev) {
        if (typeof switchView === "function") switchView("base");
    }

    const docsMainSec = document.getElementById("documents-main-section");
    const docsViewSec = document.getElementById("documents-view");
    const isDocsActive = (docsViewSec && docsViewSec.classList.contains("active")) || (docsMainSec && docsMainSec.style.display !== "none" && docsMainSec.style.display !== "");
    if (isDocsActive && !isDev && !window.canRoleAccess(role, 'documents')) {
        if (typeof closeDocumentsTabView === 'function') closeDocumentsTabView();
        if (typeof switchView === "function") switchView("base");
    }

    // 3. Управління правами РЕДАГУВАННЯ (EDIT) та ДЕТАЛЬНИМИ ФУНКЦІЯМИ

    // [БАЗА АВТО]
    const canEditBase = isDev || window.canRoleEdit(role, 'base');
    const canAddCar = isDev || (canEditBase && window.canRoleDo(role, 'base_add_car'));
    const canDeleteCar = isDev || (canEditBase && window.canRoleDo(role, 'base_delete_car'));
    const canTransfer = isDev || window.canRoleDo(role, 'base_transfer_btn');

    const addCarBtn = document.getElementById('add-car-btn');
    if (addCarBtn) {
        addCarBtn.style.setProperty('display', canAddCar ? 'inline-block' : 'none', 'important');
    }

    const deleteActionHeader = document.getElementById("delete-action-header");
    if (deleteActionHeader) {
        deleteActionHeader.style.setProperty('display', canDeleteCar ? '' : 'none', 'important');
    }
    const deleteCells = document.querySelectorAll('#cars-tbody .delete-cell');
    deleteCells.forEach(cell => {
        cell.style.setProperty('display', canDeleteCar ? '' : 'none', 'important');
    });

    const transferDataBtn = document.getElementById('transfer-data-btn');
    if (transferDataBtn) {
        transferDataBtn.style.setProperty('display', canTransfer ? 'inline-flex' : 'none', 'important');
    }

    // Стовпчик «Звіт» у Базі авто
    const carsTable = document.getElementById('cars-table');
    if (carsTable) {
        let reportColIdx = -1;
        const headers = carsTable.querySelectorAll('thead th');
        headers.forEach((th, idx) => {
            if (th.id === 'cars-report-col-th' || th.classList.contains('cars-report-col') || (th.textContent || '').trim() === 'Звіт') {
                reportColIdx = idx;
                th.style.setProperty('display', showReportCol ? 'table-cell' : 'none', 'important');
            }
        });
        const rows = carsTable.querySelectorAll('tbody tr');
        rows.forEach(tr => {
            let targetTd = tr.querySelector('.cars-report-col');
            if (!targetTd && reportColIdx >= 0 && tr.children[reportColIdx]) {
                targetTd = tr.children[reportColIdx];
            }
            if (targetTd) {
                targetTd.style.setProperty('display', showReportCol ? 'table-cell' : 'none', 'important');
                const btn = targetTd.querySelector('button');
                if (btn) {
                    btn.style.setProperty('display', showReportCol ? 'inline-block' : 'none', 'important');
                }
            }
        });
    }

    const baseTableInputs = document.querySelectorAll('#cars-tbody input, #cars-tbody select');
    baseTableInputs.forEach(inp => {
        inp.disabled = !canEditBase;
        inp.readOnly = !canEditBase;
        inp.style.backgroundColor = canEditBase ? '' : '#f5f5f5';
        inp.style.cursor = canEditBase ? '' : 'not-allowed';
    });

    // 2b. Перевірка та блокування перегляду (VIEW), якщо заборонено Розробником
    const applyViewLockBanner = (containerId, modKey, mainElementSelector) => {
        const container = document.getElementById(containerId);
        if (!container) return;
        const canView = isDev || window.canRoleView(role, modKey);
        let banner = container.querySelector('.perm-view-lock-banner');
        const mainEl = mainElementSelector ? container.querySelector(mainElementSelector) : null;
        if (!canView) {
            if (mainEl) mainEl.style.display = 'none';
            if (!banner) {
                banner = document.createElement('div');
                banner.className = 'perm-view-lock-banner';
                banner.style.cssText = 'padding: 30px; text-align: center; background: #ffffff; border-radius: 8px; border: 2px dashed #e74c3c; color: #c0392b; font-size: 15px; font-weight: bold; margin: 20px 0; box-shadow: 0 4px 12px rgba(231,76,60,0.1);';
                const modName = (typeof window.getModuleNameUkrainian === 'function') ? window.getModuleNameUkrainian(modKey) : modKey;
                banner.innerHTML = `⛔ Перегляд інформації у розділі «${modName}» заборонено Розробником для ролі «${getRoleDisplayName(role)}»!`;
                container.appendChild(banner);
            }
            banner.style.display = 'block';
        } else {
            if (mainEl) mainEl.style.removeProperty('display');
            if (banner) banner.style.display = 'none';
        }
    };

    applyViewLockBanner('base-view', 'base', '.table-container');
    applyViewLockBanner('card-view', 'card', '.car-card-container');
    applyViewLockBanner('car-details-view', 'car_details', '.card-body');
    applyViewLockBanner('report-view', 'report', '#report-table');
    applyViewLockBanner('subdivisions-view', 'subdivisions', '#subdivisions-table');
    applyViewLockBanner('generators-view', 'equipment', '#generators-tabs-container');
    applyViewLockBanner('equipment-report-view', 'equipment_report', '#equipment-report-table');
    applyViewLockBanner('aggregates-calc-view', 'aggregates_calc', '.calc-container');
    applyViewLockBanner('destroyed-view', 'destroyed', '.destroyed-table-container');
    applyViewLockBanner('documents-view', 'documents', '#documents-content-wrapper');
    applyViewLockBanner('documents-main-section', 'documents', '#documents-content-wrapper');

    // [КАРТКА АВТО ТА МАРШРУТИ]
    const canEditCard = isDev || window.canRoleEdit(role, 'card');
    const canSaveCard = isDev || (canEditCard && window.canRoleDo(role, 'card_save_btn'));
    const canClearRoutes = isDev || (canEditCard && window.canRoleDo(role, 'card_clear_btn'));
    const canEditRoutes = isDev || (canEditCard && window.canRoleDo(role, 'card_routes_edit'));

    const cardSaveBtn = document.getElementById("card-save-btn");
    if (cardSaveBtn) {
        cardSaveBtn.style.setProperty("display", canSaveCard ? "inline-flex" : "none", "important");
    }

    const clearRoutesBtns = document.querySelectorAll('#card-view .routes-panel .btn-red, #card-view button[onclick*="clearActiveCarCardRoutes"]');
    clearRoutesBtns.forEach(b => b.style.setProperty("display", canClearRoutes ? "inline-block" : "none", "important"));

    const addRouteBtn = document.getElementById('add-card-route-row');
    if (addRouteBtn) {
        addRouteBtn.style.display = canEditRoutes ? "inline-block" : "none";
    }

    const presetBtns = document.querySelectorAll('#card-view .preset-btn');
    presetBtns.forEach(pb => {
        pb.style.setProperty("display", canEditRoutes ? "inline-block" : "none", "important");
    });

    const cardInputs = document.querySelectorAll('#card-view input, #card-view select:not(#card-period-select)');
    cardInputs.forEach(input => {
        if (input.id === 'car-search-input') return;
        input.disabled = !canEditRoutes;
        input.readOnly = !canEditRoutes;
        input.style.backgroundColor = canEditRoutes ? '' : '#f5f5f5';
        input.style.cursor = canEditRoutes ? '' : 'not-allowed';
    });
    if (typeof applyRouteRowLocks === 'function') applyRouteRowLocks(canEditRoutes);
    if (typeof refreshOpeningOverrideControls === 'function') refreshOpeningOverrideControls();

    // [ДЕТАЛЬНА КАРТКА АВТО (ТТХ ТА ДОКУМЕНТИ)]
    const canEditDetails = isDev || window.canRoleEdit(role, 'car_details');
    const canEditSpecs = isDev || (canEditDetails && window.canRoleDo(role, 'car_details_edit'));
    const canManageCarDocs = isDev || (canEditDetails && window.canRoleDo(role, 'car_details_docs'));

    const detSaveBtn = document.querySelector('button[onclick="saveCarDetailsToBasePath()"]');
    if (detSaveBtn) {
        detSaveBtn.style.setProperty('display', canEditSpecs ? 'inline-block' : 'none', 'important');
    }
    const detInputs = document.querySelectorAll('#car-details-view input, #car-details-view select, #det-maintenance-note');
    detInputs.forEach(inp => {
        if (inp.id === 'car-doc-file-input') return;
        inp.disabled = !canEditSpecs;
        inp.readOnly = !canEditSpecs;
        inp.style.backgroundColor = canEditSpecs ? '' : '#f5f5f5';
        inp.style.cursor = canEditSpecs ? '' : 'not-allowed';
    });
    const fuelPillBtns = document.querySelectorAll('.fuel-select-pill');
    fuelPillBtns.forEach(fp => fp.style.setProperty('display', canEditSpecs ? 'inline-block' : 'none', 'important'));

    const carDocFileInput = document.getElementById('car-doc-file-input');
    if (carDocFileInput) {
        carDocFileInput.style.setProperty('display', canManageCarDocs ? 'inline-block' : 'none', 'important');
    }
    const carDocDelBtns = document.querySelectorAll('#car-docs-list button[onclick*="deleteCarDoc"]');
    carDocDelBtns.forEach(btn => btn.style.setProperty('display', canManageCarDocs ? 'inline-block' : 'none', 'important'));

    // [ЗВІТ 10 ДНІВ ТА ОБЛАДНАННЯ]
    if (typeof window.applyReportRolePermissions === 'function') {
        window.applyReportRolePermissions();
    }
    if (typeof applyModeratorReportLock === 'function') {
        applyModeratorReportLock();
    }
    const repSaveBtn = document.getElementById('rep-save-btn') || document.querySelector('button[onclick*="saveReportData"]');
    if (repSaveBtn) {
        const canSaveReport = isDev || (window.canRoleEdit(role, 'report') && window.canRoleDo(role, 'report_save_btn'));
        repSaveBtn.style.setProperty('display', canSaveReport ? 'inline-block' : 'none', 'important');
    }

    // [ОБЛІК ОБЛАДНАННЯ]
    const canEditEquipment = isDev || window.canRoleEdit(role, 'equipment');
    const canAddEq = isDev || (canEditEquipment && window.canRoleDo(role, 'eq_add_item'));
    const canEditEqHours = isDev || (canEditEquipment && window.canRoleDo(role, 'eq_edit_hours'));
    const eqAddBtns = document.querySelectorAll('#generators-view button[onclick*="add"], #generators-view .btn-add-item');
    eqAddBtns.forEach(btn => btn.style.setProperty('display', canAddEq ? 'inline-block' : 'none', 'important'));

    // [РОЗРАХУНОК АГРЕГАТІВ]
    const canEditAgg = isDev || window.canRoleEdit(role, 'aggregates_calc');
    const aggInputs = document.querySelectorAll('#aggregates-calc-view input, #aggregates-calc-view select');
    aggInputs.forEach(inp => {
        inp.disabled = !canEditAgg;
        inp.readOnly = !canEditAgg;
        inp.style.backgroundColor = canEditAgg ? '' : '#f5f5f5';
        inp.style.cursor = canEditAgg ? '' : 'not-allowed';
    });

    // [ЗНИЩЕНА ТЕХНІКА]
    const canRestoreDestroyed = isDev || (window.canRoleEdit(role, 'destroyed') && window.canRoleDo(role, 'destroyed_restore'));
    const restoreBtns = document.querySelectorAll('#destroyed-view button[onclick*="restoreDestroyedItemFromTable"]');
    restoreBtns.forEach(btn => btn.style.setProperty('display', canRestoreDestroyed ? 'inline-block' : 'none', 'important'));

    // [ДОКУМЕНТИ ТА ШАБЛОНИ А4]
    const canEditDocs = isDev || window.canRoleEdit(role, 'documents');
    const canCreateA4 = isDev || (canEditDocs && window.canRoleDo(role, 'docs_create_a4'));
    const canUploadDocs = isDev || (canEditDocs && window.canRoleDo(role, 'docs_upload_file'));

    const btnNewDocA4 = document.getElementById('btn-new-doc-a4') || document.querySelector('button[onclick*="createNewBlankDocument"]');
    if (btnNewDocA4) btnNewDocA4.style.setProperty('display', canCreateA4 ? 'inline-flex' : 'none', 'important');

    const btnNewTemplate = document.querySelector('button[onclick*="openTemplateEditor"]');
    if (btnNewTemplate) btnNewTemplate.style.setProperty('display', canCreateA4 ? 'inline-flex' : 'none', 'important');

    const docUploadLabel = document.querySelector('label[for="doc-upload-input"]');
    if (docUploadLabel) docUploadLabel.style.setProperty('display', canUploadDocs ? 'inline-flex' : 'none', 'important');

    const docDelBtns = document.querySelectorAll('#documents-main-section button[onclick*="deleteSavedDocument"], #documents-main-section button[onclick*="deleteDocumentById"]');
    docDelBtns.forEach(btn => btn.style.setProperty('display', canUploadDocs ? 'inline-block' : 'none', 'important'));

    // Оновлення Панелі розробника, якщо відкрита
    if (isDev) {
        ensureDevPanelHeaderButtons();
        if (typeof renderDeveloperPanel === 'function') {
            renderDeveloperPanel();
        }
    }
};

function getDevPanelContainer() {
    let el = document.getElementById('dev-panel-main-container');
    if (!el) {
        const devSec = document.getElementById('dev-panel-view') || document.getElementById('developer-panel-view');
        if (devSec) {
            el = document.createElement('div');
            el.id = 'dev-panel-main-container';
            devSec.appendChild(el);
        }
    }
    return el;
}

window.refreshDevPanelData = function() {
    ensureDevPanelHeaderButtons();
    renderDeveloperPanel();
};

// =========================================================================
// ЕКСПОРТ ТА ІМПОРТ БЕКАПУ БАЗИ (JSON)
// =========================================================================

function ensureDevPanelHeaderButtons() {
    const devSection = document.getElementById('dev-panel-view') || document.getElementById('developer-panel-view');
    if (!devSection) return;

    const headerPanel = devSection.querySelector('.card-header-panel');
    if (!headerPanel) return;

    headerPanel.style.display = 'flex';
    headerPanel.style.justifyContent = 'space-between';
    headerPanel.style.alignItems = 'center';
    headerPanel.style.flexWrap = 'wrap';
    headerPanel.style.gap = '10px';

    let actionsWrap = document.getElementById('dev-panel-header-actions');
    if (!actionsWrap) {
        actionsWrap = document.createElement('div');
        actionsWrap.id = 'dev-panel-header-actions';
        actionsWrap.style.cssText = 'display: flex; gap: 10px; align-items: center; flex-wrap: wrap;';
        headerPanel.appendChild(actionsWrap);
    }

    actionsWrap.innerHTML = `
        <button class="action-btn" id="btn-dev-refresh" onclick="refreshDevPanelData()" style="background-color: #2980b9; color: #fff; font-weight: bold; padding: 8px 14px; border-radius: 6px; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
            🔄 Оновити дані
        </button>
        <button class="action-btn" id="btn-dev-export" onclick="exportFullDatabaseBackup()" style="background-color: #27ae60; color: #fff; font-weight: bold; padding: 8px 14px; border-radius: 6px; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
            📥 Скачати Бекап Бази
        </button>
        <button class="action-btn" id="btn-dev-import" onclick="triggerImportBackupFile()" style="background-color: #e67e22; color: #fff; font-weight: bold; padding: 8px 14px; border-radius: 6px; border: none; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
            📤 Імпортувати Бекап (JSON)
        </button>
        <button class="action-btn" id="btn-dev-history" onclick="downloadLocalSiteHistory()" style="background-color: #475569; color: #fff; font-weight: bold; padding: 8px 14px; border-radius: 6px; border: none; cursor: pointer;">
            🕓 Історія змін (JSON)
        </button>
        <input type="file" id="dev-backup-import-input" accept=".json,application/json" multiple style="display: none;" onchange="handleImportBackupFiles(event)">
    `;
    if (typeof window.syncDeveloperPanelLayout === 'function') window.syncDeveloperPanelLayout();
}

function flushAllActiveSiteChangesToStorage() {
    try {
        // 1. Зберігаємо відкриту детальну картку авто (car-details-view), якщо користувач редагував характеристики
        const detSec = document.getElementById('car-details-view');
        if (detSec && window.activeReportCarId && typeof carsData !== 'undefined' && Array.isArray(carsData)) {
            const detCar = carsData.find(c => Number(c.id) === Number(window.activeReportCarId));
            if (detCar) {
                const getVal = (id) => document.getElementById(id)?.value;
                if (getVal('det-input-model') !== undefined && getVal('det-input-model') !== '') detCar.model = getVal('det-input-model');
                if (getVal('det-input-plate') !== undefined && getVal('det-input-plate') !== '') detCar.plate = getVal('det-input-plate');
                if (getVal('det-input-subdivision') !== undefined) detCar.subdivision = getVal('det-input-subdivision');
                if (getVal('det-input-driver') !== undefined) detCar.driver = getVal('det-input-driver');
                if (getVal('det-input-vin') !== undefined) detCar.vin = getVal('det-input-vin');
                if (getVal('det-input-year') !== undefined && getVal('det-input-year') !== '') detCar.year = parseInt(getVal('det-input-year'), 10) || getVal('det-input-year');
                if (getVal('det-input-transmission') !== undefined) detCar.transmission = getVal('det-input-transmission');
                if (getVal('det-input-tank') !== undefined && getVal('det-input-tank') !== '') detCar.tankCapacity = parseFloat(getVal('det-input-tank')) || getVal('det-input-tank');
                if (getVal('det-input-drive') !== undefined) detCar.drive = getVal('det-input-drive');
                if (getVal('det-input-emptyWeight') !== undefined && getVal('det-input-emptyWeight') !== '') detCar.emptyWeight = parseFloat(getVal('det-input-emptyWeight')) || getVal('det-input-emptyWeight');
                if (getVal('det-input-totalWeight') !== undefined && getVal('det-input-totalWeight') !== '') detCar.totalWeight = parseFloat(getVal('det-input-totalWeight')) || getVal('det-input-totalWeight');
                if (getVal('det-input-gears') !== undefined && getVal('det-input-gears') !== '') detCar.gears = parseInt(getVal('det-input-gears'), 10) || getVal('det-input-gears');
                if (getVal('det-input-engine') !== undefined && getVal('det-input-engine') !== '') detCar.engineVolume = parseFloat(getVal('det-input-engine')) || getVal('det-input-engine');
                if (getVal('det-input-kw') !== undefined && getVal('det-input-kw') !== '') detCar.kw = parseFloat(getVal('det-input-kw')) || getVal('det-input-kw');
                if (getVal('det-input-engineNo') !== undefined) detCar.engineNo = getVal('det-input-engineNo');
                if (getVal('det-input-consumption') !== undefined && getVal('det-input-consumption') !== '') detCar.consumption = parseFloat(getVal('det-input-consumption')) || getVal('det-input-consumption');
            }
        }

        // 2. Зберігаємо всі автомобілі, їх номери та всі характеристики в localStorage
        if (typeof saveCarsModificationsToStorage === 'function') {
            saveCarsModificationsToStorage();
        }
        if (typeof saveCarsToStorage === 'function') {
            saveCarsToStorage();
        }
        if (typeof carsData !== 'undefined' && Array.isArray(carsData)) {
            localStorage.setItem('user_cars_database_v2', JSON.stringify(carsData));
            localStorage.setItem('cars_backup_array', JSON.stringify(carsData));
        }

        // 3. Зберігаємо поточну відкриту «Картку авто та Маршрути» (маршрути, заправки, одометри, залишки, AdBlue)
        if (typeof updateRouteTotals === 'function') {
            updateRouteTotals();
        }
        if (typeof saveCarRoutesForPeriod === 'function') {
            const activePer = (typeof getStrictActivePeriod === 'function') ? getStrictActivePeriod() : (typeof activeCarPeriod !== 'undefined' ? activeCarPeriod : '01.10-10.10');
            const activeCar = (typeof currentCarId !== 'undefined' && currentCarId) ? currentCarId : 1;
            saveCarRoutesForPeriod(activePer, activeCar);
            localStorage.setItem('last_active_car_id', String(activeCar));
            localStorage.setItem('last_active_car_period', String(activePer));
        }

        // 4. Зберігаємо всі введені комірки у вкладці «Звіт (10 днів)»
        const repInputs = document.querySelectorAll('#report-tbody input.report-cell-input');
        if (repInputs.length > 0) {
            const repPeriod = (typeof activeReportPeriod !== 'undefined' && activeReportPeriod)
                ? activeReportPeriod
                : (document.getElementById('report-period-select')?.value || '01.10-10.10');
            let repStore = {};
            try {
                const rawRep = localStorage.getItem('report_data_' + repPeriod);
                if (rawRep) repStore = JSON.parse(rawRep) || {};
            } catch (e) {}
            repInputs.forEach(inp => {
                const cId = inp.getAttribute('data-car');
                const fld = inp.getAttribute('data-field');
                if (cId && fld) {
                    if (!repStore[cId]) repStore[cId] = {};
                    repStore[cId][fld] = inp.value;
                }
            });
            localStorage.setItem('report_data_' + repPeriod, JSON.stringify(repStore));
            localStorage.setItem('last_active_report_period', String(repPeriod));
        }

        // 5. Зберігаємо стан калькулятора агрегатів та таблиць обладнання
        if (typeof window.saveAggregatesCalcStateToStorage === 'function') {
            window.saveAggregatesCalcStateToStorage();
        }
        if (typeof getGeneratorsList === 'function') getGeneratorsList();
        if (typeof getWebastoList === 'function') getWebastoList();
        if (typeof getHeatersList === 'function') getHeatersList();
        if (typeof getChainsawsList === 'function') getChainsawsList();
        if (typeof getPumpsList === 'function') getPumpsList();
        if (typeof getHammersList === 'function') getHammersList();

        // 6. Якщо відкритий конструктор документа А4 — синхронізуємо поточні блоки
        const docModal = document.getElementById('doc-editor-modal');
        if (docModal && typeof syncAllRichBlocksToState === 'function') {
            try { syncAllRichBlocksToState(); } catch (e) {}
        }
    } catch (err) {
        console.error('Помилка фіксації поточних змін перед експортом:', err);
    }
}

window.exportFullDatabaseBackup = async function() {
    try {
        // Спочатку примусово зберігаємо всі поточні зміни на всіх вкладках сайту
        flushAllActiveSiteChangesToStorage();

        // Отримуємо бінарні файли документів із IndexedDB (DocumentsFilesDB_v1)
        let idbFiles = [];
        if (typeof window.exportAllDocsFromIndexedDB === 'function') {
            try {
                idbFiles = await window.exportAllDocsFromIndexedDB();
            } catch (e) {
                idbFiles = [];
            }
        }

        // Збираємо абсолютно всі ключі з localStorage
        const allStorage = {};
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || key === '__sync_local_developer_notes' || key.startsWith('__sync_local_vehicle_card_') ||
                window.isLegacyPasswordStorageKey?.(key)) continue;
            const raw = localStorage.getItem(key);
            const rawVal = window.sanitizeRoleStorage?.(key, raw) ?? raw;
            try {
                allStorage[key] = JSON.parse(rawVal);
            } catch (e) {
                allStorage[key] = rawVal;
            }
        }

        // Збираємо sessionStorage (якщо є)
        const allSessionStorage = {};
        try {
            for (let i = 0; i < sessionStorage.length; i++) {
                const key = sessionStorage.key(i);
                if (!key || key.startsWith('__sync_local_vehicle_card_')) continue;
                const rawVal = sessionStorage.getItem(key);
                try {
                    allSessionStorage[key] = JSON.parse(rawVal);
                } catch (e) {
                    allSessionStorage[key] = rawVal;
                }
            }
        } catch (e) {}

        // Якщо в IndexedDB є файли документів, вбудовуємо їх також у масив saved_documents_v2 для 100% автономності
        if (Array.isArray(idbFiles) && idbFiles.length > 0 && Array.isArray(allStorage['saved_documents_v2'])) {
            const idbMap = {};
            idbFiles.forEach(item => {
                if (item && item.id) idbMap[item.id] = item;
            });
            allStorage['saved_documents_v2'] = allStorage['saved_documents_v2'].map(doc => {
                if (doc && doc.id && idbMap[doc.id]) {
                    const bin = idbMap[doc.id];
                    return {
                        ...doc,
                        fileDataUrl: doc.fileDataUrl || bin.fileDataUrl || '',
                        extractedText: doc.extractedText || bin.extractedText || '',
                        extractedHtml: doc.extractedHtml || bin.extractedHtml || ''
                    };
                }
                return doc;
            });
        }

        // Формуємо структурований зріз усіх розділів сайту для повної прозорості та надійності
        const carRoutesByPeriod = {};
        const carHistoryByPeriod = {};
        const reports10DaysByPeriod = {};
        const carFoldersDocs = {};

        Object.keys(allStorage).forEach(k => {
            if (k.startsWith('isolated_car_routes_')) {
                carRoutesByPeriod[k] = allStorage[k];
            } else if (k.startsWith('car_history_data_')) {
                carHistoryByPeriod[k] = allStorage[k];
            } else if (k.startsWith('report_data_')) {
                reports10DaysByPeriod[k] = allStorage[k];
            } else if (k.startsWith('car_folder_')) {
                carFoldersDocs[k] = allStorage[k];
            }
        });

        const currentCarsArray = (typeof carsData !== 'undefined' && Array.isArray(carsData))
            ? carsData
            : (allStorage['user_cars_database_v2'] || allStorage['cars_backup_array'] || []);

        const backupPayload = {
            app: "Облік палива та конструктор документів А4 — Повний Бекап Сайту",
            version: "3.0-FULL",
            exportDate: new Date().toISOString(),
            exportDateLocale: new Date().toLocaleString('uk-UA'),
            summary: {
                totalLocalStorageKeys: Object.keys(allStorage).length,
                totalCars: Array.isArray(currentCarsArray) ? currentCarsArray.length : 0,
                totalCarRouteRecords: Object.keys(carRoutesByPeriod).length,
                totalReportPeriods: Object.keys(reports10DaysByPeriod).length,
                totalCarDocumentFolders: Object.keys(carFoldersDocs).length,
                totalA4Documents: Array.isArray(allStorage['saved_documents_v2']) ? allStorage['saved_documents_v2'].length : 0,
                totalIndexedDBFiles: idbFiles.length
            },
            fullSiteSnapshot: {
                carsDatabase: currentCarsArray,
                carsModifications: allStorage['cars_modifications_data'] || {},
                periodsList: allStorage['app_saved_periods_list'] || [],
                carCardsAndRoutesByPeriod: carRoutesByPeriod,
                carHistoryByPeriod: carHistoryByPeriod,
                reports10DaysByPeriod: reports10DaysByPeriod,
                carFoldersDocuments: carFoldersDocs,
                equipmentDatabase: {
                    generators: allStorage['generators_custom_data'] || [],
                    webasto: allStorage['webasto_custom_data'] || [],
                    heaters: allStorage['heaters_custom_data'] || [],
                    chainsaws: allStorage['chainsaws_custom_data'] || [],
                    pumps: allStorage['pumps_custom_data'] || [],
                    hammers: allStorage['hammers_custom_data'] || [],
                    equipmentPeriods: allStorage['eq_saved_periods_list'] || []
                },
                aggregatesCalculatorState: allStorage['aggregates_calc_saved_state'] || null,
                documentsA4: {
                    savedDocuments: allStorage['saved_documents_v2'] || [],
                    fragmentTemplates: allStorage['doc_fragment_templates_v1'] || {},
                    marginsMmState: allStorage['doc_margins_mm_state_v1'] || null,
                    marginsMmTemplates: allStorage['doc_margins_mm_templates_v1'] || []
                },
                systemSettingsAndMail: {

                    roleSecurityConfig: allStorage['dev_role_security_config'] || {},
                    permissionsMatrix: allStorage['dev_page_permissions_matrix_v1'] || {},
                    granularPermissions: allStorage['dev_granular_permissions_v1'] || {},
                    managedUsers: allStorage['dev_managed_users'] || [],
                    securityLogs: allStorage['dev_security_logs_v2'] || [],
                    roleTimeStats: allStorage['dev_role_time_stats'] || {},
                    broadcastMail: allStorage['broadcastStorageList_v2'] || []
                }
            },
            indexedDBFiles: idbFiles,
            sessionStorageData: allSessionStorage,
            localStorageData: allStorage
        };

        const jsonStr = JSON.stringify(backupPayload, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);

        const now = new Date();
        const dateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}`;
        const a = document.createElement('a');
        a.href = url;
        a.download = `full_site_backup_${dateStamp}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);

        const s = backupPayload.summary;
        addSecurityLog(
            'info',
            'Повний експорт бекапу сайту (JSON)',
            `Авто: ${s.totalCars}, Картки/Маршрути: ${s.totalCarRouteRecords}, Звіти: ${s.totalReportPeriods}, Документи А4: ${s.totalA4Documents}, Файли авто: ${s.totalCarDocumentFolders}, Всього розділів: ${s.totalLocalStorageKeys}`
        );
        showDevNotification(
            `✅ Повний Бекап Сайту скачано!<br>Авто: <b>${s.totalCars}</b> | Маршрути/Картки: <b>${s.totalCarRouteRecords}</b> | Звіти: <b>${s.totalReportPeriods}</b> | Документи: <b>${s.totalA4Documents + s.totalCarDocumentFolders}</b>`,
            '#27ae60'
        );
        renderDeveloperPanel();
    } catch (err) {
        console.error(err);
        showDevNotification('❌ Помилка під час створення бекапу: ' + (err.message || err), '#e74c3c');
    }
};

window.triggerImportBackupFile = function() {
    ensureDevPanelHeaderButtons();
    let input = document.getElementById('dev-backup-import-input');
    if (!input) {
        input = document.createElement('input');
        input.type = 'file';
        input.id = 'dev-backup-import-input';
        input.accept = '.json,application/json';
        input.multiple = true;
        input.style.display = 'none';
        input.onchange = window.handleImportBackupFiles;
        document.body.appendChild(input);
    }
    input.value = '';
    input.click();
};

async function applyParsedJsonToStorage(parsed) {
    if (!parsed || typeof parsed !== 'object') return 0;
    let importedKeysCount = 0;

    // Server archives use per-key revision records; convert to the same import
    // map as the downloaded automatic JSON, without importing sync metadata.
    if (parsed.schemaVersion && parsed.keys && typeof parsed.keys === 'object') {
        const storage = {};
        Object.keys(parsed.keys).forEach(key => {
            const record = parsed.keys[key];
            if (record && !record.deleted && typeof record.value === 'string' && !key.startsWith('__sync_')) storage[key] = record.value;
        });
        const files = Object.values(parsed.files || {}).filter(file => !file.deleted);
        parsed = { localStorageData: storage,
            indexedDBFiles: files.filter(file => !String(file.id).startsWith('cardoc_')),
            carIndexedDBFiles: files.filter(file => String(file.id).startsWith('cardoc_')).map(file => ({ ...file, dataUrl: file.fileDataUrl })) };
    }
    // Preserve large binary attachments in their original databases before
    // importing metadata. Existing import helpers remain supported.
    if (Array.isArray(parsed.carIndexedDBFiles) && typeof saveCarDocBinaryToIDB === 'function') {
        for (const file of parsed.carIndexedDBFiles) {
            if (file && file.id && !await saveCarDocBinaryToIDB(file.id, file)) throw new Error('Не вдалося відновити файл авто: ' + file.id);
        }
    }
    if (Array.isArray(parsed.indexedDBFiles) && typeof window.restoreAllDocsToIndexedDB !== 'function' && typeof saveDocBinaryToIDB === 'function') {
        for (const file of parsed.indexedDBFiles) {
            if (file && file.id && !await saveDocBinaryToIDB(file.id, file)) throw new Error('Не вдалося відновити документ: ' + file.id);
        }
    }

    // 0. Відновлення бінарних файлів документів у IndexedDB (якщо присутні)
    if (Array.isArray(parsed.indexedDBFiles) && parsed.indexedDBFiles.length > 0 && typeof window.restoreAllDocsToIndexedDB === 'function') {
        try {
            await window.restoreAllDocsToIndexedDB(parsed.indexedDBFiles);
        } catch (e) {}
    }

    // Якщо в документах А4 є вбудовані fileDataUrl — також записуємо їх у IndexedDB
    const docsCandidate = parsed.fullSiteSnapshot?.documentsA4?.savedDocuments
        || parsed.localStorageData?.saved_documents_v2
        || (Array.isArray(parsed) && parsed[0] && (parsed[0].layout || String(parsed[0].id || '').startsWith('doc_')) ? parsed : null);

    if (Array.isArray(docsCandidate) && typeof window.restoreAllDocsToIndexedDB === 'function') {
        const extractedBins = docsCandidate
            .filter(d => d && d.id && (d.fileDataUrl || d.extractedText || d.extractedHtml))
            .map(d => ({
                id: d.id,
                fileDataUrl: d.fileDataUrl || '',
                extractedText: d.extractedText || '',
                extractedHtml: d.extractedHtml || ''
            }));
        if (extractedBins.length > 0) {
            try { await window.restoreAllDocsToIndexedDB(extractedBins); } catch (e) {}
        }
    }

    // Відновлення sessionStorage (якщо є)
    if (parsed.sessionStorageData && typeof parsed.sessionStorageData === 'object') {
        Object.keys(parsed.sessionStorageData).forEach(k => {
            if (window.isLegacyPasswordStorageKey?.(k)) return;
            try {
                const v = parsed.sessionStorageData[k];
                if (v !== undefined && v !== null) {
                    sessionStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                }
            } catch (e) {}
        });
    }

    // 1. Якщо є структурований fullSiteSnapshot — відновлюємо всі його секції у localStorage
    if (parsed.fullSiteSnapshot && typeof parsed.fullSiteSnapshot === 'object') {
        const snap = parsed.fullSiteSnapshot;
        if (Array.isArray(snap.carsDatabase) && snap.carsDatabase.length > 0) {
            localStorage.setItem('user_cars_database_v2', JSON.stringify(snap.carsDatabase));
            localStorage.setItem('cars_backup_array', JSON.stringify(snap.carsDatabase));
            if (typeof carsData !== 'undefined' && Array.isArray(carsData)) {
                carsData.length = 0;
                snap.carsDatabase.forEach(c => carsData.push(c));
            }
            importedKeysCount++;
        }
        if (snap.carsModifications && typeof snap.carsModifications === 'object') {
            localStorage.setItem('cars_modifications_data', JSON.stringify(snap.carsModifications));
            importedKeysCount++;
        }
        if (Array.isArray(snap.periodsList) && snap.periodsList.length > 0) {
            localStorage.setItem('app_saved_periods_list', JSON.stringify(snap.periodsList));
            importedKeysCount++;
        }
        if (snap.carCardsAndRoutesByPeriod && typeof snap.carCardsAndRoutesByPeriod === 'object') {
            Object.entries(snap.carCardsAndRoutesByPeriod).forEach(([k, v]) => {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                importedKeysCount++;
            });
        }
        if (snap.carHistoryByPeriod && typeof snap.carHistoryByPeriod === 'object') {
            Object.entries(snap.carHistoryByPeriod).forEach(([k, v]) => {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                importedKeysCount++;
            });
        }
        if (snap.reports10DaysByPeriod && typeof snap.reports10DaysByPeriod === 'object') {
            Object.entries(snap.reports10DaysByPeriod).forEach(([k, v]) => {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                importedKeysCount++;
            });
        }
        if (snap.carFoldersDocuments && typeof snap.carFoldersDocuments === 'object') {
            Object.entries(snap.carFoldersDocuments).forEach(([k, v]) => {
                localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
                importedKeysCount++;
            });
        }
        if (snap.equipmentDatabase && typeof snap.equipmentDatabase === 'object') {
            const eq = snap.equipmentDatabase;
            if (Array.isArray(eq.generators)) localStorage.setItem('generators_custom_data', JSON.stringify(eq.generators));
            if (Array.isArray(eq.webasto)) localStorage.setItem('webasto_custom_data', JSON.stringify(eq.webasto));
            if (Array.isArray(eq.heaters)) localStorage.setItem('heaters_custom_data', JSON.stringify(eq.heaters));
            if (Array.isArray(eq.chainsaws)) localStorage.setItem('chainsaws_custom_data', JSON.stringify(eq.chainsaws));
            if (Array.isArray(eq.pumps)) localStorage.setItem('pumps_custom_data', JSON.stringify(eq.pumps));
            if (Array.isArray(eq.hammers)) localStorage.setItem('hammers_custom_data', JSON.stringify(eq.hammers));
            if (Array.isArray(eq.equipmentPeriods)) localStorage.setItem('eq_saved_periods_list', JSON.stringify(eq.equipmentPeriods));
        }
        if (snap.aggregatesCalculatorState) {
            localStorage.setItem('aggregates_calc_saved_state', JSON.stringify(snap.aggregatesCalculatorState));
        }
        if (snap.documentsA4 && typeof snap.documentsA4 === 'object') {
            if (Array.isArray(snap.documentsA4.savedDocuments)) {
                localStorage.setItem('saved_documents_v2', JSON.stringify(snap.documentsA4.savedDocuments));
            }
            if (snap.documentsA4.fragmentTemplates && typeof snap.documentsA4.fragmentTemplates === 'object') {
                localStorage.setItem('doc_fragment_templates_v1', JSON.stringify(snap.documentsA4.fragmentTemplates));
            }
            if (snap.documentsA4.marginsMmState) {
                localStorage.setItem('doc_margins_mm_state_v1', JSON.stringify(snap.documentsA4.marginsMmState));
            }
            if (Array.isArray(snap.documentsA4.marginsMmTemplates)) {
                localStorage.setItem('doc_margins_mm_templates_v1', JSON.stringify(snap.documentsA4.marginsMmTemplates));
            }
        }
    }

    // 2. Якщо це стандартний файл бекапу з полем localStorageData / localStorage / storage / data
    const storageMap = parsed.localStorageData || parsed.localStorage || parsed.storage || (parsed.data && typeof parsed.data === 'object' && !Array.isArray(parsed.data) ? parsed.data : null);

    if (storageMap && typeof storageMap === 'object' && !Array.isArray(storageMap)) {
        Object.keys(storageMap).forEach(key => {
            if (window.isLegacyPasswordStorageKey?.(key)) return;
            const val = storageMap[key];
            if (val === undefined || val === null) return;
            const serialized = (typeof val === 'string') ? val : JSON.stringify(val);
            try {
                localStorage.setItem(key, window.sanitizeRoleStorage?.(key, serialized) ?? serialized);
                importedKeysCount++;
            } catch (err) {
                if (key.startsWith('car_folder_') && val && Array.isArray(val.files) && Array.isArray(parsed.carIndexedDBFiles)) {
                    const slim = { ...val, files: val.files.map(file => ({ ...file, dataUrl: '' })) };
                    localStorage.setItem(key, JSON.stringify(slim));
                    importedKeysCount++;
                    return;
                }
                // Якщо документ занадто великий для localStorage (бо містить base64 файл), зберігаємо полегшену копію в localStorage, а повний файл вже у IndexedDB
                if (key === 'saved_documents_v2' && Array.isArray(val)) {
                    try {
                        const slim = val.map(d => ({ ...d, fileDataUrl: '' }));
                        localStorage.setItem(key, JSON.stringify(slim));
                        importedKeysCount++;
                    } catch (e2) {}
                }
            }
        });

        // Синхронізуємо carsData у пам'яті з відновленими даними
        const restoredCars = storageMap['user_cars_database_v2'] || storageMap['cars_backup_array'];
        if (Array.isArray(restoredCars) && restoredCars.length > 0 && typeof carsData !== 'undefined' && Array.isArray(carsData)) {
            carsData.length = 0;
            restoredCars.forEach(c => carsData.push(c));
        }

        return importedKeysCount;
    }

    // 3. Якщо це масив документів або автомобілів
    if (Array.isArray(parsed)) {
        if (parsed.length > 0 && parsed[0] && (parsed[0].layout || parsed[0].originalFormat || String(parsed[0].id || '').startsWith('doc_'))) {
            localStorage.setItem('saved_documents_v2', JSON.stringify(parsed));
            return 1;
        }
        if (parsed.length > 0 && parsed[0] && (parsed[0].plate || parsed[0].fuelType || parsed[0].consumption !== undefined)) {
            if (typeof carsData !== 'undefined' && Array.isArray(carsData)) {
                carsData.length = 0;
                parsed.forEach(c => carsData.push(c));
                if (typeof saveCarsModificationsToStorage === 'function') saveCarsModificationsToStorage();
            }
            localStorage.setItem('user_cars_database_v2', JSON.stringify(parsed));
            localStorage.setItem('cars_backup_array', JSON.stringify(parsed));
            return 1;
        }
        return 0;
    }

    // 4. Якщо це об'єкт шаблонів фрагментів документів (leftHeader, rightHeader, docTitle, bodyText, signers)
    if (parsed.leftHeader && parsed.rightHeader && parsed.docTitle) {
        localStorage.setItem('doc_fragment_templates_v1', JSON.stringify(parsed));
        return 1;
    }

    // 5. Якщо це прямий дамп ключів localStorage
    const metaSkipKeys = new Set(['app', 'version', 'exportDate', 'exportDateLocale', 'summary', 'fullSiteSnapshot', 'indexedDBFiles', 'sessionStorageData']);
    Object.keys(parsed).forEach(key => {
        if (metaSkipKeys.has(key) || window.isLegacyPasswordStorageKey?.(key)) return;
        const val = parsed[key];
        if (val === undefined || val === null) return;
        const serialized = (typeof val === 'string') ? val : JSON.stringify(val);
        try {
            localStorage.setItem(key, window.sanitizeRoleStorage?.(key, serialized) ?? serialized);
            importedKeysCount++;
        } catch (e) {}
    });

    return importedKeysCount;
}

function refreshAllModulesAfterImport() {
    try {
        if (typeof window.reloadCarsFromStorage === 'function') window.reloadCarsFromStorage();
        if (typeof loadCarsModifications === 'function') loadCarsModifications();

        const savedActiveCar = localStorage.getItem('last_active_car_id');
        if (savedActiveCar && typeof carsData !== 'undefined' && Array.isArray(carsData)) {
            const exists = carsData.some(c => Number(c.id) === Number(savedActiveCar));
            if (exists) window.currentCarId = Number(savedActiveCar);
        }

        const savedActivePeriod = localStorage.getItem('last_active_car_period');
        if (savedActivePeriod && typeof activeCarPeriod !== 'undefined') {
            activeCarPeriod = savedActivePeriod;
        }

        const savedRepPeriod = localStorage.getItem('last_active_report_period');
        if (savedRepPeriod && typeof activeReportPeriod !== 'undefined') {
            activeReportPeriod = savedRepPeriod;
        }

        if (typeof initCardPeriodsSelect === 'function') initCardPeriodsSelect();
        if (typeof populatePeriodDropdown === 'function') populatePeriodDropdown(typeof activeReportPeriod !== 'undefined' ? activeReportPeriod : undefined);
        if (typeof loadCarCard === 'function' && typeof currentCarId !== 'undefined' && currentCarId) {
            loadCarCard(currentCarId);
        } else if (typeof loadCarDataForActivePeriod === 'function') {
            loadCarDataForActivePeriod();
        }
        if (typeof populateCarSelector === 'function') populateCarSelector();
        if (typeof renderCarsTable === 'function') renderCarsTable();
        if (typeof renderReportTable === 'function') renderReportTable();
        if (typeof renderSubdivisionsView === 'function') renderSubdivisionsView();
        if (typeof renderGeneratorsView === 'function') renderGeneratorsView();
        if (typeof renderWebastoView === 'function' && typeof currentEquipmentTabName !== 'undefined' && currentEquipmentTabName === 'webasto') renderWebastoView();
        if (typeof renderHeatersView === 'function' && typeof currentEquipmentTabName !== 'undefined' && currentEquipmentTabName === 'heaters') renderHeatersView();
        if (typeof renderChainsawsView === 'function' && typeof currentEquipmentTabName !== 'undefined' && currentEquipmentTabName === 'chainsaws') renderChainsawsView();
        if (typeof renderPumpsView === 'function' && typeof currentEquipmentTabName !== 'undefined' && currentEquipmentTabName === 'pumps') renderPumpsView();
        if (typeof renderHammersView === 'function' && typeof currentEquipmentTabName !== 'undefined' && currentEquipmentTabName === 'hammers') renderHammersView();
        if (typeof renderAggregatesCalcView === 'function') renderAggregatesCalcView();
        if (typeof renderDestroyedEquipmentView === 'function') renderDestroyedEquipmentView();
        if (typeof renderCarDetailsData === 'function' && window.activeReportCarId) renderCarDetailsData();
        if (typeof renderDocumentsMainView === 'function') renderDocumentsMainView();
        if (typeof refreshAllFragmentTemplateWidgets === 'function') refreshAllFragmentTemplateWidgets();
        if (typeof renderDeveloperPanel === 'function') renderDeveloperPanel();
    } catch (e) {
        console.error('Помилка оновлення інтерфейсу після імпорту:', e);
    }
}

window.handleImportBackupFiles = async function(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    let totalKeysRestored = 0;
    let importedFileNames = [];
    let failedFileNames = [];

    for (const file of files) {
        try {
            const text = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = (e) => resolve(String(e.target.result || ''));
                reader.onerror = () => reject(new Error('Не вдалося прочитати файл'));
                reader.readAsText(file, 'UTF-8');
            });

            const parsed = JSON.parse(text);
            const count = await applyParsedJsonToStorage(parsed);
            if (count > 0) {
                totalKeysRestored += count;
                importedFileNames.push(file.name);
            } else {
                failedFileNames.push(file.name);
            }
        } catch (err) {
            console.error(`Помилка імпорту файлу ${file.name}:`, err);
            failedFileNames.push(file.name);
        }
    }

    event.target.value = '';

    if (importedFileNames.length > 0) {
        addSecurityLog('success', 'Імпорт повного бекапу бази (JSON)', `Файли: ${importedFileNames.join(', ')} (відновлено розділів: ${totalKeysRestored})`);
        refreshAllModulesAfterImport();
        showDevNotification(
            `✅ Успішно імпортовано повний бекап (${importedFileNames.join(', ')})!<br>Відновлено записів та розділів: <b>${totalKeysRestored}</b>.`,
            '#27ae60'
        );
    } else {
        addSecurityLog('warning', 'Невдалий імпорт JSON', `Файли: ${failedFileNames.join(', ')}`);
        showDevNotification(
            `⚠️ Не вдалося розпізнати дані у файлі: ${failedFileNames.join(', ')}. Перевірте формат .json.`,
            '#e74c3c'
        );
    }
};

function showDevNotification(msg, bgColor = '#27ae60') {
    const old = document.getElementById('dev-toast-notification');
    if (old) old.remove();

    const toast = document.createElement('div');
    toast.id = 'dev-toast-notification';
    toast.style.cssText = `
        position: fixed;
        bottom: 24px;
        right: 24px;
        background: ${bgColor};
        color: #ffffff;
        padding: 13px 20px;
        border-radius: 10px;
        font-size: 14px;
        font-weight: bold;
        box-shadow: 0 8px 25px rgba(0,0,0,0.3);
        z-index: 999999;
        max-width: 480px;
        line-height: 1.4;
    `;
    toast.innerHTML = msg;
    document.body.appendChild(toast);

    setTimeout(() => {
        if (toast.parentElement) toast.remove();
    }, 3800);
}

// =========================================================================
// УПРАВЛІННЯ КОРИСТУВАЧАМИ, ЧАСОМ РОЛЕЙ ТА НАЛАШТУВАННЯМИ ПАНЕЛІ
// =========================================================================

function getManagedUsers() {
    const defaultUsers = [
        { id: 1, name: "Головний Розробник", subdivision: "Штаб / ІТ", role: "developer", ip: "192.168.1.10", status: "active", banReason: "", lastSeen: "Онлайн" },
        { id: 2, name: "Черговий Адмін ПММ", subdivision: "Служба ПММ", role: "admin", ip: "192.168.1.25", status: "active", banReason: "", lastSeen: "Сьогодні" },
        { id: 3, name: "Модератор Звітів", subdivision: "1БрОП", role: "moderator", ip: "192.168.1.42", status: "active", banReason: "", lastSeen: "Сьогодні" },
        { id: 4, name: "Оператор обліку (Юзер)", subdivision: "БТрО", role: "user", ip: "192.168.1.88", status: "active", banReason: "", lastSeen: "Вчора" }
    ];
    try {
        const stored = localStorage.getItem('dev_managed_users');
        if (!stored || stored === 'undefined' || stored === 'null') {
            localStorage.setItem('dev_managed_users', JSON.stringify(defaultUsers));
            return defaultUsers;
        }
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map(({pin, ...user}) => user);
        return defaultUsers;
    } catch (e) {
        return defaultUsers;
    }
}

function formatRoleDuration(seconds) {
    const sec = Math.max(0, Math.floor(Number(seconds) || 0));
    if (sec < 60) return `${sec} сек`;
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const remSec = sec % 60;
    if (hrs > 0) {
        return `${hrs} год ${mins} хв ${remSec} с`;
    }
    return `${mins} хв ${remSec} с`;
}

function getStorageStats() {
    let totalBytes = 0;
    let periodsSet = new Set();
    try {
        const savedPeriods = JSON.parse(localStorage.getItem('app_saved_periods_list') || '[]');
        if (Array.isArray(savedPeriods)) {
            savedPeriods.forEach(p => periodsSet.add(p));
        }
    } catch (e) {}

    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        const v = localStorage.getItem(k) || '';
        totalBytes += (k.length + v.length) * 2;
        if (k.startsWith('isolated_car_routes_')) {
            const parts = k.replace('isolated_car_routes_', '').split('_');
            if (parts[0]) periodsSet.add(parts[0]);
        }
    }

    return {
        kb: (totalBytes / 1024).toFixed(1),
        periodsCount: Math.max(1, periodsSet.size),
        keysCount: localStorage.length
    };
}

window.switchDevSubTab = function(tabName) {
    currentDevSubTab = tabName;
    if (window._devOnlinePollInterval) {
        clearInterval(window._devOnlinePollInterval);
        window._devOnlinePollInterval = null;
    }
    renderDeveloperPanel();
    if (tabName === 'users') {
        window._devOnlinePollInterval = setInterval(() => {
            if (currentDevSubTab === 'users' && document.getElementById('dev-online-users-table-container')) {
                if (typeof refreshDevOnlineUsersTable === 'function') refreshDevOnlineUsersTable();
            } else {
                clearInterval(window._devOnlinePollInterval);
                window._devOnlinePollInterval = null;
            }
        }, 4000);
    }
};

let currentDevPermRoleFilter = 'all';

window.switchDevPermissionsFilter = function(filterRole) {
    currentDevPermRoleFilter = filterRole;
    renderDeveloperPanel();
};

window.updateRolePermissionCheckbox = function(moduleKey, targetRole, action, checked) {
    const matrix = getPagePermissionsMatrix();
    if (!matrix[moduleKey]) return;
    if (!matrix[moduleKey][targetRole]) matrix[moduleKey][targetRole] = { access: true, view: true, edit: false };
    matrix[moduleKey][targetRole][action] = !!checked;

    // Якщо увімкнено редагування, обов'язково даємо доступ і перегляд
    if (action === 'edit' && checked) {
        matrix[moduleKey][targetRole].access = true;
        matrix[moduleKey][targetRole].view = true;
    }
    // Якщо вимкнено доступ (Заходити) — обов'язково вимикаємо перегляд та редагування
    if (action === 'access' && !checked) {
        matrix[moduleKey][targetRole].view = false;
        matrix[moduleKey][targetRole].edit = false;
    }
    // Якщо вимкнено перегляд — вимикаємо редагування
    if (action === 'view' && !checked) {
        matrix[moduleKey][targetRole].edit = false;
    }
    // Якщо увімкнено перегляд — вмикаємо доступ
    if (action === 'view' && checked) {
        matrix[moduleKey][targetRole].access = true;
    }

    savePagePermissionsMatrix(matrix);
    const modName = matrix[moduleKey]?.name || moduleKey;
    const actionUa = action === 'access' ? 'Вхід (Заходити)' : (action === 'view' ? 'Перегляд' : 'Редагування');
    addSecurityLog('info', `Зміна прав: ${getRoleDisplayName(targetRole)}`, `Розділ «${modName}» -> ${actionUa}: ${checked ? 'ДОЗВОЛЕНО' : 'ЗАБОРОНЕНО'}`);
    showDevNotification(`🛡️ Оновлено: <b>${getRoleDisplayName(targetRole)}</b> | ${modName} → ${actionUa}: ${checked ? '✅ Дозволено' : '⛔ Заборонено'}`, checked ? '#27ae60' : '#e67e22');
    
    updateRoleUI();

    const scrollY = window.scrollY;
    renderDeveloperPanel();
    window.scrollTo(0, scrollY);
};

window.updateGranularPermissionCheckbox = function(featureKey, targetRole, checked) {
    const perms = getGranularPermissions();
    if (!perms[featureKey]) perms[featureKey] = { name: featureKey, admin: false, moderator: false, user: false };
    perms[featureKey][targetRole] = !!checked;
    saveGranularPermissions(perms);
    const featName = perms[featureKey]?.name || featureKey;
    addSecurityLog('info', `Функціональний дозвіл: ${getRoleDisplayName(targetRole)}`, `Дія «${featName}»: ${checked ? 'ДОЗВОЛЕНО' : 'ЗАБОРОНЕНО'}`);
    showDevNotification(`⚙️ Оновлено: <b>${getRoleDisplayName(targetRole)}</b> | ${featName}: ${checked ? '✅ Дозволено' : '⛔ Заборонено'}`, checked ? '#27ae60' : '#e67e22');
    
    updateRoleUI();

    const scrollY = window.scrollY;
    renderDeveloperPanel();
    window.scrollTo(0, scrollY);
};

window.applyRolePreset = function(presetType, targetRole) {
    const matrix = getPagePermissionsMatrix();
    const perms = getGranularPermissions();

    if (presetType === 'admin_full') {
        Object.keys(matrix).forEach(k => {
            matrix[k].admin = { access: true, view: true, edit: true };
        });
        Object.keys(perms).forEach(k => {
            perms[k].admin = true;
        });
        addSecurityLog('warning', 'Пресет прав: Адмін', 'Встановлено повний доступ до всіх сторінок та редагування');
        showDevNotification('✅ Встановлено повний доступ для ролі <b>Адмін</b>!', '#27ae60');
    } else if (presetType === 'moderator_default') {
        Object.keys(matrix).forEach(k => {
            if (['base', 'card', 'report', 'equipment_report', 'aggregates_calc', 'mail'].includes(k)) {
                matrix[k].moderator = { access: true, view: true, edit: (k === 'aggregates_calc') };
            } else {
                matrix[k].moderator = { access: false, view: false, edit: false };
            }
        });
        Object.keys(perms).forEach(k => {
            perms[k].moderator = false;
        });
        addSecurityLog('info', 'Пресет прав: Модератор', 'Відновлено стандартний профіль Модератора');
        showDevNotification('✅ Встановлено стандартні права для <b>Модератора</b>!', '#2980b9');
    } else if (presetType === 'moderator_view_all') {
        Object.keys(matrix).forEach(k => {
            matrix[k].moderator = { access: true, view: true, edit: false };
        });
        Object.keys(perms).forEach(k => {
            perms[k].moderator = false;
        });
        addSecurityLog('info', 'Пресет прав: Модератор', 'Увімкнено перегляд усіх сторінок без права редагування');
        showDevNotification('👁️ Встановлено перегляд усіх розділів для <b>Модератора</b>!', '#16a085');
    } else if (presetType === 'user_default') {
        Object.keys(matrix).forEach(k => {
            if (['base', 'card', 'aggregates_calc', 'mail'].includes(k)) {
                matrix[k].user = { access: true, view: true, edit: (k === 'aggregates_calc') };
            } else {
                matrix[k].user = { access: false, view: false, edit: false };
            }
        });
        Object.keys(perms).forEach(k => {
            perms[k].user = false;
        });
        addSecurityLog('info', 'Пресет прав: Юзер', 'Встановлено стандартні права Юзера (База, Картка, Агрегати)');
        showDevNotification('✅ Встановлено стандартні права для <b>Юзера</b>!', '#2980b9');
    } else if (presetType === 'user_view_all') {
        Object.keys(matrix).forEach(k => {
            matrix[k].user = { access: true, view: true, edit: false };
        });
        Object.keys(perms).forEach(k => {
            perms[k].user = false;
        });
        addSecurityLog('info', 'Пресет прав: Юзер', 'Відкрито доступ на перегляд усіх розділів для Юзера');
        showDevNotification('👁️ Встановлено перегляд усіх розділів для <b>Юзера</b>!', '#16a085');
    } else if (presetType === 'user_block_all') {
        Object.keys(matrix).forEach(k => {
            matrix[k].user = { access: false, view: false, edit: false };
        });
        Object.keys(perms).forEach(k => {
            perms[k].user = false;
        });
        addSecurityLog('danger', 'Пресет прав: Юзер', 'Повне блокування доступу для Юзера');
        showDevNotification('⛔ Повністю заблоковано доступ для <b>Юзера</b>!', '#e74c3c');
    } else if (presetType === 'reset_all') {
        localStorage.removeItem('dev_page_permissions_matrix_v1');
        localStorage.removeItem('dev_granular_permissions_v1');
        addSecurityLog('warning', 'Скидання матриці прав', 'Всі налаштування прав скинуто до початкових заводських');
        showDevNotification('🔄 Матрицю прав скинуто до стандартних налаштувань!', '#8e44ad');
        updateRoleUI();
        renderDeveloperPanel();
        return;
    }

    savePagePermissionsMatrix(matrix);
    saveGranularPermissions(perms);
    updateRoleUI();
    renderDeveloperPanel();
};

window.saveAllPermissionsNow = function() {
    const matrix = getPagePermissionsMatrix();
    const perms = getGranularPermissions();
    savePagePermissionsMatrix(matrix);
    saveGranularPermissions(perms);
    addSecurityLog('success', 'Фіксація прав доступу', 'Розробник зберіг поточну конфігурацію матриці прав');
    showDevNotification('💾 Всі налаштування прав успішно зафіксовано в системі!', '#27ae60');
    updateRoleUI();
    renderDeveloperPanel();
};

window.resetRoleTimeStats = function() {
    localStorage.setItem('dev_role_time_stats', JSON.stringify({ user: 0, moderator: 0, admin: 0, developer: 0 }));
    addSecurityLog('info', 'Скинуто статистику часу ролей', 'Час роботи всіх ролей обнулено');
    renderDeveloperPanel();
};


window.toggleDevSecurityFlag = function(flagName, checked) {
    const cfg = getRoleSecurityConfig();
    cfg[flagName] = !!checked;
    localStorage.setItem('dev_role_security_config', JSON.stringify(cfg));
    addSecurityLog('info', `Оновлено налаштування безпеки (${flagName})`, `Значення: ${checked ? 'Увімкнено' : 'Вимкнено'}`);
    updateRoleUI();
};

window.addNewManagedUser = function() {
    const name = document.getElementById('dev-new-user-name')?.value.trim();
    const sub = document.getElementById('dev-new-user-sub')?.value.trim();
    const role = document.getElementById('dev-new-user-role')?.value || 'user';

    if (!name) {
        showDevNotification('⚠️ Введіть ПІБ або позивний користувача!', '#e67e22');
        return;
    }

    const users = getManagedUsers();
    const newId = users.length > 0 ? Math.max(...users.map(u => Number(u.id) || 0)) + 1 : 1;
    users.push({
        id: newId,
        name: name,
        subdivision: sub || 'РМТЗ',
        role: role,
        ip: `192.168.1.${Math.floor(20 + Math.random() * 200)}`,
        status: 'active',
        banReason: '',
        lastSeen: 'Щойно'
    });

    localStorage.setItem('dev_managed_users', JSON.stringify(users));
    addSecurityLog('success', 'Додано нового користувача', `${name} (${getRoleDisplayName(role)})`);
    showDevNotification(`✅ Користувача «${name}» додано!`, '#27ae60');
    renderDeveloperPanel();
};

window.toggleBanManagedUser = function(userId) {
    const users = getManagedUsers();
    const u = users.find(x => Number(x.id) === Number(userId));
    if (!u) return;

    if (u.status === 'banned') {
        u.status = 'active';
        u.banReason = '';
        addSecurityLog('info', `Розблоковано користувача: ${u.name}`, `ID: ${u.id}`);
        if (typeof window.unbanTarget === 'function') {
            window.unbanTarget(u.name);
        }
    } else {
        u.status = 'banned';
        u.banReason = 'Вас забанив розробник зверніться до нього';
        addSecurityLog('danger', `Заблоковано користувача: ${u.name}`, `ID: ${u.id}`);
        if (typeof window.banTarget === 'function') {
            window.banTarget('user', u.name, u.name, 'Вас забанив розробник зверніться до нього');
        }
    }
    localStorage.setItem('dev_managed_users', JSON.stringify(users));
    renderDeveloperPanel();
};

window.handleBanTarget = async function(targetType, targetValue, targetName) {
    if (!targetValue) return;
    if (typeof window.banTarget === 'function') {
        await window.banTarget(targetType, targetValue, targetName, 'Вас забанив розробник зверніться до нього');
    }
    refreshDevOnlineUsersTable();
};

window.handleUnbanTarget = async function(targetValue) {
    if (!targetValue) return;
    if (typeof window.unbanTarget === 'function') {
        await window.unbanTarget(targetValue);
    }
    refreshDevOnlineUsersTable();
};

window.handleCustomBanSubmit = async function() {
    const valInput = document.getElementById('dev-custom-ban-val');
    const typeSelect = document.getElementById('dev-custom-ban-type');
    const reasonInput = document.getElementById('dev-custom-ban-reason');
    if (!valInput || !valInput.value.trim()) return;

    const val = valInput.value.trim();
    const type = typeSelect ? typeSelect.value : 'ip';
    const reason = (reasonInput && reasonInput.value.trim()) ? reasonInput.value.trim() : 'Вас забанив розробник зверніться до нього';

    if (typeof window.banTarget === 'function') {
        await window.banTarget(type, val, val, reason);
    }
    valInput.value = '';
    refreshDevOnlineUsersTable();
};

let devOnlineRefreshInFlight = false;

window.refreshDevOnlineUsersTable = async function() {
    const container = document.getElementById('dev-online-users-table-container');
    if (!container || devOnlineRefreshInFlight) return;
    devOnlineRefreshInFlight = true;
    const button = document.getElementById('dev-refresh-online-btn');
    const status = document.getElementById('dev-online-status');
    if (button) { button.disabled = true; button.textContent = '⏳ Оновлення…'; }
    if (status) status.textContent = 'Отримання списку пристроїв…';

    try {
        let sessions = [];
        if (typeof window.fetchOnlineUsers !== 'function') throw new Error('Модуль онлайн-моніторингу не завантажено');
        sessions = await window.fetchOnlineUsers();
        if (status) status.textContent = 'Пристроїв онлайн: ' + sessions.length + ' · Оновлено ' + new Date().toLocaleTimeString('uk-UA');

        let bans = [];
        try {
            const bData = await window.presenceRequest('bans');
            bans = bData.bans || [];
        } catch(e) {}

        if (!sessions || sessions.length === 0) {
            container.innerHTML = `<div style="padding: 16px; text-align: center; color: #64748b; font-style: italic;">Зараз немає активних користувачів.</div>`;
            return;
        }

        let html = `
            <div style="overflow-x: auto;">
                <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                    <thead>
                        <tr style="background: #1e293b; color: #fff;">
                            <th style="padding: 9px 8px; border: 1px solid #cbd5e1; text-align: center; width: 40px;">№</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: left;">IP-адреса</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: left;">ПІБ або Позивний</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: center;">Підрозділ</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: center;">Статус / Кабінет</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: center;">Сторінка</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: center;">Зв'язок</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: center;">Доступ</th>
                            <th style="padding: 9px 10px; border: 1px solid #cbd5e1; text-align: center; width: 140px;">Дія</th>
                        </tr>
                    </thead>
                    <tbody>
        `;

        sessions.forEach((s, idx) => {
            const isBanned = s.isBanned || bans.some(b => b.targetValue === s.ip || b.targetValue === s.deviceId || (s.userName && b.targetValue.toLowerCase() === s.userName.toLowerCase()));
            const roleBadgeColor = s.role === 'developer' || s.role === 'dev' ? '#8e44ad' : (s.role === 'admin' ? '#2980b9' : (s.role === 'moderator' ? '#d35400' : '#27ae60'));
            const roleName = typeof getRoleDisplayName === 'function' ? getRoleDisplayName(s.role) : s.role;

            html += `
                <tr style="background: ${isBanned ? '#fff5f5' : '#ffffff'};">
                    <td style="padding: 8px; border: 1px solid #cbd5e1; text-align: center; color: #64748b;">${idx + 1}</td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: bold; font-family: monospace; color: #0284c7;">
                        🌐 ${s.ip || '127.0.0.1'}
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: bold; color: #1e293b;">
                        👤 ${s.userName || 'Гість / Користувач'}
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center; color: #475569;">
                        ${s.subdivision || 'РМТЗ'}
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                        <span style="background: ${roleBadgeColor}; color: white; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold;">
                            ${roleName}
                        </span>
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center; color: #334155; font-size: 12px;">
                        📄 ${s.currentView || 'База'}
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                        <span style="color: #16a34a; font-weight: bold; font-size: 11px; display: inline-flex; align-items: center; gap: 4px;">
                            <span style="width: 8px; height: 8px; background: #22c55e; border-radius: 50%; display: inline-block;"></span> Онлайн
                        </span>
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                        <span style="padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; background: ${isBanned ? '#fee2e2' : '#dcfce7'}; color: ${isBanned ? '#b91c1c' : '#15803d'};">
                            ${isBanned ? '🚫 ЗАБАНЕНИЙ' : '✅ Дозволено'}
                        </span>
                    </td>
                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                        ${isBanned ? `
                            <button type="button" onclick="handleUnbanTarget('${s.ip}')" style="background: #27ae60; color: white; border: none; padding: 5px 12px; border-radius: 4px; font-size: 12px; font-weight: bold; cursor: pointer;">
                                ✅ Розбанити
                            </button>
                        ` : `
                            <button type="button" onclick="handleBanTarget('ip', '${s.ip}', '${s.userName || s.ip}')" style="background: #dc2626; color: white; border: none; padding: 5px 12px; border-radius: 4px; font-size: 12px; font-weight: bold; cursor: pointer;">
                                🚫 Забанити
                            </button>
                        `}
                    </td>
                </tr>
            `;
        });

        html += `
                    </tbody>
                </table>
            </div>
        `;

        if (bans.length > 0) {
            html += `
                <div style="margin-top: 14px; background: #fff1f2; border: 1px solid #fecdd3; border-radius: 8px; padding: 12px 16px;">
                    <div style="font-weight: bold; color: #9f1239; font-size: 13px; margin-bottom: 8px;">
                        🚫 Список заблокованих IP-адрес та користувачів (${bans.length}):
                    </div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        ${bans.map(b => `
                            <span style="background: #ffffff; border: 1px solid #f43f5e; border-radius: 6px; padding: 4px 10px; font-size: 12px; color: #881337; display: inline-flex; align-items: center; gap: 8px;">
                                <b>${b.targetType.toUpperCase()}:</b> ${b.targetName || b.targetValue}
                                <button type="button" onclick="handleUnbanTarget('${b.targetValue}')" title="Зняти бан" style="background: #e11d48; color: white; border: none; border-radius: 3px; padding: 2px 6px; cursor: pointer; font-size: 11px; font-weight: bold;">✕ Розбанити</button>
                            </span>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        container.innerHTML = html;
    } catch(err) {
        console.error('Помилка завантаження онлайн-сесій:', err);
        if (status) status.textContent = 'Не вдалося оновити список. Перевірте з’єднання із сервером і повторіть спробу.';
        container.textContent = 'Список онлайн-пристроїв недоступний. ' + (err.message || 'Помилка з’єднання');
    } finally {
        devOnlineRefreshInFlight = false;
        const currentButton = document.getElementById('dev-refresh-online-btn');
        if (currentButton) { currentButton.disabled = false; currentButton.textContent = '🔄 Оновити список онлайн'; }
    }
};

window.deleteManagedUser = function(userId) {
    let users = getManagedUsers();
    const target = users.find(x => Number(x.id) === Number(userId));
    users = users.filter(x => Number(x.id) !== Number(userId));
    localStorage.setItem('dev_managed_users', JSON.stringify(users));
    if (target) {
        addSecurityLog('warning', `Видалено користувача: ${target.name}`, `Роль: ${target.role}`);
    }
    renderDeveloperPanel();
};

window.clearAllSecurityLogs = function() {
    localStorage.setItem('dev_security_logs_v2', '[]');
    renderDeveloperPanel();
};

// =========================================================================
// ВІДМАЛЬОВКА ПАНЕЛІ РОЗРОБНИКА (5 ВКЛАДОК + ГРАФІКИ + БЕКАП JSON)
// =========================================================================

window.renderDeveloperPanel = function() {
    try {
        ensureDevPanelHeaderButtons();
        if (typeof window.refreshFeaturePermissions === 'function') window.refreshFeaturePermissions();

        const container = getDevPanelContainer();
        if (!container) return;

        const secCfg = getRoleSecurityConfig();
        const permMatrix = getPagePermissionsMatrix();
        const granularPerms = getGranularPermissions();
        let users = [];
        try {
            users = getManagedUsers();
            if (!Array.isArray(users)) users = [];
        } catch(e) {
            users = [];
        }
        const bannedCount = users.filter(u => u && u.status === 'banned').length;

        let logs = [];
        try {
            const rawLogs = localStorage.getItem('dev_security_logs_v2');
            if (rawLogs && rawLogs !== 'undefined' && rawLogs !== 'null') {
                const parsedLogs = JSON.parse(rawLogs);
                if (Array.isArray(parsedLogs)) logs = parsedLogs;
            }
        } catch (e) {
            logs = [];
        }

        const safeCars = (typeof carsData !== 'undefined' && Array.isArray(carsData))
            ? carsData.filter(c => c && !(typeof isItemDestroyed === 'function' && isItemDestroyed(c.note)))
            : [];
        let storageStats = { kb: '0.0', periodsCount: 1, keysCount: 0 };
        try {
            storageStats = getStorageStats();
        } catch(e) {}

    let roleTime = { user: 476, moderator: 30, admin: 355, developer: 11726 };
    try {
        const storedTime = JSON.parse(localStorage.getItem('dev_role_time_stats') || 'null');
        if (storedTime && typeof storedTime === 'object') {
            roleTime = {
                user: Number(storedTime.user) || 0,
                moderator: Number(storedTime.moderator) || 0,
                admin: Number(storedTime.admin) || 0,
                developer: Number(storedTime.developer) || 0
            };
        }
    } catch (e) {}

    const maxTimeVal = Math.max(60, roleTime.user, roleTime.moderator, roleTime.admin, roleTime.developer);
    const barHeight = (val) => Math.max(24, Math.round((val / maxTimeVal) * 190));

    const subTabBtnStyle = (tabKey) => {
        const active = currentDevSubTab === tabKey;
        return `
            background: ${active ? '#8e44ad' : '#34495e'};
            color: #ffffff;
            border: none;
            padding: 9px 16px;
            border-radius: 6px;
            font-size: 13px;
            font-weight: bold;
            cursor: pointer;
            display: inline-flex;
            align-items: center;
            gap: 6px;
            box-shadow: ${active ? '0 3px 10px rgba(142, 68, 173, 0.35)' : 'none'};
        `;
    };

    let subTabContentHtml = '';

    if (currentDevSubTab === 'dashboard') {
        subTabContentHtml = `
            <div class="dev-admin-stats" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 20px;">
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                    <div style="font-size: 13px; color: #64748b; font-weight: bold; margin-bottom: 8px;">Активні сесії / Профілі</div>
                    <div style="font-size: 28px; font-weight: 800; color: #27ae60;">${users.length}</div>
                </div>
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                    <div style="font-size: 13px; color: #64748b; font-weight: bold; margin-bottom: 8px;">Заблоковані (Юзери / IP)</div>
                    <div style="font-size: 28px; font-weight: 800; color: #e74c3c;">${bannedCount}</div>
                </div>
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                    <div style="font-size: 13px; color: #64748b; font-weight: bold; margin-bottom: 8px;">Автомобілів у базі</div>
                    <div style="font-size: 28px; font-weight: 800; color: #2980b9;">${safeCars.length}</div>
                </div>
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; text-align: center; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                    <div style="font-size: 13px; color: #64748b; font-weight: bold; margin-bottom: 8px;">Періодів / Пам'ять</div>
                    <div style="font-size: 22px; font-weight: 800; color: #8e44ad;">${storageStats.periodsCount} пер. (${storageStats.kb} КБ)</div>
                </div>
            </div>

            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 18px;">
                    <div style="font-size: 15px; font-weight: bold; color: #2c3e50;">📈 Аналітика завантаженості та часу роботи ролей у системі</div>
                    <button onclick="resetRoleTimeStats()" style="background: #ecf0f1; color: #2c3e50; border: 1px solid #bdc3c7; padding: 5px 12px; border-radius: 5px; font-size: 12px; cursor: pointer; font-weight: bold;">Скинути час</button>
                </div>

                <div style="display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; align-items: end; height: 235px; padding: 20px 16px 0 16px; border-left: 2px solid #2c3e50; border-bottom: 2px solid #2c3e50;">
                    <div style="display: flex; flex-direction: column; align-items: center;">
                        <div style="font-size: 11px; font-weight: bold; color: #2980b9; margin-bottom: 5px;">${formatRoleDuration(roleTime.user)}</div>
                        <div style="width: 100%; height: ${barHeight(roleTime.user)}px; background: #3498db; border-radius: 6px 6px 0 0; display: flex; align-items: flex-start; justify-content: center; padding-top: 6px; color: #fff; font-weight: bold; font-size: 12px;">Юзери</div>
                    </div>
                    <div style="display: flex; flex-direction: column; align-items: center;">
                        <div style="font-size: 11px; font-weight: bold; color: #27ae60; margin-bottom: 5px;">${formatRoleDuration(roleTime.moderator)}</div>
                        <div style="width: 100%; height: ${barHeight(roleTime.moderator)}px; background: #2ecc71; border-radius: 6px 6px 0 0; display: flex; align-items: flex-start; justify-content: center; padding-top: 6px; color: #fff; font-weight: bold; font-size: 12px;">Модератори</div>
                    </div>
                    <div style="display: flex; flex-direction: column; align-items: center;">
                        <div style="font-size: 11px; font-weight: bold; color: #c0392b; margin-bottom: 5px;">${formatRoleDuration(roleTime.admin)}</div>
                        <div style="width: 100%; height: ${barHeight(roleTime.admin)}px; background: #e74c3c; border-radius: 6px 6px 0 0; display: flex; align-items: flex-start; justify-content: center; padding-top: 6px; color: #fff; font-weight: bold; font-size: 12px;">Адміни</div>
                    </div>
                    <div style="display: flex; flex-direction: column; align-items: center;">
                        <div style="font-size: 11px; font-weight: bold; color: #8e44ad; margin-bottom: 5px;">${formatRoleDuration(roleTime.developer)}</div>
                        <div style="width: 100%; height: ${barHeight(roleTime.developer)}px; background: #9b59b6; border-radius: 6px 6px 0 0; display: flex; align-items: flex-start; justify-content: center; padding-top: 6px; color: #fff; font-weight: bold; font-size: 12px;">Розробник</div>
                    </div>
                </div>
                <div style="text-align: center; font-size: 12px; color: #7f8c8d; margin-top: 8px;">Розподіл активності ролей у системі обліку</div>
            </div>
        `;
    } else if (currentDevSubTab === 'permissions') {
        const filterBtnStyle = (roleKey) => {
            const active = currentDevPermRoleFilter === roleKey;
            return `padding: 8px 14px; border-radius: 6px; font-size: 12px; font-weight: bold; cursor: pointer; border: 1px solid ${active ? '#8e44ad' : '#cbd5e1'}; background: ${active ? '#8e44ad' : '#ffffff'}; color: ${active ? '#ffffff' : '#334155'}; transition: all 0.2s; display: inline-flex; align-items: center; gap: 6px;`;
        };

        const activeRoles = (currentDevPermRoleFilter === 'all')
            ? ['admin', 'moderator', 'user']
            : [currentDevPermRoleFilter];

        const roleColor = {
            admin: '#e74c3c',
            moderator: '#16a085',
            user: '#2980b9'
        };

        const roleBg = {
            admin: '#fef2f2',
            moderator: '#f0fdf4',
            user: '#f0f9ff'
        };

        const granularGroups = [
            {
                title: "🚗 База автомобілів (Реєстр)",
                keys: ['base_add_car', 'base_delete_car', 'base_report_col', 'base_transfer_btn', 'user_callsign']
            },
            {
                title: "📋 Картка автомобіля та Маршрути",
                keys: ['card_save_btn', 'card_routes_edit', 'card_clear_btn']
            },
            {
                title: "📑 Детальна картка (ТТХ та Документи авто)",
                keys: ['car_details_edit', 'car_details_docs']
            },
            {
                title: "📊 Звіт (10 днів)",
                keys: ['report_edit_cells', 'report_save_btn']
            },
            {
                title: "⚡ Облік обладнання та Мотогодини",
                keys: ['eq_add_item', 'eq_edit_hours', 'eq_report_edit']
            },
            {
                title: "💥 Знищена техніка",
                keys: ['destroyed_restore']
            },
            {
                title: "📄 Документи та Конструктор А4",
                keys: ['docs_create_a4', 'docs_upload_file']
            },
            {
                title: "✉️ Системна пошта",
                keys: ['mail_send_new']
            }
        ];

        const groupedFeatures = new Set(granularGroups.flatMap(group => group.keys));
        const newFeatures = Object.keys(granularPerms).filter(key => !groupedFeatures.has(key));
        const featureGroupIndex = {base: 0, card: 1, car_details: 2, report: 3, equipment: 4, destroyed: 5, documents: 6, mail: 7};
        newFeatures.forEach(key => {
            const index = featureGroupIndex[granularPerms[key].group] ?? 0;
            granularGroups[index].keys.push(key);
        });

        subTabContentHtml = `
            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 22px; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                <!-- Заголовок та опис -->
                <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; margin-bottom: 18px; flex-wrap: wrap;">
                    <div>
                        <h3 style="margin: 0 0 6px 0; color: #2c3e50; font-size: 18px; display: flex; align-items: center; gap: 8px;">
                            🛡️ Матриця прав та контроль доступу для ролей
                            <span style="font-size: 11px; padding: 3px 8px; border-radius: 12px; background: #ede9fe; color: #6d28d9; font-weight: bold;">Тільки для Розробника</span>
                        </h3>
                        <p style="margin: 0; font-size: 13px; color: #64748b; max-width: 820px; line-height: 1.5;">
                            Керуйте можливістю <b>заходити на сторінки</b>, <b>переглядати дані</b> та <b>редагувати вміст</b> для кожного кабінету (<b>Адмін</b>, <b>Модератор</b>, <b>Юзер</b>), а також вмикайте або вимикайте детальні кнопки і функції.
                        </p>
                    </div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        <button type="button" onclick="saveAllPermissionsNow()" style="background: #27ae60; color: #fff; border: none; padding: 9px 16px; border-radius: 6px; font-size: 13px; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; box-shadow: 0 2px 6px rgba(39, 174, 96, 0.25);">
                            💾 Зафіксувати всі права
                        </button>
                        <button type="button" onclick="applyRolePreset('reset_all')" style="background: #f1f5f9; color: #475569; border: 1px solid #cbd5e1; padding: 9px 14px; border-radius: 6px; font-size: 12px; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; gap: 6px;">
                            🔄 Скинути до заводських
                        </button>
                    </div>
                </div>

                <!-- Панель швидких пресетів -->
                <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px;">
                    <div style="font-size: 12px; font-weight: bold; color: #475569; margin-bottom: 8px; display: flex; align-items: center; gap: 6px;">
                        ⚡ Швидкі готові пресети прав для кабінетів:
                    </div>
                    <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                        <button type="button" onclick="applyRolePreset('admin_full')" style="background: #fee2e2; color: #991b1b; border: 1px solid #fca5a5; padding: 6px 12px; border-radius: 5px; font-size: 11px; font-weight: bold; cursor: pointer;">
                            🔴 Адмін: Повний доступ
                        </button>
                        <button type="button" onclick="applyRolePreset('moderator_default')" style="background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; padding: 6px 12px; border-radius: 5px; font-size: 11px; font-weight: bold; cursor: pointer;">
                            🟢 Модератор: Стандартні права
                        </button>
                        <button type="button" onclick="applyRolePreset('moderator_view_all')" style="background: #e6fffa; color: #234e52; border: 1px solid #81e6d9; padding: 6px 12px; border-radius: 5px; font-size: 11px; font-weight: bold; cursor: pointer;">
                            🟢 Модератор: Перегляд усього
                        </button>
                        <button type="button" onclick="applyRolePreset('user_default')" style="background: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; padding: 6px 12px; border-radius: 5px; font-size: 11px; font-weight: bold; cursor: pointer;">
                            🔵 Юзер: Стандартні права
                        </button>
                        <button type="button" onclick="applyRolePreset('user_view_all')" style="background: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; padding: 6px 12px; border-radius: 5px; font-size: 11px; font-weight: bold; cursor: pointer;">
                            🔵 Юзер: Перегляд усього
                        </button>
                        <button type="button" onclick="applyRolePreset('user_block_all')" style="background: #fef2f2; color: #b91c1c; border: 1px solid #fecaca; padding: 6px 12px; border-radius: 5px; font-size: 11px; font-weight: bold; cursor: pointer;">
                            ⛔ Юзер: Заблокувати все
                        </button>
                    </div>
                </div>

                <!-- Фільтр перегляду за ролями -->
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 10px;">
                    <div style="display: flex; gap: 8px; align-items: center;">
                        <span style="font-size: 12px; font-weight: bold; color: #64748b;">Фільтр ролей:</span>
                        <button type="button" onclick="switchDevPermissionsFilter('all')" style="${filterBtnStyle('all')}">
                            📊 Всі ролі (Адмін + Модер + Юзер)
                        </button>
                        <button type="button" onclick="switchDevPermissionsFilter('admin')" style="${filterBtnStyle('admin')}">
                            🔴 Тільки Адмін
                        </button>
                        <button type="button" onclick="switchDevPermissionsFilter('moderator')" style="${filterBtnStyle('moderator')}">
                            🟢 Тільки Модератор
                        </button>
                        <button type="button" onclick="switchDevPermissionsFilter('user')" style="${filterBtnStyle('user')}">
                            🔵 Тільки Юзер
                        </button>
                    </div>
                    <div style="font-size: 12px; color: #64748b;">
                        Всі перемикачі зберігаються <b>миттєво</b> в системі
                    </div>
                </div>

                <!-- ТАБЛИЦЯ 1: МАТРИЦЯ ДОСТУПУ ДО РОЗДІЛІВ ТА СТОРІНОК -->
                <div style="margin-bottom: 26px; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;">
                    <div style="background: #334155; color: #fff; padding: 10px 16px; font-weight: bold; font-size: 14px; display: flex; justify-content: space-between; align-items: center;">
                        <span>📋 1. Доступ до розділів (Вхід, Перегляд, Редагування)</span>
                        <span style="font-size: 11px; opacity: 0.85;">Всього розділів: ${Object.keys(permMatrix).length}</span>
                    </div>
                    <div style="overflow-x: auto;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <thead>
                                <tr style="background: #f1f5f9; color: #334155;">
                                    <th style="padding: 10px 14px; border: 1px solid #cbd5e1; text-align: left; min-width: 260px;">Розділ / Сторінка</th>
                                    ${activeRoles.map(r => `
                                        <th style="padding: 10px 12px; border: 1px solid #cbd5e1; text-align: center; min-width: 210px; background: ${roleBg[r]}; color: ${roleColor[r]};">
                                            <b>${getRoleDisplayName(r)}</b>
                                        </th>
                                    `).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                ${Object.keys(permMatrix).map((modKey, idx) => {
                                    const mod = permMatrix[modKey];
                                    const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
                                    return `
                                        <tr style="background: ${rowBg};">
                                            <td style="padding: 10px 14px; border: 1px solid #cbd5e1; vertical-align: middle;">
                                                <div style="display: flex; align-items: flex-start; gap: 10px;">
                                                    <span style="font-size: 20px; line-height: 1;">${mod.icon || '📄'}</span>
                                                    <div>
                                                        <div style="font-weight: bold; color: #1e293b; font-size: 13px;">${mod.name || modKey}</div>
                                                        <div style="font-size: 11px; color: #64748b; margin-top: 2px;">${mod.desc || ''}</div>
                                                    </div>
                                                </div>
                                            </td>
                                            ${activeRoles.map(r => {
                                                const rPerm = mod[r] || { access: false, view: false, edit: false };
                                                return `
                                                    <td style="padding: 8px 12px; border: 1px solid #cbd5e1; vertical-align: middle; background: ${rPerm.access ? roleBg[r] : '#ffffff'};">
                                                        <div style="display: flex; flex-direction: column; gap: 5px;">
                                                            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 12px; color: ${rPerm.access ? '#166534' : '#64748b'}; font-weight: ${rPerm.access ? 'bold' : 'normal'};">
                                                                <input type="checkbox" ${rPerm.access ? 'checked' : ''} onchange="updateRolePermissionCheckbox('${modKey}', '${r}', 'access', this.checked)" style="width: 15px; height: 15px; accent-color: #27ae60; cursor: pointer;">
                                                                <span>🚪 Заходити (Вхід)</span>
                                                            </label>
                                                            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 12px; color: ${rPerm.view ? '#1e40af' : '#64748b'}; font-weight: ${rPerm.view ? 'bold' : 'normal'};">
                                                                <input type="checkbox" ${rPerm.view ? 'checked' : ''} onchange="updateRolePermissionCheckbox('${modKey}', '${r}', 'view', this.checked)" style="width: 15px; height: 15px; accent-color: #2980b9; cursor: pointer;">
                                                                <span>👁️ Перегляд даних</span>
                                                            </label>
                                                            <label style="display: flex; align-items: center; gap: 6px; cursor: pointer; font-size: 12px; color: ${rPerm.edit ? '#c2410c' : '#64748b'}; font-weight: ${rPerm.edit ? 'bold' : 'normal'};">
                                                                <input type="checkbox" ${rPerm.edit ? 'checked' : ''} onchange="updateRolePermissionCheckbox('${modKey}', '${r}', 'edit', this.checked)" style="width: 15px; height: 15px; accent-color: #e67e22; cursor: pointer;">
                                                                <span>✏️ Редагувати вміст</span>
                                                            </label>
                                                        </div>
                                                    </td>
                                                `;
                                            }).join('')}
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>

                <!-- ТАБЛИЦЯ 2: ДЕТАЛЬНІ ФУНКЦІЇ ТА КНОПКИ -->
                <div style="border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden;">
                    <div style="background: #334155; color: #fff; padding: 10px 16px; font-weight: bold; font-size: 14px; display: flex; justify-content: space-between; align-items: center;">
                        <span>⚙️ 2. Дозволи для окремих функцій, дій та кнопок</span>
                        <span style="font-size: 11px; opacity: 0.85;">Всього функцій: ${Object.keys(granularPerms).length}</span>
                    </div>
                    <div style="overflow-x: auto;">
                        <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                            <thead>
                                <tr style="background: #f1f5f9; color: #334155;">
                                    <th style="padding: 10px 14px; border: 1px solid #cbd5e1; text-align: left; min-width: 320px;">Функція / Дія / Кнопка</th>
                                    ${activeRoles.map(r => `
                                        <th style="padding: 10px 12px; border: 1px solid #cbd5e1; text-align: center; min-width: 150px; background: ${roleBg[r]}; color: ${roleColor[r]};">
                                            <b>${getRoleDisplayName(r)}</b>
                                        </th>
                                    `).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                ${granularGroups.map(grp => `
                                    <tr style="background: #e2e8f0; font-weight: bold; color: #1e293b;">
                                        <td colspan="${activeRoles.length + 1}" style="padding: 8px 14px; border: 1px solid #cbd5e1; font-size: 12px; letter-spacing: 0.5px;">
                                            ${grp.title}
                                        </td>
                                    </tr>
                                    ${grp.keys.map((featKey, fIdx) => {
                                        const feat = granularPerms[featKey] || { name: featKey, admin: false, moderator: false, user: false };
                                        const rowBg = fIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
                                        return `
                                            <tr style="background: ${rowBg};">
                                                <td style="padding: 9px 14px; border: 1px solid #cbd5e1; vertical-align: middle;">
                                                    <span style="font-weight: 600; color: #334155;">${String(feat.name || featKey).replace(/[&<>"']/g, ch => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[ch]))}</span>
                                                </td>
                                                ${activeRoles.map(r => {
                                                    const isChecked = !!feat[r];
                                                    return `
                                                        <td style="padding: 8px 12px; border: 1px solid #cbd5e1; text-align: center; vertical-align: middle; background: ${isChecked ? roleBg[r] : '#ffffff'};">
                                                            <label style="display: inline-flex; align-items: center; justify-content: center; gap: 6px; cursor: pointer; font-size: 12px; color: ${isChecked ? roleColor[r] : '#94a3b8'}; font-weight: ${isChecked ? 'bold' : 'normal'};">
                                                                <input type="checkbox" ${isChecked ? 'checked' : ''} onchange="updateGranularPermissionCheckbox('${featKey}', '${r}', this.checked)" style="width: 16px; height: 16px; accent-color: ${roleColor[r]}; cursor: pointer;">
                                                                <span>${isChecked ? '✅ Дозволено' : '⛔ Вимкнено'}</span>
                                                            </label>
                                                        </td>
                                                    `;
                                                }).join('')}
                                            </tr>
                                        `;
                                    }).join('')}
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        `;
    } else if (currentDevSubTab === 'passwords') {
        subTabContentHtml = `
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 20px;">
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px;">
                    <h3 style="margin: 0 0 14px 0; color: #2c3e50; font-size: 16px;">🔑 Системні паролі кабінетів</h3>
                    <p>Паролі ролей і персональні PIN налаштовуються на сервері Render.</p>
                    <form id="personal-cabinet-settings" onsubmit="savePersonalCabinetSettings(event)" style="display:grid;gap:10px;margin-top:16px;max-width:360px">
                        <strong>Особисті кабінети</strong>
                        <small>Паролі для перегляду зберігаються лише в цьому браузері.</small>
                        <div id="personal-cabinet-list" style="display:grid;gap:8px"></div>
                        <fieldset hidden disabled style="border:0;padding:0;margin:0">
                            <label style="display:block;margin-bottom:8px">Кабінет <select name="id" onchange="selectPersonalCabinetSettings(this.form)"></select></label>
                            <label style="display:block;margin-bottom:8px">Логін <input name="login" maxlength="64" required></label>
                            <label style="display:block;margin-bottom:8px">Новий пароль <input name="password" type="password" maxlength="256" autocomplete="new-password"></label>
                            <label style="display:block;margin-bottom:8px"><input type="checkbox" name="allowReveal"> Запам’ятати пароль для перегляду</label>
                            <button type="submit" class="action-btn">Зберегти кабінет</button>
                        </fieldset>
                        <div role="status"></div>
                    </form>
                </div>

                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px;">
                    <h3 style="margin: 0 0 14px 0; color: #2c3e50; font-size: 16px;">🛡️ Блокування доступу та права ролей</h3>
                    <div style="display: flex; flex-direction: column; gap: 14px; font-size: 14px; color: #2c3e50;">
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" ${secCfg.lockModerator ? 'checked' : ''} onchange="toggleDevSecurityFlag('lockModerator', this.checked)" style="width: 18px; height: 18px;">
                            <span>⛔ Тимчасово заблокувати вхід у кабінет <b>Модератора</b></span>
                        </label>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" ${secCfg.lockAdmin ? 'checked' : ''} onchange="toggleDevSecurityFlag('lockAdmin', this.checked)" style="width: 18px; height: 18px;">
                            <span>⛔ Тимчасово заблокувати вхід у кабінет <b>Адміна</b></span>
                        </label>
                        <label style="display: flex; align-items: center; gap: 10px; cursor: pointer;">
                            <input type="checkbox" ${secCfg.moderatorCanEditReport ? 'checked' : ''} onchange="toggleDevSecurityFlag('moderatorCanEditReport', this.checked)" style="width: 18px; height: 18px;">
                            <span>✏️ Дозволити <b>Модератору</b> редагувати таблицю «Звіт (10 днів)»</span>
                        </label>
                    </div>
                </div>
            </div>
        `;
    } else if (currentDevSubTab === 'users') {
        setTimeout(() => {
            if (typeof refreshDevOnlineUsersTable === 'function') refreshDevOnlineUsersTable();
        }, 50);

        subTabContentHtml = `
            <!-- БЛОК 1: ХТО ЗАРАЗ НА САЙТІ (ОНЛАЙН СЕСІЇ ТА БАНИ) -->
            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 6px rgba(0,0,0,0.03);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px; flex-wrap: wrap; gap: 10px;">
                    <div>
                        <h3 style="margin: 0; color: #1e293b; font-size: 16px; font-weight: bold; display: flex; align-items: center; gap: 8px;">
                            🟢 Хто зараз на сайті (Онлайн-сесії в реальному часі)
                        </h3>
                        <div style="font-size: 12px; color: #64748b; margin-top: 3px;">
                            Повний моніторинг активних підключень, їхніх IP-адрес, статусу ролей, ПІБ або позивного та миттєве блокування порушників
                        </div>
                    </div>
                    <button type="button" id="dev-refresh-online-btn" onclick="window.refreshDevOnlineUsersTable()" style="background: #2563eb; color: white; border: none; padding: 7px 14px; border-radius: 6px; font-size: 12px; font-weight: bold; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                        🔄 Оновити список онлайн
                    </button>
                </div>

                <div id="dev-online-status" role="status" aria-live="polite" style="font-size: 12px; color: #64748b; margin-bottom: 8px;"></div>
                <div id="dev-online-users-table-container">
                    <div style="padding: 16px; text-align: center; color: #64748b; font-style: italic;">Завантаження списку активних користувачів...</div>
                </div>

                <div style="margin-top: 16px; padding: 12px 14px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; display: flex; gap: 10px; align-items: center; flex-wrap: wrap;">
                    <span style="font-size: 12px; font-weight: bold; color: #334155;">Швидкий бан:</span>
                    <select id="dev-custom-ban-type" style="padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12px; background: white; cursor: pointer;">
                        <option value="ip">За IP-адресою</option>
                        <option value="user">За ПІБ / Позивним</option>
                    </select>
                    <input type="text" id="dev-custom-ban-val" placeholder="Введіть IP-адресу або позивний..." style="flex: 1; min-width: 180px; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12px;">
                    <input type="text" id="dev-custom-ban-reason" placeholder="Причина бану..." value="Вас забанив розробник зверніться до нього" style="flex: 1.2; min-width: 220px; padding: 7px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12px;">
                    <button type="button" onclick="handleCustomBanSubmit()" style="background: #dc2626; color: white; border: none; padding: 7px 16px; border-radius: 6px; font-size: 12px; font-weight: bold; cursor: pointer; display: flex; align-items: center; gap: 6px;">
                        🚫 Заблокувати
                    </button>
                </div>
            </div>

            <!-- БЛОК 2: УПРАВЛІННЯ КОРИСТУВАЧАМИ ТА PIN-ПАРОЛЯМИ -->
            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px;">
                <h3 style="margin: 0 0 14px 0; color: #2c3e50; font-size: 16px;">👥 Управління користувачами та персональними PIN-паролями</h3>
                <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; background: #f8fafc; padding: 12px; border-radius: 8px; border: 1px solid #cbd5e1;">
                    <input type="text" id="dev-new-user-name" placeholder="ПІБ або Позивний..." style="flex: 1; min-width: 180px; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px;">
                    <input type="text" id="dev-new-user-sub" placeholder="Підрозділ (напр. РМТЗ)..." style="width: 180px; padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px;">
                    <select id="dev-new-user-role" style="padding: 8px 10px; border: 1px solid #cbd5e1; border-radius: 6px;">
                        <option value="user">Юзер</option>
                        <option value="moderator">Модератор</option>
                        <option value="admin">Адмін</option>
                    </select>
                    <button type="button" onclick="addNewManagedUser()" style="background: #27ae60; color: #fff; border: none; padding: 8px 16px; border-radius: 6px; font-weight: bold; cursor: pointer;">+ Додати</button>
                </div>

                <div style="overflow-x: auto;">
                    <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
                        <thead>
                            <tr style="background: #34495e; color: #fff;">
                                <th style="padding: 10px; border: 1px solid #cbd5e1;">ID</th>
                                <th style="padding: 10px; border: 1px solid #cbd5e1; text-align: left;">Користувач</th>
                                <th style="padding: 10px; border: 1px solid #cbd5e1;">Підрозділ</th>
                                <th style="padding: 10px; border: 1px solid #cbd5e1;">Роль</th>
                                <th style="padding: 10px; border: 1px solid #cbd5e1;">PIN / Пароль</th>
                                <th style="padding: 10px; border: 1px solid #cbd5e1;">Статус</th>
                                <th style="padding: 10px; border: 1px solid #cbd5e1;">Дії</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${users.map(u => `
                                <tr style="background: ${u.status === 'banned' ? '#fff5f5' : '#fff'};">
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">${u.id}</td>
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; font-weight: bold; text-align: left;">${u.name}</td>
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">${u.subdivision || '—'}</td>
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">${getRoleDisplayName(u.role)}</td>
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                                        На сервері
                                    </td>
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                                        <span style="padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: bold; background: ${u.status === 'banned' ? '#fee2e2' : '#dcfce7'}; color: ${u.status === 'banned' ? '#b91c1c' : '#15803d'};">
                                            ${u.status === 'banned' ? '🚫 Заблокований' : '✅ Активний'}
                                        </span>
                                    </td>
                                    <td style="padding: 8px 10px; border: 1px solid #cbd5e1; text-align: center;">
                                        <button type="button" onclick="toggleBanManagedUser(${u.id})" style="background: ${u.status === 'banned' ? '#27ae60' : '#e67e22'}; color: #fff; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: bold; margin-right: 4px;">
                                            ${u.status === 'banned' ? 'Розблокувати' : 'Бан'}
                                        </button>
                                        <button type="button" onclick="deleteManagedUser(${u.id})" style="background: #e74c3c; color: #fff; border: none; padding: 5px 10px; border-radius: 4px; cursor: pointer; font-size: 12px; font-weight: bold;">🗑️</button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    } else if (currentDevSubTab === 'logs') {
        subTabContentHtml = `
            <section style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin-bottom: 16px;">
                <h3 style="margin-top: 0;">Збережені зміни на сайті</h3>
                <div id="dev-shared-activity" style="max-height: 320px; overflow-y: auto;"></div>
            </section>
            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 14px;">
                    <h3 style="margin: 0; color: #2c3e50; font-size: 16px;">⚠️ Журнал подій безпеки та імпорту/експорту (${logs.length})</h3>
                    <button type="button" onclick="clearAllSecurityLogs()" style="background: #e74c3c; color: #fff; border: none; padding: 7px 14px; border-radius: 6px; font-size: 12px; font-weight: bold; cursor: pointer;">🗑️ Очистити логи</button>
                </div>
                <div style="max-height: 420px; overflow-y: auto; display: flex; flex-direction: column; gap: 8px;">
                    ${logs.length === 0 ? `<div style="padding: 20px; text-align: center; color: #7f8c8d;">Журнал подій порожній.</div>` : logs.map(l => `
                        <div style="padding: 10px 14px; border-radius: 6px; border-left: 4px solid ${l.type === 'danger' ? '#e74c3c' : (l.type === 'warning' ? '#f39c12' : (l.type === 'success' ? '#27ae60' : '#3498db'))}; background: #f8fafc; display: flex; justify-content: space-between; align-items: center; gap: 10px;">
                            <div>
                                <div style="font-weight: bold; font-size: 13px; color: #2c3e50;">${l.title}</div>
                                <div style="font-size: 12px; color: #64748b;">${l.details || ''}</div>
                            </div>
                            <div style="font-size: 11px; color: #94a3b8; white-space: nowrap;">${l.time || ''}</div>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    } else if (currentDevSubTab === 'notes') {
        subTabContentHtml = '<div id="dev-notes-content"></div>';
    } else if (currentDevSubTab === 'transfer') {
        subTabContentHtml = `
            <section style="background:#fff; border:1px solid #e2e8f0; border-radius:10px; padding:20px;">
                <h3 style="margin-top:0;">Передача даних на GitHub</h3>
                <p>Враховано обсяг підтверджених записів спільної бази на GitHub. Розміри повних знімків для порівняння обчислюються без повторної передачі. Повний трафік Render тут не враховано.</p>
                <label>Період <select id="dev-transfer-period" onchange="window.renderDevTransferStats(this.value)">
                    ${[1, 2, 5, 7, 15, 30, 60, 90].map(days => `<option value="${days}">${days} дн.</option>`).join('')}
                </select></label>
                <button type="button" class="action-btn" onclick="window.refreshDevTransferStats()">Оновити</button>
                <div id="dev-transfer-stats" aria-live="polite"></div>
            </section>`;
    } else if (currentDevSubTab === 'database') {
        subTabContentHtml = `
            <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 22px;">
                <h3 style="margin: 0 0 10px 0; color: #2c3e50; font-size: 17px;">💾 Резервне копіювання (Експорт та Імпорт файлів JSON)</h3>
                <p style="margin: 0 0 18px 0; font-size: 13px; color: #64748b;">
                    Ви можете зберегти всю базу даних (автомобілі, маршрути за всі періоди, звіти, генератори, шаблони та документи А4) у файл <b>.json</b> або завантажити збережені файли <b>.json</b> назад у систему.
                </p>
                <div style="display: flex; gap: 14px; flex-wrap: wrap; align-items: center; padding: 18px; background: #f8fafc; border: 1px dashed #94a3b8; border-radius: 10px;">
                    <button type="button" onclick="exportFullDatabaseBackup()" style="background: #27ae60; color: #fff; border: none; padding: 12px 20px; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; gap: 8px;">
                        📥 Скачати Повний Бекап Бази (.JSON)
                    </button>
                    <button type="button" onclick="triggerImportBackupFile()" style="background: #e67e22; color: #fff; border: none; padding: 12px 20px; border-radius: 8px; font-size: 14px; font-weight: bold; cursor: pointer; display: inline-flex; align-items: center; gap: 8px;">
                        📤 Імпортувати Бекап із файлу (.JSON)
                    </button>
                    <span style="font-size: 12px; color: #475569;">
                        Розділів у пам'яті: <b>${storageStats.keysCount}</b> | Загальний обсяг: <b>${storageStats.kb} КБ</b>
                    </span>
                </div>
            </div>
        `;
    }

    container.innerHTML = `
        <div class="dev-admin-workspace"><nav class="dev-admin-navigation" aria-label="Розділи панелі керування" style="display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 18px;">
            <div class="dev-admin-brand">ПММ<small>Панель керування<br>Єдині дані в обох виглядах</small></div>
            <button type="button" data-active="${currentDevSubTab==='dashboard'}" onclick="switchDevSubTab('dashboard')" style="${subTabBtnStyle('dashboard')}">
                📊 Статистика та графіки
            </button>
            <button type="button" data-active="${currentDevSubTab==='permissions'}" onclick="switchDevSubTab('permissions')" style="${subTabBtnStyle('permissions')}">
                🛡️ Матриця прав та Доступ (Адмін / Модер / Юзер)
            </button>
            <button type="button" data-active="${currentDevSubTab==='passwords'}" onclick="switchDevSubTab('passwords')" style="${subTabBtnStyle('passwords')}">
                🔑 Паролі кабінетів
            </button>
            <button type="button" data-active="${currentDevSubTab==='users'}" onclick="switchDevSubTab('users')" style="${subTabBtnStyle('users')}">
                👥 Користувачі та Бани (${users.length} / 🚫 ${bannedCount})
            </button>
            <button type="button" data-active="${currentDevSubTab==='logs'}" onclick="switchDevSubTab('logs')" style="${subTabBtnStyle('logs')}">
                ⚠️ Попередження і Логи (${logs.length})
            </button>
            <button type="button" data-active="${currentDevSubTab==='database'}" onclick="switchDevSubTab('database')" style="${subTabBtnStyle('database')}">
                💾 База даних та Бекап
            </button>
            <button type="button" data-active="${currentDevSubTab==='transfer'}" onclick="switchDevSubTab('transfer')" style="${subTabBtnStyle('transfer')}">
                📈 Передача даних
            </button>
            <button type="button" data-active="${currentDevSubTab==='notes'}" onclick="switchDevSubTab('notes')" style="${subTabBtnStyle('notes')}">
                Нотатки
            </button>
        </nav><div class="dev-admin-content">
        ${subTabContentHtml}</div></div>
    `;
    const cabinetSettings = container.querySelector?.("#personal-cabinet-settings");
    if (cabinetSettings) window.loadPersonalCabinetSettings?.(cabinetSettings);
    if (currentDevSubTab === 'logs') window.renderPmmSharedActivity();
    if (currentDevSubTab === 'notes') window.renderDeveloperNotes();
    if (currentDevSubTab === 'transfer') {
        window.renderDevTransferStats();
        if (!devTransferStats && !devTransferRequest) window.refreshDevTransferStats();
    }
    } catch (err) {
        console.error('Помилка відмальовки панелі розробника:', err);
        const container = getDevPanelContainer();
        if (container) {
            container.innerHTML = `
                <div style="background: #fff; padding: 20px; border-radius: 8px; border: 1px solid #e74c3c; color: #c0392b;">
                    <h4>⚠️ Помилка завантаження Панелі розробника</h4>
                    <p style="font-size: 13px;">${err && err.message ? err.message : String(err)}</p>
                    <button onclick="refreshDevPanelData()" class="action-btn" style="background:#2980b9; margin-top:10px;">🔄 Спробувати оновити</button>
                </div>
            `;
        }
    }
};

let devTransferStats;
let devTransferRequest;
let devTransferPeriod = 1;

window.refreshDevTransferStats = function () {
    if (devTransferRequest) return devTransferRequest;
    const base = String(window.APP_SERVER_URL || 'https://pmm-server.onrender.com').replace(/\/+$/, '');
    devTransferRequest = fetch(base + '/api/storage-transfer', {cache: 'no-store', signal: AbortSignal.timeout(20000)})
        .then(response => {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        })
        .then(data => { devTransferStats = data; })
        .catch(() => { devTransferStats = {error: true}; })
        .finally(() => {
            devTransferRequest = null;
            window.renderDevTransferStats();
        });
    window.renderDevTransferStats();
    return devTransferRequest;
};

window.renderDevTransferStats = function (period) {
    const target = document.getElementById('dev-transfer-stats');
    const select = document.getElementById('dev-transfer-period');
    if (!target || !select) return;
    if (period !== undefined) devTransferPeriod = Number(period);
    select.value = String(devTransferPeriod);
    if (!devTransferStats || devTransferRequest) { target.textContent = 'Завантаження статистики…'; return; }
    if (devTransferStats.error || devTransferStats.ok !== true) {
        target.textContent = 'Статистика недоступна. Спробуйте оновити.';
        return;
    }
    if (devTransferStats.storage !== 'github' || !devTransferStats.compression) {
        target.textContent = 'Облік стислих передач на цьому сервері вимкнено.';
        return;
    }
    const today = Date.parse(devTransferStats.today + 'T00:00:00Z');
    if (!Number.isFinite(today)) { target.textContent = 'Сервер не повернув дату статистики.'; return; }
    const cutoff = new Date(today - (devTransferPeriod - 1) * 86400000).toISOString().slice(0, 10);
    const entries = Object.entries(devTransferStats.days || {}).filter(([date]) =>
        date >= cutoff && date <= devTransferStats.today).sort(([a], [b]) => b.localeCompare(a));
    const mb = bytes => (bytes / 1000000).toLocaleString('uk-UA', {maximumFractionDigits: 3}) + ' МБ';
    const totals = entries.reduce((sum, [, day]) => ({
        sentBytes: sum.sentBytes + day.sentBytes, plainBytes: sum.plainBytes + day.plainBytes,
        gzipBytes: sum.gzipBytes + (day.gzipBytes ?? day.sentBytes),
        saves: sum.saves + day.saves, deltaSaves: sum.deltaSaves + (day.deltaSaves ?? 0)
    }), {sentBytes: 0, plainBytes: 0, gzipBytes: 0, saves: 0, deltaSaves: 0});
    const mode = devTransferStats.mode === 'delta' ? 'Лише зміни' : 'Повний стислий знімок';
    const summary = document.createElement('p');
    summary.textContent = entries.length
        ? `Режим «${mode}» · Передано ${mb(totals.sentBytes)} · Повний стислий знімок ≈ ${mb(totals.gzipBytes)} · Повний без стискання ≈ ${mb(totals.plainBytes)} · Записів лише змін ${totals.deltaSaves} із ${totals.saves}`
        : `Режим «${mode}». За цей період ще немає підтверджених записів.`;
    target.replaceChildren(summary);
    if (!entries.length) return;
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const title of ['Дата (Київ)', 'Передано', 'Повний зі стисканням ≈', 'Повний без стискання ≈', 'Лише зміни / Усі записи']) {
        const cell = document.createElement('th');
        cell.textContent = title;
        header.appendChild(cell);
    }
    const rows = table.createTBody();
    for (const [date, day] of entries) {
        const row = rows.insertRow();
        for (const value of [date, mb(day.sentBytes), mb(day.gzipBytes ?? day.sentBytes), mb(day.plainBytes),
            `${day.deltaSaves ?? 0} / ${day.saves}`]) row.insertCell().textContent = value;
    }
    target.appendChild(table);
};

window.renderPmmSharedActivity = function () {
    const container = document.getElementById('dev-shared-activity');
    if (!container) return;
    const events = window.pmmSharedActivity || [];
    const lastRevision = String(events.at(-1)?.rev || 0);
    if (container.dataset.revision === lastRevision) return;
    container.dataset.revision = lastRevision;
    container.replaceChildren();
    if (!events.length) {
        container.textContent = 'Підтверджених змін у журналі поки немає.';
        return;
    }
    const roles = {developer: 'Розробник', admin: 'Адмін', moderator: 'Модератор', user: 'Юзер'};
    const list = document.createElement('ul');
    for (const event of events.slice().reverse()) {
        const item = document.createElement('li');
        const route = /^isolated_car_routes_(.+)_(\d+)$/.exec(event.key);
        let section = event.key;
        if (route) {
            const car = typeof carsData !== 'undefined' && carsData.find(car => String(car.id) === route[2]);
            section = `Картка авто та Маршрути · ${car?.plate || 'авто № ' + route[2]} · ${route[1]}`;
        } else if (event.key.startsWith('file:')) {
            section = 'Файл документа · ' + event.key.slice(5);
        }
        const operation = event.operation === 'delete' ? 'видалення' : 'збереження';
        item.textContent = `${new Date(event.at).toLocaleString('uk-UA')} · ${roles[event.role] || 'Юзер'} · ${operation} · ${section}`;
        list.appendChild(item);
    }
    container.appendChild(list);
};

window.renderDevPanelView = window.renderDeveloperPanel;
window.developerPanelUpdateRoleUI = window.updateRoleUI;
window.developerPanelSelectRole = window.selectRole;

function initDevPanel() {
    ensureDevPanelHeaderButtons();
    if (typeof updateRoleUI === 'function') {
        updateRoleUI();
    }
    if (typeof currentRole !== 'undefined' && currentRole === 'developer') {
        renderDeveloperPanel();
    }
}

if (document.readyState === 'loading') {
    document.addEventListener("DOMContentLoaded", () => setTimeout(initDevPanel, 80));
} else {
    setTimeout(initDevPanel, 80);
}
