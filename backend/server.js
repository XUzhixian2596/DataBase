const express = require('express');
const cors = require('cors');
const app = express();
const db = require('./config/database');
const authRoutes = require('./routes/auth');
const statsRoutes = require('./routes/stats');
const questionsRoutes = require('./routes/questions');
const papersRoutes = require('./routes/papers');
const examsRoutes = require('./routes/exams');
const scoresRoutes = require('./routes/scores');
const usersRoutes = require('./routes/users');

// 中间件
app.use(cors());
app.use(express.json());

// 自动重置ID的函数
const autoResetIds = () => {
    return new Promise((resolve, reject) => {
        const resetTable = (tableName, idColumn) => {
            return new Promise((tableResolve, tableReject) => {
                db.query(`SELECT ${idColumn} FROM ${tableName} ORDER BY ${idColumn}`, (err, rows) => {
                    if (err) return tableReject(err);
                    if (rows.length === 0) return tableResolve();
                    
                    let count = 0;
                    const updateNext = () => {
                        if (count >= rows.length) {
                            db.query(`ALTER TABLE ${tableName} AUTO_INCREMENT = 1`, (err) => {
                                if (err) return tableReject(err);
                                tableResolve();
                            });
                            return;
                        }
                        db.query(`UPDATE ${tableName} SET ${idColumn} = ? WHERE ${idColumn} = ?`, [count + 1, rows[count][idColumn]], (err) => {
                            if (err) return tableReject(err);
                            count++;
                            updateNext();
                        });
                    };
                    updateNext();
                });
            });
        };

        db.query('SET FOREIGN_KEY_CHECKS = 0', (err) => {
            if (err) return reject(err);
            
            // 先清空exam_record表中的相关记录，再重置exam表
            db.query('DELETE FROM exam_record', (err) => {
                if (err) return reject(err);
                
                resetTable('subject', 'subject_id')
                    .then(() => resetTable('user', 'user_id'))
                    .then(() => resetTable('question', 'question_id'))
                    .then(() => resetTable('paper', 'paper_id'))
                    .then(() => resetTable('exam', 'exam_id'))
                    .then(() => resetTable('exam_record', 'record_id'))
                    .then(() => resetTable('answer_detail', 'detail_id'))
                    .then(() => {
                        db.query('SET FOREIGN_KEY_CHECKS = 1', (err) => {
                            if (err) return reject(err);
                            resolve();
                        });
                    })
                    .catch(err => {
                        db.query('SET FOREIGN_KEY_CHECKS = 1', () => {});
                        reject(err);
                    });
            });
        });
    });
};

// 启动时自动重置ID
autoResetIds()
    .then(() => {
        console.log('所有ID已自动重置为连续值');
    })
    .catch(err => {
        console.error('自动重置ID失败:', err);
    });

// 路由
app.use('/api/auth', authRoutes);
app.use('/api/questions', questionsRoutes);
app.use('/api/papers', papersRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/scores', scoresRoutes);
app.use('/api/users', usersRoutes);

// Stats路由（stats.js没有使用router）
app.get('/api/stats', (req, res) => {
    statsRoutes.getStats(req, res);
});

// 管理员接口
app.post('/api/admin/reset-ids', (req, res) => {
    const resetTable = (tableName, idColumn) => {
        return new Promise((resolve, reject) => {
            db.query(`SELECT ${idColumn} FROM ${tableName} ORDER BY ${idColumn}`, (err, rows) => {
                if (err) return reject(err);
                if (rows.length === 0) return resolve();
                
                let count = 0;
                const updateNext = () => {
                    if (count >= rows.length) {
                        db.query(`ALTER TABLE ${tableName} AUTO_INCREMENT = 1`, (err) => {
                            if (err) return reject(err);
                            resolve();
                        });
                        return;
                    }
                    db.query(`UPDATE ${tableName} SET ${idColumn} = ? WHERE ${idColumn} = ?`, [count + 1, rows[count][idColumn]], (err) => {
                        if (err) return reject(err);
                        count++;
                        updateNext();
                    });
                };
                updateNext();
            });
        });
    };

    db.query('SET FOREIGN_KEY_CHECKS = 0', (err) => {
        if (err) return res.status(500).json({ error: err.message });
        
        // 先清空exam_record表中的相关记录，再重置exam表
        db.query('DELETE FROM exam_record', (err) => {
            if (err) return res.status(500).json({ error: err.message });
            
            resetTable('subject', 'subject_id')
                .then(() => resetTable('user', 'user_id'))
                .then(() => resetTable('question', 'question_id'))
                .then(() => resetTable('paper', 'paper_id'))
                .then(() => resetTable('exam', 'exam_id'))
                .then(() => resetTable('exam_record', 'record_id'))
                .then(() => resetTable('answer_detail', 'detail_id'))
                .then(() => {
                    db.query('SET FOREIGN_KEY_CHECKS = 1', (err) => {
                        if (err) return res.status(500).json({ error: err.message });
                        res.json({ message: '所有ID已重置为连续值' });
                    });
                })
                .catch(err => {
                    db.query('SET FOREIGN_KEY_CHECKS = 1', () => {});
                    res.status(500).json({ error: err.message });
                });
        });
    });
});

app.post('/api/admin/reset-exam-ids', (req, res) => {
    db.query('SET FOREIGN_KEY_CHECKS = 0', (err) => {
        if (err) return res.status(500).json({ error: err.message });

        db.query("SELECT exam_id FROM exam ORDER BY exam_id", (err, rows) => {
            if (err) {
                db.query('SET FOREIGN_KEY_CHECKS = 1', () => {});
                return res.status(500).json({ error: err.message });
            }

            if (rows.length === 0) {
                db.query('SET FOREIGN_KEY_CHECKS = 1', (err) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: 'exam表ID已重置为1' });
                });
                return;
            }

            let count = 0;
            const updateNext = () => {
                if (count >= rows.length) {
                    db.query("ALTER TABLE exam AUTO_INCREMENT = 1", (err) => {
                        if (err) {
                            db.query('SET FOREIGN_KEY_CHECKS = 1', () => {});
                            return res.status(500).json({ error: err.message });
                        }
                        db.query('SET FOREIGN_KEY_CHECKS = 1', (err) => {
                            if (err) return res.status(500).json({ error: err.message });
                            res.json({ message: 'exam表ID已重置为连续值' });
                        });
                    });
                    return;
                }

                db.query("UPDATE exam SET exam_id = ? WHERE exam_id = ?", [count + 1, rows[count].exam_id], (err) => {
                    if (err) {
                        db.query('SET FOREIGN_KEY_CHECKS = 1', () => {});
                        return res.status(500).json({ error: err.message });
                    }
                    count++;
                    updateNext();
                });
            };
            updateNext();
        });
    });
});

// 启动服务器
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
    console.log('数据库连接成功');
    console.log('自动重置ID完成');
});