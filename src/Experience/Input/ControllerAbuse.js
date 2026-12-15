const SAMPLE_MS = 35;
const FAST_SPEED = 4;
const QUIET_SPEED = 0.55;
const EPISODE_MS = 750;

export default class ControllerAbuse {
  reset() {
    this.sample = null;
    this.fastStart = 0;
    this.lastFast = -Infinity;
    this.reversals = [];
    this.direction = null;
  }

  constructor() {
    this.lastMotion = -Infinity;
    this.reset();
  }

  observe(x, y, now) {
    const previous = this.sample;
    if (!previous) {
      this.sample = { x, y, now };
      return false;
    }
    const interval = now - previous.now;
    if (interval < SAMPLE_MS) return false;
    this.sample = { x, y, now };
    const dx = x - previous.x;
    const dy = y - previous.y;
    const speed = 1000 * Math.max(Math.abs(dx), Math.abs(dy)) / interval;
    if (speed >= QUIET_SPEED) this.lastMotion = now;
    if (speed < FAST_SPEED) return false;

    if (now - this.lastFast > 150) {
      this.fastStart = now;
      this.reversals.length = 0;
      this.direction = null;
    }
    const axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    const sign = Math.sign(axis === "x" ? dx : dy);
    if (this.direction?.axis === axis && this.direction.sign !== sign) this.reversals.push(now);
    this.direction = { axis, sign };
    this.lastFast = now;
    this.reversals = this.reversals.filter((timestamp) => now - timestamp < EPISODE_MS);
    return this.reversals.length >= 3 || now - this.fastStart >= 450;
  }

  isQuiet(now) {
    return now - this.lastMotion >= 650;
  }
}
