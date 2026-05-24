// 题库管理 — 题目 CRUD

App.renderQuestionManage = async function (page = 1) {
    App.questionPage = page;
    try {
        await App.loadSubjects();

        const subject_id = document.getElementById('searchSubject')?.value || '';
        const question_type = document.getElementById('searchType')?.value || '';
        const difficulty = document.getElementById('searchDifficulty')?.value || '';

        const params = new URLSearchParams();
        if (subject_id) params.append('subject_id', subject_id);
        if (question_type) params.append('question_type', question_type);
        if (difficulty) params.append('difficulty', difficulty);
        params.append('page', page);
        params.append('page_size', App.questionPageSize);

        const res = await App.apiCall(`${API_BASE}/questions?${params.toString()}`);
        const data = await res.json();

        const paginatedQuestions = data.questions || [];
        App.questions = paginatedQuestions;
        App.questionTotal = data.total || 0;
        const start = (page - 1) * App.questionPageSize;
        const end = start + App.questionPageSize;

        const typeMap = { 1: '单选题', 2: '多选题', 3: '判断题', 4: '填空题' };
        const diffMap = { 1: '简单', 2: '中等', 3: '困难' };
        const typeColorMap = { 1: '#3b82f6', 2: '#8b5cf6', 3: '#f59e0b', 4: '#10b981' };

        const totalPages = Math.ceil(App.questionTotal / App.questionPageSize);

        const showingInfo = `<div class="showing-info" style="margin-bottom: 12px; color: var(--gray-600); font-size: 0.9rem;">显示 ${start + 1}-${Math.min(end, App.questionTotal)} 条，共 ${App.questionTotal} 条</div>`;

        const container = document.getElementById('questionList');
        container.innerHTML = `
            <div style="background: white; border-radius: 12px; padding: 20px; box-shadow: var(--shadow); margin-bottom: 20px;">
                <div style="display: flex; flex-wrap: wrap; gap: 12px; align-items: center;">
                    <select id="searchSubject" style="min-width: 140px; padding: 8px 12px; border: 1px solid var(--gray-300); border-radius: 8px;">
                        <option value="">全部科目</option>
                        ${App.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('')}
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
                        ${paginatedQuestions.length === 0 ? `<tr><td colspan="8" style="padding: 40px; text-align: center;">${App.getEmptyState('📝', '暂无题目')}</td></tr>` : paginatedQuestions.map(q => `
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

            ${App.getPaginationHtml(App.questionPage, totalPages, 'App.goToQuestionPage')}

            <button onclick="window.scrollTo({top: 0, behavior: 'smooth'})" style="position: fixed; bottom: 30px; right: 30px; width: 50px; height: 50px; border-radius: 50%; background: linear-gradient(135deg, var(--primary), #6366f1); color: white; border: none; cursor: pointer; box-shadow: 0 4px 15px rgba(79, 70, 229, 0.4); font-size: 1.2rem; z-index: 1000;">↑</button>
        `;
    } catch (err) {
        App.showNotification('加载题目失败', 'error');
    }
};

App.goToQuestionPage = async function (page) {
    window.scrollTo({ top: 0, behavior: 'auto' });
    await App.renderQuestionManage(page);
};

App.searchQuestions = async function () {
    await App.renderQuestionManage(1);
};

App.showQuestionModal = function (question = null) {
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

    const fillSubject = () => {
        document.getElementById('qSubject').innerHTML = App.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('');
        document.getElementById('qSubject').value = question?.subject_id || (App.subjects[0]?.subject_id || 1);
    };

    if (App.subjects.length === 0) {
        App.loadSubjects().then(fillSubject);
    } else {
        fillSubject();
    }

    modal.classList.add('show');
};

App.saveQuestion = async function () {
    const id = document.getElementById('qId').value;
    const question_type = parseInt(document.getElementById('qType').value);

    if (!document.getElementById('qSubject').value || !document.getElementById('qContent').value || !document.getElementById('qAnswer').value) {
        App.showNotification('请填写完整信息', 'warning');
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
        created_by: App.currentUser.id
    };

    try {
        const url = id ? `${API_BASE}/questions/${id}` : `${API_BASE}/questions`;
        const method = id ? 'PUT' : 'POST';

        const res = await App.apiCall(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!res.ok) throw new Error('保存失败');

        App.closeModal();
        await App.renderQuestionManage();
        App.showNotification('保存成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.deleteQuestion = async function (id) {
    if (!confirm('确定删除这道题目吗？')) return;

    try {
        const res = await App.apiCall(`${API_BASE}/questions/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('删除失败');

        await App.renderQuestionManage();
        App.showNotification('删除成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.editQuestion = function (id) {
    const question = App.questions.find(q => q.question_id === id);
    App.showQuestionModal(question);
};
