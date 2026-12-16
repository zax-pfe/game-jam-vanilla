import { GAME_CONFIG } from "./config.js";

const PASSAGES = {
  Excellent: ["HOLLY SHIT!", 250],
  Perfect: ["Santa Approved", 200],
  Good: ["Ho Ho OK", 150],
  OK: ["Ça passe, bordel !", 100],
  Cheater: ["Petit tricheur", 30],
  "Not passed": ["Aïe, champion.", 0],
};

const COLLECTIBLES = {
  cookie: 200,
  coal: -100,
  shot: 0,
  fire: 0,
};
const COMBOS = [
  [10, 3.5],
  [8, 3],
  [5, 2],
  [3, 1.5],
  [0, 1],
];
const RANKS = [
  [3800, "A", "God of Christmas"],
  [2600, "B", "Certified Bad Santa"],
  [1700, "C", "Bac +5 en ramonage"],
  [950, "D", "Alcoolique fonctionnel"],
  [400, "E", "Honte du pôle Nord"],
  [0, "F", "Erreur de recrutement"],
];
const RECORD_KEY = "hoho-best-score";

export default class GameManager {
  elapsed = 0;
  lives = GAME_CONFIG.maxLives;
  score = 0;
  combo = 0;
  multiplier = 1;
  bestCombo = 0;
  streak = 0;
  lastLifeStreak = 0;
  warnings = 0;
  status = "playing";
  achievements = new Set();

  get remaining() {
    return Math.max(0, GAME_CONFIG.duration - this.elapsed);
  }

  pass({ grade, angleError, scaleError }) {
    if (this.status !== "playing") return;
    const [label, basePoints] = PASSAGES[grade];
    if (grade === "Not passed" || grade === "Cheater") {
      this.combo = 0;
      this.multiplier = 1;
    } else if (grade !== "OK") {
      this.combo++;
      this.bestCombo = Math.max(this.bestCombo, this.combo);
      const [, multiplier] = COMBOS.find(([minimum]) => this.combo >= minimum);
      this.multiplier = multiplier;
    }

    const points = basePoints * this.multiplier;
    this.score += points;
    if (grade === "Not passed") {
      this.lives--;
      this.streak = 0;
      this.lastLifeStreak = 0;
      if (this.lives === 0 && this.elapsed < 50)
        this.achievements.add("Lutin stagiaire");
    } else {
      this.streak++;
      if (this.streak >= 10) this.achievements.add("Santa sobre");
      if (this.lives === 1 && ++this.lastLifeStreak >= 5)
        this.achievements.add("Miracle de Noël");
      if (grade !== "Cheater") {
        if (angleError <= 1 + 1e-9)
          this.achievements.add("Alcoolémie artistique");
        if (scaleError <= 0.01 + 1e-9)
          this.achievements.add("Santa sur mesure");
      }
    }
    return { label, grade, points };
  }

  collect(Item) {
    if (this.status !== "playing") return;
    const points = COLLECTIBLES[Item.type] ?? 0;
    this.score = Math.max(0, this.score + points);
    return points;
  }

  warn() {
    if (this.status !== "playing") return;
    this.warnings++;
    if (this.warnings === 1) this.status = "paused";
    else this.finish("blacklisted");
  }

  resume() {
    if (this.status === "paused") this.status = "playing";
  }

  finish(reason) {
    if (this.status === "finished") return;
    this.status = "finished";
    let best = 0;
    let newRecord = false;
    try {
      best = Number(globalThis.localStorage?.getItem(RECORD_KEY)) || 0;
      newRecord = this.score > best;
      if (newRecord)
        globalThis.localStorage?.setItem(RECORD_KEY, String(this.score));
    } catch {
      // The result remains available when storage is disabled.
    }
    const [, rank, rankTitle] = RANKS.find(
      ([minimum]) => this.score >= minimum,
    );
    this.result = {
      reason,
      rank,
      rankTitle,
      newRecord,
      best: Math.max(best, this.score),
      score: this.score,
      bestCombo: this.bestCombo,
      achievements: [...this.achievements],
    };
  }
}
