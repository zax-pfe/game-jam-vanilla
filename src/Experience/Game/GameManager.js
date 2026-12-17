import EventEmitter from "../Utils/EventEmitter.js";
import { GAME_SETTINGS } from "./config.js";
import { readHighScores, recordScore } from "./HighScores.js";
import { getScoreRank } from "./ranks.js";

const COMBO_GRADES = ["Excellent", "Perfect"];
const CLOCK_EPSILON = 1e-9;
const DEFAULT_SETTINGS = JSON.stringify(GAME_SETTINGS);

/**
 * Source unique des règles d’une partie : chrono, vies, score, combo, vitesse de chute et ralenti.
 * Les réglages sont dans GAME_SETTINGS (config.js) et dans le debug, dossier « Game manager ».
 *
 * Événements émis :
 *   passage  { grade, points, combo, multiplier }  un mur vient d’être franchi ou percuté
 *   combo    { multiplier, max, grade }            le multiplicateur vient de changer (1 : combo perdu)
 *   damage   { lives }                             le Père Noël a percuté un mur
 *   collect  { type, points, lives }               un objet vient d’être ramassé (lives : vies rendues)
 *   warning                                        contrôleur secoué : partie en pause
 *   resume                                         reprise après l’avertissement
 *   finish   result                                fin de partie
 */
export default class GameManager extends EventEmitter {
  elapsed = 0;
  lives = GAME_SETTINGS.maxLives;
  score = 0;
  baseScore = 0;
  comboBonus = 0;
  collectibleScore = 0;
  passages = 0;
  passed = 0;
  combo = 0;
  multiplier = 1;
  bestCombo = 0;
  streak = 0;
  lastLifeStreak = 0;
  warnings = 0;
  warningSpeed = 1;
  timeScale = 1;
  status = "playing";
  cheated = false; // partie aidée par le debug : le record n’est pas enregistré
  achievements = new Set();

  bonusTime = 0; // secondes gagnées avec les shots

  get remaining() {
    return Math.max(0, GAME_SETTINGS.startTime + this.bonusTime - this.elapsed);
  }

  get startTime() {
    return GAME_SETTINGS.startTime;
  }

  /** Change le temps de départ et relance le chrono d’un seul coup, pour ne pas finir la partie entre les deux. */
  set startTime(seconds) {
    GAME_SETTINGS.startTime = seconds;
    this.elapsed = 0;
  }

  get maxLives() {
    return GAME_SETTINGS.maxLives;
  }

  /** Vitesse de chute : base, accélération par paliers de temps et malus d’avertissement. */
  get fallSpeed() {
    const { fallSpeed, speedStepSeconds, speedStepIncrease } = GAME_SETTINGS;
    const steps = Math.floor((this.elapsed + CLOCK_EPSILON) / speedStepSeconds);
    return fallSpeed * this.warningSpeed * (1 + steps * speedStepIncrease);
  }

  /** Avance le chrono, ajoute les points de survie et renvoie le temps réellement joué. */
  advance(delta) {
    const activeTime = Math.min(delta, this.remaining);
    this.elapsed += activeTime;
    this.score += activeTime * GAME_SETTINGS.pointsPerSecond;
    if (this.remaining < CLOCK_EPSILON) this.elapsed = GAME_SETTINGS.startTime + this.bonusTime;

    return activeTime;
  }

  /**
   * Ralenti à l’approche d’un mur, d’après la distance du plus proche : il s’installe
   * et se relâche en douceur. Le chrono, lui, reste en temps réel.
   */
  updateTimeScale(distance) {
    const { enabled, factor, range, core } = GAME_SETTINGS.slowMotion;
    const start = Math.min(core, range - 0.01);
    const ratio = Math.min(
      1,
      Math.max(0, (distance - start) / (range - start)),
    );
    const away = ratio * ratio * (3 - 2 * ratio);
    this.timeScale = enabled ? factor + (1 - factor) * away : 1;
  }

  pass({ grade, angleError, scaleError }) {
    if (this.status !== "playing") return;
    this.setCombo(COMBO_GRADES.includes(grade) ? this.combo + 1 : 0, grade);

    const basePoints = GAME_SETTINGS.points[grade];
    const points = Math.round(basePoints * this.multiplier);
    this.score += points;
    this.baseScore += basePoints;
    this.comboBonus += points - basePoints;
    this.passages++;
    if (grade === "Not passed") this.hit();
    else {
      this.passed++;
      this.rewardStreak(angleError, scaleError);
    }
    this.emit("passage", {
      grade,
      points,
      combo: this.combo,
      multiplier: this.multiplier,
    });
  }

  /** Un objet ramassé : ses points (GAME_SETTINGS.collectibles), sans combo. */
  collect(Item) {
    if (this.status !== "playing") return;
    const points = GAME_SETTINGS.collectibles[Item.type] ?? 0;
    const previousScore = this.score;
    this.score = Math.max(0, this.score + points);
    this.collectibleScore += this.score - previousScore;
    const before = this.lives;
    if (Item.lives)
      this.lives = Math.min(this.maxLives, this.lives + Item.lives);
    if (Item.time) this.bonusTime += Item.time; // le shot : du temps en plus
    this.emit("collect", {
      type: Item.type,
      points,
      lives: this.lives - before,
      time: Item.time ?? 0,
    });

  }

  setCombo(count, grade) {
    this.combo = count;
    this.bestCombo = Math.max(this.bestCombo, count);
    const { multiplier = 1, max = false } =
      GAME_SETTINGS.combos.find(({ from }) => count >= from) ?? {};
    if (multiplier === this.multiplier) return;
    this.multiplier = multiplier;
    this.emit("combo", { multiplier, max, grade });
  }

