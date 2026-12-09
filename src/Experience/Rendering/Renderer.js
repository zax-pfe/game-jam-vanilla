import * as THREE from "three/webgpu";
import Experience from "../Experience.js";

/**
 * WebGPURenderer (fallback WebGL2 automatique). Rendu direct, sans post-process.
 *
 * Pour ajouter du post-process plus tard :
 *   import { pass } from "three/tsl"
 *   this.renderPipeline = new THREE.RenderPipeline(this.instance)
 *   this.renderPipeline.outputNode = pass(scene, camera)  // + effets TSL
 *   et dans update() : this.renderPipeline.render()
 */
export default class Renderer {
  constructor() {
    this.experience = new Experience();
    this.canvas = this.experience.canvas;
    this.sizes = this.experience.sizes;
    this.scene = this.experience.scene;
    this.camera = this.experience.camera;
    this.debug = this.experience.debug;

    this.setInstance();
    this.setDebug();
  }

  setInstance() {
    this.instance = new THREE.WebGPURenderer({
      canvas: this.canvas,
      antialias: true,
    });
    this.instance.toneMapping = THREE.ACESFilmicToneMapping;
    this.instance.toneMappingExposure = 1;
    this.instance.setClearColor("#000000");
    this.instance.setSize(this.sizes.width, this.sizes.height);
    this.instance.setPixelRatio(this.sizes.pixelRatio);

    if (this.debug.active) this.instance.inspector = this.debug.inspector;
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Renderer");
    folder.add(this.instance, "toneMappingExposure", 0, 3, 0.01).name("exposure");
  }

  resize() {
    this.instance.setSize(this.sizes.width, this.sizes.height);
    this.instance.setPixelRatio(this.sizes.pixelRatio);
  }

  update() {
    this.instance.render(this.scene, this.camera.instance);
  }
}
