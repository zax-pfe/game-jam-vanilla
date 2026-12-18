import {
  ACESFilmicToneMapping, Color, HalfFloatType, RenderPipeline, RenderTarget, Vector2, WebGPURenderer,
} from "three/webgpu";
import {
  Fn,
  If,
  Loop,
  float,
  floor,
  luminance,
  mix,
  mx_noise_float,
  pass,
  renderOutput,
  rtt,
  screenSize,
  screenUV,
  smoothstep,
  time,
  uniform,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { gaussianBlur } from "three/addons/tsl/display/GaussianBlurNode.js";

const DEFAULT_BLOOM = { enabled: true, strength: 0.2, radius: 0, threshold: 0.25, resolution: 0.25 };
const INTRO_BLOOM = { ...DEFAULT_BLOOM, strength: 0.2, threshold: 0.35, resolution: 0.5 };
const DEFAULT_RENDER = { bloom: DEFAULT_BLOOM, pixelSize: 1.8 };
const INTRO_RENDER = { bloom: INTRO_BLOOM, pixelSize: 1.6 };
const OUTRO_RENDER = { bloom: { ...INTRO_BLOOM, strength: 0.22, threshold: 0.7 }, pixelSize: 1.6 };
const ZOOM_BLUR_SAMPLES = 10; // échantillons le long du rayon : plus = plus lisse, plus coûteux

export default class Renderer {
  constructor(canvas) {
    this.instance = new WebGPURenderer({ canvas, antialias: false });
    this.instance.toneMapping = ACESFilmicToneMapping;
    this.instance.toneMappingExposure = 1.51;

    this.bloomSettings = { ...DEFAULT_BLOOM };
    this.visualPreferences = { bloom: true, speedEffects: true };
    this.bloomStrength = uniform(0);
    this.bloomRadius = uniform(1);
    this.bloomThreshold = uniform(0);
    this.bufferSize = new Vector2();
    this.scenePresets = new Map([["intro", INTRO_RENDER], ["outro", OUTRO_RENDER]]);
    this.uniforms = {
      pixelSize: uniform(DEFAULT_RENDER.pixelSize), // taille d'un pixel en pixels écran (1 = pas d'effet)
      speedEffects: uniform(0),
    };
    this.pixelation = uniform(1);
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
  setPostProcessing(camera, menuArt) {
    this.menuArt = menuArt;
    // Pas de scène au départ : SceneManager la fournit via setScene().
    this.scenePass = pass(null, camera);
    const sceneColor = this.scenePass.getTextureNode();

    // Pixelisation : chaque cellule prend la couleur de son centre.
    const cellSize = mix(1, this.uniforms.pixelSize.max(1), this.pixelation);
    const cellUv = floor(screenUV.mul(screenSize).div(cellSize))
      .add(0.5)
      .mul(cellSize)
      .div(screenSize);

    const pixelated = this.createZoomBlur(sceneColor)(cellUv);
    // Les speed lines passent par-dessus tout (bloom compris), pixelisées comme la scène.
    const addSpeedLines = this.createSpeedLines();
    const makePipeline = (base) => {
      // Le titre et les textes du menu gardent la grille native de l'écran.
      const sceneWithTitle = addSpeedLines(menuArt.compositeTitle(base, screenUV), cellUv);
      const output = menuArt.compositeItems(renderOutput(sceneWithTitle), screenUV);
      const pipeline = new RenderPipeline(this.instance, output);
      pipeline.outputColorTransform = false;
      return pipeline;
    };
    this.pipeline = makePipeline(pixelated);
    // Extraction et flou séparable à basse résolution, directement dans l'espace HDR.
    const highlights = Fn(() => {
      const source = sceneColor.toVar();
      const mask = smoothstep(this.bloomThreshold, this.bloomThreshold.add(0.01), luminance(source.rgb));
      return vec4(source.rgb.mul(mask), 1);
    })();
    this.bloomHighlights = rtt(highlights, 1, 1, { depthBuffer: false, type: HalfFloatType });
    this.bloomHighlights.autoUpdate = false;
    this.bloomHighlights.renderTarget.texture.name = "Bloom.highlights";
    this.bloomPass = gaussianBlur(this.bloomHighlights, this.bloomRadius, 3);
    this.applyBloomSettings();
    const withBloom = Fn(() => {
      const base = pixelated.toVar();
      return vec4(base.rgb.add(this.bloomPass.rgb.mul(this.bloomStrength)), base.a);
    })();
    this.bloomPipeline = makePipeline(withBloom);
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
        .mul(enabled)
        .mul(this.uniforms.speedEffects);
      // level(0) : lecture sans mipmap, permise dans un branchement (et la texture n'en a pas).
      const color = sceneColor.sample(uv).level(0).toVar();
      If(amount.greaterThan(0.0001), () => {
        const sum = color.toVar();
        Loop(ZOOM_BLUR_SAMPLES - 1, ({ i }) => {
          const t = float(i).add(1).div(ZOOM_BLUR_SAMPLES - 1).mul(amount);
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
      const result = base.toVar();
      const strength = intensity.mul(enabled).mul(this.uniforms.speedEffects).toVar();
      If(strength.greaterThan(0), () => {
        // Distances corrigées du ratio de l'écran : les traits restent bien droits.
        const aspect = screenSize.x.div(screenSize.y);
        const offset = uv.sub(center).mul(vec2(aspect, 1));
        const distance = offset.length().toVar();
        If(distance.greaterThan(radius), () => {
          const direction = offset.div(distance.max(0.0001));
          const noise = mx_noise_float(
            vec3(direction.mul(density), distance.mul(length).sub(time.mul(speed))),
          ).mul(0.5).add(0.5);
          const edge = thickness.oneMinus();
          const lines = smoothstep(edge, edge.add(0.08), noise);
          const reach = smoothstep(radius, radius.add(falloff.max(0.001)), distance);
          const amount = lines.mul(reach).mul(strength).clamp(0, 1);
          result.rgb.assign(mix(result.rgb, color, amount));
        });
      });
      return result;
    });
  }

  applyBloomSettings() {
    const { strength, radius, threshold, resolution } = this.bloomSettings;
    this.bloomStrength.value = strength * 1.6;
    // Au-delà d'un texel par pas, une petite ampoule se répète au lieu de se diffuser.
    this.bloomRadius.value = 0.65 + radius * 0.35;
    this.bloomThreshold.value = threshold;
    this.instance.getDrawingBufferSize(this.bufferSize);
    this.bloomHighlights.setSize(
      Math.max(1, Math.round(this.bufferSize.x * resolution)),
      Math.max(1, Math.round(this.bufferSize.y * resolution)),
    );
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

  async warmScene(scene, camera) {
    // Le PassNode ne dessine qu'une fois par image ; le préchauffage prend une image dédiée.
    return new Promise((resolve, reject) => {
      this.pendingWarmup = { scene, camera, resolve, reject };
    });
  }

  async drawWarmup(scene, camera) {
    const renderer = this.instance;
    const previousScene = this.scenePass.scene;
    const previousCamera = this.scenePass.camera;
    const previousTarget = renderer.getRenderTarget();
    const { x, y } = renderer.getDrawingBufferSize(this.bufferSize);
    const target = new RenderTarget(x, y, { depthBuffer: false });
    const preset = this.scenePresets.get(scene.name) ?? DEFAULT_RENDER;
    let finished;
    try {
      this.scenePass.scene = scene;
      this.scenePass.camera = camera;
      if (scene.name === "intro") this.menuArt.render(renderer, true);
      renderer.setRenderTarget(target);
      this.drawPipeline(1, preset.bloom);
      finished = renderer.readRenderTargetPixelsAsync(target, 0, 0, 1, 1);
    } catch (error) {
      target.dispose();
      throw error;
    } finally {
      renderer.setRenderTarget(previousTarget);
      this.scenePass.scene = previousScene;
      this.scenePass.camera = previousCamera;
    }
    try {
      await finished;
    } finally {
      target.dispose();
    }
  }

  resize(width, height, pixelRatio) {
    this.instance.setPixelRatio(pixelRatio);
    this.instance.setSize(width, height, false);
    this.applyBloomSettings();
  }

  /** Traite le préchauffage en attente. Renvoie true s'il a pris cette image. */
  renderWarmup() {
    const warmup = this.pendingWarmup;
    if (!warmup) return false;
    this.pendingWarmup = null;
    this.drawWarmup(warmup.scene, warmup.camera).then(warmup.resolve, warmup.reject);
    return true;
  }

  render(scene, camera, speedEffect = 0) {
    if (this.renderWarmup()) return;
    const sharpLeaderboard = scene.userData.sharpLeaderboard;
    this.pixelation.value = Number(!sharpLeaderboard);
    this.menuArt?.render(this.instance);
    if (this.pipeline) this.drawPipeline(speedEffect, this.bloomSettings, sharpLeaderboard);
    else this.instance.render(scene, camera);
  }

  setVisualPreferences({ bloom, speedEffects }) {
    this.visualPreferences = { bloom, speedEffects };
  }

  drawPipeline(speedEffect, bloomSettings = this.bloomSettings, sharpLeaderboard = false) {
    this.uniforms.speedEffects.value = this.visualPreferences.speedEffects ? speedEffect : 0;
    const bloomActive = !sharpLeaderboard && this.visualPreferences.bloom && bloomSettings.enabled && bloomSettings.strength > 0;
    // Les deux passes de flou réutilisent l'extraction de ce cadre.
    if (bloomActive && this.bloomHighlights) this.bloomHighlights.textureNeedsUpdate = true;
    const pipeline = bloomActive ? this.bloomPipeline : this.pipeline;
    pipeline.render();
  }

  destroy() {
    this.pendingWarmup?.resolve();
    this.pendingWarmup = null;
    this.bloomPipeline?.dispose();
    this.bloomPass?.dispose();
    this.bloomHighlights?.renderTarget.dispose();
    this.pipeline?.dispose();
    this.scenePass?.dispose();
    this.instance.dispose();
  }
}
