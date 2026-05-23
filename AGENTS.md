# 在线考试系统 — Agent 指南

## 启动命令

```bash
# 后端 (端口 3000)
cd /home/xzx/DataBase/backend && npm start

# 前端 — 直接用浏览器打开文件
# file:///home/xzx/DataBase/exam-system/layout.html
# NOT served by HTTP server
```

## 默认测试账号

| 角色 | 账号 | 密码 | role |
|------|------|------|------|
| 管理员 | admin | admin123 | 1 |
| 教师 | teacher1 | teacher123 | 2 |
| 学生 | student1 | student123 | 3 |

## 数据库结构

**8 张表**（自动建表 + 种子数据）：

| 表 | 主键 | 关键字段 | 说明 |
|------|------|------|------|
| `subject` | subject_id | subject_name | 科目 |
| `user` | user_id | account, password, role, real_name, class_dept | 用户（role: 1=admin/2=teacher/3=student，**无 status 列**）|
| `question` | question_id | subject_id, stem, question_type, options, correct_answer, default_score, difficulty | 题目（type: 1=单/2=多/3=判/4=填；options 为 JSON）|
| `paper` | paper_id | subject_id, paper_name, duration_min, total_score, status | 试卷（status: 1=启用, 0=禁用）|
| `paper_question` | (paper_id, question_id) | actual_score, sort_order | 试卷-题目关联 |
| `exam` | exam_id | paper_id, start_time, end_time, status | 考试安排（status 自动维护: 1→2→3）|
| `exam_record` | record_id | exam_id, user_id, start_time, submit_time, total_score, status | 考试记录（UNIQUE exam_id+user_id；超时自动交卷）|
| `answer_detail` | detail_id | record_id, question_id, user_answer, is_correct, earned_score | 答题明细（UNIQUE record_id+question_id；is_correct: **NULL=待批**/0=错/1=对）|

**2 个视图**:

| 视图 | 数据来源 | 用途 |
|------|----------|------|
| `exam_statistics` | er.status=3 的记录 | 平均分、及格率、参考人数 |
| `question_correct_rate` | is_correct IS NOT NULL 的题目 | 每题正确率（排除待批填空题）|

## 数据库注意事项

- **自动建表 + 种子数据**：首次启动 MySQL（`exam_system` 库，`root`/`xxzzxx233`）自动创表、建视图、填充 4 个科目 + 3 用户 + 5 题
- **自动重置ID**：服务器启动时自动重置所有表ID为连续值，先清空exam_record表避免外键约束
- **`/api/admin/reset-ids` 无鉴权**：任何人都可以调用此端点重排所有表的主键 — 安全漏洞
- **双 JWT_SECRET**：`routes/auth.js:6` 和 `middleware/auth.js:2` 各有一份硬编码密钥，需同步修改
- **`question_correct_rate` 视图**：`WHERE ad.is_correct IS NOT NULL` 会排除无答题记录的题目和填空题（type=4）
- **`exam_statistics` 视图**：仅统计 status=3(已阅卷) 的记录
- **`user` 表无 `status` 列**：设计如此，无禁用用户功能；`PUT /users/:id/status` 路由已删除
- **`exam.status` 自动更新**：系统通过 `autoUpdateExamStates()` 自动维护，无需手动设置
- **填空题(type=4)标记待批**：`is_correct=NULL`，不自动判分，需教师手动阅卷

## API 端点梳理

