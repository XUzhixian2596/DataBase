# 在线考试系统 (Online Exam System)

一个基于 Node.js + MySQL 的全栈在线考试管理系统，支持多角色权限管理、题库管理、自动组卷、在线答题、自动阅卷与成绩统计分析。

---

## 功能特性

### 📚 题库管理
- 题目增删改查，支持**单选、多选、判断、填空**四种题型
- 选项以 JSON 格式存储，适配不定项选项
- 按科目、题型、难度**多条件筛选** + **服务端分页**
- 科目独立管理（仅管理员可增删改）

### 📄 试卷管理
- **手动组卷**：从题库选题，每题可设独立分值
- 校验题目归属科目、数量限制（1-200 题）
- 试卷启用/禁用控制
- 教师只能操作自己创建的试卷

### 👥 多角色权限管理
| 角色 | 权限 |
|------|------|
| 管理员(1) | 全部权限：用户管理、科目管理、阅卷、系统设置 |
| 教师(2) | 创建/管理自己的题目、试卷、考试；阅卷 |
| 学生(3) | 参加考试、查看个人成绩、修改个人资料 |

### 🖥 在线考试
- **服务端时间校验**：拒绝超时考试，超时强制自动交卷
- **自动计时**：前端倒计时，归零自动提交
- **断网重连**：离线缓存到 `localStorage`，恢复网络后自动同步
- **自动保存**：每 30 秒自动保存答题进度

### ✅ 自动阅卷
- 客观题（单选/多选/判断）自动比对答案判分
- 主观题（填空）标记**待批**（`is_correct=NULL`），教师手动阅卷
- 主观题阅卷采用 Levenshtein 算法辅助（已禁用，改为纯标记）

### 📊 成绩管理
- 平均分、及格率、参考人数统计
- 每题正确率分析
- 答题明细查询（每题答案、得分、正确性）

### 🛡 异常处理
- **重复考试控制**：数据库唯一索引 + 业务层双重校验
- **事务保护**：提交答卷使用 MySQL 事务，异常自动回滚
- **考试状态自动维护**：基于墙钟时间自动更新进行中/已结束状态

---

## 技术栈

| 层 | 技术 |
|------|------|
| 后端 | Node.js + Express |
| 数据库 | MySQL 8+ (InnoDB) |
| 认证 | JWT (JSON Web Token) + bcrypt 密码加密 |
| 前端 | 原生 JavaScript + HTML5 + CSS3 |
| 通信 | RESTful API (JSON) |

---

## 快速开始

### 前置要求

- Node.js ≥ 18
- MySQL ≥ 8.0
- npm

### 1. 克隆项目

```bash
git clone <repo-url>
cd exam-system
```

### 2. 配置数据库

MySQL 连接配置位于 `backend/config/database.js`，默认：

```javascript
{
  host: 'localhost',
  user: 'root',
  password: 'xxzzxx233',
  database: 'exam_system',
  port: 3306
}
```

**首次启动时系统自动**：
- 创建 `exam_system` 数据库（需手动创建）
- 自动建表（8 张表 + 2 个视图）
- 填充种子数据：4 个科目 + 3 个测试用户 + 5 道示例题目

### 3. 安装依赖

```bash
cd backend
npm install
```

### 4. 启动后端

```bash
cd backend
npm start
```

服务器运行在 `http://localhost:3000`

### 5. 打开前端

直接用浏览器打开前端文件（无需 HTTP 服务器）：

```
exam-system/layout.html
```

或通过文件管理器打开：

```
file:///<项目路径>/exam-system/layout.html
```

### 默认测试账号

| 角色 | 账号 | 密码 |
|------|------|------|
| 管理员 | admin | admin123 |
| 教师 | teacher1 | teacher123 |
| 学生 | student1 | student123 |

---

## 项目结构

