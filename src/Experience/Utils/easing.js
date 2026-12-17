import { MathUtils } from "three/webgpu";

/** Départ et arrivée en douceur, progression de 0 à 1. `power` : 1 linéaire, 3 cubique, plus haut = plus marqué. */
export function powerInOut(progress, power) {
  const t = MathUtils.clamp(progress, 0, 1);
  return t < 0.5 ? (2 * t) ** power / 2 : 1 - (2 - 2 * t) ** power / 2;
}
