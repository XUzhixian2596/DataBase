// 考试路由聚合入口 — submit/manage/student 子路由挂载
const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../../middleware/auth');

// 所有考试路由都需要 JWT 认证
router.use(authMiddleware);

// 挂载顺序说明：
// submit 必须在 manage 之前 — 两者都有 PUT /:param
// submit 检查 req.body.answers，不存在时 next() 透传给 manage 的 PUT /:id 处理修改请求
router.use(require('./exam.submit'));
router.use(require('./exam.manage'));
router.use(require('./exam.student'));

module.exports = router;