// ===================================
// DIPLOHUB - STUDY.JS (WITH HISTORY)
// ✅ Tracks questions and answers
// ✅ Syncs with session storage
// ===================================

const API_KEY = "sigma";
const API_URL = "https://parthsadaria-lokiai.hf.space/chat/completions";

let currentQuestion = '';
let progress = 0;
let syllabusData = null;
let paperData = null;
let sessionHistory = []; // Track all questions/answers
let currentSessionId = null;

// ===================================
// LOAD DATA ON PAGE LOAD
// ===================================
window.onload = async () => {
    await window.diplohubDB.init();
    localStorage.setItem('studySessionActive', 'true');
    lucide.createIcons();

    await loadData();
    
    // Load session history
    const savedHistory = localStorage.getItem('sessionHistory');
    if (savedHistory) {
        sessionHistory = JSON.parse(savedHistory);
    }
    
    currentSessionId = localStorage.getItem('currentSessionId') || null;

    if (!syllabusData || !syllabusData.text || syllabusData.text.trim().length < 30) {
        alert('⚠️ Syllabus text missing or unreadable!\nPlease re-upload syllabus.');
        window.location.href = 'index.html';
        return;
    }

    getNewQuestion();
    detectFormulas();

    setTimeout(() => initResizableColumns(), 100);
};

function skipQuestion() {
    // Add skip to history
    addToHistory('skip', currentQuestion, '', 0);
    getNewQuestion();
}

async function loadData() {
    try {
        syllabusData = await window.diplohubDB.getSyllabus();
        paperData = await window.diplohubDB.getPaper();
        progress = await window.diplohubDB.getProgress();
        
        if (isNaN(progress)) progress = 0;
        
        console.log('📘 Syllabus loaded:', syllabusData ? 'Yes' : 'No');
    } catch (e) {
        console.error('Error loading data:', e);
    }
}

// ===================================
// ✅ NEW: SESSION HISTORY TRACKING
// ===================================
function addToHistory(type, question, answer, score) {
    const historyItem = {
        type: type, // 'study', 'skip', 'quiz'
        question: question,
        answer: answer,
        score: score,
        timestamp: new Date().toISOString()
    };
    
    sessionHistory.push(historyItem);
    
    // Save to localStorage
    localStorage.setItem('sessionHistory', JSON.stringify(sessionHistory));
    
    // Trigger auto-save reminder after 5 interactions
    if (sessionHistory.length % 5 === 0 && sessionHistory.length > 0) {
        showToast('💾 Tip: Save your session to keep this progress!', 'info');
    }
}

