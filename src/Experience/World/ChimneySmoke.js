import { DoubleSide, Group, MathUtils, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from "three/webgpu";
import { mx_noise_float, positionWorld, reference, smoothstep, uniform, uv, vec2, vec3 } from "three/tsl";

const LOOP_LENGTH = 40;
const LOOP_FADE = 6;
const SMOKE_RISE_SPEED = 1.2;
const LAYER_ANGLES = [0, Math.PI / 3, -Math.PI / 3];
const PUFFS = [
  [-1, 0.85, -4.5, 0.65, 1.3],
  [1, -0.75, -9, 3.8, 0.55],
  [-1, -1.1, -18, 1.45, 0.75],
  [1, 0.65, -28, 2.45, 0.95],
];

export default class ChimneySmoke {
  constructor(parent, chimney) {
    this.root = new Group();
    this.root.name = "Chimney Smoke";
    this.frontZ = chimney.recycleZ;
    this.halfWidth = chimney.width / 2;
    this.elapsed = uniform(0);

    this.geometry = new PlaneGeometry();
    this.materials = LAYER_ANGLES.map((_, index) => createLayer(this.elapsed, index));
    this.puffs = PUFFS.map((placement) => {
      const group = new Group();
      for (const [index, angle] of LAYER_ANGLES.entries()) {
        const layer = new Mesh(this.geometry, this.materials[index]);
        layer.rotation.set(index * 0.12, angle, 0);
        layer.scale.y = 1.15;
        group.add(layer);
      }
      this.root.add(group);
      return { group, placement, cycle: null };
    });
    parent.add(this.root);
    this.update(0, 0);
  }

  update(distance, elapsed) {
    this.elapsed.value = elapsed;
    const travel = distance + elapsed * SMOKE_RISE_SPEED;
    for (const puff of this.puffs) {
      const { group, placement: [side, y, startZ, width, heightRatio] } = puff;
      const travelZ = startZ + travel;
      const cycle = Math.ceil((travelZ - this.frontZ) / LOOP_LENGTH);
      if (cycle !== puff.cycle) {
        const size = width * MathUtils.randFloat(0.82, 1.18);
        const inset = Math.min(this.halfWidth, 0.6 + size * 0.22);
        group.position.set(side * (this.halfWidth - inset), y, 0);
        group.scale.set(size, size * heightRatio, size);
        puff.cycle = cycle;
      }
      const z = travelZ - cycle * LOOP_LENGTH;
      const progress = this.frontZ - z;
      const opacity = MathUtils.smoothstep(progress, 0, LOOP_FADE)
        * (1 - MathUtils.smoothstep(progress, LOOP_LENGTH - LOOP_FADE, LOOP_LENGTH));
      group.position.z = z;
      group.visible = opacity > 0;
      for (const layer of group.children) layer.userData.loopOpacity = opacity;
    }
  }

  destroy() {
    this.root.removeFromParent();
    this.geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}

function createLayer(elapsed, index) {
  const point = uv().sub(0.5).mul(2);
  const drift = positionWorld.x.sign().mul(elapsed).mul(0.45);
  const flow = vec3(point.add(vec2(drift, 0)), elapsed.mul(0.28 + index * 0.03).add(index * 2.7));
  const noise = mx_noise_float(flow.mul(1.6)).add(mx_noise_float(flow.mul(4.2)).mul(0.2));
  const silhouette = point.length().add(noise.mul(0.45));
  const edgeFade = smoothstep(0.76, 1, point.x.abs().max(point.y.abs())).oneMinus();
  const edges = smoothstep(0.18, 0.93, silhouette).oneMinus().mul(edgeFade);
  const material = new MeshBasicNodeMaterial({
    color: index === 0 ? 0x91817d : 0x665c62,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  material.opacityNode = edges.mul(smoothstep(-0.42, 0.38, noise))
    .mul(index === 0 ? 0.18 : 0.13).mul(reference("userData.loopOpacity", "float"));
  return material;
}
