// ===================================
// DIPLOHUB - MAIN SCRIPT.JS (FIXED)
// Fixed: Progress now persists across refreshes
// ===================================

// --- Globals ---
let hasUnsavedChanges = false;
let sessionDirty = false;
let progress = 0;
let syllabusFile = null;
let syllabusBase64 = null;
let syllabusMime = null;
let paperFile = null;
let paperBase64 = null;
let paperMime = null;


// ===================================
// ✅ FIX: LOAD PROGRESS (DON'T RESET)
// ===================================
async function loadProgress() {
    progress = await window.diplohubDB.getProgress();

    if (isNaN(progress) || progress < 0) progress = 0;
    if (progress > 100) progress = 100;

    updateProgressUI(); // ✅ ALREADY HAI
}


async function saveProgress() {
    await window.diplohubDB.saveProgress(progress);
}


// Global function to update progress
window.updateProgress = async (val) => {
    progress = Math.max(0, Math.min(100, val));
    updateProgressUI();
    await diplohubDB.saveProgress(progress);

    // 👇 ADD THIS
    sessionDirty = true;
};


// ===================================
// PAGE LOAD - LOAD SAVED PROGRESS
// ===================================




function updateProgressUI() {
    const progressText = document.getElementById("progress-text");
    const progressPath = document.getElementById("circle-progress");

    if (!progressPath) {
        console.warn("⚠️ Progress path not found");
        return;
    }

    // SVG path ka fixed circumference (36x36 viewBox ke liye)
    const circumference = 100;

    // Clamp
    const value = Math.max(0, Math.min(100, progress));

    // Text update
    if (progressText) {
        progressText.innerText = Math.round(value) + "%";
    }

    // Stroke update
    progressPath.style.strokeDasharray = `${value}, ${circumference}`;
}




// ===================================
// FILE HANDLING
// ===================================
function handleFileSelect(input, type) { 
    if (input.files && input.files[0]) {
        processFile(input.files[0], type);
    }
}

function handleDrop(e, type) { 
    e.preventDefault(); 
    document.getElementById(`drop-${type}`).classList.remove('drop-active'); 
    if(e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0], type); 
}
// ============================================
// DRAG & DROP HANDLERS
// ============================================

function handleDragOver(e) {
    e.preventDefault();
    e.currentTarget.classList.add('drop-active');
}

function handleDragLeave(e) {
    e.currentTarget.classList.remove('drop-active');
}

// Add PDF.js script in your HTML or load dynamically
// <script src="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.2.67/pdf.min.js"></script>

async function extractTextFromPDF(file) {
    const pdfjsLib = window['pdfjs-dist/build/pdf'];
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.6.347/pdf.worker.min.js';

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let text = '';
    for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        text += content.items.map(item => item.str).join(' ') + '\n';
    }
    return text.trim();
}

function processFile(file, type) {

    // ❌ Only PDF allowed for syllabus
    if (type === 'syllabus' && file.type !== 'application/pdf') {
        showError('Please upload a PDF file for the syllabus.');
        return;
    }

    // ❌ Max 5MB
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
        showError(`File too large! Max 5MB. Your file: ${(file.size / 1024 / 1024).toFixed(2)}MB`);
        return;
    }

    const reader = new FileReader();

    reader.onload = async (e) => {

        // =========================
        // 📘 SYLLABUS UPLOAD
        // =========================
        if (type === 'syllabus') {
            try {
                const text = await extractTextFromPDF(file);

                syllabusFile = file;

                // ✅ SAVE DATA
                localStorage.setItem('syllabusData', JSON.stringify({
                    text: text,
                    fileName: file.name
                }));

                // ✅ SAVE STATUS (THIS WAS MISSING)
                localStorage.setItem('diplohub_syllabus_uploaded', 'true');
                localStorage.setItem('diplohub_syllabus_name', file.name);

                hasUnsavedChanges = true;

                // ✅ UI UPDATE (GREEN)
                document.getElementById('syllabus-status').innerHTML = `
                <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full
                flex items-center gap-2 text-sm">
                    <i data-lucide="check-circle" class="w-4 h-4"></i>
                    ${file.name.length > 20 ? file.name.substring(0, 17) + '...' : file.name}
                </span>`;

                document.getElementById('ai-msg').classList.remove('hidden');
                document.getElementById('drop-syllabus').classList.add(
                    'border-green-500',
                    'bg-green-50',
                    'dark:bg-green-900/10'
                );

            } catch {
                showError('Failed to extract text from PDF.');
                return;
            }
        }

        // =========================
        // 📄 OLD PAPER UPLOAD
        // =========================
        else {

            const base64 = e.target.result.split(',')[1];

            paperFile = file;
            paperBase64 = base64;
            paperMime = file.type;

            localStorage.setItem('paperData', JSON.stringify({
                base64: base64,
                mime: file.type,
                fileName: file.name
            }));

            localStorage.setItem('diplohub_paper_uploaded', 'true');
            localStorage.setItem('diplohub_paper_name', file.name);

            hasUnsavedChanges = true;

            document.getElementById('paper-status').innerHTML = `
            <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full
            flex items-center gap-2 text-sm">
                <i data-lucide="check-circle" class="w-4 h-4"></i>
                ${file.name.length > 20 ? file.name.substring(0, 17) + '...' : file.name}
            </span>`;

            document.getElementById('drop-paper').classList.add(
                'border-green-500',
                'bg-green-50',
                'dark:bg-green-900/10'
            );
        }

        checkWarning();
        lucide.createIcons();
    };

    reader.onerror = () => {
        showError('Failed to read file. Please try again.');
    };

    reader.readAsDataURL(file);
}


