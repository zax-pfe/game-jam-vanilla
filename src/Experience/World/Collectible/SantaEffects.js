/**
 * Ce qui arrive au Père Noël quand il mange quelque chose.
 * Agit sur santaRoll (pas sur sa taille de jeu, que règlent la souris et la barre).
 */
export default class SantaEffects {
  constructor(santaRoll) {
    this.santaRoll = santaRoll;
    this.amount = 0;
    this.duration = 1;
    this.t = 1;
  }

  /** amount > 0 : il gonfle amount < 0 : il rétrécit. Puis il revient. */
  grow(amount, duration = 0.22) {
    this.amount = amount;
    this.duration = duration;
    this.t = 0;
  }

  update(delta) {
    if (this.t >= 1) return;
    this.t = Math.min(1, this.t + delta / this.duration);
    const k = this.amount * Math.sin(this.t * Math.PI);
    this.santaRoll.scale.set(1 + k, 1 + k * 0.5, 1 + k);
  }
}
