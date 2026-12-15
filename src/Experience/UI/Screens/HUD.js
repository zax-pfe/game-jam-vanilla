export default class HUD {
  constructor(root) {
    this.passage = document.createElement("p");
    this.passage.className = "hud__passage";
    this.passage.setAttribute("role", "status");
    this.passageGrade = document.createElement("span");
    this.passageStatus = document.createElement("span");
    this.passageStatus.className = "hud__passage-status";
    this.passage.append(this.passageGrade, this.passageStatus);
    root.append(this.passage);
  }

  showPassage(label) {
    this.clearPassage();
    this.passageGrade.textContent = label;
    this.passageStatus.textContent = label === "Not passed" ? "" : "Wall passed";
    this.passage.dataset.grade = label;
    this.passageAnimation = this.passage.animate([
      { opacity: 0 },
      { opacity: 1, offset: 0.10 },
      { opacity: 1, offset: 0.76 },
      { opacity: 0 },
    ], { duration: 1700, easing: "ease-out" });
  }

  clearPassage() {
    this.passageAnimation?.cancel();
    this.passageGrade.textContent = "";
    this.passageStatus.textContent = "";
  }
}
