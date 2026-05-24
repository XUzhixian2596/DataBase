// 试卷路由 — 试卷 CRUD + 题目关联管理
const express = require('express');
const router = express.Router();
const db = require('../config/database');
const { authMiddleware, checkRole } = require('../middleware/auth');

router.use(authMiddleware);

// 查看试卷：管理员看所有，教师只看自己创建的
router.get('/', (req, res) => {
    let sql = `
        SELECT p.*, s.subject_name, u.real_name as creator_name 
        FROM paper p 
        LEFT JOIN subject s ON p.subject_id = s.subject_id
        LEFT JOIN user u ON p.created_by = u.user_id
    `;
    const params = [];
    
    if (req.user.role === 2) {
        sql += " WHERE p.created_by = ?";
        params.push(req.user.id);
    }
    
    db.query(sql, params, (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(results);
    });
});

router.get('/:id', (req, res) => {
    db.query("SELECT p.*, s.subject_name FROM paper p LEFT JOIN subject s ON p.subject_id = s.subject_id WHERE p.paper_id = ?", [req.params.id], (err, papers) => {
        if (err) return res.status(500).json({ error: err.message });
        if (papers.length === 0) return res.status(404).json({ error: '试卷不存在' });
        
        // 检查权限
        if (req.user.role === 2 && papers[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }
        
        db.query("SELECT question_id, actual_score, sort_order FROM paper_question WHERE paper_id = ? ORDER BY sort_order", [req.params.id], (err, pqs) => {
            if (err) return res.status(500).json({ error: err.message });
            
            const questionIds = pqs.map(pq => pq.question_id);
            
            if (questionIds.length === 0) {
                return res.json({ ...papers[0], questions: [], paper_questions: [] });
            }
            
            const placeholders = questionIds.map(() => '?').join(',');
            
            let questionSql = `SELECT q.*, s.subject_name FROM question q LEFT JOIN subject s ON q.subject_id = s.subject_id WHERE q.question_id IN (${placeholders})`;
            const queryParams = [...questionIds];
            
            // 教师只能用自己的题目
            if (req.user.role === 2) {
                questionSql += " AND q.created_by = ?";
                queryParams.push(req.user.id);
            }
            
            db.query(questionSql, queryParams, (err, questions) => {
                if (err) return res.status(500).json({ error: err.message });
                
                questions.forEach(q => {
                    if (q.options && typeof q.options === 'string') {
                        try { q.options = JSON.parse(q.options); } catch(e) {}
                    }
                    const pq = pqs.find(p => p.question_id === q.question_id);
                    if (pq) {
                        q.actual_score = pq.actual_score;
                        q.sort_order = pq.sort_order;
                    }
                });
                
                res.json({ ...papers[0], questions, paper_questions: pqs });
            });
        });
    });
});

// 教师可以创建试卷
router.post('/', checkRole(1, 2), (req, res) => {
    const { subject_id, paper_name, duration_min, total_score, generate_mode, status, questions } = req.body;

    // 基础验证
    if (!subject_id || !paper_name) {
        return res.status(400).json({ error: '请填写试卷名称和选择科目' });
    }

    if (!duration_min || duration_min < 5) {
        return res.status(400).json({ error: '考试时长不能少于5分钟' });
    }

    if (duration_min > 480) {
        return res.status(400).json({ error: '考试时长不能超过8小时' });
    }

    if (!questions || questions.length === 0) {
        return res.status(400).json({ error: '请至少选择一道题目' });
    }

    if (questions.length > 200) {
        return res.status(400).json({ error: '题目数量不能超过200道' });
    }

    // 验证科目是否存在
    db.query("SELECT subject_id FROM subject WHERE subject_id = ?", [subject_id], (err, subjects) => {
        if (err) return res.status(500).json({ error: '数据库查询失败' });
        if (subjects.length === 0) {
            return res.status(404).json({ error: '科目不存在' });
        }

        // 验证题目是否存在且属于该科目
        const questionIds = questions.map(q => q.question_id);
        const placeholders = questionIds.map(() => '?').join(',');

        db.query(`SELECT question_id, subject_id, default_score FROM question WHERE question_id IN (${placeholders})`, questionIds, (err, dbQuestions) => {
            if (err) {
                console.error('查询题目失败:', err);
                return res.status(500).json({ error: '查询题目失败' });
            }

            if (dbQuestions.length !== questions.length) {
                const foundIds = dbQuestions.map(q => q.question_id);
                const missingIds = questionIds.filter(id => !foundIds.includes(id));
                return res.status(400).json({ error: `题目不存在: ${missingIds.join(', ')}` });
            }

            // 验证题目是否属于所选科目
            const wrongSubjectQuestions = dbQuestions.filter(q => q.subject_id !== subject_id);
            if (wrongSubjectQuestions.length > 0) {
                return res.status(400).json({ error: `有${wrongSubjectQuestions.length}道题目不属于该科目` });
            }

            // 插入试卷
            db.query(
                "INSERT INTO paper (subject_id, paper_name, duration_min, total_score, generate_mode, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [subject_id, paper_name, duration_min, total_score, generate_mode || 1, status || 1, req.user.id],
                (err, result) => {
                    if (err) {
                        console.error('插入试卷失败:', err);
                        if (err.code === 'ER_DUP_ENTRY') {
                            return res.status(400).json({ error: '试卷名称已存在' });
                        }
                        return res.status(500).json({ error: '创建试卷失败: ' + err.message });
                    }

                    const paperId = result.insertId;
                    let insertedCount = 0;
                    let hasError = false;

                    // 插入试卷题目关联
                    questions.forEach((q, index) => {
                        const question = dbQuestions.find(dq => dq.question_id === q.question_id);
                        const actualScore = q.actual_score || question.default_score || 2;

                        db.query("INSERT INTO paper_question (paper_id, question_id, actual_score, sort_order) VALUES (?, ?, ?, ?)",
                            [paperId, q.question_id, actualScore, index + 1],
                            (err) => {
                                if (err && !hasError) {
                                    hasError = true;
                                    console.error('插入试卷题目失败:', err);
                                    // 回滚：删除试卷
                                    db.query("DELETE FROM paper WHERE paper_id = ?", [paperId], () => {});
                                    return res.status(500).json({ error: '添加题目失败，已取消创建' });
                                }

                                insertedCount++;
                                if (insertedCount === questions.length && !hasError) {
                                    res.json({ id: paperId, message: '创建成功', paper_name, duration_min, total_score, question_count: questions.length });
                                }
                            }
                        );
                    });
                }
            );
        });
    });
});

// 管理员可以禁用试卷，教师可以删除自己的
router.delete('/:id', checkRole(1, 2), (req, res) => {
    db.query("SELECT created_by FROM paper WHERE paper_id = ?", [req.params.id], (err, results) => {
        if (err) return res.status(500).json({ error: err.message });
        if (results.length === 0) return res.status(404).json({ error: '试卷不存在' });
        
        // 管理员可删除所有，教师只能删除自己的
        if (req.user.role === 2 && results[0].created_by !== req.user.id) {
            return res.status(403).json({ error: '权限不足' });
        }

        // 检查是否有关联的考试安排
        db.query("SELECT COUNT(*) as count FROM exam WHERE paper_id = ?", [req.params.id], (err, examResult) => {
            if (err) return res.status(500).json({ error: err.message });
            if (examResult[0].count > 0) {
                return res.status(400).json({ error: `该试卷已关联 ${examResult[0].count} 个考试安排，请先删除考试再删除试卷` });
            }

            // paper_question 有 ON DELETE CASCADE，直接删 paper 即可
            db.query("DELETE FROM paper WHERE paper_id = ?", [req.params.id], (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ message: '删除成功' });
            });
        });
    });
});

// 管理员可以禁用/启用试卷
router.put('/:id/status', checkRole(1), (req, res) => {
    const { status } = req.body;

    db.query("UPDATE paper SET status = ? WHERE paper_id = ?", [status, req.params.id], (err) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ message: '状态更新成功' });
    });
});

module.exports = router;