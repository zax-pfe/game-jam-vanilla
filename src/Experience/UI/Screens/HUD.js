import Axis from "../../../axis/axis.js";
import axisA from "axis-api/src/templates/icons/icon-a.html?raw";
import axisI from "axis-api/src/templates/icons/icon-i.html?raw";
import axisS from "axis-api/src/templates/icons/icon-s.html?raw";
import axisX from "axis-api/src/templates/icons/icon-x.html?raw";
import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { getScoreRank } from "../../Game/ranks.js";
import GradeBanner from "../Components/GradeBanner.js";
import ComboLabel from "../Components/ComboLabel.js";
import ScoreFire from "../Components/ScoreFire.js";
import LifeBottle from "../Components/LifeBottle.js";
import HudText from "../Components/HudText.js";
import ScoreSignature from "../Components/ScoreSignature.js";
import { HUD_STYLE, PALETTES } from "../Components/hudStyle.js";

const LOW_TIME = 10; // secondes restantes à partir desquelles le chrono passe en alerte
const AXIS_ICONS = { a: axisA, i: axisI, s: axisS, x: axisX };

const comboFormat = new Intl.NumberFormat("fr-FR");
const RESULT_INTROS = {
  time: "le chrono t’a coupé au milieu de la tournée. Voilà ton score.",
  collision: "les murs ont gagné. Voilà les points que tu leur as arrachés.",
  blacklisted: "les lutins t’ont viré, mais ils ont quand même compté tes points.",
};
const TOP_SCORE_INVITES = [
  ["Bordel. Ça se fête.", "Les lutins te doivent une tournée. Tape ton pseudo avant qu’ils passent la note en frais de traîneau."],
  ["Les lutins ferment leur gueule.", "Pour une fois, t’as livré autre chose qu’une haleine de whisky. Signe."],
  ["Ton foie perd. Tu gagnes.", "Laisse ton pseudo au classement. Le whisky, lui, a déjà laissé ses initiales sur ton foie."],
  ["Putain de miracle de Noël.", "T’as sauvé la tournée. Ta dignité, on la cherche encore dans la cheminée. Mets ton pseudo, on te rappelle."],
];

function pop(element, { duration, tilt, strength = 1, reducedMotion }) {
  const transform = `translateY(0) rotate(${tilt}deg) scale(${strength})`;
  if (reducedMotion) {
    return element.animate([
      { opacity: 0, transform },
      { opacity: 1, transform, offset: 0.1 },
      { opacity: 1, transform, offset: 0.82 },
      { opacity: 0, transform },
    ], { duration, easing: "ease-out" });
  }

  const overshoot = 1.16 * strength;
  return element.animate([
    { opacity: 0, transform: `translateY(24px) rotate(${tilt - 9}deg) scale(0.56, 0.41)` },
    { opacity: 1, transform: `translateY(-5px) rotate(${tilt + 3}deg) scale(${overshoot * 0.95}, ${overshoot * 1.1})`, offset: 0.12 },
    { opacity: 1, transform: `translateY(1px) rotate(${tilt - 2}deg) scale(${strength * 1.035}, ${strength * 0.94})`, offset: 0.21 },
    { opacity: 1, transform, offset: 0.32 },
    { opacity: 1, transform, offset: 0.77 },
    { opacity: 0, transform: `translateY(-20px) rotate(${tilt - 5}deg) scale(${strength * 0.75}, ${strength * 0.86})` },
  ], { duration, easing: "ease-out" });
}
const COUNTDOWN_FROM = 5;


export default class HUD {
  previewAlert = false;

