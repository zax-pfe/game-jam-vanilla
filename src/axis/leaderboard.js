import Axis from "./axis.js";

export const SCORE_LIMIT = 10;

const GAME_ID = "Hohoholyshit-932f76e5-925d-4168-bcd8-75ac15618cdf";

function getLeaderboard() {
  return Axis.createLeaderboard({ id: GAME_ID });
}

function validEntry(score) {
  return typeof score?.username === "string" && score.username.trim().length > 0 && isRankableScore(score.value);
}

function repairBrowserScores() {
  const raw = localStorage.getItem(GAME_ID);
  if (raw === null) return false;
  let scores;
  try {
    scores = JSON.parse(raw);
  } catch {
    scores = null;
  }
  const valid = Array.isArray(scores) ? scores.filter(validEntry) : [];
  if (Array.isArray(scores) && valid.length === scores.length) return false;
  localStorage.setItem(`${GAME_ID}:recovery`, raw);
  localStorage.setItem(GAME_ID, JSON.stringify(valid));
  return true;
}

async function withScoreStorage(operation) {
  const leaderboard = getLeaderboard();
  try {
    return await operation(leaderboard);
  } catch (error) {
    // Axis lit et trie le JSON local avant de le retourner. Une entrée abîmée peut bloquer tout le classement.
    if (leaderboard.ipcRenderer || !(error instanceof TypeError || error instanceof SyntaxError)) throw error;
    if (!repairBrowserScores()) throw error;
    return operation(leaderboard);
  }
}

export async function getTopScores() {
  const scores = await withScoreStorage(leaderboard => leaderboard.getScores());
  return scores.filter(validEntry).slice(0, SCORE_LIMIT);
}

export function isRankableScore(value) {
  return Number.isFinite(value) && value >= 0;
}

export function qualifyingPlace(scores, value) {
  const place = scores.filter(score => score.value >= value).length + 1;
  return isRankableScore(value) && place <= SCORE_LIMIT ? place : null;
}

export async function postScore(score) {
  await withScoreStorage(leaderboard => leaderboard.postScore(score));
  const scores = await withScoreStorage(leaderboard => leaderboard.getScores());
  if (!scores.some(saved => saved?.entryId === score.entryId)) {
    throw new Error("Impossible de confirmer le score dans le classement Axis.");
  }
}
