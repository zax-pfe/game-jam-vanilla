const RANKS = [
  [3800, "A", "God of Christmas"],
  [2600, "B", "Certified Bad Santa"],
  [1700, "C", "Bac +5 en ramonage"],
  [950, "D", "Alcoolique fonctionnel"],
  [400, "E", "Honte du pôle Nord"],
  [0, "F", "Erreur de recrutement"],
];

export function getScoreRank(score) {
  const [, rank, rankTitle] = RANKS.find(([minimum]) => score >= minimum);
  return { rank, rankTitle };
}