  constructor(root) {
    this.root = document.createElement("section");
    this.root.className = "hud";
    this.root.hidden = true;
    this.root.lang = "fr";
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.root.innerHTML = `
      <div class="hud__damage" aria-hidden="true"></div>
      <div class="hud__stats">
        <div class="hud__score"><div class="hud__score-title"></div></div>
        <div class="hud__timer"></div>
        <div class="hud__life"></div>
      </div>
      <div class="hud__overlay" hidden>
        <section class="hud__card" role="region" aria-label="État de la partie">
          <img class="hud__letter-postmark" src="/textures/ui/santa-letter/north-pole-postmark.svg" alt="" aria-hidden="true">
          <div class="hud__card-content">
            <h1></h1>
            <p class="hud__details"></p>
            <div class="hud__result" hidden>
              <div class="hud__result-total">
                <strong data-result-score>0</strong><span>pts</span>
                <span class="hud__result-top" role="status" hidden>Dans le top ${SCORE_LIMIT} !</span>
              </div>
              <p class="hud__result-status" role="status" hidden></p>
              <dl class="hud__result-breakdown" aria-label="Détail des points"></dl>
              <dl class="hud__result-stats" aria-label="Résumé de la partie"></dl>
              <div class="hud__result-rating">
                <span class="hud__result-note">Note finale</span>
                <strong class="hud__result-rank" data-result-rank></strong>
                <span class="hud__result-title" data-result-title></span>
              </div>
            </div>
          </div>
          <div class="hud__actions" hidden>
            <button type="button" class="hud__button" data-replay data-axis-key="a">Rejouer</button>
            <button type="button" class="hud__button hud__button--secondary" data-leaderboard data-axis-key="x">Classement</button>
          </div>
        </section>
      </div>
      <nav class="hud__leaderboard-controls" aria-label="Classement" hidden>
        <button type="button" class="hud__button hud__button--secondary" data-result-back data-axis-key="x">Retour au rapport</button>
        <button type="button" class="hud__button" data-leaderboard-replay data-axis-key="a">Rejouer</button>
      </nav>
      <dialog class="hud__sign-callout" aria-labelledby="score-invite-title" aria-describedby="score-invite-rank score-invite-body">
        <div class="hud__sign-ranking" id="score-invite-rank"></div>
        <h2 id="score-invite-title"></h2>
        <p id="score-invite-body"></p>
        <div class="hud__sign-actions">
          <button type="button" class="hud__button" data-sign-score data-axis-key="s">Entrer mon pseudo</button>
          <button type="button" class="hud__button hud__button--secondary" data-skip-score data-axis-key="i">Passer</button>
        </div>
      </dialog>
      <section class="hud__signature" aria-label="Signer le score" tabindex="-1" hidden>
        <span class="hud__signature-caption">Une signature. Pas un aveu.</span>
        <h2>Ton pseudo</h2>
        <output></output>
        <p role="status"></p>
        <button type="button" class="hud__button hud__button--secondary">Annuler <kbd>W</kbd></button>
      </section>
      <p class="hud__notice" role="status"></p>
      <div class="hud__ending-fade" aria-hidden="true"></div>`;
    root.append(this.root);
    for (const button of this.root.querySelectorAll("[data-axis-key]")) {
      const { axisKey } = button.dataset;
      const icon = document.createElement("span");
      icon.className = "hud__axis-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.innerHTML = AXIS_ICONS[axisKey];
      button.prepend(icon);
      button.setAttribute("aria-description", `Bouton ${axisKey.toUpperCase()} de la borne Axis`);
    }
    const find = (selector) => this.root.querySelector(selector);
    this.statsBar = find(".hud__stats");
    this.score = new HudText("hud__score-value", "0", "gold");
    this.points = new HudText("hud__points", "", "gold");
    this.timer = new HudText("hud__timer-value", "0:00");
    this.timeBonus = new HudText("hud__time-bonus", "", "mint"); // le « +5 » discret du shot
    this.nextBeat = COUNTDOWN_FROM; // le prochain bip du compte à rebours, en secondes restantes
    this.bottle = new LifeBottle("hud__bottle");
    this.scoreLabel = new HudText("hud__label", "SCORE:", "candy");
    this.timerLabel = new HudText("hud__label", "TIME:", "candy");
    this.lifeLabel = new HudText("hud__label", "LIFE:", "candy");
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
    find(".hud__life").append(this.lifeLabel.element, this.bottle.element);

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
    this.card = find(".hud__card");
    this.cardContent = find(".hud__card-content");
    this.resultSummary = find(".hud__result");
    this.resultScore = find("[data-result-score]");
    this.resultRank = find("[data-result-rank]");
    this.resultTitle = find("[data-result-title]");
    this.resultBreakdown = find(".hud__result-breakdown");
    this.resultStats = find(".hud__result-stats");
    this.resultRating = find(".hud__result-rating");
    this.details = find(".hud__details");
    this.actions = find(".hud__actions");
    this.replay = find("[data-replay]");
    this.replay.onclick = () => this.navigate(this.onReplay);
    find("[data-leaderboard]").onclick = () => this.navigate(this.onLeaderboard);
    this.signCallout = find(".hud__sign-callout");
    this.signHeading = find("#score-invite-title");
    this.signRanking = find("#score-invite-rank");
    this.signPrompt = find("#score-invite-body");
    this.signCallout.addEventListener("cancel", (event) => event.preventDefault());
    this.signCallout.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
    });
    this.signStatus = find(".hud__result-status");
    this.topBadge = find(".hud__result-top");
    this.signButton = find("[data-sign-score]");
    this.skipScoreButton = find("[data-skip-score]");
    this.skipScoreButton.onclick = () => {
      if (!this.signCallout.open) return;
      this.onSkipScore?.();
      if (!this.actions.hidden) this.replay.focus({ preventScroll: true });
    };
    this.signature = new ScoreSignature(find(".hud__signature"));
    this.signButton.onclick = () => {
      if (!this.onSignScore || !this.signCallout.open || Axis.virtualKeyboard.isOpen) return;
      this.signCallout.close();
      this.card.inert = true;
      this.signature.open(this.onSignScore, () => {
        this.card.inert = false;
        this.showSigningOffer();
        const nextButton = this.availableActions()[0];
        nextButton?.focus({ preventScroll: true });
      });
    };
    this.leaderboardControls = find(".hud__leaderboard-controls");
    this.returnButton = find("[data-result-back]");
    find("[data-leaderboard-replay]").onclick = () => this.navigate(this.onReplay);
    this.returnButton.onclick = () => this.navigate(this.onReturnToResult);
    this.axisExitPending = false;
    this.onAxisExitAttempted = () => {
      this.axisExitPending = true;
      if (this.signCallout.open) this.signCallout.close();
    };
    this.onAxisExitCanceled = () => {
      queueMicrotask(() => {
        this.axisExitPending = false;
        this.showSigningOffer();
      });
    };
    this.onAxisExitCompleted = () => {
      queueMicrotask(() => { this.axisExitPending = false; });
    };
    this.onAxisAction = ({ id, key }) => {
      if (!Axis.ipcRenderer || id !== 1 || Axis.virtualKeyboard.isOpen || this.axisExitPending) return;
      const button = this.availableActions().find(action => action.dataset.axisKey === key);
      if (!button) return;
      // L'appui qui ouvre le clavier de signature ne doit pas valider ce clavier.
      queueMicrotask(() => {
        if (!this.axisExitPending && this.availableActions().includes(button)) button.click();
      });
    };
    Axis.addEventListener("exit:attempted", this.onAxisExitAttempted);
    Axis.addEventListener("exit:canceled", this.onAxisExitCanceled);
    Axis.addEventListener("exit:completed", this.onAxisExitCompleted);
    Axis.addEventListener("keydown", this.onAxisAction);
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
    apply(timerLabelSize, this.timerLabel, this.lifeLabel);
    apply(timerSize, this.timer);
    apply(bottleSize, this.bottle);
    apply(messageSize, this.banner);
    this.render();
  }

  /** Redessine tout : taille d’écran, réglages ou couleurs modifiés. */
  render() {
    for (const item of [
      this.scoreLabel, this.combo, this.score, this.points, this.timerLabel, this.timer, this.timeBonus, this.lifeLabel, this.bottle,
    ]) item.render();

  }

  setDebug(folder) {
    const applySizes = () => this.applySizes();
    const render = () => this.render();
    const sizes = {
      scoreLabelSize: "Score text size",
      scoreSize: "Score number size",
      timerLabelSize: "Time and life text size",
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
    const names = { cream: "Timer", candy: "Candy red labels", gold: "Gold score + points + bottle", bronze: "Ça passe + combo x2", silver: "Excellent + combo x3", brightGold: "Holy Shit + combo x4 / max", fire: "Score at max combo", danger: "Alert" };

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
    if (remaining <= LOW_TIME && this.timer.text !== time) this.pop(this.timer.element);
    this.timer.set(time, alert ? "danger" : "cream");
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
    this.displayedScore = gap < 1 ? score : Math.min(score, this.displayedScore + Math.max(gap * 8, 60) * delta);
    this.score.set(String(Math.floor(this.displayedScore)).replace(/\B(?=(\d{3})+$)/g, " "), this.fire.burning ? "fire" : "gold");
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

  /** Bannière et points pour tout passage réussi : « ÇA PASSE! » quand la note n’a pas son propre message. */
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

  showNotice(message, tone = "bonus") {
    this.noticeAnimation?.cancel();
    this.notice.textContent = message;
    this.notice.dataset.tone = tone;
    this.noticeAnimation = pop(this.notice, {
      duration: 2200, tilt: -4, reducedMotion: this.reducedMotion.matches,
    });
    this.noticeAnimation.onfinish = () => { this.notice.textContent = ""; };

  }

  showWarning() {
    this.clearResult();
    this.overlay.hidden = false;
    this.heading.textContent = "Du calme, bordel !";
    this.details.textContent = "Tu veux aller plus vite ? Très bien. Stabilise le contrôleur pour reprendre à +20 %.";
    this.showNotice("Bad Ass Achievement", "achievement");

    this.actions.hidden = true;
  }

  resume() {
    this.overlay.hidden = true;
    this.showNotice("Vitesse +20 %", "speed");
  }

  showEnding() {
    this.updateCountdown(0);
    this.statsBar.hidden = true;
    this.clearCombo();
    this.banner.clear();
    this.pointsAnimation?.cancel();
    this.noticeAnimation?.cancel();
    this.notice.textContent = "";
    this.overlay.hidden = true;
  }

  setEndingFade(opacity) {
    this.endingFade.style.opacity = opacity;
  }

  showResult(result, { instant = false } = {}) {
    this.clearResult();
    this.showEnding();
    this.overlay.classList.add("hud__overlay--result");

    this.root.hidden = false;
    this.overlay.hidden = false;
    this.cardContent.scrollTop = 0;
    this.heading.textContent = "Cher désastre,";
    this.resultSummary.hidden = false;
    const score = result?.score ?? 0;
    const { rank, rankTitle } = getScoreRank(score);
    this.resultScore.textContent = "0";
    this.resultRank.textContent = rank;
    this.resultSummary.dataset.rank = rank;
    this.resultTitle.textContent = result?.reason === "blacklisted" ? "Blacklisté du pôle Nord" : rankTitle;
    this.details.textContent = RESULT_INTROS[result?.reason] ?? "voilà tes points. Les dégâts sont en supplément.";
    const breakdown = [
      ["Survie", comboFormat.format(result?.survivalScore ?? 0) + " pts"],
      ["Figures réussies", comboFormat.format(result?.baseScore ?? 0) + " pts"],
      ["Bonus de combo", "+" + comboFormat.format(result?.comboBonus ?? 0) + " pts"],
    ];
    if (result?.collectibleScore) breakdown.push(["Objets ramassés", comboFormat.format(result.collectibleScore) + " pts"]);
    const stats = [
      ["Meilleur combo", comboFormat.format(result?.bestCombo ?? 0) + " de suite"],
    ];
    if (result?.passages !== undefined) stats.push(["Passages réussis", result.passed + " / " + result.passages]);
    this.setResultRows(this.resultBreakdown, breakdown);
    this.setResultRows(this.resultStats, stats);
    this.resultLines = [...this.resultSummary.querySelectorAll(".hud__result-line")];
    this.resultRating.classList.remove("is-revealed");
    this.actions.hidden = true;
    if (!instant && !this.reducedMotion.matches) this.onResultSound?.("card"); // le bulletin arrive
    this.resultReveal = {
      score,
      elapsed: 0,
      duration: score ? 2.4 : 0.5,
      revealed: 0,
      instant,
    };
    this.updateResult(0);
  }

  setResultRows(list, rows) {
    list.replaceChildren(...rows.map(([label, value]) => {
      const line = document.createElement("div");
      line.className = "hud__result-line";
      const term = document.createElement("dt");
      const amount = document.createElement("dd");
      term.textContent = label;
      amount.textContent = value;
      line.append(term, amount);
      return line;
    }));
  }

  updateResult(delta) {
    const reveal = this.resultReveal;
    if (!reveal) return;
    reveal.elapsed += delta;
    const reduced = this.reducedMotion.matches || reveal.instant;
    const progress = reduced ? 1 : Math.min(reveal.elapsed / reveal.duration, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const score = progress === 1 ? reveal.score : Math.floor(reveal.score * eased);
    this.resultScore.textContent = comboFormat.format(score);
    const tick = Math.floor(progress * 24);
    if (!reduced && tick > (reveal.tick ?? 0)) {
      reveal.tick = tick;
      this.onScoreTick?.(tick);
    }
    if (progress === 1 && !this.resultScoreReady) {
      this.resultScoreReady = true;
      this.showSigningOffer();
    }
    const revealed = reduced ? this.resultLines.length : Math.max(0, Math.min(
      this.resultLines.length, Math.floor((reveal.elapsed - reveal.duration - 0.2) / 0.4) + 1,
    ));
    while (reveal.revealed < revealed) {
      const line = this.resultLines[reveal.revealed++];
      line.classList.add("is-revealed");
      if (!reduced) this.onResultSound?.("line");
      if (!reduced) this.followResultLine(line);
    }
    const finish = reveal.duration + 0.2 + this.resultLines.length * 0.4 + 0.45;
    if (reduced || reveal.elapsed >= finish) {
      this.resultReveal = null;
      this.resultRating.classList.add("is-revealed");
      if (!reduced) {
        this.onResultSound?.("rank"); // le tampon du rang tombe sur le bulletin
        this.resultRankAnimation = this.resultRank.animate([
          { transform: "scale(1.7) rotate(-18deg)", opacity: 0 },
          { transform: "scale(0.95) rotate(-8deg)", opacity: 1, offset: 0.7 },
          { transform: "scale(1) rotate(-8deg)", opacity: 1 },
        ], { duration: 420, easing: "ease-out" });
      }
      this.actions.hidden = false;
      this.showSigningOffer();
      const buttons = this.availableActions();
      if (!buttons.includes(document.activeElement)) {
        buttons[0]?.focus({ preventScroll: true });
      }
    }
  }

  followResultLine(line) {
    const overflow = line.getBoundingClientRect().bottom - this.cardContent.getBoundingClientRect().bottom + 12;
    if (overflow > 0) {
      this.cardContent.scrollBy({ top: overflow, behavior: this.reducedMotion.matches ? "instant" : "smooth" });
    }
  }

  dismissResult() {
    this.resultReveal = null;
    this.overlay.inert = true;
    this.overlay.classList.add("hud__overlay--leaving");
  }

  setSigning({ message, place, canSign }) {
    this.signStatus.textContent = message;
    this.signRanking.textContent = place ? `Top ${SCORE_LIMIT} · Place n° ${place}` : "";
    this.topBadge.textContent = place ? `Top ${SCORE_LIMIT} · n° ${place}` : "";
    this.scoreQualifies = Boolean(place);
    this.canSign = canSign;
    this.showSigningOffer();
  }

  showSigningOffer() {
    this.topBadge.hidden = !this.resultScoreReady || !this.scoreQualifies;
    this.signStatus.hidden = !this.resultScoreReady || !this.signStatus.textContent;
    if (!this.resultScoreReady || !this.canSign) {
      if (this.signCallout.open) this.signCallout.close();
      return;
    }
    if (this.resultReveal || this.signCallout.open || this.card.inert || Axis.virtualKeyboard.isOpen || this.axisExitPending) return;
    if (!this.signHeading.textContent) {
      const [heading, prompt] = TOP_SCORE_INVITES[Math.floor(Math.random() * TOP_SCORE_INVITES.length)];
      this.signHeading.textContent = heading;
      this.signPrompt.textContent = prompt;
    }
    this.signCallout.showModal();
    this.signButton.focus({ preventScroll: true });
  }

  showLeaderboard() {
    this.hide();
    this.root.hidden = false;
    this.leaderboardControls.hidden = false;
    this.returnButton.focus({ preventScroll: true });
  }

  availableActions() {
    if (this.root.hidden) return [];
    if (this.signCallout.open) return [...this.signCallout.querySelectorAll("button:not(:disabled)")];
    if (!this.leaderboardControls.hidden) return [...this.leaderboardControls.querySelectorAll("button:not(:disabled)")];
    if (this.overlay.hidden || this.overlay.inert || this.card.inert) return [];
    return this.actions.hidden ? [] : [...this.actions.querySelectorAll("button:not(:disabled)")];
  }

  clearResult() {
    this.signature.close({ force: true });
    this.card.inert = false;
    this.resultScoreReady = false;
    this.setSigning({ message: "", place: null, canSign: false });
    this.signHeading.textContent = "";
    this.resultReveal = null;
    this.resultLines = [];
    this.resultRankAnimation?.cancel();
    this.resultSummary.hidden = true;
    this.overlay.inert = false;
    this.details.hidden = false;
    this.overlay.classList.remove("hud__overlay--result", "hud__overlay--leaving");

  }

  async navigate(action) {
    const buttons = this.availableActions();
    for (const button of buttons) button.disabled = true;

    try {
      await action();
    } catch (error) {
      this.details.textContent = "Impossible de charger la scène. Réessaie.";
      if (!this.leaderboardControls.hidden) this.showNotice("Impossible de charger la scène. Réessaie.", "danger");
      console.error(error);
    } finally {
      for (const button of buttons) button.disabled = false;

    }
  }

  hide() {
    this.clearResult();
    this.nextBeat = COUNTDOWN_FROM;
    this.timeBonusAnimation?.cancel();
    this.timeBonus.set("");

    this.root.hidden = true;
    this.leaderboardControls.hidden = true;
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

  destroy() {
    this.hide();
    Axis.removeEventListener("exit:attempted", this.onAxisExitAttempted);
    Axis.removeEventListener("exit:canceled", this.onAxisExitCanceled);
    Axis.removeEventListener("exit:completed", this.onAxisExitCompleted);
    Axis.removeEventListener("keydown", this.onAxisAction);
  }
}
