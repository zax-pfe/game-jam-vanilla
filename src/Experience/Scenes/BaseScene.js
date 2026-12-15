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
    this.instance = new Scene();
    this.instance.name = name;
    this.debugFolders = [];
  }

  /** Construit la scène. `items` : Map des modèles glTF de la scène (voir sources.js). */
  async load(items, resources) {}

  update(delta) {}

  setDebug(debug) {}

  /** Crée un dossier de debug qui sera retiré avec la scène. */
  addDebugFolder(debug, name) {
    const folder = debug.addFolder(name);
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
