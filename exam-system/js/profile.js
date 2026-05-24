// 个人信息

App.renderMyProfile = async function () {
    try {
        const res = await App.apiCall(`${API_BASE}/users/profile`);
        const user = await res.json();

        const roleMap = { 'admin': '管理员', 'teacher': '教师', 'student': '考生' };

        document.getElementById('myProfileContent').innerHTML = `
            <div class="card" style="max-width: 600px; margin: 0 auto;">
                <h3 class="card-title" style="margin-bottom: 24px;">个人信息</h3>
                <form onsubmit="event.preventDefault(); App.updateProfile();">
                    <div class="form-group">
                        <label>账号</label>
                        <input type="text" value="${user.account}" disabled>
                    </div>
                    <div class="form-group">
                        <label>姓名</label>
                        <input type="text" id="profileRealName" value="${user.real_name || ''}" required>
                    </div>
                    <div class="form-group">
                        <label>性别</label>
                        <select id="profileGender">
                            <option value="">请选择</option>
                            <option value="M" ${user.gender === 'M' ? 'selected' : ''}>男</option>
                            <option value="F" ${user.gender === 'F' ? 'selected' : ''}>女</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label>班级/部门</label>
                        <input type="text" id="profileClass" value="${user.class_dept || ''}">
                    </div>
                    <div class="form-group">
                        <label>角色</label>
                        <input type="text" value="${roleMap[user.role]}" disabled>
                    </div>
                    <div class="form-group">
                        <label>新密码（不修改请留空）</label>
                        <input type="password" id="profilePassword" placeholder="请输入新密码">
                    </div>
                    <button type="submit" class="btn-primary">保存修改</button>
                </form>
            </div>
        `;
    } catch (err) {
        App.showNotification('加载失败', 'error');
    }
};

App.updateProfile = async function () {
    const data = {
        real_name: document.getElementById('profileRealName').value,
        gender: document.getElementById('profileGender').value,
        class_dept: document.getElementById('profileClass').value,
        password: document.getElementById('profilePassword').value || undefined
    };

    try {
        const res = await App.apiCall(`${API_BASE}/users/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
        });

        if (!res.ok) throw new Error('更新失败');

        App.showNotification('更新成功', 'success');
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};
