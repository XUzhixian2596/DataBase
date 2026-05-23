const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

function levenshteinDistance(str1, str2) {
    const m = str1.length;
    const n = str2.length;
    const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));

    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            if (str1[i - 1] === str2[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1];
            } else {
                dp[i][j] = Math.min(
                    dp[i - 1][j] + 1,
                    dp[i][j - 1] + 1,
                    dp[i - 1][j - 1] + 1
                );
            }
        }
    }
    return dp[m][n];
}

function calculateSimilarity(str1, str2) {
    const s1 = str1.toString().toLowerCase().trim();
    const s2 = str2.toString().toLowerCase().trim();
    if (s1 === s2) return 1;
    if (s1.length === 0 || s2.length === 0) return 0;
    const distance = levenshteinDistance(s1, s2);
    const maxLen = Math.max(s1.length, s2.length);
    return 1 - (distance / maxLen);
}

function isAnswerCorrect(userAnswer, correctAnswer, questionType) {
    if (!userAnswer || userAnswer.trim() === '') return false;

    const user = userAnswer.toString().toLowerCase().trim();
    const correct = correctAnswer.toString().toLowerCase().trim();

    if (questionType === 4) {
        const similarity = calculateSimilarity(user, correct);
        return similarity >= 0.8;
    }

    const correctArr = correct.replace(/[,，]/g, ',').split(',').map(x => x.trim()).sort().join(',');
    const userArr = user.replace(/[,，]/g, ',').split(',').map(x => x.trim()).sort().join(',');
    return correctArr === userArr;
}

// 自动更新考试和考试记录的状态（基于真实时间）
function autoUpdateExamStates(callback) {
    // 1. 将已到开始时间的考试设为"进行中"
    db.query("UPDATE exam SET status = 2 WHERE status = 1 AND start_time <= NOW() AND end_time > NOW()", (err) => {
        if (err) { console.error('自动更新进行中状态失败:', err.message); }
        // 2. 将已过结束时间的考试设为"已结束"
        db.query("UPDATE exam SET status = 3 WHERE status IN (1,2) AND end_time < NOW()", (err) => {
            if (err) { console.error('自动结束考试失败:', err.message); }
            // 3. 将超时的考试记录自动交卷
            db.query(`
                UPDATE exam_record er
                JOIN exam e ON er.exam_id = e.exam_id
                JOIN paper p ON e.paper_id = p.paper_id
                SET er.status = 2, er.submit_time = NOW(),
                    er.total_score = COALESCE((
                        SELECT SUM(ad.earned_score)
                        FROM answer_detail ad
                        WHERE ad.record_id = er.record_id
                    ), 0)
                WHERE er.status = 1
                AND (
                    e.end_time < NOW()
                    OR DATE_ADD(er.start_time, INTERVAL p.duration_min MINUTE) < NOW()
                )
            `, callback);
        });
    });
}

