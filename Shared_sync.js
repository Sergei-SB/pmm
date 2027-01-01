// =========================================================================
// Shared_sync.js — КЛІЄНТ СПІЛЬНОЇ СИНХРОНІЗАЦІЇ (повна версія)
// =========================================================================
// Що виправлено проти попередньої версії:
//  1. Дані з сервера завантажуються ДО першого рендера застосунку
//     (обробники DOMContentLoaded, зареєстровані після цього файлу, відкладаються,
//     запобіжник 3 с)
//  2. Надсилаються лише ЗМІНЕНІ ключі, з базовою ревізією (baseRev) —
//     застарілий ПК не перезаписує новіші дані на сервері
//  3. Черга невідправленого живе в localStorage і повторюється з backoff
//  4. Видалення передаються як tombstones (deleted: true)
//  5. Сторінка перемальовується і під час набору тексту — з відновленням
//     фокуса й позиції каретки
//  6. Опитування раз на 4 с + негайно на focus/visibilitychange/online,
//     інкрементально через ?since=rev
//  7. Закриття вкладки не втрачає зміни (navigator.sendBeacon)
//  8. Маркери версій обладнання (*_data_version) і dev_role_time_stats
//     більше не синхронізуються
//  9. window.syncDebug() показує стан кожного ключа
//
// ВАЖЛИВО: цей файл чіпає localStorage, тому вмикайте його останнім,
// після підтвердження, що застосунок працює як раніше.
// =========================================================================

