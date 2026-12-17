import { Scene } from "three/webgpu";
import { disposeAssets } from "../Assets/disposeAssets.js";

/**
 * Base d'une scène du jeu (intro, jeu, outro).
 * Chaque scène possède ses objets Three.js et ses réglages de debug.
 *
 * Cycle de vie (piloté par SceneManager) :
 *   constructor() -> load(items) -> setDebug(debug) -> update(delta)... -> destroy()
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

  destroy(debug) {
    for (const folder of this.debugFolders) debug.removeFolder(folder);
    this.debugFolders = [];
    disposeAssets([this.instance]);
    if (this.instance.background?.isTexture) this.instance.background.dispose();
    if (this.instance.environment?.isTexture) this.instance.environment.dispose();
    this.instance.clear();
  }
}
