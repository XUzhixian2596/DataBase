// 页面导航与侧边栏

App.showPage = function (page) {
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

    const mainAppEl = document.getElementById('mainApp');

    if (page === 'login') {
        const loginPageEl = document.getElementById('loginPage');
        if (loginPageEl) loginPageEl.classList.add('active');
        if (mainAppEl) mainAppEl.style.display = 'none';
        return;
    }

    if (!App.currentUser) {
        const loginPageEl = document.getElementById('loginPage');
        if (loginPageEl) loginPageEl.classList.add('active');
        return;
    }

    if (mainAppEl) {
        mainAppEl.style.display = 'block';
    }

    const examPageEl = document.getElementById('examPage');
    if (examPageEl) examPageEl.style.display = 'none';

    const roleMap = { 'admin': '管理员', 'teacher': '教师', 'student': '考生' };
    document.getElementById('userName').textContent = App.currentUser.name;
    document.getElementById('userRole').textContent = roleMap[App.currentUser.role];
    document.getElementById('userAvatar').textContent = App.currentUser.name.charAt(0);

    App.renderSidebar(page);

    const pageElement = document.getElementById(page + 'Page');
    if (pageElement) {
        pageElement.classList.add('active');
        App.renderPageData(page);
    }
};

App.renderSidebar = function (currentPage) {
    const sidebar = document.getElementById('sidebar');
    const links = App.getSidebarLinks();
    sidebar.innerHTML = links.map(link =>
        `<a href="#" data-page="${link.page}" class="sidebar-link${link.page === currentPage ? ' active' : ''}">
            <span class="icon">${link.icon}</span>
            <span>${link.name}</span>
        </a>`
    ).join('');
};

App.getSidebarLinks = function () {
    if (App.currentUser.role === 'admin') {
        return [
            { page: 'dashboard', name: '首页', icon: '🏠' },
            { page: 'userManage', name: '用户管理', icon: '👥' },
            { page: 'subjectManage', name: '科目管理', icon: '📖' },
            { page: 'questionManage', name: '题库管理', icon: '📚' },
            { page: 'paperManage', name: '试卷管理', icon: '📝' },
            { page: 'examManage', name: '考试安排', icon: '📅' },
            { page: 'scoreStats', name: '成绩统计', icon: '📈' },
            { page: 'systemSettings', name: '系统设置', icon: '⚙️' }
        ];
    } else if (App.currentUser.role === 'teacher') {
        return [
            { page: 'dashboard', name: '首页', icon: '🏠' },
            { page: 'questionManage', name: '题库管理', icon: '📚' },
            { page: 'paperManage', name: '试卷管理', icon: '📝' },
            { page: 'examManage', name: '考试安排', icon: '📅' },
            { page: 'examMonitor', name: '阅卷管理', icon: '📝' },
            { page: 'scoreStats', name: '成绩统计', icon: '📈' }
        ];
    } else {
        return [
            { page: 'dashboard', name: '首页', icon: '🏠' },
            { page: 'myExams', name: '我的考试', icon: '📋' },
            { page: 'myScores', name: '成绩查询', icon: '📊' },
            { page: 'myProfile', name: '个人信息', icon: '👤' }
        ];
    }
};

App.renderPageData = async function (page) {
    switch (page) {
        case 'dashboard': await App.renderDashboard(); break;
        case 'questionManage': await App.renderQuestionManage(); break;
        case 'paperManage': await App.renderPaperManage(); break;
        case 'examManage': await App.renderExamManage(); break;
        case 'userManage': await App.renderUserManage(); break;
        case 'subjectManage': await App.renderSubjectManage(); break;
        case 'examMonitor': await App.renderExamMonitor(); break;
        case 'scoreStats': await App.renderScoreStats(); break;
        case 'myExams': await App.renderMyExams(); break;
        case 'myScores': await App.renderMyScores(); break;
        case 'myProfile': await App.renderMyProfile(); break;
        case 'systemSettings': await App.renderSystemSettings(); break;
    }
};

App.closeModal = function () {
    document.querySelectorAll('.modal').forEach(m => m.classList.remove('show'));
};