| 路由 | 方法 | 鉴权 | 说明 |
|-----|------|------|------|
| `/api/auth/login` | POST | 无 | 登录（需传 role 参数区分身份）|
| `/api/auth/register` | POST | 无 | 注册（不能注册 admin）|
| `/api/stats` | GET | **无** | 系统统计（无须 token）|
| `/api/admin/reset-ids` | POST | **无** | ⚠ 重置所有表主键，无鉴权 |
| `/api/questions` | GET | JWT | 题目列表（支持 subject_id/type/difficulty/page/page_size 筛选，服务端分页）|
| `/api/questions` | POST | JWT+role[1,2] | 创建题目 |
| `/api/questions/subjects` | GET | JWT | 科目列表 |
| `/api/questions/subjects` | POST/PUT/DELETE | JWT+role[1] | 科目管理（仅管理员）|
| `/api/papers` | GET/POST | JWT+role[1,2] | 试卷列表/创建（教师只看自己；管理员和教师均可创建）|
| `/api/papers/:id/status` | PUT | JWT+role[1] | 禁用/启用试卷 |
| `/api/exams` | GET/POST | JWT | 考试安排列表/创建（教师限制；获取前自动更新 exam.status）|
| `/api/exams/available/:userId` | GET | JWT | 学生可参加的考试（仅 status=1/2 且在时间窗口内的）|
| `/api/exams/student/:userId` | GET | JWT | 学生历史记录（返回前自动交卷超时记录）|
| `/api/exams/start` | POST | JWT | 开始考试（校验时间窗口，拒绝超时考试）|
| `/api/exams/:recordId` | PUT | JWT | **提交/保存答案**（带事务；自动评分；服务端超时校验强制交卷）|
| `/api/exams/:recordId/grading` | POST | JWT+role[1,2] | 手动阅卷 |
| `/api/exams/:id/terminate` | PUT | JWT+role[1] | 终止考试 |
| `/api/exams/all` | GET | JWT | 所有考试记录（返回前自动交卷超时记录）|
| `/api/scores/stats` | GET | JWT | 成绩统计（教师只看自己的）|
| `/api/scores/detail/:recordId` | GET | JWT | 成绩详情含答题明细 |
| `/api/users` | GET/POST/PUT/DELETE | JWT+role[1] | 用户列表/管理（仅admin；无可禁用用户功能）|

## 题库管理功能详解

### 数据模型

`question` 表结构：

| 字段 | 类型 | 说明 |
|------|------|------|
| `question_id` | INT PK | 题目编号，自增 |
| `subject_id` | INT FK | 所属科目，关联 `subject` 表 |
| `stem` | TEXT | 题干内容 |
| `question_type` | TINYINT | 题型：1=单选, 2=多选, 3=判断, 4=填空 |
| `options` | JSON | 选项，如 `{"A":"内容","B":"内容"}`；判断题固定 `{"A":"正确","B":"错误"}`；填空为 `null` |
| `correct_answer` | VARCHAR(500) | 正确答案：单选填 `A`，多选填 `A,C`，判断填 `T`/`F`，填空填文本 |
| `default_score` | INT (def=2) | 题目默认分值 |
| `difficulty` | TINYINT (def=2) | 难度：1=易, 2=中, 3=难 |
| `created_by` | INT FK | 出题教师ID |
| `created_at` | DATETIME | 创建时间 |

### API 接口

#### 多条件查询 + 分页（`GET /api/questions`）

**请求参数**（全部可选，Query String）：

| 参数 | 类型 | 说明 |
|------|------|------|
| `subject_id` | int | 按科目筛选 |
| `question_type` | int | 按题型筛选（1/2/3/4） |
| `difficulty` | int | 按难度筛选（1/2/3） |
| `page` | int | 页码，默认 1 |
| `page_size` | int | 每页条数，默认 50 |

**返回格式**：
```json
{
  "questions": [
    {
      "question_id": 1,
      "subject_id": 1,
      "subject_name": "JavaScript",
      "stem": "题干内容",
      "question_type": 1,
      "options": {"A": "选项A", "B": "选项B"},
      "correct_answer": "A",
      "default_score": 5,
      "difficulty": 2,
      "created_by": 2,
      "creator_name": "张老师"
    }
  ],
  "total": 335,
  "page": 1,
  "page_size": 50
}
```

**说明**：
- `options` 字段自动从 JSON 字符串解析为对象
- 数据按 `question_id DESC` 排序（新题在前）
- 教师查询无限制（可看到所有教师题目），仅在编辑/删除时有权限校验
- 管理员可通过 `created_by` 参数筛选指定出题人

#### 获取单题（`GET /api/questions/:id`）