async function resetUpload(type) {

    // 1️⃣ Agar kuch change hua hai, tabhi SAVE pucho
    if (hasUnsavedChanges) {
    const wantSave = confirm("Do you want to save this session before resetting?");
    if (wantSave) {
        await saveSession();
    }
}


    // 2️⃣ Remove confirmation (file remove)
    if (!confirm('Remove this file?')) return;
  hasUnsavedChanges = true;
    if (type === 'syllabus') {
        syllabusFile = null;
        syllabusBase64 = null;
        syllabusMime = null;

        // ✅ persistent storage
        await diplohubDB.deleteSyllabus();

        document.getElementById('syllabus-status').innerHTML =
            `<span class="text-red-500 bg-red-50 dark:bg-red-900/20 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                <i data-lucide="x-circle" class="w-4 h-4"></i> Not Uploaded
            </span>`;

        document.getElementById('ai-msg').classList.add('hidden');
        document.getElementById('drop-syllabus')
            .classList.remove('border-green-500', 'bg-green-50', 'dark:bg-green-900/10');

        if (!paperFile) {
            progress = 0;
            await diplohubDB.saveProgress(progress);
            updateProgressUI();
            showSuccess('Progress reset to 0%');
        }

    } else {
        paperFile = null;
        paperBase64 = null;
        paperMime = null;

        // ✅ persistent storage
        await diplohubDB.deletePaper();

        document.getElementById('paper-status').innerHTML =
            `<span class="text-gray-400 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                <i data-lucide="minus-circle" class="w-4 h-4"></i> None
            </span>`;

        document.getElementById('drop-paper')
            .classList.remove('border-green-500', 'bg-green-50', 'dark:bg-green-900/10');

        if (!syllabusFile) {
            progress = 0;
            await diplohubDB.saveProgress(progress);
            updateProgressUI();
            showSuccess('Progress reset to 0%');
        }
    }

    // 3️⃣ Reset dirty flag AFTER reset
    isSessionDirty = false;

    checkWarning();
    lucide.createIcons();
}


function checkWarning() { 
    const warning = document.getElementById('syllabus-warning'); 
    if (paperFile && !syllabusFile) {
        warning.classList.remove('hidden');
    } else {
        warning.classList.add('hidden');
    }
}
// ============================================
// SAVE SESSION FUNCTIONALITY
// ============================================

function openSaveSessionModal() {
    if (!syllabusFile && !paperFile && progress === 0) {
        alert('Nothing to save! Please upload files or make progress first.');
        return;
    }
    
    const modal = document.getElementById('save-session-modal');
    modal.classList.remove('hidden');
    document.getElementById('session-name-input').value = '';
    document.getElementById('session-name-input').focus();
    lucide.createIcons();
}

function closeSaveSessionModal() {
    const modal = document.getElementById('save-session-modal');
    modal.classList.add('hidden');
}

