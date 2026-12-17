import { AxesHelper, setConsoleFunction } from "three/webgpu";
import { curve } from "../Rendering/WorldCurve.js";
import { fade } from "../Rendering/DistanceFade.js";
import { SCENES } from "../Scenes/SceneManager.js";

/**
 * Debug actif avec `#debug` dans l'URL. Ici, seulement les réglages globaux :
 * chaque scène ajoute les siens dans setDebug(), retirés quand on la quitte.
 */
export default class Debug {
  constructor() {
    this.active = window.location.hash === "#debug";
    this.onHashChange = () => {
      if ((window.location.hash === "#debug") !== this.active) window.location.reload();
    };
    window.addEventListener("hashchange", this.onHashChange);
  }

  async start({ camera, renderer, scenes }) {
    if (!this.active) return;

    const { Inspector } = await import("three/addons/inspector/Inspector.js");
    this.inspector = new Inspector();
    renderer.instance.inspector = this.inspector;
    // Devant toute l'interface du jeu, y compris les écrans de fin et le clavier Axis (11002 au plus).
    Object.assign(this.inspector.domElement.style, { position: "relative", zIndex: 12000 });
    this.axes = new AxesHelper(3); // SceneManager le place dans la scène courante

    // Un bouton par scène.
    const sceneFolder = this.inspector.createParameters("Scenes"); // ouvert
    for (const name of Object.keys(SCENES)) {
      const actions = {
        [name]: () =>
          scenes
            .goTo(name)
            .catch((error) => console.error(`Impossible de charger la scène ${name}.`, error)),
      };
      sceneFolder.add(actions, name).name(name[0].toUpperCase() + name.slice(1));
    }

    // Catégories permanentes ; celles des scènes s’insèrent au-dessus.
    this.world = this.addFolder("World");
    this.rendering = this.addFolder("Rendering");

    const bend = this.addFolder("World curve", this.world);
    bend.add(toggle(curve.enabled), "enabled").name("Enabled");
    bend.add(curve.bend.value, "x", -0.02, 0.02, 0.0001).name("Bend X");
    bend.add(curve.bend.value, "y", -0.02, 0.02, 0.0001).name("Bend Y");
    bend.add(curve.start, "value", 0, 30, 0.1).name("Start distance");

    const distanceFade = this.addFolder("Distance fade", this.world);
    distanceFade.add(toggle(fade.enabled), "enabled").name("Enabled");
    distanceFade.addColor(fade.color, "value").name("Color");
    distanceFade.add(fade.near, "value", 0, 60, 0.1).name("Start distance");
    distanceFade.add(fade.far, "value", 0, 60, 0.1).name("End distance");

    const view = this.addFolder("Camera", this.rendering);
    view
      .add(camera.instance, "fov", 10, 120, 1)
      .name("FOV")
      .onChange(() => camera.instance.updateProjectionMatrix());
    view.add(camera, "shakeStrength", 0, 3, 0.1).name("Hit shake");
    const cameraActions = {
      reset: () => camera.resetView(),
      logPosition() {
        console.log(
          "Camera",
          camera.instance.position.toArray(),
          "Target",
          camera.controls.target.toArray(),
        );
      },
    };
    view.add(cameraActions, "reset").name("Reset view");
    view.add(cameraActions, "logPosition").name("Log position");

    const render = this.addFolder("Renderer", this.rendering);
    render.add(renderer.instance, "toneMappingExposure", 0, 3, 0.01).name("Exposure");
    this.pixelSizeEditor = render.add(renderer.uniforms.pixelSize, "value", 1, 16, 0.1).name("Pixel size");

    // Effets de vitesse : zoom blur et speed lines (même centre, réglé dans Zoom blur).
    const speedVfx = this.addFolder("Speed VFX", this.rendering);
    const { zoomBlur, speedLines } = renderer;

    const zoom = this.addFolder("Zoom blur", speedVfx);
    zoom.add(toggle(zoomBlur.enabled), "enabled").name("Enabled");
    zoom.add(zoomBlur.strength, "value", 0, 0.6, 0.005).name("Strength");
    zoom.add(zoomBlur.radius, "value", 0, 0.8, 0.01).name("Sharp radius");
    zoom.add(zoomBlur.falloff, "value", 0, 1, 0.01).name("Falloff");
    zoom.add(zoomBlur.center.value, "x", 0, 1, 0.01).name("Center X");
    zoom.add(zoomBlur.center.value, "y", 0, 1, 0.01).name("Center Y");

    const lines = this.addFolder("Speed lines", speedVfx);
    lines.add(toggle(speedLines.enabled), "enabled").name("Enabled");
    lines.add(speedLines.intensity, "value", 0, 1, 0.01).name("Intensity");
    lines.add(speedLines.density, "value", 5, 200, 1).name("Density");
    lines.add(speedLines.thickness, "value", 0, 0.5, 0.005).name("Presence");
    lines.add(speedLines.length, "value", 0, 10, 0.1).name("Breakup");
    lines.add(speedLines.speed, "value", 0, 15, 0.1).name("Speed");
    lines.add(speedLines.radius, "value", 0, 1, 0.01).name("Clear radius");
    lines.add(speedLines.falloff, "value", 0, 1, 0.01).name("Falloff");
    lines.addColor(speedLines.color, "value").name("Color");

    const bloomControls = this.addFolder("Bloom", this.rendering);
    const { bloomSettings } = renderer;
    this.bloomEditors = {
      enabled: bloomControls.add(bloomSettings, "enabled").name("Enabled"),
      strength: bloomControls.add(bloomSettings, "strength", 0, 2, 0.01).name("Strength"),
      radius: bloomControls.add(bloomSettings, "radius", 0, 1, 0.01).name("Radius"),
      threshold: bloomControls.add(bloomSettings, "threshold", 0, 3, 0.05).name("Threshold"),
      resolution: bloomControls.add(bloomSettings, "resolution", 0.25, 1, 0.25).name("Resolution scale"),
    };
    for (const editor of Object.values(this.bloomEditors)) {
      editor.onChange(() => renderer.applyBloomSettings());
    }
  }

