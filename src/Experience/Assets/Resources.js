import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export default class Resources {
  constructor(baseUrl) {
    this.items = new Map();
    this.draco = new DRACOLoader().setDecoderPath(baseUrl + "draco/gltf/");
    this.gltf = new GLTFLoader().setDRACOLoader(this.draco).setPath(baseUrl);
  }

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

    this.items = new Map(entries);
  }

  destroy() {
    this.draco.dispose();
    this.items.clear();
  }
}
