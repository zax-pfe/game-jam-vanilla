import { color, mix, smoothstep } from "three/tsl";
import { ROW_FADE_SECONDS } from "./MenuLabel.js";

const VEIL_COLOR = "#04081c";
const VEIL_OPACITY = 0.62;

/** Assombrit la scène derrière un écran du menu, en fondu à l'arrivée (`time`) et à la sortie (`exit`). */
export function applyMenuVeil(result, time, exit, exitSeconds) {
  const veil = smoothstep(0, ROW_FADE_SECONDS, time)
    .mul(smoothstep(0, exitSeconds, exit).oneMinus()).mul(VEIL_OPACITY);
  result.rgb.assign(mix(result.rgb, color(VEIL_COLOR), veil));
}
