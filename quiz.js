// ===================================
// DIPLOHUB - QUIZ.JS (STRICT SYLLABUS FIX)
// ✅ NOW GENERATES QUIZ FROM SYLLABUS ONLY
// ===================================

let progress = 0;
const API_KEY = "sigma";
const API_URL = "https://parthsadaria-lokiai.hf.space/chat/completions";

let quizData = [];
let currentQuestionIndex = 0;
let score = 0;
let selectedQuestionCount = 10;
let selectedDifficulty = 'medium';
let syllabusData = null;
let paperData = null;
let isAnswered = false;

const progressBoosts = {
    5: 2,
    10: 7,
    20: 13,
    30: 20,
    50: 25
};

// ===================================
// PAGE LOAD
// ===================================
window.onload = async () => {
    await window.diplohubDB.init();
    lucide.createIcons();
    await loadData();
    
    if (!syllabusData && !paperData) {
        showNotification('⚠️ No syllabus uploaded! Redirecting...', 'warning');
        setTimeout(() => window.location.href = 'index.html', 2000);
        return;
    }
    
    document.querySelector('[data-count="10"]').classList.add('bg-purple-600', 'border-purple-500');
    document.querySelector('[data-diff="medium"]').classList.add('bg-purple-600', 'border-purple-500');
};

async function loadData() {
    try {
        syllabusData = await window.diplohubDB.getSyllabus();
        paperData = await window.diplohubDB.getPaper();
        progress = await window.diplohubDB.getProgress();
        
        if (isNaN(progress)) progress = 0;
    } catch (e) {
        console.error('Error loading data:', e);
    }
}

function goHome() {
    window.location.href = 'index.html';
}

function selectQuestions(count) {
    selectedQuestionCount = count;
    document.getElementById('selected-count').textContent = count;
    
    document.querySelectorAll('.question-count-btn').forEach(btn => {
        btn.classList.remove('bg-purple-600', 'border-purple-500');
        btn.classList.add('bg-gray-800', 'border-gray-700');
    });
    
    event.target.classList.remove('bg-gray-800', 'border-gray-700');
    event.target.classList.add('bg-purple-600', 'border-purple-500');
    
    lucide.createIcons();
}

function selectDifficulty(diff) {
    selectedDifficulty = diff;
    document.getElementById('selected-diff').textContent = diff.charAt(0).toUpperCase() + diff.slice(1);
    
    document.querySelectorAll('.difficulty-btn').forEach(btn => {
        btn.classList.remove('bg-purple-600', 'border-purple-500', 'bg-green-600', 'border-green-500', 'bg-red-600', 'border-red-500');
        btn.classList.add('bg-gray-800', 'border-gray-700');
    });
    
    const colorMap = {
        easy: ['bg-green-600', 'border-green-500'],
        medium: ['bg-purple-600', 'border-purple-500'],
        hard: ['bg-red-600', 'border-red-500']
    };
    
    event.target.classList.remove('bg-gray-800', 'border-gray-700');
    event.target.classList.add(...colorMap[diff]);
    
    lucide.createIcons();
}

function skipQuestion() {
    if (isAnswered) return;
    
    showNotification('⏭️ Question skipped', 'info');
    nextQuestion();
}

// ===================================
// ✅ FIXED: STRICT SYLLABUS QUIZ GENERATION
// ===================================
async function startQuiz() {
    const btn = document.getElementById('start-quiz-btn');
    btn.innerHTML = '<i data-lucide="loader" class="w-6 h-6 animate-spin"></i> Generating Quiz...';
    btn.disabled = true;
    lucide.createIcons();
    
    try {
        showNotification('🎯 Starting quiz generation...', 'info');
        await generateQuizQuestions();
        
        showNotification(`✅ ${quizData.length} questions ready! Let's go!`, 'success');
        
        document.getElementById('quiz-setup').classList.add('hidden');
        document.getElementById('quiz-active').classList.remove('hidden');
        
        currentQuestionIndex = 0;
        score = 0;
        
        document.getElementById('total-q').textContent = quizData.length;
        document.getElementById('current-score').textContent = score;
        
        loadQuestion();
        
    } catch (e) {
        console.error('Error starting quiz:', e);
        
        let errorMsg = '❌ Failed to generate quiz. ';
        
        if (e.message.includes('unavailable')) {
            errorMsg += 'The AI service is temporarily down. Please try again in 2-3 minutes.';
        } else if (e.message.includes('timeout')) {
            errorMsg += 'Request timed out. Try reducing the number of questions to 5 or 10.';
        } else {
            errorMsg += 'Please check your internet connection and try again.';
        }
        
        showNotification(errorMsg, 'error');
        
        btn.innerHTML = '<i data-lucide="play" class="w-6 h-6"></i> TRY AGAIN';
        btn.disabled = false;
        lucide.createIcons();
    }
}

