import axisA from "axis-api/src/templates/icons/icon-a.html?raw";
import axisI from "axis-api/src/templates/icons/icon-i.html?raw";
import axisS from "axis-api/src/templates/icons/icon-s.html?raw";
import axisX from "axis-api/src/templates/icons/icon-x.html?raw";

const AXIS_ICONS = { a: axisA, i: axisI, s: axisS, x: axisX };

/** Ajoute devant le texte du bouton le logo de la touche Axis nommée dans data-axis-key. */
export function addAxisIcon(button) {
  const { axisKey } = button.dataset;
  const icon = document.createElement("span");
  icon.className = "hud__axis-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML = AXIS_ICONS[axisKey];
  button.prepend(icon);
  button.setAttribute("aria-description", `Bouton ${axisKey.toUpperCase()} de la borne Axis`);
}
