import Axis from "../../../axis/axis.js";
import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { getScoreRank } from "../../Game/ranks.js";
import { CONFIRM_ICON } from "../Components/AxisIcon.js";
import GradeBanner from "../Components/GradeBanner.js";
import ComboLabel from "../Components/ComboLabel.js";
import ScoreFire from "../Components/ScoreFire.js";
import LifeBottle from "../Components/LifeBottle.js";
import HudText from "../Components/HudText.js";
import MenuConfirm from "../Components/MenuConfirm.js";
import { arrowSteps, joystickSteps, moveMenuFocus } from "../Components/MenuNavigation.js";
import ScoreSignature from "../Components/ScoreSignature.js";
import { HUD_STYLE, PALETTES } from "../Components/hudStyle.js";

const LOW_TIME = 10; // secondes restantes à partir desquelles le chrono passe en alerte

const comboFormat = new Intl.NumberFormat("fr-FR");
const formatDuration = (seconds) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
const TOP_SCORE_HEADLINES = [
  "Tu gères, mon salaud\u00a0!",
  `Putain, t’es dans le top ${SCORE_LIMIT}\u00a0!`,
  "Bordel, tu gères\u00a0!",
];
const TOP_SCORE_PROMPTS = [
  "Signe ici.",
  "Ton blaze, mon héros.",
  "Ton pseudo, champion.",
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
const VIEW_EXIT_MS = 320; // sortie d'une étape de l'écran de fin, définie dans OutroResult.css

// Les contours du lettrage doré reprennent le texte depuis l'attribut data-text.
function setArcadeText(element, text) {
  element.textContent = text;
  element.dataset.text = text;
}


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
        <div class="hud__score">
          <div class="hud__score-title"></div>
          <div class="hud__score-row"></div>
        </div>
        <div class="hud__timer"></div>
        <div class="hud__life"></div>
      </div>
      <div class="hud__overlay" hidden>
        <section class="hud__card" role="region" aria-label="État de la partie">
          <div class="hud__card-content">
            <h1></h1>
            <p class="hud__details"></p>
            <div class="hud__result" hidden>
              <div class="hud__result-total">
                <strong class="hud__arcade" data-result-score></strong><span>pts</span>
                <span class="hud__result-top" role="status" hidden>Dans le top ${SCORE_LIMIT} !</span>
              </div>
              <div class="hud__result-summary" hidden>
                <dl class="hud__result-stats" aria-label="Résumé de la partie">
                  <div class="hud__result-line"><dt>Meilleur combo</dt><dd data-best-combo></dd></div>
                  <div class="hud__result-line"><dt>Murs franchis</dt><dd data-walls-cleared></dd></div>
                  <div class="hud__result-line"><dt>Temps de survie</dt><dd data-survival-time></dd></div>
                </dl>
                <div class="hud__result-line hud__result-grade">
                  <span class="hud__result-rank hud__arcade" data-result-rank role="img"></span>
                  <div class="hud__result-rating">
                    <span class="hud__result-rating-label">Mon rating&nbsp;:</span>
                    <span class="hud__result-title" data-result-title></span>
                  </div>
                </div>
                <p class="hud__result-status" role="status" hidden></p>
              </div>
              <section class="hud__invite" aria-labelledby="score-invite-title" aria-describedby="score-invite-body" hidden>
                <p class="hud__invite-top">Top ${SCORE_LIMIT}</p>
                <h2 class="hud__invite-heading" id="score-invite-title">
                  <span class="hud__invite-place hud__arcade" data-invite-place role="img"></span>
                  <span data-invite-headline></span>
                </h2>
                <p class="hud__invite-body" id="score-invite-body"></p>
                <div class="hud__actions" data-invite-actions>
                  <button type="button" class="hud__button" data-sign-score><span class="hud__button-label">Signer</span></button>
                  <button type="button" class="hud__button" data-skip-score><span class="hud__button-label">Passer</span></button>
                </div>
              </section>
            </div>
          </div>
          <div class="hud__actions" data-result-actions hidden>
            <button type="button" class="hud__button" data-leaderboard><span class="hud__button-label">Classement</span></button>
            <button type="button" class="hud__button" data-replay><span class="hud__button-label">Rejouer</span></button>
          </div>
          <section class="hud__signature" aria-label="Signer le score" tabindex="-1" hidden>
            <h2 class="hud__arcade" data-text="Ton pseudo">Ton pseudo</h2>
            <p class="hud__signature-caption">Une signature. Pas un aveu.</p>
            <div class="hud__signature-row hud__signature-row--head" aria-hidden="true"><span>Rang</span><span>Pseudo</span><span>Score</span></div>
            <div class="hud__signature-row"><span data-signature-place></span><output></output><span data-signature-score></span></div>
            <p class="hud__signature-status" role="status"></p>
          </section>
        </section>
      </div>
      <nav class="hud__leaderboard-controls" aria-label="Classement" hidden>
        <button type="button" class="hud__button" data-result-back><span class="hud__button-label">Retour au score</span></button>
        <button type="button" class="hud__button" data-leaderboard-replay><span class="hud__button-label">Rejouer</span></button>
      </nav>
      <p class="hud__notice" role="status"></p>
      <div class="hud__ending-fade" aria-hidden="true"></div>`;
    root.append(this.root);
    for (const button of this.root.querySelectorAll(".hud__button")) {
      button.insertAdjacentHTML("afterbegin", CONFIRM_ICON);
      button.addEventListener("pointerenter", () => {
        if (this.leaderboardControls.contains(button)) return;
        if (this.canChoose && this.availableActions().includes(button)) this.focusAction(button);
      });
      button.addEventListener("focus", () => {
        if (this.canChoose && this.availableActions().includes(button)) this.selectAction(button);
      });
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
    find(".hud__score-title").append(this.scoreLabel.element);
    const scoreValue = document.createElement("div");
    scoreValue.className = "hud__score-number";
    scoreValue.append(this.fire.element, this.score.element);
    find(".hud__score-row").append(scoreValue, this.combo.element);
    find(".hud__score").append(this.points.element);
    find(".hud__timer").prepend(this.timerLabel.element, this.timer.element);
    find(".hud__timer").append(this.timeBonus.element);
    find(".hud__life").append(this.lifeLabel.element, this.bottle.element);

    this.banner = new GradeBanner();
    find(".hud__timer").append(this.banner.element);
    this.displayedScore = 0;
    this.applySizes();
    window.addEventListener("resize", () => this.render());
    this.damage = find(".hud__damage");
    this.notice = find(".hud__notice");
    this.overlay = find(".hud__overlay");
    this.endingFade = find(".hud__ending-fade");
    this.heading = find("h1");
    this.card = find(".hud__card");
    this.resultSummary = find(".hud__result");
    this.resultScore = find("[data-result-score]");
    this.resultRank = find("[data-result-rank]");
    this.resultTitle = find("[data-result-title]");
    this.bestCombo = find("[data-best-combo]");
    this.wallsCleared = find("[data-walls-cleared]");
    this.survivalTime = find("[data-survival-time]");
    this.details = find(".hud__details");
    this.confirmation = new MenuConfirm();
    const choose = (button, action) => {
      button.onclick = async () => {
        if (this.axisExitPending || Axis.virtualKeyboard.isOpen || !this.availableActions().includes(button)) return;
        const label = button.querySelector(".hud__button-label");
        if (await this.confirmation.play(label) && this.availableActions().includes(button)) action();
      };
    };
    this.replay = find("[data-replay]");
    choose(this.replay, () => this.navigate(this.onReplay));
    choose(find("[data-leaderboard]"), () => this.navigate(this.onLeaderboard));
    this.invitePlace = find("[data-invite-place]");
    this.inviteHeadline = find("[data-invite-headline]");
    this.invitePrompt = find("#score-invite-body");
    this.signStatus = find(".hud__result-status");
    this.topBadge = find(".hud__result-top");
    this.signButton = find("[data-sign-score]");
    this.skipScoreButton = find("[data-skip-score]");
    choose(this.skipScoreButton, () => {
      if (this.view === "invite") this.onSkipScore?.();
    });
    this.signature = new ScoreSignature(find(".hud__signature"));
    this.signaturePlace = find("[data-signature-place]");
    this.signatureScore = find("[data-signature-score]");
    choose(this.signButton, () => {
      if (this.view !== "invite" || !this.onSignScore) return;
      this.signing = true;
      this.showView("entry");
    });
    // Étapes de l'écran de fin, une fois le score compté : éléments affichés par chacune.
    this.cardContent = find(".hud__card-content");
    this.views = {
      summary: [this.cardContent, find(".hud__result-summary"), find("[data-result-actions]")],
      invite: [this.cardContent, find(".hud__invite")],
      entry: [this.signature.panel],
    };
    this.view = null;
    this.leaderboardControls = find(".hud__leaderboard-controls");
    this.returnButton = find("[data-result-back]");
    choose(find("[data-leaderboard-replay]"), () => this.navigate(this.onReplay));
    choose(this.returnButton, () => this.navigate(this.onReturnToResult));
    this.axisExitPending = false;
    this.onAxisExitAttempted = () => {
      this.axisExitPending = true;
      this.confirmation.cancel();
    };
    this.onAxisExitCanceled = () => {
      queueMicrotask(() => { this.axisExitPending = false; });
    };
    this.onAxisExitCompleted = () => {
      queueMicrotask(() => { this.axisExitPending = false; });
    };
    this.root.addEventListener("keydown", (event) => {
      if (!this.canChoose) return;
      if (event.key === "Enter" && event.target instanceof HTMLButtonElement) {
        event.preventDefault();
        return;
      }
      const step = arrowSteps[event.key];
      if (!step || !this.availableActions().length) return;
      event.preventDefault();
      this.moveFocus(step);
    });
    this.onAxisMove = ({ id, direction }) => {
      const step = joystickSteps[direction];
      if (id === 1 && step && this.canChoose) this.moveFocus(step);
    };
    this.onAxisAction = ({ id, key }) => {
      if (id !== 1 || key !== "a" || !this.canChoose) return;
      const buttons = this.availableActions();
      const button = buttons.includes(this.selectedAction) ? this.selectedAction : this.defaultAction(buttons);
      if (!button) return;
      // L'appui qui ouvre le clavier de signature ne doit pas valider ce clavier.
      queueMicrotask(() => {
        if (this.canChoose && this.availableActions().includes(button)) button.click();
      });
    };
    Axis.addEventListener("exit:attempted", this.onAxisExitAttempted);
    Axis.addEventListener("exit:canceled", this.onAxisExitCanceled);
    Axis.addEventListener("exit:completed", this.onAxisExitCompleted);
    Axis.addEventListener("keydown", this.onAxisAction);
    Axis.addEventListener("joystick:quickmove", this.onAxisMove);
  }

  get canChoose() {
    return !this.axisExitPending && !this.confirmation.active && !Axis.virtualKeyboard.isOpen;
  }

  defaultAction(buttons) {
    if (buttons.includes(this.returnButton)) return this.returnButton;
    return buttons.includes(this.replay) ? this.replay : buttons[0];
  }

  selectAction(button) {
    if (this.selectedAction === button) return;
    this.selectedAction?.removeAttribute("data-menu-selected");
    this.selectedAction = button;
    button?.setAttribute("data-menu-selected", "");
  }

  focusAction(button) {
    this.selectAction(button);
    button?.focus({ preventScroll: true });
  }

  moveFocus(step) {
    const buttons = this.availableActions();
    this.selectAction(moveMenuFocus(buttons, step, this.defaultAction(buttons), this.selectedAction));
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
    const alert = remaining <= LOW_TIME || this.previewAlert;
    const time = formatDuration(remaining);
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

  /** Combo au-dessus du score, et score en feu au maximum. `multiplier` à 1 : combo perdu. */
  showCombo({ multiplier, max }) {
    if (multiplier === 1) {
      this.fire.burning = false;
      this.combo.lose();
      return;
    }
    this.combo.show({ multiplier, max });
    this.fire.burning = max;
  }

  clearCombo() {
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

  /** `signing` : voir setSigning. `instant` affiche le score sans le faire défiler. */
  showResult(result, { instant = false, signing } = {}) {
    this.clearResult();
    if (signing) this.setSigning(signing);
    this.showEnding();
    this.overlay.classList.add("hud__overlay--result");

    this.root.hidden = false;
    this.overlay.hidden = false;
    this.heading.textContent = "Score final";
    this.details.textContent = "";
    this.resultSummary.hidden = false;
    const score = result?.score ?? 0;
    const { rank, rankTitle } = result?.rank && result?.rankTitle ? result : getScoreRank(score);
    setArcadeText(this.resultScore, "0");
    setArcadeText(this.resultRank, rank);
    this.resultRank.dataset.rank = rank;
    this.resultRank.setAttribute("aria-label", `Note finale ${rank}`);
    this.resultTitle.textContent = result?.reason === "blacklisted" ? "Blacklisté du pôle Nord" : rankTitle;
    this.bestCombo.textContent = comboFormat.format(result?.bestCombo ?? 0) + " de suite";
    this.wallsCleared.textContent = result?.passages === undefined ? "—" : result.passed + " / " + result.passages;
    this.survivalTime.textContent = Number.isFinite(result?.elapsed) ? formatDuration(Math.floor(result.elapsed)) : "—";
    this.signatureScore.textContent = comboFormat.format(score);
    this.resultSounds = !instant && !this.reducedMotion.matches;
    if (this.resultSounds) this.onResultSound?.("card"); // le score arrive
    this.resultReveal = {
      score,
      elapsed: 0,
      duration: score ? 2.4 : 0.5,
      instant,
    };
    this.updateResult(0);
  }

  updateResult(delta) {
    const reveal = this.resultReveal;
    if (!reveal) return;
    reveal.elapsed += delta;
    const reduced = this.reducedMotion.matches || reveal.instant;
    const progress = reduced ? 1 : Math.min(reveal.elapsed / reveal.duration, 1);
    const eased = progress * progress * (3 - 2 * progress);
    const score = progress === 1 ? reveal.score : Math.floor(reveal.score * eased);
    setArcadeText(this.resultScore, comboFormat.format(score));
    const tick = Math.floor(progress * 24);
    if (!reduced && tick > (reveal.tick ?? 0)) {
      reveal.tick = tick;
      this.onScoreTick?.(tick);
    }
    if (progress === 1) {
      this.resultReveal = null;
      this.resultScoreReady = true;
      this.updateView();
    }
  }

  dismissResult() {
    this.resultReveal = null;
    this.overlay.inert = true;
    this.overlay.classList.add("hud__overlay--leaving");
  }

  /** `place` : rang obtenu dans le top, ou null. `canSign` : proposer au joueur d'entrer son pseudo. */
  setSigning({ message, place, canSign }) {
    this.signStatus.textContent = message;
    this.signStatus.hidden = !message;
    this.topBadge.textContent = place ? `Top ${SCORE_LIMIT} · n° ${place}` : "";
    this.canSign = canSign;
    if (place) {
      this.inviteCopy ??= {
        headline: TOP_SCORE_HEADLINES[Math.floor(Math.random() * TOP_SCORE_HEADLINES.length)],
        prompt: TOP_SCORE_PROMPTS[Math.floor(Math.random() * TOP_SCORE_PROMPTS.length)],
      };
      setArcadeText(this.invitePlace, `#${place}`);
      this.invitePlace.setAttribute("aria-label", `Place n° ${place}`);
      this.inviteHeadline.textContent = place <= 3 ? "Putain, le podium\u00a0!" : this.inviteCopy.headline;
      this.invitePrompt.textContent = this.inviteCopy.prompt;
      this.signaturePlace.textContent = place;
    }
    this.updateView();
  }

  /** Choisit l'étape après le score : invitation à signer s'il entre dans le top, sinon le bilan. */
  updateView() {
    if (!this.resultScoreReady || this.signing) return;
    this.topBadge.hidden = this.canSign || !this.topBadge.textContent;
    this.showView(this.canSign ? "invite" : "summary");
  }

  /** L'étape actuelle sort, puis la suivante arrive. Les éléments communs aux deux restent en place. */
  showView(view) {
    if (this.view === view) return;
    this.selectAction(null);
    const next = this.views[view];
    const leaving = (this.views[this.view] ?? []).filter((element) => !next.includes(element));
    this.view = view;
    clearTimeout(this.viewTimer);
    const enter = () => {
      for (const element of leaving) {
        element.hidden = true;
        element.classList.remove("is-leaving");
      }
      for (const element of next) element.hidden = false;
      if (this.resultSounds) this.onResultSound?.("line");
      if (view === "entry") this.signature.open(this.onSignScore, () => this.finishSigning());
      else this.focusAction(view === "invite" ? this.signButton : this.replay);
    };
    if (!leaving.length || this.reducedMotion.matches) {
      enter();
      return;
    }
    for (const element of leaving) element.classList.add("is-leaving");
    this.viewTimer = setTimeout(enter, VIEW_EXIT_MS);
  }

  /** Pseudo enregistré : place au bilan. Saisie annulée : retour à l'invitation. */
  finishSigning() {
    this.signing = false;
    this.updateView();
  }

  clearView() {
    clearTimeout(this.viewTimer);
    this.selectAction(null);
    this.view = null;
    this.signing = false;
    for (const element of Object.values(this.views).flat()) {
      element.hidden = element !== this.cardContent;
      element.classList.remove("is-leaving");
    }
  }

  showLeaderboard() {
    this.hide();
    this.root.hidden = false;
    this.leaderboardControls.hidden = false;
    this.focusAction(this.returnButton);
  }

  availableActions() {
    if (this.root.hidden) return [];
    if (!this.leaderboardControls.hidden) return [...this.leaderboardControls.querySelectorAll("button:not(:disabled)")];
    if (this.overlay.hidden || this.overlay.inert) return [];
    return [...this.card.querySelectorAll("button:not(:disabled)")].filter(button => !button.closest("[hidden], .is-leaving"));
  }

  clearResult() {
    this.confirmation.cancel();
    this.signature.close({ force: true });
    this.resultScoreReady = false;
    this.clearView();
    this.topBadge.hidden = true;
    this.inviteCopy = null;
    this.setSigning({ message: "", place: null, canSign: false });
    this.resultReveal = null;
    this.resultSummary.hidden = true;
    this.overlay.inert = false;
    this.details.hidden = false;
    this.overlay.classList.remove("hud__overlay--result", "hud__overlay--leaving");

  }

  async navigate(action) {
    const buttons = this.availableActions();
    for (const button of buttons) button.disabled = true;

    let navigated = false;
    try {
      await action();
      navigated = true;
    } catch (error) {
      this.details.textContent = "Impossible de charger la scène. Réessaie.";
      if (!this.leaderboardControls.hidden) this.showNotice("Impossible de charger la scène. Réessaie.", "danger");
      console.error(error);
    } finally {
      for (const button of buttons) button.disabled = false;
      if (!navigated) {
        this.overlay.inert = false;
        this.overlay.classList.remove("hud__overlay--leaving");
        this.focusAction(this.defaultAction(this.availableActions()));
      }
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
    Axis.removeEventListener("joystick:quickmove", this.onAxisMove);
  }
}
