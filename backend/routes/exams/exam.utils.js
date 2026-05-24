// 考试工具函数 — 答案比对/Levenshtein距离/状态自动维护
const db = require('../../config/database');

// Levenshtein 距离（填空相似度比对用，暂禁用）
function levenshteinDistance(str1, str2) {
    const m = str1.length;
    const n = str2.length;
    const dp = Array(m + 1).fill(null).map(() => Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
        for (let j = 1; j <= n; j++) {
            if (str1[i - 1] === str2[j - 1]) {
                dp[i][j] = dp[i - 1][j - 1];
            } else {
                dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + 1);
            }
        }
    }
    return dp[m][n];
}

function calculateSimilarity(str1, str2) {
    const s1 = str1.toString().toLowerCase().trim();
    const s2 = str2.toString().toLowerCase().trim();
    if (s1 === s2) return 1;
    if (s1.length === 0 || s2.length === 0) return 0;
    return 1 - (levenshteinDistance(s1, s2) / Math.max(s1.length, s2.length));
}

function isAnswerCorrect(userAnswer, correctAnswer, questionType) {
    if (!userAnswer || userAnswer.trim() === '') return false;
    const user = userAnswer.toString().toLowerCase().trim();
    const correct = correctAnswer.toString().toLowerCase().trim();

    if (questionType === 4) {
        return calculateSimilarity(user, correct) >= 0.8;
    }

    const sortJoin = (s) => s.replace(/[,，]/g, ',').split(',').map(x => x.trim()).sort().join(',');
    return sortJoin(user) === sortJoin(correct);
}

// 自动更新考试和考试记录的状态（基于墙钟时间）
function autoUpdateExamStates(callback) {
    db.query("UPDATE exam SET status = 2 WHERE status = 1 AND start_time <= NOW() AND end_time > NOW()", (err) => {
        if (err) console.error('自动更新进行中状态失败:', err.message);
        db.query("UPDATE exam SET status = 3 WHERE status IN (1,2) AND end_time < NOW()", (err) => {
            if (err) console.error('自动结束考试失败:', err.message);
            db.query(`
                UPDATE exam_record er
                JOIN exam e ON er.exam_id = e.exam_id
                JOIN paper p ON e.paper_id = p.paper_id
                SET er.status = 2, er.submit_time = NOW(),
                    er.total_score = COALESCE((
                        SELECT SUM(ad.earned_score) FROM answer_detail ad WHERE ad.record_id = er.record_id
                    ), 0)
                WHERE er.status = 1
                AND (e.end_time < NOW() OR DATE_ADD(er.start_time, INTERVAL p.duration_min MINUTE) < NOW())
            `, callback);
        });
    });
}

module.exports = { levenshteinDistance, calculateSimilarity, isAnswerCorrect, autoUpdateExamStates };