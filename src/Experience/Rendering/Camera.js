import { PerspectiveCamera } from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export default class Camera {
  constructor(canvas, debug) {
    this.instance = new PerspectiveCamera(60, 1, 0.1, 200);

    // La caméra regarde vers le fond de la cheminée, dans la direction -Z.
    this.instance.position.set(0, 0.22, 5.5);
    this.instance.lookAt(0, 0, 0);
    if (debug) this.controls = new OrbitControls(this.instance, canvas);
  }

  setPosition([x, y, z] = [0, 0.22, 5.5], target = [0, 0, 0]) {
    this.instance.position.set(x, y, z);
    this.instance.lookAt(...target);
    this.controls?.target.set(...target);
    this.controls?.update();
    this.controls?.saveState();
  }

  resize(width, height) {
    this.instance.aspect = width / height;
    this.instance.updateProjectionMatrix();
  }

  destroy() {
    this.controls?.dispose();
  }
}
