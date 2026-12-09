import * as THREE from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { HDRLoader } from "three/addons/loaders/HDRLoader.js";
import EventEmitter from "../Utils/EventEmitter.js";

/**
 * Charge tous les assets de `sources.js`.
 * Evenements :
 *   "progress" -> [loaded, toLoad]
 *   "ready"    -> tout est charge, `resources.items` est rempli
 */
export default class Resources extends EventEmitter {
  constructor(sources) {
    super();

    this.sources = sources;
    this.items = {};
    this.toLoad = this.sources.length;
    this.loaded = 0;
    this.isReady = false;

    this.setLoaders();
    this.startLoading();
  }

  setLoaders() {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath("draco/");

    this.loaders = {
      gltfLoader: new GLTFLoader(),
      textureLoader: new THREE.TextureLoader(),
      cubeTextureLoader: new THREE.CubeTextureLoader(),
      hdrLoader: new HDRLoader(),
    };
    this.loaders.gltfLoader.setDRACOLoader(dracoLoader);
  }

  startLoading() {
    // Aucun asset : on reste asynchrone pour laisser les classes s'abonner a "ready"
    if (this.toLoad === 0) {
      queueMicrotask(() => this.finish());
      return;
    }

    for (const source of this.sources) {
      const onLoad = (file) => this.sourceLoaded(source, file);
      const onError = (error) => {
        console.error(`[Resources] Impossible de charger "${source.name}" (${source.path})`, error);
        this.sourceLoaded(source, null);
      };

      switch (source.type) {
        case "gltfModel":
          this.loaders.gltfLoader.load(source.path, onLoad, undefined, onError);
          break;
        case "texture":
          this.loaders.textureLoader.load(source.path, onLoad, undefined, onError);
          break;
        case "cubeTexture":
          this.loaders.cubeTextureLoader.load(source.path, onLoad, undefined, onError);
          break;
        case "hdrTexture":
          this.loaders.hdrLoader.load(
            source.path,
            (texture) => {
              texture.mapping = THREE.EquirectangularReflectionMapping;
              onLoad(texture);
            },
            undefined,
            onError,
          );
          break;
        default:
          console.warn(`[Resources] Type inconnu "${source.type}" pour "${source.name}"`);
          this.sourceLoaded(source, null);
      }
    }
  }

  sourceLoaded(source, file) {
    this.items[source.name] = file;
    this.loaded++;
    this.trigger("progress", [this.loaded, this.toLoad]);

    if (this.loaded === this.toLoad) this.finish();
  }

  finish() {
    this.isReady = true;
    this.trigger("ready");
  }
}
