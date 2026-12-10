import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export default class Resources {
  constructor(baseUrl) {
    this.draco = new DRACOLoader().setDecoderPath(baseUrl + "draco/gltf/");
    this.gltf = new GLTFLoader().setDRACOLoader(this.draco).setPath(baseUrl);
  }

  /** Charge une liste de modèles et renvoie une Map name -> glTF (rien n'est gardé ici). */
  async load(sources) {
    const entries = await Promise.all(sources.map(async ({ name, path, optional }) => {
      try {
        return [name, await this.gltf.loadAsync(path)];
      } catch (error) {
        if (!optional) throw error;
        console.warn("Ressource optionnelle indisponible :", path, error);
        return [name, null];
      }
    }));
    return new Map(entries);
  }

  destroy() {
    this.draco.dispose();
  }
}