async function generateQuizQuestions() {
    const difficultyPrompts = {
        easy: 'basic and straightforward, testing fundamental concepts',
        medium: 'moderately challenging, requiring good understanding',
        hard: 'advanced and complex, testing deep knowledge'
    };
    
    if (!syllabusData || !syllabusData.text) {
        throw new Error("No syllabus uploaded. Please upload syllabus PDF first.");
    }

    showNotification('🎯 Generating quiz questions from syllabus...', 'info');

    // Use the extracted text in the prompt
    const quizPrompt = `You are a STRICT academic exam question setter.

SYLLABUS TEXT:
${syllabusData.text}

Generate EXACTLY ${selectedQuestionCount} multiple-choice questions for an exam.

CRITICAL RULES (MANDATORY - NO EXCEPTIONS):
1. ALL questions MUST be strictly from the provided syllabus image
2. If a topic is NOT explicitly visible in the syllabus → DO NOT include it
3. DO NOT use general knowledge or external information
4. DO NOT include real-world examples unless written in syllabus
5. DO NOT make assumptions about topics not in syllabus
6. If unsure about a topic → SKIP it, don't guess
7. Each question must have EXACTLY 4 options (similar length to avoid obvious answers)
8. Mark the correct answer with index 0-3

Question Requirements:
- Difficulty: ${difficultyPrompts[selectedDifficulty]}
- Questions should cover DIFFERENT topics from syllabus
- Each question must be educational and exam-relevant
- Options should be plausible (not obviously wrong)

OUTPUT FORMAT (STRICT JSON - NO OTHER TEXT):
[
  {
    "q": "Question text here?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correct": 0
  }
]

IMPORTANT:
- Output ONLY the JSON array
- NO markdown code blocks
- NO explanations
- NO extra text
- Just the raw JSON array starting with [ and ending with ]

If you cannot generate ${selectedQuestionCount} valid questions from the syllabus, generate as many as possible (minimum 3).`;

    let content = [{ type: "text", text: quizPrompt }];

    // No image_url, just text now

    const data = await fetchFromAI([{ role: "user", content: content }]);
    let rawText = data.choices[0].message.content.trim();
    
    // Clean the response
    rawText = rawText.replace(/```json/g, '').replace(/```/g, '').trim();
    
    // Try to find JSON array in response
    const jsonMatch = rawText.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
        rawText = jsonMatch[0];
    }
    
    // Parse JSON
    quizData = JSON.parse(rawText);
    
    // Validate
    if (!Array.isArray(quizData) || quizData.length === 0) {
        throw new Error("Invalid quiz data structure");
    }
    
    // ✅ EXTRA VALIDATION: Check each question
    for (let q of quizData) {
        if (!q.q || !Array.isArray(q.options) || q.options.length !== 4 || typeof q.correct !== 'number') {
            throw new Error("Invalid question format");
        }
    }
    
    showNotification(`✅ Generated ${quizData.length} syllabus-based questions!`, 'success');
}

