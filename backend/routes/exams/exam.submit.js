// 考试提交路由 — 自动评分/手动阅卷/强制交卷
const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { checkRole } = require('../../middleware/auth');
const { isAnswerCorrect } = require('./exam.utils');

// ========== 提交/保存答卷 ==========
// 注意：必须挂载在 manage 的 PUT /:id 之前，否则被截获
// 通过检查 req.body.answers 区分提交 vs 修改，非提交时 next() 透传
router.put('/:recordId', (req, res, next) => {
    // 没有 answers 字段 → 不是提交请求，交给 manage.js 的 PUT /:id 处理
    if (!req.body.answers) return next();

    const { answers } = req.body;
    let { status } = req.body;

    db.getConnection((err, connection) => {
        if (err) return res.status(500).json({ error: err.message });

        connection.beginTransaction((err) => {
            if (err) { connection.release(); return res.status(500).json({ error: '开始事务失败' }); }

            connection.query(`SELECT er.*, e.paper_id, e.end_time, p.duration_min 
                FROM exam_record er 
                JOIN exam e ON er.exam_id = e.exam_id 
                JOIN paper p ON e.paper_id = p.paper_id 
                WHERE er.record_id = ? FOR UPDATE`, [req.params.recordId], (err, records) => {
                if (err) { connection.rollback(); connection.release(); return res.status(500).json({ error: err.message }); }
                if (records.length === 0) { connection.release(); return res.status(404).json({ error: '考试记录不存在' }); }

                const record = records[0];
                if (record.user_id !== req.user.id && req.user.role !== 1) {
                    connection.release(); return res.status(403).json({ error: '权限不足' });
                }
                // 防止自动保存覆盖已交卷/已阅卷
                if (record.status >= 2 && req.body.status !== 2) {
                    connection.release(); return res.json({ message: '已交卷，无需保存' });
                }

                // 服务端时间校验：超时则强制交卷
                const now = new Date();
                const recordStart = new Date(record.start_time);
                const examEnd = new Date(record.end_time);
                const relativeDeadline = new Date(recordStart.getTime() + record.duration_min * 60 * 1000);
                const effectiveDeadline = examEnd < relativeDeadline ? examEnd : relativeDeadline;
                if (now > effectiveDeadline && status !== 2) status = 2;

                connection.query("SELECT question_id, actual_score, sort_order FROM paper_question WHERE paper_id = ? ORDER BY sort_order", [record.paper_id], (err, pqs) => {
                    if (err) { connection.rollback(); connection.release(); return res.status(500).json({ error: err.message }); }

                    const questionIds = pqs.map(p => p.question_id);
                    if (questionIds.length === 0) { connection.release(); return res.status(400).json({ error: '试卷没有题目' }); }

                    const placeholders = questionIds.map(() => '?').join(',');
                    connection.query(`SELECT question_id, question_type, correct_answer, default_score FROM question WHERE question_id IN (${placeholders})`, questionIds, (err, questions) => {
                        if (err) { connection.rollback(); connection.release(); return res.status(500).json({ error: err.message }); }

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
                            if (err) { connection.rollback(); connection.release(); return res.status(500).json({ error: err.message }); }

                            let insertCount = 0;
                            let hasError = false;

                            details.forEach(d => {
                                connection.query("INSERT INTO answer_detail (record_id, question_id, user_answer, is_correct, earned_score) VALUES (?, ?, ?, ?, ?)",
                                    [req.params.recordId, d.question_id, d.user_answer, d.is_correct, d.earned_score], (err) => {
                                    if (err && !hasError) {
                                        hasError = true;
                                        connection.rollback(); connection.release();
                                        return res.status(500).json({ error: '保存答题数据失败，已回滚' });
                                    }
                                    insertCount++;
                                    if (insertCount === details.length && !hasError) {
                                        const finalStatus = status === 2 ? 2 : 1;
                                        connection.query(
                                            `UPDATE exam_record SET total_score = ?, status = ${finalStatus}, submit_time = ${status === 2 ? 'NOW()' : 'NULL'} WHERE record_id = ?`,
                                            [totalScore, req.params.recordId], (err) => {
                                            if (err) { connection.rollback(); connection.release(); return res.status(500).json({ error: err.message }); }
                                            connection.commit((err) => {
                                                if (err) { connection.rollback(); connection.release(); return res.status(500).json({ error: '提交事务失败' }); }
                                                connection.release();
                                                const hasPending = details.some(d => d.is_correct === null);
                                                res.json({
                                                    message: hasPending ? '试卷已提交，部分题目等待教师阅卷' : '提交成功',
                                                    status: 2
                                                });
                                            });
                                        });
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

// ========== 手动阅卷 ==========
router.post('/:recordId/grading', checkRole(1, 2), (req, res) => {
    const recordId = req.params.recordId;
    const { scores } = req.body;

    db.query("SELECT er.*, e.paper_id FROM exam_record er LEFT JOIN exam e ON er.exam_id = e.exam_id WHERE er.record_id = ?", [recordId], (err, records) => {
        if (err) return res.status(500).json({ error: err.message });
        if (records.length === 0) return res.status(404).json({ error: '记录不存在' });

        if (!scores || Object.keys(scores).length === 0) {
            db.query("UPDATE exam_record SET status = 3 WHERE record_id = ?", [recordId], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '自动完成阅卷', score: 0 });
            });
            return;
        }

        let updatedCount = 0;
        const totalKeys = Object.keys(scores).length;

        for (const [qId, eScore] of Object.entries(scores)) {
            db.query("UPDATE answer_detail SET earned_score = ?, is_correct = CASE WHEN ? > 0 THEN 1 ELSE 0 END WHERE record_id = ? AND question_id = ?",
                [eScore, eScore, recordId, qId], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                updatedCount++;
                if (updatedCount === totalKeys) {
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
    });
});

module.exports = router;