// 试卷管理 — 随机组卷 & 自动组卷

App.randomGenerate = async function () {
    const subjectId = document.getElementById('paperSubject').value;
    if (!subjectId) {
        App.showNotification('请先选择科目', 'warning');
        return;
    }

    const singleCount = parseInt(document.getElementById('randomSingle').value) || 0;
    const multipleCount = parseInt(document.getElementById('randomMultiple').value) || 0;
    const judgeCount = parseInt(document.getElementById('randomJudge').value) || 0;
    const fillCount = parseInt(document.getElementById('randomFill').value) || 0;

    if (singleCount + multipleCount + judgeCount + fillCount === 0) {
        App.showNotification('请设置题目数量', 'warning');
        return;
    }

    const singleScore = parseInt(document.getElementById('singleScore')?.value) || 5;
    const multipleScore = parseInt(document.getElementById('multipleScore')?.value) || 10;
    const judgeScore = parseInt(document.getElementById('judgeScore')?.value) || 5;
    const fillScore = parseInt(document.getElementById('fillScore')?.value) || 10;

    try {
        const res = await App.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
        if (!res.ok) throw new Error('获取题目失败');
        const data = await res.json();
        const allQuestions = Array.isArray(data) ? data : (data.questions || []);

        if (allQuestions.length === 0) {
            App.showNotification('该科目下暂无题目', 'warning');
            return;
        }

        const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
        allQuestions.forEach(q => {
            const type = parseInt(q.question_type);
            if (counts[type] !== undefined) counts[type]++;
        });

        let warningMsg = '';
        if (singleCount > counts[1]) warningMsg += `单选题只能选${counts[1]}道 `;
        if (multipleCount > counts[2]) warningMsg += `多选题只能选${counts[2]}道 `;
        if (judgeCount > counts[3]) warningMsg += `判断题只能选${counts[3]}道 `;
        if (fillCount > counts[4]) warningMsg += `填空题只能选${counts[4]}道 `;
        if (warningMsg) {
            App.showNotification(warningMsg, 'warning');
            return;
        }

        App.selectedPaperQuestions = [];

        const shuffle = (arr) => {
            const shuffled = [...arr];
            for (let i = shuffled.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
            }
            return shuffled;
        };

        const singles = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 1)).slice(0, singleCount).map(q => ({ ...q, default_score: singleScore }));
        const multiples = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 2)).slice(0, multipleCount).map(q => ({ ...q, default_score: multipleScore }));
        const judges = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 3)).slice(0, judgeCount).map(q => ({ ...q, default_score: judgeScore }));
        const fills = shuffle(allQuestions.filter(q => parseInt(q.question_type) === 4)).slice(0, fillCount).map(q => ({ ...q, default_score: fillScore }));

        if (singles.length + multiples.length + judges.length + fills.length === 0) {
            App.showNotification('题目数量不足，请调整数量', 'warning');
            return;
        }

        App.selectedPaperQuestions = [...singles, ...multiples, ...judges, ...fills];
        App.renderSelectedQuestions();
        App.updateTotalScore();
        App.showNotification(`随机生成完成，共${App.selectedPaperQuestions.length}题`, 'success');
    } catch (err) {
        console.error('随机组卷错误:', err);
        App.showNotification('随机组卷失败: ' + err.message, 'error');
    }
};

App.autoGeneratePaper = async function () {
    const subjectId = document.getElementById('paperSubject').value;
    const targetScore = parseInt(document.getElementById('targetScore').value) || 100;
    const difficulty = document.getElementById('difficultyFilter').value;

    const singleCount = parseInt(document.getElementById('randomSingle').value) || 0;
    const multipleCount = parseInt(document.getElementById('randomMultiple').value) || 0;
    const judgeCount = parseInt(document.getElementById('randomJudge').value) || 0;
    const fillCount = parseInt(document.getElementById('randomFill').value) || 0;

    const singleScore = parseInt(document.getElementById('singleScore').value) || 5;
    const multipleScore = parseInt(document.getElementById('multipleScore').value) || 10;
    const judgeScore = parseInt(document.getElementById('judgeScore').value) || 5;
    const fillScore = parseInt(document.getElementById('fillScore').value) || 10;

    if (!subjectId) {
        App.showNotification('请先选择科目', 'warning');
        return;
    }

    try {
        const res = await App.apiCall(`${API_BASE}/questions?subject_id=${subjectId}&page_size=999`);
        const data = await res.json();
        let allQuestions = Array.isArray(data) ? data : (data.questions || []);

        if (difficulty) {
            allQuestions = allQuestions.filter(q => q.difficulty === parseInt(difficulty));
        }

        if (allQuestions.length === 0) {
            App.showNotification('该科目下没有符合条件题目', 'error');
            return;
        }

        const shuffle = (arr) => arr.sort(() => Math.random() - 0.5);
        const getRandomItems = (arr, count) => shuffle([...arr]).slice(0, count);

        let selectedQuestions = [];
        let currentScore = 0;
        let attempts = 0;
        const maxAttempts = 100;

        while (Math.abs(currentScore - targetScore) > 5 && attempts < maxAttempts) {
            selectedQuestions = [];

            const singles = getRandomItems(allQuestions.filter(q => q.question_type === 1), singleCount);
            const multiples = getRandomItems(allQuestions.filter(q => q.question_type === 2), multipleCount);
            const judges = getRandomItems(allQuestions.filter(q => q.question_type === 3), judgeCount);
            const fills = getRandomItems(allQuestions.filter(q => q.question_type === 4), fillCount);

            selectedQuestions = [
                ...singles.map(q => ({ ...q, default_score: singleScore })),
                ...multiples.map(q => ({ ...q, default_score: multipleScore })),
                ...judges.map(q => ({ ...q, default_score: judgeScore })),
                ...fills.map(q => ({ ...q, default_score: fillScore }))
            ];

            currentScore = selectedQuestions.reduce((sum, q) => sum + (q.default_score || 0), 0);
            attempts++;

            if (currentScore < targetScore - 5) {
                const extraQuestions = getRandomItems(allQuestions.filter(q => !selectedQuestions.find(s => s.question_id === q.question_id)), 3);
                for (const eq of extraQuestions) {
                    const score = eq.default_score || 5;
                    if (currentScore + score <= targetScore + 10) {
                        selectedQuestions.push({ ...eq, default_score: score });
                        currentScore += score;
                    }
                }
            } else if (currentScore > targetScore + 5) {
                selectedQuestions.sort((a, b) => b.default_score - a.default_score);
                while (currentScore > targetScore + 5 && selectedQuestions.length > 1) {
                    const removed = selectedQuestions.pop();
                    currentScore -= removed.default_score;
                }
            }
        }

        if (Math.abs(currentScore - targetScore) > 10) {
            App.showNotification(`无法达到目标分数，当前 ${currentScore} 分`, 'warning');
            return;
        }

        App.selectedPaperQuestions = selectedQuestions;
        App.renderSelectedQuestions();
        App.updateTotalScore();
        App.showNotification(`自动组卷完成，总分 ${currentScore} 分`, 'success');
    } catch (err) {
        App.showNotification('自动组卷失败', 'error');
    }
};
