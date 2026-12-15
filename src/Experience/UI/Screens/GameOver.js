import Screen from "./Screen.js";
import Experience from "../../Experience.js";

export default class GameOver extends Screen {
  constructor(parent) {
    super(
      "menu",
      `
      <div class="score-panel">
        <div class="score-text">Score</div>
        <div class="score-value" data-score-value>0</div>
      </div>
      `,
      parent,
    );

    this.experience = new Experience();
    this.stateMachine = this.experience.stateMachine;
    this.sound = this.experience.sound;
    this.scoreElement = this.root.querySelector("[data-score-value]");
  }

  countUp(total) {
    for (let step = 1; step <= 24; step++) {
      const time = 1700 * (step / 24) ** 2;
      setTimeout(() => {
        this.scoreElement.textContent = Math.round((total * step) / 24);
        this.sound.scoreTick(step);
      }, time);
    }
  }
}
