import * as THREE from "three/webgpu";
import Experience from "../Experience.js";
import { computeSilhouette } from "../Utils/Silhouette.js";

/**
 * Le Pere Noel, charge depuis static/models/character.glb (source "character").
 * Il reste a l'origine : il peut seulement tourner sur Z et changer d'echelle,
 * pilote par le Controller (clic gauche/droit + molette).
 */
export default class Character {
  constructor() {
    this.experience = new Experience();
    this.scene = this.experience.scene;
    this.resources = this.experience.resources;
    this.time = this.experience.time;
    this.controller = this.experience.controller;
    this.debug = this.experience.debug;

    this.resource = this.resources.items.character;
    this.targetHeight = 1.8; // hauteur du personnage a l'echelle 1, en unites de la scene

    this.config = {
      rotationSpeed: 2.5, // radians / seconde quand un bouton est maintenu
      scaleStep: 0.05, // variation d'echelle par cran de molette
      minScale: 0.6,
      maxScale: 1.5,
      scaleSmoothing: 12,
    };
    this.targetScale = 1;

    this.setModel();
    this.setPose();
    this.setSilhouette();
    this.setDebug();
  }

  setModel() {
    this.model = this.resource.scene;

    // On voit le personnage de dos : il tombe vers -Z, la camera est derriere lui (+Z)
    this.model.rotation.y = Math.PI;
    this.model.updateMatrixWorld(true);

    // Normalise la taille et centre le modele (le .glb Sketchfab a sa propre echelle)
    const box = new THREE.Box3().setFromObject(this.model);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const scale = this.targetHeight / size.y;
    this.model.scale.multiplyScalar(scale);
    this.model.position.sub(center.multiplyScalar(scale));

    // Groupe parent : c'est lui qui tourne (z) et change d'echelle
    this.mesh = new THREE.Group();
    this.mesh.add(this.model);
    this.scene.add(this.mesh);
  }

  /**
   * Pose du personnage. V1 : pose de reference du modele (bras ecartes).
   * Plus tard : rotations d'os (this.model.getObjectByName("mixamorig:LeftArm_09")...)
   * ou un clip d'animation fige. Recalculer la silhouette apres un changement de pose.
   */
  setPose() {}

  /** Contour du personnage (echelle 1, rotation 0) : sert de forme au trou des obstacles. */
  setSilhouette() {
    this.silhouette = computeSilhouette(this.mesh, { resolution: 128, margin: 0.07 });
  }

  get rotation() {
    return this.mesh.rotation.z;
  }

  get scale() {
    return this.mesh.scale.x;
  }

  reset() {
    this.mesh.rotation.z = 0;
    this.targetScale = 1;
    this.mesh.scale.setScalar(1);
    this.controller.consumePush();
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Character");
    folder.add(this.config, "rotationSpeed", 0.5, 8, 0.1).name("rotation speed");
    folder.add(this.config, "scaleStep", 0.01, 0.2, 0.01).name("scale / cran");
    folder.add(this.mesh.rotation, "z", -Math.PI, Math.PI, 0.01).name("rotation z").listen();
    folder.add(this, "targetScale", this.config.minScale, this.config.maxScale, 0.01).name("scale").listen();
  }

  update(isPlaying) {
    const delta = this.time.delta;

    if (isPlaying) {
      // Rotation continue tant qu'un bouton est maintenu, gardee dans [-PI, PI]
      const z = this.mesh.rotation.z + this.controller.rotation * this.config.rotationSpeed * delta;
      this.mesh.rotation.z = Math.atan2(Math.sin(z), Math.cos(z));

      const push = this.controller.consumePush();
      this.targetScale = THREE.MathUtils.clamp(
        this.targetScale + push * this.config.scaleStep,
        this.config.minScale,
        this.config.maxScale,
      );
    }

    const alpha = 1 - Math.exp(-this.config.scaleSmoothing * delta);
    this.mesh.scale.setScalar(THREE.MathUtils.lerp(this.mesh.scale.x, this.targetScale, alpha));
  }
}
