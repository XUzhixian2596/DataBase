// 考试管理路由 — 创建/修改/删除/终止考试
const express = require('express');
const router = express.Router();
const db = require('../../config/database');
const { checkRole } = require('../../middleware/auth');
const { autoUpdateExamStates } = require('./exam.utils');

// ========== 查看所有考试安排 ==========
router.get('/', (req, res) => {
    autoUpdateExamStates((err) => {
        if (err) console.error('自动状态更新失败:', err.message);
        let sql = `SELECT e.*, p.paper_name, p.duration_min, p.total_score FROM exam e LEFT JOIN paper p ON e.paper_id = p.paper_id`;
        const params = [];
        if (req.user.role === 2) { sql += " WHERE e.created_by = ?"; params.push(req.user.id); }
        sql += " ORDER BY e.start_time DESC";
        db.query(sql, params, (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(results);
        });
    });
});

// ========== 创建考试 ==========
router.post('/', checkRole(1, 2), (req, res) => {
    const { paper_id, exam_name, start_time, end_time } = req.body;
    if (!paper_id || !exam_name || !start_time || !end_time) return res.status(400).json({ error: '请填写完整信息' });
    if (new Date(start_time) >= new Date(end_time)) return res.status(400).json({ error: '结束时间必须晚于开始时间' });
    const now = new Date();
    if (new Date(start_time) < new Date(now.getTime() - 300000)) return res.status(400).json({ error: '开始时间不能早于当前时间' });
    const duration = (new Date(end_time) - new Date(start_time)) / (1000 * 60);
    if (duration < 5) return res.status(400).json({ error: '考试时长不能少于5分钟' });
    if (duration > 480) return res.status(400).json({ error: '考试时长不能超过8小时' });

    db.query("SELECT p.created_by, p.status, p.duration_min, COUNT(pq.question_id) as q_count FROM paper p LEFT JOIN paper_question pq ON p.paper_id = pq.paper_id WHERE p.paper_id = ? GROUP BY p.paper_id", [paper_id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '试卷不存在' });
        const paper = results[0];
        if (req.user.role === 2 && paper.created_by !== req.user.id) return res.status(403).json({ error: '只能使用自己创建的试卷' });
        if (paper.status !== 1) return res.status(400).json({ error: '该试卷已被禁用' });
        if (!paper.q_count || paper.q_count === 0) return res.status(400).json({ error: '该试卷没有题目' });
        if (Math.abs(duration - (paper.duration_min || 60)) > 5) return res.status(400).json({ error: `考试时长应接近试卷时长（${paper.duration_min || 60}分钟）` });

        db.query("SELECT COUNT(*) as count FROM exam WHERE paper_id = ? AND ((start_time <= ? AND end_time >= ?) OR (start_time <= ? AND end_time >= ?) OR (start_time >= ? AND end_time <= ?))",
            [paper_id, start_time, start_time, end_time, end_time, start_time, end_time], (err, results) => {
            if (err) return res.status(500).json({ error: err.message });
            if (results[0].count > 0) return res.status(400).json({ error: '该试卷在此时间段内已安排考试' });
            db.query("INSERT INTO exam (paper_id, exam_name, start_time, end_time, status, created_by) VALUES (?, ?, ?, ?, 1, ?)",
                [paper_id, exam_name, start_time, end_time, req.user.id], (err, result) => {
                if (err) {
                    if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: '考试名称已存在' });
                    return res.status(500).json({ error: err.message });
                }
                res.json({ id: result.insertId, message: '考试安排创建成功' });
            });
        });
    });
});

// ========== 删除考试 ==========
router.delete('/:id', checkRole(1, 2), (req, res) => {
    const { force } = req.query;
    db.query("SELECT e.created_by, e.status, COUNT(er.record_id) as student_count FROM exam e LEFT JOIN exam_record er ON e.exam_id = er.exam_id WHERE e.exam_id = ? GROUP BY e.exam_id", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '考试不存在' });
        const exam = results[0];
        if (req.user.role === 2 && exam.created_by !== req.user.id) return res.status(403).json({ error: '权限不足' });
        if (exam.status !== 1 && req.user.role !== 1) return res.status(400).json({ error: `不能删除${({2:'进行中',3:'已结束'})[exam.status]}的考试，请联系管理员` });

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

// ========== 修改考试安排 ==========
router.put('/:id', checkRole(1, 2), (req, res) => {
    const { exam_name, paper_id, start_time, end_time } = req.body;
    db.query("SELECT created_by, status FROM exam WHERE exam_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '考试不存在' });
        const exam = results[0];
        if (req.user.role === 2 && exam.created_by !== req.user.id) return res.status(403).json({ error: '权限不足' });
        if (exam.status !== 1) return res.status(400).json({ error: '只能修改未开始的考试' });
        db.query("UPDATE exam SET exam_name = ?, paper_id = ?, start_time = ?, end_time = ? WHERE exam_id = ?",
            [exam_name, paper_id, start_time, end_time, req.params.id], (err) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: '考试名称已存在' });
                return res.status(500).json({ error: err.message });
            }
            res.json({ message: '更新成功' });
        });
    });
});

// ========== 终止考试（管理员） ==========
router.put('/:id/terminate', checkRole(1), (req, res) => {
    const examId = req.params.id;
    db.query("UPDATE exam SET status = 3 WHERE exam_id = ?", [examId], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        db.query(`
            UPDATE exam_record er
            JOIN exam e ON er.exam_id = e.exam_id
            JOIN paper p ON e.paper_id = p.paper_id
            SET er.status = 2, er.submit_time = NOW(),
                er.total_score = COALESCE((SELECT SUM(ad.earned_score) FROM answer_detail ad WHERE ad.record_id = er.record_id), 0)
            WHERE er.exam_id = ? AND er.status = 1
        `, [examId], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: '考试已终止，未交卷考生已强制交卷' });
        });
    });
});

module.exports = router;