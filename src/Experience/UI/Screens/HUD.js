import GradeBanner from "../Components/GradeBanner.js";
import ComboLabel from "../Components/ComboLabel.js";
import ScoreFire from "../Components/ScoreFire.js";
import LifeBottle from "../Components/LifeBottle.js";
import HudText from "../Components/HudText.js";
import { HUD_STYLE, PALETTES } from "../Components/hudStyle.js";

const LOW_TIME = 5; // secondes restantes à partir desquelles le chrono passe en alerte (rouge), avec le compte à rebours
const COUNTDOWN_FROM = 5; // le compte à rebours (bip + chrono qui pulse) commence à 5 s

export default class HUD {
  previewAlert = false;

  constructor(root) {
    this.root = document.createElement("section");
    this.root.className = "hud";
    this.root.hidden = true;
    this.root.lang = "fr";
    this.root.innerHTML = `
      <div class="hud__damage" aria-hidden="true"></div>
      <div class="hud__stats">
        <div class="hud__score"><div class="hud__score-title"></div></div>
        <div class="hud__timer"></div>
      </div>
      <p class="hud__notice" role="status"></p>
      <div class="hud__overlay" hidden>
        <section class="hud__card" role="region" aria-label="État de la partie">
          <h1></h1><p class="hud__details"></p>
          <ul class="hud__achievements"></ul>
          <div class="hud__actions" hidden>
            <button type="button" class="menu__start" data-replay>Rejouer</button>
            <button type="button" class="menu__start" data-menu>Menu</button>
          </div>
        </section>
      </div>
      <div class="hud__ending-fade" aria-hidden="true"></div>`;
    root.append(this.root);
    const find = (selector) => this.root.querySelector(selector);
    this.statsBar = find(".hud__stats");
    this.score = new HudText("hud__score-value", "0");
    this.points = new HudText("hud__points", "", "gold");
    this.timer = new HudText("hud__timer-value", "0:00");
    this.timeBonus = new HudText("hud__time-bonus", "", "mint"); // le « +5 » discret du shot
    this.nextBeat = COUNTDOWN_FROM; // le prochain bip du compte à rebours, en secondes restantes
    this.bottle = new LifeBottle("hud__bottle");
    this.scoreLabel = new HudText("hud__label", "SCORE:");
    this.timerLabel = new HudText("hud__label", "TIME:");
    this.combo = new ComboLabel("hud__label hud__combo");
    this.fire = new ScoreFire(this.score);
    find(".hud__score-title").append(
      this.scoreLabel.element,
      this.combo.element,
    );
    const scoreValue = document.createElement("div");
    scoreValue.className = "hud__score-number";
    scoreValue.append(this.fire.element, this.score.element);
    find(".hud__score").append(scoreValue, this.points.element);
    find(".hud__timer").prepend(this.timerLabel.element, this.timer.element);
    find(".hud__timer").append(this.timeBonus.element);
    this.statsBar.append(this.bottle.element);
    this.banner = new GradeBanner();
    find(".hud__timer").append(this.banner.element);
    this.root.prepend(this.banner.flash);
    this.statsBar.append(this.banner.dim);
    this.displayedScore = 0;
    this.applySizes();
    window.addEventListener("resize", () => this.render());
    this.damage = find(".hud__damage");
    this.notice = find(".hud__notice");
    this.overlay = find(".hud__overlay");
    this.endingFade = find(".hud__ending-fade");
    this.heading = find("h1");
    this.details = find(".hud__details");
    this.achievements = find(".hud__achievements");
    this.actions = find(".hud__actions");
    this.replay = find("[data-replay]");
    this.replay.onclick = () => this.navigate(this.onReplay);
    find("[data-menu]").onclick = () => this.navigate(this.onMenu);
  }

  /** S’abonne aux événements d’une partie (voir GameManager). */
  connect(game) {
    game.on("passage", (passage) => this.showPassage(passage));
    game.on("collect", ({ points, time }) => {
      if (points > 0) this.showPoints(points); // le « +200 » d’un cookie, sous le score
      if (time > 0) this.growTimer(time); // le shot : le chrono grossit, du temps vient d’arriver
    });
    game.on("combo", (combo) => this.showCombo(combo));
    game.on("damage", () => this.showDamage());
    game.on("warning", () => this.showWarning());
    game.on("resume", () => this.resume());
    game.on("finish", ({ reason }) => {
      this.showEnding();
      if (reason === "blacklisted") this.showNotice("« Chao. »");
    });
  }

