export default class Time {
  constructor() {
    this.start = null;
    this.previous = null;
    this.delta = 0;
    this.realDelta = 0;
    this.elapsed = 0;
  }

  tick(timestamp) {
    const seconds = timestamp / 1000;
    this.start ??= seconds;
    this.previous ??= seconds;

    // Le chrono utilise le temps écoulé ; on borne le pas des animations.
    this.realDelta = Math.max(0, seconds - this.previous);
    this.delta = Math.min(this.realDelta, 0.05);
    this.elapsed = seconds - this.start;
    this.previous = seconds;
  }

  resetFrame() {
    this.previous = null;
  }
}
