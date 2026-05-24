// 默认种子数据 — 科目/用户/题目初始化
const bcrypt = require('bcryptjs');

function seedData(db) {
    seedSubjects(db);
}

// 串行插入辅助函数
function insertEach(db, table, fields, arr, valuesFn, done) {
    let i = 0;
    const next = () => {
        if (i >= arr.length) return done();
        const val = valuesFn(arr[i]);
        const placeholders = fields.map(() => '?').join(', ');
        db.query(`INSERT INTO ${table} (${fields.join(', ')}) VALUES (${placeholders})`, val, (err) => {
            if (err) console.error(`插入${table}失败:`, err.message);
            i++;
            next();
        });
    };
    next();
}

// 1. 填充科目
function seedSubjects(db) {
    db.query("SELECT COUNT(*) as count FROM subject", (err, results) => {
        if (err) return console.error('检查subject失败:', err.message);
        if (results[0].count > 0) { console.log('科目数据已存在，跳过'); seedUsers(db); return; }

        const subjects = ['JavaScript', 'HTML与CSS', '计算机基础', '数据库'];
        insertEach(db, 'subject', ['subject_name'], subjects, name => [name], () => {
            console.log('默认科目已填充');
            seedUsers(db);
        });
    });
}

// 2. 填充用户
function seedUsers(db) {
    db.query("SELECT COUNT(*) as count FROM user", (err, results) => {
        if (err) { console.error('检查user失败:', err.message); return; }
        if (results[0].count > 0) { console.log('用户数据已存在，跳过'); seedQuestions(db); return; }

        const users = [
            { account: 'admin',    password: bcrypt.hashSync('admin123', 10),   real_name: '管理员', role: 1, class_dept: null },
            { account: 'teacher1', password: bcrypt.hashSync('teacher123', 10), real_name: '张老师', role: 2, class_dept: null },
            { account: 'student1', password: bcrypt.hashSync('student123', 10), real_name: '李同学', role: 3, class_dept: '计算机21-1' }
        ];
        insertEach(db, 'user', ['account', 'password', 'real_name', 'role', 'class_dept'], users,
            u => [u.account, u.password, u.real_name, u.role, u.class_dept], () => {
            console.log('默认用户已填充');
            seedQuestions(db);
        });
    });
}

// 3. 填充题目
function seedQuestions(db) {
    // 先检查题目是否已存在
    db.query("SELECT COUNT(*) as count FROM question", (err, results) => {
        if (err) return console.error('检查question失败:', err.message);
        if (results[0].count > 0) { console.log('题目数据已存在，跳过'); return; }

        db.query("SELECT subject_id, subject_name FROM subject WHERE subject_name IN ('JavaScript', 'HTML与CSS', '计算机基础')", (err, subjects) => {
            if (err || subjects.length < 3) {
                console.error('获取科目ID失败，跳过题目种子');
                return;
            }
            const subjectMap = {};
            subjects.forEach(s => { subjectMap[s.subject_name] = s.subject_id; });

            // 动态查找教师的 user_id，而非硬编码
            db.query("SELECT user_id FROM user WHERE account = 'teacher1'", (err, teachers) => {
                if (err || teachers.length === 0) {
                    console.error('找不到教师账号，跳过题目种子');
                    return;
                }
                const teacherId = teachers[0].user_id;

                const questions = [
                    { subj: 'JavaScript',  stem: 'JavaScript中，以下哪个方法可以获取DOM元素？',              type: 1, options: {A:'getElementById',B:'getElement',C:'findElement',D:'queryElement'}, answer: 'A', score: 5, diff: 1 },
                    { subj: 'JavaScript',  stem: '下列哪个不是JavaScript的数据类型？',                       type: 1, options: {A:'String',B:'Boolean',C:'Integer',D:'Undefined'},          answer: 'C', score: 5, diff: 2 },
                    { subj: 'HTML与CSS',   stem: '下列哪些是块级元素？',                                    type: 2, options: {A:'div',B:'span',C:'p',D:'a'},                               answer: 'A,C', score: 10, diff: 1 },
                    { subj: 'HTML与CSS',   stem: 'CSS中哪个属性用于设置元素圆角？',                          type: 1, options: {A:'border-radius',B:'corner-radius',C:'radius',D:'border-corner'}, answer: 'A', score: 5, diff: 2 },
                    { subj: 'JavaScript',  stem: 'JavaScript中，typeof null 返回什么？',                     type: 1, options: {A:'null',B:'undefined',C:'object',D:'string'},              answer: 'C', score: 10, diff: 3 }
                ];
                insertEach(db, 'question', ['subject_id', 'stem', 'question_type', 'options', 'correct_answer', 'default_score', 'difficulty', 'created_by'], questions,
                    q => [subjectMap[q.subj], q.stem, q.type, JSON.stringify(q.options), q.answer, q.score, q.diff, teacherId], () => {
                    console.log('默认题目已填充');
                });
            });
        });
    });
}

module.exports = { seedData };
