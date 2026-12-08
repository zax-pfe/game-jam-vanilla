import EventEmitter from "./EventEmitter.js";

/**
 * Horloge du jeu. Toutes les valeurs sont en SECONDES.
 * - delta   : temps depuis la frame precedente (plafonne pour eviter les sauts au retour d'onglet)
 * - elapsed : temps total depuis le lancement
 *
 * `tick()` est appele par la boucle du renderer (voir Experience.js).
 */
export default class Time extends EventEmitter {
  constructor() {
    super();

    this.maxDelta = 1 / 20;
    this.start = null; // fixe a la 1re frame (le timestamp rAF peut preceder performance.now())
    this.current = 0;
    this.elapsed = 0;
    this.delta = 1 / 60;
  }

  tick(timestamp = performance.now()) {
    const current = timestamp / 1000;
    if (this.start === null) {
      this.start = current;
      this.current = current;
    }
    this.delta = Math.min(Math.max(current - this.current, 0), this.maxDelta);
    this.current = current;
    this.elapsed = this.current - this.start;

    this.trigger("tick");
  }
}
