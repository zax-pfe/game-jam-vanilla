import HudText from "./HudText.js";
import { PALETTES } from "./hudStyle.js";

const COMBO_PALETTES = { 2: "bronze", 3: "silver" };

/** Combo affiché au-dessus du bord droit du score. */
export default class ComboLabel extends HudText {
  constructor(className) {
    super(className, "");
  }

  draw() {
    this.drawWithThinOutline(PALETTES[this.palette]);
  }

  /** Le nouveau combo s’écrase à sa place, de plus en plus fort à chaque palier. */
  show({ multiplier, max }) {
    this.stop();
    this.set(max ? "MAX COMBO" : "x" + multiplier, max ? "brightGold" : COMBO_PALETTES[multiplier] ?? "brightGold");
    const power = max ? 5 : multiplier;
    const size = 1.3 + power * 0.12;
    this.play([
      { transform: `scale(${size}) rotate(${-power * 2}deg)`, opacity: 0, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
      { transform: "scale(0.93, 0.72)", opacity: 1, offset: 0.4, easing: "ease-out" },
      { transform: `scale(${1.08 + power * 0.03}) rotate(${power * 0.6}deg)`, offset: 0.62, easing: "ease-in-out" },
      { transform: "scale(0.98)", offset: 0.82 },
      { transform: "none", opacity: 1 },
    ], { duration: 480 });
    if (max) {
      this.play([
        { transform: "scale(1)" }, { transform: "scale(1.045)" },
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
