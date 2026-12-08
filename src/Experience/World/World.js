import * as THREE from "three/webgpu";
import Experience from "../Experience.js";
import { STATES } from "../Game/StateMachine.js";
import Environment from "./Environment.js";
import Chimney from "./Chimney.js";
import Character from "./Character.js";
import Obstacle from "./Obstacle.js";

/**
 * Conteneur de tous les elements 3D + regles du passage dans les trous.
 * Les elements sont crees une fois les resources chargees (`resources.items` dispo).
 */
export default class World {
  constructor() {
    this.experience = new Experience();
    this.scene = this.experience.scene;
    this.resources = this.experience.resources;
    this.stateMachine = this.experience.stateMachine;
    this.gameManager = this.experience.gameManager;
    this.debug = this.experience.debug;

    this.isReady = false;

    this.resources.on("ready", () => {
      this.environment = new Environment();
      this.chimney = new Chimney();
      this.character = new Character();
      this.obstacle = new Obstacle(this.character.silhouette, this.chimney.radius - 0.05);

      // Repere d'axes (x rouge, y vert, z bleu), uniquement en debug
      if (this.debug.active) this.scene.add(new THREE.AxesHelper(3));

      this.isReady = true;
    });

    this.gameManager.on("reset", () => this.reset());
  }

  reset() {
    if (!this.isReady) return;
    this.character.reset();
    this.obstacle.spawn();
  }

  update() {
    if (!this.isReady) return;

    const isPlaying = this.stateMachine.is(STATES.PLAYING);
    const speed = isPlaying ? this.gameManager.speed : 0;

    this.chimney.update(speed);
    this.character.update(isPlaying);

    if (!isPlaying) return;

    // L'obstacle atteint le personnage : on teste le passage
    if (this.obstacle.update(speed)) {
      if (this.obstacle.fits(this.character.rotation, this.character.scale)) {
        this.obstacle.flash("#4cd964");
        this.gameManager.addScore(1);
      } else {
        this.obstacle.flash("#ff3b30");
        this.gameManager.damage(1);
      }
    }
  }
}
