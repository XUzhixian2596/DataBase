// 系统设置 & 数据库维护

App.renderSystemSettings = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/stats`);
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

            </div>
        `;
    } catch (err) {
        App.showNotification('加载失败', 'error');
    }
};

App.saveSystemSettings = async function () {
    App.showNotification('设置已保存（演示功能）', 'success');
};

App.backupDatabase = async function () {
    App.showNotification('数据库备份功能开发中', 'warning');
};
