import "./axis/axis.js";
import "./style.css";
import "./Experience/UI/Screens/OutroResult.css";
import Experience from "./Experience/Experience.js";

const canvas = document.querySelector("canvas.webgl");
const uiRoot = document.querySelector("#ui");
const experience = new Experience(canvas, uiRoot);

experience.start().catch((error) => {
  experience.destroy();
  experience.ui.showError("Impossible de démarrer la scène 3D.");
  console.error(error);
});
