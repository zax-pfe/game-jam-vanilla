import { ACESFilmicToneMapping, RenderPipeline, WebGPURenderer } from "three/webgpu";
import { floor, pass, screenSize, screenUV, uniform, vec4 } from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";

const DEFAULT_BLOOM = { enabled: true, strength: 0.65, radius: 0, threshold: 0.25, resolution: 0.25 };
const INTRO_BLOOM = { ...DEFAULT_BLOOM, strength: 0.2, threshold: 0.35, resolution: 1 };
const DEFAULT_RENDER = { bloom: DEFAULT_BLOOM, pixelSize: 1.8 };
const INTRO_RENDER = { bloom: INTRO_BLOOM, pixelSize: 1.6 };

export default class Renderer {
  constructor(canvas) {
    this.instance = new WebGPURenderer({ canvas, antialias: false });
    this.instance.toneMapping = ACESFilmicToneMapping;
    this.instance.toneMappingExposure = 1.51;

    this.bloomSettings = { ...DEFAULT_BLOOM };
    this.scenePresets = new Map([["intro", INTRO_RENDER]]);
    this.uniforms = {
      pixelSize: uniform(DEFAULT_RENDER.pixelSize), // taille d'un pixel en pixels écran (1 = pas d'effet)
    };
  }

  /** Post-process TSL : la scène est rendue dans une texture, puis pixelisée. */
  setPostProcessing(camera) {
    // Pas de scène au départ : SceneManager la fournit via setScene().
    this.scenePass = pass(null, camera);
    const sceneColor = this.scenePass.getTextureNode();

    // Pixelisation : chaque cellule prend la couleur de son centre.
    const cellSize = this.uniforms.pixelSize.max(1);
    const cellUv = floor(screenUV.mul(screenSize).div(cellSize))
      .add(0.5)
      .mul(cellSize)
      .div(screenSize);

    const pixelated = sceneColor.sample(cellUv);
    this.pipeline = new RenderPipeline(this.instance, pixelated);
    this.bloomPass = bloom(sceneColor);
    this.applyBloomSettings();
    this.bloomPipeline = new RenderPipeline(
      this.instance,
      vec4(pixelated.rgb.add(this.bloomPass.rgb), pixelated.a),
    );
  }

  applyBloomSettings() {
    const { strength, radius, threshold, resolution } = this.bloomSettings;
    this.bloomPass.strength.value = strength;
    this.bloomPass.radius.value = radius;
    this.bloomPass.threshold.value = threshold;
    this.bloomPass.setResolutionScale(resolution);
  }

  /** Change la scène rendue par le post-process (appelé par SceneManager). */
  setScene(scene, camera) {
    const previous = this.scenePass.scene;
    if (previous?.name !== scene.name) {
      if (previous) {
        this.scenePresets.set(previous.name, {
          bloom: { ...this.bloomSettings },
          pixelSize: this.uniforms.pixelSize.value,
        });
      }
      const preset = this.scenePresets.get(scene.name) ?? DEFAULT_RENDER;
      Object.assign(this.bloomSettings, preset.bloom);
      this.uniforms.pixelSize.value = preset.pixelSize;
      this.applyBloomSettings();
    }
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
    const pipeline = this.bloomSettings.enabled ? this.bloomPipeline : this.pipeline;
    if (pipeline) pipeline.render();
    else this.instance.render(scene, camera);
  }

  destroy() {
    this.bloomPipeline?.dispose();
    this.bloomPass?.dispose();
    this.pipeline?.dispose();
    this.instance.dispose();
  }
}
