import * as THREE from "three/webgpu";
import { uniform, positionWorld, fract, step, mix } from "three/tsl";
import Experience from "../Experience.js";

/**
 * La cheminee : un long tube aligne sur Z (on "tombe" vers -Z).
 * Des anneaux de couleur defilent vers la camera pour donner la sensation de chute.
 * Rendu en BackSide : on voit l'interieur des parois.
 */
export default class Chimney {
  constructor() {
    this.experience = new Experience();
    this.scene = this.experience.scene;
    this.time = this.experience.time;
    this.debug = this.experience.debug;

    this.radius = 2;
    this.length = 160;
    this.front = 10; // le tube va de z = +front a z = front - length

    this.uniforms = {
      colorA: uniform(new THREE.Color("#8a4b3a")),
      colorB: uniform(new THREE.Color("#6e3a2d")),
      ringSize: uniform(2), // longueur d'un anneau (unites)
      offset: uniform(0), // defilement, avance avec la vitesse de chute
    };

    this.setGeometry();
    this.setMaterial();
    this.setMesh();
    this.setDebug();
  }

  setGeometry() {
    this.geometry = new THREE.CylinderGeometry(this.radius, this.radius, this.length, 48, 1, true);
    this.geometry.rotateX(Math.PI * 0.5);
    this.geometry.translate(0, 0, this.front - this.length / 2);
  }

  setMaterial() {
    const { colorA, colorB, ringSize, offset } = this.uniforms;

    this.material = new THREE.MeshStandardNodeMaterial({ side: THREE.BackSide, roughness: 0.9 });
    const ring = step(0.5, fract(positionWorld.z.sub(offset).div(ringSize.mul(2))));
    this.material.colorNode = mix(colorA, colorB, ring);
  }

  setMesh() {
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.scene.add(this.mesh);
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Chimney");
    folder.addColor(this.uniforms.colorA, "value").name("color A");
    folder.addColor(this.uniforms.colorB, "value").name("color B");
    folder.add(this.uniforms.ringSize, "value", 0.2, 10, 0.1).name("ring size");
  }

  update(speed) {
    // Les anneaux avancent vers +Z, comme les obstacles
    this.uniforms.offset.value = (this.uniforms.offset.value + speed * this.time.delta) % 1000;
  }
}
