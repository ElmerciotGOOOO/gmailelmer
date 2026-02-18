/* ══════════════════════════════════════════
   Gmail Account Connection Tracker - app.js
   Uses server API for cross-device persistence
   Real-time status via targeted DOM patches (no flicker)
   ══════════════════════════════════════════ */

(function () {
    'use strict';

    // ── SVG Icons ──
    const ICONS = {
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
        x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
        edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>'
    };

    // ── API base URL (same origin) ──
    const API = '/api/accounts';

    // ── State ──
    let accounts = [];
    let editingId = null;
    let realtimeInterval = null;
    let syncInterval = null;

    // ── DOM Elements ──
    const $ = (sel) => document.querySelector(sel);
    const loginScreen = $('#loginScreen');
    const dashboard = $('#dashboard');
    const loginForm = $('#loginForm');
    const loginError = $('#loginError');
    const logoutBtn = $('#logoutBtn');
    const addBtn = $('#addBtn');
    const inputEmail = $('#inputEmail');
    const inputDate = $('#inputDate');
    const inputTime = $('#inputTime');
    const accountsGrid = $('#accountsGrid');
    const emptyState = $('#emptyState');
    const editModal = $('#editModal');
    const editEmail = $('#editEmail');
    const editDate = $('#editDate');
    const editTime = $('#editTime');
    const cancelEditBtn = $('#cancelEditBtn');
    const saveEditBtn = $('#saveEditBtn');
    const statTotal = $('#statTotal');
    const statReady = $('#statReady');
    const statPending = $('#statPending');
    const accountsCount = $('#accountsCount');
    const liveClock = $('#liveClock');

    // ── Auth (still client-side, simple) ──
    const VALID_USER = 'elmer';
    const VALID_PASS = 'francisco12345';

    function isLoggedIn() {
        return localStorage.getItem('gmail_tracker_session') === 'active';
    }

    function login(user, pass) {
        if (user === VALID_USER && pass === VALID_PASS) {
            localStorage.setItem('gmail_tracker_session', 'active');
            return true;
        }
        return false;
    }

    function logout() {
        localStorage.removeItem('gmail_tracker_session');
        showLogin();
    }

    function showLogin() {
        loginScreen.style.display = 'flex';
        dashboard.style.display = 'none';
        stopRealtime();
    }

    async function showDashboard() {
        loginScreen.style.display = 'none';
        dashboard.style.display = 'block';
        await loadAccounts();
        renderFull();
        startRealtime();
    }

    // ── Login Events ──
    loginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const user = $('#username').value.trim();
        const pass = $('#password').value;

        if (login(user, pass)) {
            loginError.classList.remove('visible');
            showDashboard();
        } else {
            loginError.classList.add('visible');
        }
    });

    logoutBtn.addEventListener('click', logout);

    // ── Server API calls ──
    async function loadAccounts() {
        try {
            const res = await fetch(API);
            accounts = await res.json();
        } catch (e) {
            console.error('Error cargando cuentas:', e);
            accounts = [];
        }
    }

    async function addAccount(email, date, time) {
        try {
            const res = await fetch(API, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, date, time })
            });
            const acc = await res.json();
            accounts.push(acc);
            renderFull();
        } catch (e) {
            console.error('Error agregando cuenta:', e);
        }
    }

    async function deleteAccount(id) {
        try {
            await fetch(API + '/' + id, { method: 'DELETE' });
            accounts = accounts.filter(a => a.id !== id);
            renderFull();
        } catch (e) {
            console.error('Error eliminando cuenta:', e);
        }
    }

    async function updateAccount(id, email, date, time) {
        try {
            await fetch(API + '/' + id, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, date, time })
            });
            const acc = accounts.find(a => a.id === id);
            if (acc) {
                acc.email = email;
                acc.date = date;
                acc.time = time;
            }
            renderFull();
        } catch (e) {
            console.error('Error actualizando cuenta:', e);
        }
    }

    // ── Add Button ──
    addBtn.addEventListener('click', () => {
        const email = inputEmail.value.trim();
        const date = inputDate.value;
        const time = inputTime.value;

        if (!email || !date || !time) {
            if (!email) inputEmail.style.borderColor = 'var(--danger)';
            if (!date) inputDate.style.borderColor = 'var(--danger)';
            if (!time) inputTime.style.borderColor = 'var(--danger)';
            setTimeout(() => {
                inputEmail.style.borderColor = '';
                inputDate.style.borderColor = '';
                inputTime.style.borderColor = '';
            }, 2000);
            return;
        }

        addAccount(email, date, time);
        inputEmail.value = '';
        inputDate.value = '';
        inputTime.value = '';
    });

    // ── Edit Modal ──
    function openEdit(id) {
        const acc = accounts.find(a => a.id === id);
        if (!acc) return;
        editingId = id;
        editEmail.value = acc.email;
        editDate.value = acc.date;
        editTime.value = acc.time;
        editModal.classList.add('visible');
    }

    function closeEdit() {
        editingId = null;
        editModal.classList.remove('visible');
    }

    cancelEditBtn.addEventListener('click', closeEdit);

    editModal.addEventListener('click', (e) => {
        if (e.target === editModal) closeEdit();
    });

    saveEditBtn.addEventListener('click', () => {
        const email = editEmail.value.trim();
        const date = editDate.value;
        const time = editTime.value;
        if (!email || !date || !time || !editingId) return;
        updateAccount(editingId, email, date, time);
        closeEdit();
    });

    // ── Status Check ──
    function getStatus(date, time) {
        const target = new Date(date + 'T' + time);
        const now = new Date();
        const diff = target.getTime() - now.getTime();

        if (diff <= 0) {
            return { ready: true, label: 'Lista para usar', countdown: '' };
        }

        const totalSecs = Math.floor(diff / 1000);
        const days = Math.floor(totalSecs / 86400);
        const hrs = Math.floor((totalSecs % 86400) / 3600);
        const mins = Math.floor((totalSecs % 3600) / 60);
        const secs = totalSecs % 60;

        let countdown = '';
        if (days > 0) countdown += days + 'd ';
        countdown += String(hrs).padStart(2, '0') + ':' + String(mins).padStart(2, '0') + ':' + String(secs).padStart(2, '0');

        return { ready: false, label: 'Pendiente', countdown: countdown };
    }

    function formatDate(dateStr) {
        const parts = dateStr.split('-');
        return parts[2] + '/' + parts[1] + '/' + parts[0];
    }

    function formatTime(timeStr) {
        const parts = timeStr.split(':');
        let h = parseInt(parts[0]);
        const m = parts[1];
        const s = parts[2] || '00';
        const ampm = h >= 12 ? 'PM' : 'AM';
        h = h % 12 || 12;
        return h + ':' + m + ':' + s + ' ' + ampm;
    }

    // ── Build card HTML ──
    function buildCardHTML(acc) {
        const status = getStatus(acc.date, acc.time);
        const statusClass = status.ready ? 'status-ready' : 'status-pending';

        return '<div class="account-card ' + statusClass + '" data-id="' + acc.id + '">' +
            '<div class="card-top">' +
            '<div class="card-email">' +
            '<div class="email-icon">' + (status.ready ? ICONS.check : ICONS.x) + '</div>' +
            '<span class="email-text" title="' + acc.email + '">' + acc.email + '</span>' +
            '</div>' +
            '<div class="card-actions">' +
            '<button class="btn-icon btn-edit" onclick="window._editAccount(\'' + acc.id + '\')" title="Editar">' + ICONS.edit + '</button>' +
            '<button class="btn-icon btn-delete" onclick="window._deleteAccount(\'' + acc.id + '\')" title="Eliminar">' + ICONS.trash + '</button>' +
            '</div>' +
            '</div>' +
            '<div class="card-schedule">' +
            '<div class="schedule-item">' +
            '<div class="schedule-label">Fecha</div>' +
            '<div class="schedule-value">' + formatDate(acc.date) + '</div>' +
            '</div>' +
            '<div class="schedule-item">' +
            '<div class="schedule-label">Hora</div>' +
            '<div class="schedule-value">' + formatTime(acc.time) + '</div>' +
            '</div>' +
            '</div>' +
            '<div class="card-status">' +
            '<span class="status-icon">' + (status.ready ? ICONS.check : ICONS.x) + '</span>' +
            '<span class="status-text">' + status.label + '</span>' +
            (!status.ready ? '<span class="countdown">' + status.countdown + '</span>' : '') +
            '</div>' +
            '</div>';
    }

    // ── Full render ──
    function renderFull() {
        if (accounts.length === 0) {
            accountsGrid.innerHTML = '';
            emptyState.style.display = 'block';
        } else {
            emptyState.style.display = 'none';
            accountsGrid.innerHTML = accounts.map(buildCardHTML).join('');
        }
        updateStats();
    }

    // ── Tick: update only countdown/status text without rebuilding cards ──
    function tick() {
        let readyCount = 0;
        let pendingCount = 0;

        accounts.forEach(function (acc) {
            const status = getStatus(acc.date, acc.time);
            const card = accountsGrid.querySelector('[data-id="' + acc.id + '"]');
            if (!card) return;

            if (status.ready) readyCount++;
            else pendingCount++;

            const wasReady = card.classList.contains('status-ready');
            if (status.ready && !wasReady) {
                card.classList.remove('status-pending');
                card.classList.add('status-ready');
                var emailIcon = card.querySelector('.email-icon');
                if (emailIcon) emailIcon.innerHTML = ICONS.check;
                var statusIcon = card.querySelector('.status-icon');
                if (statusIcon) statusIcon.innerHTML = ICONS.check;
                // Update card-status styling
                var cardStatusEl = card.querySelector('.card-status');
                if (cardStatusEl) {
                    cardStatusEl.style.background = 'var(--success-bg)';
                    cardStatusEl.style.border = '1px solid var(--success-border)';
                    cardStatusEl.style.color = 'var(--success)';
                }
                // Update email-icon styling
                if (emailIcon) {
                    emailIcon.style.background = 'var(--success-bg)';
                    emailIcon.style.border = '1px solid var(--success-border)';
                }
            }

            var statusText = card.querySelector('.status-text');
            if (statusText && statusText.textContent !== status.label) {
                statusText.textContent = status.label;
            }

            var countdownEl = card.querySelector('.countdown');
            if (status.ready) {
                if (countdownEl) countdownEl.remove();
            } else {
                if (countdownEl) {
                    countdownEl.textContent = status.countdown;
                } else {
                    var cardStatus = card.querySelector('.card-status');
                    if (cardStatus) {
                        var span = document.createElement('span');
                        span.className = 'countdown';
                        span.textContent = status.countdown;
                        cardStatus.appendChild(span);
                    }
                }
            }
        });

        statTotal.textContent = accounts.length;
        statReady.textContent = readyCount;
        statPending.textContent = pendingCount;
        accountsCount.textContent = accounts.length + ' cuenta' + (accounts.length !== 1 ? 's' : '');
    }

    function updateStats() {
        let readyCount = 0;
        let pendingCount = 0;
        accounts.forEach(function (acc) {
            var s = getStatus(acc.date, acc.time);
            if (s.ready) readyCount++;
            else pendingCount++;
        });
        statTotal.textContent = accounts.length;
        statReady.textContent = readyCount;
        statPending.textContent = pendingCount;
        accountsCount.textContent = accounts.length + ' cuenta' + (accounts.length !== 1 ? 's' : '');
    }

    // ── Real-time: tick every second + sync from server every 10 seconds ──
    function startRealtime() {
        stopRealtime();
        updateClock();
        tick();
        realtimeInterval = setInterval(function () {
            tick();
            updateClock();
        }, 1000);

        // Sync from server every 10s so other devices' changes appear
        syncInterval = setInterval(async function () {
            await loadAccounts();
            renderFull();
        }, 10000);
    }

    function stopRealtime() {
        if (realtimeInterval) {
            clearInterval(realtimeInterval);
            realtimeInterval = null;
        }
        if (syncInterval) {
            clearInterval(syncInterval);
            syncInterval = null;
        }
    }

    function updateClock() {
        var now = new Date();
        var h = String(now.getHours()).padStart(2, '0');
        var m = String(now.getMinutes()).padStart(2, '0');
        var s = String(now.getSeconds()).padStart(2, '0');
        liveClock.textContent = h + ':' + m + ':' + s;
    }

    // ── Expose to window ──
    window._editAccount = openEdit;
    window._deleteAccount = deleteAccount;

    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') closeEdit();
    });

    // ── Init ──
    if (isLoggedIn()) {
        showDashboard();
    } else {
        showLogin();
    }
})();