// 查看所有考试安排
router.get('/', (req, res) => {
    // 先自动更新考试和记录的状态
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        
        let sql = `
            SELECT e.*, p.paper_name, p.duration_min, p.total_score
            FROM exam e
            LEFT JOIN paper p ON e.paper_id = p.paper_id
        `;
        const params = [];
        
        // 教师只能看自己创建的考试
        if (req.user.role === 2) {
            sql += " WHERE e.created_by = ?";
            params.push(req.user.id);
        }
        
        sql += " ORDER BY e.start_time DESC";
        
        db.query(sql, params, (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// 考生查看可参加的考试
router.get('/available/:userId', (req, res) => {
    const userId = parseInt(req.params.userId);
    
    if (userId !== req.user.id && req.user.role !== 1) {
        return res.status(403).json({ error: '权限不足' });
    }
    
    // 先自动更新考试和记录的状态
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        
        const sql = `
            SELECT e.*, p.paper_name, p.duration_min, p.total_score
            FROM exam e
            LEFT JOIN paper p ON e.paper_id = p.paper_id
            WHERE e.status IN (1,2) AND e.start_time <= NOW() AND e.end_time >= NOW()
            AND e.exam_id NOT IN (
                SELECT exam_id FROM exam_record WHERE user_id = ? AND status != 1
            )
        `;
        db.query(sql, [userId], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// 考生查看自己的考试记录
router.get('/student/:userId', (req, res) => {
    const userId = parseInt(req.params.userId);
    
    if (userId !== req.user.id && req.user.role !== 1) {
        return res.status(403).json({ error: '权限不足' });
    }
    
    // 先自动更新考试和记录的状态
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        
        const sql = `
            SELECT er.*, e.exam_name, e.start_time, e.end_time, e.status as exam_status,
                   p.paper_name, p.duration_min, p.total_score
            FROM exam_record er
            LEFT JOIN exam e ON er.exam_id = e.exam_id
            LEFT JOIN paper p ON e.paper_id = p.paper_id
            WHERE er.user_id = ?
            ORDER BY er.start_time DESC
        `;
        db.query(sql, [userId], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// 教师创建考试
router.post('/', checkRole(1, 2), (req, res) => {
    const { paper_id, exam_name, start_time, end_time } = req.body;

    if (!paper_id || !exam_name || !start_time || !end_time) {
        return res.status(400).json({ error: '请填写完整信息' });
    }

    if (new Date(start_time) >= new Date(end_time)) {
        return res.status(400).json({ error: '结束时间必须晚于开始时间' });
    }

    const now = new Date();
    const earliest = new Date(now.getTime() - 300000); // 允许提前5分钟
    if (new Date(start_time) < earliest) {
        return res.status(400).json({ error: '开始时间不能早于当前时间' });
    }

    const duration = (new Date(end_time) - new Date(start_time)) / (1000 * 60);
    if (duration < 5) {
        return res.status(400).json({ error: '考试时长不能少于5分钟' });
    }

    if (duration > 480) {
        return res.status(400).json({ error: '考试时长不能超过8小时' });
    }

    db.query("SELECT p.created_by, p.status, p.duration_min, COUNT(pq.question_id) as q_count FROM paper p LEFT JOIN paper_question pq ON p.paper_id = pq.paper_id WHERE p.paper_id = ? GROUP BY p.paper_id", [paper_id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '试卷不存在' });

        const paper = results[0];

        if (req.user.role === 2 && paper.created_by !== req.user.id) {
            return res.status(403).json({ error: '只能使用自己创建的试卷' });
        }

        if (paper.status !== 1) {
            return res.status(400).json({ error: '该试卷已被禁用' });
        }

        if (!paper.q_count || paper.q_count === 0) {
            return res.status(400).json({ error: '该试卷没有题目' });
        }

        const paperDuration = paper.duration_min || 60;
        if (Math.abs(duration - paperDuration) > 5) {
            return res.status(400).json({ error: `考试时长应接近试卷时长（${paperDuration}分钟）` });
        }

        db.query("SELECT COUNT(*) as count FROM exam WHERE paper_id = ? AND ((start_time <= ? AND end_time >= ?) OR (start_time <= ? AND end_time >= ?) OR (start_time >= ? AND end_time <= ?))", [paper_id, start_time, start_time, end_time, end_time, start_time, end_time], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });

            if (results[0].count > 0) {
                return res.status(400).json({ error: '该试卷在此时间段内已安排考试' });
            }

            db.query(
                "INSERT INTO exam (paper_id, exam_name, start_time, end_time, status, created_by) VALUES (?, ?, ?, ?, 1, ?)",
                [paper_id, exam_name, start_time, end_time, req.user.id],
                (err, result) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ id: result.insertId, message: '考试安排创建成功' });
                }
            );
        });
    });
});

// 教师可以删除自己创建的考试，管理员可以终止任何考试
router.delete('/:id', checkRole(1, 2), (req, res) => {
    const { force } = req.query;

    db.query("SELECT e.created_by, e.status, COUNT(er.record_id) as student_count FROM exam e LEFT JOIN exam_record er ON e.exam_id = er.exam_id WHERE e.exam_id = ? GROUP BY e.exam_id", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '考试不存在' });

        const exam = results[0];

        if (req.user.role === 2 && exam.created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }

        if (exam.status !== 1) {
            const statusMap = { 2: '进行中', 3: '已结束' };
            if (req.user.role !== 1 || force !== 'true') {
                return res.status(400).json({ error: `不能删除${statusMap[exam.status]}的考试，请联系管理员` });
            }
        }

        if (exam.student_count > 0) {
            if (force === 'true' && req.user.role === 1) {
                db.query("DELETE FROM exam WHERE exam_id = ?", [req.params.id], (err) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: `强制删除成功，已删除${exam.student_count}条考试记录` });
                });
            } else {
                return res.status(400).json({ error: `已有${exam.student_count}名学生报名，不能删除` });
            }
        } else {
            db.query("DELETE FROM exam WHERE exam_id = ?", [req.params.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '删除成功' });
            });
        }
    });
});

