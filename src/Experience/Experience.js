import * as THREE from "three/webgpu";

import Debug from "./Utils/Debug.js";
import Sizes from "./Utils/Sizes.js";
import Time from "./Utils/Time.js";
import KeyboardInput from "./Input/KeyboardInput.js";
import Resources from "./Assets/Resources.js";
import sources from "./Assets/sources.js";

import Camera from "./Rendering/Camera.js";
import Renderer from "./Rendering/Renderer.js";
import World from "./World/World.js";
import StateMachine from "./Game/StateMachine.js";
import GameManager from "./Game/GameManager.js";
import MouseController from "./Input/MouseController.js";
import SoundManager from "./Audio/SoundManager.js";
import UI from "./UI/UI.js";

let instance = null;

/**
 * Point d'entree unique (singleton).
 * N'importe quelle classe peut recuperer l'instance avec `new Experience()`
 * et acceder a scene, camera, resources, gameManager, etc.
 */
export default class Experience {
  constructor(canvas) {
    if (instance) return instance;
    instance = this;

    // Acces global pratique dans la console du navigateur
    window.experience = this;

    this.canvas = canvas;

    // Utils
    this.debug = new Debug();
    this.sizes = new Sizes();
    this.time = new Time();
    this.keyboard = new KeyboardInput();
    this.scene = new THREE.Scene();
    this.resources = new Resources(sources);

    // Rendu
    this.camera = new Camera();
    this.renderer = new Renderer();

    // Logique de jeu
    this.stateMachine = new StateMachine();
    this.controller = new MouseController();
    this.gameManager = new GameManager();
    this.sound = new SoundManager();

    // Contenu 3D + interface 2D
    this.world = new World();
    this.ui = new UI();

    // Evenements globaux
    this.sizes.on("resize", () => this.resize());
    this.time.on("tick", () => this.update());

    // La boucle passe par le renderer WebGPU (il s'initialise tout seul avant la 1re frame)
    this.renderer.instance.setAnimationLoop((timestamp) => this.time.tick(timestamp));
  }

  resize() {
    this.camera.resize();
    this.renderer.resize();
  }

  update() {
    this.gameManager.update();
    this.world.update();
    this.camera.update();
    this.renderer.update();
  }

  destroy() {
    this.renderer.instance.setAnimationLoop(null);
    this.sizes.destroy();
    this.time.off("tick");
    this.keyboard.destroy();
    this.controller.destroy();

    this.scene.traverse((child) => {
      if (!child.isMesh) return;
      child.geometry.dispose();
      for (const key in child.material) {
        const value = child.material[key];
        if (value && typeof value.dispose === "function") value.dispose();
      }
      child.material.dispose?.();
    });

    this.camera.controls.dispose();
    this.renderer.instance.dispose();
    this.ui.destroy();
    this.debug.destroy();

    instance = null;
  }
}