- 教师只能查看自己创建的题目（否则 403）
- 管理员可查看所有题目
- `options` 字段自动解析为 JSON 对象

#### 创建题目（`POST /api/questions`）

**请求体**：
```json
{
  "subject_id": 1,
  "stem": "题干",
  "question_type": 1,
  "options": {"A": "选项A", "B": "选项B"},
  "correct_answer": "A",
  "default_score": 5,
  "difficulty": 2
}
```

**说明**：
- 仅管理员(1)和教师(2)可创建
- `options` 接收对象或 JSON 字符串，自动序列化存储
- `default_score` 默认 2，`difficulty` 默认 2（中等）
- `created_by` 自动设为当前用户 ID

#### 修改题目（`PUT /api/questions/:id`）

- 教师只能修改自己创建的题目
- 管理员可修改所有题目
- 请求体字段与创建一致

#### 删除题目（`DELETE /api/questions/:id`）

- 教师只能删除自己创建的题目
- 管理员可删除所有题目
- 被试卷引用的题目删除时，`paper_question` 关联记录自动级联删除（外键 `ON DELETE CASCADE`）

### 科目管理

| 路由 | 方法 | 角色 | 说明 |
|------|------|------|------|
| `/api/questions/subjects` | GET | JWT | 获取所有科目列表 |
| `/api/questions/subjects` | POST | admin | 添加科目 |
| `/api/questions/subjects/:id` | PUT | admin | 修改科目名称 |
| `/api/questions/subjects/:id` | DELETE | admin | 删除科目（被题目引用的科目无法删除，FK 约束报错）|

**注意**：删除科目时若该科目下还有题目，数据库外键约束会报错。需先删除或转移该科目下的所有题目。

### 前端实现概要

- **列表页**：`renderQuestionManage(page)` 发送 `GET /api/questions?page=N&page_size=50&subject_id=&question_type=&difficulty=`
- **筛选**：三个下拉框（科目/题型/难度）+ 查询按钮，每次查询重置到第 1 页
- **分页**：服务端分页，底部显示"显示 X-Y 条，共 N 条"和页码导航
- **题型显示**：1=单选题(蓝), 2=多选题(紫), 3=判断题(黄), 4=填空题(绿)
- **难度显示**：1=简单(绿), 2=中等(黄), 3=困难(红)
- **创建/编辑**：弹窗模态框 `showQuestionModal(question)`，`question=null` 时为创建模式
- **删除**：`deleteQuestion(id)` 先确认后调用 `DELETE /api/questions/:id`

## 试卷管理功能详解

### 数据模型

`paper` 表：

| 字段 | 类型 | 说明 |
|------|------|------|
| `paper_id` | INT PK | 试卷ID，自增 |
| `subject_id` | INT FK | 所属科目 |
| `paper_name` | VARCHAR(100) | 试卷名称，需唯一 |
| `duration_min` | INT | 考试时长（分钟） |
| `total_score` | INT | 试卷总分 |
| `generate_mode` | TINYINT (def=1) | 组卷方式：1=手动, 2=随机（目前仅实现手动） |
| `status` | TINYINT (def=1) | 0=禁用, 1=启用 |
| `created_by` | INT FK | 创建人ID |
| `created_at` | DATETIME | 创建时间 |

`paper_question` 关联表：

| 字段 | 类型 | 说明 |
|------|------|------|
| `paper_id` | INT PK | 试卷ID |
| `question_id` | INT PK | 题目ID |
| `actual_score` | INT | **该题在此试卷中的实际分值**，可覆盖 `question.default_score` |
| `sort_order` | INT (def=0) | 显示顺序，数值越小越靠前 |

### API 接口

#### 试卷列表（`GET /api/papers`）

- 管理员看到所有试卷，教师**只能看到自己创建**的试卷
- 返回含 `subject_name`、`creator_name`，**不含题目明细**

#### 试卷详情（`GET /api/papers/:id`）

- 返回试卷基本信息 + 题目数组 `questions` + 关联记录 `paper_questions`
- 每道题附带该卷实际分值 `actual_score` 和 `sort_order`
- 教师只能查看自己创建的试卷
- 教师查看时，只返回**自己创建**的题目（其他教师的题目被过滤掉）

