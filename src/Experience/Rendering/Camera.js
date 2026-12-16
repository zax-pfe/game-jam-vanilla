import { PerspectiveCamera, Vector3 } from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const SHAKE_DURATION = 0.45; // secondes
const SHAKE_OFFSET = 0.13; // décalage maximal, en unités de la scène
const SHAKE_ROLL = 0.022; // inclinaison maximale, en radians

export default class Camera {
  shakeStrength = 1;
  shakeTime = 0; // durée de secousse restante

  constructor(canvas, debug) {
    this.instance = new PerspectiveCamera(60, 1, 0.1, 200);

    // La caméra regarde vers le fond de la cheminée, dans la direction -Z.
    this.instance.position.set(0, 0.22, 5.5);
    this.instance.lookAt(0, 0, 0);
    if (debug) this.controls = new OrbitControls(this.instance, canvas);
    this.target = this.controls?.target ?? new Vector3();
    this.basePosition = this.instance.position.clone();
    this.baseTarget = this.target.clone();
    this.passageCenter = new Vector3();
    this.passageFocus = 0;
  }

  setPosition([x, y, z] = [0, 0.22, 5.5], target = [0, 0, 0]) {
    this.passageFocus = 0;
    this.instance.position.set(x, y, z);
    this.target.set(...target);
    this.basePosition.copy(this.instance.position);
    this.baseTarget.copy(this.target);
    this.instance.lookAt(this.target);
    this.controls?.update();
    this.controls?.saveState();
  }

  setPassageFocus(focus, x = 0, y = 0) {
    const change = focus - this.passageFocus;
    const dx = x * focus - this.passageCenter.x * this.passageFocus;
    const dy = y * focus - this.passageCenter.y * this.passageFocus;
    if (change === 0 && dx === 0 && dy === 0) return;

    this.passageFocus = focus;
    this.passageCenter.set(x, y, 0);
    this.instance.position.x += dx - this.basePosition.x * change;
    this.instance.position.y += dy - this.basePosition.y * change;
    this.target.x += dx - this.baseTarget.x * change;
    this.target.y += dy - this.baseTarget.y * change;
    this.instance.lookAt(this.target);
    this.controls?.update();
  }

  shake() {
    this.shakeTime = SHAKE_DURATION;
  }

  /** Secoue la caméra le temps d’un rendu, sans toucher à la position suivie par le jeu. */
  withShake(delta, render) {
    this.shakeTime = Math.max(0, this.shakeTime - delta);
    const power = (this.shakeTime / SHAKE_DURATION) ** 2 * this.shakeStrength;
    if (power === 0) return render();

    const { position, quaternion } = this.instance;
    const startPosition = position.clone();
    const startQuaternion = quaternion.clone();
    const time = SHAKE_DURATION - this.shakeTime;
    this.instance.translateX(Math.cos(time * 71) * SHAKE_OFFSET * power);
    this.instance.translateY(Math.sin(time * 57 + 1) * SHAKE_OFFSET * power);
    this.instance.rotateZ(Math.cos(time * 49) * SHAKE_ROLL * power);
    try {
      render();
    } finally {
      position.copy(startPosition);
      quaternion.copy(startQuaternion);
    }
  }

  resetView() {
    if (!this.controls) return;
    const focus = this.passageFocus;
    const { x, y } = this.passageCenter;
    this.passageFocus = 0;
    this.controls.reset();
    this.setPassageFocus(focus, x, y);
  }

  resize(width, height) {
    this.instance.aspect = width / height;
    this.instance.updateProjectionMatrix();
  }

  destroy() {
    this.controls?.dispose();
  }
}
