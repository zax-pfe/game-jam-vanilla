import { ACESFilmicToneMapping, RenderPipeline, WebGPURenderer } from "three/webgpu";
import { floor, pass, screenSize, screenUV, uniform } from "three/tsl";

export default class Renderer {
  constructor(canvas) {
    this.instance = new WebGPURenderer({ canvas, antialias: false });
    this.instance.toneMapping = ACESFilmicToneMapping;
    this.instance.toneMappingExposure = 1.51;

    this.uniforms = {
      pixelSize: uniform(1.8), // taille d'un pixel en pixels écran (1 = pas d'effet)
    };
  }

  /** Post-process TSL : la scène est rendue dans une texture, puis pixelisée. */
  setPostProcessing(camera) {
    this.pipeline = new RenderPipeline(this.instance);

    // Pas de scène au départ : SceneManager la fournit via setScene().
    this.scenePass = pass(null, camera);
    const sceneColor = this.scenePass.getTextureNode();

    // Pixelisation : chaque cellule prend la couleur de son centre.
    const cellSize = this.uniforms.pixelSize.max(1);
    const cellUv = floor(screenUV.mul(screenSize).div(cellSize))
      .add(0.5)
      .mul(cellSize)
      .div(screenSize);

    this.pipeline.outputNode = sceneColor.sample(cellUv);
  }

  /** Change la scène rendue par le post-process (appelé par SceneManager). */
  setScene(scene, camera) {
    this.scenePass.scene = scene;
    this.scenePass.camera = camera;
  }

  start(update) {
    return this.instance.setAnimationLoop(update);
  }

  resize(width, height, pixelRatio) {
    this.instance.setPixelRatio(pixelRatio);
    this.instance.setSize(width, height, false);
  }

  render(scene, camera) {
    if (this.pipeline) this.pipeline.render();
    else this.instance.render(scene, camera);
  }

  destroy() {
    this.pipeline?.dispose();
    this.instance.dispose();
  }
}
