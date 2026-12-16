const PASSAGE_STATUS = {
  Excellent: "Précision d’excellence",
  Perfect: "Sacrément bien visé",
  Good: "Propre",
  OK: "Passage de justesse",
  Cheater: "Malin, le mini-Santa. Ça passe",
  "Not passed": "La prochaine fois, vise le trou",
};

export default class HUD {
  constructor(root) {
    this.root = document.createElement("section");
    this.root.className = "hud";
    this.root.hidden = true;
    this.root.lang = "fr";
    this.root.innerHTML = `
      <div class="hud__stats">
        <div><small>Score</small><strong data-score>0</strong></div>
        <div><small>Vies</small><strong data-lives>5 / 5</strong></div>
        <div><small>Temps</small><strong data-time>1:30</strong></div>
      </div>
      <p class="hud__points" role="status"></p>
      <p class="hud__passage" role="status"><span data-grade-label></span><span class="hud__passage-status"></span></p>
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
    this.stats = ["score", "lives", "time"].map((key) =>
      find("[data-" + key + "]"),
    );
    this.points = find(".hud__points");
    this.passage = find(".hud__passage");
    this.passageGrade = find("[data-grade-label]");
    this.passageStatus = find(".hud__passage-status");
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

  update(run, maxLives) {
    this.root.hidden = false;
    this.statsBar.hidden = false;
    const remaining = Math.ceil(run.remaining);
    const time =
      Math.floor(remaining / 60) +
      ":" +
      String(remaining % 60).padStart(2, "0");
    const values = [String(run.score), run.lives + " / " + maxLives, time];
    for (const [index, node] of this.stats.entries()) {
      if (node.textContent !== values[index]) node.textContent = values[index];
    }
  }

  showPassage({ label, grade, points }) {
    this.passageAnimation?.cancel();
    this.passageGrade.textContent = label;
    this.passageStatus.textContent = PASSAGE_STATUS[grade];
    this.passage.dataset.grade = grade;
    this.passageAnimation = this.passage.animate(
      [
        { opacity: 0 },
        { opacity: 1, offset: 0.1 },
        { opacity: 1, offset: 0.76 },
        { opacity: 0 },
      ],
      { duration: 1700, easing: "ease-out" },
    );
    this.passageAnimation.onfinish = () => this.clearPassage();
    if (points > 0) this.showPoints(points);
  }

  clearPassage() {
    this.passageAnimation?.cancel();
    this.passageGrade.textContent = "";
    this.passageStatus.textContent = "";
  }

  showPoints(points) {
    this.pointsAnimation?.cancel();
    this.points.textContent = "+" + points;
    this.pointsAnimation = this.points.animate(
      [
        { opacity: 0, transform: "translateY(0.25em)" },
        { opacity: 1, transform: "translateY(0)", offset: 0.13 },
        { opacity: 1, transform: "translateY(0)", offset: 0.68 },
        { opacity: 0, transform: "translateY(-0.2em)" },
      ],
      { duration: 1450, easing: "ease-out" },
    );
    this.pointsAnimation.onfinish = () => {
      this.points.textContent = "";
    };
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
    this.statsBar.hidden = true;
    this.clearPassage();
    this.pointsAnimation?.cancel();
    this.points.textContent = "";
  }

  setEndingFade(opacity) {
    this.endingFade.style.opacity = opacity;
  }

  showResult(result) {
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
      const summary =
        score + " pts · Record " + best + " · Meilleur combo " + bestCombo;
      const message = newRecord ? " · HO HO HOLLY SHIT!" : "";
      const cause = {
        time: "Temps écoulé",
        collision: "Plus de vies",
        blacklisted: "« Chao. »",
      };
      this.details.textContent = cause[reason] + " · " + summary + message;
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
    this.root.hidden = true;
    this.overlay.hidden = true;
    this.endingFade.style.opacity = "";
    this.clearPassage();
    this.noticeAnimation?.cancel();
    this.pointsAnimation?.cancel();
    this.points.textContent = "";
    this.notice.textContent = "";
  }
}
