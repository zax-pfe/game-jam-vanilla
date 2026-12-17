const RECORD_KEY = "hoho-best-score";
const SCORES_KEY = "hoho-high-scores";
const SCORE_LIMIT = 10;

export function readHighScores() {
  const scores = [];
  try {
    const saved = JSON.parse(localStorage.getItem(SCORES_KEY) ?? "[]");
    if (Array.isArray(saved)) scores.push(...saved.filter(score => Number.isFinite(score) && score > 0));
  } catch {
    // Un historique manquant ou illisible ne bloque pas la partie.
  }
  try {
    const previousBest = Number(localStorage.getItem(RECORD_KEY));
    if (Number.isFinite(previousBest) && previousBest > 0 && !scores.includes(previousBest)) {
      scores.push(previousBest);
    }
  } catch {
    // Le stockage peut être désactivé.
  }
  return scores.sort((a, b) => b - a).slice(0, SCORE_LIMIT);
}

export function recordScore(score) {
  const scores = readHighScores();
  const previousBest = scores[0] ?? 0;
  const newRecord = score > previousBest;
  if (score > 0) {
    scores.push(score);
    scores.sort((a, b) => b - a);
    try {
      localStorage.setItem(SCORES_KEY, JSON.stringify(scores.slice(0, SCORE_LIMIT)));
      if (newRecord) localStorage.setItem(RECORD_KEY, String(score));
    } catch {
      // Le bilan reste disponible même sans stockage.
    }
  }
  return { best: Math.max(previousBest, score), newRecord };
}
