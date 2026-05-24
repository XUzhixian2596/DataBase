// 试卷管理 — 创建试卷页面、保存试卷

App.showCreatePaperPage = async function () {
    await App.loadSubjects();
    const content = document.getElementById('paperList');

    document.getElementById('paperManagePage').querySelector('.page-header').style.display = 'none';

    content.innerHTML = `
        <div class="card">
            <div class="form-inline">
                <div class="form-group">
                    <label>试卷名称</label>
                    <input type="text" id="paperName" placeholder="请输入试卷名称" style="width: 200px;">
                </div>
                <div class="form-group">
                    <label>所属科目</label>
                    <select id="paperSubject" onchange="App.onSubjectChange()">
                        <option value="">请选择科目</option>
                        ${App.subjects.map(s => `<option value="${s.subject_id}">${s.subject_name}</option>`).join('')}
                    </select>
                </div>
                <div class="form-group">
                    <label>考试时长(分钟)</label>
                    <input type="number" id="paperDuration" value="60" min="10" style="width: 100px;">
                </div>
            </div>

            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-top: 20px;">
                <div class="card" style="margin: 0;">
                    <h4 style="margin-bottom: 15px;">题目题库</h4>
                    <div id="manualQuestions" style="max-height: 400px; overflow-y: auto;">
                        <p style="color: var(--gray-500);">请先选择科目</p>
                    </div>
                    <button class="btn-primary" style="margin-top: 10px;" onclick="App.addSelectedQuestions()">添加到试卷</button>
                </div>

                <div class="card" style="margin: 0;">
                    <h4 style="margin-bottom: 15px;">已选题目 (<span id="selectedCount">0</span>题)</h4>
                    <div id="selectedQuestions" style="max-height: 400px; overflow-y: auto;">
                        <p style="color: var(--gray-500);">暂无题目</p>
                    </div>
                    <div style="margin-top: 10px;">
                        <button class="btn-secondary" onclick="App.clearSelectedQuestions()">清空</button>
                    </div>
                </div>
            </div>

            <div style="margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--gray-200);">
                <h4 style="margin-bottom: 15px;">组卷方式</h4>
                <div style="display: flex; gap: 20px; margin-bottom: 15px;">
                    <label><input type="radio" name="generateMode" value="1" checked onclick="App.toggleRandomOptions(1)"> 手动选题</label>
                    <label><input type="radio" name="generateMode" value="2" onclick="App.toggleRandomOptions(2)"> 随机组卷</label>
                </div>

                <div id="randomOptions" style="display: none; margin-top: 15px; padding: 20px; background: linear-gradient(to bottom, #f8fafc, #f1f5f9); border-radius: 12px; border: 1px solid var(--gray-200);">
                    <div style="display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 16px;">
                        <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                            <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">单选题 <span id="singleLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <input type="number" id="randomSingle" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                <span style="color: var(--gray-400);">×</span>
                                <input type="number" id="singleScore" value="5" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                            </div>
                        </div>
                        <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                            <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">多选题 <span id="multipleLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <input type="number" id="randomMultiple" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                <span style="color: var(--gray-400);">×</span>
                                <input type="number" id="multipleScore" value="10" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                            </div>
                        </div>
                        <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                            <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">判断题 <span id="judgeLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <input type="number" id="randomJudge" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                <span style="color: var(--gray-400);">×</span>
                                <input type="number" id="judgeScore" value="5" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                            </div>
                        </div>
                        <div class="question-type-item" style="flex: 1; min-width: 140px; padding: 12px; background: white; border-radius: 8px; border: 1px solid var(--gray-200);">
                            <div style="font-size: 0.8rem; color: var(--gray-500); margin-bottom: 6px;">填空题 <span id="fillLimit" style="color: var(--primary); font-weight: 600;">/0</span></div>
                            <div style="display: flex; align-items: center; gap: 6px;">
                                <input type="number" id="randomFill" value="0" min="0" style="width: 50px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;">
                                <span style="color: var(--gray-400);">×</span>
                                <input type="number" id="fillScore" value="10" min="1" style="width: 55px; padding: 6px; border: 1px solid var(--gray-300); border-radius: 6px; text-align: center;" placeholder="分">
                            </div>
                        </div>
                    </div>
                    <div id="questionCountInfo" style="padding: 12px 16px; background: rgba(79, 70, 229, 0.08); border-radius: 8px; font-size: 0.875rem; color: var(--gray-600); border-left: 3px solid var(--primary);">
                        请先选择科目查看可用题目数量
                    </div>
                    <div style="margin-top: 16px; text-align: center;">
                        <button type="button" onclick="App.randomGenerate()" style="padding: 10px 28px; background: linear-gradient(135deg, var(--primary), #6366f1); color: white; border: none; border-radius: 8px; font-size: 0.9rem; font-weight: 500; cursor: pointer; box-shadow: 0 2px 8px rgba(79, 70, 229, 0.3); transition: all 0.2s;">随机生成题目</button>
                    </div>
                </div>

                <div style="margin-top: 20px; text-align: center;">
                    <span style="margin-right: 20px;">总分: <strong id="totalScore" style="color: var(--primary); font-size: 1.25rem;">0</strong> 分</span>
                    <button class="btn-primary" onclick="App.savePaper()">保存试卷</button>
                    <button class="btn-secondary" onclick="App.renderPaperManage()">返回列表</button>
                </div>
            </div>
        </div>
    `;
};

App.savePaper = async function () {
    const paper_name = document.getElementById('paperName').value.trim();
    const subject_id = parseInt(document.getElementById('paperSubject').value);
    const duration_min = parseInt(document.getElementById('paperDuration').value);

    if (!paper_name) {
        App.showNotification('请输入试卷名称', 'warning');
        return;
    }
    if (!subject_id) {
        App.showNotification('请选择科目', 'warning');
        return;
    }
    if (!duration_min || duration_min < 5) {
        App.showNotification('考试时长不能少于5分钟', 'warning');
        return;
    }
    if (duration_min > 480) {
        App.showNotification('考试时长不能超过8小时', 'warning');
        return;
    }
    if (App.selectedPaperQuestions.length === 0) {
        App.showNotification('请至少选择一道题目', 'warning');
        return;
    }
    if (App.selectedPaperQuestions.length > 200) {
        App.showNotification('题目数量不能超过200道', 'warning');
        return;
    }

    const total_score = App.selectedPaperQuestions.reduce((sum, q) => sum + (q.default_score || 0), 0);
    const questions = App.selectedPaperQuestions.map(q => ({
        question_id: q.question_id,
        default_score: q.default_score,
        actual_score: q.default_score
    }));

    try {
        const res = await App.apiCall(`${API_BASE}/papers`, {
            method: 'POST',
            body: JSON.stringify({
                subject_id,
                paper_name,
                duration_min,
                total_score,
                generate_mode: document.querySelector('input[name="generateMode"]:checked').value,
                status: 1,
                created_by: App.currentUser.id,
                questions
            })
        });

        if (!res.ok) {
            const err = await res.json();
            throw new Error(err.error || '创建失败');
        }

        App.selectedPaperQuestions = [];
        App.showNotification('试卷创建成功', 'success');
        App.renderPaperManage();
    } catch (err) {
        console.error('创建试卷失败:', err);
        App.showNotification(err.message, 'error');
    }
};

App.updateTotalScore = function () {
    const total = App.selectedPaperQuestions.reduce((sum, q) => sum + (q.default_score || 0), 0);
    const el = document.getElementById('totalScore');
    if (el) el.textContent = total;
};
