import { PALETTES } from "./hudStyle.js";

const DURATION = 220;
const SPARK_COUNT = 18;
const { top, bottom, outline } = PALETTES.brightGold;
const COLORS = [top, bottom, outline];

/** Une salve d’étincelles au moment de valider un choix. */
export default class MenuConfirm {
  get active() {
    return Boolean(this.animation);
  }

  async play(anchor, { left, top: y, width, height } = anchor.getBoundingClientRect()) {
    if (this.active) return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;

    const burst = document.createElement("span");
    burst.className = "menu-confirm";
    burst.setAttribute("aria-hidden", "true");
    burst.style.left = `${left}px`;
    burst.style.top = `${y + height / 2}px`;
    burst.style.width = `${width}px`;
    const flash = document.createElement("span");
    flash.className = "menu-confirm__flash";
    burst.append(flash);
    (anchor.closest("dialog[open]") ?? document.body).append(burst);

    const animation = flash.animate([
      { transform: "scaleX(0.7)", opacity: 0.9 },
      { transform: "scaleX(1.15)", opacity: 0, offset: 0.55 },
      { transform: "scaleX(1.15)", opacity: 0 },
    ], { duration: DURATION, easing: "ease-out" });
    this.animation = animation;
    for (let index = 0; index < SPARK_COUNT; index++) {
      const spark = document.createElement("i");
      spark.className = index % 3 === 0 ? "hud__spark hud__spark--star" : "hud__spark";
      const position = (index + 0.5) / SPARK_COUNT;
      const x = Math.round((position - 0.5) * 90 + Math.random() * 20 - 10);
      const y = Math.round(14 + Math.random() * 28) * (index % 2 ? 1 : -1);
      spark.style.left = `${position * 100}%`;
      spark.style.color = COLORS[index % COLORS.length];
      burst.append(spark);
      spark.animate([
        { transform: "scale(1.25)", opacity: 1, easing: "cubic-bezier(0.1, 0.8, 0.4, 1)" },
        { transform: `translate(${x}px, ${y}px)`, opacity: 0.9, offset: 0.6 },
        { transform: `translate(${x}px, ${y + 10}px) scale(0.25)`, opacity: 0 },
      ], { duration: DURATION });
    }

    try {
      await animation.finished;
      return true;
    } catch {
      return false;
    } finally {
      this.animation = null;
      burst.remove();
    }
  }

  cancel() {
    this.animation?.cancel();
  }
}