// 提交答卷（带事务）— 必须放在 /:id 之前，否则被截获
router.put('/:recordId', (req, res) => {
    const { answers } = req.body;
    let { status } = req.body;

    db.getConnection((err, connection) => {
        if (err) return res.status(500).json({ error: err.message });

        connection.beginTransaction((err) => {
            if (err) {
                connection.release();
                return res.status(500).json({ error: '开始事务失败' });
            }

            connection.query(`SELECT er.*, e.paper_id, e.end_time, p.duration_min 
                FROM exam_record er 
                JOIN exam e ON er.exam_id = e.exam_id 
                JOIN paper p ON e.paper_id = p.paper_id 
                WHERE er.record_id = ? FOR UPDATE`, [req.params.recordId], (err, records) => {
                if (err) {
                    connection.rollback();
                    connection.release();
                    return res.status(500).json({ error: err.message });
                }
                if (records.length === 0) {
                    connection.release();
                    return res.status(404).json({ error: '考试记录不存在' });
                }

                const record = records[0];

                if (record.user_id !== req.user.id && req.user.role !== 1) {
                    connection.release();
                    return res.status(403).json({ error: '权限不足' });
                }

                // 防止自动保存覆盖已交卷/已阅卷的记录
                if (record.status >= 2 && req.body.status !== 2) {
                    connection.release();
                    return res.json({ message: '已交卷，无需保存' });
                }

                // 服务端时间校验：如果考试时间已过，强制交卷
                const now = new Date();
                const recordStart = new Date(record.start_time);
                const examEnd = new Date(record.end_time);
                const relativeDeadline = new Date(recordStart.getTime() + record.duration_min * 60 * 1000);
                const effectiveDeadline = examEnd < relativeDeadline ? examEnd : relativeDeadline;

                if (now > effectiveDeadline && status !== 2) {
                    status = 2;
                }

                connection.query("SELECT question_id, actual_score, sort_order FROM paper_question WHERE paper_id = ? ORDER BY sort_order", [record.paper_id], (err, pqs) => {
                    if (err) {
                        connection.rollback();
                        connection.release();
                        return res.status(500).json({ error: err.message });
                    }

                    const questionIds = pqs.map(p => p.question_id);
                    if (questionIds.length === 0) {
                        connection.release();
                        return res.status(400).json({ error: '试卷没有题目' });
                    }

                    const placeholders = questionIds.map(() => '?').join(',');
                    connection.query(`SELECT question_id, question_type, correct_answer, default_score FROM question WHERE question_id IN (${placeholders})`, questionIds, (err, questions) => {
                        if (err) {
                            connection.rollback();
                            connection.release();
                            return res.status(500).json({ error: err.message });
                        }

                        let totalScore = 0;
                        const details = [];

                        pqs.forEach(pq => {
                            const q = questions.find(x => x.question_id === pq.question_id);
                            const userAnswer = answers[`q${pq.question_id}`] || answers[pq.question_id] || '';
                            let isCorrect = 0;
                            let earnedScore = 0;

                            if (q) {
                                if (q.question_type === 4) {
                                    isCorrect = null;
                                    earnedScore = 0;
                                } else if (isAnswerCorrect(userAnswer, q.correct_answer, q.question_type)) {
                                    isCorrect = 1;
                                    earnedScore = pq.actual_score || q.default_score;
                                    totalScore += earnedScore;
                                }
                            }

                            details.push({ question_id: pq.question_id, user_answer: userAnswer, is_correct: isCorrect, earned_score: earnedScore });
                        });

                        connection.query("DELETE FROM answer_detail WHERE record_id = ?", [req.params.recordId], (err) => {
                            if (err) {
                                connection.rollback();
                                connection.release();
                                return res.status(500).json({ error: err.message });
                            }

                            let insertCompleted = 0;
                            let hasError = false;

                            details.forEach(d => {
                                connection.query("INSERT INTO answer_detail (record_id, question_id, user_answer, is_correct, earned_score) VALUES (?, ?, ?, ?, ?)",
                                    [req.params.recordId, d.question_id, d.user_answer, d.is_correct, d.earned_score],
                                    (err) => {
                                        if (err && !hasError) {
                                            hasError = true;
                                            connection.rollback();
                                            connection.release();
                                            return res.status(500).json({ error: '保存答题数据失败，已回滚' });
                                        }
                                        insertCompleted++;
                                        if (insertCompleted === details.length && !hasError) {
                                            const finalStatus = status === 2 ? 2 : 1;
                                            connection.query(
                                                `UPDATE exam_record SET total_score = ?, status = ${finalStatus}, submit_time = ${status === 2 ? 'NOW()' : 'NULL'} WHERE record_id = ?`,
                                                [totalScore, req.params.recordId],
                                                (err) => {
                                                    if (err) {
                                                        connection.rollback();
                                                        connection.release();
                                                        return res.status(500).json({ error: err.message });
                                                    }
                                                    connection.commit((err) => {
                                                        if (err) {
                                                            connection.rollback();
                                                            connection.release();
                                                            return res.status(500).json({ error: '提交事务失败' });
                                                        }
                                                        connection.release();
                                                        const hasPending = details.some(d => d.is_correct === null);
                                                        res.json({ 
                                                            message: hasPending ? '试卷已提交，部分题目等待教师阅卷' : '提交成功',
                                                            status: 2
                                                        });
                                                    });
                                                }
                                            );
                                        }
                                    });
                            });
                        });
                    });
                });
            });
        });
    });
});

