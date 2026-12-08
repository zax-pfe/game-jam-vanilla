import Screen from "./Screen.js";
import Experience from "../../Experience.js";

/**
 * Interface en jeu : vie + temps.
 * Ecoute les evenements du GameManager (pas de lecture a chaque frame).
 */
export default class HUD extends Screen {
  constructor(parent) {
    super(
      "hud",
      /* html */ `
        <p>Vie : <span data-value="health">0</span></p>
        <p>Temps : <span data-value="time">0:00</span></p>
      `,
      parent,
    );

    this.experience = new Experience();
    this.gameManager = this.experience.gameManager;

    this.healthElement = this.$("[data-value=health]");
    this.timeElement = this.$("[data-value=time]");

    this.gameManager.on("healthChange", (health, maxHealth) => this.setHealth(health, maxHealth));
    this.gameManager.on("timeChange", (seconds) => this.setTime(seconds));

    this.setHealth(this.gameManager.health, this.gameManager.config.maxHealth);
  }

  setHealth(health, maxHealth) {
    this.healthElement.textContent = `${health} / ${maxHealth}`;
  }

  setTime(seconds) {
    const minutes = Math.floor(seconds / 60);
    this.timeElement.textContent = `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  }
}
