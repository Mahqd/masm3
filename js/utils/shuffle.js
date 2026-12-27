// Fisher-Yates shuffle & deduplication helpers

export function shuffle(arr) {
  const copy = Array.isArray(arr) ? arr.slice() : [];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function dedupeById(items, keyFn = (x) => x.id) {
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const k = keyFn(item);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(item);
    }
  }
  return out;
}

export function sample(arr, count) {
  return shuffle(arr).slice(0, Math.max(0, Math.min(count, arr.length)));
}
