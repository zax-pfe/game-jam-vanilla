import {
  AmbientLight,
  BackSide,
  BoxGeometry,
  Color,
  MathUtils,
  Matrix3,
  Mesh,
  MeshBasicNodeMaterial,
  PointLight,
  SpotLight,
  Vector2,
  Vector3,
} from "three/webgpu";
import { color, lights, mix, positionGeometry, smoothstep, uniform, vec2 } from "three/tsl";
import { fade } from "../Rendering/DistanceFade.js";
import { bendViewPosition } from "../Rendering/WorldCurve.js";

import { OBSTACLE_SPACING, OBSTACLE_THICKNESS } from "../Game/config.js";

const LIGHT_LOOP = 2 * OBSTACLE_SPACING;
const RECYCLE_Z = 18;
const WALL_MARGIN = 0.25;
const VENT_NEAR_Z = 9;
const VENT_SPACING = 34;
const VENT_DEPTH = 0.24;
const HALF_HEIGHT = 0.44;
const HALF_LENGTH = 0.2;

export default class Environment {
  constructor(scene, chimney) {
    scene.background = fade.color.value;
    this.ambient = new AmbientLight("#c6bed2", 0.43);
    this.tunnelLights = [
      createTunnelLight("#ff9b67", 90, -1.85, -1, -6),
      createTunnelLight("#ff8249", 116, 1.7, -1.05, -16),
    ];
    this.coolFill = new PointLight("#a7a9e3", 44, 8);
    this.coolFill.position.set(1.9, 1.25, 3.2);
    scene.add(this.coolFill, ...this.tunnelLights.map(({ light }) => light));
    this.santaFill = new SpotLight("#e6e6e6", 111, 6, 0.5, 0.8);
    this.santaFill.position.set(-1.1, 1.15, 3.25);
    this.santaRim = new SpotLight("#ffd438", 120, 4.8, 0.58, 0.75);
    this.santaRim.position.set(1.35, 1, -2.35);
    this.santaFill.visible = false;
    this.santaRim.visible = false;

    this.fireIntensity = 5;
    this.ventFogIntensity = 0.02;
    this.beamAngle = 75;
    this.ventColor = new Color("#ff9b51");
    this.ventDistance = 6;
    this.ventSpotAngle = 74;
    this.ventSoftness = 1;
    this.ventDecay = 1;
    this.beam = {
      length: uniform(5.5),
      spread: uniform(0),
      color: uniform(new Color("#ff9049")),
    };
    this.ventPosition = new Vector3();
    this.ventAxis = new Vector3();
    this.ventAcross = new Vector3();
    this.ventAlong = new Vector3();
    this.halfHeight = chimney.height / 2;
    this.vents = [[-1, -9], [1, -26]].map(([side, startZ]) => {
      // Une brique manquante laisse filtrer la lueur depuis l'autre côté du mur.
      const { recess, emission } = createRecess();
      recess.rotation.z = side < 0 ? Math.PI : 0;
      const light = new SpotLight(this.ventColor, 0);
      light.name = "Light through missing brick";
      scene.add(recess, light, light.target);
      return {
        recess,
        emission,
        light,
        side,
        startZ,
        cycle: null,
        normal: uniform(new Vector2(side, 0)),
        opening: uniform(new Vector3(side * chimney.width / 2, 0, 0)),
        beamCamera: uniform(new Vector3()),
        beamCenter: uniform(new Vector3()),
        beamFrame: uniform(new Matrix3()),
        beamRadiusSquared: uniform(0),
        beam: this.beam,
        strength: uniform(0),
        halfHeight: HALF_HEIGHT,
        halfLength: HALF_LENGTH,
        corner: 1.79,
      };
    });
    chimney.setVents(this.vents);
    scene.add(this.ambient, this.santaFill, this.santaRim);
  }

  lightSanta(root) {
    // Ces projecteurs sont utilisés par le matériau de Santa uniquement.
    this.santaFill.target = root;
    this.santaRim.target = root;
    const santaLights = lights([this.ambient, this.santaFill, this.santaRim]);
    root.traverse((child) => {
      if (!child.isMesh) return;
      for (const material of [child.material].flat()) {
        if (material.isMeshStandardMaterial) material.lightsNode = santaLights;
      }
    });
  }