function saveSession() {
    const name = document.getElementById('session-name-input').value.trim();
    if (!name) {
        alert("Session name required");
        return;
        hasUnsavedChanges = false;
    }

    const sessions = JSON.parse(localStorage.getItem('saved_sessions') || '[]');

    const session = {
        id: Date.now(),
        name,
        syllabusData: JSON.parse(localStorage.getItem('syllabusData') || 'null'),
        paperData: JSON.parse(localStorage.getItem('paperData') || 'null'),
        progress: progress,
        dateCreated: new Date().toLocaleString()
    };

    sessions.push(session);
    localStorage.setItem('saved_sessions', JSON.stringify(sessions));

    // ✅ THIS WAS MISSING (INFINITY LOOP FIX)
    hasUnsavedChanges = false;

    closeSaveSessionModal();
    showSuccess("Session saved successfully ✅");
}




// ============================================
// LOAD SESSION FUNCTIONALITY
// ============================================

function openLoadSessionModal() {
    const sessions = JSON.parse(localStorage.getItem('saved_sessions') || '[]');
    
    // Create modal HTML dynamically
    const existingModal = document.getElementById('load-session-modal');
    if (existingModal) {
        existingModal.remove();
    }
    
    const modalHTML = `
        <div id="load-session-modal" class="fixed inset-0 z-50 flex items-center justify-center modal-overlay p-4" onclick="closeLoadSessionModal()">
            <div class="glass-card p-8 rounded-3xl shadow-2xl max-w-2xl w-full relative animate-scale-in max-h-[80vh] flex flex-col" onclick="event.stopPropagation()">
                
                <div class="flex items-center justify-between mb-6 flex-shrink-0">
                    <div class="flex items-center gap-3">
                        <div class="w-12 h-12 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center">
                            <i data-lucide="folder-open" class="w-6 h-6 text-white"></i>
                        </div>
                        <div>
                            <h2 class="text-2xl font-bold text-white">Load Session</h2>
                            <p class="text-xs text-gray-400">Select a saved session to continue</p>
                        </div>
                    </div>
                    <button onclick="closeLoadSessionModal()" class="text-gray-400 hover:text-red-400 transition-colors btn-press">
                        <i data-lucide="x" class="w-6 h-6"></i>
                    </button>
                </div>

                <div id="sessions-list" class="flex-1 overflow-y-auto space-y-3 mb-4" style="max-height: 400px;">
                    ${sessions.length === 0 ? `
                        <div class="text-center py-12">
                            <div class="w-20 h-20 bg-gradient-to-br from-gray-700/30 to-gray-800/30 rounded-full flex items-center justify-center mx-auto mb-4">
                                <i data-lucide="inbox" class="w-10 h-10 text-gray-600"></i>
                            </div>
                            <h3 class="text-lg font-bold text-gray-400 mb-2">No Saved Sessions</h3>
                            <p class="text-sm text-gray-500">Start studying and save your progress!</p>
                        </div>
                    ` : sessions.map(session => `
                        <div class="session-item glass-card p-4 rounded-xl cursor-pointer border border-gray-700 hover:border-indigo-500" onclick="loadSession(${session.id})">
                            <div class="flex items-center justify-between mb-2">
                                <div class="flex items-center gap-3 flex-1 min-w-0">
                                    <div class="w-10 h-10 bg-gradient-to-br from-indigo-500 to-purple-500 rounded-lg flex items-center justify-center flex-shrink-0">
                                        <i data-lucide="folder" class="w-5 h-5 text-white"></i>
                                    </div>
                                    <div class="flex-1 min-w-0">
                                        <h3 class="font-bold text-white truncate">${session.name}</h3>
                                        <p class="text-xs text-gray-400">${session.dateCreated}</p>
                                    </div>
                                </div>
                                <button onclick="deleteSession(${session.id}, event)" class="p-2 hover:bg-red-500/20 rounded-lg transition-all flex-shrink-0">
                                    <i data-lucide="trash-2" class="w-4 h-4 text-red-400"></i>
                                </button>
                            </div>
                            <div class="flex gap-2 flex-wrap">
                                ${session.syllabusData ? '<span class="px-2 py-1 bg-indigo-500/20 text-indigo-400 text-xs rounded-lg border border-indigo-500/30">📄 Syllabus</span>' : ''}
                                ${session.paperData ? '<span class="px-2 py-1 bg-orange-500/20 text-orange-400 text-xs rounded-lg border border-orange-500/30">📝 Papers</span>' : ''}
                                <span class="px-2 py-1 bg-purple-500/20 text-purple-400 text-xs rounded-lg border border-purple-500/30">🎯 ${Math.round(session.progress)}%</span>
                            </div>
                        </div>
                    `).join('')}
                </div>

                ${sessions.length > 0 ? `
                    <button onclick="clearAllSessions()" class="flex-shrink-0 w-full py-3 glass-card hover:bg-red-500/20 text-red-400 font-bold rounded-xl transition-all btn-press border border-red-500/30">
                        Clear All Sessions
                    </button>
                ` : ''}
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    lucide.createIcons();
}

function closeLoadSessionModal() {
    const modal = document.getElementById('load-session-modal');
    if (modal) modal.remove();
}

function loadSession(sessionId) {
    try {
        const sessions = JSON.parse(localStorage.getItem('saved_sessions') || '[]');
        const session = sessions.find(s => s.id === sessionId);
        
        if (!session) {
           showError('Session not found!');
            return;
        }
        
        // Load session data
        if (session.syllabusData) {
            syllabusFile = new File([], session.syllabusData.fileName);
            syllabusBase64 = session.syllabusData.base64;
            syllabusMime = session.syllabusData.mime;
            
            localStorage.setItem('syllabusData', JSON.stringify(session.syllabusData));
            
            document.getElementById('syllabus-status').innerHTML = `<span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm"><i data-lucide="check-circle" class="w-4 h-4"></i> ${session.syllabusData.fileName}</span>`;
            document.getElementById('ai-msg').classList.remove('hidden');
            document.getElementById('drop-syllabus').classList.add('border-green-500', 'bg-green-50', 'dark:bg-green-900/10');
        }
        
        if (session.paperData) {
            paperFile = new File([], session.paperData.fileName);
            paperBase64 = session.paperData.base64;
            paperMime = session.paperData.mime;
            
            localStorage.setItem('paperData', JSON.stringify(session.paperData));
            
            document.getElementById('paper-status').innerHTML = `<span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm"><i data-lucide="check-circle" class="w-4 h-4"></i> ${session.paperData.fileName}</span>`;
            document.getElementById('drop-paper').classList.add('border-green-500', 'bg-green-50', 'dark:bg-green-900/10');
        }
        
        progress = session.progress || 0;
        localStorage.setItem('diplohub_progress', progress.toString());
        updateProgressUI();
        
        checkWarning();
        
        closeLoadSessionModal();
        showSuccess(`Session "${session.name}" loaded successfully! 🎉`);
        
        lucide.createIcons();
        
    } catch (e) {
        console.error('Error loading session:', e);
       showError('Failed to load session: ' + e.message);
    }
