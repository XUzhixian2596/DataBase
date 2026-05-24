// 首页数据概览

App.renderDashboard = async function () {
    try {
        const [statsRes, examsRes] = await Promise.all([
            App.apiCall(`${API_BASE}/stats`),
            App.apiCall(`${API_BASE}/exams/all`)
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
};

App.loadSubjects = async function () {
    const res = await App.apiCall(`${API_BASE}/subjects`);
    App.subjects = await res.json();
};
