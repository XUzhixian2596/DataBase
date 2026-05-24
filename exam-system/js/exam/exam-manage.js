// 考试安排管理

App.renderExamManage = async function () {
    try {
        const [examsRes, papersRes] = await Promise.all([
            App.apiCall(`${API_BASE}/exams`),
            App.apiCall(`${API_BASE}/papers`)
        ]);

        App.exams = await examsRes.json();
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
                    ${App.exams.map(e => `
                        <tr>
                            <td>${e.exam_id}</td>
                            <td>${e.exam_name || '-'}</td>
                            <td>${e.paper_name || '-'}</td>
                            <td>${e.start_time || '-'}</td>
                            <td>${e.end_time || '-'}</td>
                            <td>${statusMap[e.status] || '-'}</td>
                            <td>
                                ${e.status === 1 ? `<button class="btn-secondary" onclick="App.editExam(${e.exam_id}, ${JSON.stringify(papers).replace(/"/g, '&quot;')})">修改</button>` : ''}
                                ${App.currentUser.role === 'admin' && e.status !== 3 ? `<button class="btn-warning" onclick="App.terminateExam(${e.exam_id})">终止</button>` : ''}
                                ${App.currentUser.role === 'admin' ? `<button class="btn-danger" onclick="App.deleteExam(${e.exam_id}, true)">删除</button>` : e.status === 1 ? `<button class="btn-danger" onclick="App.deleteExam(${e.exam_id})">删除</button>` : ''}
                            </td>
                        </tr>
                    `).join('') || '<tr><td colspan="7">暂无考试</td></tr>'}
                </tbody>
            </table>
        `;
    } catch (err) {
        App.showNotification('加载失败', 'error');
    }
};

App.showExamModal = function (papers) {
    if (!papers || papers.length === 0) {
        App.showNotification('请先创建试卷', 'warning');
        return;
    }

    App.currentEditingExamId = null;
    const modal = document.getElementById('examModal');
    modal.querySelector('.modal-header h3').textContent = '创建考试';
    document.getElementById('examPaperId').innerHTML = papers.map(p => `<option value="${p.paper_id}">${p.paper_name}</option>`).join('');
    document.getElementById('examName').value = '';
    document.getElementById('examStartTime').value = '';
    document.getElementById('examEndTime').value = '';
    modal.classList.add('show');
};

App.saveExam = async function () {
    const paperId = document.getElementById('examPaperId').value;
    const examName = document.getElementById('examName').value.trim();
    const startTime = document.getElementById('examStartTime').value;
    const endTime = document.getElementById('examEndTime').value;

    if (!paperId) { App.showNotification('请选择试卷', 'warning'); return; }
    if (!examName) { App.showNotification('请输入考试名称', 'warning'); return; }
    if (!startTime) { App.showNotification('请选择开始时间', 'warning'); return; }
    if (!endTime) { App.showNotification('请选择结束时间', 'warning'); return; }

    const startDate = new Date(startTime);
    const endDate = new Date(endTime);
    const now = new Date();

    if (startDate >= endDate) { App.showNotification('结束时间必须晚于开始时间', 'warning'); return; }
    const earliest = new Date(now.getTime() - 300000);
    if (startDate < earliest) { App.showNotification('开始时间不能早于当前时间', 'warning'); return; }

    const duration = (endDate - startDate) / (1000 * 60);
    if (duration < 5) { App.showNotification('考试时长不能少于5分钟', 'warning'); return; }
    if (duration > 480) { App.showNotification('考试时长不能超过8小时', 'warning'); return; }

    const data = { paper_id: parseInt(paperId), exam_name: examName, start_time: startTime, end_time: endTime };

    try {
        let res;
        if (App.currentEditingExamId) {
            res = await App.apiCall(`${API_BASE}/exams/${App.currentEditingExamId}`, {
                method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
            });
            App.currentEditingExamId = null;
            if (!res.ok) { const err = await res.json(); throw new Error(err.error || '修改失败'); }
            App.showNotification('修改成功', 'success');
        } else {
            res = await App.apiCall(`${API_BASE}/exams`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
            });
            if (!res.ok) { const err = await res.json(); throw new Error(err.error || '创建失败'); }
            App.showNotification('创建成功', 'success');
        }

        App.closeModal();
        document.querySelector('#examModal .modal-header h3').textContent = '创建考试';
        await App.renderExamManage();
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.deleteExam = async function (id, force = false) {
    try {
        const exam = App.exams.find(e => e.exam_id === id);
        const statusMap = { 1: '未开始', 2: '进行中', 3: '已结束' };

        let confirmMsg = exam
            ? `确定删除考试"${exam.exam_name}"吗？\n状态：${statusMap[exam.status] || '-'}`
            : '确定删除这场考试吗？';

        if (App.currentUser.role === 'admin' && (exam.status !== 1 || force)) {
            confirmMsg += '\n\n⚠️ 警告：此操作将永久删除所有相关数据（包括学生答题记录）！\n继续吗？';
        } else if (exam.status !== 1) {
            confirmMsg += '\n\n此考试已开始或结束，无法删除。如需删除请联系管理员。';
            App.showNotification(confirmMsg, 'warning');
            return;
        }

        if (!confirm(confirmMsg)) return;

        const url = force ? `${API_BASE}/exams/${id}?force=true` : `${API_BASE}/exams/${id}`;
        const res = await App.apiCall(url, { method: 'DELETE' });
        if (!res.ok) { const err = await res.json(); throw new Error(err.error || '删除失败'); }

        await App.renderExamManage();
        App.showNotification('删除成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.editExam = function (examId, papers) {
    const exam = App.exams.find(e => e.exam_id === examId);
    if (!exam) return;

    App.currentEditingExamId = examId;
    const modal = document.getElementById('examModal');
    modal.querySelector('.modal-header h3').textContent = '修改考试';
    document.getElementById('examPaperId').innerHTML = papers.map(p => `<option value="${p.paper_id}" ${p.paper_id === exam.paper_id ? 'selected' : ''}>${p.paper_name}</option>`).join('');
    document.getElementById('examName').value = exam.exam_name || '';
    document.getElementById('examStartTime').value = exam.start_time ? exam.start_time.slice(0, 16).replace(' ', 'T') : '';
    document.getElementById('examEndTime').value = exam.end_time ? exam.end_time.slice(0, 16).replace(' ', 'T') : '';
    modal.classList.add('show');
};

App.terminateExam = async function (id) {
    if (!confirm('确定终止这场考试吗？终止后考生将无法再答题。')) return;

    try {
        const res = await App.apiCall(`${API_BASE}/exams/${id}/terminate`, {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }
        });
        if (!res.ok) throw new Error('操作失败');

        await App.renderExamManage();
        App.showNotification('考试已终止', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};
