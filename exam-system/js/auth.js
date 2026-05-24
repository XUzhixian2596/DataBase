// 认证模块 - 登录、注册、退出

App.login = async function () {
    const role = document.getElementById('role').value;
    const account = document.getElementById('username').value;
    const password = document.getElementById('password').value;
    const errorEl = document.getElementById('loginError');

    if (!account || !password) {
        if (errorEl) {
            errorEl.textContent = '请输入用户名和密码';
            errorEl.classList.add('visible');
        }
        return;
    }

    if (errorEl) errorEl.classList.remove('visible');

    try {
        const res = await fetch(`${API_BASE}/auth/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: account, password, role })
        });

        const data = await res.json();
        if (!res.ok) {
            let errorMsg = data.error;
            if (errorMsg === '用户不存在') {
                errorMsg = `${role === 'student' ? '学号' : role === 'teacher' ? '工号' : '账号'}不存在，请检查后重试`;
            } else if (errorMsg === '密码错误') {
                errorMsg = '密码错误，请重新输入';
            }
            if (errorEl) {
                errorEl.textContent = errorMsg;
                errorEl.classList.add('visible');
            }
            return;
        }

        if (errorEl) errorEl.classList.remove('visible');
        App.currentUser = data.user;
        App.token = data.token;
        sessionStorage.setItem('currentUser', JSON.stringify(data.user));
        sessionStorage.setItem('token', data.token);

        if (document.getElementById('mainApp')) {
            App.showPage('dashboard');
        } else {
            window.location.href = 'layout.html';
        }
        App.showNotification('登录成功', 'success');
    } catch (err) {
        if (errorEl) {
            errorEl.textContent = '网络错误，请检查服务器是否运行';
            errorEl.classList.add('visible');
        }
    }
};

App.showRegisterModal = function () {
    document.getElementById('registerModal').classList.add('show');
};

App.register = async function () {
    const role = document.getElementById('registerRole').value;
    const account = document.getElementById('registerAccount').value;
    const password = document.getElementById('registerPassword').value;
    const confirmPassword = document.getElementById('registerConfirmPassword').value;
    const real_name = document.getElementById('registerRealName').value;
    const gender = document.getElementById('registerGender').value;
    const class_dept = document.getElementById('registerClass').value;

    if (!account || !password || !real_name) {
        App.showNotification('请填写完整信息', 'warning');
        return;
    }

    if (password !== confirmPassword) {
        App.showNotification('两次密码输入不一致', 'error');
        return;
    }

    if (password.length < 6) {
        App.showNotification('密码长度不能少于6位', 'error');
        return;
    }

    try {
        const res = await fetch(`${API_BASE}/auth/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ account, password, real_name, gender, class_dept, role })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error);

        App.showNotification('注册成功，请登录', 'success');
        App.closeModal();
        document.getElementById('username').value = account;
        document.getElementById('password').value = '';
        document.getElementById('role').value = role;
    } catch (err) {
        App.showNotification(err.message, 'error');
    }
};

App.logout = function () {
    sessionStorage.removeItem('currentUser');
    App.currentUser = null;
    if (App.examTimer) clearInterval(App.examTimer);
    if (App.autoSaveTimer) clearInterval(App.autoSaveTimer);
    App.showPage('login');
};
