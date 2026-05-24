// 试卷管理 — 列表、状态切换、预览、删除

App.renderPaperManage = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/papers`);
        App.papers = await res.json();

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
                    ${App.papers.length === 0 ? `<tr><td colspan="8" style="padding: 40px; text-align: center;">${App.getEmptyState('📝', '暂无试卷')}</td></tr>` : App.papers.map(p => `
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
                                    ${App.currentUser.role === 'admin' ? `<button class="${p.status === 1 ? 'btn-warning' : 'btn-success'}" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.togglePaperStatus(${p.paper_id}, ${p.status})">${p.status === 1 ? '⏸️' : '▶️'}</button>` : ''}
                                    <button class="btn-danger" style="padding: 4px 10px; font-size: 0.8rem;" onclick="App.deletePaper(${p.paper_id})">🗑️</button>
                                </div>
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        `;
    } catch (err) {
        App.showNotification('加载试卷失败', 'error');
    }
};

App.togglePaperStatus = async function (paperId, currentStatus) {
    try {
        await App.apiCall(`${API_BASE}/papers/${paperId}/status`, {
            method: 'PUT',
            body: JSON.stringify({ status: currentStatus === 1 ? 0 : 1 })
        });

        await App.renderPaperManage();
        App.showNotification(currentStatus === 1 ? '试卷已禁用' : '试卷已启用', 'success');
    } catch (err) {
        App.showNotification('操作失败', 'error');
    }
};

App.previewPaper = async function (paperId) {
    try {
        const res = await App.apiCall(`${API_BASE}/papers/${paperId}`);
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
                        <div style="font-weight: 600;">${i + 1}. ${q.stem} (${q.actual_score || q.default_score}分)</div>
                        <div style="margin-top: 10px; color: var(--gray-600);">${optStr}</div>
                        <div style="margin-top: 10px; color: var(--success);">答案: ${q.correct_answer}</div>
                    </div>
                `;
            }).join('')}
        `;
        modal.classList.add('show');
    } catch (err) {
        App.showNotification('加载失败', 'error');
    }
};

App.showPaperModal = function () {
    App.showNotification('试卷创建功能开发中', 'warning');
};

App.deletePaper = async function (id) {
    if (!confirm('⚠️ 确定删除这份试卷吗？\n删除后关联的考试安排和答题记录也将被清除！')) return;

    try {
        const res = await App.apiCall(`${API_BASE}/papers/${id}`, { method: 'DELETE' });
        if (!res.ok) {
            const errData = await res.json().catch(() => ({}));
            throw new Error(errData.error || '删除失败');
        }

        await App.renderPaperManage();
        App.showNotification('删除成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};
