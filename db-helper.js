// ===================================
// DIPLOHUB - DATABASE HELPER
// Persistent Storage API Wrapper
// Browser-safe with fallback
// ===================================

// -----------------------------------
// STORAGE ADAPTER (IMPORTANT)
// -----------------------------------
const storageAPI = window.storage ?? {
    async get(key) {
        const value = localStorage.getItem(key);
        return value !== null ? { value } : null;
    },
    async set(key, value) {
        localStorage.setItem(key, value);
        return true;
    },
    async delete(key) {
        localStorage.removeItem(key);
        return true;
    },
    async list(prefix = "") {
        const keys = Object.keys(localStorage)
            .filter(k => k.startsWith(prefix));
        return { keys };
    }
};

// -----------------------------------
// DIPLOHUB DB
// -----------------------------------
window.diplohubDB = {

    async init() {
        console.log("📦 DiplohubDB initialized");
        return true;
    },

    // ===============================
    // SYLLABUS
    // ===============================
    async getSyllabus() {
        try {
            const res = await storageAPI.get("syllabusData");
            return res ? JSON.parse(res.value) : null;
        } catch (e) {
            console.error("Error getting syllabus:", e);
            return null;
        }
    },

    async saveSyllabus(data) {
        try {
            await storageAPI.set("syllabusData", JSON.stringify(data));
            return true;
        } catch (e) {
            console.error("Error saving syllabus:", e);
            return false;
        }
    },

    async deleteSyllabus() {
        try {
            await storageAPI.delete("syllabusData");
            return true;
        } catch (e) {
            console.error("Error deleting syllabus:", e);
            return false;
        }
    },

    // ===============================
    // PAPER
    // ===============================
    async getPaper() {
        try {
            const res = await storageAPI.get("paperData");
            return res ? JSON.parse(res.value) : null;
        } catch (e) {
            console.error("Error getting paper:", e);
            return null;
        }
    },

    async savePaper(data) {
        try {
            await storageAPI.set("paperData", JSON.stringify(data));
            return true;
        } catch (e) {
            console.error("Error saving paper:", e);
            return false;
        }
    },

    async deletePaper() {
        try {
            await storageAPI.delete("paperData");
            return true;
        } catch (e) {
            console.error("Error deleting paper:", e);
            return false;
        }
    },

    // ===============================
    // PROGRESS
    // ===============================
    async getProgress() {
        try {
            const res = await storageAPI.get("progress");
            return res ? Number(res.value) : 0;
        } catch (e) {
            console.error("Error getting progress:", e);
            return 0;
        }
    },

    async saveProgress(progress) {
        try {
            const val = Math.max(0, Math.min(100, progress));
            await storageAPI.set("progress", val.toString());
            return true;
        } catch (e) {
            console.error("Error saving progress:", e);
            return false;
        }
    },

    // ===============================
    // SESSIONS
    // ===============================
    async getSessions() {
        try {
            const res = await storageAPI.get("saved_sessions");
            return res ? JSON.parse(res.value) : [];
        } catch (e) {
            console.error("Error getting sessions:", e);
            return [];
        }
    },

    async saveAllSessions(sessions) {
        try {
            await storageAPI.set("saved_sessions", JSON.stringify(sessions));
            return true;
        } catch (e) {
            console.error("Error saving sessions:", e);
            return false;
        }
    },

    async saveSession(session) {
        try {
            const sessions = await this.getSessions();
            const idx = sessions.findIndex(s => s.id === session.id);

            if (idx !== -1) sessions[idx] = session;
            else sessions.push(session);

            return await this.saveAllSessions(sessions);
        } catch (e) {
            console.error("Error saving session:", e);
            return false;
        }
    },

    async deleteSession(sessionId) {
        try {
            const sessions = await this.getSessions();
            const filtered = sessions.filter(s => s.id !== sessionId);
            return await this.saveAllSessions(filtered);
        } catch (e) {
            console.error("Error deleting session:", e);
            return false;
        }
    },

    async clearAllSessions() {
        try {
            await storageAPI.delete("saved_sessions");
            return true;
        } catch (e) {
            console.error("Error clearing sessions:", e);
            return false;
        }
    },

    // ===============================
    // SESSION HISTORY
    // ===============================
    async getSessionHistory() {
        try {
            const res = await storageAPI.get("sessionHistory");
            return res ? JSON.parse(res.value) : [];
        } catch (e) {
            console.error("Error getting session history:", e);
            return [];
        }
    },

    async saveSessionHistory(history) {
        try {
            await storageAPI.set("sessionHistory", JSON.stringify(history));
            return true;
        } catch (e) {
            console.error("Error saving session history:", e);
            return false;
        }
    },

    // ===============================
    // FLAGS
    // ===============================
    async getCurrentSessionId() {
        try {
            const res = await storageAPI.get("currentSessionId");
            return res ? res.value : null;
        } catch (e) {
            console.error("Error getting current session ID:", e);
            return null;
        }
    },

    async setCurrentSessionId(id) {
        try {
            await storageAPI.set("currentSessionId", id || "");
            return true;
        } catch (e) {
            console.error("Error setting current session ID:", e);
            return false;
        }
    },

    async getStudySessionActive() {
        try {
            const res = await storageAPI.get("studySessionActive");
            return res ? res.value === "true" : false;
        } catch (e) {
            console.error("Error getting study session active:", e);
            return false;
        }
    },

    async setStudySessionActive(active) {
        try {
            await storageAPI.set("studySessionActive", active.toString());
            return true;
        } catch (e) {
            console.error("Error setting study session active:", e);
            return false;
        }
    },

    // ===============================
    // CLEAR EVERYTHING
    // ===============================
    async clearAll() {
        try {
            await storageAPI.delete("syllabusData");
            await storageAPI.delete("paperData");
            await storageAPI.delete("progress");
            await storageAPI.delete("saved_sessions");
            await storageAPI.delete("sessionHistory");
            await storageAPI.delete("currentSessionId");
            await storageAPI.delete("studySessionActive");
            return true;
        } catch (e) {
            console.error("Error clearing all data:", e);
            return false;
        }
    },

    // ===============================
    // STORAGE INFO
    // ===============================
    async getStorageInfo() {
        try {
            const res = await storageAPI.list();
            return {
                keyCount: res.keys.length,
                keys: res.keys
            };
        } catch (e) {
            console.error("Error getting storage info:", e);
            return { keyCount: 0, keys: [] };
        }
    }
};

// Auto init
if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
        window.diplohubDB.init();
    });
} else {
    window.diplohubDB.init();
}
