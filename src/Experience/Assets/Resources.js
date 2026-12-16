import { TextureLoader } from "three/webgpu";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { disposeAssets, markSharedAsset } from "./disposeAssets.js";

/**
 * Charge tous les assets au lancement (voir sources.js) et les garde pour toute la partie.
 *
 * Les géométries, squelettes, matériaux et textures chargés appartiennent à Resources :
 * ils sont marqués partagés et disposeAssets() ne les libère jamais (seul destroy() le fait).
 * Chaque appel à get() sur un modèle renvoie une copie neuve de son arbre, de ses squelettes
 * et de ses matériaux : une scène peut la déplacer ou modifier ses matériaux (courbure,
 * fondu...) sans toucher aux autres scènes.
 */
export default class Resources {
  constructor(baseUrl) {
    this.draco = new DRACOLoader().setDecoderPath(baseUrl + "draco/gltf/");
    this.gltf = new GLTFLoader().setDRACOLoader(this.draco).setPath(baseUrl);
    this.textureLoader = new TextureLoader().setPath(baseUrl);
    this.items = new Map();
    this.ownedAssets = new Set();
    this.destroyed = false;
  }

  /** Charge toutes les sources en parallèle. Échoue si une source obligatoire manque. */
  async load(sources) {
    await Promise.all(sources.map(async ({ name, path, type = "gltf", optional }) => {
      try {
        const item = type === "texture"
          ? await this.textureLoader.loadAsync(path)
          : await this.gltf.loadAsync(path);
        if (this.destroyed) {
          if (item.isTexture) item.dispose();
          else disposeAssets(item.scenes);
          return;
        }
        this.ownItem(item);
        this.items.set(name, item);
      } catch (error) {
        if (this.destroyed) return;
        if (!optional) throw error;
        console.warn("Ressource optionnelle indisponible :", path, error);
        this.items.set(name, null);
      }
    }));
  }

  /**
   * Renvoie une ressource chargée : la texture partagée, ou pour un glTF un objet
   * { scene, animations } dont `scene` est une copie propre à l'appelant. null si absente.
   */
  get(name) {
    if (!this.items.has(name)) throw new Error(`Ressource non déclarée dans sources.js : ${name}`);
    const item = this.items.get(name);
    if (!item?.scene) return item;

    // SkeletonUtils.clone recâble aussi les squelettes (Père Noël animé).
    const scene = clone(item.scene);
    const materials = new Map(); // garde le partage des matériaux à l'intérieur du modèle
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
    return { scene, animations: item.animations };
  }

  /** Marque comme partagé tout ce que contient une ressource chargée. */
  ownItem(item) {
    if (item.isTexture) {
      this.own(item);
      return;
    }
    for (const scene of item.scenes) {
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
  }

  own(asset) {
    if (this.ownedAssets.has(asset)) return;
    markSharedAsset(asset);
    this.ownedAssets.add(asset);
  }

  destroy() {
    this.destroyed = true;
    this.items.clear();
    for (const asset of this.ownedAssets) asset.dispose();
    this.ownedAssets.clear();
    this.draco.dispose();
  }
}
