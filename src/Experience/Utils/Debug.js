import GUI from "three/addons/libs/lil-gui.module.min.js";

export default function createDebugGui(chimney) {
  const gui = new GUI({ title: "Debug" });
  gui.add(chimney, "speed", 0, 16, 0.1).name("Fall speed");
  return gui;
}