// ===================================
// UTILITY FUNCTIONS
// ===================================
function cleanMarkdown(text) {
    if (!text) return '';
    return text
        .replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>')
        .replace(/```json\n?/g, '')
        .replace(/```\n?/g, '')
        .replace(/####\s(.+)/g, '<h4 class="font-bold text-lg mt-4 mb-2">$1</h4>')
        .replace(/###\s(.+)/g, '<h3 class="font-bold text-xl mt-4 mb-2">$1</h3>')
        .replace(/##\s(.+)/g, '<h2 class="font-bold text-2xl mt-4 mb-2">$1</h2>')
        .replace(/\n/g, '<br>');
}

function goHome() {
    // Save history before leaving
    localStorage.setItem('sessionHistory', JSON.stringify(sessionHistory));
    window.location.href = 'index.html';
}

function switchTab(tab) {
    const feedbackTab = document.getElementById('tab-feedback');
    const formulaTab = document.getElementById('tab-formula');
    const feedbackView = document.getElementById('view-feedback');
    const formulaView = document.getElementById('view-formula');

    [feedbackTab, formulaTab].forEach(t => {
        t.classList.remove('bg-blue-600', 'text-white', 'bg-orange-600'); 
        t.classList.add('text-gray-400');
    });

    feedbackView.classList.add('hidden');
    formulaView.classList.add('hidden');

    if (tab === 'feedback') {
        feedbackTab.classList.add('bg-blue-600', 'text-white');
        feedbackTab.classList.remove('text-gray-400');
        feedbackView.classList.remove('hidden');
    } else {
        formulaTab.classList.add('bg-orange-600', 'text-white');
        formulaTab.classList.remove('text-gray-400');
        formulaView.classList.remove('hidden');
    }
    
    lucide.createIcons();
}

// ===================================
// API COMMUNICATION
// ===================================
async function fetchFromAI(messages, retryTextOnly = false) {
    const payload = { 
        model: "qwen-coder", 
        messages: messages 
    };  
    
    if (retryTextOnly) {
        payload.messages = payload.messages.map(m => ({
            role: m.role,
            content: Array.isArray(m.content) 
                ? m.content.filter(c => c.type === 'text')[0].text 
                : m.content
        }));
    }
    
    const response = await fetch(API_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': API_KEY
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30000)
    });
    
    if (!response.ok) {
        throw new Error(`API Error: ${response.status}`);
    }
    
    return await response.json();
}

// ===================================
// STRICT SYLLABUS QUESTIONS
// ===================================
async function getNewQuestion() {
    const qBox = document.getElementById('q-text');
    const spinner = document.getElementById('loading-spinner');

    if (!syllabusData || !syllabusData.text || syllabusData.text.trim().length < 30) {
        qBox.innerHTML = `
            <div class="text-red-400 font-bold">
                ❌ Syllabus text missing. Please re-upload syllabus.
            </div>
        `;
        return;
    }

    qBox.innerText = "Generating syllabus-based question...";
    spinner.classList.remove('hidden');

    document.getElementById('feedback-area').classList.add('hidden');
    document.getElementById('feedback-placeholder').classList.remove('hidden');
    document.getElementById('user-answer').value = '';

    // Get list of previously asked questions to avoid repeats
    const previousQuestions = sessionHistory
        .filter(item => item.type === 'study' || item.type === 'skip' || item.type === 'explain')
        .map(item => item.question)
        .slice(-10); // Last 10 questions to avoid

    const previousQuestionsText = previousQuestions.length > 0 
        ? `\n\nPREVIOUSLY ASKED QUESTIONS (DO NOT REPEAT THESE):\n${previousQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}`
        : '';

    // Add variety by randomizing question types
    const questionTypes = [
        'Ask a conceptual question',
        'Ask a definition-based question',
        'Ask an application-based question',
        'Ask a comparison question',
        'Ask an analytical question',
        'Ask a problem-solving question'
    ];
    const randomType = questionTypes[Math.floor(Math.random() * questionTypes.length)];

    const promptText = `You are a STRICT exam question setter.

SYLLABUS TEXT:
${syllabusData.text}

RULES:
- Ask EXACTLY 1 question
- ONLY from syllabus text
- ${randomType} from the syllabus content
- The question MUST be COMPLETELY DIFFERENT from previously asked questions
- Vary the difficulty level and topic area from the syllabus
- If syllabus not readable → reply ONLY: SYLLABUS_OUTSIDE
- No explanation, no headings, no preamble${previousQuestionsText}`;

    try {
        const data = await fetchFromAI([
            { role: "user", content: [{ type: "text", text: promptText }] }
        ]);

        currentQuestion = data.choices[0].message.content.trim();

        if (
            currentQuestion === "SYLLABUS_OUTSIDE" ||
            currentQuestion.toLowerCase().includes("syllabus_outside")
        ) {
            qBox.innerHTML = `
                <div class="text-red-400 font-bold">
                    ⚠️ Syllabus not readable by AI.<br>
                    Try uploading a clearer PDF.
                </div>
            `;
            return;
        }

        qBox.innerHTML = cleanMarkdown(currentQuestion);

        if (window.renderMathInElement) {
            renderMathInElement(qBox);
        }

    } catch (e) {
        console.error(e);
        qBox.innerText = "❌ Error generating question";
    } finally {
        spinner.classList.add('hidden');
        lucide.createIcons();
    }
}

// ===================================
// ✅ FIXED: ANSWER SUBMISSION WITH HISTORY
// ===================================
async function submitAnswer() {
    const ans = document.getElementById('user-answer').value;
    if (!ans.trim()) {
        alert("Please write an answer!");
        return;
    }
    
    const btn = document.getElementById('btn-submit');
    const oldTxt = btn.innerHTML;
    btn.innerHTML = `Checking... <i data-lucide="loader" class="w-4 h-4 animate-spin"></i>`;
    btn.disabled = true;
    lucide.createIcons();
    
    try {
        const prompt = `Q: ${currentQuestion}\nStudent Answer: ${ans}\n
        Evaluate this answer strictly on a scale of 0-10.
        
        Format:
        Score: X/10
        Feedback: [detailed feedback]
        
        IMPORTANT: If the score is 5/10 or less, you MUST add a "📚 Deep Explanation:" section that explains the concept thoroughly for the student.`;

        const data = await fetchFromAI([{ role: "user", content: prompt }]);
        const text = data.choices[0].message.content;
        
        let score = "5";
        const m = text.match(/(\d+)\/10/);
        if (m) score = m[1];

        document.getElementById('fb-score').innerText = score;
        document.getElementById('fb-text').innerHTML = cleanMarkdown(text);
        
        document.getElementById('feedback-placeholder').classList.add('hidden');
        document.getElementById('feedback-area').classList.remove('hidden');
        
        const scoreVal = parseInt(score);
        
        // ✅ Add to history
        addToHistory('study', currentQuestion, ans, scoreVal);
        
        if (scoreVal >= 5) {
            progress = Math.min(100, progress + (scoreVal / 10) * 2);
            await window.diplohubDB.saveProgress(progress);
            localStorage.setItem('diplohub_progress', progress.toString());
            window.dispatchEvent(new Event('progressUpdated'));
        }
        
    } catch (e) {
        console.error('Submit error:', e);
        alert("Error evaluating answer: " + e.message);
    } finally {
        btn.innerHTML = oldTxt;
        btn.disabled = false;
        lucide.createIcons();
    }
}

// ===================================
// TOPIC EXPLANATION
// ===================================
async function explainTopic() {
    const btn = document.getElementById('btn-explain');
    const oldTxt = btn.innerHTML;
    btn.innerHTML = `Teaching... <i data-lucide="loader" class="w-4 h-4 animate-spin"></i>`;
    btn.disabled = true;
    lucide.createIcons();

    try {
        const prompt = `The student doesn't know the answer to: "${currentQuestion}"
        
        Provide a comprehensive, easy-to-understand explanation of this topic. 
        Start with "📚 Here's the concept:" and explain it like a teacher would.
        Break it down step by step.`;

        const data = await fetchFromAI([{ role: "user", content: prompt }]);
        const explanation = data.choices[0].message.content;
        
        document.getElementById('fb-score').innerText = "0";
        document.getElementById('fb-text').innerHTML = cleanMarkdown(explanation);
        
        document.getElementById('feedback-placeholder').classList.add('hidden');
        document.getElementById('feedback-area').classList.remove('hidden');
        
        // Add explanation request to history
        addToHistory('explain', currentQuestion, 'Requested explanation', 0);

    } catch (e) {
        console.error('Explain error:', e);
        alert("Error fetching explanation: " + e.message);
    } finally {
        btn.innerHTML = oldTxt;
        btn.disabled = false;
        lucide.createIcons();
    }
}

// ===================================
// FORMULA DETECTION
// ===================================
async function detectFormulas() {
    if (!syllabusData || !syllabusData.text) return;
    
    const formulaContent = document.getElementById('formula-content');
    formulaContent.innerHTML = '<div class="flex items-center text-gray-400 text-sm animate-pulse"><i data-lucide="loader" class="w-4 h-4 mr-2 animate-spin"></i><span>Analyzing syllabus...</span></div>';
    lucide.createIcons();

    let promptText = `From the following syllabus, extract ALL important formulas needed to study. If no math formulas exist, list the main topics only. Be concise.

SYLLABUS TEXT:
${syllabusData.text}`;

    let content = [
        { type: "text", text: promptText }
    ];

    try {
        const data = await fetchFromAI([{ role: "user", content: content }]);
        let formulaText = data.choices[0].message.content.trim();
        
        if (formulaText.toLowerCase().includes('no formula')) {
            formulaContent.innerHTML = '<div class="text-gray-400 text-sm italic">No formulas needed for this syllabus</div>';
        } else {
            const formulas = formulaText.split('\n').filter(f => f.trim().length > 0);
            let html = '<div class="space-y-3">';
            
            formulas.forEach(formula => {
                let cleanFormula = formula.trim();
                if (cleanFormula.length === 0) return;
                
                html += `<div class="bg-orange-50 dark:bg-orange-900/20 px-4 py-3 rounded-xl border border-orange-200 dark:border-orange-800 font-mono text-sm text-gray-800 dark:text-gray-200">${cleanMarkdown(cleanFormula)}</div>`;
            });
            
            html += '</div>';
            formulaContent.innerHTML = html;
            
            if (window.renderMathInElement) {
                renderMathInElement(formulaContent);
            }
        }
    } catch (e) {
        console.error('Formula detection error:', e);
        formulaContent.innerHTML = '<div class="text-red-400 text-sm">Error detecting formulas</div>';
    }
    
    lucide.createIcons();
}

// ===================================
// TOAST NOTIFICATIONS
// ===================================
function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const colors = {
        error: 'from-red-600 to-rose-600',
        success: 'from-green-600 to-emerald-600',
        warning: 'from-yellow-600 to-orange-600',
        info: 'from-blue-600 to-cyan-600'
    };
    
    toast.className = `fixed top-6 right-6 z-50 px-6 py-4 bg-gradient-to-r ${colors[type]} text-white rounded-xl shadow-2xl transform transition-all duration-300`;
    toast.style.transform = 'translateX(400px)';
    toast.innerHTML = `
        <div class="flex items-center gap-3">
            <i data-lucide="info" class="w-5 h-5"></i>
            <span class="font-medium">${message}</span>
        </div>
    `;
    document.body.appendChild(toast);
    lucide.createIcons();
    
    setTimeout(() => toast.style.transform = 'translateX(0)', 10);
    setTimeout(() => {
        toast.style.transform = 'translateX(400px)';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

// ============================================
// RESIZABLE COLUMNS FUNCTIONALITY
// ============================================

let isResizing = false;
let currentResizer = null;
let startX = 0;
let startWidths = {};

function initResizableColumns() {
    const container = document.getElementById('resizable-container');
    const col1 = document.getElementById('col-question');
    const col2 = document.getElementById('col-answer');
    const col3 = document.getElementById('col-evaluation');
    
    if (!container || !col1 || !col2 || !col3) {
        console.error('Resizable columns not found');
        return;
    }
    
    const resizer1 = createResizer();
    const resizer2 = createResizer();
    
    col1.appendChild(resizer1);
    col2.appendChild(resizer2);
    
    resizer1.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isResizing = true;
        currentResizer = 1;
        startX = e.clientX;
        
        const containerRect = container.getBoundingClientRect();
        startWidths = {
            col1: col1.offsetWidth,
            col2: col2.offsetWidth,
            col3: col3.offsetWidth,
            container: containerRect.width
        };
        
        document.body.classList.add('resizing');
        resizer1.classList.add('active');
    });
    
    resizer2.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isResizing = true;
        currentResizer = 2;
        startX = e.clientX;
        
        const containerRect = container.getBoundingClientRect();
        startWidths = {
            col1: col1.offsetWidth,
            col2: col2.offsetWidth,
            col3: col3.offsetWidth,
            container: containerRect.width
        };
        
        document.body.classList.add('resizing');
        resizer2.classList.add('active');
    });
    
    document.addEventListener('mousemove', (e) => {
        if (!isResizing) return;
        
        const deltaX = e.clientX - startX;
        const containerWidth = startWidths.container;
        
        if (currentResizer === 1) {
            const newCol1Width = startWidths.col1 + deltaX;
            const newCol2Width = startWidths.col2 - deltaX;
            
            const minWidth = containerWidth * 0.15;
            
            if (newCol1Width >= minWidth && newCol2Width >= minWidth) {
                col1.style.width = newCol1Width + 'px';
                col2.style.width = newCol2Width + 'px';
            }
        } else if (currentResizer === 2) {
            const newCol2Width = startWidths.col2 + deltaX;
            const newCol3Width = startWidths.col3 - deltaX;
            
            const minWidth = containerWidth * 0.15;
            
            if (newCol2Width >= minWidth && newCol3Width >= minWidth) {
                col2.style.width = newCol2Width + 'px';
                col3.style.width = newCol3Width + 'px';
            }
        }
    });
    
    document.addEventListener('mouseup', () => {
        if (isResizing) {
            isResizing = false;
            currentResizer = null;
            document.body.classList.remove('resizing');
            
            document.querySelectorAll('.column-resizer').forEach(r => {
                r.classList.remove('active');
            });
        }
    });
}

function createResizer() {
    const resizer = document.createElement('div');
    resizer.className = 'column-resizer';
    return resizer;
}