#### 创建试卷（`POST /api/papers`）

**请求体**：
```json
{
  "subject_id": 1,
  "paper_name": "JavaScript期中测试",
  "duration_min": 60,
  "total_score": 100,
  "generate_mode": 1,
  "status": 1,
  "questions": [
    { "question_id": 1, "actual_score": 5 },
    { "question_id": 2, "actual_score": 10 }
  ]
}
```

**校验规则**：
- `subject_id` 必须存在
- `duration_min` ≥ 5 且 ≤ 480
- `questions` 至少 1 题，最多 200 题
- 所有题目必须存在且属于所选科目
- `questions` 中不传 `actual_score` 时使用 `question.default_score`（最低 2 分）
- `sort_order` 自动按数组下标 +1 赋值
- 可创建者：管理员(1) 和教师(2)

**注意**：创建试卷**没有事务保护**，如果 `paper_question` 插入中途出错，会尝试 `DELETE FROM paper` 回滚，但不保证完全一致。

#### 删除试卷（`DELETE /api/papers/:id`）

- 教师只能删除自己创建的试卷
- 管理员可删除任何试卷
- 级联删除 `paper_question` 关联记录
- **注意**：如果试卷已被考试安排引用，外键约束会阻止删除（需先删除相关考试）

#### 禁用/启用试卷（`PUT /api/papers/:id/status`）

- 仅管理员可操作
- `status=0` 禁用（不可用于新考试），`status=1` 启用

### 前端实现概要

- **列表页**：`renderPaperManage()` 获取列表，教师只看自己的
- **创建流程**：选择科目 → 填写试卷信息 → 从题库筛选题目（支持按科目/题型/难度搜索）→ 勾选题目并设置每题分值 → 提交
- **查看详情**：展示试卷基本信息 + 题目列表（每题显示题型、题干、分值）
- **删除**：先确认，管理员可强制删除

## 考生管理功能详解

### 数据模型

`user` 表：

| 字段 | 类型 | 说明 |
|------|------|------|
| `user_id` | INT PK | 用户ID，自增 |
| `account` | VARCHAR(30) UNIQUE | 学号/工号/账号 |
| `password` | VARCHAR(255) | 密码，**bcrypt** 加密存储 |
| `real_name` | VARCHAR(30) | 真实姓名 |
| `gender` | CHAR(1) | M=男, F=女（可空） |
| `class_dept` | VARCHAR(50) | 班级或部门 |
| `role` | TINYINT | 1=管理员, 2=教师, 3=学生 |
| `created_at` | DATETIME | 创建时间 |

### 角色权限矩阵

| 操作 | 管理员(1) | 教师(2) | 学生(3) |
|------|-----------|---------|---------|
| 查看用户列表 | ✅ 全部 | ❌ | ❌ |
| 添加用户 | ✅ | ❌ | ❌ |
| 修改用户 | ✅ | ❌ | ❌ |
| 删除用户 | ✅（不能删自己） | ❌ | ❌ |
| 重置密码 | ✅ | ❌ | ❌ |
| 修改个人资料 | ✅ | ✅ | ✅ |
| 创建题目 | ✅ | ✅ | ❌ |
| 创建试卷 | ✅ | ✅ | ❌ |
| 安排考试 | ✅ | ✅（限自己试卷） | ❌ |
| 参加考试 | ❌ | ❌ | ✅ |
| 阅卷 | ✅ | ✅（限自己考试） | ❌ |
| 查看成绩统计 | ✅ | ✅（限自己考试） | ✅（自己成绩） |

### API 接口

#### 用户列表（`GET /api/users`）

- 仅管理员可访问
- 可选 `?role=student|teacher|admin` 筛选
- 返回**不含密码**的用户信息
- `role` 字段返回字符串（`admin`/`teacher`/`student`）

#### 个人资料（`GET/PUT /api/users/profile`）

