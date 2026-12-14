import { TextureLoader } from "three/webgpu";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneObject } from "three/addons/utils/SkeletonUtils.js";

/**
 * Charge tous les assets au lancement (voir sources.js) et les garde pour toute la partie.
 *
 * Les géométries et textures chargées sont partagées entre les scènes : elles sont
 * marquées `userData.shared` et les scènes ne doivent pas les libérer (voir isShared).
 * Chaque appel à get() sur un modèle renvoie une copie neuve de son arbre et de ses
 * matériaux : une scène peut la déplacer ou modifier ses matériaux (courbure, fondu...)
 * sans toucher aux autres scènes.
 */
export default class Resources {
  constructor(baseUrl) {
    this.draco = new DRACOLoader().setDecoderPath(baseUrl + "draco/gltf/");
    this.gltf = new GLTFLoader().setDRACOLoader(this.draco).setPath(baseUrl);
    this.textures = new TextureLoader().setPath(baseUrl);
    this.items = new Map();
  }

  /** Charge toutes les sources en parallèle. Échoue si une source obligatoire manque. */
  async load(sources) {
    await Promise.all(sources.map(async ({ name, path, type = "gltf", optional }) => {
      try {
        const item = type === "texture"
          ? await this.textures.loadAsync(path)
          : await this.gltf.loadAsync(path);
        markShared(item);
        this.items.set(name, item);
      } catch (error) {
        if (!optional) throw error;
        console.warn("Ressource optionnelle indisponible :", path, error);
        this.items.set(name, null);
      }
    }));
  }

  /**
   * Renvoie une ressource chargée : la texture partagée, ou pour un glTF un objet
   * { ...gltf, scene } dont `scene` est une copie propre à l'appelant. null si absente.
   */
  get(name) {
    if (!this.items.has(name)) throw new Error(`Ressource non déclarée dans sources.js : ${name}`);
    const item = this.items.get(name);
    if (!item?.scene) return item;

    // SkeletonUtils.clone recâble aussi les squelettes (Père Noël animé).
    const scene = cloneObject(item.scene);
    const copies = new Map(); // garde le partage des matériaux à l'intérieur du modèle
    const copy = (material) => {
      if (!copies.has(material)) copies.set(material, material.clone());
      return copies.get(material);
    };
    scene.traverse((child) => {
      if (!child.material) return;
      child.material = Array.isArray(child.material) ? child.material.map(copy) : copy(child.material);
    });
    return { ...item, scene };
  }

  destroy() {
    for (const item of this.items.values()) {
      if (item?.isTexture) item.dispose();
      else item?.scene.traverse((child) => {
        child.geometry?.dispose();
        for (const material of [child.material ?? []].flat()) {
          for (const value of Object.values(material)) if (value?.isTexture) value.dispose();
          material.dispose();
        }
      });
    }
    this.items.clear();
    this.draco.dispose();
  }
}

/** Vrai pour une géométrie ou une texture qui appartient à Resources : ne pas la libérer. */
export const isShared = (resource) => resource?.userData?.shared === true;

function markShared(item) {
  if (item.isTexture) {
    item.userData.shared = true;
    return;
  }
  item.scene.traverse((child) => {
    if (child.geometry) child.geometry.userData.shared = true;
    for (const material of [child.material ?? []].flat()) {
      for (const value of Object.values(material)) if (value?.isTexture) value.userData.shared = true;
    }
  });
}
