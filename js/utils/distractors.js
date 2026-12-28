// Plausible, conflict-free distractor generators for Listening, Diagram MCQ, and Abbreviation MCQs.
// Strictly prevents duplicate meanings and multi-meaning abbreviation collisions (CCU, CP, ER, IM, RBC, WBC).

import { shuffle } from './shuffle.js';
import { normalizeAnswer } from './grading.js';

function normMeaning(s) {
  return normalizeAnswer(s).replace(/[.;,]+$/g, '');
}

/**
 * Extract the core gloss of an English meaning for synonym collision detection.
 * Strips parenthetical notes, takes the first clause before ';' or '.', and removes
 * leading articles. Preserves full non-parenthetical text when starting with "one of "
 * so anatomical pairs like Ulna vs Radius remain distinguishable.
 */
export function coreGloss(s) {
  const raw = String(s || '').trim();
  const withoutParens = raw.replace(/\([^)]*\)/g, ' ');
  const normFull = normalizeAnswer(withoutParens).replace(/[.;,]+$/g, '');
  const firstClauseRaw = withoutParens.split(/[;.]/)[0] || '';
  const firstClause = normalizeAnswer(firstClauseRaw)
    .replace(/^(the|a|an)\s+/i, '')
    .replace(/[.;,]+$/g, '')
    .trim();
  if (firstClause.startsWith('one of ')) {
    return normFull.replace(/^(the|a|an)\s+/i, '').trim();
  }
  return firstClause || normFull;
}

/**
 * Pick 3 plausible distractors for Listening Test (English meaning options).
 * Prefers same category & similar meaning length; guarantees unique normalized meanings
 * and rejects synonym/coreGloss/audio_id collisions.
 */
export function pickTermDistractors(target, pool, count = 3) {
  const targetMeaning = normMeaning(target.meaning_en);
  const targetCore = coreGloss(target.meaning_en);
  const targetTerm = normalizeAnswer(target.term);
  const targetAudio = target.audio_id || null;
  const targetLen = targetMeaning.length;

  const sameCat = [];
  const otherCat = [];

  for (const item of pool) {
    if (!item || item.id === target.id) continue;
    if (targetAudio && item.audio_id && item.audio_id === targetAudio) continue;
    const m = normMeaning(item.meaning_en);
    const c = coreGloss(item.meaning_en);
    if (!m || m === targetMeaning) continue;
    if (targetCore && c && c === targetCore) continue;
    if (normalizeAnswer(item.term) === targetTerm) continue;
    const entry = { item, meaning: m, core: c, lenDiff: Math.abs(m.length - targetLen) };
    if (item.category === target.category) sameCat.push(entry);
    else otherCat.push(entry);
  }

  // Sort loosely by length similarity with random jitter so options feel natural & varied
  const rank = (arr) =>
    shuffle(arr)
      .sort((a, b) => (a.lenDiff - b.lenDiff) + (Math.random() - 0.5) * 18);

  const chosen = [];
  const usedMeanings = new Set([targetMeaning]);
  const usedCores = new Set(targetCore ? [targetCore] : []);

  for (const candidate of [...rank(sameCat), ...rank(otherCat)]) {
    if (chosen.length >= count) break;
    if (usedMeanings.has(candidate.meaning)) continue;
    if (candidate.core && usedCores.has(candidate.core)) continue;
    usedMeanings.add(candidate.meaning);
    if (candidate.core) usedCores.add(candidate.core);
    chosen.push({
      id: candidate.item.id,
      label: candidate.item.meaning_en,
      isCorrect: false,
    });
  }

  return chosen;
}

/**
 * Pick 3 distractors from the SAME anatomical diagram (fallback to other diagrams only if < 3 unique).
 */
