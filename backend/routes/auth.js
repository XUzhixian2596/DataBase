const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const JWT_SECRET = 'exam_system_secret_key';

// 用户注册
router.post('/register', (req, res) => {
    const { account, password, real_name, gender, class_dept, role } = req.body;
    const db = require('../config/database');

    if (!account || !password || !real_name) {
        return res.status(400).json({ error: '请填写完整信息' });
    }

    const roleMap = { 'student': 3, 'teacher': 2, 'admin': 1 };
    let userRole = role ? (roleMap[role] || 3) : 3;

    if (role === 'admin') {
        return res.status(403).json({ error: '不能注册管理员账号' });
    }

    db.query("SELECT user_id FROM user WHERE account = ?", [account], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length > 0) {
            return res.status(400).json({ error: '账号已存在' });
        }

        const hashedPassword = bcrypt.hashSync(password, 10);
        db.getNextUserId((err, idResult) => {
            if (err) return res.status(500).json({ error: err.message });
            const nextId = idResult[0].next_id;
            db.query(
                "INSERT INTO user (user_id, account, password, real_name, gender, class_dept, role) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [nextId, account, hashedPassword, real_name, gender || null, class_dept || null, userRole],
                (err, result) => {
                    if (err) return res.status(500).json({ error: err.message });
                    res.json({ message: '注册成功', user_id: result.insertId });
                }
            );
        });
    });
});

router.post('/login', (req, res) => {
    const { username, password, role } = req.body;
    const db = require('../config/database');

    const roleMap = { 'admin': 1, 'teacher': 2, 'student': 3 };
    const roleId = roleMap[role];

    db.query("SELECT * FROM user WHERE account = ? AND role = ?", [username, roleId], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });

        if (results.length === 0) {
            return res.status(401).json({ error: '用户不存在' });
        }

        const user = results[0];
        const validPassword = bcrypt.compareSync(password, user.password);

        if (!validPassword) {
            return res.status(401).json({ error: '密码错误' });
        }

        const token = jwt.sign({ id: user.user_id, username: user.account, role: user.role }, JWT_SECRET, { expiresIn: '24h' });

        const roleMapReverse = { 1: 'admin', 2: 'teacher', 3: 'student' };

        res.json({
            token,
            user: {
                id: user.user_id,
                account: user.account,
                name: user.real_name,
                role: roleMapReverse[user.role],
                gender: user.gender,
                class_dept: user.class_dept
            }
        });
    });
});

module.exports = router;