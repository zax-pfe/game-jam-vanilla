import { TextureLoader } from "three/webgpu";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { markSharedAsset } from "./disposeAssets.js";

export default class Resources {
  constructor(baseUrl) {
    this.draco = new DRACOLoader().setDecoderPath(baseUrl + "draco/gltf/");
    this.gltf = new GLTFLoader().setDRACOLoader(this.draco).setPath(baseUrl);
    this.textureLoader = new TextureLoader().setPath(baseUrl);
    this.models = new Map();
    this.textures = new Map();
    this.ownedAssets = new Set();
    this.destroyed = false;
  }

  /** Les scènes reçoivent leurs propres objets, squelettes et matériaux. */
  async load(sources) {
    const entries = await Promise.all(sources.map(async ({ name, path, optional }) => {
      try {
        const source = await this.loadModel(path);
        const scene = clone(source.scene);
        const materials = new Map();
        const copyMaterial = (material) => {
          if (!materials.has(material)) materials.set(material, material.clone());
          return materials.get(material);
        };
        scene.traverse((child) => {
          if (!child.material) return;
          child.material = Array.isArray(child.material)
            ? child.material.map(copyMaterial)
            : copyMaterial(child.material);
        });
        return [name, { scene, animations: source.animations }];
      } catch (error) {
        if (!optional) throw error;
        console.warn("Ressource optionnelle indisponible :", path, error);
        return [name, null];
      }
    }));
    return new Map(entries);
  }

  loadModel(path) {
    if (!this.models.has(path)) {
      const request = this.gltf.loadAsync(path).then((source) => {
        for (const scene of source.scenes) {
          scene.traverse(({ geometry, material, skeleton }) => {
            if (geometry) this.own(geometry);
            if (skeleton) this.own(skeleton);
            for (const entry of [material].flat()) {
              if (!entry) continue;
              this.own(entry);
              for (const value of Object.values(entry)) {
                if (value?.isTexture) this.own(value);
              }
            }
          });
        }
        return source;
      }).catch((error) => {
        this.models.delete(path);
        throw error;
      });
      this.models.set(path, request);
    }
    return this.models.get(path);
  }

  loadTexture(path, configure) {
    if (!this.textures.has(path)) {
      const request = this.textureLoader.loadAsync(path).then((texture) => {
        configure(texture);
        this.own(texture);
        return texture;
      }).catch((error) => {
        this.textures.delete(path);
        throw error;
      });
      this.textures.set(path, request);
    }
    return this.textures.get(path);
  }

  own(asset) {
    if (this.ownedAssets.has(asset)) return;
    if (this.destroyed) {
      asset.dispose();
      return;
    }
    markSharedAsset(asset);
    this.ownedAssets.add(asset);
  }

  destroy() {
    this.destroyed = true;
    this.models.clear();
    this.textures.clear();
    for (const asset of this.ownedAssets) asset.dispose();
    this.ownedAssets.clear();
    this.draco.dispose();
  }
}