  applySizes() {
    const {
      scoreLabelSize,
      scoreSize,
      timerLabelSize,
      timerSize,
      bottleSize,
      messageSize,
    } = HUD_STYLE;
    const apply = (size, ...items) => {
      for (const { element } of items)
        element.style.setProperty("--size", size);
    };
    apply(scoreLabelSize, this.scoreLabel);
    apply(scoreLabelSize * 1.35, this.combo); // un peu plus grand que « SCORE: »
    apply(scoreSize, this.score, this.points);
    apply(timerLabelSize, this.timerLabel);
    apply(timerSize, this.timer);
    apply(bottleSize, this.bottle);
    apply(messageSize, this.banner);
    this.render();
  }

  /** Redessine tout : taille d’écran, réglages ou couleurs modifiés. */
  render() {
    for (const item of [
      this.scoreLabel,
      this.combo,
      this.score,
      this.points,
      this.timerLabel,
      this.timer,
      this.timeBonus,
      this.bottle,
    ])
      item.render();
  }

  setDebug(folder) {
    const applySizes = () => this.applySizes();
    const render = () => this.render();
    const sizes = {
      scoreLabelSize: "Score text size",
      scoreSize: "Score number size",
      timerLabelSize: "Time text size",
      timerSize: "Time number size",
      bottleSize: "Bottle size",
      messageSize: "Message size",
    };
    folder
      .add(HUD_STYLE, "pixelSize", 0.4, 2.5, 0.1)
      .name("Pixel size")
      .onChange(render);
    const sizeFolder = folder.addFolder("Sizes").close();
    for (const [key, name] of Object.entries(sizes)) {
      sizeFolder
        .add(HUD_STYLE, key, 0.5, 2.5, 0.05)
        .name(name)
        .onChange(applySizes);
    }

    const colorFolder = folder.addFolder("Colors").close();
    // L’Inspector écrit les couleurs en nombres : on les garde en « #rrggbb ».
    const addColor = (group, target, key, label) => {
      const color = {
        get value() {
          return target[key];
        },
        set value(number) {
          target[key] = "#" + number.toString(16).padStart(6, "0");
        },
      };
      group.addColor(color, "value").name(label).onChange(render);
    };
    const names = {
      magenta: "Main + Excellent",
      gold: "Points + Holy Shit",
      fire: "Max combo",
      mint: "Good",
      danger: "Alert",
    };
    for (const [key, name] of Object.entries(names)) {
      const palette = PALETTES[key];
      const colors = colorFolder.addFolder(name).close();
      const labels = {
        top: "Gradient top",
        bottom: "Gradient bottom",
        outline: "Outline",
        shadow: "Shadow",
      };
      for (const [key, label] of Object.entries(labels))
        addColor(colors, palette, key, label);
      if (key === "danger")
        colors.add(this, "previewAlert").name("Preview on timer");
    }

    folder
      .add(HUD_STYLE, "messageDuration", 1, 4, 0.1)
      .name("Message duration (s)");
    const log = () =>
      console.log(
        "HUD style",
        JSON.stringify({ HUD_STYLE, PALETTES }, null, 2),
      );
    folder.add({ log }, "log").name("Log style");
  }

  /** `roll` est l’angle du Père Noël : il fait tanguer le whisky de la bouteille. */
  update(game, roll, delta) {
    this.root.hidden = false;
    this.statsBar.hidden = false;
    const remaining = Math.ceil(game.remaining);
    const time =
      Math.floor(remaining / 60) +
      ":" +
      String(remaining % 60).padStart(2, "0");
    const alert = remaining <= LOW_TIME || this.previewAlert;
    this.timer.set(time, alert ? "danger" : "magenta");
    this.updateCountdown(game.status === "playing" ? game.remaining : 0);
    this.updateScore(game.score, delta);
    this.fire.update(delta);
    this.bottle.update(game.lives, game.maxLives, roll, delta);
  }

