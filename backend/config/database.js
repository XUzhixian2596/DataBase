const mysql = require('mysql2');

const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'xxzzxx233',
    database: 'exam_system',
    port: 3306,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    dateStrings: true
});

db.getConnection((err, connection) => {
    if (err) {
        console.error('数据库连接失败:', err.message);
    } else {
        console.log('数据库连接成功');
        connection.release();
        initDatabase();
    }
});

function initDatabase() {
    const tables = [
        `CREATE TABLE IF NOT EXISTS subject (
            subject_id INT AUTO_INCREMENT PRIMARY KEY,
            subject_name VARCHAR(50) NOT NULL UNIQUE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
`CREATE TABLE IF NOT EXISTS user (
            user_id INT AUTO_INCREMENT PRIMARY KEY,
            account VARCHAR(30) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            real_name VARCHAR(30) NOT NULL,
            gender CHAR(1),
            class_dept VARCHAR(50),
            role TINYINT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB AUTO_INCREMENT = 1 DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS question (
            question_id INT AUTO_INCREMENT PRIMARY KEY,
            subject_id INT NOT NULL,
            stem TEXT NOT NULL,
            question_type TINYINT NOT NULL,
            options JSON,
            correct_answer VARCHAR(500) NOT NULL,
            default_score INT DEFAULT 2,
            difficulty TINYINT DEFAULT 2,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (subject_id) REFERENCES subject(subject_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB AUTO_INCREMENT = 1 DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS paper (
            paper_id INT AUTO_INCREMENT PRIMARY KEY,
            subject_id INT NOT NULL,
            paper_name VARCHAR(100) NOT NULL,
            duration_min INT NOT NULL,
            total_score INT NOT NULL,
            generate_mode TINYINT DEFAULT 1,
            status TINYINT DEFAULT 1,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (subject_id) REFERENCES subject(subject_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB AUTO_INCREMENT = 1 DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS paper_question (
            paper_id INT NOT NULL,
            question_id INT NOT NULL,
            actual_score INT NOT NULL,
            sort_order INT DEFAULT 0,
            PRIMARY KEY (paper_id, question_id),
            FOREIGN KEY (paper_id) REFERENCES paper(paper_id) ON DELETE CASCADE,
            FOREIGN KEY (question_id) REFERENCES question(question_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS exam (
            exam_id INT AUTO_INCREMENT PRIMARY KEY,
            paper_id INT NOT NULL,
            exam_name VARCHAR(100),
            start_time DATETIME NOT NULL,
            end_time DATETIME NOT NULL,
            status TINYINT DEFAULT 1,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (paper_id) REFERENCES paper(paper_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB AUTO_INCREMENT = 1 DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS question (
            question_id INT AUTO_INCREMENT PRIMARY KEY,
            subject_id INT NOT NULL,
            stem TEXT NOT NULL,
            question_type TINYINT NOT NULL,
            options JSON,
            correct_answer VARCHAR(500) NOT NULL,
            default_score INT DEFAULT 2,
            difficulty TINYINT DEFAULT 2,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (subject_id) REFERENCES subject(subject_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS paper (
            paper_id INT AUTO_INCREMENT PRIMARY KEY,
            subject_id INT NOT NULL,
            paper_name VARCHAR(100) NOT NULL,
            duration_min INT NOT NULL,
            total_score INT NOT NULL,
            generate_mode TINYINT DEFAULT 1,
            status TINYINT DEFAULT 1,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (subject_id) REFERENCES subject(subject_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS paper_question (
            paper_id INT NOT NULL,
            question_id INT NOT NULL,
            actual_score INT NOT NULL,
            sort_order INT DEFAULT 0,
            PRIMARY KEY (paper_id, question_id),
            FOREIGN KEY (paper_id) REFERENCES paper(paper_id) ON DELETE CASCADE,
            FOREIGN KEY (question_id) REFERENCES question(question_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS exam (
            exam_id INT AUTO_INCREMENT PRIMARY KEY,
            paper_id INT NOT NULL,
            exam_name VARCHAR(100),
            start_time DATETIME NOT NULL,
            end_time DATETIME NOT NULL,
            status TINYINT DEFAULT 1,
            created_by INT,
            FOREIGN KEY (paper_id) REFERENCES paper(paper_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS exam_record (
            record_id INT AUTO_INCREMENT PRIMARY KEY,
            exam_id INT NOT NULL,
            user_id INT NOT NULL,
            start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
            submit_time DATETIME NULL,
            total_score DECIMAL(5,1) DEFAULT NULL,
            status TINYINT DEFAULT 1,
            UNIQUE KEY uk_exam_user (exam_id, user_id),
            FOREIGN KEY (exam_id) REFERENCES exam(exam_id) ON DELETE CASCADE,
            FOREIGN KEY (user_id) REFERENCES user(user_id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
        
        `CREATE TABLE IF NOT EXISTS answer_detail (
            detail_id INT AUTO_INCREMENT PRIMARY KEY,
            record_id INT NOT NULL,
            question_id INT NOT NULL,
            user_answer VARCHAR(500),
            is_correct TINYINT DEFAULT NULL,
            earned_score DECIMAL(5,1) DEFAULT 0,
            answer_time DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (record_id) REFERENCES exam_record(record_id) ON DELETE CASCADE,
            FOREIGN KEY (question_id) REFERENCES question(question_id) ON DELETE CASCADE,
            UNIQUE KEY uk_record_question (record_id, question_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    ];

    let completed = 0;
    tables.forEach(sql => {
        db.query(sql, (err) => {
            if (err) console.error('创建表失败:', err.message);
            completed++;
            if (completed === tables.length) {
                console.log('数据库表初始化完成');
                createViewsAndIndexes();
                seedDefaultData();
            }
        });
    });
}

function createViewsAndIndexes() {
    db.query(`CREATE OR REPLACE VIEW exam_statistics AS
        SELECT e.exam_id, e.exam_name,
            AVG(er.total_score) AS avg_score,
            SUM(CASE WHEN er.total_score >= 60 THEN 1 ELSE 0 END) / COUNT(er.record_id) AS pass_rate,
            COUNT(er.record_id) AS exam_num
        FROM exam e
        LEFT JOIN exam_record er ON e.exam_id = er.exam_id
        WHERE er.status = 3
        GROUP BY e.exam_id, e.exam_name`, (err) => {
        if (err) console.error('创建视图失败:', err.message);
        else console.log('exam_statistics 视图创建完成');
    });

    db.query(`CREATE OR REPLACE VIEW question_correct_rate AS
        SELECT q.question_id, q.stem,
            SUM(CASE WHEN ad.is_correct = 1 THEN 1 ELSE 0 END) / COUNT(ad.detail_id) AS correct_rate
        FROM question q
        LEFT JOIN answer_detail ad ON q.question_id = ad.question_id
        WHERE ad.is_correct IS NOT NULL
        GROUP BY q.question_id, q.stem`, (err) => {
        if (err) console.error('创建视图失败:', err.message);
        else console.log('question_correct_rate 视图创建完成');
    });
}

function seedDefaultData() {
    const bcrypt = require('bcryptjs');
    
    db.query("SELECT COUNT(*) as count FROM user", (err, results) => {
        if (err || (results && results[0] && results[0].count > 0)) return;
        
        db.query("INSERT INTO subject (subject_name) VALUES ('JavaScript'), ('HTML'), ('CSS'), ('Python')");
        
        const users = [
            { account: 'admin', password: bcrypt.hashSync('admin123', 10), real_name: '管理员', role: 1 },
            { account: 'teacher1', password: bcrypt.hashSync('teacher123', 10), real_name: '张老师', role: 2 },
            { account: 'student1', password: bcrypt.hashSync('student123', 10), real_name: '李同学', role: 3, class_dept: '计算机21-1' }
        ];
        
        users.forEach(u => {
            db.query("INSERT INTO user (account, password, real_name, role, class_dept) VALUES (?, ?, ?, ?, ?)", 
                [u.account, u.password, u.real_name, u.role, u.class_dept || null]);
        });
        
        const questions = [
            { subject_id: 1, stem: 'JavaScript中，以下哪个方法可以获取DOM元素？', question_type: 1, options: JSON.stringify({A:'getElementById',B:'getElement',C:'findElement',D:'queryElement'}), correct_answer: 'A', default_score: 5, difficulty: 1 },
            { subject_id: 1, stem: '下列哪个不是JavaScript的数据类型？', question_type: 1, options: JSON.stringify({A:'String',B:'Boolean',C:'Integer',D:'Undefined'}), correct_answer: 'C', default_score: 5, difficulty: 2 },
            { subject_id: 2, stem: '下列哪些是块级元素？', question_type: 2, options: JSON.stringify({A:'div',B:'span',C:'p',D:'a'}), correct_answer: 'A,C', default_score: 10, difficulty: 1 },
            { subject_id: 3, stem: 'CSS中哪个属性用于设置元素圆角？', question_type: 1, options: JSON.stringify({A:'border-radius',B:'corner-radius',C:'radius',D:'border-corner'}), correct_answer: 'A', default_score: 5, difficulty: 2 },
            { subject_id: 1, stem: 'JavaScript中，typeof null 返回什么？', question_type: 1, options: JSON.stringify({A:'null',B:'undefined',C:'object',D:'string'}), correct_answer: 'C', default_score: 10, difficulty: 3 }
        ];
        
        questions.forEach(q => {
            db.query("INSERT INTO question (subject_id, stem, question_type, options, correct_answer, default_score, difficulty, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, 2)",
                [q.subject_id, q.stem, q.question_type, q.options, q.correct_answer, q.default_score, q.difficulty]);
        });
        
        console.log('默认数据已填充');
    });
}

db.getNextUserId = function(callback) {
    const sql = `SELECT COALESCE(
        (SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM user WHERE user_id = 1)),
        (SELECT MIN(t1.user_id + 1) FROM user t1 WHERE NOT EXISTS (SELECT 1 FROM user t2 WHERE t2.user_id = t1.user_id + 1))
    ) AS next_id`;
    db.query(sql, callback);
};

module.exports = db;