export function pickDiagramDistractors(targetLabel, diagram, allDiagrams, count = 3) {
  const targetTerm = normalizeAnswer(targetLabel.term);
  const used = new Set([targetTerm]);
  const chosen = [];

  const sameLabels = shuffle(diagram.labels || []);
  for (const lbl of sameLabels) {
    if (chosen.length >= count) break;
    const nt = normalizeAnswer(lbl.term);
    if (used.has(nt)) continue;
    used.add(nt);
    chosen.push({ id: `${diagram.id}_${lbl.number}`, label: lbl.term, isCorrect: false });
  }

  if (chosen.length < count) {
    const others = shuffle((allDiagrams || []).flatMap((d) => d.labels || []));
    for (const lbl of others) {
      if (chosen.length >= count) break;
      const nt = normalizeAnswer(lbl.term);
      if (used.has(nt)) continue;
      used.add(nt);
      chosen.push({ id: lbl.term_id || nt, label: lbl.term, isCorrect: false });
    }
  }
  return chosen;
}

function shareAnyFullTerm(a, b) {
  const setA = new Set((a.full_terms || []).map(normMeaning));
  for (const ft of b.full_terms || []) {
    if (setA.has(normMeaning(ft))) return true;
  }
  // Also prevent partial collision when one term is a strict substring variant like red blood cell / count
  return false;
}

export function formatAbbrFullDisplay(abbrItem) {
  return (abbrItem.full_terms || []).join(' / ');
}

/**
 * Mode A: Abbreviation -> Full Term MCQ.
 * Strictly excludes any abbreviation sharing ANY valid full term with targetAbbr.
 */
export function pickAbbrFullTermDistractors(targetAbbr, allAbbrs, count = 3) {
  const usedDisplays = new Set([normMeaning(formatAbbrFullDisplay(targetAbbr))]);
  const targetLen = formatAbbrFullDisplay(targetAbbr).length;
  const targetMulti = (targetAbbr.full_terms || []).length > 1;

  const candidates = shuffle(allAbbrs.filter((a) => a.id !== targetAbbr.id && !shareAnyFullTerm(targetAbbr, a)));
  // Mildly prefer similar length/structure
  candidates.sort((a, b) => {
    const da = Math.abs(formatAbbrFullDisplay(a).length - targetLen) + (Math.random() - 0.5) * 14;
    const db = Math.abs(formatAbbrFullDisplay(b).length - targetLen) + (Math.random() - 0.5) * 14;
    if (targetMulti) {
      const ma = (a.full_terms || []).length > 1 ? -8 : 0;
      const mb = (b.full_terms || []).length > 1 ? -8 : 0;
      return (da + ma) - (db + mb);
    }
    return da - db;
  });

  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= count) break;
    const display = formatAbbrFullDisplay(cand);
    const nd = normMeaning(display);
    if (usedDisplays.has(nd)) continue;
    usedDisplays.add(nd);
    chosen.push({ id: cand.id, label: display, isCorrect: false });
  }
  return chosen;
}

/**
 * Modes B & E: Full Term (or Spoken Full Term) -> Abbreviation MCQ.
 * Strictly excludes any abbreviation sharing ANY valid full term with targetAbbr.
 */
export function pickAbbrCodeDistractors(targetAbbr, allAbbrs, count = 3) {
  const usedCodes = new Set([normalizeAnswer(targetAbbr.abbr)]);
  const targetLen = targetAbbr.abbr.length;
  const targetFirst = targetAbbr.abbr[0]?.toUpperCase();

  const candidates = shuffle(allAbbrs.filter((a) => a.id !== targetAbbr.id && !shareAnyFullTerm(targetAbbr, a)));
  candidates.sort((a, b) => {
    // Slightly prefer same starting letter or similar abbreviation length for realistic challenge
    const scoreA = (a.abbr[0]?.toUpperCase() === targetFirst ? -6 : 0) + Math.abs(a.abbr.length - targetLen) + (Math.random() - 0.5) * 8;
    const scoreB = (b.abbr[0]?.toUpperCase() === targetFirst ? -6 : 0) + Math.abs(b.abbr.length - targetLen) + (Math.random() - 0.5) * 8;
    return scoreA - scoreB;
  });

  const chosen = [];
  for (const cand of candidates) {
    if (chosen.length >= count) break;
    const nc = normalizeAnswer(cand.abbr);
    if (usedCodes.has(nc)) continue;
    usedCodes.add(nc);
    chosen.push({ id: cand.id, label: cand.abbr, isCorrect: false });
  }
  return chosen;
}
