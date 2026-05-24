// 系统统计路由 — 仪表盘聚合数据
const db = require('../config/database');

// 获取系统统计信息
exports.getStats = (req, res) => {
    db.query(`
        SELECT 
            (SELECT COUNT(*) FROM user) as totalUsers,
            (SELECT COUNT(*) FROM question) as totalQuestions,
            (SELECT COUNT(*) FROM paper) as totalPapers,
            (SELECT COUNT(*) FROM exam) as totalExams
    `, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        
        const stats = results[0];
        res.json(stats);
    });
};