import { Scene } from "three/webgpu";
import { isShared } from "../Assets/Resources.js";

/**
 * Base d'une scène du jeu (intro, jeu, outro).
 * Chaque scène possède sa propre Scene Three.js, ses assets et ses réglages de debug :
 * rien n'est partagé avec la suivante, et tout est libéré dans destroy().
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

  /**
   * Construit la scène. `items.get(name)` donne un asset déjà chargé (voir sources.js) :
   * texture partagée, ou copie d'un glTF propre à cette scène.
   */
  async load(items) {}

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
    disposeObject(this.instance);
  }
}

/** Libère géométries, matériaux et textures de tout l'arbre, sauf ceux partagés par Resources. */
function disposeObject(root) {
  const materials = new Set();
  root.traverse((child) => {
    if (child.geometry && !isShared(child.geometry)) child.geometry.dispose();
    if (child.material) {
      for (const material of [child.material].flat()) materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture && !isShared(value)) value.dispose();
    }
    material.dispose();
  }
  if (root.background?.isTexture && !isShared(root.background)) root.background.dispose();
  if (root.environment?.isTexture && !isShared(root.environment)) root.environment.dispose();
  root.clear();
}
