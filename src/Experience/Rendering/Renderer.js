import { ACESFilmicToneMapping, Color, RenderPipeline, Vector2, WebGPURenderer } from "three/webgpu";
import {
  Fn,
  If,
  Loop,
  float,
  floor,
  mix,
  mx_noise_float,
  pass,
  screenSize,
  screenUV,
  smoothstep,
  time,
  uniform,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { bloom } from "three/addons/tsl/display/BloomNode.js";

const DEFAULT_BLOOM = { enabled: true, strength: 0.65, radius: 0, threshold: 0.25, resolution: 0.25 };
const INTRO_BLOOM = { ...DEFAULT_BLOOM, strength: 0.2, threshold: 0.35, resolution: 1 };
const DEFAULT_RENDER = { bloom: DEFAULT_BLOOM, pixelSize: 1.8 };
const INTRO_RENDER = { bloom: INTRO_BLOOM, pixelSize: 1.6 };
const ZOOM_BLUR_SAMPLES = 16; // échantillons le long du rayon : plus = plus lisse, plus coûteux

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
    // Zoom blur : flou radial depuis `center`, nul au centre et croissant vers les bords.
    this.zoomBlur = {
      enabled: uniform(1), // 1 : actif, 0 : coupé (interrupteur du debug)
      strength: uniform(0.3), // longueur du flou, en part de la distance au centre
      radius: uniform(0.15), // rayon autour du centre laissé net (unités d'écran, 0 à ~0.7)
      falloff: uniform(0.35), // largeur de la transition entre la zone nette et le flou complet
      center: uniform(new Vector2(0.5, 0.5)), // centre du zoom (0 à 1, 0.5 : milieu de l'écran)
    };
    // Speed lines : traits radiaux qui filent vers les bords, autour du même centre que le zoom.
    this.speedLines = {
      enabled: uniform(1), // 1 : actives, 0 : coupées (interrupteur du debug)
      intensity: uniform(0.74), // opacité des traits
      density: uniform(85), // nombre de traits autour du centre (fréquence angulaire)
      thickness: uniform(0.245), // part de l'écran couverte par les traits (0 à ~0.5)
      length: uniform(3), // plus grand : traits plus courts et plus hachés
      speed: uniform(5), // vitesse de défilement des traits vers l'extérieur
      radius: uniform(0.39), // rayon autour du centre laissé libre (unités d'écran)
      falloff: uniform(1), // transition entre la zone libre et les traits complets
      color: uniform(new Color("#ffffff")),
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

    const pixelated = this.createZoomBlur(sceneColor)(cellUv);
    // Les speed lines passent par-dessus tout (bloom compris), pixelisées comme la scène.
    const addSpeedLines = this.createSpeedLines();
    this.pipeline = new RenderPipeline(this.instance, addSpeedLines(pixelated, cellUv));
    this.bloomPass = bloom(sceneColor);
    this.applyBloomSettings();
    this.bloomPipeline = new RenderPipeline(
      this.instance,
      addSpeedLines(vec4(pixelated.rgb.add(this.bloomPass.rgb), pixelated.a), cellUv),
    );
  }

  /**
   * Flou radial : moyenne de ZOOM_BLUR_SAMPLES lectures entre le pixel et le centre.
   * Coupé (une seule lecture) quand le flou est nul ou désactivé.
   */
  createZoomBlur(sceneColor) {
    const { enabled, strength, radius, falloff, center } = this.zoomBlur;
    return Fn(([uv]) => {
      const toCenter = uv.sub(center);
      const amount = smoothstep(radius, radius.add(falloff.max(0.001)), toCenter.length())
        .mul(strength)
        .mul(enabled);
      // level(0) : lecture sans mipmap, permise dans un branchement (et la texture n'en a pas).
      const color = sceneColor.sample(uv).level(0).toVar();
      If(amount.greaterThan(0.0001), () => {
        const sum = vec4(0).toVar();
        Loop(ZOOM_BLUR_SAMPLES, ({ i }) => {
          const t = float(i).div(ZOOM_BLUR_SAMPLES - 1).mul(amount);
          sum.addAssign(sceneColor.sample(center.add(toCenter.mul(t.oneMinus()))).level(0));
        });
        color.assign(sum.div(ZOOM_BLUR_SAMPLES));
      });
      return color;
    });
  }

  /**
   * Speed lines : un bruit qui ne dépend que de la direction depuis le centre (traits fins
   * et radiaux) et de la distance moins le temps (traits qui filent vers l'extérieur).
   */
  createSpeedLines() {
    const { enabled, intensity, density, thickness, length, speed, radius, falloff, color } = this.speedLines;
    const { center } = this.zoomBlur;
    return Fn(([base, uv]) => {
      // Distances corrigées du ratio de l'écran : les traits restent bien droits.
      const aspect = screenSize.x.div(screenSize.y);
      const offset = uv.sub(center).mul(vec2(aspect, 1));
      const distance = offset.length();
      const direction = offset.div(distance.max(0.0001));
      const noise = mx_noise_float(
        vec3(direction.mul(density), distance.mul(length).sub(time.mul(speed))),
      ).mul(0.5).add(0.5);
      const edge = thickness.oneMinus();
      const lines = smoothstep(edge, edge.add(0.08), noise);
      const reach = smoothstep(radius, radius.add(falloff.max(0.001)), distance);
      const amount = lines.mul(reach).mul(intensity).mul(enabled).clamp(0, 1);
      return vec4(mix(base.rgb, color, amount), base.a);
    });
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
