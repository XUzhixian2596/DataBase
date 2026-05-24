// 数据库表结构定义（DDL）与视图/触发器创建

/**
 * 初始化所有数据库表结构，完成后调用 onComplete 回调
 * @param {object} db - 数据库连接池
 * @param {function} [onComplete] - 建表+触发器+视图全部完成后的回调
 */
function initSchema(db, onComplete) {
    const tables = [
        `CREATE TABLE IF NOT EXISTS subject (
            subject_id INT PRIMARY KEY,
            subject_name VARCHAR(50) NOT NULL UNIQUE,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        `CREATE TABLE IF NOT EXISTS user (
            user_id INT PRIMARY KEY,
            account VARCHAR(30) NOT NULL UNIQUE,
            password VARCHAR(255) NOT NULL,
            real_name VARCHAR(30) NOT NULL,
            gender CHAR(1),
            class_dept VARCHAR(50),
            role TINYINT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        `CREATE TABLE IF NOT EXISTS question (
            question_id INT PRIMARY KEY,
            subject_id INT NOT NULL,
            stem TEXT NOT NULL,
            question_type TINYINT NOT NULL,
            options JSON,
            correct_answer VARCHAR(500) NOT NULL,
            default_score INT DEFAULT 2,
            difficulty TINYINT DEFAULT 2,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_stem (stem(255)),
            FOREIGN KEY (subject_id) REFERENCES subject(subject_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        `CREATE TABLE IF NOT EXISTS paper (
            paper_id INT PRIMARY KEY,
            subject_id INT NOT NULL,
            paper_name VARCHAR(100) NOT NULL,
            duration_min INT NOT NULL,
            total_score INT NOT NULL,
            generate_mode TINYINT DEFAULT 1,
            status TINYINT DEFAULT 1,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_paper_name (paper_name),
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
            exam_id INT PRIMARY KEY,
            paper_id INT NOT NULL,
            exam_name VARCHAR(100) NOT NULL,
            start_time DATETIME NOT NULL,
            end_time DATETIME NOT NULL,
            status TINYINT DEFAULT 1,
            created_by INT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uk_exam_name (exam_name),
            FOREIGN KEY (paper_id) REFERENCES paper(paper_id) ON DELETE CASCADE,
            FOREIGN KEY (created_by) REFERENCES user(user_id) ON DELETE SET NULL
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

        `CREATE TABLE IF NOT EXISTS exam_record (
            record_id INT PRIMARY KEY,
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
            detail_id INT PRIMARY KEY,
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

    let tableDone = 0;
    tables.forEach(sql => {
        db.query(sql, (err) => {
            if (err) console.error('创建表失败:', err.message);
            tableDone++;
            if (tableDone === tables.length) {
                console.log('数据库表初始化完成');
                createTriggers(db, () => {
                    createViewsAndIndexes(db, onComplete);
                });
            }
        });
    });
}

/**
 * 创建 BEFORE INSERT 触发器，实现有序 ID 自增
 * 替代被移除的 AUTO_INCREMENT
 */
function createTriggers(db, onComplete) {
    const triggers = [
        {
            name: 'before_insert_subject',
            table: 'subject',
            column: 'subject_id'
        },
        {
            name: 'before_insert_user',
            table: 'user',
            column: 'user_id'
        },
        {
            name: 'before_insert_question',
            table: 'question',
            column: 'question_id'
        },
        {
            name: 'before_insert_paper',
            table: 'paper',
            column: 'paper_id'
        },
        {
            name: 'before_insert_exam',
            table: 'exam',
            column: 'exam_id'
        },
        {
            name: 'before_insert_exam_record',
            table: 'exam_record',
            column: 'record_id'
        },
        {
            name: 'before_insert_answer_detail',
            table: 'answer_detail',
            column: 'detail_id'
        }
    ];

    let done = 0;
    triggers.forEach(t => {
        db.query(`DROP TRIGGER IF EXISTS ${t.name}`, () => {
            db.query(
                `CREATE TRIGGER ${t.name} BEFORE INSERT ON ${t.table} FOR EACH ROW
                 SET NEW.${t.column} = (SELECT COALESCE(MAX(${t.column}), 0) + 1 FROM ${t.table})`,
                (err) => {
                    if (err) console.error(`创建触发器 ${t.name} 失败:`, err.message);
                    else console.log(`触发器 ${t.name} 创建完成`);
                    done++;
                    if (done === triggers.length && onComplete) onComplete();
                }
            );
        });
    });
}

/**
 * 创建视图（以及可选的 ID 自增触发器）
 *
 * ⚠️ 所有 ID 自增已由 BEFORE INSERT 触发器接管（见 createTriggers），
 *    DDL 中不再使用 AUTO_INCREMENT。
 *    如果你在 MySQL 中手动创建过同类触发器，现在 schema.js 会自动覆盖。
 */
function createViewsAndIndexes(db, onComplete) {
    let viewDone = 0;
    const checkDone = () => {
        viewDone++;
        if (viewDone === 2 && onComplete) onComplete();
    };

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
        checkDone();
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
        checkDone();
    });
}

module.exports = { initSchema };
