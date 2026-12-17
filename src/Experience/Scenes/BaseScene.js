import { Scene } from "three/webgpu";
import { disposeAssets } from "../Assets/disposeAssets.js";

/**
 * Base d'une scène du jeu (intro, jeu, outro).
 * Chaque scène possède ses objets Three.js et ses réglages de debug.
 *
 * Cycle de vie (piloté par SceneManager) :
 *   constructor() -> load(items) -> prepareRender(renderer)          au lancement, hors écran
 *   enter() -> setDebug(debug) -> update(delta)... -> leave(debug)   à chaque affichage
 *   destroy()
 */
export default class BaseScene {
  constructor(name) {
    this.name = name;
    this.cameraFov = 60;
    this.instance = new Scene();
    this.instance.name = name;
    this.debugFolders = [];
  }

  /**
   * Construit la scène. `items.get(name)` donne un asset déjà chargé (voir sources.js) :
   * texture partagée, ou copie d'un glTF propre à cette scène.
   */
  async load(items) {}

  /** Compile les shaders et envoie géométries et textures au GPU, avant le premier affichage. */
  async prepareRender(renderer, view = this.createView()) {
    const changed = [];
    // Les objets cachés ou hors champ comptent aussi. Les lumières gardent leur état.
    this.instance.traverse((object) => {
      if (object.isLight) return;
      changed.push([object, object.visible, object.frustumCulled]);
      object.visible = true;
      object.frustumCulled = false;
    });
    try {
      await renderer.warmScene(this.instance, view);
    } finally {
      for (const [object, visible, frustumCulled] of changed) Object.assign(object, { visible, frustumCulled });
    }
  }

  /** Copie de la caméra, placée au point de vue de départ de la scène. */
  createView() {
    const view = this.camera.instance.clone();
    view.fov = this.cameraFov;
    view.updateProjectionMatrix();
    view.position.set(...this.cameraPosition);
    view.lookAt(...this.cameraTarget);
    return view;
  }

  /** La scène va être affichée. */
  enter() {}

  update(delta) {}

  setDebug(debug) {}

  /**
   * Crée un dossier de debug qui sera retiré avec la scène.
   * `parent` : dossier permanent où le ranger (ex. debug.world), sinon à la racine.
   */
  addDebugFolder(debug, name, parent) {
    const folder = debug.addSceneFolder(name, parent);
    this.debugFolders.push(folder);
    return folder;
  }

  /** La scène n'est plus affichée, mais reste prête à l'être de nouveau. */
  leave(debug) {
    for (const folder of this.debugFolders) debug.removeFolder(folder);
    this.debugFolders = [];
  }

  destroy(debug) {
    BaseScene.prototype.leave.call(this, debug);
    disposeAssets([this.instance]);
    if (this.instance.background?.isTexture) this.instance.background.dispose();
    if (this.instance.environment?.isTexture) this.instance.environment.dispose();
    this.instance.clear();
  }
}
