const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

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
                    try { r.options = JSON.parse(r.options); } catch(e) {}
                }
            });

            res.json({ questions: results, total, page: p, page_size: ps });
        });
    });
});

router.get('/subjects', (req, res) => {
    const { page, page_size } = req.query;
    db.query("SELECT * FROM subject ORDER BY subject_id", (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

router.get('/:id', (req, res) => {
    db.query("SELECT q.*, s.subject_name FROM question q LEFT JOIN subject s ON q.subject_id = s.subject_id WHERE question_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        
        if (results.length === 0) return res.status(404).json({ error: '题目不存在' });
        
        // 检查权限
        if (req.user.role === 2 && results[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }
        
        if (results[0] && results[0].options && typeof results[0].options === 'string') {
            try { results[0].options = JSON.parse(results[0].options); } catch(e) {}
        }
        res.json(results[0]);
    });
});

router.post('/', checkRole(1, 2), (req, res) => {
    const { subject_id, stem, question_type, options, correct_answer, default_score, difficulty } = req.body;
    const optionsJson = typeof options === 'string' ? options : JSON.stringify(options);

    db.query(
        "INSERT INTO question (subject_id, stem, question_type, options, correct_answer, default_score, difficulty, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [subject_id, stem, question_type, optionsJson, correct_answer, default_score || 2, difficulty || 2, req.user.id],
        (err, result) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ id: result.insertId, message: '添加成功' });
        }
    );
});

router.put('/:id', checkRole(1, 2), (req, res) => {
    const { subject_id, stem, question_type, options, correct_answer, default_score, difficulty } = req.body;
    
    // 检查权限
    db.query("SELECT created_by FROM question WHERE question_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '题目不存在' });
        
        // 管理员可修改所有，教师只能修改自己创建的
        if (req.user.role === 2 && results[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }
        
        const optionsJson = typeof options === 'string' ? options : JSON.stringify(options);

        db.query(
            "UPDATE question SET subject_id=?, stem=?, question_type=?, options=?, correct_answer=?, default_score=?, difficulty=? WHERE question_id=?",
            [subject_id, stem, question_type, optionsJson, correct_answer, default_score, difficulty, req.params.id],
            (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '更新成功' });
            }
        );
    });
});

// 管理员可删除所有题目，教师只能删除自己创建的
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

// 科目管理：管理员可增删改，教师只能查看
router.post('/subjects', checkRole(1), (req, res) => {
    const { subject_name } = req.body;
    
    db.query("INSERT INTO subject (subject_name) VALUES (?)", [subject_name], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ id: result.insertId, message: '添加成功' });
    });
});

router.put('/subjects/:id', checkRole(1), (req, res) => {
    const { subject_name } = req.body;
    
    db.query("UPDATE subject SET subject_name = ? WHERE subject_id = ?", [subject_name, req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '更新成功' });
    });
});

router.delete('/subjects/:id', checkRole(1), (req, res) => {
    db.query("DELETE FROM subject WHERE subject_id = ?", [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '删除成功' });
    });
});

module.exports = router;