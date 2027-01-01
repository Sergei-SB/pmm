(function () {
    'use strict';
    function node(tag, text, parent) {
        var element = document.createElement(tag);
        if (text !== undefined) element.textContent = text;
        if (parent) parent.appendChild(element);
        return element;
    }
    function label(item) {
        if (item.kind === 'file') return 'Документ: ' + (item.local.file?.fileName || item.remote.fileName || item.id);
        var names = {user_cars_database_v2: 'Реєстр автомобілів', cars_modifications_data: 'Характеристики автомобілів',
            saved_documents_v2: 'Список документів', aggregates_calc_saved_state: 'Розрахунок агрегатів'};
        if (names[item.id]) return names[item.id];
        if (item.id.indexOf('report_data_') === 0) return 'Звіт: ' + item.id.slice(12);
        if (item.id.indexOf('equipment_report_data_') === 0) return 'Звіт обладнання: ' + item.id.slice(22);
        if (item.id.indexOf('car_folder_') === 0) return 'Документи автомобіля: ' + item.id.slice(11);
        return item.id;
    }
    function preview(item, side) {
        var data = side === 'local' ? item.local : item.remote;
        if (data.deleted) return 'Цю версію видалено';
        if (item.kind === 'file') {
            var file = side === 'local' ? data.file : data;
            return file ? file.fileName + '\nРозмір даних: ' + (file.fileDataUrl || '').length + ' символів' : 'Файл відсутній';
        }
        try {
            return JSON.stringify(JSON.parse(data.value), function (_key, value) {
                return typeof value === 'string' && value.indexOf('data:') === 0 ? '[Вкладення: ' + value.length + ' символів]' : value;
            }, 2);
        } catch (_) { return String(data.value || ''); }
    }
    function describeDifferences(item, section) {
        if (item.kind !== 'key' || item.local.deleted || item.remote.deleted) return;
        try {
            var local = JSON.parse(item.local.value), remote = JSON.parse(item.remote.value);
            if (!local || !remote || typeof local !== 'object' || typeof remote !== 'object') return;
            var registry = item.id === 'user_cars_database_v2' && Array.isArray(local) && Array.isArray(remote) && window.pmmRegistryVehicleMatch;
            if (registry) {
                var localRows = {}, remoteRows = {}, matched = new Set();
                local.forEach(function (car, index) {
                    var matches = remote.filter(function (saved) {return window.pmmRegistryVehicleMatch(car, saved);});
                    localRows[index] = car;
                    if (matches.length === 1 && !matched.has(matches[0])) {
                        remoteRows[index] = matches[0];
                        matched.add(matches[0]);
                    }
                });
                remote.forEach(function (car, index) {if (!matched.has(car)) remoteRows['server-' + index] = car;});
                local = localRows; remote = remoteRows;
                node('p', 'Авто порівнюються за VIN або номером. При збереженні вашої версії записи, які є тільки на сайті, залишаться в реєстрі.', section);
            }
            var left = Object.keys(local), right = Object.keys(remote);
            var remoteOnly = right.filter(function (id) {return !Object.prototype.hasOwnProperty.call(local, id);});
            var localOnly = left.filter(function (id) {return !Object.prototype.hasOwnProperty.call(remote, id);});
            var changed = left.filter(function (id) {return Object.prototype.hasOwnProperty.call(remote, id) && JSON.stringify(local[id]) !== JSON.stringify(remote[id]);});
            node('p', 'Записів у браузері: ' + left.length + '; на сайті: ' + right.length +
                '. Лише у браузері: ' + localOnly.length + '; лише на сайті: ' + remoteOnly.length + '; різних записів: ' + changed.length + '.', section);
            if (item.id === 'cars_modifications_data' && remoteOnly.length) {
                node('p', 'Відсутні у браузері характеристики інших авто будуть збережені при об’єднанні або записі вашої версії.', section).style.color = '#166534';
            }
            var fields = {note:'Примітка', driver:'Водій', year:'Рік', plate:'Номер', model:'Модель', consumption:'Норма витрати', subdivision:'Підрозділ'};
            var differences = [];
            changed.forEach(function (id) {
                var l = local[id], r = remote[id];
                if (!l || !r || typeof l !== 'object' || typeof r !== 'object') return;
                Object.keys(Object.assign({}, l, r)).forEach(function (field) {
                    if (registry && field === 'id') return;
                    if (JSON.stringify(l[field]) === JSON.stringify(r[field])) return;
                    function text(value) {
                        var str = value === undefined ? '(відсутнє)' : typeof value === 'string' ? value : JSON.stringify(value);
                        return str.length > 160 ? str.slice(0, 160) + '…' : str;
                    }
                    differences.push((l.plate || r.plate || 'ID ' + id) + ' · ' + (fields[field] || field) + ': браузер «' + text(l[field]) + '» / сайт «' + text(r[field]) + '»');
                });
            });
            if (differences.length) {
                var details = node('details', undefined, section);
                details.open = true;
                node('summary', 'Відмінності полів: ' + differences.length, details);
                var list = node('ul', undefined, details);
                differences.slice(0, 60).forEach(function (line) {node('li', line, list);});
                if (differences.length > 60) node('li', 'Решта відмінностей доступна в повних версіях нижче.', list);
            }
        } catch (_) { /* Non-JSON values remain available in the full preview. */ }
    }
    window.showPmmSyncConflicts = async function () {
        document.getElementById('pmm-sync-conflicts')?.remove();
        var dialog = node('dialog');
        dialog.id = 'pmm-sync-conflicts';
        dialog.style.cssText = 'width:min(1000px,92vw);max-height:85vh;border:1px solid #94a3b8;border-radius:10px;padding:22px;color:#172033;background:#fff;box-sizing:border-box;overflow:auto;font:15px Arial,sans-serif;';
        var heading = node('div', undefined, dialog);
        heading.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:15px;';
        node('h2', 'Перевірка синхронізації', heading).style.margin = '0';
        var close = node('button', 'Закрити ✕', heading);
        close.type = 'button'; close.onclick = function () {dialog.close(); dialog.remove();};
        node('p', 'Порівняйте обидві версії. Різні дані не замінюються автоматично. Перед вибором обидві версії записуються в історію цього браузера.', dialog);
        var message = node('p', '', dialog);
        message.setAttribute('role', 'status');
        if (typeof window.getCurrentAppRole==='function' && window.getCurrentAppRole()==='developer' && typeof window.pmmRepairServerRegistryNumber==='function') {
            const repair=node('details',undefined,dialog);
            node('summary','Уточнити номер одного автомобіля на сервері',repair);
            node('p','Лише для запису з тимчасовим номером NEW. VIN і модель мають точно збігатися; решта реєстру та звіти не змінюються.',repair);
            const fields={};
            for(const [key,label] of [['vin','VIN'],['model','Модель'],['from','Старий номер NEW'],['to','Новий номер']]) {
                const field=node('label',label+' ',repair);field.style.cssText='display:inline-flex;flex-direction:column;gap:4px;margin:5px;';
                const input=node('input',undefined,field);input.type='text';input.id='registry-repair-'+key;input.autocomplete='off';fields[key]=input;
            }
            const save=node('button','Підтвердити уточнення номера',repair);save.type='button';
            const result=node('p','',repair);result.setAttribute('role','status');
            save.onclick=async function(){
                save.disabled=true;result.textContent='Перевіряю та записую один номер на сервері…';
                try{
                    const request=Object.fromEntries(Object.entries(fields).map(([key,input])=>[key,input.value]));
                    const response=await window.pmmRepairServerRegistryNumber(request);
                    result.style.color='#166534';result.textContent='Сервер підтвердив номер: '+response.correctedNumber+' (ID '+response.serverId+').';
                }catch(error){result.style.color='#b91c1c';result.textContent=error.message;}
                finally{save.disabled=false;}
            };
        }
        var content = node('div', undefined, dialog);
        var refresh = node('button', 'Оновити перевірку', dialog);
        refresh.type = 'button';
        document.body.appendChild(dialog); dialog.showModal();
        async function load() {
            refresh.disabled = true;
            message.style.color = '#334155'; message.textContent = 'Перевіряю сервер…';
            content.replaceChildren();
            try {
                var report = await window.inspectPmmSyncConflicts();
                message.textContent = report.conflicts.length ? 'Відмінностей, що потребують вибору: ' + report.conflicts.length
                    : report.queued ? 'Конфліктів немає. Змін у черзі збереження: ' + report.queued : 'Конфліктів немає. Дані синхронізовано.';
                if (report.warning) node('p', report.warning, content).style.color = '#9a3412';
                report.conflicts.forEach(function (item) {
                    var section = node('section', undefined, content);
                    section.style.cssText = 'border:1px solid #cbd5e1;border-radius:7px;margin:15px 0;padding:15px;';
                    node('h3', label(item), section).style.marginTop = '0';
                    if (report.canUpload && typeof window.pmmRegistryNumberCorrections==='function' &&
                        typeof window.pmmResolveRegistryNumber==='function') {
                        const corrections=window.pmmRegistryNumberCorrections(item);
                        if (corrections.length) {
                            const group=node('div',undefined,section);
                            group.style.cssText='border:1px solid #15803d;border-radius:5px;padding:10px;margin-bottom:12px;';
                            node('strong','Уточнення номера за VIN (без заміни картки та звітів)',group);
                            corrections.forEach(function(correction){
                                const row=node('div',undefined,group);
                                row.style.cssText='display:flex;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;';
                                node('span',correction.model+' · '+correction.from+' → '+correction.to,row);
                                const button=node('button','Зберегти тільки номер: '+correction.to,row);
                                button.type='button';
                                button.style.cssText='background:#238843;color:white;border:0;border-radius:4px;padding:7px 10px;cursor:pointer;';
                                button.onclick=async function(){
                                    button.disabled=true;
                                    message.textContent='Зберігаю тільки вибраний номер…';
                                    try {
                                        const result=await window.pmmResolveRegistryNumber(item,correction);
                                        await load();
                                        message.style.color='#166534';
                                        message.textContent='Сервер підтвердив номер: '+result.correctedNumber+'. Решту змін не зачеплено.';
                                        message.scrollIntoView({block:'nearest'});
                                    } catch(error) {
                                        message.style.color='#b91c1c';
                                        message.textContent=error.message;button.disabled=false;
                                        message.scrollIntoView({block:'nearest'});
                                    }
                                };
                            });
                        }
                    }
                    describeDifferences(item, section);
                    var columns = node('div', undefined, section);
                    columns.style.cssText = 'display:flex;gap:14px;flex-wrap:wrap;';
                    ['local', 'server'].forEach(function (side) {
                        var column = node('div', undefined, columns);
                        column.style.cssText = 'flex:1 1 300px;min-width:0;';
                        node('strong', side === 'local' ? 'Ваш браузер' : 'Сайт / GitHub', column);
                        var pre = node('pre', preview(item, side), column);
                        pre.style.cssText = 'max-height:260px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f9;padding:10px;font:13px monospace;';
                        if (item.kind === 'file') {
                            var file = side === 'local' ? item.local.file : item.remote;
                            if (file && !file.deleted && /^data:/i.test(file.fileDataUrl || '')) {
                                var download = node('a', 'Завантажити цю версію файла', column);
                                download.href = file.fileDataUrl; download.download = file.fileName || item.id;
                            }
                        }
                    });
                    var actions = node('div', undefined, section);
                    actions.style.cssText = 'display:flex;gap:12px;flex-wrap:wrap;margin-top:12px;';
                    var feedback = node('div', '', section);
                    feedback.setAttribute('role', 'status');
                    (item.canMerge ? ['merge', 'local', 'server'] : ['local', 'server']).forEach(function (choice) {
                        var button = node('button', choice === 'merge' ? 'Об’єднати без втрати змін' : choice === 'local' ? 'Зберегти мою версію на сайт' : 'Використати версію із сайту', actions);
                        button.type = 'button';
                        button.style.cssText = 'padding:9px 12px;border-radius:5px;border:1px solid #64748b;cursor:pointer;';
                        button.disabled = choice !== 'server' && !report.canUpload;
                        button.dataset.requiresUpload = choice !== 'server' ? 'true' : 'false';
                        button.onclick = async function () {
                            actions.querySelectorAll('button').forEach(function (b) {b.disabled = true;});
                            feedback.style.color = '#334155';
                            feedback.textContent = choice === 'server' ? 'Застосовую версію із сайту…' : 'Зберігаю зміни…';
                            try {
                                var saved = await window.resolvePmmSyncConflict(item, choice);
                                await load();
                                if (saved && saved.addedVehicles) {
                                    message.style.color = '#166534';
                                    message.textContent = 'Сайт підтвердив додавання авто: ' + saved.addedVehicles + '. Решта відмінностей реєстру доступна для перевірки.';
                                    message.scrollIntoView({block: 'nearest'});
                                }
                            }
                            catch (error) {
                                feedback.style.color = '#b91c1c'; feedback.textContent = error.message;
                                actions.querySelectorAll('button').forEach(function (b) {b.disabled = !report.canUpload && b.dataset.requiresUpload === 'true';});
                            }
                        };
                    });
                });
            } catch (error) { message.style.color = '#b91c1c'; message.textContent = error.message; }
            finally {refresh.disabled = false;}
        }
        refresh.onclick = load;
        await load();
    };
})();