  /**
   * Le compte à rebours des 5 dernières secondes : un bip à chaque seconde (onCountdown, voir GameScene)
   * et le chrono qui pulse en même temps, un peu plus fort à chaque seconde.
   */
  updateCountdown(remaining) {
    if (remaining <= 0) return;
    // Du temps en plus (un shot) : on repart de la prochaine seconde entière.
    if (remaining > this.nextBeat + 1) this.nextBeat = Math.min(COUNTDOWN_FROM, Math.floor(remaining));
    if (remaining > this.nextBeat) return;
    const second = Math.ceil(this.nextBeat); // 5, 4, 3, 2, 1
    this.nextBeat -= 1;
    this.onCountdown?.(second);
    const urgency = 1 - (second - 1) / (COUNTDOWN_FROM - 1); // 0 à 5 s → 1 à 1 s
    this.timer.element.animate([{ transform: `scale(${1.15 + 0.25 * urgency})` }, { transform: "none" }], {
      duration: 260,
      easing: "ease-out",
    });
  }

  /** Le score affiché rattrape le score réel en défilant. */
  updateScore(score, delta) {
    const gap = score - this.displayedScore;
    this.displayedScore =
      gap < 1
        ? score
        : Math.min(score, this.displayedScore + Math.max(gap * 8, 60) * delta);
    this.score.set(
      String(Math.floor(this.displayedScore)).replace(/\B(?=(\d{3})+$)/g, " "),
      this.fire.burning ? "fire" : "magenta",
    );
  }

  /** Du temps en plus : le chrono gonfle franchement, rebondit et s’éclaire, puis revient ; « +5 » discret à côté. */
  growTimer(seconds) {
    this.timeBonusAnimation?.cancel();
    this.timeBonus.set(`+${seconds}`);
    this.timeBonusAnimation = this.timeBonus.element.animate(
      [
        { opacity: 0, transform: "translateY(0.3em)" },
        { opacity: 0.9, transform: "translateY(0)", offset: 0.15 },
        { opacity: 0.9, transform: "translateY(0)", offset: 0.65 },
        { opacity: 0, transform: "translateY(-0.3em)" },
      ],
      { duration: 1200, easing: "ease-out" },
    );
    this.timer.element.animate(
      [
        { transform: "scale(1)", filter: "brightness(1)" },
        { transform: "scale(1.6)", filter: "brightness(1.8)", offset: 0.25 },
        { transform: "scale(1.25)", filter: "brightness(1.3)", offset: 0.55 },
        { transform: "scale(1)", filter: "brightness(1)" },
      ],
      { duration: 650, easing: "ease-out" },
    );
  }

  pop(element) {
    element.animate([{ transform: "scale(1.18)" }, { transform: "none" }], {
      duration: 260,
      easing: "ease-out",
    });
  }

  /** Bannière et points pour tout passage réussi : « GOOD! » quand la note n’a pas son propre message. */
  showPassage({ grade, points }) {
    if (grade === "Not passed") this.banner.clear();
    else this.banner.show(GradeBanner.supports(grade) ? grade : "Good");
    if (points > 0) this.showPoints(points);
  }

  /** Combo à côté du score, et score en feu au maximum. `multiplier` à 1 : combo perdu. */
  showCombo({ multiplier, max, grade }) {
    clearTimeout(this.comboTimer);
    if (multiplier === 1) {
      this.fire.burning = false;
      this.combo.lose();
      return;
    }
    // « HOLY SHIT! » assombrit le score : on attend que la lumière revienne.
    const delay = grade === "Perfect" ? HUD_STYLE.messageDuration * 800 : 0;
    this.comboTimer = setTimeout(() => {
      this.combo.show({ multiplier, max });
      this.fire.burning = max;
    }, delay);
  }

  clearCombo() {
    clearTimeout(this.comboTimer);
    this.combo.clear();
    this.fire.clear();
  }

