// LocalStorage persistence for Masm3 (zero login required)
// Stores preferences, progress/mastery, unified mistakes (all 11 required fields), history, and resumable sessions.

const KEYS = {
  prefs: 'masm3_prefs_v1',
  progress: 'masm3_progress_v1',
  mistakes: 'masm3_mistakes_v1',
  history: 'masm3_history_v1',
  sessions: 'masm3_sessions_v1',
};

const DEFAULT_PREFS = {
  theme: 'light',
  voice: 'us-male',
  playbackRate: 1,
  libraryToggles: {
    meaningEn: true,
    meaningAr: true,
    example: true,
  },
  lastSelections: {
    listening: { chapters: ['ch1'], mode: 'all', customCount: 20 },
    imageMcq: { diagrams: ['cardiovascular'], mode: 'all', customCount: 15 },
    writing: { diagrams: ['urinary'] },
    labeling: { diagrams: ['cardiovascular'], mode: 'all', customCount: 15 },
    abbreviations: { mode: 'all', customCount: 20 },
    library: { chapters: ['all'] },
  },
};

const DEFAULT_PROGRESS = {
  practiced: {},   // id -> true
  mastered: {},    // id -> true
  totalCorrect: 0,
  totalAnswered: 0,
};

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return structuredClone(fallback);
    const parsed = JSON.parse(raw);
    return parsed ?? structuredClone(fallback);
  } catch (_) {
    return structuredClone(fallback);
  }
}

function writeJSON(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (_) {
    // Ignore storage quota errors gracefully
  }
}

const badgeListeners = new Set();

function emitMistakesChanged() {
  const count = store.getActiveMistakeCount();
  badgeListeners.forEach((cb) => cb(count));
}

export const store = {
  onMistakesChange(cb) {
    badgeListeners.add(cb);
    cb(this.getActiveMistakeCount());
    return () => badgeListeners.delete(cb);
  },

  /* ---- PREFERENCES ---- */
  getPrefs() {
    const p = readJSON(KEYS.prefs, DEFAULT_PREFS);
    return {
      ...DEFAULT_PREFS,
      ...p,
      libraryToggles: { ...DEFAULT_PREFS.libraryToggles, ...(p.libraryToggles || {}) },
      lastSelections: { ...DEFAULT_PREFS.lastSelections, ...(p.lastSelections || {}) },
    };
  },

  updatePrefs(patch) {
    const curr = this.getPrefs();
    const next = { ...curr, ...patch };
    writeJSON(KEYS.prefs, next);
    return next;
  },

  setLastSelection(testKey, sel) {
    const curr = this.getPrefs();
    curr.lastSelections = { ...curr.lastSelections, [testKey]: sel };
    writeJSON(KEYS.prefs, curr);
  },

  getLastSelection(testKey) {
    return this.getPrefs().lastSelections[testKey] || DEFAULT_PREFS.lastSelections[testKey];
  },

  /* ---- PROGRESS ---- */
  getProgress() {
    const pr = readJSON(KEYS.progress, DEFAULT_PROGRESS);
    return {
      practiced: pr.practiced || {},
      mastered: pr.mastered || {},
      totalCorrect: pr.totalCorrect || 0,
      totalAnswered: pr.totalAnswered || 0,
    };
  },

  recordAttempt(itemId, isCorrect) {
    const pr = this.getProgress();
    pr.practiced[itemId] = true;
    pr.totalAnswered += 1;
    if (isCorrect) {
      pr.totalCorrect += 1;
      pr.mastered[itemId] = true;
    } else {
      delete pr.mastered[itemId];
    }
    writeJSON(KEYS.progress, pr);
  },

  /* ---- UNIFIED MISTAKES ---- */
  getMistakesMap() {
    return readJSON(KEYS.mistakes, {});
  },

  getMistakesList({ includeMastered = false } = {}) {
    const map = this.getMistakesMap();
    const arr = Object.values(map);
    return includeMastered ? arr : arr.filter((m) => !m.mastered);
  },

  getActiveMistakeCount() {
    return this.getMistakesList().length;
  },

  recordMistake({
    testType,
    itemId,
    term,
    question,
    studentAnswer,
    correctAnswer,
    meaningEn = '',
    meaningAr = '',
    chapter = '',
    pdfPage = '',
    audioId = '',
    diagramId = '',
    diagramLabelNum = null,
    diagramTitleAr = '',
    extra = null,
  }) {
    const map = this.getMistakesMap();
    const key = `${testType}:${itemId}`;
    const existing = map[key];
    map[key] = {
      key,
      testType,
      itemId,
      term,
      question,
      studentAnswer: studentAnswer || '—',
      correctAnswer,
      meaningEn,
      meaningAr,
      chapter,
      pdfPage,
      wrongCount: (existing?.wrongCount || 0) + 1,
      audioId,
      diagramId,
      diagramLabelNum,
      diagramTitleAr,
      extra,
      updatedAt: Date.now(),
      mastered: false,
    };
    writeJSON(KEYS.mistakes, map);
    emitMistakesChanged();
  },

  markMistakeMastered(key) {
    const map = this.getMistakesMap();
    if (map[key]) {
      map[key].mastered = true;
      map[key].updatedAt = Date.now();
      writeJSON(KEYS.mistakes, map);
      emitMistakesChanged();
    }
  },

  removeMistake(key) {
    const map = this.getMistakesMap();
    if (map[key]) {
      delete map[key];
      writeJSON(KEYS.mistakes, map);
      emitMistakesChanged();
    }
  },

  clearMistakes() {
    writeJSON(KEYS.mistakes, {});
    emitMistakesChanged();
  },

  /* ---- HISTORY ---- */
  getHistory() {
    return readJSON(KEYS.history, []);
  },

  addHistory({ testType, testLabelAr, scopeLabelAr, correct, total }) {
    const list = this.getHistory();
    const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
    list.unshift({
      id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      testType,
      testLabelAr,
      scopeLabelAr,
      correct,
      total,
      percent,
      date: new Date().toISOString(),
    });
    writeJSON(KEYS.history, list.slice(0, 80));
  },

  /* ---- RESUMABLE ACTIVE SESSIONS ---- */
  getSessions() {
    return readJSON(KEYS.sessions, {});
  },

  getSession(testKey) {
    const s = this.getSessions();
    return s[testKey] || null;
  },

  saveSession(testKey, sessionData) {
    const s = this.getSessions();
    s[testKey] = { ...sessionData, savedAt: Date.now() };
    writeJSON(KEYS.sessions, s);
  },

  clearSession(testKey) {
    const s = this.getSessions();
    if (s[testKey]) {
      delete s[testKey];
      writeJSON(KEYS.sessions, s);
    }
  },

  /* ---- RESET ALL PROGRESS ---- */
  resetAllProgress() {
    writeJSON(KEYS.progress, DEFAULT_PROGRESS);
    writeJSON(KEYS.mistakes, {});
    writeJSON(KEYS.history, []);
    writeJSON(KEYS.sessions, {});
    emitMistakesChanged();
  },
};
