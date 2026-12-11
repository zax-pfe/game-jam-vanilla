import Screen from "./Screen.js";
import Experience from "../../Experience.js";

export default class MenuScreen extends Screen {
  constructor(parent) {
    super(
      "menu",
      /* html */ `
        <div class="panel">
          <button data-action="start">Start</button>
        </div>
      `,
      parent,
    );

    this.experience = new Experience();
    this.stateMachine = this.experience.stateMachine;
    this.sound = this.experience.sound;
    this.sound.play("waitingGame");

    this.bind("[data-action=start]", "click", () => this.stateMachine.play());
  }
}
