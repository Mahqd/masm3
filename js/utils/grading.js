// Strict medical spelling & abbreviation grading utilities
// Tolerates case differences & extra whitespace, NEVER fuzzy-accepts real misspellings.

export function normalizeAnswer(str) {
  return String(str ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2010-\u2015]/g, '-')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Grade anatomical/medical spelling strictly against accepted textbook forms.
 * Returns { isCorrect: boolean, normalized: string }
 */
export function gradeMedicalSpelling(input, acceptedList) {
  const norm = normalizeAnswer(input);
  if (!norm) return { isCorrect: false, normalized: '' };
  const acceptedSet = new Set(
    (acceptedList || []).map((x) => normalizeAnswer(x)).filter(Boolean)
  );
  return { isCorrect: acceptedSet.has(norm), normalized: norm };
}

/**
 * Grade Abbreviation -> Full Term writing test (Mode C).
 * Accepts ANY single valid textbook full term OR multiple valid meanings joined
 * with '/', ';', ',', or 'or' (every listed part must be a valid meaning).
 */
export function gradeAbbreviationFullTerm(input, abbrItem) {
  const norm = normalizeAnswer(input);
  if (!norm) return { isCorrect: false, normalized: '' };
  const validList = (abbrItem.full_terms || []).map((t) => normalizeAnswer(t));
  const validSet = new Set(validList);

  if (validSet.has(norm)) {
    return { isCorrect: true, normalized: norm };
  }

  // Allow typing variants without hyphens/periods ONLY when exact letters & words match
  // e.g. "US Food and Drug Administration" for "U.S. Food and Drug Administration"
  const stripDots = (s) => s.replace(/\./g, '').replace(/\s+/g, ' ').trim();
  const validNoDots = new Set(validList.map(stripDots));
  if (validNoDots.has(stripDots(norm))) {
    return { isCorrect: true, normalized: norm };
  }

  // Check if student wrote multiple valid meanings together (for multi-meaning items)
  if (validList.length > 1) {
    const parts = norm
      .split(/\s*(?:\/|;|\bor\b)\s*/i)
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length >= 2 && parts.every((p) => validSet.has(p) || validNoDots.has(stripDots(p)))) {
      return { isCorrect: true, normalized: norm };
    }
  }

  return { isCorrect: false, normalized: norm };
}

/**
 * Grade Full Term -> Abbreviation reverse writing test (Mode D).
 * Accepts ANY textbook-approved variant (e.g., BP or B/P, C-section or CS, Hb/Hgb/hgb).
 */
export function gradeAbbreviationCode(input, abbrItem) {
  const norm = normalizeAnswer(input);
  if (!norm) return { isCorrect: false, normalized: '' };
  const variants = (abbrItem.variants || [abbrItem.abbr]).map((v) => normalizeAnswer(v));
  const validSet = new Set(variants);
  return { isCorrect: validSet.has(norm), normalized: norm };
}
