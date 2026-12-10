export default class Time {
  constructor() {
    this.start = null;
    this.previous = null;
    this.delta = 0;
    this.elapsed = 0;
  }

  tick(timestamp) {
    const seconds = timestamp / 1000;
    this.start ??= seconds;
    this.previous ??= seconds;

    // Limite le pas de simulation au retour d’un onglet en arrière-plan.
    this.delta = Math.min(Math.max(0, seconds - this.previous), 0.05);
    this.elapsed = seconds - this.start;
    this.previous = seconds;
  }
}
