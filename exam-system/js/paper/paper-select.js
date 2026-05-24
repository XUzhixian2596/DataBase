// 试卷管理 — 选题、组卷辅助

App.onSubjectChange = async function () {
    const subjectId = document.getElementById('paperSubject').value;
    App.loadQuestionsForPaper();
    if (subjectId) {
        App.loadQuestionCounts(subjectId);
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
};

App.loadQuestionCounts = async function (subjectId) {
    try {
        const res = await App.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
        const data = await res.json();
        const questions = Array.isArray(data) ? data : (data.questions || []);

        const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
        questions.forEach(q => {
            const type = parseInt(q.question_type);
            if (counts[type] !== undefined) counts[type]++;
        });

        document.getElementById('questionCountInfo').innerHTML = `
            <strong>当前科目可用题目：</strong>
            单选题 <span style="color: var(--primary); font-weight: bold;">${counts[1]}</span> 道，
            多选题 <span style="color: var(--primary); font-weight: bold;">${counts[2]}</span> 道，
            判断题 <span style="color: var(--primary); font-weight: bold;">${counts[3]}</span> 道，
            填空题 <span style="color: var(--primary); font-weight: bold;">${counts[4]}</span> 道
        `;

        const inputs = {
            randomSingle: counts[1],
            randomMultiple: counts[2],
            randomJudge: counts[3],
            randomFill: counts[4]
        };

        Object.entries(inputs).forEach(([id, max]) => {
            const el = document.getElementById(id);
            if (el) {
                el.max = max;
                el.value = Math.min(parseInt(el.value) || 0, max);
            }
        });

        document.getElementById('singleLimit').textContent = `/${counts[1]}`;
        document.getElementById('multipleLimit').textContent = `/${counts[2]}`;
        document.getElementById('judgeLimit').textContent = `/${counts[3]}`;
        document.getElementById('fillLimit').textContent = `/${counts[4]}`;
    } catch (err) {
        console.error('获取题目数量失败:', err);
    }
};

App.loadQuestionsForPaper = async function () {
    const subjectId = document.getElementById('paperSubject').value;
    if (!subjectId) return;

    try {
        const res = await App.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
        const data = await res.json();
        App.availableQuestions = Array.isArray(data) ? data : (data.questions || []);

        const typeMap = { 1: '单选题', 2: '多选题', 3: '判断题', 4: '填空题' };

        document.getElementById('manualQuestions').innerHTML = App.availableQuestions.map(q => `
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
        App.showNotification('加载题目失败', 'error');
    }
};

App.addSelectedQuestions = function () {
    const checkboxes = document.querySelectorAll('#manualQuestions input:checked');
    const selectedIds = App.selectedPaperQuestions.map(q => q.question_id);

    checkboxes.forEach(cb => {
        const qid = parseInt(cb.value);
        if (!selectedIds.includes(qid)) {
            const q = App.availableQuestions.find(x => x.question_id === qid);
            if (q) App.selectedPaperQuestions.push(q);
        }
    });

    App.renderSelectedQuestions();
};

App.renderSelectedQuestions = function () {
    document.getElementById('selectedCount').textContent = App.selectedPaperQuestions.length;

    let totalScore = 0;
    document.getElementById('selectedQuestions').innerHTML = App.selectedPaperQuestions.map((q, index) => {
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
    }).join('') || App.getEmptyState('📝', '暂无题目');

    document.getElementById('totalScore').textContent = totalScore;
};

App.removeQuestion = function (index) {
    App.selectedPaperQuestions.splice(index, 1);
    App.renderSelectedQuestions();
};

App.clearSelectedQuestions = function () {
    App.selectedPaperQuestions = [];
    App.renderSelectedQuestions();
};

App.toggleRandomOptions = function (mode) {
    const el = document.getElementById('randomOptions');
    if (el) {
        el.style.display = mode === 2 ? 'block' : 'none';
    }
};
