import { Color, MathUtils, Object3D } from "three/webgpu";
import { ENDING_SETTINGS } from "../Game/config.js";
import { fade } from "../Rendering/DistanceFade.js";
import { bendViewPosition } from "../Rendering/WorldCurve.js";

const DARKNESS = new Color("#0a0b0d");
const WALL_FADE_DURATION = 0.45; // les obstacles s’effacent pour laisser passer le Père Noël
const CREEP = 0.1; // part de la vitesse que garde le décor une fois ralenti
const LIGHT_BOOST = 2; // éclairage du Père Noël en fin de chute, pour le distinguer au loin
const SPIN_SPEED = 1.3; // rotation lente pendant la chute, en radians par seconde

/** Départ et arrivée en douceur, progression de 0 à 1. */
function powerInOut(progress, power) {
  const t = MathUtils.clamp(progress, 0, 1);
  return t < 0.5 ? (2 * t) ** power / 2 : 1 - (2 - 2 * t) ** power / 2;
}

/**
 * Fin « dans la profondeur » : la caméra garde son axe, le décor ralentit et le Père Noël
 * continue de tomber au loin dans le conduit, jusqu’au fondu noir.
 */
export default class DepthEnding {
  elapsed = 0;
  speedRatio = 1; // vitesse du décor, par rapport à celle du moment de la fin
  effectRatio = 1; // flou et traits de vitesse : nuls une fois le décor ralenti

  constructor(scene) {
    this.scene = scene;
    const { chimney, game, santa, obstacles, environment } = scene;
    this.startSpeed = chimney.fallSpeed * game.timeScale;
    this.startZ = santa.root.position.z;
    this.startScale = santa.root.scale.x;
    this.startFog = fade.color.value.clone();
    this.walls = obstacles.walls.filter(({ mesh }) => mesh.visible).map((wall) => ({
      wall, opacity: wall.revealing ? wall.mesh.userData.revealOpacity : 1,
    }));

    // Les projecteurs du Père Noël le suivent, à sa position à l’écran (courbure comprise).
    this.lightTarget = new Object3D();
    scene.instance.add(this.lightTarget);
    this.lights = [environment.santaFill, environment.santaRim].map((light) => {
      light.target = this.lightTarget;
      return { light, offset: light.position.clone().sub(santa.root.position), intensity: light.intensity };
    });
    scene.collectibles.enabled = false; // ils défilent encore, mais ne se ramassent plus
    santa.play(ENDING_SETTINGS.santaAnimation, 0.3);
  }

  update(delta) {
    const { scene } = this;
    const { duration, fadeDuration, slowDuration, distance, easePower } = ENDING_SETTINGS;
    const end = duration + fadeDuration;
    if (this.elapsed >= end) return;
    this.elapsed = Math.min(this.elapsed + delta, end);

    this.effectRatio = 1 - powerInOut(this.elapsed / slowDuration, easePower);
    this.speedRatio = MathUtils.lerp(CREEP, 1, this.effectRatio);
    this.advanceTunnel(delta);
    this.moveSanta(delta, distance * powerInOut(this.elapsed / end, easePower));
    this.followWithLights();
    fade.color.value.copy(this.startFog).lerp(DARKNESS, MathUtils.smoothstep(this.elapsed, 0, duration));

    scene.hud?.setEndingFade(MathUtils.smoothstep(this.elapsed, duration, end));
    if (this.elapsed >= end) scene.onFinish?.(scene.game.result);
  }

  advanceTunnel(delta) {
    const { chimney, smoke, obstacles, collectibles } = this.scene;
    const previousScroll = chimney.scroll.value;
    chimney.fallSpeed = this.startSpeed * this.speedRatio;
    chimney.update(delta);
    this.scene.worldElapsed += delta;
    smoke.update(chimney.scroll.value, this.scene.worldElapsed);

    const opacity = 1 - MathUtils.smoothstep(this.elapsed, 0, WALL_FADE_DURATION);
    for (const { wall, opacity: startOpacity } of this.walls) {
      wall.mesh.position.z += chimney.scroll.value - previousScroll;
      wall.mesh.visible = opacity > 0;
      obstacles.updateReveal(wall, startOpacity * opacity);
    }
    collectibles.update(delta, chimney.scroll.value, chimney);
    this.scene.updateTunnelLighting();
  }

  moveSanta(delta, depth) {
    const { santa, santaRoll, obstacles } = this.scene;
    const start = MathUtils.smoothstep(this.elapsed, 0, 0.6);
    santa.root.position.z = this.startZ - depth;
    santa.root.scale.setScalar(MathUtils.lerp(this.startScale, 1, start));
    santa.root.quaternion.rotateTowards(obstacles.fallRotation, delta * 5);
    this.scene.moveSanta(delta, { x: 0, y: 0 }); // retour au centre du conduit
    santaRoll.rotation.z += SPIN_SPEED * start * delta;
    santa.update(delta);
  }

  followWithLights() {
    const { santa, camera } = this.scene;
    const { matrixWorldInverse, matrixWorld } = camera.instance;
    const position = santa.root.getWorldPosition(this.lightTarget.position);
    bendViewPosition(position.applyMatrix4(matrixWorldInverse)).applyMatrix4(matrixWorld);
    const boost = MathUtils.lerp(1, LIGHT_BOOST, MathUtils.smoothstep(this.elapsed, 0, ENDING_SETTINGS.duration));
    for (const { light, offset, intensity } of this.lights) {
      light.position.copy(position).add(offset);
      light.intensity = intensity * boost;
    }
  }

  destroy() {
    fade.color.value.copy(this.startFog); // couleur partagée avec les autres scènes
  }
}
