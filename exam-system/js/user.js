// 用户管理

App.renderUserManage = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/users`);
        App.users = await res.json();

        const roleMap = { 'admin': '管理员', 'teacher': '教师', 'student': '考生' };

        const container = document.getElementById('userList');
        container.innerHTML = `
            <div class="form-inline">
                <button class="btn-success" onclick="App.showUserModal()">添加用户</button>
            </div>
            <table>
                <thead>
                    <tr>
                        <th>ID</th>
                        <th>账号</th>
                        <th>姓名</th>
                        <th>性别</th>
                        <th>班级/部门</th>
                        <th>角色</th>
                        <th>操作</th>
                    </tr>
                </thead>
                <tbody>
                    ${App.users.map(u => `
                        <tr>
                            <td>${u.user_id}</td>
                            <td>${u.account}</td>
                            <td>${u.real_name}</td>
                            <td>${u.gender === 'M' ? '男' : u.gender === 'F' ? '女' : '-'}</td>
                            <td>${u.class_dept || '-'}</td>
                            <td>${roleMap[u.role]}</td>
                            <td>
                                <button class="btn-secondary" onclick="App.editUser(${u.user_id})">修改</button>
                                <button class="btn-danger" onclick="App.deleteUser(${u.user_id})">删除</button>
                            </td>
                        </tr>
                    `).join('') || '<tr><td colspan="7">暂无用户</td></tr>'}
                </tbody>
            </table>
        `;
    } catch (err) {
        App.showNotification('加载用户失败', 'error');
    }
};

App.showUserModal = function (user = null) {
    const modal = document.getElementById('userModal');
    const isEdit = !!user;
    modal.querySelector('h3').textContent = isEdit ? '修改用户' : '添加用户';

    document.getElementById('userId').value = user?.user_id || '';
    document.getElementById('newUsername').value = user?.account || '';
    document.getElementById('newUsername').disabled = isEdit;
    document.getElementById('newPassword').parentElement.style.display = isEdit ? 'none' : 'block';
    document.getElementById('newPassword').required = !isEdit;
    document.getElementById('newRealName').value = user?.real_name || '';
    document.getElementById('newGender').value = user?.gender || '';
    document.getElementById('newClass').value = user?.class_dept || '';
    document.getElementById('newRole').value = user?.role || 'student';

    modal.classList.add('show');
};

App.editUser = function (id) {
    const user = App.users.find(u => u.user_id === id);
    App.showUserModal(user);
};

App.saveUser = async function () {
    const userId = document.getElementById('userId').value;
    const isEdit = !!userId;

    const data = {
        account: document.getElementById('newUsername').value,
        password: document.getElementById('newPassword').value,
        real_name: document.getElementById('newRealName').value,
        gender: document.getElementById('newGender').value,
        class_dept: document.getElementById('newClass').value,
        role: document.getElementById('newRole').value
    };

    try {
        let url = `${API_BASE}/users`;
        let method = 'POST';

        if (isEdit) {
            url = `${API_BASE}/users/${userId}`;
            method = 'PUT';
            data.password = undefined;
        }

        const res = await App.apiCall(url, {
            method,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!res.ok) throw new Error(isEdit ? '修改失败' : '添加失败');

        App.closeModal();
        await App.renderUserManage();
        App.showNotification(isEdit ? '修改成功' : '添加成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.deleteUser = async function (id) {
    if (!confirm('确定删除这个用户吗？')) return;

    try {
        const res = await App.apiCall(`${API_BASE}/users/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('删除失败');

        await App.renderUserManage();
        App.showNotification('删除成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};
