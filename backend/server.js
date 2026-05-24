// Express 服务入口 — 中间件/路由注册/数据库初始化
const express = require('express');
const cors = require('cors');
const app = express();
const db = require('./config/database');
const schema = require('./config/schema');
const seed = require('./config/seed');

// 路由
const authRoutes = require('./routes/auth');
const statsRoutes = require('./routes/stats');
const questionsRoutes = require('./routes/questions');
const subjectsRoutes = require('./routes/subjects');
const papersRoutes = require('./routes/papers');
const examsRoutes = require('./routes/exams');
const scoresRoutes = require('./routes/scores');
const usersRoutes = require('./routes/users');

// 中间件
app.use(cors());
app.use(express.json());

// 路由注册
app.use('/api/auth', authRoutes);
app.use('/api/questions', questionsRoutes);
app.use('/api/subjects', subjectsRoutes);
app.use('/api/papers', papersRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/scores', scoresRoutes);
app.use('/api/users', usersRoutes);

// Stats 路由（stats.js 使用函数导出而非 router）
app.get('/api/stats', (req, res) => {
    statsRoutes.getStats(req, res);
});

// 初始化数据库表结构，完成后自动播种种子数据
schema.initSchema(db, () => {
    seed.seedData(db);
});

// 启动
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
});
