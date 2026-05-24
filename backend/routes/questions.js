// 题目路由 — 题库 CRUD（分页/筛选/权限控制）
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

// 题目列表（分页 + 筛选）
router.get('/', (req, res) => {
    const { subject_id, question_type, difficulty, created_by, page, page_size } = req.query;
    let baseFrom = "FROM question q LEFT JOIN subject s ON q.subject_id = s.subject_id LEFT JOIN user u ON q.created_by = u.user_id WHERE 1=1";
    const params = [];

    if (subject_id) {
        baseFrom += " AND q.subject_id = ?";
        params.push(subject_id);
    }
    if (question_type) {
        baseFrom += " AND q.question_type = ?";
        params.push(question_type);
    }
    if (difficulty) {
        baseFrom += " AND q.difficulty = ?";
        params.push(difficulty);
    }
    if (created_by && req.user.role === 1) {
        baseFrom += " AND q.created_by = ?";
        params.push(created_by);
    }

    // 先查总数
    db.query(`SELECT COUNT(*) as total ${baseFrom}`, params, (err, countResult) => {
        if (err) return res.status(500).json({ error: err.message });
        const total = countResult[0].total;

        // 再查分页数据
        let selectSql = `SELECT q.*, s.subject_name, u.real_name as creator_name ${baseFrom}`;
        const selectParams = [...params];
        const p = parseInt(page) || 1;
        const ps = parseInt(page_size) || 50;
        const offset = (p - 1) * ps;
        selectSql += " ORDER BY q.question_id DESC LIMIT ? OFFSET ?";
        selectParams.push(ps, offset);

        db.query(selectSql, selectParams, (err, results) => {
            if (err) return res.status(500).json({ error: err.message });

            results.forEach(r => {
                if (r.options && typeof r.options === 'string') {
                    try { r.options = JSON.parse(r.options); } catch (e) { /* ignore */ }
                }
            });

            res.json({ questions: results, total, page: p, page_size: ps });
        });
    });
});

// 单题查询
router.get('/:id', (req, res) => {
    db.query("SELECT q.*, s.subject_name FROM question q LEFT JOIN subject s ON q.subject_id = s.subject_id WHERE question_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });

        if (results.length === 0) return res.status(404).json({ error: '题目不存在' });

        // 教师只能查看自己的题目
        if (req.user.role === 2 && results[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }

        if (results[0] && results[0].options && typeof results[0].options === 'string') {
            try { results[0].options = JSON.parse(results[0].options); } catch (e) { /* ignore */ }
        }
        res.json(results[0]);
    });
});

// 新增题目
router.post('/', checkRole(1, 2), (req, res) => {
    const { subject_id, stem, question_type, options, correct_answer, default_score, difficulty } = req.body;
    const optionsJson = typeof options === 'string' ? options : JSON.stringify(options);

    db.query(
        "INSERT INTO question (subject_id, stem, question_type, options, correct_answer, default_score, difficulty, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [subject_id, stem, question_type, optionsJson, correct_answer, default_score || 2, difficulty || 2, req.user.id],
        (err, result) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: '题干已存在，请修改后重试' });
                return res.status(500).json({ error: err.message });
            }
            res.json({ id: result.insertId, message: '添加成功' });
        }
    );
});

// 编辑题目
router.put('/:id', checkRole(1, 2), (req, res) => {
    const fieldMap = {
        subject_id: req.body.subject_id,
        stem: req.body.stem,
        question_type: req.body.question_type,
        options: typeof req.body.options === 'string' ? req.body.options : (req.body.options ? JSON.stringify(req.body.options) : undefined),
        correct_answer: req.body.correct_answer,
        default_score: req.body.default_score,
        difficulty: req.body.difficulty
    };

    // 检查权限
    db.query("SELECT created_by FROM question WHERE question_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '题目不存在' });

        if (req.user.role === 2 && results[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }

        // 动态构建 SET
        const sets = [];
        const vals = [];
        for (const [col, val] of Object.entries(fieldMap)) {
            if (val !== undefined) {
                sets.push(`${col}=?`);
                vals.push(val);
            }
        }
        if (sets.length === 0) return res.status(400).json({ error: '没有可更新的字段' });
        vals.push(req.params.id);

        db.query(`UPDATE question SET ${sets.join(', ')} WHERE question_id=?`, vals, (err) => {
            if (err) {
                if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: '题干已存在，请修改后重试' });
                return res.status(500).json({ error: err.message });
            }
            res.json({ message: '更新成功' });
        });
    });
});

// 删除题目
router.delete('/:id', checkRole(1, 2), (req, res) => {
    db.query("SELECT created_by FROM question WHERE question_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '题目不存在' });

        if (req.user.role === 2 && results[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }

        db.query("DELETE FROM question WHERE question_id = ?", [req.params.id], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: '删除成功' });
        });
    });
});

module.exports = router;