  hit() {
    if (!GAME_SETTINGS.invincible) this.lives--;
    this.streak = 0;
    this.lastLifeStreak = 0;
    if (this.lives === 0 && this.elapsed < 50)
      this.achievements.add("Lutin stagiaire");
    this.emit("damage", { lives: this.lives });
  }

  rewardStreak(angleError, scaleError) {
    this.streak++;
    if (this.streak >= 10) this.achievements.add("Santa sobre");
    if (this.lives === 1 && ++this.lastLifeStreak >= 5) this.achievements.add("Miracle de Noël");
    if (angleError <= 1 + 1e-9) this.achievements.add("Alcoolémie artistique");
    if (scaleError <= 0.01 + 1e-9) this.achievements.add("Santa sur mesure");

  }

  warn() {
    if (this.status !== "playing") return;
    this.warnings++;
    if (this.warnings > 1) {
      this.finish("blacklisted");
      return;
    }
    this.status = "paused";
    this.emit("warning");
  }

  resume() {
    if (this.status !== "paused") return;
    this.status = "playing";
    this.warningSpeed = GAME_SETTINGS.warningSpeedMultiplier;
    this.emit("resume");
  }

  /** À appeler en fin d’image, une fois les passages comptés. */
  checkEnd() {
    if (this.lives <= 0) this.finish("collision");
    else if (this.remaining === 0) this.finish("time");
  }

  finish(reason) {
    if (this.status === "finished") return;
    this.status = "finished";
    this.score = Math.floor(this.score + CLOCK_EPSILON); // les points de survie tombent rarement juste
    const cheated = this.cheated || JSON.stringify(GAME_SETTINGS) !== DEFAULT_SETTINGS;
    const { best, newRecord } = cheated
      ? { best: readHighScores()[0] ?? 0, newRecord: false }
      : recordScore(this.score);
    const { rank, rankTitle } = getScoreRank(this.score);
    this.result = {
      reason, rank, rankTitle, newRecord, best, cheated,
      score: this.score, elapsed: this.elapsed, baseScore: this.baseScore, comboBonus: this.comboBonus,
      collectibleScore: this.collectibleScore,
      survivalScore: this.score - this.baseScore - this.comboBonus - this.collectibleScore,
      passages: this.passages, passed: this.passed,
      bestCombo: this.bestCombo, achievements: [...this.achievements],
    };
    this.emit("finish", this.result);
  }

  /** Joue un passage fictif, qui suit le même chemin qu’un vrai. */
  simulate(grade) {
    this.cheated = true;
    this.pass({ grade, angleError: 5, scaleError: 0.03 }); // hors des seuils des succès de précision
  }

  setDebug(folder) {
    const settings = GAME_SETTINGS;
    const markCheated = () => { this.cheated = true; };
    const game = this;
    const livesControl = {
      get value() { return game.lives; },
      set value(lives) {
        // L'Inspector réécrit aussi la valeur quand le jeu retire une vie.
        if (lives === game.lives || game.status === "finished") return;
        game.lives = lives;
        markCheated();
      },
    };
    folder.add(settings, "invincible").name("Invincible");
    folder.add(livesControl, "value", 0, settings.maxLives, 1).name("Lives").listen();

    folder.add(this, "startTime", 10, 600, 5).name("Start time (s)");

    const speed = folder.addFolder("Speed").close();
    speed.add(settings, "fallSpeed", 0.5, 18, 0.1).name("Fall speed");
    speed
      .add(settings, "speedStepSeconds", 1, 60, 1)
      .name("Speed up every (s)");
    speed
      .add(settings, "speedStepIncrease", 0, 0.5, 0.01)
      .name("Speed up amount");
    speed
      .add(settings, "warningSpeedMultiplier", 1, 2, 0.05)
      .name("After warning ×");

    const slow = folder.addFolder("Slow motion").close();
    slow.add(settings.slowMotion, "enabled").name("Enabled");
    slow.add(settings.slowMotion, "factor", 0.05, 1, 0.01).name("Factor");
    slow.add(settings.slowMotion, "range", 0.2, 10, 0.1).name("Range (m)");
    slow
      .add(settings.slowMotion, "core", 0, 5, 0.05)
      .name("Full effect range (m)");

    const points = folder.addFolder("Score").close();
    points.add(settings, "pointsPerSecond", 0, 100, 1).name("Per second");
    for (const grade of Object.keys(settings.points)) {
      if (grade !== "Not passed")
        points.add(settings.points, grade, 0, 1000, 10).name(grade);
    }

    const combo = folder.addFolder("Combo").close();
    combo.add(this, "combo").name("Current combo").listen();
    for (const step of settings.combos)
      combo.add(step, "multiplier", 1, 10, 1).name(`From ${step.from} ×`);

    const simulation = folder.addFolder("Simulate").close();
    const grades = { "Ça passe": "Good", Excellent: "Excellent", "Holy Shit": "Perfect", Hit: "Not passed" };

    for (const [name, grade] of Object.entries(grades)) {
      simulation
        .add({ trigger: () => this.simulate(grade) }, "trigger")
        .name(name);
    }

    const comboSimulation = simulation.addFolder("Combo");
    const simulateCombo = (count) => {
      if (this.status !== "playing") return;
      markCheated();
      this.setCombo(count);
    };
    for (const { from, multiplier, max } of settings.combos.toReversed()) {
      comboSimulation
        .add({ trigger: () => simulateCombo(from) }, "trigger")
        .name(max ? "Max combo" : "Combo x" + multiplier);
    }
    comboSimulation
      .add({ trigger: () => simulateCombo(0) }, "trigger")
      .name("Lose combo");
  }
}
