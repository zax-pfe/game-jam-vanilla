import { Axis } from "axis-api";

// Voir Controller.js pour l'utilisation de la barre

export const barreState = { x: 0, r: 0 };
export const barre = Axis.getAlternativeController("babyfoot");
Axis.registerKeys("Enter", "a", 1);
Axis.registerKeys("Backspace", "x", 1);

barre.addEventListener("connected", () => {
  barreState.x = 0;
  barreState.r = 0;
  barre.send({ action: "zero" });
});
barre.addEventListener("message", (e) => {
  if (e.data.key !== "barre") return;
  barreState.x = parseInt(e.data.x); // translation : une position (0 a 200)
  barreState.r += parseInt(e.data.r); // rotation : la carte envoie un mouvement, on affiche le total en degres
});

export default Axis;
