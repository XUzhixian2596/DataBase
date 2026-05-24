// App 全局对象 — 共享状态/API调用/工具函数/网络监听
const API_BASE = 'http://localhost:3000/api';

const App = {
    getEmptyState(icon = '📭', message = '暂无数据') {
        return `<div class="empty-state">
            <div class="empty-state-icon">${icon}</div>
            <div class="empty-state-text">${message}</div>
        </div>`;
    },

    // 分页状态
    questionPage: 1,
    questionPageSize: 50,
    questionTotal: 0,
    subjectPage: 1,
    subjectPageSize: 10,
    subjectTotal: 0,

    getPaginationHtml(currentPage, totalPages, onPageChange) {
        if (totalPages <= 1) return '';
        let html = `<div style="display: flex; justify-content: center; align-items: center; gap: 8px; margin-top: 20px; padding: 16px;">`;
        html += `<button class="btn-secondary" onclick="${onPageChange}(${currentPage - 1})" ${currentPage === 1 ? 'disabled' : ''} style="padding: 6px 12px;">上一页</button>`;
        html += `<span style="padding: 0 12px; color: var(--gray-600);">第 ${currentPage} / ${totalPages} 页 (共 ${totalPages} 页)</span>`;
        html += `<button class="btn-secondary" onclick="${onPageChange}(${currentPage + 1})" ${currentPage === totalPages ? 'disabled' : ''} style="padding: 6px 12px;">下一页</button>`;
        html += `</div>`;
        return html;
    },

    currentUser: null,
    token: null,
    currentExam: null,
    currentRecordId: null,
    examTimer: null,
    autoSaveTimer: null,
    questions: [],
    papers: [],
    exams: [],
    users: [],
    subjects: [],
    isOnline: true,
    offlineQueue: [],
    selectedPaperQuestions: [],

    async init() {
        this.checkLogin();
        this.bindEvents();
        this.initNetworkListener();
    },

    initNetworkListener() {
        this.isOnline = navigator.onLine;
        window.addEventListener('online', () => {
            this.isOnline = true;
            this.updateNetworkStatusUI(true);
            this.showNotification('网络已恢复', 'success');
            this.reconnectAndSync();
        });
        window.addEventListener('offline', () => {
            this.isOnline = false;
            this.updateNetworkStatusUI(false);
            this.showNotification('网络已断开，已开启离线答题模式', 'warning');
        });
    },

    updateNetworkStatusUI(online) {
        const statusEl = document.getElementById('networkStatus');
        if (!statusEl) return;
        if (online) {
            statusEl.innerHTML = '<span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #22c55e;"></span> 网络正常';
            statusEl.style.color = '#22c55e';
        } else {
            statusEl.innerHTML = '<span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #ef4444;"></span> 网络已断开';
            statusEl.style.color = '#ef4444';
        }
    },

    getHeaders() {
        const headers = { 'Content-Type': 'application/json' };
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        return headers;
    },

    checkLogin() {
        const user = sessionStorage.getItem('currentUser');
        const token = sessionStorage.getItem('token');
        if (user) {
            this.currentUser = JSON.parse(user);
            this.token = token;
            this.showPage('dashboard');
        }
    },

    bindEvents() {
        document.getElementById('loginForm').addEventListener('submit', (e) => {
            e.preventDefault();
            this.login();
        });

        document.getElementById('role').addEventListener('change', () => {
            const errEl = document.getElementById('loginError');
            if (errEl) errEl.classList.remove('visible');
        });

        document.getElementById('username').addEventListener('input', () => {
            const errEl = document.getElementById('loginError');
            if (errEl) errEl.classList.remove('visible');
        });

        document.getElementById('password').addEventListener('input', () => {
            const errEl = document.getElementById('loginError');
            if (errEl) errEl.classList.remove('visible');
        });

        document.addEventListener('click', (e) => {
            const target = e.target.closest('[data-page]');
            if (target) {
                this.showPage(target.dataset.page);
            }
        });
    },

    async apiCall(url, options = {}) {
        return fetch(url, {
            ...options,
            headers: { ...this.getHeaders(), ...options.headers }
        });
    },

    showNotification(message, type) {
        const noti = document.createElement('div');
        noti.className = `notification ${type}`;
        noti.textContent = message;
        document.body.appendChild(noti);
        setTimeout(() => noti.remove(), 3000);
    }
};