  /** Voile rouge sur les bords de l’écran pendant deux secondes. */
  showDamage() {
    this.damageAnimation?.cancel();
    this.damageAnimation = this.damage.animate(
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.04 },
        { opacity: 0.8, offset: 0.45 },
        { opacity: 0 },
      ],
      { duration: 2000, easing: "linear" },
    );
  }

  showPoints(points) {
    this.pointsAnimation?.cancel();
    this.points.set("+" + points);
    this.pop(this.score.element);
    this.pointsAnimation = this.points.element.animate(
      [
        { opacity: 0, transform: "translateY(0.25em)" },
        { opacity: 1, transform: "translateY(0)", offset: 0.13 },
        { opacity: 1, transform: "translateY(0)", offset: 0.68 },
        { opacity: 0, transform: "translateY(-0.2em)" },
      ],
      { duration: 1450, easing: "ease-out" },
    );
  }

  showNotice(message) {
    this.noticeAnimation?.cancel();
    this.notice.textContent = message;
    this.noticeAnimation = this.notice.animate(
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.1 },
        { opacity: 1, offset: 0.8 },
        { opacity: 0 },
      ],
      { duration: 2200, easing: "ease-out" },
    );
  }

  showWarning() {
    this.overlay.hidden = false;
    this.heading.textContent = "Du calme, bordel !";
    this.details.textContent =
      "Tu veux aller plus vite ? Très bien. Stabilise le contrôleur pour reprendre à +20 %.";
    this.showNotice("Bad Ass Achievement");
    this.achievements.replaceChildren();
    this.actions.hidden = true;
  }

  resume() {
    this.overlay.hidden = true;
    this.showNotice("Vitesse +20 %");
  }

  showEnding() {
    this.updateCountdown(0);
    this.statsBar.hidden = true;
    this.clearCombo();
    this.banner.clear();
    this.pointsAnimation?.cancel();
  }

  setEndingFade(opacity) {
    this.endingFade.style.opacity = opacity;
  }

  /** onTick(step) : appelé à chaque pas du score qui défile (pour le son). */
  showResult(result, onTick) {
    this.countTimers?.forEach(clearTimeout);
    this.root.hidden = false;
    this.statsBar.hidden = true;
    this.overlay.hidden = false;
    this.heading.textContent = "Fin de partie";
    this.details.textContent = "";
    if (result) {
      const { reason, rank, rankTitle, newRecord, best, score, bestCombo } =
        result;
      this.heading.textContent =
        reason === "blacklisted"
          ? "Blacklisté du pôle Nord"
          : rank + " · " + rankTitle;
      const cause = {
        time: "Temps écoulé",
        collision: "Plus de vies",
        blacklisted: "« Chao. »",
      };
      // Le score part de 0 et défile jusqu’au résultat ; le reste s’affiche une fois arrivé.
      const value = document.createElement("strong");
      value.textContent = "0";
      const rest =
        " pts · Record " +
        best +
        " · Meilleur combo " +
        bestCombo +
        (newRecord ? " · HO HO HOLLY SHIT!" : "");
      this.details.replaceChildren(cause[reason] + " · ", value, " pts");
      this.countUp(value, score, onTick, () =>
        this.details.replaceChildren(cause[reason] + " · ", value, rest),
      );
    }
    this.achievements.replaceChildren(
      ...(result?.achievements ?? []).map((name) => {
        const item = document.createElement("li");
        item.textContent = name;
        return item;
      }),
    );
    this.actions.hidden = false;
    this.replay.focus({ preventScroll: true });
  }

  /**
   * Score qui défile
   */
  countUp(element, target, onTick, onDone) {
    const STEPS = 24;
    const COUNT_DURATION = 1700;
    this.countTimers = [];
    for (let step = 1; step <= STEPS; step++) {
      const timer = setTimeout(
        () => {
          element.textContent = String(Math.round((target * step) / STEPS));
          onTick?.(step);
          if (step === STEPS) onDone?.();
        },
        COUNT_DURATION * (step / STEPS) ** 2,
      );
      this.countTimers.push(timer);
    }
  }

  async navigate(action) {
    for (const button of this.actions.querySelectorAll("button"))
      button.disabled = true;
    try {
      await action();
    } catch (error) {
      this.details.textContent = "Impossible de charger la scène. Réessaie.";
      console.error(error);
    } finally {
      for (const button of this.actions.querySelectorAll("button"))
        button.disabled = false;
    }
  }

  hide() {
    this.countTimers?.forEach(clearTimeout);
    this.root.hidden = true;
    this.overlay.hidden = true;
    this.endingFade.style.opacity = "";
    this.clearCombo();
    this.banner.clear();
    this.noticeAnimation?.cancel();
    this.damageAnimation?.cancel();
    this.pointsAnimation?.cancel();
    this.notice.textContent = "";
    this.displayedScore = 0;
    this.bottle.reset();
  }
}