- 所有角色可查看和修改自己的资料
- 可修改字段：`real_name`, `gender`, `class_dept`, `password`
- 修改密码时直接更新 bcrypt 密文，**无需旧密码验证**

#### 管理员管理用户（`POST/PUT/DELETE /api/users/:id`）

- 添加用户使用 `db.getNextUserId()` 自动计算可用 ID
- 删除用户时不能删除自己
- 用户被删除后，其创建的题目 `created_by` 自动设为 NULL（`ON DELETE SET NULL`）

#### 重置密码（`POST /api/users/reset-password/:id`）

- 仅管理员可用
- 直接设置新密码（需传 `newPassword`）

### 前端实现概要

- **用户管理页**：`renderUserManage()` 表格展示所有用户（角色标签着色）
- **创建/编辑**：模态框，角色下拉可选（学生/教师/管理员）
- **删除**：确认对话框，不能删除自己

## 在线考试功能详解

### 核心流程

```
 创建考试 (exam)  →  学生看到可参加列表  →  POST /start 创建 exam_record(status=1)
                                              ↓
                                    ┌───────────────────┐
                                    │ 答题页面:          │
                                    │ • 前端倒计时       │
                                    │ • autoSave 每30s  │
                                    │ • 离线→localStorage│
                                    └───────────────────┘
                                              ↓
                               ┌────────────┴────────────┐
                               ↓                         ↓
                        手动交卷 PUT status=2      超时强制交卷
                               ↓                         ↓
                               └─────→ 教师阅卷 → status=3
```

### 考试安排（`exam` 表）

| 字段 | 类型 | 说明 |
|------|------|------|
| `exam_id` | INT PK | 考试ID |
| `paper_id` | INT FK | 所用试卷 |
| `exam_name` | VARCHAR(100) | 考试名称 |
| `start_time` | DATETIME | 考试开始时间 |
| `end_time` | DATETIME | 考试结束时间 |
| `status` | TINYINT (def=1) | **1=未开始, 2=进行中, 3=已结束**（系统自动维护） |
| `created_by` | INT FK | 创建人 |

**状态自动更新**：所有 GET 和 POST 端点调用 `autoUpdateExamStates()`：
- `start_time ≤ NOW < end_time` → `status=2`（进行中）
- `NOW ≥ end_time` → `status=3`（已结束）

### 考生考试记录（`exam_record` 表）

| 字段 | 类型 | 说明 |
|------|------|------|
| `record_id` | INT PK | 记录ID |
| `exam_id` | INT FK | 考试ID |
| `user_id` | INT FK | 考生ID |
| `start_time` | DATETIME | 考生开始答题时间（自动 `CURRENT_TIMESTAMP`）|
| `submit_time` | DATETIME NULL | 提交时间 |
| `total_score` | DECIMAL(5,1) NULL | 总分 |
| `status` | TINYINT (def=1) | **1=进行中, 2=已交卷, 3=已阅卷** |

### API 接口

#### 创建考试（`POST /api/exams`）

- 管理员可创建任意考试，教师只能使用**自己创建**的试卷
- 校验：`end_time > start_time`、`start_time > 当前时间`、时长 ≥ 5min ≤ 480min
- 时长必须接近试卷 `duration_min`（误差 ≤ 5 分钟）
- 同一试卷在同一时间段不能重复安排

#### 学生可参加的考试（`GET /api/exams/available/:userId`）

- 返回 `status IN (1,2)` 且在时间窗口内（`start_time ≤ NOW ≤ end_time`）的考试
- 排除已提交/已阅卷的记录（`status != 1` 的 `exam_record`）
- 返回前自动触发 `autoUpdateExamStates()`

#### 开始考试（`POST /api/exams/start`）

- 校验：考试必须存在且在时间窗口内
- 同一用户同一考试只能有一条记录（数据库 `UNIQUE KEY` + 业务层检查）
- 创建 `exam_record`，`start_time = CURRENT_TIMESTAMP`，`status = 1`

#### 提交/保存答案（`PUT /api/exams/:recordId`）

