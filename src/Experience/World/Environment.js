import { AmbientLight, Color, FogExp2, PointLight } from "three/webgpu";

export default class Environment {
  constructor(scene) {
    scene.background = new Color("#261719");
    scene.fog = new FogExp2(scene.background, 0.049);

    this.ambient = new AmbientLight("#d9cedf", 0.55);

    this.nearGlow = new PointLight("#ff9b67", 50, 16);
    this.nearGlow.position.set(-1.85, -1.0, -2.7);

    this.deepGlow = new PointLight("#ff8249", 78, 24);
    this.deepGlow.position.set(1.7, -1.05, -14);

    this.coolFill = new PointLight("#a7a9e3", 29, 16);
    this.coolFill.position.set(1.55, 1.05, 2.2);

    scene.add(this.ambient, this.nearGlow, this.deepGlow, this.coolFill);
  }
}