```
exam-system/
├── backend/                          # Node.js 后端
│   ├── config/
│   │   └── database.js               # 数据库配置 + 自动建表
│   ├── routes/
│   │   ├── auth.js                   # 登录/注册
│   │   ├── questions.js              # 题库管理
│   │   ├── papers.js                 # 试卷管理
│   │   ├── exams.js                  # 考试安排/在线答题
│   │   ├── scores.js                 # 成绩统计/阅卷
│   │   ├── users.js                  # 用户管理
│   │   └── stats.js                  # 系统统计
│   ├── middleware/
│   │   └── auth.js                   # JWT 认证中间件
│   ├── server.js                     # Express 入口
│   └── package.json
│
└── exam-system/                      # 前端静态文件
    ├── index.html                    # 登录页
    ├── layout.html                   # SPA 主页面
    ├── css/
    │   └── style.css                 # 样式
    └── js/
        └── app.js                    # 前端逻辑
```

---

## 数据库表结构

| 表 | 说明 |
|------|------|
| `subject` | 科目（subject_id, subject_name） |
| `user` | 用户（account, password, role, real_name, class_dept） |
| `question` | 题目（stem, question_type, options JSON, correct_answer, difficulty） |
| `paper` | 试卷（paper_name, duration_min, total_score, status） |
| `paper_question` | 试卷-题目关联（actual_score, sort_order） |
| `exam` | 考试安排（start_time, end_time, status 自动维护） |
| `exam_record` | 考试记录（start_time, submit_time, total_score, status） |
| `answer_detail` | 答题明细（user_answer, is_correct, earned_score） |

---

## API 概览

| 路由 | 鉴权 | 说明 |
|------|------|------|
| `POST /api/auth/login` | 无 | 登录 |
| `POST /api/auth/register` | 无 | 注册 |
| `GET /api/questions` | JWT | 题目列表（分页+筛选） |
| `POST /api/questions` | admin/teacher | 创建题目 |
| `GET/POST /api/papers` | JWT | 试卷列表/创建 |
| `GET/POST /api/exams` | JWT | 考试安排 |
| `POST /api/exams/start` | JWT | 开始考试 |
| `PUT /api/exams/:recordId` | JWT | 提交/保存答案 |
| `POST /api/exams/:recordId/grading` | admin/teacher | 阅卷 |
| `GET /api/scores/stats` | JWT | 成绩统计 |
| `GET /api/scores/detail/:recordId` | JWT | 成绩详情 |
| `GET/POST/PUT/DELETE /api/users` | admin | 用户管理 |

完整 API 文档见 [AGENTS.md](./AGENTS.md) — API 端点梳理章节。

---

## 开发说明

### 自动重置 ID

服务器启动时自动重置所有表主键为连续值，避免因删除数据导致主键空洞。

### 考试状态自动维护

系统通过 `autoUpdateExamStates()` 函数在每次 API 调用前检查：
- `start_time ≤ NOW < end_time` → `exam.status = 2`（进行中）
- `NOW ≥ end_time` → `exam.status = 3`（已结束）
- 超时未交卷的 `exam_record` → 自动设为已交卷（status=2）

### 在线答题时序

```
创建考试 → 设置时间窗口 → 学生 POST /start → 前端倒计时答题
    ↓                                                    ↓
每30秒自动保存 (PUT status=1)             手动交卷或超时强制交卷 (PUT status=2)
    ↓                                                    ↓
教师阅卷 → exam_record.status = 3（已阅卷）
```

---

## 注意事项

- **前端无 HTTP 服务器**：直接用浏览器打开 HTML 文件，无需 `npm run serve`
- **双 JWT_SECRET**：`routes/auth.js` 和 `middleware/auth.js` 各有一份密钥，修改需同步
- **`/api/admin/reset-ids` 无鉴权**：任何人都可调用此端点重排所有表主键 — 安全漏洞
- **`user` 表无 `status` 列**：设计如此，无禁用用户功能
- **填空题(type=4)不自动判分**：标记待批，教师手动阅卷

---

## License

MIT
