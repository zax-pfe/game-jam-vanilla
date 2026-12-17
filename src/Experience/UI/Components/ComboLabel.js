import HudText from "./HudText.js";

const PALETTES = { 2: "bronze", 3: "silver", 4: "brightGold" };

/** Combo affiché à côté de « SCORE: » : « x2 », « x3 », « x4 » puis « MAX COMBO ». */
export default class ComboLabel extends HudText {
  constructor(className) {
    super(className, "");
  }

  /** Le nouveau combo s’écrase à sa place, de plus en plus fort à chaque palier. */
  show({ multiplier, max }) {
    this.stop();
    this.set(max ? "MAX COMBO" : "x" + multiplier, max ? "brightGold" : PALETTES[multiplier] ?? "brightGold");
    const power = max ? 5 : multiplier;
    const size = 1.6 + power * 0.5;
    this.play([
      { transform: `scale(${size}) rotate(${-power * 5}deg)`, opacity: 0, filter: "brightness(4)", easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      { transform: "scale(0.8, 0.65)", opacity: 1, filter: "brightness(4)", offset: 0.4, easing: "ease-out" },
      { transform: `scale(${1.15 + power * 0.06}) rotate(${power}deg)`, filter: "brightness(1.8)", offset: 0.62, easing: "ease-in-out" },
      { transform: "scale(0.95) rotate(-1deg)", filter: "brightness(1.2)", offset: 0.82 },
      { transform: "none", opacity: 1, filter: "brightness(1)" },
    ], { duration: 480 });
    if (max) {
      this.play([
        { transform: "scale(1)", filter: "brightness(1)" }, { transform: "scale(1.06)", filter: "brightness(1.35)" },
      ], { duration: 320, delay: 480, iterations: Infinity, direction: "alternate", easing: "ease-in-out" });
    }
  }

  /** Combo perdu : le texte tremble puis tombe. */
  lose() {
    this.stop();
    if (!this.text) return;
    this.play([
      { transform: "none", opacity: 1, filter: "none" },
      { transform: "translateX(-6%)", offset: 0.1 },
      { transform: "translateX(6%)", offset: 0.2 },
      { transform: "translateX(-4%)", filter: "grayscale(1)", offset: 0.3 },
      { transform: "none", opacity: 1, filter: "grayscale(1)", offset: 0.38, easing: "ease-in" },
      { transform: "translateY(160%) rotate(14deg)", opacity: 0, filter: "grayscale(1)" },
    ], { duration: 620, fill: "forwards" }).onfinish = () => this.clear();
  }

  play(keyframes, options) {
    const animation = this.element.animate(keyframes, options);
    this.animations.push(animation);
    return animation;
  }

  stop() {
    for (const animation of this.animations ?? []) {
      animation.onfinish = null;
      animation.cancel();
    }
    this.animations = [];
  }

  clear() {
    this.stop();
    this.set("");
  }
}
