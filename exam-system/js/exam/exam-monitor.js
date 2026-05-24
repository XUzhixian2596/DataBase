// 阅卷管理 — 监控考试记录、批阅主观题

App.renderExamMonitor = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/exams/all`);
        const exams = await res.json();

        const isTeacher = App.currentUser.role === 'teacher';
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
        App.showNotification('加载失败', 'error');
    }
};

App.gradeExam = async function (recordId) {
    try {
        const res = await App.apiCall(`${API_BASE}/scores/detail/${recordId}`);
        const data = await res.json();

        const subjectiveQuestions = data.details.filter(d => d.question_type === 4);

        if (subjectiveQuestions.length === 0) {
            await App.apiCall(`${API_BASE}/exams/${recordId}/grading`, {
                method: 'POST',
                body: JSON.stringify({ scores: {} })
            });
            App.showNotification('自动完成阅卷', 'success');
            App.renderExamMonitor();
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
                        <div style="font-weight: 600; margin-bottom: 10px;">${i + 1}. ${q.stem}</div>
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
                await App.apiCall(`${API_BASE}/exams/${recordId}/grading`, {
                    method: 'POST',
                    body: JSON.stringify({ scores })
                });

                App.closeModal();
                App.showNotification('阅卷完成', 'success');
                App.renderExamMonitor();
            } catch (err) {
                App.showNotification('提交失败', 'error');
            }
        });

        document.getElementById('gradingModal').classList.add('show');
    } catch (err) {
        App.showNotification('加载失败', 'error');
    }
};
