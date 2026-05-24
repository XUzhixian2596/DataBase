// 考生答题 — 题目渲染、选项选择、导航

App.renderQuestion = function (index) {
    const q = App.currentExam.questions[index];
    if (!q) return;

    document.getElementById('currentQIndex').textContent = index + 1;
    document.getElementById('totalQCount').textContent = App.currentExam.questions.length;

    const currentAnswer = App.currentExam.answers[q.question_id] || '';

    if (q.question_type === 4) {
        document.getElementById('questionContent').innerHTML = `
            <div class="question-number">第 ${index + 1} 题 (${q.actual_score || q.default_score}分) [填空题]</div>
            <div class="question-content">${q.stem}</div>
            <div style="margin-top: 15px;">
                <input type="text" id="fillBlankInput" value="${currentAnswer}"
                    placeholder="请输入答案"
                    style="width: 100%; padding: 10px; border: 1px solid #ddd; border-radius: 4px;"
                    onchange="App.selectAnswer(this.value)">
            </div>
        `;
    } else {
        const options = q.options || {};
        const selectedArr = currentAnswer.split(',').map(s => s.trim()).filter(s => s);

        let optionEntries = [];
        if (typeof options === 'object' && !Array.isArray(options)) {
            optionEntries = Object.entries(options).filter(([_, text]) => text && text.trim() !== '');
        }

        const optionsHtml = optionEntries.map(([letter, text]) => {
            const isSelected = q.question_type === 2 ? selectedArr.includes(letter) : currentAnswer === letter;
            if (q.question_type === 2) {
                return `<li class="${isSelected ? 'selected' : ''}" onclick="App.selectAnswer('${letter}')">
                    <input type="checkbox" ${isSelected ? 'checked' : ''} onclick="event.stopPropagation(); App.selectAnswer('${letter}')"> ${letter}. ${text}
                </li>`;
            }
            return `<li class="${isSelected ? 'selected' : ''}" onclick="App.selectAnswer('${letter}')">${letter}. ${text}</li>`;
        }).join('');

        const typeLabels = { 1: '[单选题]', 2: '[多选题]', 3: '[判断题]' };
        document.getElementById('questionContent').innerHTML = `
            <div class="question-number">第 ${index + 1} 题 (${q.actual_score || q.default_score}分) ${typeLabels[q.question_type] || ''}</div>
            <div class="question-content">${q.stem}</div>
            <ul class="options-list">${optionsHtml}</ul>
        `;
    }

    App.renderQuestionNav();
};

App.selectAnswer = function (letter) {
    const q = App.currentExam.questions[App.currentExam.currentIndex];
    if (q.question_type === 2) {
        const current = App.currentExam.answers[q.question_id] || '';
        const selected = current.split(',').map(s => s.trim()).filter(s => s);
        if (selected.includes(letter)) {
            App.currentExam.answers[q.question_id] = selected.filter(s => s !== letter).join(',');
        } else {
            App.currentExam.answers[q.question_id] = [...selected, letter].join(',');
        }
    } else {
        App.currentExam.answers[q.question_id] = letter;
    }
    App.renderQuestion(App.currentExam.currentIndex);
};

App.renderQuestionNav = function () {
    const nav = document.getElementById('questionNavItems');
    nav.innerHTML = App.currentExam.questions.map((q, i) => {
        let cls = 'nav-item';
        if (App.currentExam.currentIndex === i) cls += ' current';
        else if (App.currentExam.answers[q.question_id]) cls += ' answered';
        else cls += ' unanswered';
        return `<div class="${cls}" onclick="App.goToQuestion(${i})">${i + 1}</div>`;
    }).join('');
};

App.goToQuestion = function (index) {
    App.currentExam.currentIndex = index;
    App.renderQuestion(index);
};

App.prevQuestion = function () {
    if (App.currentExam.currentIndex > 0) {
        App.goToQuestion(App.currentExam.currentIndex - 1);
    }
};

App.nextQuestion = function () {
    if (App.currentExam.currentIndex < App.currentExam.questions.length - 1) {
        App.goToQuestion(App.currentExam.currentIndex + 1);
    }
};
