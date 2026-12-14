import { AmbientLight, Color, MathUtils, PointLight, SpotLight } from "three/webgpu";
import { OBSTACLE_SPACING, OBSTACLE_THICKNESS } from "../Game/config.js";

const LIGHT_LOOP = 2 * OBSTACLE_SPACING;
const RECYCLE_Z = 18;
const WALL_MARGIN = 0.25;

export default class Environment {
  constructor(scene) {
    scene.background = new Color("#261719");
    // scene.fog = new FogExp2(scene.background, 0.049);

    this.ambient = new AmbientLight("#d9cedf", 3.28);

    this.nearGlow = createTunnelLight("#ff9b67", 120, -1.85, -1, -6);
    this.deepGlow = createTunnelLight("#ff8249", 116, 1.7, -1.05, -16);
    this.coolFill = createTunnelLight("#a7a9e3", 24, 1.55, 1.05, -27);
    this.tunnelLights = [this.nearGlow, this.deepGlow, this.coolFill].map(light => ({
      light,
      startZ: light.position.z,
    }));

    this.santaFill = new SpotLight("#ffe7d6", 120, 5.2, 0.46, 0.75);
    this.santaFill.position.set(-0.65, 0.85, 3.1);

    scene.add(this.ambient, this.nearGlow, this.deepGlow, this.coolFill, this.santaFill);
  }

  update(scroll) {
    for (const { light, startZ } of this.tunnelLights) {
      const z = startZ + scroll;
      light.position.z = z > RECYCLE_Z ? z - Math.ceil((z - RECYCLE_Z) / LIGHT_LOOP) * LIGHT_LOOP : z;
    }
  }
}

function createTunnelLight(color, intensity, x, y, z) {
  // Les lumières et les cloisons avancent ensemble, donc cette portée suffit à chaque tour.
  const phase = MathUtils.euclideanModulo(z, OBSTACLE_SPACING);
  const reach = Math.min(11, Math.min(phase, OBSTACLE_SPACING - phase) - OBSTACLE_THICKNESS / 2 - WALL_MARGIN);
  const light = new PointLight(color, intensity, reach);
  light.position.set(x, y, z);
  return light;
}