  updateRenderControls(renderer) {
    if (!this.active) return;
    const pixelSize = renderer.uniforms.pixelSize.value;
    if (this.pixelSizeEditor.getValue() !== pixelSize) this.pixelSizeEditor.setValue(pixelSize);
    const settings = renderer.bloomSettings;
    for (const [key, editor] of Object.entries(this.bloomEditors ?? {})) {
      if (editor.getValue() !== settings[key]) editor.setValue(settings[key]);
    }
  }

  /** Dossier replié, à la racine ou dans `parent`. */
  addFolder(name, parent) {
    return (parent ? parent.addFolder(name) : this.inspector.createParameters(name)).close();
  }

  addSceneFolder(name, parent) {
    const folder = this.addFolder(name, parent);
    if (!parent) this.world.paramList.domElement.before(folder.paramList.domElement);
    return folder;
  }

  /** Retire un dossier (l'Inspector n'a pas de méthode pour ça). */
  removeFolder(folder) {
    if (!this.inspector) return;
    folder.paramList.domElement.remove();
    const siblings = folder.paramList.parent?.children;
    for (const [list, item] of [[siblings, folder.paramList], [this.inspector.parameters.groups, folder]]) {
      const index = list?.indexOf(item) ?? -1;
      if (index >= 0) list.splice(index, 1);
    }
  }

  destroy() {
    window.removeEventListener("hashchange", this.onHashChange);
    this.axes?.removeFromParent();
    this.axes?.dispose();
    if (this.inspector) {
      this.inspector.domElement.remove();
      this.inspector.setRenderer(null);
      setConsoleFunction(null);
    }
  }
}

/** Case à cocher du debug pour un uniform 0/1 (les uniforms TSL sont des nombres). */
function toggle(uniformNode) {
  return {
    get enabled() {
      return uniformNode.value > 0;
    },
    set enabled(value) {
      uniformNode.value = value ? 1 : 0;
    },
  };
}