// 修改考试安排
router.put('/:id', checkRole(1, 2), (req, res) => {
    const { exam_name, paper_id, start_time, end_time } = req.body;

    db.query("SELECT created_by, status FROM exam WHERE exam_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '考试不存在' });

        const exam = results[0];
        if (req.user.role === 2 && exam.created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }

        if (exam.status !== 1) {
            return res.status(400).json({ error: '只能修改未开始的考试' });
        }

        db.query("UPDATE exam SET exam_name = ?, paper_id = ?, start_time = ?, end_time = ? WHERE exam_id = ?",
            [exam_name, paper_id, start_time, end_time, req.params.id],
            (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '更新成功' });
            });
    });
});

// 管理员可以终止考试
router.put('/:id/terminate', checkRole(1), (req, res) => {
    const examId = req.params.id;
    // 1. 终止考试
    db.query("UPDATE exam SET status = 3 WHERE exam_id = ?", [examId], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        // 2. 强制交卷所有进行中的记录（自动统计客观题得分）
        db.query(`
            UPDATE exam_record er
            JOIN exam e ON er.exam_id = e.exam_id
            JOIN paper p ON e.paper_id = p.paper_id
            SET er.status = 2, er.submit_time = NOW(),
                er.total_score = COALESCE((
                    SELECT SUM(ad.earned_score)
                    FROM answer_detail ad
                    WHERE ad.record_id = er.record_id
                ), 0)
            WHERE er.exam_id = ? AND er.status = 1
        `, [examId], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: '考试已终止，未交卷考生已强制交卷' });
        });
    });
});

