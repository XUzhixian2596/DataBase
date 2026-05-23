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

    async login() {
        const role = document.getElementById('role').value;
        const account = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const errorEl = document.getElementById('loginError');

        if (!account || !password) {
            if (errorEl) {
                errorEl.textContent = '请输入用户名和密码';
                errorEl.classList.add('visible');
            }
            return;
        }

        if (errorEl) errorEl.classList.remove('visible');

        try {
            const res = await fetch(`${API_BASE}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: account, password, role })
            });

            const data = await res.json();
            if (!res.ok) {
                let errorMsg = data.error;
                if (errorMsg === '用户不存在') {
                    errorMsg = `${role === 'student' ? '学号' : role === 'teacher' ? '工号' : '账号'}不存在，请检查后重试`;
                } else if (errorMsg === '密码错误') {
                    errorMsg = '密码错误，请重新输入';
                }
                if (errorEl) {
                    errorEl.textContent = errorMsg;
                    errorEl.classList.add('visible');
                }
                return;
            }

            if (errorEl) errorEl.classList.remove('visible');
            this.currentUser = data.user;
            this.token = data.token;
            sessionStorage.setItem('currentUser', JSON.stringify(data.user));
            sessionStorage.setItem('token', data.token);

            if (document.getElementById('mainApp')) {
                this.showPage('dashboard');
            } else {
                window.location.href = 'layout.html';
            }
            this.showNotification('登录成功', 'success');
        } catch (err) {
            if (errorEl) {
                errorEl.textContent = '网络错误，请检查服务器是否运行';
                errorEl.classList.add('visible');
            }
        }
    },

    showRegisterModal() {
        document.getElementById('registerModal').classList.add('show');
    },

    closeModal() {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('show'));
    },

    async register() {
        const role = document.getElementById('registerRole').value;
        const account = document.getElementById('registerAccount').value;
        const password = document.getElementById('registerPassword').value;
        const confirmPassword = document.getElementById('registerConfirmPassword').value;
        const real_name = document.getElementById('registerRealName').value;
        const gender = document.getElementById('registerGender').value;
        const class_dept = document.getElementById('registerClass').value;

        if (!account || !password || !real_name) {
            this.showNotification('请填写完整信息', 'warning');
            return;
        }

        if (password !== confirmPassword) {
            this.showNotification('两次密码输入不一致', 'error');
            return;
        }

        if (password.length < 6) {
            this.showNotification('密码长度不能少于6位', 'error');
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ account, password, real_name, gender, class_dept, role })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error);

            this.showNotification('注册成功，请登录', 'success');
            this.closeModal();
            document.getElementById('username').value = account;
            document.getElementById('password').value = '';
            document.getElementById('role').value = role;
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async apiCall(url, options = {}) {
        return fetch(url, {
            ...options,
            headers: { ...this.getHeaders(), ...options.headers }
        });
    },

    logout() {
        sessionStorage.removeItem('currentUser');
        this.currentUser = null;
        if (this.examTimer) clearInterval(this.examTimer);
        if (this.autoSaveTimer) clearInterval(this.autoSaveTimer);
        this.showPage('login');
    },

    showPage(page) {
        document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

        const mainAppEl = document.getElementById('mainApp');

        if (page === 'login') {
            const loginPageEl = document.getElementById('loginPage');
            if (loginPageEl) loginPageEl.classList.add('active');
            if (mainAppEl) mainAppEl.style.display = 'none';
            return;
        }

        if (!this.currentUser) {
            const loginPageEl = document.getElementById('loginPage');
            if (loginPageEl) loginPageEl.classList.add('active');
            return;
        }

        if (mainAppEl) {
            mainAppEl.style.display = 'block';
        }

        const examPageEl = document.getElementById('examPage');
        if (examPageEl) examPageEl.style.display = 'none';

        const roleMap = { 'admin': '管理员', 'teacher': '教师', 'student': '考生' };
        document.getElementById('userName').textContent = this.currentUser.name;
        document.getElementById('userRole').textContent = roleMap[this.currentUser.role];
        document.getElementById('userAvatar').textContent = this.currentUser.name.charAt(0);

        this.renderSidebar();
        
        const pageElement = document.getElementById(page + 'Page');
        if (pageElement) {
            pageElement.classList.add('active');
            this.renderPageData(page);
        }
    },

    renderSidebar() {
        const sidebar = document.getElementById('sidebar');
        const links = this.getSidebarLinks();
        sidebar.innerHTML = links.map(link => 
            `<a href="#" data-page="${link.page}" class="sidebar-link ${link.active ? 'active' : ''}">
                <span class="icon">${link.icon}</span>
                <span>${link.name}</span>
            </a>`
        ).join('');
    },

    getSidebarLinks() {
        // 管理员权限
        if (this.currentUser.role === 'admin') {
            return [
                { page: 'dashboard', name: '首页', icon: '🏠' },
                { page: 'userManage', name: '用户管理', icon: '👥' },
                { page: 'subjectManage', name: '科目管理', icon: '📖' },
                { page: 'questionManage', name: '题库管理', icon: '📚' },
                { page: 'paperManage', name: '试卷管理', icon: '📝' },
                { page: 'examManage', name: '考试安排', icon: '📅' },
                { page: 'scoreStats', name: '成绩统计', icon: '📈' },
                { page: 'systemSettings', name: '系统设置', icon: '⚙️' }
            ];
        } 
        // 教师权限
        else if (this.currentUser.role === 'teacher') {
            return [
                { page: 'dashboard', name: '首页', icon: '🏠' },
                { page: 'questionManage', name: '题库管理', icon: '📚' },
                { page: 'paperManage', name: '试卷管理', icon: '📝' },
                { page: 'examManage', name: '考试安排', icon: '📅' },
                { page: 'examMonitor', name: '阅卷管理', icon: '📝' },
                { page: 'scoreStats', name: '成绩统计', icon: '📈' }
            ];
        } 
        // 考生权限
        else {
            return [
                { page: 'dashboard', name: '首页', icon: '🏠' },
                { page: 'myExams', name: '我的考试', icon: '📋' },
                { page: 'myScores', name: '成绩查询', icon: '📊' },
                { page: 'myProfile', name: '个人信息', icon: '👤' }
            ];
        }
    },

    async renderPageData(page) {
        switch(page) {
            case 'dashboard': await this.renderDashboard(); break;
            case 'questionManage': await this.renderQuestionManage(); break;
            case 'paperManage': await this.renderPaperManage(); break;
            case 'examManage': await this.renderExamManage(); break;
            case 'userManage': await this.renderUserManage(); break;
            case 'subjectManage': await this.renderSubjectManage(); break;
            case 'examMonitor': await this.renderExamMonitor(); break;
            case 'scoreStats': await this.renderScoreStats(); break;
            case 'myExams': await this.renderMyExams(); break;
            case 'myScores': await this.renderMyScores(); break;
            case 'myProfile': await this.renderMyProfile(); break;
            case 'systemSettings': await this.renderSystemSettings(); break;
        }
    },

    async renderDashboard() {
        try {
            const [statsRes, examsRes] = await Promise.all([
                this.apiCall(`${API_BASE}/stats`),
                this.apiCall(`${API_BASE}/exams/all`)
            ]);

            const stats = await statsRes.json();
            const exams = await examsRes.json();

            document.getElementById('dashboardContent').innerHTML = `
                <div class="stats-grid">
                    <div class="stat-card">
                        <h4>用户总数</h4>
                        <div class="value">${stats.totalUsers || 0}</div>
                    </div>
                    <div class="stat-card">
                        <h4>题目总数</h4>
                        <div class="value">${stats.totalQuestions || 0}</div>
                    </div>
                    <div class="stat-card">
                        <h4>试卷总数</h4>
                        <div class="value">${stats.totalPapers || 0}</div>
                    </div>
                    <div class="stat-card">
                        <h4>考试次数</h4>
                        <div class="value">${stats.totalExams || 0}</div>
                    </div>
                </div>
                <div class="table-container">
                    <h3>最近考试记录</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>考试名称</th>
                                <th>考生</th>
                                <th>成绩</th>
                                <th>状态</th>
                                <th>提交时间</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${exams.slice(0, 10).map(exam => `
                                <tr>
                                    <td>${exam.exam_name || exam.paper_name || '-'}</td>
                                    <td>${exam.student_name || '-'}</td>
                                    <td>${exam.total_score || 0}分</td>
                                    <td>${exam.status === 2 ? '已完成' : '进行中'}</td>
                                    <td>${exam.submit_time || '-'}</td>
                                </tr>
                            `).join('') || '<tr><td colspan="5">暂无记录</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `;
        } catch (err) {
            console.error(err);
        }
    },

    async loadSubjects() {
const res = await this.apiCall(`${API_BASE}/questions/subjects`);
            this.subjects = await res.json();
    },

async renderQuestionManage(page = 1) {
        this.questionPage = page;
        try {
            await this.loadSubjects();

            const subject_id = document.getElementById('searchSubject')?.value || '';
            const question_type = document.getElementById('searchType')?.value || '';
            const difficulty = document.getElementById('searchDifficulty')?.value || '';

            const params = new URLSearchParams();
            if (subject_id) params.append('subject_id', subject_id);
            if (question_type) params.append('question_type', question_type);
            if (difficulty) params.append('difficulty', difficulty);
            params.append('page', page);
            params.append('page_size', this.questionPageSize);

            const res = await this.apiCall(`${API_BASE}/questions?${params.toString()}`);
            const data = await res.json();

            const paginatedQuestions = data.questions || [];
            this.questions = paginatedQuestions;
            this.questionTotal = data.total || 0;
            const start = (page - 1) * this.questionPageSize;
            const end = start + this.questionPageSize;

            const typeMap = { 1: '单选题', 2: '多选题', 3: '判断题', 4: '填空题' };
            const diffMap = { 1: '简单', 2: '中等', 3: '困难' };
            const typeColorMap = { 1: '#3b82f6', 2: '#8b5cf6', 3: '#f59e0b', 4: '#10b981' };

            const totalPages = Math.ceil(this.questionTotal / this.questionPageSize);
            
            const showingInfo = `<div class="showing-info" style="margin-bottom: 12px; color: var(--gray-600); font-size: 0.9rem;">显示 ${start + 1}-${Math.min(end, this.questionTotal)} 条，共 ${this.questionTotal} 条</div>`;

            const container = document.getElementById('questionList');
            container.innerHTML = `
                <div style="background: white; border-radius: 12px; padding: 20px; box-shadow: var(--shadow); margin-bottom: 20px;">
                    <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center;">
                        <select id="searchSubject" style="min-width: 140px; padding: 8px 12px; border: 1px solid var(--gray-300); border-radius: 8px;">
                            <option value="">全部科目</option>
                            ${this.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('')}
                        </select>
                        <select id="searchType" style="min-width: 120px; padding: 8px 12px; border: 1px solid var(--gray-300); border-radius: 8px;">
                            <option value="">全部题型</option>
                            <option value="1">单选题</option>
                            <option value="2">多选题</option>
                            <option value="3">判断题</option>
                            <option value="4">填空题</option>
                        </select>
                        <select id="searchDifficulty" style="min-width: 100px; padding: 8px 12px; border: 1px solid var(--gray-300); border-radius: 8px;">
                            <option value="">全部难度</option>
                            <option value="1">简单</option>
                            <option value="2">中等</option>
                            <option value="3">困难</option>
                        </select>
                        <button class="btn-primary" style="width: auto; padding: 8px 20px;" onclick="App.searchQuestions()">🔍 查询</button>
                        <button class="btn-success" style="width: auto; padding: 8px 20px;" onclick="App.showQuestionModal()">➕ 添加题目</button>

                    </div>
                </div>

                ${showingInfo}
                <div class="table-container" style="background: white; border-radius: 12px; overflow: hidden; box-shadow: var(--shadow);">
                    <table>
                        <thead>
                            <tr>
                                <th style="width: 60px;">ID</th>
                                <th style="width: 90px;">题型</th>
                                <th style="width: 100px;">科目</th>
                                <th style="width: 80px;">难度</th>
                                <th>题干</th>
                                <th style="width: 60px;">分值</th>
                                <th style="width: 80px;">答案</th>
                                <th style="width: 140px;">操作</th>
                            </tr>
                        </thead>
                        <tbody id="questionTableBody">
                            ${paginatedQuestions.length === 0 ? `<tr><td colspan="8" style="padding: 40px; text-align: center;">${this.getEmptyState('📝', '暂无题目')}</td></tr>` : paginatedQuestions.map(q => `
                                <tr>
                                    <td style="font-weight: 600; color: var(--primary);">${q.question_id}</td>
                                    <td><span class="badge" style="background: ${typeColorMap[q.question_type]}20; color: ${typeColorMap[q.question_type]};">${typeMap[q.question_type]}</span></td>
                                    <td>${q.subject_name || '-'}</td>
                                    <td><span class="badge ${q.difficulty === 1 ? 'badge-success' : q.difficulty === 2 ? 'badge-warning' : 'badge-danger'}">${diffMap[q.difficulty]}</span></td>
                                    <td style="max-width: 300px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${q.stem}">${(q.stem || '').substring(0, 40)}...</td>
                                    <td style="font-weight: 600; color: var(--success);">${q.default_score}</td>
                                    <td style="font-family: monospace; color: var(--gray-600);">${q.correct_answer}</td>
                                    <td>
                                        <div class="btn-group">
                                            <button class="btn-secondary" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.editQuestion(${q.question_id})">✏️</button>
                                            <button class="btn-danger" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.deleteQuestion(${q.question_id})">🗑️</button>
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>

                ${this.getPaginationHtml(this.questionPage, totalPages, 'App.goToQuestionPage')}
                
                <button onclick="window.scrollTo({top: 0, behavior: 'smooth'})" style="position: fixed; bottom: 30px; right: 30px; width: 50px; height: 50px; border-radius: 50%; background: linear-gradient(135deg, var(--primary), #6366f1); color: white; border: none; cursor: pointer; box-shadow: 0 4px 15px rgba(79, 70, 229, 0.4); font-size: 1.2rem; z-index: 1000;">↑</button>
            `;
        } catch (err) {
            this.showNotification('加载题目失败', 'error');
        }
    },

    async goToQuestionPage(page) {
        window.scrollTo({top: 0, behavior: 'auto'});
        await this.renderQuestionManage(page);
    },

    async searchQuestions() {
        await this.renderQuestionManage(1);
    },

    showQuestionModal(question = null) {
        const isEdit = !!question;
        const modal = document.getElementById('questionModal');
        modal.querySelector('.modal-title').textContent = isEdit ? '编辑题目' : '添加题目';

        document.getElementById('qId').value = question?.question_id || '';
        document.getElementById('qType').value = question?.question_type || 1;
        document.getElementById('qDifficulty').value = question?.difficulty || 2;
        document.getElementById('qContent').value = question?.stem || '';
        document.getElementById('qOptionA').value = question?.options?.A || '';
        document.getElementById('qOptionB').value = question?.options?.B || '';
        document.getElementById('qOptionC').value = question?.options?.C || '';
        document.getElementById('qOptionD').value = question?.options?.D || '';
        document.getElementById('qAnswer').value = question?.correct_answer || '';
        document.getElementById('qScore').value = question?.default_score || 5;

        if (this.subjects.length === 0) {
            this.loadSubjects().then(() => {
                document.getElementById('qSubject').innerHTML = this.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('');
                document.getElementById('qSubject').value = question?.subject_id || (this.subjects[0]?.subject_id || 1);
            });
        } else {
            document.getElementById('qSubject').innerHTML = this.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('');
            document.getElementById('qSubject').value = question?.subject_id || (this.subjects[0]?.subject_id || 1);
        }

        modal.classList.add('show');
    },

    async saveQuestion() {
        const id = document.getElementById('qId').value;
        const question_type = parseInt(document.getElementById('qType').value);

        if (!document.getElementById('qSubject').value || !document.getElementById('qContent').value || !document.getElementById('qAnswer').value) {
            this.showNotification('请填写完整信息', 'warning');
            return;
        }

        let options = {};
        if (question_type !== 4) {
            options = {
                A: document.getElementById('qOptionA').value,
                B: document.getElementById('qOptionB').value,
                C: document.getElementById('qOptionC').value,
                D: document.getElementById('qOptionD').value
            };
        }

        const data = {
            subject_id: parseInt(document.getElementById('qSubject').value),
            stem: document.getElementById('qContent').value,
            question_type,
            options,
            correct_answer: document.getElementById('qAnswer').value,
            default_score: parseInt(document.getElementById('qScore').value) || 5,
            difficulty: parseInt(document.getElementById('qDifficulty').value) || 2,
            created_by: this.currentUser.id
        };

        try {
            const url = id ? `${API_BASE}/questions/${id}` : `${API_BASE}/questions`;
            const method = id ? 'PUT' : 'POST';
            
            const res = await this.apiCall(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            if (!res.ok) throw new Error('保存失败');

            this.closeModal();
            await this.renderQuestionManage();
            this.showNotification('保存成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async deleteQuestion(id) {
        if (!confirm('确定删除这道题目吗？')) return;

        try {
            const res = await this.apiCall(`${API_BASE}/questions/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('删除失败');

            await this.renderQuestionManage();
            this.showNotification('删除成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    editQuestion(id) {
        const question = this.questions.find(q => q.question_id === id);
        this.showQuestionModal(question);
    },

    closeModal() {
        document.querySelectorAll('.modal').forEach(m => m.classList.remove('show'));
    },

    selectedPaperQuestions: [],

    async renderPaperManage() {
        try {
            const res = await this.apiCall(`${API_BASE}/papers`);
            this.papers = await res.json();

            const container = document.getElementById('paperList');
            container.innerHTML = `
                <div class="form-inline">
                    <button class="btn-success" onclick="App.showCreatePaperPage()">创建试卷</button>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>试卷名称</th>
                            <th>科目</th>
                            <th>考试时间</th>
                            <th>总分</th>
                            <th>状态</th>
                            <th>创建人</th>
                            <th>操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${this.papers.length === 0 ? `<tr><td colspan="8" style="padding: 40px; text-align: center;">${this.getEmptyState('📝', '暂无试卷')}</td></tr>` : this.papers.map(p => `
                            <tr>
                                <td style="font-weight: 600; color: var(--primary);">${p.paper_id}</td>
                                <td style="font-weight: 500;">${p.paper_name}</td>
                                <td><span class="badge badge-primary">${p.subject_name || '-'}</span></td>
                                <td style="color: var(--gray-600);">${p.duration_min}分钟</td>
                                <td style="font-weight: 600; color: var(--success);">${p.total_score}分</td>
                                <td>${p.status === 1 ? '<span class="badge badge-success">启用</span>' : '<span class="badge badge-danger">禁用</span>'}</td>
                                <td style="color: var(--gray-500);">${p.creator_name || '-'}</td>
                                <td>
                                    <div class="btn-group">
                                        <button class="btn-secondary" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.previewPaper(${p.paper_id})">👁️</button>
                                        ${this.currentUser.role === 'admin' ? `<button class="${p.status === 1 ? 'btn-warning' : 'btn-success'}" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.togglePaperStatus(${p.paper_id}, ${p.status})">${p.status === 1 ? '⏸️' : '▶️'}</button>` : `<button class="btn-danger" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.deletePaper(${p.paper_id})">🗑️</button>`}
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        } catch (err) {
            this.showNotification('加载试卷失败', 'error');
        }
    },

    async showCreatePaperPage() {
        await this.loadSubjects();
        const content = document.getElementById('paperList');
        
        document.getElementById('paperManagePage').querySelector('.page-header').style.display = 'none';
        
        content.innerHTML = `
            <div class="card">
                <div class="form-inline">
                    <div class="form-group">
                        <label>试卷名称</label>
                        <input type="text" id="paperName" placeholder="请输入试卷名称" style="width: 200px;">
                    </div>
                    <div class="form-group">
                        <label>所属科目</label>
                        <select id="paperSubject" onchange="App.onSubjectChange()">
                            <option value="">请选择科目</option>
                            ${this.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('')}
                        </select>
                    </div>
                    <div class="form-group">
                        <label>考试时长(分钟)</label>
                        <input type="number" id="paperDuration" value="60" min="10" style="width: 100px;">
                    </div>
                </div>

                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 20px;">
                    <div class="card" style="margin: 0;">
                        <h4 style="margin-bottom: 15px;">题目题库</h4>
                        <div id="manualQuestions" style="max-height: 400px; overflow-y: auto;">
                            <p style="color: var(--gray-500);">请先选择科目</p>
                        </div>
                        <button class="btn-primary" style="margin-top: 10px;" onclick="App.addSelectedQuestions()">添加到试卷</button>
                    </div>

                    <div class="card" style="margin: 0;">
                        <h4 style="margin-bottom: 15px;">已选题目 (<span id="selectedCount">0</span>题)</h4>
                        <div id="selectedQuestions" style="max-height: 400px; overflow-y: auto;">
                            <p style="color: var(--gray-500);">暂无题目</p>
                        </div>
                        <div style="margin-top: 10px;">
                            <button class="btn-secondary" onclick="App.clearSelectedQuestions()">清空</button>
                        </div>
                    </div>
                </div>

                <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--gray-200);">
                    <h4 style="margin-bottom: 15px;">组卷方式</h4>
                    <div style="display: flex; gap: 20px; margin-bottom: 15px;">
                        <label><input type="radio" name="generateMode" value="1" checked onclick="App.toggleRandomOptions(1)"> 手动选题</label>
                        <label><input type="radio" name="generateMode" value="2" onclick="App.toggleRandomOptions(2)"> 随机组卷</label>
                    </div>

                    <div id="randomOptions" style="display: none; margin-top: 15px; padding: 20px; background: linear-gradient(to bottom, #f8fafc, #f1f5f9); border-radius: 12px; border: 1px solid var(--gray-200);">
                        <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 16px;">
                            <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                                <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">单选题 <span id="singleLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <input type="number" id="randomSingle" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                    <span style="color: var(--gray-400);">×</span>
                                    <input type="number" id="singleScore" value="5" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                                </div>
                            </div>
                            <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                                <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">多选题 <span id="multipleLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <input type="number" id="randomMultiple" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                    <span style="color: var(--gray-400);">×</span>
                                    <input type="number" id="multipleScore" value="10" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                                </div>
                            </div>
                            <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                                <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">判断题 <span id="judgeLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <input type="number" id="randomJudge" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                    <span style="color: var(--gray-400);">×</span>
                                    <input type="number" id="judgeScore" value="5" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                                </div>
                            </div>
                            <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                                <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">填空题 <span id="fillLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                                <div style="display: flex; align-items: center; gap: 6px;">
                                    <input type="number" id="randomFill" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                    <span style="color: var(--gray-400);">×</span>
                                    <input type="number" id="fillScore" value="10" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                                </div>
                            </div>
                        </div>
                        <div id="questionCountInfo" style="padding: 12px 16px; background: rgba(79, 70, 229, 0.08); border-radius: 8px; font-size: 0.875rem; color: var(--gray-600); border-left: 3px solid var(--primary);">
                            请先选择科目查看可用题目数量
                        </div>
                        <div style="margin-top: 16px; text-align: center;">
                            <button type="button" onclick="App.randomGenerate()" style="padding: 10px 28px; background: linear-gradient(135deg, var(--primary), #6366f1); color: white; border: none; border-radius: 8px; font-size: 0.9rem; font-weight: 500; cursor: pointer; box-shadow: 0 2px 8px rgba(79, 70, 229, 0.3); transition: all 0.2s;">随机生成题目</button>
                        </div>
                    </div>

                    <div style="margin-top: 20px; text-align: center;">
                        <span style="margin-right: 20px;">总分: <strong id="totalScore" style="color: var(--primary); font-size: 1.25rem;">0</strong> 分</span>
                        <button class="btn-primary" onclick="App.savePaper()">保存试卷</button>
                        <button class="btn-secondary" onclick="App.renderPaperManage()">返回列表</button>
                    </div>
                </div>
            </div>
        `;
    },

    async onSubjectChange() {
        const subjectId = document.getElementById('paperSubject').value;
        this.loadQuestionsForPaper();
        if (subjectId) {
            this.loadQuestionCounts(subjectId);
        } else {
            document.getElementById('questionCountInfo').textContent = '请先选择科目查看可用题目数量';
            const inputs = ['randomSingle', 'randomMultiple', 'randomJudge', 'randomFill'];
            inputs.forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.removeAttribute('max');
                    el.value = 0;
                }
            });
            document.getElementById('singleLimit').textContent = '/0';
            document.getElementById('multipleLimit').textContent = '/0';
            document.getElementById('judgeLimit').textContent = '/0';
            document.getElementById('fillLimit').textContent = '/0';
        }
    },

    async loadQuestionCounts(subjectId) {
        try {
            const res = await this.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
            const data = await res.json();
            const questions = Array.isArray(data) ? data : (data.questions || []);

            const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
            questions.forEach(q => {
                const type = parseInt(q.question_type);
                if (counts[type] !== undefined) {
                    counts[type]++;
                }
            });

            document.getElementById('questionCountInfo').innerHTML = `
                <strong>当前科目可用题目：</strong>
                单选题 <span style="color: var(--primary); font-weight: bold;">${counts[1]}</span> 道，
                多选题 <span style="color: var(--primary); font-weight: bold;">${counts[2]}</span> 道，
                判断题 <span style="color: var(--primary); font-weight: bold;">${counts[3]}</span> 道，
                填空题 <span style="color: var(--primary); font-weight: bold;">${counts[4]}</span> 道
            `;

            const singleInput = document.getElementById('randomSingle');
            const multipleInput = document.getElementById('randomMultiple');
            const judgeInput = document.getElementById('randomJudge');
            const fillInput = document.getElementById('randomFill');

            if (singleInput) {
                singleInput.max = counts[1];
                singleInput.value = Math.min(singleInput.value, counts[1]);
            }
            if (multipleInput) {
                multipleInput.max = counts[2];
                multipleInput.value = Math.min(multipleInput.value, counts[2]);
            }
            if (judgeInput) {
                judgeInput.max = counts[3];
                judgeInput.value = Math.min(judgeInput.value, counts[3]);
            }
            if (fillInput) {
                fillInput.max = counts[4];
                fillInput.value = Math.min(fillInput.value, counts[4]);
            }

            document.getElementById('singleLimit').textContent = `/${counts[1]}`;
            document.getElementById('multipleLimit').textContent = `/${counts[2]}`;
            document.getElementById('judgeLimit').textContent = `/${counts[3]}`;
            document.getElementById('fillLimit').textContent = `/${counts[4]}`;
        } catch (err) {
            console.error('获取题目数量失败:', err);
        }
    },

    async loadQuestionsForPaper() {
        const subjectId = document.getElementById('paperSubject').value;
        if (!subjectId) return;

        try {
            const res = await this.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
            const data = await res.json();
            this.availableQuestions = Array.isArray(data) ? data : (data.questions || []);

            const typeMap = { 1: '单选题', 2: '多选题', 3: '判断题', 4: '填空题' };
            
            document.getElementById('manualQuestions').innerHTML = this.availableQuestions.map(q => `
                <div style="padding: 10px; border: 1px solid var(--gray-200); margin-bottom: 8px; border-radius: 6px;">
                    <label style="display: flex; align-items: flex-start; gap: 10px; cursor: pointer;">
                        <input type="checkbox" value="${q.question_id}" style="margin-top: 4px;">
                        <div style="flex: 1;">
                            <div style="font-size: 0.75rem; color: var(--gray-500);">${typeMap[q.question_type]} | ${q.default_score}分</div>
                            <div style="font-size: 0.875rem;">${(q.stem || '').substring(0, 50)}...</div>
                        </div>
                    </label>
                </div>
            `).join('');
        } catch (err) {
            this.showNotification('加载题目失败', 'error');
        }
    },

    addSelectedQuestions() {
        const checkboxes = document.querySelectorAll('#manualQuestions input:checked');
        const selectedIds = this.selectedPaperQuestions.map(q => q.question_id);
        
        checkboxes.forEach(cb => {
            const qid = parseInt(cb.value);
            if (!selectedIds.includes(qid)) {
                const q = this.availableQuestions.find(x => x.question_id === qid);
                if (q) {
                    this.selectedPaperQuestions.push(q);
                }
            }
        });
        
        this.renderSelectedQuestions();
    },

    renderSelectedQuestions() {
        document.getElementById('selectedCount').textContent = this.selectedPaperQuestions.length;
        
        let totalScore = 0;
        document.getElementById('selectedQuestions').innerHTML = this.selectedPaperQuestions.map((q, index) => {
            totalScore += q.default_score || 0;
            const typeMap = { 1: '单选', 2: '多选', 3: '判断', 4: '填空' };
            return `
                <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; border: 1px solid var(--gray-200); margin-bottom: 8px; border-radius: 6px;">
                    <div>
                        <span style="color: var(--gray-500); font-size: 0.75rem;">${typeMap[q.question_type]}</span>
                        <span style="margin-left: 10px;">${(q.stem || '').substring(0, 40)}...</span>
                    </div>
                    <button class="btn-danger" style="padding: 4px 8px; font-size: 0.75rem;" onclick="App.removeQuestion(${index})">移除</button>
                </div>
            `;
        }).join('') || this.getEmptyState('📝', '暂无题目');
        
        document.getElementById('totalScore').textContent = totalScore;
    },

    removeQuestion(index) {
        this.selectedPaperQuestions.splice(index, 1);
        this.renderSelectedQuestions();
    },

    clearSelectedQuestions() {
        this.selectedPaperQuestions = [];
        this.renderSelectedQuestions();
    },

    toggleRandomOptions(mode) {
        const el = document.getElementById('randomOptions');
        if (el) {
            el.style.display = mode === 2 ? 'block' : 'none';
        }
    },

    async randomGenerate() {
        const subjectId = document.getElementById('paperSubject').value;
        if (!subjectId) {
            this.showNotification('请先选择科目', 'warning');
            return;
        }

        const singleCount = parseInt(document.getElementById('randomSingle').value) || 0;
        const multipleCount = parseInt(document.getElementById('randomMultiple').value) || 0;
        const judgeCount = parseInt(document.getElementById('randomJudge').value) || 0;
        const fillCount = parseInt(document.getElementById('randomFill').value) || 0;

        if (singleCount === 0 && multipleCount === 0 && judgeCount === 0 && fillCount === 0) {
            this.showNotification('请设置题目数量', 'warning');
            return;
        }

        const singleScore = parseInt(document.getElementById('singleScore')?.value) || 5;
        const multipleScore = parseInt(document.getElementById('multipleScore')?.value) || 10;
        const judgeScore = parseInt(document.getElementById('judgeScore')?.value) || 5;
        const fillScore = parseInt(document.getElementById('fillScore')?.value) || 10;

        try {
            const res = await this.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
            if (!res.ok) {
                throw new Error('获取题目失败');
            }
            const data = await res.json();
            const allQuestions = Array.isArray(data) ? data : (data.questions || []);

            if (allQuestions.length === 0) {
                this.showNotification('该科目下暂无题目', 'warning');
                return;
            }

            const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
            allQuestions.forEach(q => {
                const type = parseInt(q.question_type);
                if (counts[type] !== undefined) {
                    counts[type]++;
                }
            });

            let warningMsg = '';
            if (singleCount > counts[1]) warningMsg += `单选题只能选${counts[1]}道 `;
            if (multipleCount > counts[2]) warningMsg += `多选题只能选${counts[2]}道 `;
            if (judgeCount > counts[3]) warningMsg += `判断题只能选${counts[3]}道 `;
            if (fillCount > counts[4]) warningMsg += `填空题只能选${counts[4]}道 `;

            if (warningMsg) {
                this.showNotification(warningMsg, 'warning');
                return;
            }

            const effectiveSingle = Math.min(singleCount, counts[1]);
            const effectiveMultiple = Math.min(multipleCount, counts[2]);
            const effectiveJudge = Math.min(judgeCount, counts[3]);
            const effectiveFill = Math.min(fillCount, counts[4]);

            this.selectedPaperQuestions = [];

            const shuffle = (arr) => {
                const shuffled = [...arr];
                for (let i = shuffled.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
                }
                return shuffled;
            };

            const singles = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 1)).slice(0, effectiveSingle).map(q => ({...q, default_score: singleScore}));
            const multiples = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 2)).slice(0, effectiveMultiple).map(q => ({...q, default_score: multipleScore}));
            const judges = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 3)).slice(0, effectiveJudge).map(q => ({...q, default_score: judgeScore}));
            const fills = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 4)).slice(0, effectiveFill).map(q => ({...q, default_score: fillScore}));

            if (singles.length + multiples.length + judges.length + fills.length === 0) {
                this.showNotification('题目数量不足，请调整数量', 'warning');
                return;
            }

            this.selectedPaperQuestions = [...singles, ...multiples, ...judges, ...fills];
            this.renderSelectedQuestions();
            this.updateTotalScore();
            this.showNotification(`随机生成完成，共${this.selectedPaperQuestions.length}题`, 'success');
        } catch (err) {
            console.error('随机组卷错误:', err);
            this.showNotification('随机组卷失败: ' + err.message, 'error');
        }
    },

    async autoGeneratePaper() {
        const subjectId = document.getElementById('paperSubject').value;
        const targetScore = parseInt(document.getElementById('targetScore').value) || 100;
        const difficulty = document.getElementById('difficultyFilter').value;

        const singleCount = parseInt(document.getElementById('randomSingle').value) || 0;
        const multipleCount = parseInt(document.getElementById('randomMultiple').value) || 0;
        const judgeCount = parseInt(document.getElementById('randomJudge').value) || 0;
        const fillCount = parseInt(document.getElementById('randomFill').value) || 0;

        const singleScore = parseInt(document.getElementById('singleScore').value) || 5;
        const multipleScore = parseInt(document.getElementById('multipleScore').value) || 10;
        const judgeScore = parseInt(document.getElementById('judgeScore').value) || 5;
        const fillScore = parseInt(document.getElementById('fillScore').value) || 10;

        if (!subjectId) {
            this.showNotification('请先选择科目', 'warning');
            return;
        }

        try {
            const res = await this.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
            const data = await res.json();
            let allQuestions = Array.isArray(data) ? data : (data.questions || []);

            if (difficulty) {
                allQuestions = allQuestions.filter(q => q.difficulty === parseInt(difficulty));
            }

            if (allQuestions.length === 0) {
                this.showNotification('该科目下没有符合条件题目', 'error');
                return;
            }

            const shuffle = (arr) => arr.sort(() => Math.random() - 0.5);
            const getRandomItems = (arr, count) => shuffle([...arr]).slice(0, count);

            let selectedQuestions = [];
            let currentScore = 0;
            let attempts = 0;
            const maxAttempts = 100;

            while (Math.abs(currentScore - targetScore) > 5 && attempts < maxAttempts) {
                selectedQuestions = [];

                const singles = getRandomItems(allQuestions.filter(q => q.question_type === 1), singleCount);
                const multiples = getRandomItems(allQuestions.filter(q => q.question_type === 2), multipleCount);
                const judges = getRandomItems(allQuestions.filter(q => q.question_type === 3), judgeCount);
                const fills = getRandomItems(allQuestions.filter(q => q.question_type === 4), fillCount);

                selectedQuestions = [
                    ...singles.map(q => ({...q, default_score: singleScore})),
                    ...multiples.map(q => ({...q, default_score: multipleScore})),
                    ...judges.map(q => ({...q, default_score: judgeScore})),
                    ...fills.map(q => ({...q, default_score: fillScore}))
                ];

                currentScore = selectedQuestions.reduce((sum, q) => sum + (q.default_score || 0), 0);
                attempts++;

                if (currentScore < targetScore - 5) {
                    const extraQuestions = getRandomItems(allQuestions.filter(q => !selectedQuestions.find(s => s.question_id === q.question_id)), 3);
                    for (const eq of extraQuestions) {
                        const score = eq.default_score || 5;
                        if (currentScore + score <= targetScore + 10) {
                            selectedQuestions.push({...eq, default_score: score});
                            currentScore += score;
                        }
                    }
                } else if (currentScore > targetScore + 5) {
                    selectedQuestions.sort((a, b) => b.default_score - a.default_score);
                    while (currentScore > targetScore + 5 && selectedQuestions.length > 1) {
                        const removed = selectedQuestions.pop();
                        currentScore -= removed.default_score;
                    }
                }
            }

            if (Math.abs(currentScore - targetScore) > 10) {
                this.showNotification(`无法达到目标分数，当前 ${currentScore} 分`, 'warning');
                return;
            }

            this.selectedPaperQuestions = selectedQuestions;
            this.renderSelectedQuestions();
            this.updateTotalScore();
            this.showNotification(`自动组卷完成，总分 ${currentScore} 分`, 'success');
        } catch (err) {
            this.showNotification('自动组卷失败', 'error');
        }
    },

    updateTotalScore() {
        const total = this.selectedPaperQuestions.reduce((sum, q) => sum + (q.default_score || 0), 0);
        const el = document.getElementById('totalScore');
        if (el) el.textContent = total;
    },

    async savePaper() {
        const paper_name = document.getElementById('paperName').value.trim();
        const subject_id = parseInt(document.getElementById('paperSubject').value);
        const duration_min = parseInt(document.getElementById('paperDuration').value);

        if (!paper_name) {
            this.showNotification('请输入试卷名称', 'warning');
            return;
        }
        if (!subject_id) {
            this.showNotification('请选择科目', 'warning');
            return;
        }
        if (!duration_min || duration_min < 5) {
            this.showNotification('考试时长不能少于5分钟', 'warning');
            return;
        }
        if (duration_min > 480) {
            this.showNotification('考试时长不能超过8小时', 'warning');
            return;
        }
        if (this.selectedPaperQuestions.length === 0) {
            this.showNotification('请至少选择一道题目', 'warning');
            return;
        }
        if (this.selectedPaperQuestions.length > 200) {
            this.showNotification('题目数量不能超过200道', 'warning');
            return;
        }

        const total_score = this.selectedPaperQuestions.reduce((sum, q) => sum + (q.default_score || 0), 0);
        const questions = this.selectedPaperQuestions.map(q => ({
            question_id: q.question_id,
            default_score: q.default_score,
            actual_score: q.default_score
        }));

        try {
            const res = await this.apiCall(`${API_BASE}/papers`, {
                method: 'POST',
                body: JSON.stringify({
                    subject_id,
                    paper_name,
                    duration_min,
                    total_score,
                    generate_mode: document.querySelector('input[name="generateMode"]:checked').value,
                    status: 1,
                    created_by: this.currentUser.id,
                    questions
                })
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || '创建失败');
            }

            this.selectedPaperQuestions = [];
            this.showNotification('试卷创建成功', 'success');
            this.renderPaperManage();
        } catch (err) {
            console.error('创建试卷失败:', err);
            this.showNotification(err.message, 'error');
        }
    },

    async togglePaperStatus(paperId, currentStatus) {
        try {
            const res = await this.apiCall(`${API_BASE}/papers/${paperId}/status`, {
                method: 'PUT',
                body: JSON.stringify({ status: currentStatus === 1 ? 0 : 1 })
            });
            
            this.renderPaperManage();
            this.showNotification(currentStatus === 1 ? '试卷已禁用' : '试卷已启用', 'success');
        } catch (err) {
            this.showNotification('操作失败', 'error');
        }
    },

    async previewPaper(paperId) {
        try {
            const res = await this.apiCall(`${API_BASE}/papers/${paperId}`);
            const paper = await res.json();
            
            const modal = document.getElementById('paperModal');
            document.getElementById('paperPreviewContent').innerHTML = `
                <h3 style="margin-bottom: 20px;">${paper.paper_name}</h3>
                <p style="color: var(--gray-500); margin-bottom: 20px;">科目: ${paper.subject_name} | 时长: ${paper.duration_min}分钟 | 总分: ${paper.total_score}分</p>
                ${(paper.questions || []).map((q, i) => {
                    const opts = q.options || {};
                    const optStr = Object.entries(opts).map(([k, v]) => `<div>${k}. ${v}</div>`).join('');
                    return `
                        <div style="margin-bottom: 20px; padding: 15px; background: var(--gray-50); border-radius: 8px;">
                            <div style="font-weight: 600;">${i+1}. ${q.stem} (${q.actual_score || q.default_score}分)</div>
                            <div style="margin-top: 10px; color: var(--gray-600);">${optStr}</div>
                            <div style="margin-top: 10px; color: var(--success);">答案: ${q.correct_answer}</div>
                        </div>
                    `;
                }).join('')}
            `;
            modal.classList.add('show');
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    showPaperModal() {
        this.showNotification('试卷创建功能开发中', 'warning');
    },

    async deletePaper(id) {
        if (!confirm('确定删除这份试卷吗？')) return;

        try {
            const res = await this.apiCall(`${API_BASE}/papers/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('删除失败');
            
            await this.renderPaperManage();
            this.showNotification('删除成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async renderExamManage() {
        try {
            const [examsRes, papersRes] = await Promise.all([
                this.apiCall(`${API_BASE}/exams`),
                this.apiCall(`${API_BASE}/papers`)
            ]);

            this.exams = await examsRes.json();
            const papers = await papersRes.json();

            const statusMap = { 1: '未开始', 2: '进行中', 3: '已结束' };

            document.getElementById('examManageContent').innerHTML = `
                <div class="form-inline">
                    <button class="btn-success" onclick="App.showExamModal(${JSON.stringify(papers).replace(/"/g, '&quot;')})">创建考试</button>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>考试名称</th>
                            <th>试卷</th>
                            <th>开始时间</th>
                            <th>结束时间</th>
                            <th>状态</th>
                            <th>操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${this.exams.map(e => `
                            <tr>
                                <td>${e.exam_id}</td>
                                <td>${e.exam_name || '-'}</td>
                                <td>${e.paper_name || '-'}</td>
                                <td>${e.start_time || '-'}</td>
                                <td>${e.end_time || '-'}</td>
                                <td>${statusMap[e.status] || '-'}</td>
                                <td>
                                    ${e.status === 1 ? `<button class="btn-secondary" onclick="App.editExam(${e.exam_id}, ${JSON.stringify(papers).replace(/"/g, '&quot;')})">修改</button>` : ''}
                                    ${this.currentUser.role === 'admin' && e.status !== 3 ? `<button class="btn-warning" onclick="App.terminateExam(${e.exam_id})">终止</button>` : ''}
                                    ${e.status === 1 ? `<button class="btn-danger" onclick="App.deleteExam(${e.exam_id})">删除</button>` : ''}
                                    ${this.currentUser.role === 'admin' && e.status !== 1 ? `<button class="btn-danger" onclick="App.deleteExam(${e.exam_id}, true)">强制删除</button>` : ''}
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="7">暂无考试</td></tr>'}
                    </tbody>
                </table>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    showExamModal(papers) {
        if (!papers || papers.length === 0) {
            this.showNotification('请先创建试卷', 'warning');
            return;
        }

        this.currentEditingExamId = null;
        const modal = document.getElementById('examModal');
        modal.querySelector('.modal-header h3').textContent = '创建考试';
        document.getElementById('examPaperId').innerHTML = papers.map(p => `<option value="${p.paper_id}">${p.paper_name}</option>`).join('');
        document.getElementById('examName').value = '';
        document.getElementById('examStartTime').value = '';
        document.getElementById('examEndTime').value = '';
        modal.classList.add('show');
    },

    async saveExam() {
        const paperId = document.getElementById('examPaperId').value;
        const examName = document.getElementById('examName').value.trim();
        const startTime = document.getElementById('examStartTime').value;
        const endTime = document.getElementById('examEndTime').value;

        if (!paperId) {
            this.showNotification('请选择试卷', 'warning');
            return;
        }
        if (!examName) {
            this.showNotification('请输入考试名称', 'warning');
            return;
        }
        if (!startTime) {
            this.showNotification('请选择开始时间', 'warning');
            return;
        }
        if (!endTime) {
            this.showNotification('请选择结束时间', 'warning');
            return;
        }

        const startDate = new Date(startTime);
        const endDate = new Date(endTime);
        const now = new Date();

        if (startDate >= endDate) {
            this.showNotification('结束时间必须晚于开始时间', 'warning');
            return;
        }

        const earliest = new Date(now.getTime() - 300000);
        if (startDate < earliest) {
            this.showNotification('开始时间不能早于当前时间', 'warning');
            return;
        }

        const duration = (endDate - startDate) / (1000 * 60);
        if (duration < 5) {
            this.showNotification('考试时长不能少于5分钟', 'warning');
            return;
        }
        if (duration > 480) {
            this.showNotification('考试时长不能超过8小时', 'warning');
            return;
        }

        const data = {
            paper_id: parseInt(paperId),
            exam_name: examName,
            start_time: startTime,
            end_time: endTime
        };

        try {
            let res;
            if (this.currentEditingExamId) {
                res = await this.apiCall(`${API_BASE}/exams/${this.currentEditingExamId}`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                this.currentEditingExamId = null;
                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.error || '修改失败');
                }
                this.showNotification('修改成功', 'success');
            } else {
                res = await this.apiCall(`${API_BASE}/exams`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(data)
                });
                if (!res.ok) {
                    const err = await res.json();
                    throw new Error(err.error || '创建失败');
                }
                this.showNotification('创建成功', 'success');
            }

            this.closeModal();
            document.querySelector('#examModal .modal-header h3').textContent = '创建考试';
            await this.renderExamManage();
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async deleteExam(id, force = false) {
        try {
            const exam = this.exams.find(e => e.exam_id === id);
            const statusMap = { 1: '未开始', 2: '进行中', 3: '已结束' };
            
            let confirmMsg = exam 
                ? `确定删除考试"${exam.exam_name}"吗？\n状态：${statusMap[exam.status] || '-'}`
                : '确定删除这场考试吗？';
            
            if (this.currentUser.role === 'admin' && (exam.status !== 1 || force)) {
                confirmMsg += '\n\n⚠️ 警告：此操作将永久删除所有相关数据（包括学生答题记录）！\n继续吗？';
            } else if (exam.status !== 1) {
                confirmMsg += '\n\n此考试已开始或结束，无法删除。如需删除请联系管理员。';
                this.showNotification(confirmMsg, 'warning');
                return;
            }
                
            if (!confirm(confirmMsg)) return;

            const url = force ? `${API_BASE}/exams/${id}?force=true` : `${API_BASE}/exams/${id}`;
            const res = await this.apiCall(url, { method: 'DELETE' });
            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || '删除失败');
            }

            await this.renderExamManage();
            this.showNotification('删除成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async editExam(examId, papers) {
        const exam = this.exams.find(e => e.exam_id === examId);
        if (!exam) return;

        this.currentEditingExamId = examId;
        const modal = document.getElementById('examModal');
        modal.querySelector('.modal-header h3').textContent = '修改考试';
        document.getElementById('examPaperId').innerHTML = papers.map(p => `<option value="${p.paper_id}" ${p.paper_id === exam.paper_id ? 'selected' : ''}>${p.paper_name}</option>`).join('');
        document.getElementById('examName').value = exam.exam_name || '';
        document.getElementById('examStartTime').value = exam.start_time ? exam.start_time.slice(0, 16).replace(' ', 'T') : '';
        document.getElementById('examEndTime').value = exam.end_time ? exam.end_time.slice(0, 16).replace(' ', 'T') : '';
        modal.classList.add('show');
    },

    async terminateExam(id) {
        if (!confirm('确定终止这场考试吗？终止后考生将无法再答题。')) return;

        try {
            const res = await this.apiCall(`${API_BASE}/exams/${id}/terminate`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' }
            });
            if (!res.ok) throw new Error('操作失败');

            await this.renderExamManage();
            this.showNotification('考试已终止', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async renderUserManage() {
        try {
            const res = await this.apiCall(`${API_BASE}/users`);
            this.users = await res.json();

            const roleMap = { 'admin': '管理员', 'teacher': '教师', 'student': '考生' };

            const container = document.getElementById('userList');
            container.innerHTML = `
                <div class="form-inline">
                    <button class="btn-success" onclick="App.showUserModal()">添加用户</button>
                </div>
                <table>
                    <thead>
                        <tr>
                            <th>ID</th>
                            <th>账号</th>
                            <th>姓名</th>
                            <th>性别</th>
                            <th>班级/部门</th>
                            <th>角色</th>
                            <th>操作</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${this.users.map(u => `
                            <tr>
                                <td>${u.user_id}</td>
                                <td>${u.account}</td>
                                <td>${u.real_name}</td>
                                <td>${u.gender === 'M' ? '男' : u.gender === 'F' ? '女' : '-'}</td>
                                <td>${u.class_dept || '-'}</td>
                                <td>${roleMap[u.role]}</td>
                                <td>
                                    <button class="btn-secondary" onclick="App.editUser(${u.user_id})">修改</button>
                                    <button class="btn-danger" onclick="App.deleteUser(${u.user_id})">删除</button>
                                </td>
                            </tr>
                        `).join('') || '<tr><td colspan="7">暂无用户</td></tr>'}
                    </tbody>
                </table>
            `;
        } catch (err) {
            this.showNotification('加载用户失败', 'error');
        }
    },

    showUserModal(user = null) {
        const modal = document.getElementById('userModal');
        const isEdit = !!user;
        modal.querySelector('h3').textContent = isEdit ? '修改用户' : '添加用户';
        
        document.getElementById('userId').value = user?.user_id || '';
        document.getElementById('newUsername').value = user?.account || '';
        document.getElementById('newUsername').disabled = isEdit;
        document.getElementById('newPassword').parentElement.style.display = isEdit ? 'none' : 'block';
        document.getElementById('newPassword').required = !isEdit;
        document.getElementById('newRealName').value = user?.real_name || '';
        document.getElementById('newGender').value = user?.gender || '';
        document.getElementById('newClass').value = user?.class_dept || '';
        document.getElementById('newRole').value = user?.role || 'student';
        
        modal.classList.add('show');
    },

    editUser(id) {
        const user = this.users.find(u => u.user_id === id);
        this.showUserModal(user);
    },

    async saveUser() {
        const userId = document.getElementById('userId').value;
        const isEdit = !!userId;
        
        const data = {
            account: document.getElementById('newUsername').value,
            password: document.getElementById('newPassword').value,
            real_name: document.getElementById('newRealName').value,
            gender: document.getElementById('newGender').value,
            class_dept: document.getElementById('newClass').value,
            role: document.getElementById('newRole').value
        };

        try {
            let url = `${API_BASE}/users`;
            let method = 'POST';
            
            if (isEdit) {
                url = `${API_BASE}/users/${userId}`;
                method = 'PUT';
                data.password = undefined;
            }

            const res = await this.apiCall(url, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            if (!res.ok) throw new Error(isEdit ? '修改失败' : '添加失败');

            this.closeModal();
            await this.renderUserManage();
            this.showNotification(isEdit ? '修改成功' : '添加成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async deleteUser(id) {
        if (!confirm('确定删除这个用户吗？')) return;

        try {
            const res = await this.apiCall(`${API_BASE}/users/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('删除失败');
            
            await this.renderUserManage();
            this.showNotification('删除成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async renderExamMonitor() {
        try {
            const res = await this.apiCall(`${API_BASE}/exams/all`);
            const exams = await res.json();

            // 区分教师和管理员的视图
            const isTeacher = this.currentUser.role === 'teacher';
            
            // 待阅卷的记录（状态为2已交卷且有主观题的）
            const pendingGrading = exams.filter(e => e.status === 2);

            document.getElementById('examMonitorContent').innerHTML = `
                <div class="stats-grid">
                    <div class="stat-card">
                        <h4>考试总数</h4>
                        <div class="value">${exams.length}</div>
                    </div>
                    <div class="stat-card">
                        <h4>已完成</h4>
                        <div class="value">${exams.filter(e => e.status >= 2).length}</div>
                    </div>
                    <div class="stat-card">
                        <h4>待阅卷</h4>
                        <div class="value" style="color: var(--warning);">${pendingGrading.length}</div>
                    </div>
                </div>
                
                <div class="card">
                    <h4 style="margin-bottom: 15px;">考试记录</h4>
                    <table>
                        <thead>
                            <tr>
                                <th>考试名称</th>
                                <th>试卷</th>
                                <th>考生</th>
                                <th>班级</th>
                                <th>成绩</th>
                                <th>状态</th>
                                <th>提交时间</th>
                                <th>操作</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${exams.map(exam => `
                                <tr>
                                    <td>${exam.exam_name || '-'}</td>
                                    <td>${exam.paper_name || '-'}</td>
                                    <td>${exam.student_name || '-'}</td>
                                    <td>${exam.class_dept || '-'}</td>
                                    <td>${exam.total_score || 0}分</td>
                                    <td>
                                        ${exam.status === 1 ? '<span style="color: var(--warning);">进行中</span>' : 
                                          exam.status === 2 ? '<span style="color: var(--primary);">已交卷</span>' : 
                                          '<span style="color: var(--success);">已阅卷</span>'}
                                    </td>
                                    <td>${exam.submit_time || '-'}</td>
                                    <td>
                                        ${isTeacher && exam.status === 2 ? `<button class="btn-primary" onclick="App.gradeExam(${exam.record_id})">阅卷</button>` : 
                                          exam.status >= 2 ? `<button class="btn-secondary" onclick="App.viewScoreDetail(${exam.record_id})">查看</button>` : ''}
                                    </td>
                                </tr>
                            `).join('') || '<tr><td colspan="8">暂无记录</td></tr>'}
                    </tbody>
                    </table>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async gradeExam(recordId) {
        try {
            const res = await this.apiCall(`${API_BASE}/scores/detail/${recordId}`);
            const data = await res.json();
            
            // 找出需要手动批阅的主观题（填空题）
            const subjectiveQuestions = data.details.filter(d => d.question_type === 4);
            
            if (subjectiveQuestions.length === 0) {
                // 没有主观题，直接完成阅卷
                await this.apiCall(`${API_BASE}/exams/${recordId}/grading`, {
                    method: 'POST',
                    body: JSON.stringify({ scores: {} })
                });
                this.showNotification('自动完成阅卷', 'success');
                this.renderExamMonitor();
                return;
            }
            
            document.getElementById('gradingContent').innerHTML = `
                <div style="margin-bottom: 20px;">
                    <h4>考生: ${data.student_name}</h4>
                    <p>考试: ${data.exam_name}</p>
                </div>
                <form id="gradingForm">
                    ${subjectiveQuestions.map((q, i) => `
                        <div style="padding: 15px; margin-bottom: 15px; background: var(--gray-50); border-radius: 8px;">
                            <div style="font-weight: 600; margin-bottom: 10px;">${i+1}. ${q.stem}</div>
                            <div style="font-size: 0.875rem; color: var(--gray-600); margin-bottom: 10px;">
                                考生答案: <strong>${q.user_answer || '未作答'}</strong> | 正确答案: <strong>${q.correct_answer}</strong>
                            </div>
                            <div class="form-group" style="margin-bottom: 0;">
                                <label>评分 (满分 ${q.default_score}分)</label>
                                <input type="number" name="score_${q.question_id}" value="${q.earned_score || 0}" min="0" max="${q.default_score}" style="width: 100px;">
                            </div>
                        </div>
                    `).join('')}
                    <button type="submit" class="btn-primary">提交阅卷结果</button>
                </form>
            `;
            
            document.getElementById('gradingForm').addEventListener('submit', async (e) => {
                e.preventDefault();
                const formData = new FormData(e.target);
                const scores = {};
                
                subjectiveQuestions.forEach(q => {
                    scores[q.question_id] = parseInt(formData.get(`score_${q.question_id}`)) || 0;
                });
                
                try {
                    await this.apiCall(`${API_BASE}/exams/${recordId}/grading`, {
                        method: 'POST',
                        body: JSON.stringify({ scores })
                    });
                    
                    this.closeModal();
                    this.showNotification('阅卷完成', 'success');
                    this.renderExamMonitor();
                } catch (err) {
                    this.showNotification('提交失败', 'error');
                }
            });
            
            document.getElementById('gradingModal').classList.add('show');
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async renderScoreStats() {
        try {
            const res = await this.apiCall(`${API_BASE}/scores/stats`);
            const stats = await res.json();

            document.getElementById('scoreStatsContent').innerHTML = `
                <div class="stats-grid">
                    <div class="stat-card">
                        <h4>平均分</h4>
                        <div class="value">${stats.average || 0}</div>
                    </div>
                    <div class="stat-card">
                        <h4>及格率</h4>
                        <div class="value">${stats.passRate || 0}%</div>
                    </div>
                    <div class="stat-card">
                        <h4>考试人数</h4>
                        <div class="value">${stats.total || 0}</div>
                    </div>
                </div>
                <div class="table-container">
                    <h3>各题正确率</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>题目ID</th>
                                <th>题干</th>
                                <th>正确率</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${(stats.questionStats || []).map(q => `
                                <tr>
                                    <td>${q.questionId}</td>
                                    <td>${(q.stem || '').substring(0, 40)}...</td>
                                    <td>${q.correctRate}%</td>
                                </tr>
                            `).join('') || '<tr><td colspan="3">暂无数据</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async renderMyExams() {
        try {
            const res = await this.apiCall(`${API_BASE}/exams/available/${this.currentUser.id}`);
            const exams = await res.json();

            document.getElementById('myExamsContent').innerHTML = `
                <div class="table-container">
                    <h3>可参加的考试</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>考试名称</th>
                                <th>试卷</th>
                                <th>考试时间</th>
                                <th>操作</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${exams.length ? exams.map(e => `
                                <tr>
                                    <td>${e.exam_name}</td>
                                    <td>${e.paper_name}</td>
                                    <td>${e.duration_min}分钟</td>
                                    <td><button class="btn-primary" onclick="App.startExam(${e.exam_id})">开始考试</button></td>
                                </tr>
                            `).join('') : '<tr><td colspan="4">暂无可用考试</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

async renderMyScores() {
        try {
            const res = await this.apiCall(`${API_BASE}/exams/student/${this.currentUser.id}`);
            const exams = await res.json();

            document.getElementById('myScoresContent').innerHTML = `
                <div class="card" style="max-width: 900px; margin: 0 auto;">
                    <h3 class="card-title" style="margin-bottom: 20px;">我的成绩</h3>
                    <table>
                        <thead>
                            <tr>
                                <th>考试名称</th>
                                <th>试卷</th>
                                <th>成绩</th>
                                <th>考试时间</th>
                                <th>状态</th>
                                <th>操作</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${exams.length ? exams.map(exam => `
                                <tr>
                                    <td>${exam.exam_name || '-'}</td>
                                    <td>${exam.paper_name || '-'}</td>
                                    <td>${exam.status === 3 ? `<span style="color: ${exam.total_score >= 60 ? '#28a745' : '#dc3545'}; font-weight: 600;">${exam.total_score}分</span>` : '<span style="color: var(--gray-400);">等待阅卷</span>'}</td>
                                    <td>${exam.start_time || '-'}</td>
                                    <td><span class="badge ${exam.status === 2 ? 'badge-warning' : 'badge-success'}">${exam.status === 1 ? '进行中' : exam.status === 2 ? '等待阅卷' : '已阅卷'}</span></td>
                                    <td>
                                        ${exam.status === 3 ? `<button class="btn-secondary" onclick="App.viewScoreDetail(${exam.record_id})">查看详情</button>` : ''}
                                    </td>
                                </tr>
                            `).join('') : '<tr><td colspan="6">暂无考试记录</td></tr>'}
                        </tbody>
                    </table>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async viewScoreDetail(recordId) {
        try {
            const res = await this.apiCall(`${API_BASE}/scores/detail/${recordId}`);
            const data = await res.json();

            document.getElementById('scoreDetailContent').innerHTML = `
                <div style="margin-bottom: 20px;">
                    <h4>考试: ${data.exam_name}</h4>
                    <p>总分: <strong style="font-size: 1.5rem; color: var(--primary);">${data.total_score}</strong> 分</p>
                    <p>考试时间: ${data.submit_time}</p>
                </div>
                <h4 style="margin-bottom: 15px;">答题详情</h4>
                ${data.details.map((d, i) => {
                    const statusColor = d.is_correct === null ? 'var(--gray-300)' : (d.is_correct ? 'var(--success)' : 'var(--danger)');
                    const statusBg = d.is_correct === null ? 'rgba(156,163,175,0.1)' : (d.is_correct ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)');
                    return `
                    <div style="padding: 15px; margin-bottom: 10px; background: ${statusBg}; border-radius: 8px; border-left: 4px solid ${statusColor};">
                        <div style="font-weight: 600; margin-bottom: 8px;">${i+1}. ${d.stem}</div>
                        <div style="font-size: 0.875rem; color: var(--gray-600);">
                            <div>你的答案: <strong>${d.user_answer || '未作答'}</strong></div>
                            ${d.is_correct === null ? '<div style="color: var(--gray-400);">等待教师阅卷</div>' : `<div>正确答案: <strong>${d.correct_answer}</strong></div>
                            <div>得分: ${d.earned_score} / ${d.default_score} 分</div>`}
                        </div>
                    </div>`;
                }).join('')}
            `;
            
            document.getElementById('scoreDetailModal').classList.add('show');
        } catch (err) {
            this.showNotification('加载详情失败', 'error');
        }
    },

    async startExam(examId) {
        try {
            const startRes = await this.apiCall(`${API_BASE}/exams/start`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ exam_id: examId, user_id: this.currentUser.id })
            });

            if (!startRes.ok) {
                const err = await startRes.json();
                throw new Error(err.error || '开始考试失败');
            }

            const startData = await startRes.json();
            this.currentRecordId = startData.record_id;

            const [examRes, paperRes] = await Promise.all([
                this.apiCall(`${API_BASE}/exams`).then(r => r.json()).then(es => es.find(e => e.exam_id === examId)),
                this.apiCall(`${API_BASE}/exams/all`).then(r => r.json())
            ]);

            const paperDetailRes = await this.apiCall(`${API_BASE}/papers/${examRes.paper_id}`);
            const paper = await paperDetailRes.json();

            this.currentExam = {
                examId,
                recordId: this.currentRecordId,
                paper,
                questions: paper.questions || [],
                answers: {},
                currentIndex: 0,
                timeLeft: paper.duration_min * 60
            };

            this.showExamPage();
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    showExamPage() {
        const mainAppEl = document.getElementById('mainApp');
        if (mainAppEl) mainAppEl.style.display = 'none';
        const examPageEl = document.getElementById('examPage');
        if (examPageEl) examPageEl.style.display = 'block';

        document.getElementById('examTitle').textContent = this.currentExam.paper.paper_name;
        document.getElementById('examTotalTime').textContent = this.currentExam.paper.duration_min + '分钟';
        this.updateNetworkStatusUI(this.isOnline);

        if (this.examTimer) clearInterval(this.examTimer);
        
        // 定时保存答卷（每30秒）
        this.autoSaveTimer = setInterval(() => {
            this.autoSaveAnswer();
        }, 30000);
        
        this.examTimer = setInterval(() => {
            this.currentExam.timeLeft--;
            const min = Math.floor(this.currentExam.timeLeft / 60);
            const sec = this.currentExam.timeLeft % 60;
            document.getElementById('examTimer').textContent = `${min}:${sec.toString().padStart(2, '0')}`;
            
            if (this.currentExam.timeLeft <= 0) {
                this.submitExam();
            }
        }, 1000);

        this.renderQuestion(0);
    },

    async autoSaveAnswer() {
        if (!this.currentRecordId || this._submitting) return;

        const saveData = {
            recordId: this.currentRecordId,
            answers: this.currentExam.answers,
            status: 1,
            timestamp: Date.now()
        };

        if (!this.isOnline) {
            localStorage.setItem('offline_answer_' + this.currentRecordId, JSON.stringify(saveData));
            console.log('网络已断开，答题数据已缓存到本地');
            return;
        }

        try {
            const res = await this.apiCall(`${API_BASE}/exams/${this.currentRecordId}`, {
                method: 'PUT',
                body: JSON.stringify(saveData)
            });
            localStorage.setItem('last_save_time_' + this.currentRecordId, saveData.timestamp);
            console.log('答卷已自动保存');
        } catch (err) {
            localStorage.setItem('offline_answer_' + this.currentRecordId, JSON.stringify(saveData));
            console.error('自动保存失败，已缓存到本地', err);
        }
    },

    async reconnectAndSync() {
        if (!this.currentRecordId || !this.currentExam) return;

        const offlineData = localStorage.getItem('offline_answer_' + this.currentRecordId);
        if (!offlineData) return;

        const data = JSON.parse(offlineData);
        const lastSaveTime = localStorage.getItem('last_save_time_' + this.currentRecordId);

        if (!lastSaveTime || data.timestamp > parseInt(lastSaveTime)) {
            try {
                const res = await this.apiCall(`${API_BASE}/exams/${this.currentRecordId}`, {
                    method: 'PUT',
                    body: JSON.stringify({ answers: data.answers, status: 1, force: true })
                });
                if (res.ok) {
                    localStorage.setItem('last_save_time_' + this.currentRecordId, data.timestamp);
                    localStorage.removeItem('offline_answer_' + this.currentRecordId);
                    console.log('断网期间的答题数据已同步');
                    this.showNotification('答题数据已同步', 'success');
                }
            } catch (err) {
                console.error('同步失败', err);
            }
        }
    },

    renderQuestion(index) {
        const q = this.currentExam.questions[index];
        if (!q) return;

        document.getElementById('currentQIndex').textContent = index + 1;
        document.getElementById('totalQCount').textContent = this.currentExam.questions.length;

        const currentAnswer = this.currentExam.answers[q.question_id] || '';

        if (q.question_type === 4) {
            document.getElementById('questionContent').innerHTML = `
                <div class="question-number">第 ${index + 1} 题 (${q.actual_score || q.default_score}分) [填空题]</div>
                <div class="question-content">${q.stem}</div>
                <div style="margin-top: 15px;">
                    <input type="text" id="fillBlankInput" value="${currentAnswer}"
                        placeholder="请输入答案"
                        style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px;"
                        onchange="App.selectAnswer(this.value)">
                </div>
            `;
        } else {
            const options = q.options || {};
            const currentAnswer = this.currentExam.answers[q.question_id] || '';
            const selectedArr = currentAnswer.split(',').map(s => s.trim()).filter(s => s);

            let optionEntries = [];
            if (typeof options === 'object' && !Array.isArray(options)) {
                optionEntries = Object.entries(options).filter(([_, text]) => text && text.trim() !== '');
            }

            const optionsHtml = optionEntries.map(([letter, text]) => {
                const isSelected = q.question_type === 2 ? selectedArr.includes(letter) : currentAnswer === letter;
                if (q.question_type === 2) {
                    return `<li class="${isSelected ? 'selected' : ''}" onclick="App.selectAnswer('${letter}')">
                        <input type="checkbox" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation(); App.selectAnswer('${letter}')"> ${letter}. ${text}
                    </li>`;
                }
                return `<li class="${isSelected ? 'selected' : ''}" onclick="App.selectAnswer('${letter}')">${letter}. ${text}</li>`;
            }).join('');

            const typeLabels = { 1: '[单选题]', 2: '[多选题]', 3: '[判断题]' };
            document.getElementById('questionContent').innerHTML = `
                <div class="question-number">第 ${index + 1} 题 (${q.actual_score || q.default_score}分) ${typeLabels[q.question_type] || ''}</div>
                <div class="question-content">${q.stem}</div>
                <ul class="options-list">${optionsHtml}</ul>
            `;
        }

        this.renderQuestionNav();
    },

    selectAnswer(letter) {
        const q = this.currentExam.questions[this.currentExam.currentIndex];
        if (q.question_type === 2) {
            const current = this.currentExam.answers[q.question_id] || '';
            const selected = current.split(',').map(s => s.trim()).filter(s => s);
            if (selected.includes(letter)) {
                this.currentExam.answers[q.question_id] = selected.filter(s => s !== letter).join(',');
            } else {
                this.currentExam.answers[q.question_id] = [...selected, letter].join(',');
            }
        } else {
            this.currentExam.answers[q.question_id] = letter;
        }
        this.renderQuestion(this.currentExam.currentIndex);
    },

    renderQuestionNav() {
        const nav = document.getElementById('questionNavItems');
        nav.innerHTML = this.currentExam.questions.map((q, i) => {
            let cls = 'nav-item';
            if (this.currentExam.currentIndex === i) cls += ' current';
            else if (this.currentExam.answers[q.question_id]) cls += ' answered';
            else cls += ' unanswered';
            return `<div class="${cls}" onclick="App.goToQuestion(${i})">${i + 1}</div>`;
        }).join('');
    },

    goToQuestion(index) {
        this.currentExam.currentIndex = index;
        this.renderQuestion(index);
    },

    prevQuestion() {
        if (this.currentExam.currentIndex > 0) {
            this.goToQuestion(this.currentExam.currentIndex - 1);
        }
    },

    nextQuestion() {
        if (this.currentExam.currentIndex < this.currentExam.questions.length - 1) {
            this.goToQuestion(this.currentExam.currentIndex + 1);
        }
    },

    async submitExam() {
        clearInterval(this.examTimer);
        clearInterval(this.autoSaveTimer);
        this._submitting = true;
        
        try {
            const res = await this.apiCall(`${API_BASE}/exams/${this.currentRecordId}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ answers: this.currentExam.answers, status: 2 })
            });

            const result = await res.json();

            const examPageEl = document.getElementById('examPage');
            if (examPageEl) examPageEl.style.display = 'none';
            const mainAppEl = document.getElementById('mainApp');
            if (mainAppEl) mainAppEl.style.display = 'flex';
            this.showPage('myScores');
            
            this.showNotification(result.message || '试卷提交成功', 'success');
        } catch (err) {
            this.showNotification('提交失败', 'error');
        }
    },

    showNotification(message, type) {
        const noti = document.createElement('div');
        noti.className = `notification ${type}`;
        noti.textContent = message;
        document.body.appendChild(noti);
        
        setTimeout(() => noti.remove(), 3000);
    },

    async renderSubjectManage(page = 1) {
        if (this.currentUser.role !== 'admin') {
            this.showNotification('权限不足', 'error');
            this.showPage('dashboard');
            return;
        }

        this.subjectPage = page;
        try {
            const res = await this.apiCall(`${API_BASE}/questions/subjects`);
            const data = await res.json();
            const allSubjects = Array.isArray(data) ? data : (data.subjects || []);
            this.subjectTotal = allSubjects.length;
            
            const start = (page - 1) * this.subjectPageSize;
            const end = start + this.subjectPageSize;
            const paginatedSubjects = allSubjects.slice(start, end);
            const totalPages = Math.ceil(this.subjectTotal / this.subjectPageSize);

            document.getElementById('subjectManageContent').innerHTML = `
                <div style="display: flex; flex-direction: column; gap: 24px; max-width: 900px;">

                    <!-- 统计卡片 -->
                    <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px;">
                        <div style="background: linear-gradient(135deg, #3b82f6, #2563eb); padding: 20px; border-radius: 12px; color: white;">
                            <div style="font-size: 2rem; font-weight: 700;">${this.subjectTotal}</div>
                            <div style="font-size: 0.85rem; opacity: 0.9;">科目总数</div>
                        </div>
                        <div style="background: linear-gradient(135deg, #10b981, #059669); padding: 20px; border-radius: 12px; color: white;">
                            <div style="font-size: 2rem; font-weight: 700;">${paginatedSubjects.length}</div>
                            <div style="font-size: 0.85rem; opacity: 0.9;">当前页科目</div>
                        </div>
                        <div style="background: linear-gradient(135deg, #8b5cf6, #7c3aed); padding: 20px; border-radius: 12px; color: white;">
                            <div style="font-size: 2rem; font-weight: 700;">${totalPages}</div>
                            <div style="font-size: 0.85rem; opacity: 0.9;">总页数</div>
                        </div>
                    </div>

                    <!-- 主卡片 -->
                    <div class="card" style="padding: 0; overflow: hidden;">
                        <!-- 头部 -->
                        <div style="padding: 20px 24px; border-bottom: 1px solid var(--gray-100); display: flex; justify-content: space-between; align-items: center; background: linear-gradient(to right, #f8fafc, #f1f5f9);">
                            <div style="display: flex; align-items: center; gap: 12px;">
                                <div style="width: 44px; height: 44px; background: linear-gradient(135deg, var(--primary), #6366f1); border-radius: 12px; display: flex; align-items: center; justify-content: center; color: white; font-size: 1.3rem; box-shadow: 0 4px 12px rgba(79, 70, 229, 0.3);">📚</div>
                                <div>
                                    <h3 style="margin: 0; font-size: 1.1rem; font-weight: 600; color: var(--gray-800);">科目管理</h3>
                                    <p style="margin: 4px 0 0; color: var(--gray-500); font-size: 0.8rem;">管理系统中的科目分类</p>
                                </div>
                            </div>
                            <button class="btn-success" style="padding: 10px 20px; display: inline-flex; align-items: center; gap: 8px; font-weight: 500; box-shadow: 0 2px 8px rgba(16, 185, 129, 0.3);" onclick="App.showSubjectModal()">
                                <span style="font-size: 1rem;">➕</span> 新增科目
                            </button>
                        </div>

                        <!-- 表格 -->
                        <div style="overflow-x: auto;">
                            <table>
                                <thead>
                                    <tr>
                                        <th style="width: 80px; background: #fafafa;">
                                            <div style="display: flex; align-items: center; gap: 6px;">
                                                <span>ID</span>
                                            </div>
                                        </th>
                                        <th style="background: #fafafa;">科目名称</th>
                                        <th style="width: 180px; background: #fafafa;">创建时间</th>
                                        <th style="width: 160px; background: #fafafa;">操作</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${paginatedSubjects.length === 0 ? `<tr><td colspan="4" style="padding: 48px; text-align: center;">${this.getEmptyState('📚', '暂无科目')}</td></tr>` : paginatedSubjects.map((s, index) => `
                                        <tr style="${index % 2 === 0 ? 'background: #fff;' : 'background: #fafbfc;'}">
                                            <td>
                                                <span style="display: inline-block; width: 28px; height: 28px; background: linear-gradient(135deg, var(--primary), #6366f1); color: white; border-radius: 8px; text-align: center; line-height: 28px; font-weight: 600; font-size: 0.85rem;">${s.subject_id}</span>
                                            </td>
                                            <td>
                                                <div style="display: flex; align-items: center; gap: 10px;">
                                                    <span style="font-size: 1.2rem;">📖</span>
                                                    <span style="font-weight: 600; font-size: 1rem; color: var(--gray-800);">${s.subject_name}</span>
                                                </div>
                                            </td>
                                            <td>
                                                <span style="color: var(--gray-500); font-size: 0.85rem; display: flex; align-items: center; gap: 6px;">
                                                    <span>📅</span> ${s.created_at ? new Date(s.created_at).toLocaleDateString() : '-'}
                                                </span>
                                            </td>
                                            <td>
                                                <div style="display: flex; gap: 8px;">
                                                    <button class="btn-secondary" style="padding: 6px 14px; font-size: 0.85rem; display: flex; align-items: center; gap: 4px;" onclick="App.editSubject(${s.subject_id}, '${s.subject_name}')">
                                                        <span>✏️</span> 编辑
                                                    </button>
                                                    <button class="btn-danger" style="padding: 6px 14px; font-size: 0.85rem; display: flex; align-items: center; gap: 4px;" onclick="App.deleteSubject(${s.subject_id})">
                                                        <span>🗑️</span> 删除
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>

                        <!-- 分页 -->
                        ${this.getPaginationHtml(this.subjectPage, totalPages, 'App.goToSubjectPage')}
                    </div>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async goToSubjectPage(page) {
        await this.renderSubjectManage(page);
    },
    
    async searchSubjects(page = 1) {
        await this.renderSubjectManage(page);
    },

    showSubjectModal(subject = null) {
        const isEdit = !!subject;
        const modal = document.getElementById('subjectModal');
        document.getElementById('subjectId').value = subject?.id || '';
        document.getElementById('subjectName').value = subject?.name || '';
        modal.querySelector('h3').textContent = isEdit ? '编辑科目' : '新增科目';
        modal.classList.add('show');
    },

    async saveSubject() {
        const id = document.getElementById('subjectId').value;
        const subject_name = document.getElementById('subjectName').value;

        try {
            const url = id ? `${API_BASE}/questions/subjects/${id}` : `${API_BASE}/questions/subjects`;
            const method = id ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ subject_name })
            });

            if (!res.ok) throw new Error('保存失败');

            this.closeModal();
            this.renderSubjectManage();
            this.showNotification('保存成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async deleteSubject(id) {
        if (!confirm('确定删除此科目吗？')) return;

        try {
            const res = await this.apiCall(`${API_BASE}/questions/subjects/${id}`, { method: 'DELETE' });
            if (!res.ok) throw new Error('删除失败');

            this.renderSubjectManage();
            this.showNotification('删除成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    editSubject(id, name) {
        this.showSubjectModal({ id, name });
    },

    async renderMyProfile() {
        try {
            const res = await this.apiCall(`${API_BASE}/users/profile`);
            const user = await res.json();

            const roleMap = { 'admin': '管理员', 'teacher': '教师', 'student': '考生' };

            document.getElementById('myProfileContent').innerHTML = `
                <div class="card" style="max-width: 600px; margin: 0 auto;">
                    <h3 class="card-title" style="margin-bottom: 24px;">个人信息</h3>
                    <form onsubmit="event.preventDefault(); App.updateProfile();">
                        <div class="form-group">
                            <label>账号</label>
                            <input type="text" value="${user.account}" disabled>
                        </div>
                        <div class="form-group">
                            <label>姓名</label>
                            <input type="text" id="profileRealName" value="${user.real_name || ''}" required>
                        </div>
                        <div class="form-group">
                            <label>性别</label>
                            <select id="profileGender">
                                <option value="">请选择</option>
                                <option value="M" ${user.gender === 'M' ? 'selected' : ''}>男</option>
                                <option value="F" ${user.gender === 'F' ? 'selected' : ''}>女</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label>班级/部门</label>
                            <input type="text" id="profileClass" value="${user.class_dept || ''}">
                        </div>
                        <div class="form-group">
                            <label>角色</label>
                            <input type="text" value="${roleMap[user.role]}" disabled>
                        </div>
                        <div class="form-group">
                            <label>新密码（不修改请留空）</label>
                            <input type="password" id="profilePassword" placeholder="请输入新密码">
                        </div>
                        <button type="submit" class="btn-primary">保存修改</button>
                    </form>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async updateProfile() {
        const data = {
            real_name: document.getElementById('profileRealName').value,
            gender: document.getElementById('profileGender').value,
            class_dept: document.getElementById('profileClass').value,
            password: document.getElementById('profilePassword').value || undefined
        };

        try {
            const res = await this.apiCall(`${API_BASE}/users/profile`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data)
            });

            if (!res.ok) throw new Error('更新失败');

            this.showNotification('更新成功', 'success');
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

async renderSystemSettings() {
        try {
            const res = await this.apiCall(`${API_BASE}/stats`);
            const stats = await res.json();

            document.getElementById('systemSettingsContent').innerHTML = `
                <div class="card" style="max-width: 800px; margin: 0 auto;">
                    <h3 class="card-title" style="margin-bottom: 20px;">系统设置</h3>
                    
                    <div class="form-group" style="margin-bottom: 20px;">
                        <label>系统统计</label>
                        <div class="stats-grid">
                            <div class="stat-card">
                                <h4>用户总数</h4>
                                <div class="value">${stats.totalUsers || 0}</div>
                            </div>
                            <div class="stat-card">
                                <h4>题目总数</h4>
                                <div class="value">${stats.totalQuestions || 0}</div>
                            </div>
                            <div class="stat-card">
                                <h4>试卷总数</h4>
                                <div class="value">${stats.totalPapers || 0}</div>
                            </div>
                            <div class="stat-card">
                                <h4>考试次数</h4>
                                <div class="value">${stats.totalExams || 0}</div>
                            </div>
                        </div>
                    </div>

                    <div class="form-group" style="margin-bottom: 20px;">
                        <label>数据库维护</label>
                        <div style="display: flex; flex-direction: column; gap: 10px;">
                            <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                                <button class="btn-warning" onclick="App.resetExamIds()" style="width: 200px; margin: 0 auto;">
                                    🔄 重置考试ID
                                </button>
                                <button class="btn-warning" onclick="App.resetAllIds()" style="width: 200px; margin: 0 auto;">
                                    🔄 重排所有ID
                                </button>
                            </div>
                            <p style="font-size: 0.8rem; color: var(--gray-500); text-align: center;">
                                重置考试ID：将考试ID重置为连续值，解决删除后ID空洞问题
                            </p>
                            <p style="font-size: 0.8rem; color: var(--gray-500); text-align: center;">
                                重排所有ID：重排所有表的ID为连续值，解决删除后ID空洞问题
                            </p>
                        </div>
                    </div>
                </div>
            `;
        } catch (err) {
            this.showNotification('加载失败', 'error');
        }
    },

    async resetAllIds() {
        if (!confirm('确定要重排所有ID吗？此操作会重新排列所有表的ID，可能需要较长时间。')) {
            return;
        }

        this.showNotification('正在重排ID，请稍候...', 'info');

        try {
            const res = await this.apiCall(`${API_BASE}/admin/reset-ids`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || '重排ID失败');
            }

            this.showNotification('所有ID已重置为连续值', 'success');
            await this.renderSystemSettings();
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async resetExamIds() {
        if (!confirm('确定要重置考试ID吗？此操作会重新排列考试表的ID，可能需要较长时间。')) {
            return;
        }

        this.showNotification('正在重置考试ID，请稍候...', 'info');

        try {
            const res = await this.apiCall(`${API_BASE}/admin/reset-exam-ids`, {
                method: 'POST',
                headers: { 'Authorization': `Bearer ${this.token}` }
            });

            if (!res.ok) {
                const err = await res.json();
                throw new Error(err.error || '重置考试ID失败');
            }

            this.showNotification('考试ID已重置为连续值', 'success');
            await this.renderSystemSettings();
        } catch (err) {
            this.showNotification(err.message, 'error');
        }
    },

    async saveSystemSettings() {
        this.showNotification('设置已保存（演示功能）', 'success');
    },

    async backupDatabase() {
        this.showNotification('数据库备份功能开发中', 'warning');
    }
};

document.addEventListener('DOMContentLoaded', () => App.init());