// 考生答题 — 流程控制（开始考试、自动保存、提交）

App.startExam = async function (examId) {
    try {
        const startRes = await App.apiCall(`${API_BASE}/exams/start`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ exam_id: examId, user_id: App.currentUser.id })
        });

        if (!startRes.ok) {
            const err = await startRes.json();
            throw new Error(err.error || '开始考试失败');
        }

        const startData = await startRes.json();
        App.currentRecordId = startData.record_id;

        const examRes = await App.apiCall(`${API_BASE}/exams`).then(r => r.json()).then(es => es.find(e => e.exam_id === examId));
        const paperDetailRes = await App.apiCall(`${API_BASE}/papers/${examRes.paper_id}`);
        const paper = await paperDetailRes.json();

        App.currentExam = {
            examId,
            recordId: App.currentRecordId,
            paper,
            questions: paper.questions || [],
            answers: {},
            currentIndex: 0,
            timeLeft: paper.duration_min * 60
        };

        App.showExamPage();
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.showExamPage = function () {
    const mainAppEl = document.getElementById('mainApp');
    if (mainAppEl) mainAppEl.style.display = 'none';
    const examPageEl = document.getElementById('examPage');
    if (examPageEl) examPageEl.style.display = 'block';

    document.getElementById('examTitle').textContent = App.currentExam.paper.paper_name;
    document.getElementById('examTotalTime').textContent = App.currentExam.paper.duration_min + '分钟';
    App.updateNetworkStatusUI(App.isOnline);

    if (App.examTimer) clearInterval(App.examTimer);

    App.autoSaveTimer = setInterval(() => { App.autoSaveAnswer(); }, 30000);

    App.examTimer = setInterval(() => {
        App.currentExam.timeLeft--;
        const min = Math.floor(App.currentExam.timeLeft / 60);
        const sec = App.currentExam.timeLeft % 60;
        document.getElementById('examTimer').textContent = `${min}:${sec.toString().padStart(2, '0')}`;

        if (App.currentExam.timeLeft <= 0) {
            App.submitExam();
        }
    }, 1000);

    App.renderQuestion(0);
};

App.autoSaveAnswer = async function () {
    if (!App.currentRecordId || App._submitting) return;

    const saveData = {
        recordId: App.currentRecordId,
        answers: App.currentExam.answers,
        status: 1,
        timestamp: Date.now()
    };

    if (!App.isOnline) {
        localStorage.setItem('offline_answer_' + App.currentRecordId, JSON.stringify(saveData));
        return;
    }

    try {
        const res = await App.apiCall(`${API_BASE}/exams/${App.currentRecordId}`, {
            method: 'PUT',
            body: JSON.stringify(saveData)
        });
        localStorage.setItem('last_save_time_' + App.currentRecordId, saveData.timestamp);
    } catch (err) {
        localStorage.setItem('offline_answer_' + App.currentRecordId, JSON.stringify(saveData));
    }
};

App.reconnectAndSync = async function () {
    if (!App.currentRecordId || !App.currentExam) return;

    const offlineData = localStorage.getItem('offline_answer_' + App.currentRecordId);
    if (!offlineData) return;

    const data = JSON.parse(offlineData);
    const lastSaveTime = localStorage.getItem('last_save_time_' + App.currentRecordId);

    if (!lastSaveTime || data.timestamp > parseInt(lastSaveTime)) {
        try {
            const res = await App.apiCall(`${API_BASE}/exams/${App.currentRecordId}`, {
                method: 'PUT',
                body: JSON.stringify({ answers: data.answers, status: 1, force: true })
            });
            if (res.ok) {
                localStorage.setItem('last_save_time_' + App.currentRecordId, data.timestamp);
                localStorage.removeItem('offline_answer_' + App.currentRecordId);
                App.showNotification('答题数据已同步', 'success');
            }
        } catch (err) {
            console.error('同步失败', err);
        }
    }
};

App.submitExam = async function () {
    clearInterval(App.examTimer);
    clearInterval(App.autoSaveTimer);
    App._submitting = true;

    try {
        const res = await App.apiCall(`${API_BASE}/exams/${App.currentRecordId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ answers: App.currentExam.answers, status: 2 })
        });

        const result = await res.json();

        const examPageEl = document.getElementById('examPage');
        if (examPageEl) examPageEl.style.display = 'none';
        const mainAppEl = document.getElementById('mainApp');
        if (mainAppEl) mainAppEl.style.display = 'flex';
        App.showPage('myScores');

        App.showNotification(result.message || '试卷提交成功', 'success');
    } catch (err) {
        App.showNotification('提交失败', 'error');
    }
};