- `status=1` 保存答案（自动评分但不交卷），`status=2` 交卷
- **服务端超时校验**：`effectiveDeadline = MIN(exam.end_time, start_time + duration_min)`，超时则强制 `status=2`
- 事务保护：先 `DELETE` 旧 `answer_detail` 再逐条 `INSERT` 新明细
- 客观题自动评分，填空题 `is_correct=NULL` 标记待批

### 前端答题流程

```
startExam() → POST /start → showExamPage()
  │
  ├─ 计时器: setInterval 每秒递减 timeLeft
  │    timeLeft = duration_min × 60
  │    归零 → submitExam() 自动交卷
  │
  ├─ 自动保存: setInterval 每 30 秒
  │    PUT /exams/:recordId {status:1}
  │    离线 → localStorage.setItem()
  │    恢复 → reconnectAndSync() → PUT 同步
  │
  └─ 手动交卷: submitExam() → PUT {status:2}
```

## 自动阅卷功能详解

### 客观题自动判分（type 1-3）

执行位置：`PUT /api/exams/:recordId`

判分算法：答案按 `[,，]` 切分 → trim → sort → join → 与标准答案精确比对

| 题型 | 答案格式 | 判分方式 |
|------|----------|----------|
| 单选(1) | 单个字母 `A/B/C/D` | 精确匹配 |
| 多选(2) | 逗号分隔 `A,B,C` | 排序后精确匹配（顺序无关）|
| 判断(3) | `T`(正确) / `F`(错误) | 精确匹配 |

得分 = `paper_question.actual_score || question.default_score`（默认 2 分）

### 主观题标记待批（type 4 填空）

- `is_correct = NULL`（数据库含义：待批）
- `earned_score = 0`
- 不影响 `total_score` 计算
- 在 `question_correct_rate` 视图中被排除（`WHERE is_correct IS NOT NULL`）

#### 手动阅卷（`POST /api/exams/:recordId/grading`、`/api/scores/grading/:recordId`）

**请求体**：
```json
{
  "scores": {
    "5": 3,
    "8": 5
  }
}
```

- 逐题 `UPDATE answer_detail SET earned_score = ?`
- `is_correct` 根据 `earned_score > 0` 自动设为 1 或 0
- 最终总分 = `SELECT SUM(earned_score) FROM answer_detail`（不会重复计算）
- `exam_record.status` 设为 3（已阅卷）
- 教师只能批改自己创建的考试的试卷

## 成绩管理功能详解

### API 接口

#### 成绩统计（`GET /api/scores/stats`）

| 参数 | 类型 | 必填 | 说明 |
|------|------|------|------|
| `exam_id` | int | 否 | 按考试筛选 |

**返回格式**：
```json
{
  "average": "72.5",
  "passRate": "85.0",
  "total": 40,
  "questionStats": [
    { "questionId": 1, "stem": "...", "questionType": 1, "correctRate": "92.5" },
    { "questionId": 2, "stem": "...", "questionType": 2, "correctRate": "68.0" }
  ]
}
```

**计算逻辑**：
- `average`：所有 `exam_record.status >= 2` 的记录的平均分
- `passRate`：分数 ≥ 60 的人数占比
- `questionStats`：每题正确率（仅统计 `is_correct IS NOT NULL` 的题目，填空题被排除）
- 教师只能看自己创建的考试的成绩

#### 成绩详情（`GET /api/scores/detail/:recordId`）

**返回格式**：
```json
{
  "record_id": 1,
  "exam_name": "期中考试",
  "paper_name": "JavaScript测试",
  "student_name": "李同学",
  "total_score": 85.0,
  "submit_time": "2026-05-23 10:30:00",
  "details": [
    { "detail_id": 1, "question_id": 1, "stem": "...", "user_answer": "A", "correct_answer": "A", "is_correct": 1, "earned_score": 5.0 }
  ]
}
```

- 学生只能看自己的成绩详情
- 教师只能看自己考试的学生的成绩详情
- 管理员可查看所有

### 前端实现概要

- **学生端**：`showMyScores()` 查看个人历史成绩，含试卷名、得分、提交时间
- **教师/管理端**：`renderScoreManage()` 展示所有记录，支持按考试筛选，点击查看每题答题明细和正确率