sessionDirty = false;}

function deleteSession(sessionId, event) {
    event.stopPropagation();
    
    if (!confirm('Are you sure you want to delete this session?')) return;
    
    try {
        let sessions = JSON.parse(localStorage.getItem('saved_sessions') || '[]');
        sessions = sessions.filter(s => s.id !== sessionId);
        localStorage.setItem('saved_sessions', JSON.stringify(sessions));
        
        showSuccess('Session deleted successfully');
        openLoadSessionModal(); // Refresh the list
        
    } catch (e) {
        console.error('Error deleting session:', e);
       showError('Failed to delete session');
    }
}

function clearAllSessions() {
    if (!confirm("⚠️ Are you sure you want to delete ALL saved sessions? This cannot be undone!")) return;
    
    try {
        localStorage.removeItem('saved_sessions');
       showSuccess('All sessions cleared!');
        closeLoadSessionModal();
    } catch (e) {
        console.error('Error clearing sessions:', e);
       showError('Failed to clear sessions');
    }
}

// ===================================
// NAVIGATION
// ===================================
function startStudySession() {

    const syllabusExists = localStorage.getItem('syllabusData');
    const paperExists = localStorage.getItem('paperData');

    if (!syllabusExists && !paperExists) {
        alert("⚠️ Please upload Syllabus first!");
        return;
    }

    // ✅ IMPORTANT
    hasUnsavedChanges = false;
    sessionDirty = false;

    localStorage.setItem('studySessionActive', 'true');
    window.location.href = 'study.html';
}


function startQuizSetup() {

    const syllabusExists = localStorage.getItem('syllabusData');
    const paperExists = localStorage.getItem('paperData');

    if (!syllabusExists && !paperExists) {
        alert("⚠️ Please upload Syllabus first!");
        return;
    }

    window.location.href = 'quiz.html';
}


