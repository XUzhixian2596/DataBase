# 在线考试系统 — 代码定位表

启动: `cd backend && npm start`(:3000)。前端: `exam-system/index.html`(file://直接开)

---

## API 路由 → 文件映射

```
/auth/*        → routes/auth.js
/questions/*   → routes/questions.js
/papers/*      → routes/papers.js
/exams/*       → routes/exams/index.js → submit/manage/student 三文件
/scores/*      → routes/scores.js
/users/*       → routes/users.js
/stats         → server.js (直接调 stats.js::getStats)
/admin/*       → [已删除, 由触发器替代]
```

---

## 功能 → 代码位置

### 认证与权限
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| JWT 签发 | routes/auth.js:53-60 | secret 在 2 处硬编码 |
| JWT 认证中间件 | middleware/auth.js:10-30 | Bearer 提取 → jwt.verify |
| 角色检查 | middleware/auth.js:33-42 | checkRole(...roles) → 403 |
| 登录 | routes/auth.js:30-68 | 查 account+role → bcrypt |
| 注册 | routes/auth.js:8-29 | 查重 → bcrypt → INSERT(无 user_id) |
| 禁止注册 admin | routes/auth.js:18 | role==='admin' → 403 |

### 题库
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 题目列表+筛选+分页 | routes/questions.js:10-55 | 动态 WHERE, 先 COUNT 再 SELECT, options JSON parse |
| 创建题目 | routes/questions.js:68-82 | INSERT, created_by=uid |
| 编辑题目 | routes/questions.js:98-135 | 动态 SET 只更新传的字段 |
| 删除题目 | routes/questions.js:138-153 | 权限检查 → DELETE |
| 单题查询 | routes/questions.js:62-67 | teacher 只能看自己的 |
| 科目列表 | routes/questions.js:58-61 | **全员可读**, 无角色限制 |
| 科目增/改/删 | routes/questions.js:142-165 | POST 捕 ER_DUP_ENTRY→400 |

### 试卷
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 试卷列表 | routes/papers.js:10-24 | admin看全部, teacher看自己的 |
| 试卷详情 | routes/papers.js:26-62 | teacher过滤他人题目 |
| 创建试卷 | routes/papers.js:64-155 | 验证题目归属科目+数量1-200; 出错回滚 |
| 删除试卷 | routes/papers.js:157-174 | 先删 paper_question 再删 paper |
| 禁用/启用 | routes/papers.js:176-182 | PUT status, 仅 admin |

### 考试安排
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 考试列表 | routes/exams/exam.manage.js:8-22 | 前置 autoUpdateExamStates |
| 创建考试 | routes/exams/exam.manage.js:24-63 | 时间校验+冲突检测+教师只能用自己试卷 |
| 删除考试 | routes/exams/exam.manage.js:65-97 | 有考生需 admin + ?force=true |
| 修改考试 | routes/exams/exam.manage.js:99-112 | 仅未开始可改 |
| 终止考试 | routes/exams/exam.manage.js:114-129 | status=3 + 强制交卷 |

### 学生考试
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 可用考试列表 | routes/exams/exam.student.js:8-24 | 时间窗口+排除已参加 |
| 开始考试 | routes/exams/exam.student.js:42-62 | 时间校验+UK防重考 |
| 学生历史记录 | routes/exams/exam.student.js:26-40 | ORDER BY start_time DESC |
| 所有考试记录 | routes/exams/exam.student.js:64-82 | 仪表盘用, teacher的 WHERE 1=1 无实际过滤 |

### 提交/阅卷 (核心)
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 路由顺序 | routes/exams/index.js:8-12 | submit必须在manage前 |
| 提交答卷 | routes/exams/exam.submit.js:11-106 | 事务+行锁+自动评分+超时强制交卷 |
| 自动评分规则 | routes/exams/exam.submit.js:65-81 | type=4填空→is_correct=NULL待批; 其他调 isAnswerCorrect |
| 答案比对函数 | routes/exams/exam.utils.js:20-30 | 客观题排序后对比; 填空Levenshtein已禁用 |
| 手动阅卷 | routes/exams/exam.submit.js:108-148 | scores更新→重算SUM→status=3 |
| 状态自动维护 | routes/exams/exam.utils.js:33-51 | 3阶段: 未→进→结; 超时强制交卷 |

### 成绩
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 成绩统计 | routes/scores.js:9-74 | 均分/及格率/正确率; teacher限于自己的考试 |
| 成绩详情 | routes/scores.js:76-108 | 逐题明细; 学生只能看自己的 |
| 阅卷(重复) | routes/scores.js:110-155 | 与 exam.submit grading 功能重复 |

### 用户管理
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 用户列表 | routes/users.js:8-24 | **全员可读**, 无角色限制 |
| 个人信息 | routes/users.js:26-48 | GET/PUT profile; 传password则bcrypt加密 |
| 管理员增/改/删 | routes/users.js:50-108 | DELETE不能删自己 |

### 系统统计
| 功能 | 文件:行 | 关键点 |
|------|---------|--------|
| 概览统计 | routes/stats.js:3-13 | 4个COUNT(*)子查询 |
| 仪表盘渲染 | exam-system/js/dashboard.js:3-38 | GET /stats + GET /exams/all |

---

## 数据库

| 表 | 建表语句位置 | 种子数据位置 |
|----|------------|------------|
| 全部 8 表 | config/database.js:28-139 | config/database.js:204-247(seedDefaultData) |
| 2 视图 | config/database.js:143-160 | — |
| 7 触发器 | (MySQL 手动创建) | — |

---

## 前端关键文件

| 文件 | 职责 |
|------|------|
| core.js | App 全局对象, API_BASE, apiCall, 网络监听 |
| auth.js | 登录/注册/退出 |
| navigation.js | 页面切换 + 角色菜单 |
| exam-flow.js | 答题流程: 开始→倒计时→30s自动保存→断网localStorage→交卷 |
| exam-render.js | 题目渲染(type=1/2/3/4) + 选项 + 导航 |
| question.js | 题库CRUD(214行) |
| paper-create.js | 创建试卷(~400行) |
| exam.js | 考试安排CRUD |
| settings.js | 系统设置(数据库维护UI已移除) |

---


