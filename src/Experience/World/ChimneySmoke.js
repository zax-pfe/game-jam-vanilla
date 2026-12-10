import { DoubleSide, Group, MathUtils, Mesh, MeshBasicNodeMaterial, PlaneGeometry } from "three/webgpu";
import { mx_noise_float, positionWorld, smoothstep, uniform, uv, vec2, vec3 } from "three/tsl";

const LOOP_LENGTH = 40;
const SMOKE_RISE_SPEED = 1.2;
const LAYER_ANGLES = [0, Math.PI / 3, -Math.PI / 3];
const PUFFS = [
  [-1, 0.85, -4.5, 2.0, 0.82],
  [1, -1.05, -9, 2.25, 1.2],
  [-1, -1.1, -18, 1.85, 0.7],
  [1, 0.85, -28, 2.05, 1.05],
];

export default class ChimneySmoke {
  constructor(parent, chimney) {
    this.root = new Group();
    this.root.name = "Chimney Smoke";
    this.frontZ = chimney.entranceZ;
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
      return { group, placement };
    });
    parent.add(this.root);
    this.update(0, 0);
  }

  update(distance, elapsed) {
    this.elapsed.value = elapsed;
    const travel = distance + elapsed * SMOKE_RISE_SPEED;
    for (const { group, placement: [side, y, startZ, size, heightRatio] } of this.puffs) {
      const z = this.frontZ - MathUtils.euclideanModulo(this.frontZ - startZ - travel, LOOP_LENGTH);
      group.position.set(side * (this.halfWidth - 0.85), y, z);
      group.scale.set(size, size * heightRatio, size).multiplyScalar(1.4);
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
  const edgeFade = smoothstep(0.88, 1, point.x.abs().max(point.y.abs())).oneMinus();
  const edges = smoothstep(0.18, 0.93, silhouette).oneMinus().mul(edgeFade);
  const material = new MeshBasicNodeMaterial({
    color: index === 0 ? 0x91817d : 0x665c62,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    forceSinglePass: true,
  });
  material.opacityNode = edges.mul(smoothstep(-0.42, 0.38, noise)).mul(index === 0 ? 0.34 : 0.27);
  return material;
}