// ===================================
// DEV MODAL
// ===================================
function toggleDevModal() {
    const modal = document.getElementById('dev-modal');
    if (modal.classList.contains('hidden')) {
        modal.classList.remove('hidden');
        lucide.createIcons();
    } else {
        modal.classList.add('hidden');
    }
}
// ============================================
// TOAST NOTIFICATION SYSTEM
// ============================================

function showError(message) {
    showToast(message, 'error');
}

function showSuccess(message) {
    showToast(message, 'success');
}

function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    const colors = {
        error: 'bg-red-500',
        success: 'bg-green-500',
        info: 'bg-blue-500'
    };
    const icons = {
        error: 'alert-circle',
        success: 'check-circle',
        info: 'info'
    };
    
    toast.className = `fixed top-4 right-4 z-50 ${colors[type]} text-white px-6 py-4 rounded-xl shadow-2xl flex items-center gap-3 animate-fade-in`;
    toast.innerHTML = `
        <i data-lucide="${icons[type]}" class="w-5 h-5"></i>
        <span>${message}</span>
        <button onclick="this.parentElement.remove()" class="ml-2 hover:opacity-70">
            <i data-lucide="x" class="w-4 h-4"></i>
        </button>
    `;
    
    document.body.appendChild(toast);
    lucide.createIcons();
    
    setTimeout(() => toast.remove(), 5000);
}
// ============================================
// KEYBOARD SHORTCUTS
// ============================================

document.addEventListener('keydown', (e) => {
    // Ctrl/Cmd + S to save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        openSaveSessionModal();
    }
    
    // Escape to close modals
    if (e.key === 'Escape') {
        closeSaveSessionModal();
        closeLoadSessionModal();
        const devModal = document.getElementById('dev-modal');
        if (devModal && !devModal.classList.contains('hidden')) {
            toggleDevModal();
        }
    }
});
// ============================================
// CUSTOM EXIT CONFIRMATION MODAL
// ============================================

