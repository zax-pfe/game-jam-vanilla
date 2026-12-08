import * as THREE from "three/webgpu";
import Experience from "../Experience.js";

export default class Environment {
  constructor() {
    this.experience = new Experience();
    this.scene = this.experience.scene;
    this.debug = this.experience.debug;

    this.setLights();
    this.setFog();
    this.setDebug();
  }

  setLights() {
    this.ambientLight = new THREE.AmbientLight("#ffffff", 1.2);
    this.scene.add(this.ambientLight);

    // Eclaire depuis la camera (derriere le personnage) vers le fond du conduit
    this.directionalLight = new THREE.DirectionalLight("#ffffff", 2);
    this.directionalLight.position.set(1, 3, 6);
    this.scene.add(this.directionalLight);
  }

  setFog() {
    // Le fond du conduit se perd dans le noir : les obstacles "apparaissent" au loin
    this.scene.fog = new THREE.Fog("#000000", 15, 55);
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Environment");
    folder.add(this.ambientLight, "intensity", 0, 5, 0.01).name("ambient");
    folder.add(this.directionalLight, "intensity", 0, 10, 0.01).name("directional");
    folder.add(this.scene.fog, "near", 0, 100, 0.1).name("fog near");
    folder.add(this.scene.fog, "far", 0, 200, 0.1).name("fog far");
  }
}
