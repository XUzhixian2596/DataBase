// 成绩路由 — 统计/详情/阅卷评分
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

// 获取成绩统计
router.get('/stats', (req, res) => {
    const { exam_id } = req.query;
    
    let whereClause = "WHERE er.status >= 2";
    const params = [];
    
    if (exam_id) {
        whereClause += " AND er.exam_id = ?";
        params.push(exam_id);
    }
    
    // 教师只能看自己的考试
    if (req.user.role === 2) {
        whereClause += " AND e.created_by = ?";
        params.push(req.user.id);
    }
    
    const sql = `SELECT er.total_score FROM exam_record er LEFT JOIN exam e ON er.exam_id = e.exam_id ${whereClause}`;
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });

        if (results.length === 0) {
            return res.json({ average: 0, passRate: 0, total: 0, questionStats: [] });
        }

        const scores = results.map(r => parseFloat(r.total_score) || 0);
        const total = scores.length;
        const average = (scores.reduce((a, b) => a + b, 0) / total).toFixed(1);
        const passCount = scores.filter(s => s >= 60).length;
        const passRate = ((passCount / total) * 100).toFixed(1);

        let statWhere = "WHERE ad.is_correct IS NOT NULL";
        const statParams = [];
        if (exam_id) {
            statWhere += " AND er.exam_id = ?";
            statParams.push(parseInt(exam_id));
        }
        if (req.user.role === 2) {
            statWhere += " AND e.created_by = ?";
            statParams.push(req.user.id);
        }

        const statSql = `
            SELECT
                ad.question_id,
                q.stem,
                q.question_type,
                COUNT(*) as total,
                SUM(CASE WHEN ad.is_correct = 1 THEN 1 ELSE 0 END) as correct
            FROM answer_detail ad
            LEFT JOIN exam_record er ON ad.record_id = er.record_id
            LEFT JOIN exam e ON er.exam_id = e.exam_id
            LEFT JOIN question q ON ad.question_id = q.question_id
            ${statWhere}
            GROUP BY ad.question_id, q.stem, q.question_type
        `;

        db.query(statSql, statParams, (err, questionStats) => {
            if (err) return res.status(500).json({ error: err.message });

            const stats = questionStats.map(q => ({
                questionId: q.question_id,
                stem: q.stem,
                questionType: q.question_type,
                correctRate: q.total > 0 ? ((q.correct / q.total) * 100).toFixed(1) : 0
            }));

            res.json({ average, passRate, total, questionStats: stats });
        });
    });
});

// 获取成绩详情
router.get('/detail/:recordId', (req, res) => {
    const recordId = req.params.recordId;
    const db = require('../config/database');

    db.query("SELECT er.*, e.exam_name, e.created_by, p.paper_name FROM exam_record er LEFT JOIN exam e ON er.exam_id = e.exam_id LEFT JOIN paper p ON e.paper_id = p.paper_id WHERE er.record_id = ?", [recordId], (err, records) => {
        if (err) return res.status(500).json({ error: err.message });
        if (records.length === 0) return res.status(404).json({ error: '记录不存在' });

        const record = records[0];

        if (record.user_id !== req.user.id) {
            if (req.user.role === 3) {
                return res.status(403).json({ error: '权限不足' });
            }
            // 教师取消 created_by 限制，可以查看所有记录详情
        }

        db.query("SELECT real_name FROM user WHERE user_id = ?", [record.user_id], (err, users) => {
            const studentName = users[0]?.real_name || '未知';

            db.query("SELECT ad.*, q.stem, q.correct_answer, q.question_type, q.default_score FROM answer_detail ad LEFT JOIN question q ON ad.question_id = q.question_id WHERE ad.record_id = ?", [recordId], (err, details) => {
                if (err) return res.status(500).json({ error: err.message });

                res.json({
                    record_id: record.record_id,
                    exam_name: record.exam_name,
                    paper_name: record.paper_name,
                    student_name: studentName,
                    total_score: record.total_score,
                    submit_time: record.submit_time,
                    details: details
                });
            });
        });
    });
});

// 教师提交阅卷结果
router.post('/grading/:recordId', checkRole(1, 2), (req, res) => {
    const recordId = req.params.recordId;
    const { scores } = req.body;
    const db = require('../config/database');
    
    db.query("SELECT er.*, e.paper_id FROM exam_record er LEFT JOIN exam e ON er.exam_id = e.exam_id WHERE er.record_id = ?", [recordId], (err, records) => {
        if (err) return res.status(500).json({ error: err.message });
        if (records.length === 0) return res.status(404).json({ error: '记录不存在' });
        
        // 教师可以批改所有考试记录
        const record = records[0];
        updateScores();
        
        function updateScores() {
            let updatedCount = 0;
            
            if (!scores || Object.keys(scores).length === 0) {
                // 没有手动评分，直接完成
                return finishGrading();
            }
            
            for (const [questionId, earnedScore] of Object.entries(scores)) {
                db.query("UPDATE answer_detail SET earned_score = ?, is_correct = CASE WHEN ? > 0 THEN 1 ELSE 0 END WHERE record_id = ? AND question_id = ?",
                    [earnedScore, earnedScore, recordId, questionId], (err) => {
                        updatedCount++;
                        
                        if (updatedCount === Object.keys(scores).length) {
                            finishGrading();
                        }
                    });
            }
        }
        
        function finishGrading() {
            db.query("SELECT SUM(earned_score) as total FROM answer_detail WHERE record_id = ?", [recordId], (err, result) => {
                const finalScore = (result[0].total || 0);
                
                db.query("UPDATE exam_record SET total_score = ?, status = 3 WHERE record_id = ?", [finalScore, recordId], (err) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: '阅卷完成', score: finalScore });
                });
            });
        }
    });
});

module.exports = router;