// 成绩统计 & 学生成绩查询

App.renderScoreStats = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/scores/stats`);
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
        App.showNotification('加载失败', 'error');
    }
};

App.renderMyExams = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/exams/available/${App.currentUser.id}`);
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
        App.showNotification('加载失败', 'error');
    }
};

App.renderMyScores = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/exams/student/${App.currentUser.id}`);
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
        App.showNotification('加载失败', 'error');
    }
};

App.viewScoreDetail = async function (recordId) {
    try {
        const res = await App.apiCall(`${API_BASE}/scores/detail/${recordId}`);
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
                    <div style="font-weight: 600; margin-bottom: 8px;">${i + 1}. ${d.stem}</div>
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
        App.showNotification('加载详情失败', 'error');
    }
};