function showExitModal() {
    // Remove existing modal if any
    const existingModal = document.getElementById('exit-confirm-modal');
    if (existingModal) existingModal.remove();
    
    const modalHTML = `
        <div id="exit-confirm-modal" class="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 backdrop-blur-lg p-4 animate-fade-in">
            <div class="glass-card p-8 rounded-3xl shadow-2xl max-w-lg w-full relative animate-scale-in border-2 border-red-500/50">
                
                <!-- Warning Icon -->
                <div class="w-20 h-20 bg-gradient-to-br from-red-500 to-orange-500 rounded-full flex items-center justify-center mx-auto mb-6 animate-pulse">
                    <i data-lucide="alert-triangle" class="w-10 h-10 text-white"></i>
                </div>

                <!-- Title -->
                <h2 class="text-3xl font-black text-center mb-3 bg-clip-text text-transparent bg-gradient-to-r from-red-400 to-orange-400">
                    Wait! Don't Leave Yet ⚠️
                </h2>
                <p class="text-center text-gray-300 mb-6">Your progress may not be saved!</p>

                <!-- Save Instructions -->
                <div class="bg-gradient-to-br from-blue-950/50 to-purple-950/50 rounded-xl p-5 mb-6 border border-blue-900/30">
                    <h3 class="text-lg font-bold text-blue-400 mb-3 flex items-center gap-2">
                        <i data-lucide="info" class="w-5 h-5"></i>
                        💾 How to Save Your Progress:
                    </h3>
                    <ol class="space-y-3 text-sm text-gray-200">
                        <li class="flex items-start gap-3">
                            <span class="w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs">1</span>
                            <div>
                                <p class="font-bold text-blue-300">Press <kbd class="px-2 py-1 bg-gray-800 rounded border border-gray-600 font-mono text-xs">Ctrl + S</kbd></p>
                                <p class="text-xs text-gray-400 mt-1">Or click the "Save Session" button at the top</p>
                            </div>
                        </li>
                        <li class="flex items-start gap-3">
                            <span class="w-6 h-6 bg-purple-600 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs">2</span>
                            <div>
                                <p class="font-bold text-purple-300">Give your session a name</p>
                                <p class="text-xs text-gray-400 mt-1">Example: "Math Sem 3" or "Physics Ch 1-5"</p>
                            </div>
                        </li>
                        <li class="flex items-start gap-3">
                            <span class="w-6 h-6 bg-green-600 rounded-full flex items-center justify-center flex-shrink-0 font-bold text-xs">3</span>
                            <div>
                                <p class="font-bold text-green-300">Click "Save Session"</p>
                                <p class="text-xs text-gray-400 mt-1">Your progress will be safely stored!</p>
                            </div>
                        </li>
                    </ol>
                </div>

                <!-- Warning Message -->
                <div class="bg-red-950/50 border border-red-800 rounded-xl p-4 mb-6">
                    <p class="text-sm text-red-300 flex items-start gap-2">
                        <i data-lucide="alert-circle" class="w-5 h-5 flex-shrink-0 mt-0.5"></i>
                        <span><strong>If you leave without saving:</strong> All uploaded files and progress will be permanently lost!</span>
                    </p>
                </div>

                <!-- Action Buttons -->
                <div class="flex gap-3">
                    <button onclick="saveBeforeExit()" class="flex-1 py-4 bg-gradient-to-r from-green-600 to-emerald-600 hover:from-green-500 hover:to-emerald-500 text-white font-bold rounded-xl transition-all btn-hover shadow-lg shadow-green-500/30 flex items-center justify-center gap-2">
                        <i data-lucide="save" class="w-5 h-5"></i>
                        Save & Stay
                    </button>
                    <button onclick="forceLeave()" class="flex-1 py-4 bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white font-bold rounded-xl transition-all btn-hover shadow-lg shadow-red-500/30 flex items-center justify-center gap-2">
                        <i data-lucide="x-circle" class="w-5 h-5"></i>
                        Leave Anyway
                    </button>
                </div>

                <button onclick="closeExitModal()" class="absolute top-4 right-4 text-gray-400 hover:text-white transition-colors p-2 hover:bg-gray-700/50 rounded-lg">
                    <i data-lucide="x" class="w-6 h-6"></i>
                </button>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', modalHTML);
    lucide.createIcons();
}

function closeExitModal() {
    const modal = document.getElementById('exit-confirm-modal');
    if (modal) modal.remove();
}

function saveBeforeExit() {
    closeExitModal();
    openSaveSessionModal();
}

function forceLeave() {
    hasUnsavedChanges = false; // Disable warning
    closeExitModal();
    showSuccess('You can close the tab now. Progress was not saved.');
}

// ============================================
// BROWSER CLOSE/NAVIGATION WARNING
// ============================================

// Track if user is navigating via internal links
let isInternalNavigation = false;

// Mark internal navigation attempts
document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (link && link.href && (link.href.includes('.html') || link.onclick)) {
        isInternalNavigation = true;
    }
});



// Intercept browser back/forward/refresh with custom modal
window.addEventListener('beforeunload', (e) => {
    if (hasUnsavedChanges && (syllabusFile || paperFile || progress > 0)) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes.';
        return e.returnValue;
    }
});

function restoreDashboardStatus() {
    // ===== SYLLABUS =====
    const syllabusStr = localStorage.getItem('syllabusData');
    if (syllabusStr) {
        const syllabus = JSON.parse(syllabusStr);

        document.getElementById('syllabus-status').innerHTML = `
            <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                <i data-lucide="check-circle" class="w-4 h-4"></i>
                ${syllabus.fileName.length > 20 
                    ? syllabus.fileName.substring(0, 17) + '...' 
                    : syllabus.fileName}
            </span>
        `;

        document.getElementById('drop-syllabus')
            .classList.add('border-green-500', 'bg-green-50', 'dark:bg-green-900/10');
    }

    // ===== PAPER (optional but clean) =====
    const paperStr = localStorage.getItem('paperData');
    if (paperStr) {
        const paper = JSON.parse(paperStr);

        document.getElementById('paper-status').innerHTML = `
            <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                <i data-lucide="check-circle" class="w-4 h-4"></i>
                ${paper.fileName.length > 20 
                    ? paper.fileName.substring(0, 17) + '...' 
                    : paper.fileName}
            </span>
        `;

        document.getElementById('drop-paper')
            .classList.add('border-green-500', 'bg-green-50', 'dark:bg-green-900/10');
    }

    lucide.createIcons();
}

document.addEventListener('DOMContentLoaded', () => {

    // ---------- SYLLABUS ----------
    if (localStorage.getItem('syllabusUploaded') === 'true') {
        const name = localStorage.getItem('syllabusName') || 'Uploaded';

        document.getElementById('syllabus-status').innerHTML = `
            <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                <i data-lucide="check-circle" class="w-4 h-4"></i>
                ${name}
            </span>
        `;
    }

    // ---------- PAPER ----------
    if (localStorage.getItem('paperUploaded') === 'true') {
        const name = localStorage.getItem('paperName') || 'Uploaded';

        document.getElementById('paper-status').innerHTML = `
            <span class="text-green-400 flex items-center gap-2">
                <i data-lucide="check-circle"></i> ${name}
            </span>
        `;
    }

    lucide.createIcons();
});

// ===================================
// INITIALIZATION - Add this to the END of Script.js
// ===================================

// Proper initialization on page load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Diplohub initializing...');
    
    // Initialize database
    await window.diplohubDB.init();
    
    // Initialize Lucide icons
    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }
    
    // Load and restore progress
    await loadProgress();
    
    // Restore dashboard status (syllabus/paper indicators)
    restoreDashboardStatus();
    
    // Check for unsaved changes warning
    const hasData = localStorage.getItem('syllabusData') || 
                    localStorage.getItem('paperData') || 
                    (progress > 0);
    
    if (hasData) {
        hasUnsavedChanges = true;
    }
    
    console.log('✅ Diplohub ready!');
    console.log('📊 Current progress:', Math.round(progress) + '%');
});

// ===================================
// IMPROVED ERROR HANDLING
// ===================================

// Global error handler
window.addEventListener('error', (e) => {
    console.error('Global error:', e.error);
    showError('An unexpected error occurred. Please refresh the page.');
});

// Handle promise rejections
window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled promise rejection:', e.reason);
    showError('A background operation failed. Please try again.');
});

// ===================================
// IMPROVED FILE PROCESSING
// ===================================

async function processFile(file, type) {
    // Validate file type
    const allowedTypes = {
        'syllabus': ['application/pdf'],
        'paper': ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg']
    };
    
    if (!allowedTypes[type].includes(file.type)) {
        showError(`Invalid file type. ${type === 'syllabus' ? 'PDF only for syllabus.' : 'PDF or image files only.'}`);
        return;
    }
    
    // Check file size (5MB limit)
    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
        showError(`File too large! Max 5MB. Your file: ${(file.size / 1024 / 1024).toFixed(2)}MB`);
        return;
    }
    
    // Show loading indicator
    const statusElement = document.getElementById(`${type}-status`);
    statusElement.innerHTML = `<span class="text-blue-400 flex items-center gap-2"><i data-lucide="loader" class="w-4 h-4 animate-spin"></i> Processing...</span>`;
    lucide.createIcons();
    
    try {
        if (type === 'syllabus') {
            // Extract text from PDF
            const text = await extractTextFromPDF(file);
            
            if (!text || text.trim().length < 30) {
                throw new Error('Could not extract readable text from PDF. Please ensure the PDF contains selectable text (not just images).');
            }
            
            // Save syllabus data
            const syllabusData = {
                text: text,
                fileName: file.name,
                uploadDate: new Date().toISOString()
            };
            
            await window.diplohubDB.saveSyllabus(syllabusData);
            syllabusFile = file;
            
            // Update UI
            statusElement.innerHTML = `
                <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                    <i data-lucide="check-circle" class="w-4 h-4"></i>
                    ${file.name.length > 20 ? file.name.substring(0, 17) + '...' : file.name}
                </span>
            `;
            
            document.getElementById('ai-msg').classList.remove('hidden');
            document.getElementById('drop-syllabus').classList.add(
                'border-green-500',
                'bg-green-50',
                'dark:bg-green-900/10'
            );
            
            hasUnsavedChanges = true;
            showSuccess('✅ Syllabus uploaded successfully!');
            
        } else {
            // Process paper (image or PDF)
            const reader = new FileReader();
            
            reader.onload = async (e) => {
                const base64 = e.target.result.split(',')[1];
                
                const paperData = {
                    base64: base64,
                    mime: file.type,
                    fileName: file.name,
                    uploadDate: new Date().toISOString()
                };
                
                await window.diplohubDB.savePaper(paperData);
                paperFile = file;
                paperBase64 = base64;
                paperMime = file.type;
                
                // Update UI
                statusElement.innerHTML = `
                    <span class="text-green-500 bg-green-100 dark:bg-green-900/30 px-3 py-1 rounded-full flex items-center gap-2 text-sm">
                        <i data-lucide="check-circle" class="w-4 h-4"></i>
                        ${file.name.length > 20 ? file.name.substring(0, 17) + '...' : file.name}
                    </span>
                `;
                
                document.getElementById('drop-paper').classList.add(
                    'border-green-500',
                    'bg-green-50',
                    'dark:bg-green-900/10'
                );
                
                hasUnsavedChanges = true;
                showSuccess('✅ Paper uploaded successfully!');
                checkWarning();
                lucide.createIcons();
            };
            
            reader.onerror = () => {
                throw new Error('Failed to read file');
            };
            
            reader.readAsDataURL(file);
        }
        
        checkWarning();
        lucide.createIcons();
        
    } catch (error) {
        console.error('File processing error:', error);
        showError(error.message || 'Failed to process file. Please try again.');
        
        // Reset status
        statusElement.innerHTML = type === 'syllabus' 
            ? `<span class="text-red-500 bg-red-50 dark:bg-red-900/20 px-3 py-1 rounded-full flex items-center gap-2 text-sm"><i data-lucide="x-circle" class="w-4 h-4"></i> Not Uploaded</span>`
            : `<span class="text-gray-400 bg-gray-100 dark:bg-gray-800 px-3 py-1 rounded-full flex items-center gap-2 text-sm"><i data-lucide="minus-circle" class="w-4 h-4"></i> None</span>`;
        
        lucide.createIcons();
    }
sessionDirty = true;
}

// ===================================
// PDF TEXT EXTRACTION IMPROVEMENTS
// ===================================

async function extractTextFromPDF(file) {
    try {
        const pdfjsLib = window['pdfjs-dist/build/pdf'];
        
        if (!pdfjsLib) {
            throw new Error('PDF.js library not loaded');
        }
        
        pdfjsLib.GlobalWorkerOptions.workerSrc = 
            'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/2.6.347/pdf.worker.min.js';

        const arrayBuffer = await file.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        
        let fullText = '';
        
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i);
            const content = await page.getTextContent();
            const pageText = content.items.map(item => item.str).join(' ');
            fullText += pageText + '\n\n';
        }
        
        return fullText.trim();
        
    } catch (error) {
        console.error('PDF extraction error:', error);
        throw new Error('Failed to extract text from PDF. Make sure the PDF is not password-protected and contains selectable text.');
    }
}

// ===================================
// IMPROVED SESSION MANAGEMENT
// ===================================

async function saveSession() {
    const name = document.getElementById('session-name-input').value.trim();
    
    if (!name) {
        showError('Please enter a session name');
        document.getElementById('session-name-input').focus();
        return;
    }
    
    if (name.length > 50) {
        showError('Session name too long (max 50 characters)');
        return;
    }
    
    try {
        const syllabusData = await window.diplohubDB.getSyllabus();
        const paperData = await window.diplohubDB.getPaper();
        const currentProgress = await window.diplohubDB.getProgress();
        
        if (!syllabusData && !paperData && currentProgress === 0) {
            showError('Nothing to save! Upload files or make progress first.');
            return;
        }
        
        const session = {
            id: Date.now(),
            name: name,
            syllabusData: syllabusData,
            paperData: paperData,
            progress: currentProgress,
            dateCreated: new Date().toLocaleString(),
            dateModified: new Date().toLocaleString()
        };
        
        await window.diplohubDB.saveSession(session);
        
        hasUnsavedChanges = false;
        closeSaveSessionModal();
        showSuccess(`✅ Session "${name}" saved successfully!`);
        
    } catch (error) {
        console.error('Save session error:', error);
        showError('Failed to save session. Please try again.');
    }
sessionDirty = false;
}

// ===================================
// STORAGE SPACE MONITOR
// ===================================

function checkStorageSpace() {
    try {
        const info = window.diplohubDB.getStorageInfo();
        console.log('💾 Storage used:', info.used, '/', info.available);
        
        // Warn if approaching limit (rough estimate)
        const usedMB = parseFloat(info.used);
        if (usedMB > 4) {
            showToast('⚠️ Storage space running low. Consider clearing old sessions.', 'warning');
        }
    } catch (e) {
        console.error('Storage check error:', e);
    }
}

// Run storage check periodically
setInterval(checkStorageSpace, 60000); // Every minute

// ===================================
// NAVIGATION TO AI CHAT
// ===================================
function openAIChat() {
    window.location.href = 'home.html';
}

document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Diplohub initializing...');

    await window.diplohubDB.init();

    if (typeof lucide !== 'undefined') {
        lucide.createIcons();
    }

    // ✅ ONLY THIS
    await loadProgress();

    restoreDashboardStatus();

    console.log('✅ Diplohub ready!');
    console.log('📊 Current progress:', Math.round(progress) + '%');
});