// ===================================
// API COMMUNICATION
// ===================================
async function fetchFromAI(messages, retryCount = 0) {
    const maxRetries = 3;
    const payload = { 
        model: "google/gemini-3-flash-preview",
        messages: messages,
        max_tokens: 4000,
        temperature: 0.7
    };
    
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${API_KEY}`
            },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(60000)
        });
        
        if (!response.ok) {
            throw new Error(`API Error: ${response.status}`);
        }
        
        return await response.json();
        
    } catch (error) {
        console.error(`Attempt ${retryCount + 1} failed:`, error);
        
        if (retryCount < maxRetries) {
            const waitTime = Math.pow(2, retryCount) * 2000;
            await new Promise(resolve => setTimeout(resolve, waitTime));
            return fetchFromAI(messages, retryCount + 1);
        }
        
        throw new Error(`Failed after ${maxRetries} attempts`);
    }
}

// ===================================
// QUIZ RENDERING
// ===================================
function loadQuestion() {
    if (currentQuestionIndex >= quizData.length) {
        showResults();
        return;
    }
    
    isAnswered = false;
    const question = quizData[currentQuestionIndex];
    
    document.getElementById('question-number').innerText = currentQuestionIndex + 1;
    document.getElementById('current-q').innerText = currentQuestionIndex + 1;
    document.getElementById('quiz-loading').classList.add('hidden');
    document.getElementById('question-text').classList.remove('hidden');
    document.getElementById('question-text').innerHTML = question.q;
    
    const optionsContainer = document.getElementById('options-container');
    optionsContainer.innerHTML = '';
    
    const letters = ['A', 'B', 'C', 'D'];
    
    question.options.forEach((option, index) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn w-full p-6 md:p-8 rounded-2xl border-2 border-gray-600 bg-gray-800 text-left text-lg md:text-xl font-medium hover:shadow-md transition duration-200 flex items-center gap-5 min-h-[100px]';
        btn.innerHTML = `<span class="flex-shrink-0 w-14 h-14 md:w-16 md:h-16 rounded-full bg-purple-600 text-white flex items-center justify-center font-bold text-xl md:text-2xl">${letters[index]}</span><span class="text-gray-200 leading-relaxed">${option}</span>`;
        btn.onclick = () => selectAnswer(index, btn);
        optionsContainer.appendChild(btn);
    });
    
    document.getElementById('next-question-btn').classList.add('hidden');
    
    lucide.createIcons();
}

function selectAnswer(selectedIndex, btnElem) {
    if (isAnswered) return;
    
    isAnswered = true;
    const question = quizData[currentQuestionIndex];
    const buttons = document.querySelectorAll('.option-btn');
    
    buttons.forEach(btn => btn.disabled = true);
    
    const isCorrect = selectedIndex === question.correct;
    
    if (isCorrect) {
        buttons[selectedIndex].classList.add('correct');
        score++;
        document.getElementById('current-score').textContent = score;
        createConfetti();
    } else {
        buttons[selectedIndex].classList.add('incorrect');
        buttons[question.correct].classList.add('correct');
    }
    
    const progressPercent = ((currentQuestionIndex + 1) / quizData.length) * 100;
    document.getElementById('quiz-progress-bar').style.width = progressPercent + '%';
    
    setTimeout(() => {
        const nextBtn = document.getElementById('next-question-btn');
        nextBtn.classList.remove('hidden');
        
        if (currentQuestionIndex === quizData.length - 1) {
            nextBtn.innerHTML = '<i data-lucide="trophy" class="w-4 h-4 inline mr-2"></i> View Results';
            nextBtn.className = 'w-full py-4 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-700 hover:to-emerald-700 text-white font-bold rounded-xl transition shadow-lg animate-pulse';
            nextBtn.onclick = showResults;
        } else {
            nextBtn.innerHTML = 'Next Question <i data-lucide="arrow-right" class="w-4 h-4 inline ml-2"></i>';
            nextBtn.className = 'w-full py-4 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 text-white font-bold rounded-xl transition shadow-lg';
            nextBtn.onclick = nextQuestion;
        }
        lucide.createIcons();
    }, 1000);
}

function nextQuestion() {
    currentQuestionIndex++;
    loadQuestion();
}

// ===================================
// RESULTS
// ===================================
async function showResults() {
    document.getElementById('quiz-active').classList.add('hidden');
    document.getElementById('quiz-results').classList.remove('hidden');
    
    const totalQuestions = quizData.length;
    const accuracy = Math.round((score / totalQuestions) * 100);
    
    document.getElementById('final-score').textContent = `${score}/${totalQuestions}`;
    document.getElementById('accuracy').textContent = `${accuracy}%`;
    
    let message = '';
    if (accuracy >= 90) {
        message = '🎉 Outstanding! You\'re a master of this subject!';
    } else if (accuracy >= 70) {
        message = '👏 Great job! You have a solid understanding!';
    } else if (accuracy >= 50) {
        message = '👍 Good effort! Keep practicing to improve!';
    } else {
        message = '💪 Don\'t give up! Review the material and try again!';
    }
    document.getElementById('result-message').textContent = message;
    
    if (accuracy >= 70) {
        setTimeout(() => createConfetti(), 200);
        setTimeout(() => createConfetti(), 400);
        setTimeout(() => createConfetti(), 600);
    }
    
    if (accuracy >= 50) {
            const boost = progressBoosts[totalQuestions] || 1;
            progress = Math.min(100, progress + boost);
            await window.diplohubDB.saveProgress(progress);
            
            showNotification(`🎯 Progress increased by ${boost}%! New progress: ${Math.round(progress)}%`, 'success');
        }
    
    lucide.createIcons();
}

function retakeQuiz() {
    document.getElementById('quiz-results').classList.add('hidden');
    document.getElementById('quiz-setup').classList.remove('hidden');
    
    document.getElementById('quiz-progress-bar').style.width = '0%';
    
    lucide.createIcons();
}

function createConfetti() {
    const colors = ['#6366f1', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981'];
    
    for (let i = 0; i < 30; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti';
        confetti.style.left = Math.random() * 100 + 'vw';
        confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        confetti.style.animationDelay = Math.random() * 0.5 + 's';
        confetti.style.animationDuration = (Math.random() * 2 + 2) + 's';
        document.body.appendChild(confetti);
        
        setTimeout(() => confetti.remove(), 3000);
    }
}

function showNotification(message, type = 'info') {
    const colors = {
        success: 'from-green-600 to-emerald-600',
        error: 'from-red-600 to-rose-600',
        warning: 'from-yellow-600 to-orange-600',
        info: 'from-blue-600 to-cyan-600'
    };
    
    const notif = document.createElement('div');
    notif.className = `fixed top-6 right-6 z-50 px-6 py-4 bg-gradient-to-r ${colors[type]} text-white rounded-xl shadow-2xl transform transition-all duration-300`;
    notif.style.transform = 'translateX(400px)';
    notif.innerHTML = `
        <div class="flex items-center gap-3">
            <i data-lucide="info" class="w-5 h-5"></i>
            <span class="font-medium">${message}</span>
        </div>
    `;
    document.body.appendChild(notif);
    lucide.createIcons();
    
    setTimeout(() => notif.style.transform = 'translateX(0)', 10);
    setTimeout(() => {
        notif.style.transform = 'translateX(400px)';
        setTimeout(() => notif.remove(), 300);
    }, 3000);
}

function startQuizSetup() {
    document.getElementById('quiz-results').classList.add('hidden');
    document.getElementById('quiz-setup').classList.remove('hidden');
    lucide.createIcons();
}