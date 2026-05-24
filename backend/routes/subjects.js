// 科目路由 — 科目增删改查（仅管理员可写）
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

// 获取全部科目列表（全员可读）
router.get('/', (req, res) => {
    db.query("SELECT * FROM subject ORDER BY subject_id", (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

// 新增科目（仅管理员）
router.post('/', checkRole(1), (req, res) => {
    const { subject_name } = req.body;
    if (!subject_name) return res.status(400).json({ error: '科目名称不能为空' });

    db.query("INSERT INTO subject (subject_name) VALUES (?)", [subject_name], (err, result) => {
        if (err) {
            if (err.code === 'ER_DUP_ENTRY') return res.status(400).json({ error: '科目名称已存在' });
            return res.status(500).json({ error: err.message });
        }
        res.json({ id: result.insertId, message: '添加成功' });
    });
});

// 修改科目（仅管理员）
router.put('/:id', checkRole(1), (req, res) => {
    const { subject_name } = req.body;

    db.query("UPDATE subject SET subject_name = ? WHERE subject_id = ?", [subject_name, req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '更新成功' });
    });
});

// 删除科目（仅管理员）
router.delete('/:id', checkRole(1), (req, res) => {
    db.query("DELETE FROM subject WHERE subject_id = ?", [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '删除成功' });
    });
});

module.exports = router;
