import { SCORE_LIMIT } from "../../axis/leaderboard.js";

// Faux classement pour régler l'écran, affiché seulement par « npm run dev ». Rien n'est envoyé à Axis.
// Mettre à false pour voir le vrai classement en développement.
export const USE_TEST_SCORES = import.meta.env.DEV && true;

const NAMES = [
  "Rudolf", "MamanNoel", "Lutin42", "Vixen", "GrincheuX",
  "PainDepice", "Cupidon", "Bonhomme", "Givre", "Houx",
];

/** Dix scores différents, tirés au hasard et triés du meilleur au moins bon. */
export function createTestScores() {
  let value = 1200 + Math.floor(Math.random() * 400);
  return NAMES.slice(0, SCORE_LIMIT).map((username) => {
    value += 150 + Math.floor(Math.random() * 900);
    return { username, value };
  }).sort((a, b) => b.value - a.value);
}