(function () {
    'use strict';

    /* global currentRole, activeReportPeriod */

    var SERVER_URL = window.APP_SERVER_URL || 'https://pmm-server.onrender.com';
    window.APP_SERVER_URL = SERVER_URL;
    var POLL_MS = 4000;
    var PUSH_DEBOUNCE_MS = 400;
    var BOOT_TIMEOUT_MS = 3000;
    var RETRY_MIN_MS = 1000;
    var RETRY_MAX_MS = 15000;
    var PULL_TIMEOUT_MS = 20000;
    var PUSH_TIMEOUT_MS = 15000;
    var DOCS_TIMEOUT_MS = 60000;
    var DOC_DEBOUNCE_MS = 600;
    var ROLE_REFRESH_MS = 5000;
    var MAX_VALUE_BYTES = 6 * 1024 * 1024;

    var DEVICE_KEY = '__sync_device_id_v1';
    var META_KEY = '__sync_meta_v1';
    var PENDING_KEY = '__sync_pending_v1';
    var IDB_META_KEY = '__sync_idb_meta_v1';

    var LOCAL_ONLY_KEYS = [
        'currentrole', 'app_current_role', 'userrole', 'role', 'isdeveloperloggedin',
        'last_active_car_id', 'last_active_car_period', 'last_active_report_period',
        'dev_role_time_stats', 'dev_system_passwords', 'dev_security_logs',
        'aggregates_calc_saved_state'
    ];
    var LOCAL_ONLY_PREFIXES = ['lastreadbroadcastid_', '__sync_'];
    var VERSION_MARKER_SUFFIX = '_data_version';

    function isSyncedKey(key) {
        if (!key || typeof key !== 'string') return false;
        var k = key.toLowerCase();
        if (k.indexOf('__sync_') === 0) return false;
        if (LOCAL_ONLY_KEYS.indexOf(k) !== -1) return false;
        for (var i = 0; i < LOCAL_ONLY_PREFIXES.length; i++) {
            if (k.indexOf(LOCAL_ONLY_PREFIXES[i]) === 0) return false;
        }
        if (k.length >= VERSION_MARKER_SUFFIX.length &&
            k.slice(-VERSION_MARKER_SUFFIX.length) === VERSION_MARKER_SUFFIX) return false;
        return true;
    }

    // --- «сирі» операції зі сховищем (беруться до підміни методів) ----------
    var rawSetItem = Storage.prototype.setItem;
    var rawRemoveItem = Storage.prototype.removeItem;
    var rawGetItem = Storage.prototype.getItem;
    var rawClear = Storage.prototype.clear;

    function localGet(key) {
        try { return rawGetItem.call(window.localStorage, key); } catch (e) { return null; }
    }
    function localSet(key, value) {
        try {
            rawSetItem.call(window.localStorage, key, value);
            if (storageErrors) delete storageErrors[key];
        } catch (e) {
            if (storageErrors) {
                const first = !storageErrors[key];
                storageErrors[key] = true;
                setStatus('Браузер не зберіг частину змін');
                if (first) callIfExists('showDevNotification', ['Помилка запису в браузері. Збережіть резервний JSON перед закриттям сторінки.', '#e74c3c']);
            }
            // Do not advance a remote revision when the data write failed.
            throw e;
        }
    }
    function localRemove(key) {
        try { rawRemoveItem.call(window.localStorage, key); } catch (e) {}
    }
    function localKeys() {
        var out = [];
        try {
            for (var i = 0; i < window.localStorage.length; i++) {
                var k = window.localStorage.key(i);
                if (k) out.push(k);
            }
        } catch (e) {}
        return out;
    }
    function readJSON(key, fallback) {
        try {
            var raw = localGet(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) { return fallback; }
    }
    function writeJSON(key, obj) {
        try { localSet(key, JSON.stringify(obj)); } catch (e) {}
    }

    // --- Стан клієнта -------------------------------------------------------
    var deviceId = readJSON(DEVICE_KEY, null);
    if (!deviceId) {
        deviceId = 'dev-' + Math.random().toString(36).slice(2, 10) + '-' + Date.now().toString(36);
        writeJSON(DEVICE_KEY, deviceId);
    }

    var meta = readJSON(META_KEY, null) || { lastRev: 0, keys: {} };
    if (!meta.keys) meta.keys = {};
    if (typeof meta.lastRev !== 'number') meta.lastRev = 0;

    var pending = readJSON(PENDING_KEY, null) || {};
    var removedLocalChanges = false;
    Object.keys(pending).forEach(function (key) {
        if (isSyncedKey(key)) return;
        delete pending[key];
        removedLocalChanges = true;
    });
    if (removedLocalChanges) writeJSON(PENDING_KEY, pending);
    if (!meta.carBases) meta.carBases = {};

    function isCarKey(key) {
        return key === 'user_cars_database_v2' || key === 'cars_modifications_data' || key === 'saved_documents_v2' ||
            /^(car_folder_|report_data_|equipment_report_data_|isolated_car_routes_)/.test(key);
    }

    // Three-way merge: retain offline additions and independent field edits;
    // never restore a vehicle deleted remotely from an unchanged local snapshot.
    function mergeCarValue(key, localValue, remoteValue, baseValue, preferLocal) {
        try {
            var local = JSON.parse(localValue);
            var remote = JSON.parse(remoteValue);
            var base = baseValue ? JSON.parse(baseValue) : null;
            var route = /^isolated_car_routes_/.test(key);
            var routeTimestamp;
            if (route) {
                function routeContent(value) {
                    if (!value || typeof value !== 'object' || Array.isArray(value) ||
                        !value.topFields || typeof value.topFields !== 'object' || Array.isArray(value.topFields) || !Array.isArray(value.rows)) {
                        throw new Error('Invalid route snapshot');
                    }
                    var copy = Object.assign({}, value, {topFields: Object.assign({}, value.topFields)});
                    delete copy.topFields.updatedAt;
                    function ordered(item) {
                        if (Array.isArray(item)) return item.map(ordered);
                        if (!item || typeof item !== 'object') return item;
                        var result = Object.create(null);
                        Object.keys(item).sort().forEach(function (field) {result[field] = ordered(item[field]);});
                        return result;
                    }
                    return ordered(copy);
                }
                var localContent = routeContent(local), remoteContent = routeContent(remote);
                // Only the service timestamp is ignored. Row dates, order,
                // entered fuel and odometers still participate in comparison.
                if (JSON.stringify(localContent) === JSON.stringify(remoteContent)) return remoteValue;
                routeTimestamp = remote.topFields.updatedAt;
                if (typeof local.topFields.updatedAt === 'string' &&
                    (!routeTimestamp || local.topFields.updatedAt > routeTimestamp)) routeTimestamp = local.topFields.updatedAt;
                local = localContent; remote = remoteContent;
                if (base) base = routeContent(base);
            }
            var folder = key.indexOf('car_folder_') === 0;
            var envelope = folder ? Object.assign({}, remote) : null;
            if (folder) { local = local.files || []; remote = remote.files || []; base = base && base.files || []; }
            var array = key === 'user_cars_database_v2' || key === 'saved_documents_v2' || folder;
            if (array && (!Array.isArray(local) || !Array.isArray(remote))) return null;
            if (!array && (!local || !remote || Array.isArray(local) || Array.isArray(remote))) return null;
            function map(value) {
                var result = Object.create(null);
                if (array) (value || []).forEach(function (car) { if (car && car.id != null) result[String(car.id)] = car; });
                else Object.keys(value || {}).forEach(function (id) { result[id] = value[id]; });
                return result;
            }
            var l = map(local), r = map(remote), b = map(base);
            var result = map(remote);
            Object.keys(b).forEach(function (id) {
                if (!l[id] && JSON.stringify(r[id]) === JSON.stringify(b[id])) delete result[id];
                else if (!l[id] && r[id]) throw new Error('Local deletion conflicts with remote edits');
            });
            Object.keys(l).forEach(function (id) {
                if (!b[id]) {
                    if (!r[id]) result[id] = l[id];
                    else if (JSON.stringify(l[id]) !== JSON.stringify(r[id])) {
                        throw new Error('Conflicting additions with the same ID');
                    }
                    return;
                }
                if (!r[id]) {
                    if (JSON.stringify(l[id]) !== JSON.stringify(b[id])) throw new Error('Remote deletion conflicts with local edits');
                    return;
                }
                if (Array.isArray(l[id]) || Array.isArray(r[id])) {
                    if (JSON.stringify(l[id]) === JSON.stringify(b[id])) return;
                    if (JSON.stringify(r[id]) !== JSON.stringify(b[id]) && JSON.stringify(l[id]) !== JSON.stringify(r[id])) {
                        if (!route || id !== 'rows' || l[id].length !== r[id].length || l[id].length !== b[id].length) {
                            throw new Error('Conflicting row changes');
                        }
                        result[id] = l[id].map(function (row, index) {
                            var oldRow = b[id][index], serverRow = r[id][index];
                            var lockId = oldRow.routeLock && oldRow.routeLock.id;
                            if (lockId && (row.routeLock?.id !== lockId || serverRow.routeLock?.id !== lockId)) throw new Error('Route order changed');
                            if (JSON.stringify(row) === JSON.stringify(oldRow)) return serverRow;
                            if (JSON.stringify(serverRow) === JSON.stringify(oldRow)) return row;
                            var localFields = Object.assign({}, row), serverFields = Object.assign({}, serverRow);
                            delete localFields.routeLock;
                            delete serverFields.routeLock;
                            if (JSON.stringify(localFields) === JSON.stringify(serverFields)) return serverRow;
                            throw new Error('Conflicting edits in the same route row');
                        });
                        return;
                    }
                    result[id] = l[id];
                    return;
                }
                var row = Object.assign({}, r[id]);
                Object.keys(l[id]).forEach(function (field) {
                    var changed = JSON.stringify(l[id][field]) !== JSON.stringify(b[id][field]);
                    var remoteUnchanged = JSON.stringify(r[id][field]) === JSON.stringify(b[id][field]);
                    if (changed && !remoteUnchanged && !preferLocal && JSON.stringify(l[id][field]) !== JSON.stringify(r[id][field])) throw new Error('Conflicting edits');
                    if (changed) row[field] = l[id][field];
                });
                result[id] = row;
            });
            if (!array) {
                if (route && routeTimestamp !== undefined) result.topFields.updatedAt = routeTimestamp;
                return JSON.stringify(result);
            }
            var order = remote.map(function (car) { return String(car.id); });
            local.forEach(function (car) { if (order.indexOf(String(car.id)) === -1) order.push(String(car.id)); });
            var merged = order.filter(function (id) { return result[id]; }).map(function (id) { return result[id]; });
            if (folder) { envelope.files = merged; return JSON.stringify(envelope); }
            return JSON.stringify(merged);
        } catch (e) { return null; }
    }

    // This map is an overlay of vehicle properties, not the fleet itself.
    // Missing entries in an older browser must not delete properties retained
    // on the server. Still refuse different edits of the same field.
    function mergeCarModifications(localValue, remoteValue, baseValue, preferLocal) {
        try {
            var local = JSON.parse(localValue), remote = JSON.parse(remoteValue);
            var base = baseValue ? JSON.parse(baseValue) : {};
            if (![local, remote, base].every(function (value) {
                return value && typeof value === 'object' && !Array.isArray(value);
            })) return null;
            var complete = Object.assign({}, local);
            Object.keys(base).forEach(function (id) {
                if (!Object.prototype.hasOwnProperty.call(complete, id)) complete[id] = base[id];
            });
            var result = mergeCarValue('cars_modifications_data', JSON.stringify(complete), remoteValue, JSON.stringify(base), preferLocal && !!baseValue);
            if (result === null) return null;
            var merged = JSON.parse(result);
            // Retain every server entry; omission from an overlay is not an
            // explicit registry deletion, even when the base contains it.
            Object.keys(remote).forEach(function (id) {
                if (!Object.prototype.hasOwnProperty.call(merged, id)) merged[id] = remote[id];
            });
            return JSON.stringify(merged);
        } catch (_) { return null; }
    }

    function conflictMergeValue(item, candidate) {
        if (item.kind !== 'key' || item.id !== 'cars_modifications_data' || item.local.deleted || item.remote.deleted) return null;
        return mergeCarModifications(item.local.value, item.remote.value, candidate.baseValue);
    }

    function registryVehicleMatch(car, candidate) {
        var vin = String(car.vin || '').trim().toUpperCase();
        var otherVin = String(candidate.vin || '').trim().toUpperCase();
        if (vin.length === 17 && otherVin.length === 17) return vin === otherVin;
        var plate = String(car.plate || '').replace(/[\s-]/g, '').toUpperCase();
        return !!plate && plate === String(candidate.plate || '').replace(/[\s-]/g, '').toUpperCase();
    }
    window.pmmRegistryVehicleMatch = registryVehicleMatch;

    function retainServerRegistry(localValue, remoteValue, baseValue, explicit) {
        try {
            var local = JSON.parse(localValue), remote = JSON.parse(remoteValue);
            var base = baseValue ? JSON.parse(baseValue) : [];
            if (![local, remote, base].every(function (cars) {
                return Array.isArray(cars) && cars.every(function (car) {return car && car.id != null;}) &&
                    new Set(cars.map(function (car) {return String(car.id);})).size === cars.length;
            }) || (!explicit && !base.length)) return null;
            var result = remote.slice();
            var updated = new Set();
            function matchVehicle(car, candidates, original) {
                var matches = candidates.filter(function (saved) {
                    return registryVehicleMatch(car, saved) || (original && registryVehicleMatch(original, saved));
                });
                if (matches.length <= 1) return matches[0];
                // Some legacy entries share a plate or VIN. An existing ID
                // can disambiguate matching identities without reassigning it.
                return matches.find(function (saved) {
                    return String(saved.id) === String(original ? original.id : car.id);
                }) || null;
            }
            for (var car of local) {
                var sameId = base.find(function (old) {return String(old.id) === String(car.id);});
                // Unchanged rows need no identity match, even when VIN and plate are blank.
                if (!explicit && sameId && JSON.stringify(car) === JSON.stringify(sameId)) continue;
                var original = matchVehicle(car, base);
                if (original === null) return null;
                var saved = matchVehicle(car, remote, original);
                if (saved === null) return null;
                if (!saved && sameId && JSON.stringify(car) === JSON.stringify(sameId)) continue;
                if (!saved) {
                    if (original && JSON.stringify(car) === JSON.stringify(original)) continue;
                    if (original && !explicit) return null;
                    // IDs are foreign keys for routes, reports and documents.
                    if (result.some(function (item) {return String(item.id) === String(car.id);})) return null;
                    result.push(car);
                    continue;
                }
                if (updated.has(saved.id) || (!original && !explicit && String(car.id) !== String(saved.id))) return null;
                // A concurrently created row with the same identity and ID may
                // already have newer edits; do not silently discard the local version.
                if (!original && !explicit && JSON.stringify(car) !== JSON.stringify(saved)) return null;
                updated.add(saved.id);
                var next = Object.assign({}, saved);
                Object.keys(car).forEach(function (field) {
                    var changedLocally = original && JSON.stringify(car[field]) !== JSON.stringify(original[field]);
                    var missingServerNote = explicit && field === 'note' && !String(saved.note || '').trim() && !!String(car.note || '').trim();
                    if (field !== 'id' && (changedLocally || (!original && explicit) || missingServerNote)) next[field] = car[field];
                });
                result[remote.indexOf(saved)] = next;
            }
            return JSON.stringify(result);
        } catch (_) { return null; }
    }

    function registryAdditions(localValue, remoteValue, baseValue) {
        try {
            var local = JSON.parse(localValue), remote = JSON.parse(remoteValue), base = JSON.parse(baseValue);
            if (![local, remote, base].every(function (rows) {
                return Array.isArray(rows) && rows.every(function (row) { return row && row.id != null; }) &&
                    new Set(rows.map(function (row) { return String(row.id); })).size === rows.length;
            })) return null;
            var known = base.concat(remote);
            var additions = local.filter(function (car) {
                if (!String(car.plate || '').replace(/[\s—–-]/g, '')) return false;
                return !known.some(function (row) {
                    return String(row.id) === String(car.id) || registryVehicleMatch(car, row);
                }) && !local.some(function (row) { return row !== car && registryVehicleMatch(car, row); });
            });
            return additions.length ? { value: JSON.stringify(remote.concat(additions)), count: additions.length } : null;
        } catch (_) { return null; }
    }

    function retainServerModifications(localValue, remoteValue) {
        var local = JSON.parse(localValue), remote = JSON.parse(remoteValue);
        if (![local, remote].every(function (value) {return value && typeof value === 'object' && !Array.isArray(value);})) {
            throw new Error('Неправильний формат характеристик авто');
        }
        var merged = Object.assign(Object.create(null), remote);
        Object.keys(local).forEach(function (id) {
            if (!local[id] || typeof local[id] !== 'object' || Array.isArray(local[id])) throw new Error('Неправильний запис авто');
            merged[id] = Object.assign({}, remote[id] || {}, local[id]);
        });
        return JSON.stringify(merged);
    }

    // Reconcile only provably independent changes, including old blocked queues.
    // No version is chosen for differing edits of the same field. This also runs
    // on normal polling, so a harmless overlay mismatch needs no repeated clicks.
    // Publish independent new registry rows even when another row is in conflict.
    // Never upload a whole stale registry or infer an addition without a common base.
    async function publishIndependentRegistryAdditions(p, remote) {
        const key = 'user_cars_database_v2';
        if (p.role !== 'developer' || getRole() !== 'developer' || !p.baseValue) return null;
        const additions = registryAdditions(p.value, remote.value, p.baseValue);
        if (!additions || typeof window.archiveLocalSiteChange !== 'function') return null;
        const original = p.value, base = p.baseValue;
        await window.archiveLocalSiteChange('safe-registry-additions', key, original, remote.value);
        if (pending[key] !== p || p.value !== original || p.baseValue !== base ||
            localGet(key) !== original || getRole() !== 'developer') return null;
        const changes = {};
        changes[key] = {value: additions.value, baseRev: Number(remote.rev) || 0, role: 'developer'};
        // Called only while the normal pull or push owns the synchronization lock.
        const response = await fetchWithTimeout(SERVER_URL + '/api/shared-state', {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({deviceId: deviceId, role: 'developer', changes: changes, deletedKeys: []})
        }, PUSH_TIMEOUT_MS);
        if (!response.ok) return null;
        const data = await response.json();
        if (!data.ok || !Object.prototype.hasOwnProperty.call(data.applied || {}, key)) return null;
        const value = typeof data.canonical?.[key] === 'string' ? data.canonical[key] : additions.value;
        const confirmed = {value: value, rev: Number(data.applied[key]) || 0, deleted: false};
        window.pmmSharedStateSnapshot = Object.assign(window.pmmSharedStateSnapshot || {}, {[key]: confirmed});
        // The full local candidate and its original base stay intact until the
        // remaining differences can be reconciled or reviewed. IDs never change.
        return confirmed;
    }

    async function reconcileSafeModificationsRecord(remote, key = 'cars_modifications_data') {
        var p = pending[key];
        if (!p || !p.blocked || p.deleted || !remote || remote.deleted || typeof remote.value !== 'string') return false;
        var original = p.value, base = p.baseValue;
        if (localGet(key) !== original) return false;
        if (key === 'user_cars_database_v2' && (pullInFlight || pushInFlight)) {
            try {
                var confirmed = await publishIndependentRegistryAdditions(p, remote);
                if (confirmed) remote = confirmed;
            } catch (_) { /* Retain queue and retry on a later server read. */ }
            if (pending[key] !== p || p.value !== original || p.baseValue !== base || localGet(key) !== original) return false;
        }
        var merged = key === 'user_cars_database_v2'
            ? (p.role === 'developer' ? retainServerRegistry(original, remote.value, base, false) : null)
            : mergeCarModifications(original, remote.value, base, p.role === 'developer');
        if (merged === null) return false;
        if (typeof window.archiveLocalSiteChange !== 'function') return false;
        await window.archiveLocalSiteChange('safe-properties-reconciliation', key, original, remote.value);
        if (pending[key] !== p || p.value !== original || p.baseValue !== base || localGet(key) !== original) return false;
        localSet(key, merged);
        if (localGet(key) !== merged) return false;
        setKeyRev(key, Number(remote.rev) || 0);
        meta.carBases[key] = remote.value;
        if (merged === remote.value) delete pending[key];
        else {p.value = merged; p.baseValue = remote.value; p.blocked = false; p.preBoot = false;}
        saveMeta(); savePending();
        if (!Object.keys(pending).some(function (id) {return pending[id].blocked;})) lastSafetyWarning = '';
        return true;
    }

    async function reconcileSafeRouteRecords(records) {
        var changed = false;
        for (var key of Object.keys(records || {})) {
            if (!/^isolated_car_routes_/.test(key)) continue;
            var p = pending[key], remote = records[key];
            if (!p || !p.blocked || p.routeLocked || p.deleted || !remote || remote.deleted || typeof remote.value !== 'string') continue;
            var original = p.value, base = p.baseValue;
            if (localGet(key) !== original) continue;
            var merged = mergeCarValue(key, original, remote.value, base);
            if (merged === null || typeof window.archiveLocalSiteChange !== 'function') continue;
            await window.archiveLocalSiteChange('safe-route-reconciliation', key, original, remote.value);
            if (pending[key] !== p || p.value !== original || p.baseValue !== base || localGet(key) !== original) continue;
            localSet(key, merged);
            if (localGet(key) !== merged) continue;
            setKeyRev(key, Number(remote.rev) || 0);
            meta.carBases[key] = remote.value;
            if (merged === remote.value) delete pending[key];
            else {p.value = merged; p.baseValue = remote.value; p.blocked = false; p.preBoot = false;}
            saveMeta(); savePending(); changed = true;
        }
        if (changed && !Object.keys(pending).some(function (id) {return pending[id].blocked;})) lastSafetyWarning = '';
        return changed;
    }

    var applyingRemote = false;
    var awaitingFirstPull = true;
    var pushTimer = null;
    var pushInFlight = false;
    var pullInFlight = false;
    var sharedEventPending = false;

    function pullSharedEvent() {
        if (!sharedEventPending || manualBackupInProgress || pullInFlight || pushInFlight) return;
        sharedEventPending = false;
        pullServer(false);
    }
    var filesInFlight = false;
    var manualBackupInProgress = false;
    var manualSavePromise = null;
    var lastSafetyWarning = '';
    var storageErrors = {};
    var retryDelay = RETRY_MIN_MS;
    var statusText = 'Синхронізація...';
    var statusColor = '#95a5a6';

    function saveMeta() {
        var bases = Object.assign({}, meta.carBases);
        Object.keys(bases).forEach(function (key) {
            // A confirmed snapshot identical to the local value is already
            // available as previousValue when the next edit is queued.
            if (!pending[key] &&
                typeof bases[key] === 'string' && getKeyRev(key) > 0 && localGet(key) === bases[key]) {
                delete bases[key];
            }
        });
        writeJSON(META_KEY, Object.assign({}, meta, {carBases: bases}));
    }
    function savePending() { writeJSON(PENDING_KEY, pending); }

    function getLastRev() { return Number(meta.lastRev) || 0; }
    function setLastRev(rev) { meta.lastRev = Math.max(getLastRev(), Number(rev) || 0); }
    function getKeyRev(key) { return Number(meta.keys[key]) || 0; }
    function setKeyRev(key, rev) {
        var v = Number(rev) || 0;
        if (v > getKeyRev(key)) meta.keys[key] = v;
    }

    function getRole() {
        if (typeof window.getCurrentAppRole === 'function') return window.getCurrentAppRole();
        try {
            if (typeof window.currentRole !== 'undefined' && window.currentRole) {
                return String(window.currentRole).toLowerCase().trim();
            }
        } catch (e) {}
        try {
            if (typeof currentRole !== 'undefined' && currentRole) {
                return String(currentRole).toLowerCase().trim();
            }
        } catch (e) {}
        try {
            if (typeof window.detectActiveUserRole === 'function') {
                return String(window.detectActiveUserRole()).toLowerCase().trim();
            }
        } catch (e) {}
        return 'user';
    }

    function isAdminRole() {
        var r = getRole();
        return r === 'admin' || r === 'developer' || r === 'dev';
    }

    // Keep the author of an unconfirmed route snapshot when the same browser
    // switches to a lower role. The server must assign row locks first.
    window.hasPendingPrivilegedRouteSave = function (key) {
        var edit = pending[key];
        if (!edit || edit.deleted || !['developer', 'dev', 'admin'].includes(edit.role)) return false;
        try {
            return JSON.stringify(JSON.parse(edit.value).rows) !== JSON.stringify(JSON.parse(edit.baseValue || 'null')?.rows);
        } catch (error) {
            return true;
        }
    };

    function readActiveReportPeriod() {
        try {
            if (typeof window.activeReportPeriod !== 'undefined') return window.activeReportPeriod;
        } catch (e) {}
        try {
            if (typeof activeReportPeriod !== 'undefined') return activeReportPeriod;
        } catch (e) {}
        return undefined;
    }

    // --- Віджет статусу в шапці --------------------------------------------
    function ensureHeaderWidget() {
        var holder = document.getElementById('top-search-box') ||
            document.querySelector('.nav-right') ||
            document.querySelector('.top-nav');
        if (!holder) return;

        var widget = document.getElementById('cloud-sync-header-widget');
        if (!widget) {
            widget = document.createElement('div');
            widget.id = 'cloud-sync-header-widget';
            widget.style.cssText = 'display:inline-flex;align-items:center;gap:8px;background:rgba(0,0,0,0.32);padding:4px 10px;border-radius:6px;border:1px solid rgba(255,255,255,0.2);font-size:11px;color:#ecf0f1;margin-right:6px;';
            widget.innerHTML =
                '<span id="cloud-sync-status-dot" style="width:8px;height:8px;border-radius:50%;background:#95a5a6;display:inline-block;"></span>' +
                '<button type="button" id="cloud-sync-status-text" style="font:inherit;color:inherit;background:none;border:0;padding:0;font-weight:600;white-space:nowrap;">Синхронізація...</button>' +
                '<button type="button" id="cloud-sync-push-btn" title="Зберегти спільні дані на сайті в GitHub" style="background:#27ae60;color:#fff;border:none;border-radius:4px;padding:4px 10px;font-size:11px;font-weight:bold;cursor:pointer;white-space:nowrap;display:none;">☁️ Зберегти на сайт</button>';
            var searchInput = document.getElementById('base-search-input');
            if (searchInput && searchInput.parentElement === holder) {
                holder.insertBefore(widget, searchInput);
            } else {
                holder.appendChild(widget);
            }
            var btn = document.getElementById('cloud-sync-push-btn');
            if (btn) {
                btn.onclick = function () { window.forcePushAllDataToServer(true); };
            }
        }

        var dot = document.getElementById('cloud-sync-status-dot');
        var label = document.getElementById('cloud-sync-status-text');
        if (dot) {
            dot.style.backgroundColor = statusColor;
            dot.style.boxShadow = '0 0 6px ' + statusColor;
        }
        if (label) {
            if (label.textContent !== statusText) label.textContent = statusText;
            label.style.cursor = 'pointer';
            label.title = 'Переглянути незбережені зміни та конфлікти';
            label.onclick = function () {
                if (typeof window.showPmmSyncConflicts === 'function') window.showPmmSyncConflicts();
                else alert('Оновіть сторінку Ctrl+F5 для перегляду конфліктів. Локальні дані не очищайте.');
            };
        }

        var pushBtn = document.getElementById('cloud-sync-push-btn');
        if (pushBtn) pushBtn.style.display = isAdminRole() ? 'inline-block' : 'none';
    }

    function setStatus(state) {
        if (state === 'ok' && Object.keys(storageErrors).length) state = 'Браузер не зберіг частину змін';
        if (state === 'ok') {
            var docIds = Object.keys(documentPending || {});
            var blocked = docIds.some(function (id) { return documentPending[id].blocked; }) || Object.keys(pending).some(function (key) { return pending[key].blocked; });
            if (blocked) state = 'conflict';
            else if (docIds.length || Object.keys(pending).length) state = 'saving';
        }
        if (state === 'ok') { statusText = 'Синхронізовано'; statusColor = '#2ecc71'; }
        else if (state === 'saving') { statusText = 'Збереження...'; statusColor = '#f39c12'; }
        else if (state === 'conflict') { statusText = 'Конфлікт — натисніть для перегляду'; statusColor = '#d97706'; }
        else if (state === 'offline') {
            var n = Object.keys(pending).length;
            statusText = n > 0 ? ('Офлайн (' + n + ' у черзі)') : 'Офлайн';
            statusColor = '#e67e22';
        } else {
            statusText = String(state);
            statusColor = '#e74c3c';
        }
        ensureHeaderWidget();
    }

    // --- Перехоплення записів у localStorage -------------------------------
    function queueLocalChange(key, value, deleted, previousValue) {
        var prior = pending[key];
        if (deleted) {
            pending[key] = { deleted: true, preBoot: awaitingFirstPull };
        } else {
            var str = String(value);
            if (str.length > MAX_VALUE_BYTES) {
                console.warn('Ключ ' + key + ' завеликий для синхронізації (' + str.length + ' символів) — пропущено');
                return;
            }
            pending[key] = { value: str, deleted: false, preBoot: awaitingFirstPull };
        }
        pending[key].role = getRole();
        if (isCarKey(key) && !deleted) {
            pending[key].baseValue = prior && prior.baseValue !== undefined ? prior.baseValue
                : (meta.carBases[key] !== undefined ? meta.carBases[key] : previousValue);
        }
        // Module save hooks may rewrite a blocked key during a cloud save.
        // Keep it blocked until an archived reconciliation or explicit choice.
        if (prior && prior.blocked) {
            pending[key].blocked = true;
            pending[key].routeLocked = prior.routeLocked;
        }
        savePending();
        schedulePush(PUSH_DEBOUNCE_MS);
    }

    var patched = false;
    function patchStorage() {
        if (patched) return;
        patched = true;

        Storage.prototype.setItem = function (key, value) {
            var isLocal = this === window.localStorage;
            var prev = isLocal ? rawGetItem.call(this, key) : null;
            if (isLocal && prev !== String(value) && typeof window.archiveLocalSiteChange === 'function') {
                window.archiveLocalSiteChange('localStorage', String(key), prev, String(value)).catch(function () {});
            }
            try {
                try {
                    rawSetItem.call(this, key, value);
                } catch (error) {
                    if (!isLocal || applyingRemote || error.name !== 'QuotaExceededError') throw error;
                    saveMeta();
                    rawSetItem.call(this, key, value);
                }
                if (isLocal) delete storageErrors[key];
            } catch (error) {
                if (isLocal) {
                    storageErrors[key] = true;
                    setStatus('Браузер не зберіг частину змін');
                    callIfExists('showDevNotification', ['Не вистачає місця у браузері. Частину змін не збережено. Завантажте резервний JSON перед закриттям сторінки.', '#e74c3c']);
                }
                throw error;
            }

            if (!isLocal || applyingRemote || !isSyncedKey(key)) return;
            var str = String(value);
            if (prev === str) return;
            queueLocalChange(key, str, false, prev);

            if (key === 'saved_documents_v2') scheduleDocPush();
        };

        Storage.prototype.removeItem = function (key) {
            var isLocal = this === window.localStorage;
            var prev = isLocal ? rawGetItem.call(this, key) : null;
            rawRemoveItem.call(this, key);

            if (isLocal && prev !== null && typeof window.archiveLocalSiteChange === 'function') {
                window.archiveLocalSiteChange('localStorage', String(key), prev, null).catch(function () {});
            }

            if (!isLocal || applyingRemote || !isSyncedKey(key) || prev === null) return;
            queueLocalChange(key, undefined, true);
        };

        // clear() на одному ПК не має стирати спільні дані в усіх.
        Storage.prototype.clear = function () {
            var isLocal = this === window.localStorage;
            if (isLocal && typeof window.archiveLocalSiteChange === 'function') {
                localKeys().forEach(function (key) {
                    window.archiveLocalSiteChange('localStorage', key, localGet(key), null).catch(function () {});
                });
            }
            rawClear.call(this);
            if (!isLocal || applyingRemote) return;

            Object.keys(pending).forEach(function (k) { delete pending[k]; });
            meta.keys = {};
            meta.lastRev = 0;
            saveMeta();
            savePending();
            setStatus('offline');
        };
    }

    // --- Відправка змін на сервер ------------------------------------------
    function buildPayload() {
        var changes = {};
        var deletedKeys = [];
        var deletionRoles = {};
        Object.keys(pending).forEach(function (key) {
            var p = pending[key];
            if (!p || p.blocked) return;
            if (p.deleted) {
                deletedKeys.push(key);
                if (p.role) deletionRoles[key] = p.role;
            } else changes[key] = { value: p.value, baseRev: getKeyRev(key), role: p.role };
        });
        return { changes: changes, deletedKeys: deletedKeys, deletionRoles: deletionRoles };
    }

    function schedulePush(delay) {
        if (pushTimer) clearTimeout(pushTimer);
        pushTimer = setTimeout(function () { flushPending(); }, typeof delay === 'number' ? delay : PUSH_DEBOUNCE_MS);
    }

    function fetchWithTimeout(url, options, timeoutMs) {
        var opts = {};
        var src = options || {};
        Object.keys(src).forEach(function (k) { opts[k] = src[k]; });

        var timer = null;
        if (typeof AbortController === 'function') {
            var controller = new AbortController();
            opts.signal = controller.signal;
            timer = setTimeout(function () { controller.abort(); }, timeoutMs);
        }
        return fetch(url, opts).then(function (res) {
            if (timer) clearTimeout(timer);
            return res;
        }, function (err) {
            if (timer) clearTimeout(timer);
            throw err;
        });
    }

    function flushPending() {
        if (manualBackupInProgress || pushInFlight || pullInFlight || awaitingFirstPull) { schedulePush(300); return Promise.resolve(); }

        var payload = buildPayload();
        var changeKeys = Object.keys(payload.changes);
        if (changeKeys.length === 0 && payload.deletedKeys.length === 0) {
            setStatus(Object.keys(pending).some(function (key) { return pending[key].blocked; }) ? 'conflict' : 'ok');
            return Promise.resolve();
        }

        pushInFlight = true;
        setStatus('saving');

        return fetchWithTimeout(SERVER_URL + '/api/shared-state', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                deviceId: deviceId,
                role: getRole(),
                changes: payload.changes,
                deletedKeys: payload.deletedKeys,
                deletionRoles: payload.deletionRoles
            })
        }, PUSH_TIMEOUT_MS).then(function (res) {
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return res.json();
        }).then(async function (data) {
            if (!data || !data.ok || !data.applied) throw new Error('Сервер не підтвердив запис');
            var needRefresh = false;
            // прибираємо з черги лише те, що не змінилося під час запиту
            changeKeys.forEach(function (key) {
                var p = pending[key];
                if (data.applied && Object.prototype.hasOwnProperty.call(data.applied, key) && p && !p.deleted && payload.changes[key] && p.value === payload.changes[key].value) {
                    if (key.startsWith('isolated_car_routes_') && window.hasPendingPrivilegedRouteSave(key)) needRefresh = true;
                    var canonical = data.canonical && data.canonical[key];
                    if (typeof canonical === 'string' && localGet(key) === p.value) {
                        localSet(key, canonical);
                        needRefresh = true;
                    }
                    delete pending[key];
                }
            });
            payload.deletedKeys.forEach(function (key) {
                var p = pending[key];
                if (data.applied && Object.prototype.hasOwnProperty.call(data.applied, key) && p && p.deleted) delete pending[key];
            });

            if (data && data.applied) {
                Object.keys(data.applied).forEach(function (key) {
                    setKeyRev(key, data.applied[key]);
                    if (isCarKey(key) && payload.changes[key]) {
                        var confirmed = (data.canonical && data.canonical[key]) ?? payload.changes[key].value;
                        meta.carBases[key] = confirmed;
                        if (pending[key] && !pending[key].deleted) pending[key].baseValue = confirmed;
                    }
                });
            }

            if (data && data.rejected) {
                Object.keys(data.rejected).forEach(function (key) {
                    var rec = data.rejected[key];
                    if (!rec) return;

                    if (rec.safetyBlocked || rec.routeLocked) {
                        var candidate = pending[key];
                        if (candidate && candidate.value) localSet('__sync_car_conflict_' + key, candidate.value);
                        // Keep the user's text and pending edit until the conflict is resolved.
                        // A safety rejection must never restore stale values over local edits.
                        if (candidate) {
                            candidate.blocked = true;
                            candidate.routeLocked = !!rec.routeLocked;
                        }
                        lastSafetyWarning = rec.routeLocked
                            ? 'Цей рядок маршруту захищено розробником або адміністратором. Ваш варіант збережено у браузері.'
                            : 'Сервер заблокував зміну через розбіжність списків авто. Ваші примітки збережено локально; відкрийте конфлікти синхронізації для перевірки.';
                        setStatus('conflict');
                        return;
                    }

                    var oneKey = {};
                    oneKey[key] = rec;
                    if (isCarKey(key)) {
                        if (applyRemoteKeys(oneKey, false) > 0) needRefresh = true;
                    } else {
                        var latest = pending[key];
                        var sent = payload.changes[key];
                        var hasNewerEdit = latest && !latest.deleted && sent && latest.value !== sent.value;
                        if (latest && !latest.deleted && latest.value !== rec.value) {
                            localSet('__sync_value_conflict_' + key, latest.value);
                            latest.blocked = true;
                            lastSafetyWarning = 'Є конфлікт змін. Ваш варіант збережений у браузері та резервній копії; серверний варіант не перезаписано.';
                            setStatus('conflict');
                            return;
                        }
                        if (!hasNewerEdit) {
                            delete pending[key];
                            if (applyRemoteKeys(oneKey, false) > 0) needRefresh = true;
                        }
                    }
                    setKeyRev(key, rec.rev);
                });
                if (Object.keys(data.rejected).length > 0) setStatus('conflict');
            }

            if (data.rejected && data.rejected.cars_modifications_data &&
                typeof reconcileSafeModificationsRecord === 'function' &&
                await reconcileSafeModificationsRecord(data.rejected.cars_modifications_data)) needRefresh = true;
            if (data.rejected && data.rejected.user_cars_database_v2 &&
                typeof reconcileSafeModificationsRecord === 'function' &&
                await reconcileSafeModificationsRecord(data.rejected.user_cars_database_v2, 'user_cars_database_v2')) needRefresh = true;
            if (typeof reconcileSafeRouteRecords === 'function' && await reconcileSafeRouteRecords(data.rejected)) needRefresh = true;

            // Only a completed GET advances the pull cursor. POST acknowledgements
            // do not include other devices' changes and must never skip them.

            retryDelay = RETRY_MIN_MS;
            saveMeta();
            savePending();

            if (needRefresh) refreshAllViewsSafely();

            if (Object.keys(pending).length > 0) schedulePush(300);
            else if (statusText.indexOf('Конфлікт') === -1) setStatus('ok');
        }).catch(function (err) {
            setStatus('offline');
            schedulePush(retryDelay);
            retryDelay = Math.min(retryDelay * 2, RETRY_MAX_MS);
            console.warn('Синхронізація недоступна, повтор через ' + Math.round(retryDelay / 1000) + ' с', err && err.message);
        }).then(function () {
            pushInFlight = false;
            pullSharedEvent();
        });
    }

    // --- Отримання змін із сервера -----------------------------------------
    function applyRemoteKeys(keys, isFirstPull) {
        applyingRemote = true;
        var changedCount = 0;
        try {
            Object.keys(keys || {}).forEach(function (key) {
                var rec = keys[key];
                if (!rec || !isSyncedKey(key)) return;
                var incoming = Number(rec.rev) || 0;
                if (pending[key] && pending[key].blocked) {
                    var blocked = pending[key];
                    if (((blocked.deleted && rec.deleted) || (!blocked.deleted && !rec.deleted && blocked.value === rec.value))
                        && localGet(key) === (blocked.deleted ? null : blocked.value)) {
                        delete pending[key];
                        setKeyRev(key, incoming);
                        if (isCarKey(key)) meta.carBases[key] = rec.deleted ? null : rec.value;
                    } else setStatus('conflict');
                    return;
                }
                if (pending[key] && incoming <= getKeyRev(key)) return;
                if (pending[key] && !isCarKey(key) && (pending[key].deleted !== !!rec.deleted || (!rec.deleted && pending[key].value !== rec.value))) {
                    localSet('__sync_value_conflict_' + key, pending[key].value);
                    pending[key].blocked = true;
                    setStatus('conflict');
                    return;
                }

                // Recover even ONE locally added vehicle from a known common
                // registry base. Never resurrect a server-deleted base row.
                if (key === 'user_cars_database_v2' && !pending[key] && !rec.deleted &&
                    window.__pmmHadSavedCars && getRole() === 'developer') {
                    var originalRegistry = localGet(key);
                    var originalBase = meta.carBases[key];
                    var additions = registryAdditions(originalRegistry, rec.value, originalBase);
                    if (additions) {
                        // Keep the original local candidate until the normal
                        // reconciliation runs; unrelated changes are not lost.
                        pending[key] = {value: originalRegistry, deleted: false, preBoot: false,
                            baseValue: originalBase, role: 'developer', blocked: true};
                        setStatus('conflict');
                        return;
                    }
                }

                if (pending[key] && !pending[key].deleted && isCarKey(key) && !rec.deleted && typeof rec.value === 'string') {
                    var p = pending[key];
                    var developerEdit = p.role === 'developer' && !!p.baseValue;
                    var merged = key === 'user_cars_database_v2' && p.role === 'developer'
                        ? retainServerRegistry(p.value, rec.value, p.baseValue, false)
                        : key === 'cars_modifications_data'
                        ? mergeCarModifications(p.value, rec.value, p.baseValue, developerEdit)
                        : mergeCarValue(key, p.value, rec.value, p.baseValue, developerEdit && /^(report_data_|equipment_report_data_)/.test(key));
                    if (merged === null) {
                        localSet('__sync_car_conflict_' + key, p.value);
                        p.blocked = true;
                        setStatus('conflict');
                        return;
                    }
                    if (localGet(key) !== merged) { localSet(key, merged); changedCount += 1; }
                    meta.carBases[key] = rec.value;
                    setKeyRev(key, incoming);
                    if (merged === rec.value) delete pending[key];
                    else pending[key] = {value: merged, deleted: false, preBoot: false, baseValue: rec.value, role: p.role};
                    return;
                }

                if (pending[key]) {
                    var edit = pending[key];
                    if (edit.deleted === !!rec.deleted && (edit.deleted || edit.value === rec.value)) delete pending[key];
                    else {
                        edit.blocked = true;
                        setStatus('conflict');
                        return;
                    }
                } else if (!isFirstPull && incoming <= getKeyRev(key)) {
                    return;
                }

                if (rec.deleted) {
                    if (localGet(key) !== null) {
                        localRemove(key);
                        changedCount += 1;
                    }
                } else if (typeof rec.value === 'string') {
                    if (localGet(key) !== rec.value) {
                        localSet(key, rec.value);
                        changedCount += 1;
                    }
                }
                setKeyRev(key, incoming);
                if (isCarKey(key)) meta.carBases[key] = rec.deleted ? null : rec.value;
            });
        } finally {
            applyingRemote = false;
        }
        return changedCount;
    }

    function pullServer(isInitial, failLoudly) {
        if (manualBackupInProgress || pullInFlight || pushInFlight) return Promise.resolve();
        pullInFlight = true;

        var since = isInitial || awaitingFirstPull ? 0 : getLastRev();
        var url = SERVER_URL + '/api/shared-state' + (since > 0 ? '?since=' + since : '');

        return fetchWithTimeout(url, { cache: 'no-store' }, isInitial ? PULL_TIMEOUT_MS : PUSH_TIMEOUT_MS)
            .then(function (res) {
                if (!res.ok) throw new Error('HTTP ' + res.status);
                return res.json();
            })
            .then(function (data) {
                if (typeof data.revision === 'number' && data.revision < getLastRev()) {
                    meta.lastRev = 0;
                    meta.keys = {};
                    awaitingFirstPull = true;
                    if (since > 0) return fetchWithTimeout(SERVER_URL + '/api/shared-state', {cache: 'no-store'}, PULL_TIMEOUT_MS)
                        .then(function (response) { if (!response.ok) throw new Error('HTTP ' + response.status); return response.json(); });
                }
                return data;
            })
            .then(async function (data) {
                // Сумісність зі старим сервером: він повертає { version, storage },
                // новий — { revision, keys }.
                var wasFirstPull = awaitingFirstPull;
                var incomingKeys = data.keys || data.storage || {};
                window.pmmSharedStateSnapshot=Object.assign(window.pmmSharedStateSnapshot||{},incomingKeys);
                var propertiesReconciled = await reconcileSafeModificationsRecord(incomingKeys.cars_modifications_data);
                var registryReconciled = await reconcileSafeModificationsRecord(
                    incomingKeys.user_cars_database_v2 || window.pmmSharedStateSnapshot.user_cars_database_v2,
                    'user_cars_database_v2');
                var routesReconciled = await reconcileSafeRouteRecords(incomingKeys);
                if (incomingKeys.user_cars_database_v2 &&
                    Number(window.pmmSharedStateSnapshot.user_cars_database_v2?.rev) > Number(incomingKeys.user_cars_database_v2.rev)) {
                    incomingKeys.user_cars_database_v2 = window.pmmSharedStateSnapshot.user_cars_database_v2;
                }
                var changed = applyRemoteKeys(incomingKeys, awaitingFirstPull);
                // A conflict can be discovered by applyRemoteKeys itself, not
                // only on the following poll. Reconcile it before advancing.
                if (!registryReconciled && incomingKeys.user_cars_database_v2 &&
                    pending.user_cars_database_v2?.blocked) {
                    registryReconciled = await reconcileSafeModificationsRecord(
                        window.pmmSharedStateSnapshot.user_cars_database_v2,
                        'user_cars_database_v2');
                }
                if (incomingKeys.dev_maintenance_editor_v1) {
                    window.dispatchEvent(new Event('pmm-maintenance-sync'));
                }
                if (Array.isArray(data.activity)) {
                    window.pmmSharedActivity = data.activity;
                    callIfExists('renderPmmSharedActivity');
                }
                if (typeof data.revision === 'number') setLastRev(data.revision);
                else if (typeof data.version === 'number') { /* старий сервер: ревізій немає */ }

                // Якщо на клієнті є локальні спільні дані (реєстр авто, звіти, модифікації),
                // яких ще немає на сервері — ставимо їх у чергу відправки, щоб вони завантажились на сервер
                if (awaitingFirstPull) {
                    var localAll = localKeys();
                    localAll.forEach(function (k) {
                        if (!isSyncedKey(k)) return;
                        if (!incomingKeys[k] && !pending[k]) {
                            var val = localGet(k);
                            if (val !== null && val !== undefined) {
                                // Older local-only records have no attributable author.
                                pending[k] = { value: String(val), deleted: false, preBoot: false, role: 'user' };
                            }
                        }
                    });
                }

                var shouldRefresh = (changed > 0) || isInitial || propertiesReconciled || registryReconciled || routesReconciled;
                awaitingFirstPull = false;
                if (wasFirstPull || shouldRefresh || Object.keys(incomingKeys).length || getLastRev() !== since || storageErrors[META_KEY] || storageErrors[PENDING_KEY]) {
                    saveMeta();
                    savePending();
                }

                if (shouldRefresh) refreshAllViewsSafely();
                setStatus(Object.keys(pending).some(function (key) { return pending[key].blocked; }) ? 'conflict' : 'ok');
                if (Object.keys(pending).length > 0) schedulePush(200);
                if (typeof data.filesVersion === 'number') return pullDocsIfNewer(data.filesVersion, wasFirstPull);
            })
            .catch(function () {
                setStatus('offline');
                if(failLoudly)throw new Error('Не вдалося отримати номери зі спільної бази. Перевірте інтернет і повторіть пошук.');
            })
            .finally(function () {
                pullInFlight = false;
                pullSharedEvent();
            });
    }

    // --- Документи (IndexedDB) ---------------------------------------------
    var documentPending = readJSON('__sync_doc_pending_v1', {}) || {};
    var docPushTimer = null;
    var docPushPromise = null;
    var docRetryDelay = RETRY_MIN_MS;
    function saveDocumentPending() { writeJSON('__sync_doc_pending_v1', documentPending); }
    function fingerprintFile(file) {
        var value = String(file.fileName || '') + '|' + String(file.fileDataUrl || '');
        var a = 2166136261, b = 3339675911;
        for (var i = 0; i < value.length; i++) { a = Math.imul(a ^ value.charCodeAt(i), 16777619); b = Math.imul(b ^ value.charCodeAt(i), 2246822519); }
        return value.length + '|' + (a >>> 0).toString(16) + (b >>> 0).toString(16);
    }
    function queueDocument(id, deleted) {
        var info = readJSON(IDB_META_KEY, {}) || {};
        var previous = documentPending[id];
        documentPending[id] = { deleted: !!deleted, token: Date.now() + '_' + Math.random(),
            baseRev: previous ? previous.baseRev : Number(info.revisions && info.revisions[id]) || 0 };
        saveDocumentPending();
        setStatus('saving');
        scheduleDocPush();
    }
    window.addEventListener('pmm-document-changed', function (event) {
        if (event.detail && event.detail.id) queueDocument(event.detail.id, event.detail.deleted);
    });
    function scheduleDocPush(delay) {
        if (docPushTimer) clearTimeout(docPushTimer);
        docPushTimer = setTimeout(function () { pushChangedDocs(false); }, typeof delay === 'number' ? delay : DOC_DEBOUNCE_MS);
    }
    function pushChangedDocs(isFullPush) {
        if (docPushPromise) return docPushPromise;
        if (manualBackupInProgress || awaitingFirstPull || filesInFlight) { scheduleDocPush(500); return Promise.resolve(); }
        if (typeof window.exportAllDocsFromIndexedDB !== 'function' || !isAdminRole()) return Promise.resolve();
        var metadataKeys = Object.keys(pending).filter(function (key) { return key === 'saved_documents_v2' || key.indexOf('car_folder_') === 0; });
        if (metadataKeys.some(function (key) { return pending[key].blocked; })) return Promise.resolve();
        if (metadataKeys.length) { scheduleDocPush(500); return Promise.resolve(); }
        docPushPromise = Promise.resolve(window.exportAllDocsFromIndexedDB()).then(function (files) {
            var info = readJSON(IDB_META_KEY, {}) || {};
            if (!info.fingerprints) info.fingerprints = {};
            if (!info.revisions) info.revisions = {};
            if (isFullPush) files.forEach(function (file) {
                if (!documentPending[file.id] && info.fingerprints[file.id] !== fingerprintFile(file)) queueDocument(file.id, false);
            });
            var batch = JSON.parse(JSON.stringify(documentPending));
            var byId = {};
            files.forEach(function (file) { byId[file.id] = file; });
            var changed = [], deleted = [];
            Object.keys(batch).forEach(function (id) {
                if (batch[id].blocked) return;
                if (batch[id].deleted) deleted.push({ id: id, baseRev: batch[id].baseRev });
                else if (byId[id]) changed.push(Object.assign({}, byId[id], { baseRev: batch[id].baseRev }));
                // A missing local file is an error, never an inferred deletion.
            });
            if (!changed.length && !deleted.length) return;
            return fetchWithTimeout(SERVER_URL + '/api/shared-idb', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: getRole(), files: changed, deletedFileIds: deleted })
            }, DOCS_TIMEOUT_MS).then(function (response) {
                if (!response.ok) throw new Error('HTTP ' + response.status);
                return response.json();
            }).then(function (data) {
                if (!data.ok || !data.applied) throw new Error('Сервер ще не підтвердив надійне збереження файлів');
                // Reload: a concurrent GET may have learned newer revisions.
                info = readJSON(IDB_META_KEY, {}) || {};
                if (!info.fingerprints) info.fingerprints = {};
                if (!info.revisions) info.revisions = {};
                Object.keys(data.applied).forEach(function (id) {
                    info.revisions[id] = Math.max(Number(info.revisions[id]) || 0, Number(data.applied[id]) || 0);
                    if (documentPending[id] && batch[id] && documentPending[id].token === batch[id].token) {
                        if (batch[id].deleted) delete info.fingerprints[id];
                        else if (byId[id]) info.fingerprints[id] = fingerprintFile(byId[id]);
                        delete documentPending[id];
                    } else if (documentPending[id]) documentPending[id].baseRev = info.revisions[id];
                });
                Object.keys(data.rejected || {}).forEach(function (id) {
                    if (documentPending[id]) documentPending[id].blocked = true;
                    lastSafetyWarning = 'Конфлікт документа: локальний файл збережено, автоматичну заміну серверного файлу зупинено.';
                });
                writeJSON(IDB_META_KEY, info);
                saveDocumentPending();
                docRetryDelay = RETRY_MIN_MS;
                setStatus(Object.keys(data.rejected || {}).length ? 'conflict' : 'ok');
                if (Object.keys(documentPending).some(function (id) { return !documentPending[id].blocked; })) scheduleDocPush(300);
            });
        }).catch(function (error) {
            setStatus('offline');
            scheduleDocPush(docRetryDelay);
            docRetryDelay = Math.min(docRetryDelay * 2, RETRY_MAX_MS);
            if (isFullPush) throw error;
        }).finally(function () { docPushPromise = null; });
        return docPushPromise;
    }
    // Searches on another device must hydrate all report keys, even when its revision cursor is already current.
    window.refreshPmmSharedState = async function () {
        var deadline=Date.now()+25000;
        while(pullInFlight||pushInFlight||manualBackupInProgress){
            if(Date.now()>deadline)throw new Error('Синхронізація ще триває. Спробуйте пошук повторно.');
            await new Promise(function(resolve){setTimeout(resolve,100);});
        }
        await pullServer(true,true);
    };

    window.refreshPmmSharedDocuments = function () {
        return pullDocsIfNewer(0, true);
    };

    function pullDocsIfNewer(serverVersion, force) {
        if (typeof window.restoreAllDocsToIndexedDB !== 'function' || filesInFlight || docPushPromise) return Promise.resolve();
        var initialInfo = readJSON(IDB_META_KEY, {}) || {};
        if (!force && serverVersion <= (Number(initialInfo.version) || 0)) return Promise.resolve();
        filesInFlight = true;
        return fetchWithTimeout(SERVER_URL + '/api/shared-idb', { cache: 'no-store' }, DOCS_TIMEOUT_MS).then(function (response) {
            if (!response.ok) throw new Error('HTTP ' + response.status);
            return response.json();
        }).then(async function (data) {
            var local = await window.exportAllDocsFromIndexedDB();
            var byId = {}, serverIds = {};
            local.forEach(function (file) { byId[file.id] = file; });
            var info = readJSON(IDB_META_KEY, {}) || {};
            if (!info.fingerprints) info.fingerprints = {};
            if (!info.revisions) info.revisions = {};
            var restore = [];
            (data.files || []).forEach(function (file) {
                serverIds[file.id] = true;
                var existing = byId[file.id];
                var remoteFingerprint = file.deleted ? null : fingerprintFile(file);
                var queued = documentPending[file.id];
                if (queued) {
                    if (queued.blocked && ((queued.deleted && file.deleted && !existing)
                        || (!queued.deleted && !file.deleted && existing && fingerprintFile(existing) === remoteFingerprint))) {
                        delete documentPending[file.id];
                    } else return;
                }
                if (existing && fingerprintFile(existing) !== remoteFingerprint && info.fingerprints[file.id] !== fingerprintFile(existing)) {
                    // An old / offline browser has an unacknowledged local file.
                    queueDocument(file.id, false);
                    if (!info.fingerprints[file.id]) documentPending[file.id].blocked = true;
                    return;
                }
                info.revisions[file.id] = Number(file.rev) || 0;
                if ((!file.deleted && (!existing || fingerprintFile(existing) !== remoteFingerprint)) || (file.deleted && existing)) restore.push(file);
                if (file.deleted) delete info.fingerprints[file.id];
                else info.fingerprints[file.id] = remoteFingerprint;
            });
            await window.restoreAllDocsToIndexedDB(restore, true);
            // Only GET advances the file cursor; POST must not skip other PCs.
            info.version = Number(data.version) || 0;
            writeJSON(IDB_META_KEY, info);
            local.forEach(function (file) { if (!serverIds[file.id] && !documentPending[file.id]) queueDocument(file.id, false); });
            saveDocumentPending();
            if (Object.keys(documentPending).length) scheduleDocPush();
            callIfExists('renderDocumentsMainView');
        }).catch(function () { setStatus('offline'); }).finally(function () { filesInFlight = false; });
    }

    // --- Перемалювання інтерфейсу ------------------------------------------
    function callIfExists(name, args) {
        try {
            var fn = window[name];
            if (typeof fn === 'function') {
                fn.apply(window, args || []);
                return true;
            }
        } catch (err) {
            console.warn('Помилка оновлення "' + name + '":', err);
        }
        return false;
    }

    function captureFocus() {
        var el = document.activeElement;
        if (!el) return null;
        var tag = (el.tagName || '').toUpperCase();
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') return null;
        if (!el.id) return null;

        var start = null;
        var end = null;
        try { start = el.selectionStart; end = el.selectionEnd; } catch (e) {}
        return { id: el.id, start: start, end: end };
    }

    function restoreFocus(info) {
        if (!info) return;
        var el = document.getElementById(info.id);
        if (!el || el.disabled) return;
        try {
            el.focus({ preventScroll: true });
            if (info.start !== null && typeof el.setSelectionRange === 'function') {
                el.setSelectionRange(info.start, info.end);
            }
        } catch (e) {}
    }

    function refreshAllViewsSafely() {
        if (typeof document === 'undefined' || !document.body) return;
        var focusInfo = captureFocus();
        // Navigation renders the selected table with current storage when it opens.
        function visible(id) {
            // Report save hooks can read populated inputs even while another tab is active.
            if (id === 'equipment-report' || id === 'report') return true;
            var section = document.getElementById(id + '-view');
            return !section || !section.classList || section.classList.contains('active');
        }

        callIfExists('reloadCarsFromStorage');
        callIfExists('loadCarsModifications');
        callIfExists('initCardPeriodsSelect');
        callIfExists('initPeriodDropdown');
        callIfExists('initEqReportPeriodDropdown');

        var period = readActiveReportPeriod();
        if (period !== undefined) callIfExists('populatePeriodDropdown', [period]);
        else callIfExists('populatePeriodDropdown');

        callIfExists('populateCarSelector');
        if (visible('base')) callIfExists('renderCarsTable');
        if (visible('card')) callIfExists('loadCarDataForActivePeriod');
        if (visible('report')) callIfExists('renderReportTable');
        if (visible('report')) callIfExists('updateReportTotals');
        if (visible('equipment-report')) callIfExists('renderEquipmentReportView');
        if (visible('equipment-report')) callIfExists('updateEquipmentReportTotals');
        if (visible('subdivisions')) callIfExists('renderSubdivisionsView');
        // All categories share a wrapper; redraw only the selected one.
        if (visible('generators') && !callIfExists('switchEquipmentTab', [typeof currentEquipmentTabName !== 'undefined' ? currentEquipmentTabName : 'generators'])) {
            callIfExists('renderGeneratorsView');
        }
        if (visible('aggregates-calc')) callIfExists('refreshAggregatesEquipmentList');
        callIfExists('refreshAggregateWorkSheet');
        if (visible('destroyed')) callIfExists('renderDestroyedEquipmentView');
        if (visible('car-details') && window.activeReportCarId) callIfExists('renderCarDetailsData');
        if (visible('documents')) callIfExists('renderDocumentsMainView');
        if (visible('dev-panel') && getRole() === 'developer') callIfExists('renderDeveloperPanel');
        callIfExists('updateEnvelopeBlinkState');
        callIfExists('applyReportRolePermissions');
        callIfExists('updateRoleUI');

        restoreFocus(focusInfo);
    }

    // --- Публічний API ------------------------------------------------------
    window.forcePushAllDataToServer = function (showNotification) {
        if (manualSavePromise) return manualSavePromise;
        manualBackupInProgress = true;
        lastSafetyWarning = '';
        setStatus('saving');

        var period = null;
        try {
            if (typeof window.getStrictActivePeriod === 'function') period = window.getStrictActivePeriod();
        } catch (e) {}
        var card = document.getElementById('card-view');
        if (card && (card.classList.contains('active') || card.style.display === 'block')) {
            callIfExists('saveCarRoutesForPeriod', period ? [period] : []);
        }
        callIfExists('saveDocumentEditorDraft');

        [['report-view', 'saveCurrentReportSilently'], ['equipment-report-view', 'saveCurrentEquipmentReportSilently'],
            ['aggregates-calc-view', 'saveAggCalcState']].forEach(function (entry) {
            var section = document.getElementById(entry[0]);
            if (section && (section.classList.contains('active') || section.style.display === 'block')) callIfExists(entry[1]);
        });

        // Saving to the shared site does not download files onto the computer.
        // Local history remains a recovery aid; GitHub is server-side persistence.
        var serverBackup = false;
        manualSavePromise = Promise.resolve().then(async function () {
            manualBackupInProgress = false;
            var deadline = Date.now() + 25000;
            while (pushInFlight || pullInFlight || filesInFlight || awaitingFirstPull) {
                if (Date.now() >= deadline) throw new Error('Сервер ще не відповів');
                await new Promise(function (resolve) { setTimeout(resolve, 100); });
            }
            // Retry safe vehicle changes against the current server records.
            return typeof window.reconcilePmmModificationsConflict === 'function'
                ? window.reconcilePmmModificationsConflict() : undefined;
        }).then(function () {
            return flushPending();
        })
            .then(function () { return pushChangedDocs(true); })
            .then(function () {
                return fetchWithTimeout(SERVER_URL + '/api/shared-backup', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ role: getRole(), deviceId: deviceId })
                }, DOCS_TIMEOUT_MS).then(function (res) {
                    if (!res.ok) throw new Error('HTTP ' + res.status);
                    return res.json();
                }).then(function (data) { serverBackup = !!(data && data.ok); }).catch(function () {});
            })
            .then(function () {
                var left = Object.keys(pending).length + Object.keys(documentPending).length;
                var hasConflicts = Object.keys(pending).some(function (key) { return pending[key].blocked; }) || Object.keys(documentPending).some(function (id) { return documentPending[id].blocked; });
                var hasStorageErrors = Object.keys(storageErrors).length > 0;
                setStatus(lastSafetyWarning || hasConflicts ? 'conflict' : (left > 0 ? 'saving' : (serverBackup ? 'ok' : 'offline')));
                if (!showNotification) return;

                var msg = lastSafetyWarning || (hasConflicts ? 'Є конфлікт. Ваш варіант збережено локально; серверний варіант не перезаписано.'
                    : hasStorageErrors ? 'Браузер не зміг зберегти частину змін.'
                    : left > 0 ? 'Частина змін ще у черзі — збереження на сайт не завершено.'
                    : serverBackup ? 'Дані збережено на сайті та доступні всім користувачам.' : 'Збереження на сайті не підтверджено.');
                msg += serverBackup ? ' Серверна резервна копія створена.' : ' Серверну резервну копію не підтверджено.';
                var color = left > 0 || lastSafetyWarning || hasStorageErrors || !serverBackup ? '#d97706' : '#27ae60';
                if (!callIfExists('showDevNotification', [msg, color])) alert(msg);
            }).catch(function (error) {
                setStatus('offline');
                var msg = 'Збереження на сайт не завершено: ' + error.message + '. Зміни залишилися в черзі для повторного надсилання.';
                if (!callIfExists('showDevNotification', [msg, '#e74c3c'])) alert(msg);
            }).finally(function () {
                manualBackupInProgress = false;
                manualSavePromise = null;
            });
        return manualSavePromise;
    };

    window.syncDebug = function () {
        var rows = [];
        var names = {};

        Object.keys(meta.keys).forEach(function (k) { names[k] = true; });
        Object.keys(pending).forEach(function (k) { names[k] = true; });
        localKeys().forEach(function (k) { if (isSyncedKey(k)) names[k] = true; });

        Object.keys(names).sort().forEach(function (key) {
            var local = localGet(key);
            var p = pending[key];
            rows.push({
                key: key,
                local_chars: local === null ? '(немає)' : local.length,
                server_rev: getKeyRev(key),
                черга: p ? (p.deleted ? 'ВИДАЛИТИ' : 'надіслати') : '—'
            });
        });

        if (console.table) console.table(rows);

        var info = {
            deviceId: deviceId,
            role: getRole(),
            lastRev: getLastRev(),
            статус: statusText,
            у_черзі: Object.keys(pending).length,
            сервер: SERVER_URL
        };
        console.log('Стан синхронізації:', info);
        return info;
    };

    // A visible review is required for genuinely different versions. Never
    // clear a blocked outbox or choose the server merely to turn the dot green.
    window.inspectPmmSyncConflicts = async function (includeFiles) {
        var response = await fetchWithTimeout(SERVER_URL + '/api/shared-state', {cache: 'no-store'}, PULL_TIMEOUT_MS);
        if (!response.ok) throw new Error('Сервер недоступний: HTTP ' + response.status);
        var state = await response.json();
        var result = [];
        Object.keys(pending).forEach(function (key) {
            var p = pending[key];
            if (!p.blocked) return;
            var remote = state.keys[key] || {deleted: true, rev: 0};
            var item = {kind: 'key', id: key, local: {value: p.value, deleted: !!p.deleted}, remote: remote};
            item.canMerge = conflictMergeValue(item, p) !== null;
            result.push(item);
        });
        if (includeFiles !== false && Object.keys(documentPending).some(function (id) { return documentPending[id].blocked; })) {
            var filesResponse = await fetchWithTimeout(SERVER_URL + '/api/shared-idb', {cache: 'no-store'}, DOCS_TIMEOUT_MS);
            if (!filesResponse.ok) throw new Error('Не вдалося перевірити документи');
            var files = (await filesResponse.json()).files || [];
            var local = await window.exportAllDocsFromIndexedDB();
            Object.keys(documentPending).forEach(function (id) {
                var p = documentPending[id];
                if (!p.blocked) return;
                result.push({kind: 'file', id: id, token: p.token,
                    local: {deleted: !!p.deleted, file: local.find(function (file) {return file.id === id;})},
                    remote: files.find(function (file) {return file.id === id;}) || {id: id, deleted: true, rev: 0}});
            });
        }
        return {conflicts: result, queued: Object.keys(pending).length + Object.keys(documentPending).length,
            warning: lastSafetyWarning || window.localBackupFailure || '', canUpload: isAdminRole()};
    };
    window.reconcilePmmModificationsConflict = async function () {
        if (!isAdminRole() || !['cars_modifications_data', 'user_cars_database_v2'].some(function (key) {
            return pending[key] && pending[key].blocked;
        })) return;
        var report = await window.inspectPmmSyncConflicts(false);
        var registry = report.conflicts.find(function (entry) { return entry.kind === 'key' && entry.id === 'user_cars_database_v2'; });
        if (registry && await reconcileSafeModificationsRecord(registry.remote, registry.id)) refreshAllViewsSafely();
        var item = report.conflicts.find(function (entry) { return entry.id === 'cars_modifications_data' && entry.canMerge; });
        if (item) await window.resolvePmmSyncConflict(item, 'merge');
    };

    // Explicitly resolve only a registration number on a uniquely matched
    // placeholder entry. Neither registry ID nor any other field is changed.
    function registryNumberCorrections(item) {
        if (!item || item.kind !== 'key' || item.id !== 'user_cars_database_v2' ||
            item.local.deleted || item.remote.deleted) return [];
        try {
            const local = JSON.parse(item.local.value), remote = JSON.parse(item.remote.value);
            if (![local, remote].every(rows => Array.isArray(rows) && rows.every(r => r && r.id != null) &&
                new Set(rows.map(r=>String(r.id))).size === rows.length)) return [];
            const vin = row => String(row.vin || '').trim().toUpperCase();
            const model = row => String(row.model || '').trim().toUpperCase().replace(/\s+/g,'');
            const plate = row => String(row.plate || '').trim().toUpperCase().replace(/\s+/g,'')
                .replace(/[АВЕКМНОРСТХІ]/g,ch=>({'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','С':'C','Т':'T','Х':'X','І':'I'})[ch]);
            const placeholder = row => /^NEW\s*\d+$/i.test(String(row.plate || '').trim());
            const results = [];
            for (const car of local) {
                const v = vin(car);
                if (!/^[A-Z0-9]{17}$/.test(v) || placeholder(car) || !plate(car) || !model(car)) continue;
                if (local.filter(r=>vin(r)===v).length !== 1) continue;
                const matches = remote.filter(r=>vin(r)===v);
                if (matches.length !== 1) continue;
                const saved = matches[0];
                if (!placeholder(saved) || model(car)!==model(saved) ||
                    remote.some(r=>r!==saved && plate(r)===plate(car)) ||
                    local.some(r=>r!==car && plate(r)===plate(car))) continue;
                results.push({localId:car.id, serverId:saved.id, from:saved.plate, to:car.plate, model:car.model});
            }
            return results;
        } catch (_) { return []; }
    }
    window.pmmRegistryNumberCorrections = registryNumberCorrections;
    // Explicit developer repair of a server placeholder by unique VIN. This
    // does not require the browser which originally created the pending row.
    function registryServerNumberPlan(keys, request) {
        const registry='user_cars_database_v2', properties='cars_modifications_data';
        const norm=x=>String(x??'').trim().toUpperCase().replace(/\s+/g,'');
        const normPlate=x=>norm(x).replace(/[АВЕКМНОРСТХІ]/g,ch=>({'А':'A','В':'B','Е':'E','К':'K','М':'M','Н':'H','О':'O','Р':'P','С':'C','Т':'T','Х':'X','І':'I'})[ch]);
        const vin=norm(request.vin), old=String(request.from??'').trim(), plate=String(request.to??'').trim(), model=norm(request.model);
        if(!/^[A-Z0-9]{17}$/.test(vin)||!/^NEW\s*\d+$/i.test(old)||!plate||!model||/^NEW\s*\d+$/i.test(plate)||plate.length>60)
            throw new Error('Вкажіть точний VIN, модель, старий номер NEW та новий номер.');
        const base=keys[registry], mod=keys[properties];
        if(!base||base.deleted) throw new Error('Реєстр на сервері недоступний.');
        const rows=JSON.parse(base.value), mods=mod&&!mod.deleted?JSON.parse(mod.value):{};
        if(!Array.isArray(rows)||!rows.every(r=>r&&r.id!=null)||new Set(rows.map(r=>String(r.id))).size!==rows.length||!mods||typeof mods!=='object'||Array.isArray(mods))
            throw new Error('Неприпустимий формат реєстру. Зміни не записані.');
        const matches=rows.filter(r=>norm(r.vin)===vin);
        if(matches.length!==1) throw new Error('На сервері немає єдиного запису з цим VIN. Зміни не записані.');
        const row=matches[0], overlay=mods[row.id]||{};
        if(norm(row.model)!==model||(overlay.model!==undefined&&norm(overlay.model)!==model)||(overlay.vin!==undefined&&norm(overlay.vin)!==vin))
            throw new Error('VIN або модель в характеристиках не збігаються. Зміни не записані.');
        const expectedId=Number(old.replace(/^NEW\s*/i,''));
        if(!Number.isSafeInteger(expectedId)||Number(row.id)!==expectedId) throw new Error('Інший ID серверного запису: '+row.id+'. Зміни не записані.');
        const valid=x=>normPlate(x)===normPlate(old)||normPlate(x)===normPlate(plate);
        if(!valid(row.plate)||(overlay.plate!==undefined&&normPlate(overlay.plate)&&!valid(overlay.plate)))
            throw new Error('Поточний номер відрізняється від очікуваного: реєстр «'+String(row.plate??'')+'», характеристики «'+String(overlay.plate??'')+'». Зміни не записані.');
        if(rows.some(r=>r!==row&&(normPlate(r.plate)===normPlate(plate)||normPlate(mods[r.id]?.plate)===normPlate(plate)||norm(mods[r.id]?.vin)===vin)))
            throw new Error('Новий номер або VIN вже належить іншому запису. Зміни не записані.');
        const changes={};
        if(row.plate!==plate) changes[registry]={value:JSON.stringify(rows.map(r=>r===row?{...r,plate}:r)),baseRev:Number(base.rev)||0,role:'developer'};
        if(overlay.plate!==undefined&&overlay.plate!==plate) changes[properties]={value:JSON.stringify({...mods,[row.id]:{...overlay,plate}}),baseRev:Number(mod.rev)||0,role:'developer'};
        return {changes,id:row.id,plate,model:row.model};
    }
    window.pmmRepairServerRegistryNumber=async function(request){
        if(getRole()!=='developer') throw new Error('Потрібен доступ Розробника.');
        if(manualBackupInProgress) throw new Error('Триває інша ручна операція.');
        if(typeof window.archiveLocalSiteChange!=='function') throw new Error('Історія змін недоступна.');
        manualBackupInProgress=true;
        let ownPush=false;
        async function read(){
            const res=await fetchWithTimeout(SERVER_URL+'/api/shared-state',{cache:'no-store'},PULL_TIMEOUT_MS);
            if(!res.ok) throw new Error('Сервер недоступний.');
            return (await res.json()).keys||{};
        }
        try{
            const deadline=Date.now()+60000;
            while(pullInFlight||pushInFlight){
                if(Date.now()>deadline) throw new Error('Фоновий запит не завершено.');
                await new Promise(resolve=>setTimeout(resolve,100));
            }
            if(getRole()!=='developer') throw new Error('Потрібен доступ Розробника.');
            pushInFlight=ownPush=true;
            const keys=await read(), plan=registryServerNumberPlan(keys,request);
            if(Object.keys(plan.changes).length){
                for(const key of Object.keys(plan.changes)) await window.archiveLocalSiteChange('server-registry-number-correction',key,keys[key].value,plan.changes[key].value);
                if(getRole()!=='developer') throw new Error('Потрібен доступ Розробника.');
                const res=await fetchWithTimeout(SERVER_URL+'/api/shared-state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({deviceId,role:'developer',changes:plan.changes,deletedKeys:[]})},PUSH_TIMEOUT_MS);
                if(!res.ok) throw new Error('Сервер не підтвердив запис.');
                const ack=await res.json();
                if(!ack.ok) throw new Error('Сервер відхилив запис.');
            }
            const verified=await read(), after=registryServerNumberPlan(verified,request);
            if(Object.keys(after.changes).length||String(after.id)!==String(plan.id)) throw new Error('Не всі зміни підтверджені сервером. Повторіть перевірку.');
            return {correctedNumber:after.plate,serverId:after.id};
        }finally{if(ownPush)pushInFlight=false;manualBackupInProgress=false;pullSharedEvent();}
    };
    window.pmmResolveRegistryNumber = async function (item, correction) {
        const key = 'user_cars_database_v2';
        if (getRole() !== 'developer') throw new Error('Потрібен доступ Розробника.');
        if (manualBackupInProgress) throw new Error('Триває інша ручна операція. Повторіть після завершення.');
        const p = pending[key];
        const matches = registryNumberCorrections(item);
        const selected = matches.find(r=>String(r.localId)===String(correction.localId) &&
            String(r.serverId)===String(correction.serverId) && r.from===correction.from && r.to===correction.to);
        if (!selected || !p || !p.blocked || p.deleted || p.value!==item.local.value ||
            localGet(key)!==p.value) throw new Error('Дані змінилися. Оновіть перевірку.');
        if (typeof window.archiveLocalSiteChange!=='function') throw new Error('Історія змін недоступна.');
        // Reserve the next mutation slot before waiting. Polling cannot start
        // another request ahead of this explicitly selected correction.
        manualBackupInProgress = true;
        let ownPush = false;
        try {
            const deadline=Date.now()+60000;
            while (pullInFlight || pushInFlight) {
                if (Date.now()>deadline) throw new Error('Сервер не завершив фоновий запит. Повторіть після оновлення сторінки.');
                await new Promise(resolve=>setTimeout(resolve,100));
            }
            if (pending[key]!==p || p.value!==item.local.value || localGet(key)!==p.value || getRole()!=='developer')
                throw new Error('Локальні дані змінилися. Оновіть перевірку.');
            pushInFlight = ownPush = true;
            const check = await fetchWithTimeout(SERVER_URL+'/api/shared-state',{cache:'no-store'},PULL_TIMEOUT_MS);
            if (!check.ok) throw new Error('Сервер недоступний.');
            const fresh = (await check.json()).keys?.[key];
            if (!fresh || fresh.deleted || typeof fresh.value!=='string')
                throw new Error('Серверні дані недоступні.');
            const stillValid=registryNumberCorrections(Object.assign({},item,{remote:fresh})).some(r=>
                String(r.localId)===String(selected.localId) && String(r.serverId)===String(selected.serverId) &&
                r.from===selected.from && r.to===selected.to);
            if (!stillValid) throw new Error('Вибраний запис на сервері змінився. Оновіть перевірку.');
            const rows = JSON.parse(fresh.value);
            const value = JSON.stringify(rows.map(row=>String(row.id)===String(selected.serverId)
                ? Object.assign({},row,{plate:selected.to}) : row));
            await window.archiveLocalSiteChange('registry-number-correction',key,p.value,fresh.value);
            if (pending[key]!==p || p.value!==item.local.value || localGet(key)!==p.value || getRole()!=='developer')
                throw new Error('Локальні дані змінилися. Оновіть перевірку.');
            const changes = {};
            changes[key] = {value,baseRev:Number(fresh.rev)||0,role:'developer'};
            const response=await fetchWithTimeout(SERVER_URL+'/api/shared-state',{
                method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify({deviceId,role:'developer',changes,deletedKeys:[]})
            },PUSH_TIMEOUT_MS);
            if (!response.ok) throw new Error('Сервер не підтвердив запис.');
            const data=await response.json();
            if (!data.ok || !Object.prototype.hasOwnProperty.call(data.applied||{},key)) throw new Error('Сервер відхилив зміну. Оновіть перевірку.');
            const confirmed=typeof data.canonical?.[key]==='string'?data.canonical[key]:value;
            if (!JSON.parse(confirmed).some(r=>String(r.id)===String(selected.serverId)&&r.plate===selected.to))
                throw new Error('Сервер не підтвердив новий номер.');
            window.pmmSharedStateSnapshot=Object.assign(window.pmmSharedStateSnapshot||{},
                {[key]:{value:confirmed,rev:Number(data.applied[key])||0,deleted:false}});
            // Preserve the blocked local record, including its own ID and all
            // associated history. Do not choose either registry wholesale.
            return {correctedNumber:selected.to};
        } finally {if(ownPush)pushInFlight=false;manualBackupInProgress=false;pullSharedEvent();}
    };

    window.resolvePmmSyncConflict = async function (item, choice) {
        if (choice !== 'local' && choice !== 'server' && choice !== 'merge') throw new Error('Невідомий вибір');
        if (choice !== 'server' && !isAdminRole()) throw new Error('Для запису на сайт увійдіть як адмін або розробник');
        function checkCurrent() {
            var p = item.kind === 'key' ? pending[item.id] : documentPending[item.id];
            if (!p || !p.blocked || (item.kind === 'key' ? p.value !== item.local.value || !!p.deleted !== item.local.deleted : p.token !== item.token)) {
                throw new Error('Дані вже змінилися. Оновіть список конфліктів перед вибором.');
            }
            if (item.kind === 'key' && localGet(item.id) !== (p.deleted ? null : p.value)) throw new Error('Локальні дані змінилися в іншій вкладці. Оновіть список.');
            return p;
        }
        var current = checkCurrent();
        var mergedValue = choice === 'merge' ? conflictMergeValue(item, current) : null;
        var additions = null;
        if (choice === 'merge' && mergedValue === null) throw new Error('Є різні зміни одного поля. Потрібна перевірка обох версій.');
        if (choice === 'local' && item.kind === 'key' && item.id === 'cars_modifications_data' && !item.local.deleted && !item.remote.deleted) {
            mergedValue = retainServerModifications(item.local.value, item.remote.value);
        }
        if (choice === 'local' && item.kind === 'key' && item.id === 'user_cars_database_v2' && !item.local.deleted && !item.remote.deleted) {
            mergedValue = retainServerRegistry(item.local.value, item.remote.value, current.baseValue, true);
            if (mergedValue === null) {
                additions = registryAdditions(item.local.value, item.remote.value, current.baseValue);
                if (!additions) throw new Error('Не вдалося однозначно зіставити авто за VIN або номером. Реєстр збережено в обох версіях.');
            }
        }
        if (typeof window.archiveLocalSiteChange !== 'function') throw new Error('Модуль історії змін недоступний');
        await window.archiveLocalSiteChange('conflict-review', item.id, JSON.stringify(item.local), JSON.stringify(item.remote));
        var p = checkCurrent();
        if (additions) {
            if (!isAdminRole()) throw new Error('Для запису на сайт увійдіть як адмін або розробник');
            if (pushInFlight || awaitingFirstPull) throw new Error('Триває синхронізація. Повторіть збереження після її завершення.');
            pushInFlight = true;
            try {
                // Submit only new rows on top of the reviewed server revision.
                // Keep the original blocked candidate for any remaining differences.
                var changes = {};
                var role = getRole();
                changes[item.id] = {value: additions.value, baseRev: Number(item.remote.rev) || 0, role: role};
                var response = await fetchWithTimeout(SERVER_URL + '/api/shared-state', {
                    method: 'POST', headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({deviceId: deviceId, role: role, changes: changes, deletedKeys: []})
                }, PUSH_TIMEOUT_MS);
                if (!response.ok) throw new Error('Сайт не підтвердив додавання авто. Код відповіді ' + response.status + '.');
                var result = await response.json();
                if (!result.ok || !Object.prototype.hasOwnProperty.call(result.applied || {}, item.id)) {
                    throw new Error('Сайт не підтвердив додавання авто. Оновіть перевірку та повторіть збереження.');
                }
                return {addedVehicles: additions.count};
            } finally {
                pushInFlight = false;
                pullSharedEvent();
            }
        }
        if (item.kind === 'key') {
            // Preserve the local candidate even when the server is selected.
            if (!item.local.deleted) localSet('__sync_value_conflict_' + item.id, item.local.value);
            setKeyRev(item.id, Number(item.remote.rev) || 0);
            if (choice === 'server') {
                if (item.remote.deleted) localRemove(item.id); else localSet(item.id, item.remote.value);
                delete pending[item.id];
            } else {
                if (mergedValue !== null) {
                    // Archive above completed before replacing the local overlay.
                    localSet(item.id, mergedValue);
                    if (localGet(item.id) !== mergedValue) throw new Error('Браузер не зберіг об’єднані дані. Конфлікт залишено для перевірки.');
                    p.value = mergedValue;
                }
                p.blocked = false;
                p.role = getRole();
                delete p.routeLocked;
                if (isCarKey(item.id)) p.baseValue = item.remote.deleted ? null : item.remote.value;
            }
            if (isCarKey(item.id)) meta.carBases[item.id] = item.remote.deleted ? null : item.remote.value;
            saveMeta(); savePending();
        } else {
            var currentFiles = await window.exportAllDocsFromIndexedDB();
            var currentFile = currentFiles.find(function (file) { return file.id === item.id; });
            if (!!currentFile !== !!item.local.file || (currentFile && fingerprintFile(currentFile) !== fingerprintFile(item.local.file))) throw new Error('Локальний файл уже змінився. Оновіть список.');
            p = checkCurrent();
            var info = readJSON(IDB_META_KEY, {}) || {};
            if (!info.revisions) info.revisions = {};
            if (!info.fingerprints) info.fingerprints = {};
            if (choice === 'server') {
                if (typeof window.restoreAllDocsToIndexedDB !== 'function') throw new Error('Переглядач документів недоступний');
                await window.restoreAllDocsToIndexedDB([item.remote], true);
                if (documentPending[item.id]?.token !== item.token) throw new Error('Документ змінився під час перевірки');
                delete documentPending[item.id];
                info.revisions[item.id] = Number(item.remote.rev) || 0;
                if (item.remote.deleted) delete info.fingerprints[item.id]; else info.fingerprints[item.id] = fingerprintFile(item.remote);
            } else {
                if (!item.local.deleted && !item.local.file) throw new Error('Локальний файл відсутній');
                p.blocked = false;
                p.baseRev = Number(item.remote.rev) || 0;
            }
            info.version = 0;
            writeJSON(IDB_META_KEY, info); saveDocumentPending();
        }
        lastSafetyWarning = '';
        meta.lastRev = 0;
        saveMeta();
        refreshAllViewsSafely();
        setStatus('ok');
        if (choice !== 'server' && item.kind === 'key') {
            await flushPending();
            if (item.id === 'user_cars_database_v2' && pending[item.id]) {
                throw new Error(lastSafetyWarning || (pending[item.id].blocked
                    ? 'Реєстр на сайті змінився. Оновіть перевірку, щоб порівняти актуальні версії.'
                    : 'Сайт ще не підтвердив запис реєстру. Зміни залишилися в черзі.'));
            }
        }
        else pullServer(false);
        schedulePush(0); scheduleDocPush(0);
    };

    // --- Старт: спершу дані з сервера, потім ініціалізація застосунку -------
    var origDocAdd = document.addEventListener.bind(document);
    var origWinAdd = window.addEventListener.bind(window);
    var deferredHandlers = [];
    var bootFinished = false;

    function releaseAppHandlers() {
        if (bootFinished) return;
        bootFinished = true;

        document.addEventListener = origDocAdd;
        window.addEventListener = origWinAdd;

        var list = deferredHandlers.slice();
        deferredHandlers = [];
        list.forEach(function (fn) {
            try {
                fn.call(document, new Event('DOMContentLoaded'));
            } catch (err) {
                console.warn('Помилка ініціалізації застосунку:', err);
            }
        });

        refreshAllViewsSafely();
    }

    function deferDomContentLoadedHandlers() {
        if (document.readyState !== 'loading') return;

        document.addEventListener = function (type, listener, options) {
            if (type === 'DOMContentLoaded' && !bootFinished && typeof listener === 'function') {
                deferredHandlers.push(listener);
                return;
            }
            return origDocAdd(type, listener, options);
        };

        // window.addEventListener('DOMContentLoaded') у браузері не спрацьовує взагалі —
        // такі обробники теж приймаємо й виконуємо один раз.
        window.addEventListener = function (type, listener, options) {
            if (type === 'DOMContentLoaded' && !bootFinished && typeof listener === 'function') {
                deferredHandlers.push(listener);
                return;
            }
            return origWinAdd(type, listener, options);
        };

        origDocAdd('DOMContentLoaded', function () {
            setTimeout(function () {
                if (!bootFinished) releaseAppHandlers();
            }, 0);
        }, { once: true });
    }

    function beaconFlush() {
        var payload = buildPayload();
        if (Object.keys(payload.changes).length === 0 && payload.deletedKeys.length === 0) return;
        try {
            var body = JSON.stringify({
                deviceId: deviceId,
                role: getRole(),
                changes: payload.changes,
                deletedKeys: payload.deletedKeys,
                deletionRoles: payload.deletionRoles
            });
            if (navigator.sendBeacon) {
                navigator.sendBeacon(SERVER_URL + '/api/shared-state', new Blob([body], { type: 'application/json' }));
            } else {
                fetch(SERVER_URL + '/api/shared-state', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: body,
                    keepalive: true
                });
            }
        } catch (e) {}
    }

    // --- Запуск -------------------------------------------------------------
    patchStorage();
    deferDomContentLoadedHandlers();
    ensureHeaderWidget();
    setStatus('saving');

    var bootTimer = setTimeout(function () { releaseAppHandlers(); }, BOOT_TIMEOUT_MS);

    pullServer(true).then(function () {
        clearTimeout(bootTimer);
        releaseAppHandlers();
        ensureHeaderWidget();
    });

    setInterval(function () { pullServer(false); }, POLL_MS);
    if (typeof EventSource === 'function') {
        var sharedEvents = new EventSource(SERVER_URL + '/api/shared-events');
        sharedEvents.onmessage = function () { sharedEventPending = true; pullSharedEvent(); window.vehicleCardSharing?.onSharedUpdate?.(); };
    }
    setInterval(function () { ensureHeaderWidget(); }, ROLE_REFRESH_MS);

    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') {
            flushPending();
        } else {
            pullServer(false);
            refreshAllViewsSafely();
        }
    });

    origWinAdd('focus', function () { pullServer(false); });
    origWinAdd('pageshow', function () { pullServer(false); });
    origWinAdd('online', function () { schedulePush(0); pullServer(false); });
    origWinAdd('pagehide', beaconFlush);
    origWinAdd('beforeunload', beaconFlush);
})();
