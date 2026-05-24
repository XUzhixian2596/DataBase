// 学生考试路由 — 可用考试/历史记录/开始考试
const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { autoUpdateExamStates } = require('./exam.utils');

// ========== 学生可参加的考试 ==========
router.get('/available/:userId', (req, res) => {
    const userId = parseInt(req.params.userId);
    if (userId !== req.user.id && req.user.role !== 1) return res.status(403).json({ error: '权限不足' });

    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        db.query(`
            SELECT e.*, p.paper_name, p.duration_min, p.total_score
            FROM exam e LEFT JOIN paper p ON e.paper_id = p.paper_id
            WHERE e.status IN (1,2) AND e.start_time <= NOW() AND e.end_time >= NOW()
            AND e.exam_id NOT IN (SELECT exam_id FROM exam_record WHERE user_id = ? AND status != 1)
        `, [userId], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// ========== 学生历史记录 ==========
router.get('/student/:userId', (req, res) => {
    const userId = parseInt(req.params.userId);
    if (userId !== req.user.id && req.user.role !== 1) return res.status(403).json({ error: '权限不足' });

    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        db.query(`
            SELECT er.*, e.exam_name, e.start_time, e.end_time, e.status as exam_status,
                   p.paper_name, p.duration_min, p.total_score
            FROM exam_record er
            LEFT JOIN exam e ON er.exam_id = e.exam_id
            LEFT JOIN paper p ON e.paper_id = p.paper_id
            WHERE er.user_id = ? ORDER BY er.start_time DESC
        `, [userId], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// ========== 开始考试 ==========
router.post('/start', (req, res) => {
    const { exam_id } = req.body;
    const userId = req.user.id;

    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);

        db.query("SELECT e.* FROM exam e WHERE e.exam_id = ?", [exam_id], (err, exams) => {
            if (err) return res.status(500).json({ error: err.message });
            if (exams.length === 0) return res.status(404).json({ error: '考试不存在' });

            const exam = exams[0];
            const now = new Date();
            const startTime = new Date(exam.start_time);
            const endTime = new Date(exam.end_time);

            if (now < startTime) return res.status(400).json({ error: '考试尚未开始' });
            if (now > endTime) return res.status(400).json({ error: '考试已结束' });

            db.query("SELECT exam_id FROM exam_record WHERE exam_id = ? AND user_id = ?", [exam_id, userId], (err, results) => {
                if (err) return res.status(500).json({ error: err.message });
                if (results.length > 0) return res.status(400).json({ error: '已参加过此考试' });

                db.query("INSERT INTO exam_record (exam_id, user_id, status) VALUES (?, ?, 1)", [exam_id, userId], (err, result) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ record_id: result.insertId, message: '考试开始' });
                });
            });
        });
    });
});

// ========== 所有考试记录 ==========
router.get('/all', (req, res) => {
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        let sql = `
            SELECT er.*, e.exam_name, p.paper_name, u.real_name as student_name, u.class_dept
            FROM exam_record er
            LEFT JOIN exam e ON er.exam_id = e.exam_id
            LEFT JOIN paper p ON e.paper_id = p.paper_id
            LEFT JOIN user u ON er.user_id = u.user_id
        `;
        if (req.user.role === 2) sql += " WHERE 1=1";
        sql += " ORDER BY er.start_time DESC";
        db.query(sql, (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

module.exports = router;