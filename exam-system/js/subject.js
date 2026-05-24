// 科目管理 — 列表/搜索/新增/编辑/删除
console.log('subject.js 已加载');

// ========== 科目管理 ==========

App.renderSubjectManage = async function (page) {
    console.log('renderSubjectManage 被调用了, page=', page);
    if (!App.currentUser || App.currentUser.role !== 'admin') {
        App.showNotification('权限不足', 'error');
        App.showPage('dashboard');
        return;
    }
    try {
        const container = document.getElementById('subjectManageContent');
        container.innerHTML = '<div class="loading">加载中...</div>';

        const res = await App.apiCall(API_BASE + '/subjects');
        if (!res.ok) {
            App.showNotification('接口返回 ' + res.status, 'error');
            container.innerHTML = App.getEmptyState('❌', '加载失败');
            return;
        }
        const data = await res.json();

        if (!data || data.length === 0) {
            container.innerHTML = [
                '<div class="card">',
                '  <div class="card-header">',
                '    <div class="card-title">科目管理</div>',
                '    <button class="btn-primary" onclick="App.showSubjectModal(null)" style="width:auto;padding:8px 20px">➕ 新增科目</button>',
                '  </div>',
                App.getEmptyState('📖', '暂无科目，点击上方按钮添加'),
                '</div>'
            ].join('');
            return;
        }

        var html = [
            '<div class="card">',
            '  <div class="card-header">',
            '    <div style="display:flex;align-items:center;gap:12px;flex:1">',
            '      <input type="text" id="subjectSearchInput" placeholder="🔍 搜索科目名称..."',
            '             style="padding:8px 14px;border:1px solid var(--gray-300);border-radius:var(--radius);font-size:0.875rem;width:260px;outline:none"',
            '             oninput="App.filterSubjectList()">',
            '      <span style="color:var(--gray-400);font-size:0.8rem">共 ' + data.length + ' 条</span>',
            '    </div>',
            '    <button class="btn-primary" onclick="App.showSubjectModal(null)" style="width:auto;padding:8px 20px">➕ 新增科目</button>',
            '  </div>',
            '  <div class="table-container">',
            '    <table>',
            '      <thead>',
            '        <tr>',
            '          <th style="width:60px">ID</th>',
            '          <th>科目名称</th>',
            '          <th style="width:160px">操作</th>',
            '        </tr>',
            '      </thead>',
            '      <tbody id="subjectTableBody">'
        ].join('\n');

        data.forEach(function (s) {
            var safeName = (s.subject_name || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
            html += [
                '        <tr data-name="' + safeName + '">',
                '          <td style="font-weight:600;color:var(--primary)">' + s.subject_id + '</td>',
                '          <td><strong>' + safeName + '</strong></td>',
                '          <td>',
                '            <button class="btn-secondary" onclick="App.editSubject(' + s.subject_id + ', \'' + safeName.replace(/'/g, "\\'") + '\')" style="padding:4px 12px;font-size:0.8rem">✏️ 编辑</button>',
                '            <button class="btn-danger" onclick="App.deleteSubject(' + s.subject_id + ')" style="padding:4px 12px;font-size:0.8rem;margin-left:6px">🗑️ 删除</button>',
                '          </td>',
                '        </tr>'
            ].join('\n');
        });

        html += [
            '      </tbody>',
            '    </table>',
            '  </div>',
            '</div>'
        ].join('\n');

        container.innerHTML = html;

    } catch (err) {
        console.error('renderSubjectManage 出错:', err);
        App.showNotification('加载失败: ' + err.message, 'error');
        document.getElementById('subjectManageContent').innerHTML =
            '<div style="text-align:center;padding:40px;color:var(--danger)">❌ 加载失败: ' + err.message + '</div>';
    }
};

App.goToSubjectPage = function (page) {
    App.renderSubjectManage(page);
};

// 前端实时搜索过滤
App.filterSubjectList = function () {
    var keyword = (document.getElementById('subjectSearchInput').value || '').trim().toLowerCase();
    var rows = document.querySelectorAll('#subjectTableBody tr');
    rows.forEach(function (row) {
        var name = (row.getAttribute('data-name') || '').toLowerCase();
        row.style.display = name.indexOf(keyword) !== -1 ? '' : 'none';
    });
};

// 显示科目弹窗（新增 / 编辑）
App.showSubjectModal = function (subject) {
    var modal = document.getElementById('subjectModal');
    var titleEl = modal.querySelector('.modal-header h3');
    var idField = document.getElementById('subjectId');
    var nameField = document.getElementById('subjectName');

    if (subject && subject.id) {
        titleEl.textContent = '编辑科目';
        idField.value = subject.id;
        nameField.value = subject.name || '';
    } else {
        titleEl.textContent = '新增科目';
        idField.value = '';
        nameField.value = '';
    }

    modal.classList.add('show');
    setTimeout(function () { nameField.focus(); }, 100);
};

// 保存科目（新增 / 更新）
App.saveSubject = async function () {
    var id = document.getElementById('subjectId').value;
    var name = document.getElementById('subjectName').value.trim();

    if (!name) {
        App.showNotification('科目名称不能为空', 'error');
        return;
    }

    try {
        var url = id ? API_BASE + '/subjects/' + id : API_BASE + '/subjects';
        var res = await App.apiCall(url, {
            method: id ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ subject_name: name })
        });

        if (res.status === 400) {
            var errData = {};
            try { errData = await res.json(); } catch (e) {}
            App.showNotification(errData.error || '操作失败：科目名称可能已存在', 'error');
            return;
        }
        if (!res.ok) throw new Error('保存失败');

        App.closeModal();
        App.renderSubjectManage();
        App.showNotification(id ? '科目已更新' : '科目添加成功', 'success');

    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

// 删除科目
App.deleteSubject = async function (id) {
    if (!confirm('⚠️ 确定要删除此科目吗？\n删除后该科目下的所有题目和试卷关联也将被一并删除！')) return;

    try {
        var res = await App.apiCall(API_BASE + '/subjects/' + id, { method: 'DELETE' });
        if (!res.ok) {
            var errData = {};
            try { errData = await res.json(); } catch (e) {}
            throw new Error(errData.error || '删除失败');
        }
        App.renderSubjectManage();
        App.showNotification('科目已删除', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

// 编辑科目（入口）
App.editSubject = function (id, name) {
    App.showSubjectModal({ id: id, name: name });
};
