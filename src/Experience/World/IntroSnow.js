import { InstancedBufferAttribute, Sprite, SpriteNodeMaterial } from "three/webgpu";
import { instancedBufferAttribute, smoothstep, time, uv, varying, vec3 } from "three/tsl";

const COUNT = 230;
const HEIGHT = 5.2;

export default function addIntroSnow(scene) {
  const seeds = new Float32Array(COUNT * 4);
  for (let i = 0; i < COUNT; i++) {
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }

  const seed = instancedBufferAttribute(new InstancedBufferAttribute(seeds, 4));
  const z = seed.z.mul(11).sub(8.7);
  const x = seed.x.sub(0.5).mul(z.negate().add(4.35)).mul(2.2).sub(1.25);
  const drift = time.mul(0.65).add(seed.w.mul(6.28)).sin().mul(0.21);
  const speed = seed.w.mul(0.21).add(0.34);
  const progress = seed.y.sub(time.mul(speed).div(HEIGHT)).fract();
  const height = varying(progress);
  const edge = smoothstep(0.06, 0.53, uv().sub(0.5).length()).oneMinus();
  const fade = smoothstep(0, 0.07, height).mul(smoothstep(0.92, 1, height).oneMinus());

  const material = new SpriteNodeMaterial({
    color: 0xe9f3ff,
    depthWrite: false,
    transparent: true,
  });
  material.positionNode = vec3(x.add(drift), progress.mul(HEIGHT).add(0.04), z);
  material.scaleNode = seed.w.mul(0.024).add(0.019);
  material.opacityNode = edge.mul(fade).mul(0.68);

  const flakes = new Sprite(material);
  flakes.name = "Intro Snow";
  flakes.geometry = flakes.geometry.clone();
  flakes.count = COUNT;
  flakes.frustumCulled = false;
  scene.add(flakes);
}