## 异常处理功能详解

### 重复考试控制

**三层防护**：
1. **数据库约束**：`exam_record` 表 `UNIQUE KEY uk_exam_user (exam_id, user_id)`
2. **业务检查**：`POST /api/exams/start` 查询 `SELECT exam_id FROM exam_record WHERE exam_id=? AND user_id=?`
3. **前端屏蔽**：`GET /api/exams/available/:userId` 排除已有记录的考试

#### 断网重连数据恢复

```
在线 → autoSave (每30s PUT)
离线 → window.offline → localStorage.setItem('offline_answer_...', data)
恢复 → window.online  → reconnectAndSync()
                       → 检查 localStorage → PUT 同步 → removeItem()
```

**关键设计**：
- 每次保存记录 `timestamp`，重连时与 `last_save_time` 比较，只同步更新的数据
- 网络断开时前端继续允许答题，数据暂存本地
- 即使同步失败也不丢失数据（保留在 localStorage）

#### 答题数据事务保护

`PUT /api/exams/:recordId` 使用 **MySQL 事务**：

```
beginTransaction
  ├─ SELECT exam_record          (验证权限)
  ├─ SELECT paper_question+question (获取题目+答案)
  ├─ 计算得分
  ├─ DELETE FROM answer_detail
  ├─ INSERT answer_detail × N    (逐条插入)
  ├─ UPDATE exam_record          (总分+状态)
  └─ commit
      ↓ 任一步骤出错 → rollback → release
```

#### 考试超时自动交卷

**触发时机**：6 个端点调用 `autoUpdateExamStates()`：
```
GET  /api/exams
GET  /api/exams/available/:userId
GET  /api/exams/student/:userId
GET  /api/exams/all
POST /api/exams/start
PUT  /api/exams/:recordId (事务内单独校验)
```

**超时判定**：`effectiveDeadline = MIN(exam.end_time, start_time + paper.duration_min)`

**执行操作**：
- `exam.status`：1→2（进行中），2→3（已结束）
- `exam_record.status`：1→2（已交卷），`submit_time = NOW()`
- `total_score`：从已有 `answer_detail.earned_score` 汇总（填空为 0）

## 权限模型

- **管理员(1)**：全部权限
- **教师(2)**：只能操作**自己创建**的题目/试卷/考试，且只能用**自己创建的试卷**安排考试
- **学生(3)**：参加考试、查分、改个人信息

## 前端注意事项

- **文件路径**：前端使用相对路径，必须直接打开HTML文件（如 `file:///home/xzx/DataBase/exam-system/index.html`）
- **JavaScript路径**：`index.html` 中引用 `js/app.js`，不是 `../js/app.js`
- **无HTTP服务器**：前端静态文件不通过HTTP服务器访问，直接用浏览器打开


## 代码结构目录

在线考试系统/
├── backend/                     # Node.js 后端服务
│   ├── config/                  # 配置文件
│   │   └── database.js          # MySQL 数据库连接配置
│   ├── routes/                  # API 路由定义
│   │   ├── auth.js              # 登录注册接口
│   │   ├── questions.js         # 题目管理接口
│   │   ├── papers.js            # 试卷管理接口
│   │   ├── exams.js             # 考试安排/答题接口
│   │   ├── scores.js            # 成绩统计/详情接口
│   │   ├── users.js             # 用户管理接口
│   │   └── stats.js             # 系统统计接口
│   ├── middleware/              # 中间件
│   │   └── auth.js              # JWT 认证中间件
│   ├── server.js                # Express 服务器入口
│   └── package.json             # Node.js 依赖
└── exam-system/                 # 前端静态文件（直接用浏览器打开）
    ├── index.html               # 登录页面
    ├── layout.html              # 主页面（SPA 应用）
    ├── css/                     # 样式表
    │   └── style.css            # 主样式文件
    └── js/                      # JavaScript 逻辑
        └── app.js               # 前端主应用逻辑（登录、考试、答题等）