  update(scroll, elapsed, camera) {
    camera.updateWorldMatrix(true, false);
    for (const { light, origin } of this.tunnelLights) {
      const travel = origin.z + scroll;
      const z = RECYCLE_Z - MathUtils.euclideanModulo(RECYCLE_Z - travel, LIGHT_LOOP);
      const position = light.position.set(origin.x, origin.y, z);
      bendViewPosition(position.applyMatrix4(camera.matrixWorldInverse));
      position.applyMatrix4(camera.matrixWorld);
    }
    // L'angle correspond à l'ouverture totale suivant le côté le plus long de la brique.
    const spread = Math.tan(MathUtils.degToRad(this.beamAngle / 2)) / HALF_HEIGHT;
    this.beam.spread.value = spread;
    const length = this.beam.length.value;
    const endScale = 1 + spread * length;
    for (const [index, vent] of this.vents.entries()) {
      const { side, recess, emission, light, startZ, opening, halfHeight, halfLength } = vent;
      const { beamCamera, beamCenter, beamFrame, beamRadiusSquared, strength } = vent;
      const travel = startZ + scroll;
      const cycle = Math.ceil((travel - VENT_NEAR_Z) / VENT_SPACING);
      const z = travel - cycle * VENT_SPACING;
      if (cycle !== vent.cycle) {
        // Chaque ouverture alterne entre le haut et le bas de sa paroi latérale.
        const cornerGap = MathUtils.randFloat(0.1, 0.5);
        const edge = MathUtils.euclideanModulo(cycle + index, 2) === 0 ? -1 : 1;
        opening.value.y = edge * (this.halfHeight - halfHeight - cornerGap);
        vent.cycle = cycle;
      }

      opening.value.z = z;
      const { x, y } = opening.value;
      const rim = VENT_DEPTH / 2 - 0.03;
      recess.position.set(x + side * rim, y, z);
      // Le cône part de l'intérieur du renfoncement et traverse son ouverture.
      const position = this.ventPosition.set(x + side * 0.12, y, z);
      bendViewPosition(position.applyMatrix4(camera.matrixWorldInverse));
      light.position.copy(position).applyMatrix4(camera.matrixWorld);
      const axis = this.ventAxis.copy(position);
      position.set(x - side * 3.1, y - 0.55, z - 1.6);
      bendViewPosition(position.applyMatrix4(camera.matrixWorldInverse));
      axis.subVectors(position, axis).normalize();
      light.target.position.copy(position).applyMatrix4(camera.matrixWorld);

      // La section initiale du faisceau reprend les dimensions de l'ouverture courbée.
      const inverseView = camera.matrixWorldInverse;
      const mouth = bendViewPosition(position.copy(opening.value).applyMatrix4(inverseView));
      const across = this.ventAcross.set(x, y + side * halfHeight, z);
      const along = this.ventAlong.set(x, y, z + halfLength);
      bendViewPosition(across.applyMatrix4(inverseView)).sub(mouth);
      bendViewPosition(along.applyMatrix4(inverseView)).sub(mouth);
      beamFrame.value.set(
        across.x, along.x, axis.x,
        across.y, along.y, axis.y,
        across.z, along.z, axis.z,
      ).invert();
      beamCamera.value.copy(mouth).negate().applyMatrix3(beamFrame.value);
      beamCenter.value.copy(mouth).addScaledVector(axis, length * 0.5);
      // Une sphère conservatrice englobe le faisceau, même quand sa section est oblique.
      const sectionRadiusSquared = across.lengthSq() + along.lengthSq() + 2 * Math.abs(across.dot(along));
      const axialOverlap = Math.abs(across.dot(axis)) + Math.abs(along.dot(axis));
      beamRadiusSquared.value = (length / 2) ** 2 + endScale ** 2 * sectionRadiusSquared
        + length * endScale * axialOverlap;
      const time = elapsed + index * 1.54;
      const flicker = 0.93 + 0.07 * Math.sin(time * 8) + 0.04 * Math.sin(time * 17);
      const farZ = VENT_NEAR_Z - VENT_SPACING;
      const visible = MathUtils.smoothstep(z, farZ, farZ + 3.5)
        * (1 - MathUtils.smoothstep(z, VENT_NEAR_Z - 5, VENT_NEAR_Z));
      light.intensity = this.fireIntensity * flicker * visible;
      light.color.copy(this.ventColor);
      light.distance = this.ventDistance;
      light.angle = MathUtils.degToRad(this.ventSpotAngle / 2);
      light.penumbra = this.ventSoftness;
      light.decay = this.ventDecay;
      const beamVisibility = MathUtils.smoothstep(-mouth.z, 1.15, 4.4);
      strength.value = this.ventFogIntensity * flicker * visible * beamVisibility;
      emission.value = flicker * visible;
    }
  }
}

function createTunnelLight(color, intensity, x, y, z) {
  const phase = MathUtils.euclideanModulo(z, OBSTACLE_SPACING);
  const reach = Math.min(11, Math.min(phase, OBSTACLE_SPACING - phase) - OBSTACLE_THICKNESS / 2 - WALL_MARGIN);
  return { light: new PointLight(color, intensity, reach), origin: new Vector3(x, y, z) };
}

function createRecess() {
  const geometry = new BoxGeometry(VENT_DEPTH, HALF_HEIGHT * 2 + 0.025, HALF_LENGTH * 2 + 0.025);
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  const coord = vec2(positionGeometry.y.div(HALF_HEIGHT), positionGeometry.z.div(HALF_LENGTH));
  const center = smoothstep(0.14, 1.38, coord.length()).oneMinus();
  const depth = smoothstep(-VENT_DEPTH / 2, VENT_DEPTH / 2, positionGeometry.x);
  const emission = uniform(1);
  const glow = center.mul(0.54).add(0.19).mul(depth.mul(0.78).add(0.22)).mul(emission);
  material.colorNode = color("#422019").add(mix(color("#ff5a20"), color("#ffdb9a"), center).mul(glow.mul(2.1)));
  const recess = new Mesh(geometry, material);
  recess.name = "Missing chimney brick";
  return { recess, emission };
}
