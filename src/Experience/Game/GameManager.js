import EventEmitter from "../Utils/EventEmitter.js";
import Experience from "../Experience.js";
import { STATES } from "./StateMachine.js";

/**
 * Donnees de la partie : score, vie, vitesse, chrono, meilleur score.
 * C'est la SEULE source de verite pour ces valeurs : les elements du monde
 * appellent ses methodes (addScore, damage...) et l'UI ecoute ses evenements.
 *
 * Evenements :
 *   "scoreChange"  -> [score]
 *   "healthChange" -> [health, maxHealth, delta]
 *   "speedChange"  -> [speed]
 *   "timeChange"   -> [elapsedSeconds]  (une fois par seconde entiere)
 *   "reset"
 */
export default class GameManager extends EventEmitter {
  constructor() {
    super();

    this.experience = new Experience();
    this.time = this.experience.time;
    this.stateMachine = this.experience.stateMachine;
    this.debug = this.experience.debug;

    // Reglages de base (a adapter a chaque jeu)
    this.config = {
      maxHealth: 3,
      baseSpeed: 12, // vitesse de chute (unites / seconde)
      speedIncrement: 0.15, // vitesse gagnee par seconde de jeu
      maxSpeed: 30,
      invincibilityDuration: 0.5, // secondes apres un degat
    };

    this.bestScore = Number(localStorage.getItem("bestScore")) || 0;

    this.reset();

    this.stateMachine.on("change", (next, previous) => {
      // Nouvelle partie depuis le menu ou apres un game over
      const isNewRun =
        next === STATES.PLAYING && (previous === STATES.MENU || previous === STATES.GAMEOVER);
      if (isNewRun) this.reset();

      if (next === STATES.GAMEOVER) this.saveBestScore();
    });

    this.setDebug();
  }

  reset() {
    this.score = 0;
    this.health = this.config.maxHealth;
    this.speed = this.config.baseSpeed;
    this.elapsed = 0;
    this.invincibleTimer = 0;
    this._lastSecond = 0;

    this.trigger("reset");
    this.trigger("scoreChange", [this.score]);
    this.trigger("healthChange", [this.health, this.config.maxHealth, 0]);
    this.trigger("speedChange", [this.speed]);
    this.trigger("timeChange", [0]);
  }

  get isPlaying() {
    return this.stateMachine.is(STATES.PLAYING);
  }

  get isInvincible() {
    return this.invincibleTimer > 0;
  }

  addScore(amount = 1) {
    if (!this.isPlaying) return;
    this.score += amount;
    this.trigger("scoreChange", [this.score]);
  }

  damage(amount = 1) {
    if (!this.isPlaying || this.isInvincible) return;

    this.health = Math.max(0, this.health - amount);
    this.invincibleTimer = this.config.invincibilityDuration;
    this.trigger("healthChange", [this.health, this.config.maxHealth, -amount]);

    if (this.health === 0) this.stateMachine.gameOver();
  }

  heal(amount = 1) {
    if (!this.isPlaying) return;
    const previous = this.health;
    this.health = Math.min(this.config.maxHealth, this.health + amount);
    if (this.health !== previous)
      this.trigger("healthChange", [this.health, this.config.maxHealth, this.health - previous]);
  }

  setSpeed(speed) {
    this.speed = Math.min(speed, this.config.maxSpeed);
    this.trigger("speedChange", [this.speed]);
  }

  saveBestScore() {
    if (this.score <= this.bestScore) return;
    this.bestScore = this.score;
    localStorage.setItem("bestScore", String(this.bestScore));
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Game manager");
    folder.add(this, "addScore").name("+1 score");
    folder.add(this, "damage").name("Damage");
    folder.add(this, "heal").name("Heal");
    folder.add(this.config, "maxHealth", 1, 10, 1).name("max health");
    folder.add(this.config, "baseSpeed", 0, 20, 0.1).name("base speed");
    folder.add(this.config, "speedIncrement", 0, 1, 0.01).name("speed / s");
  }

  update() {
    if (!this.isPlaying) return;

    const delta = this.time.delta;
    this.elapsed += delta;
    this.invincibleTimer = Math.max(0, this.invincibleTimer - delta);

    if (this.speed < this.config.maxSpeed)
      this.setSpeed(this.speed + this.config.speedIncrement * delta);

    const second = Math.floor(this.elapsed);
    if (second !== this._lastSecond) {
      this._lastSecond = second;
      this.trigger("timeChange", [second]);
    }
  }
}
