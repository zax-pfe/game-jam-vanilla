import { Scene } from "three/webgpu";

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

  /** Construit la scène. `items` : Map des modèles glTF de la scène (voir sources.js). */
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

/** Libère géométries, matériaux et textures de tout l'arbre. */
function disposeObject(root) {
  const materials = new Set();
  root.traverse((child) => {
    child.geometry?.dispose();
    if (child.material) {
      for (const material of [child.material].flat()) materials.add(material);
    }
  });
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture) value.dispose();
    }
    material.dispose();
  }
  if (root.background?.isTexture) root.background.dispose();
  if (root.environment?.isTexture) root.environment.dispose();
  root.clear();
}