// 开始考试
router.post('/start', (req, res) => {
    const { exam_id } = req.body;
    const userId = req.user.id;
    
    // 先更新状态，然后验证考试时间窗口
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        
        db.query("SELECT e.* FROM exam e WHERE e.exam_id = ?", [exam_id], (err, exams) => {
            if (err) return res.status(500).json({ error: err.message });
            if (exams.length === 0) return res.status(404).json({ error: '考试不存在' });
            
            const exam = exams[0];
            const now = new Date();
            const startTime = new Date(exam.start_time);
            const endTime = new Date(exam.end_time);
            
            if (now < startTime) {
                return res.status(400).json({ error: '考试尚未开始' });
            }
            if (now > endTime) {
                return res.status(400).json({ error: '考试已结束' });
            }
            
            db.query("SELECT exam_id FROM exam_record WHERE exam_id = ? AND user_id = ?", [exam_id, userId], (err, results) => {
                if (err) return res.status(500).json({ error: err.message });
                if (results.length > 0) {
                    return res.status(400).json({ error: '已参加过此考试' });
                }
                
                db.query(
                    "INSERT INTO exam_record (exam_id, user_id, status) VALUES (?, ?, 1)",
                    [exam_id, userId],
                    (err, result) => {
                        if (err) return res.status(500).json({ error: err.message });
                        res.json({ record_id: result.insertId, message: '考试开始' });
                    }
                );
            });
        });
    });
});

// 查看所有考试记录（管理员看全部，教师看自己创建的考试）
router.get('/all', (req, res) => {
    // 先自动更新考试和记录的状态
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        
        let sql = `
            SELECT er.*, e.exam_name, p.paper_name, u.real_name as student_name, u.class_dept
            FROM exam_record er
            LEFT JOIN exam e ON er.exam_id = e.exam_id
            LEFT JOIN paper p ON e.paper_id = p.paper_id
            LEFT JOIN user u ON er.user_id = u.user_id
        `;
        const params = [];
        
        // 教师可以查看所有考试记录（含管理员创建的）
        if (req.user.role === 2) {
            sql += " WHERE 1=1";
        }
        
        sql += " ORDER BY er.start_time DESC";
        
        db.query(sql, params, (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// 阅卷接口
router.post('/:recordId/grading', checkRole(1, 2), (req, res) => {
    const recordId = req.params.recordId;
    const { scores } = req.body;

    db.query("SELECT er.*, e.paper_id FROM exam_record er LEFT JOIN exam e ON er.exam_id = e.exam_id WHERE er.record_id = ?", [recordId], (err, records) => {
        if (err) return res.status(500).json({ error: err.message });
        if (records.length === 0) return res.status(404).json({ error: '记录不存在' });

        const record = records[0];

        const processScores = () => {
            if (!scores || Object.keys(scores).length === 0) {
                db.query("UPDATE exam_record SET status = 3 WHERE record_id = ?", [recordId], (err) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: '自动完成阅卷', score: 0 });
                });
                return;
            }

            let updatedCount = 0;
            for (const [questionId, earnedScore] of Object.entries(scores)) {
                db.query("UPDATE answer_detail SET earned_score = ?, is_correct = CASE WHEN ? > 0 THEN 1 ELSE 0 END WHERE record_id = ? AND question_id = ?",
                    [earnedScore, earnedScore, recordId, questionId], (err) => {
                        updatedCount++;
                        if (updatedCount === Object.keys(scores).length) {
                            db.query("SELECT SUM(earned_score) as total FROM answer_detail WHERE record_id = ?", [recordId], (err, result) => {
                                const finalScore = result[0].total || 0;
                                db.query("UPDATE exam_record SET total_score = ?, status = 3 WHERE record_id = ?", [finalScore, recordId], (err) => {
                                    if (err) return res.status(500).json({ error: err.message });
                                    res.json({ message: '阅卷完成', score: finalScore });
                                });
                            });
                        }
                    });
            }
        };

        processScores();
    });
});

module.exports = router;