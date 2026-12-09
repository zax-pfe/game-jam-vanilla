import * as THREE from "three/webgpu";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import Experience from "../Experience.js";
import { STATES } from "../Game/StateMachine.js";

/**
 * Camera de jeu fixe : derriere le personnage (+Z), un peu au-dessus,
 * regardant vers le fond du conduit (-Z).
 *
 * OrbitControls : uniquement en mode debug ET hors partie (en partie, la souris
 * sert au controleur). En revenant en partie, la vue de jeu est restauree.
 */
export default class Camera {
  constructor() {
    this.experience = new Experience();
    this.sizes = this.experience.sizes;
    this.scene = this.experience.scene;
    this.canvas = this.experience.canvas;
    this.debug = this.experience.debug;

    this.view = {
      position: new THREE.Vector3(0, 1.4, 5.5),
      target: new THREE.Vector3(0, 0.9, -20),
    };

    this.setInstance();
    this.setControls();
    this.setDebug();
  }

  setInstance() {
    this.instance = new THREE.PerspectiveCamera(60, this.sizes.width / this.sizes.height, 0.1, 200);
    this.scene.add(this.instance);
  }

  setControls() {
    this.controls = new OrbitControls(this.instance, this.canvas);
    this.controls.enableDamping = true;
    this.controls.enabled = false;
    this.resetView();

    // Le StateMachine est cree apres la camera : on s'abonne quand il existe
    queueMicrotask(() => {
      this.experience.stateMachine.on("change", (state) => {
        const playing = state === STATES.PLAYING;
        this.controls.enabled = this.debug.active && !playing;
        if (playing) this.resetView();
      });
      this.controls.enabled = this.debug.active;
    });
  }

  resetView() {
    this.instance.position.copy(this.view.position);
    this.controls.target.copy(this.view.target);
    this.instance.lookAt(this.view.target);
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Camera");
    folder
      .add(this.instance, "fov", 10, 120, 1)
      .name("fov")
      .onChange(() => this.instance.updateProjectionMatrix());
    folder.add(this, "logPosition").name("Log position");
    folder.add(this, "resetView").name("Reset view");
  }

  // Pratique pour recuperer une position de camera choisie a la souris
  logPosition() {
    const p = this.instance.position;
    const t = this.controls.target;
    console.log(
      `position: new THREE.Vector3(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`,
      `\ntarget: new THREE.Vector3(${t.x.toFixed(2)}, ${t.y.toFixed(2)}, ${t.z.toFixed(2)})`,
    );
  }

  resize() {
    this.instance.aspect = this.sizes.width / this.sizes.height;
    this.instance.updateProjectionMatrix();
  }

  update() {
    if (this.controls.enabled) this.controls.update();
  }
}
