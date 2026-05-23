const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

router.get('/', (req, res) => {
    const { role } = req.query;
    let sql = "SELECT user_id, account, real_name, gender, class_dept, role FROM user";
    const params = [];
    
    if (role) {
        const roleMap = { 'admin': 1, 'teacher': 2, 'student': 3 };
        sql += " WHERE role = ?";
        params.push(roleMap[role]);
    }
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        
        results.forEach(u => {
            const roleMapReverse = { 1: 'admin', 2: 'teacher', 3: 'student' };
            u.role = roleMapReverse[u.role];
        });
        
        res.json(results);
    });
});

router.get('/profile', (req, res) => {
    db.query("SELECT user_id, account, real_name, gender, class_dept, role FROM user WHERE user_id = ?", [req.user.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '用户不存在' });
        
        const user = results[0];
        const roleMapReverse = { 1: 'admin', 2: 'teacher', 3: 'student' };
        user.role = roleMapReverse[user.role];
        res.json(user);
    });
});

router.put('/profile', (req, res) => {
    const { real_name, gender, class_dept, password } = req.body;
    
    if (password) {
        const hashedPassword = bcrypt.hashSync(password, 10);
        db.query("UPDATE user SET real_name = ?, gender = ?, class_dept = ?, password = ? WHERE user_id = ?",
            [real_name, gender, class_dept, hashedPassword, req.user.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '更新成功' });
            });
    } else {
        db.query("UPDATE user SET real_name = ?, gender = ?, class_dept = ? WHERE user_id = ?",
            [real_name, gender, class_dept, req.user.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '更新成功' });
            });
    }
});

// 管理员：添加用户
router.post('/', checkRole(1), (req, res) => {
    const { account, password, real_name, gender, class_dept, role } = req.body;
    const hashedPassword = bcrypt.hashSync(password, 10);
    const roleMap = { 'admin': 1, 'teacher': 2, 'student': 3 };
    
    db.getNextUserId((err, idResult) => {
        if (err) return res.status(500).json({ error: err.message });
        const nextId = idResult[0].next_id;
        db.query(
            "INSERT INTO user (user_id, account, password, real_name, gender, class_dept, role) VALUES (?, ?, ?, ?, ?, ?, ?)",
            [nextId, account, hashedPassword, real_name, gender, class_dept || null, roleMap[role]],
            (err, result) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ id: result.insertId, message: '添加成功' });
            }
        );
    });
});

// 管理员：修改用户
router.put('/:id', checkRole(1), (req, res) => {
    const { real_name, gender, class_dept, role } = req.body;
    const roleMap = { 'admin': 1, 'teacher': 2, 'student': 3 };
    
    db.query(
        "UPDATE user SET real_name = ?, gender = ?, class_dept = ?, role = ? WHERE user_id = ?",
        [real_name, gender, class_dept, roleMap[role], req.params.id],
        (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ message: '修改成功' });
        }
    );
});

// 管理员：删除用户
router.delete('/:id', checkRole(1), (req, res) => {
    if (parseInt(req.params.id) === req.user.id) {
        return res.status(400).json({ error: '不能删除自己' });
    }
    
    db.query("DELETE FROM user WHERE user_id = ?", [req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '删除成功' });
    });
});

// 管理员：重置密码
router.post('/reset-password/:id', checkRole(1), (req, res) => {
    const { newPassword } = req.body;
    const hashedPassword = bcrypt.hashSync(newPassword, 10);
    
    db.query("UPDATE user SET password = ? WHERE user_id = ?", [hashedPassword, req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '密码重置成功' });
    });
});

module.exports = router;