export const TOP_RANK_SCORE = 20_000;

const RANKS = [
  [TOP_RANK_SCORE, "A", "God of Christmas"],
  [14_000, "B", "Certified Bad Santa"],
  [9_000, "C", "Bac +5 en ramonage"],
  [5_000, "D", "Alcoolique fonctionnel"],
  [2_000, "E", "Honte du pôle Nord"],
  [0, "F", "Erreur de recrutement"],
];

export function getScoreRank(score) {
  const [, rank, rankTitle] = RANKS.find(([minimum]) => score >= minimum);
  return { rank, rankTitle };
}
