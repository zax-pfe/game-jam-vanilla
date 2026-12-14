import Screen from "./Screen.js";
import Experience from "../../Experience.js";

export default class MenuScreen extends Screen {
  constructor(parent) {
    super(
      "menu",
      /* html */ `
        <div class="panel">
          <button data-action="start">Start</button>
          <button data-action="leaderboard">Leaderboard</button>
          <button data-action="settings">Settings</button>
        </div>
      `,
      parent,
    );

    this.experience = new Experience();
    this.stateMachine = this.experience.stateMachine;
    this.sound = this.experience.sound;

    this.bind("[data-action=start]", "click", () => this.stateMachine.play());
  }

  focusFirstButton() {
    const firstButton = this.element.querySelector("button");
    if (firstButton) firstButton.focus();
  }
  onShow() {
    this.sound.loop("waitingGame", 5);
    this.focusFirstButton();
  }

  onHide() {
    this.sound.stopLoop();
  }
}
