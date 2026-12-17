import Axis from "./axis.js";

export const SCORE_LIMIT = 10;

const GAME_ID = "Hohoholyshit-932f76e5-925d-4168-bcd8-75ac15618cdf";

function getLeaderboard() {
  return Axis.createLeaderboard({ id: GAME_ID });
}

export async function getTopScores() {
  const scores = await getLeaderboard().getScores();
  return scores
    .filter(({ username, value }) => typeof username === "string" && username.trim() && isRankableScore(value))
    .slice(0, SCORE_LIMIT);
}

export function isRankableScore(value) {
  return Number.isFinite(value) && value >= 0;
}

export function qualifyingPlace(scores, value) {
  const place = scores.filter(score => score.value >= value).length + 1;
  return isRankableScore(value) && place <= SCORE_LIMIT ? place : null;
}

export async function postScore(score) {
  const leaderboard = getLeaderboard();
  await leaderboard.postScore(score);
  const scores = await leaderboard.getScores();
  if (!scores.some(saved => saved.entryId === score.entryId)) {
    throw new Error("Impossible de confirmer le score dans le classement Axis.");
  }
}
