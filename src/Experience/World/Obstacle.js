import * as THREE from "three/webgpu";
import { uniform } from "three/tsl";
import gsap from "gsap";
import Experience from "../Experience.js";

/**
 * Plaque qui bouche le conduit, percee d'un trou a la forme du personnage.
 * Elle apparait au fond (-Z), avance vers le personnage (z = 0) a la vitesse du jeu,
 * puis reapparait au fond une fois passee.
 *
 * Evenements : "pass" (reussi) / "fail" (rate), emis par World via checkFit().
 */
export default class Obstacle {
  constructor(silhouette, radius) {
    this.experience = new Experience();
    this.scene = this.experience.scene;
    this.time = this.experience.time;
    this.debug = this.experience.debug;

    this.silhouette = silhouette; // Vector2[] a l'echelle 1
    this.radius = radius; // rayon de la plaque (un peu moins que le conduit)

    this.config = {
      spawnZ: -60,
      despawnZ: 5, // juste avant la camera (z = 5.5) : laisse le temps de voir le flash vert/rouge
      minHoleScale: 0.7,
      maxHoleScale: 1.3,
      spinSpeed: 0, // rad/s, rotation pendant l'approche (0 = fixe)
      angleTolerance: 20, // degres
      scaleTolerance: 0.15,
      thickness: 0.15,
    };

    this.holeScale = 1;
    this.checked = false;

    this.uniforms = {
      color: uniform(new THREE.Color("#e8e2d0")),
    };
    this.baseColor = new THREE.Color("#e8e2d0");

    this.setMaterial();
    this.setMesh();
    this.spawn();
    this.setDebug();
  }

  setMaterial() {
    this.material = new THREE.MeshStandardNodeMaterial({ roughness: 0.7, side: THREE.DoubleSide });
    this.material.colorNode = this.uniforms.color;

    this.rimMaterial = new THREE.MeshStandardNodeMaterial({ color: "#2a2a35", roughness: 0.5 });
  }

  setMesh() {
    this.mesh = new THREE.Group();

    this.plate = new THREE.Mesh(undefined, this.material);
    this.mesh.add(this.plate);

    // Rebord sombre autour de la plaque
    this.rim = new THREE.Mesh(new THREE.TorusGeometry(this.radius, 0.08, 12, 64), this.rimMaterial);
    this.mesh.add(this.rim);

    this.scene.add(this.mesh);
  }

  /** Reconstruit la plaque avec un trou a l'echelle `holeScale`. */
  buildGeometry() {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, this.radius, 0, Math.PI * 2, false);
    shape.holes.push(new THREE.Path(this.silhouette.map((p) => p.clone().multiplyScalar(this.holeScale))));

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: this.config.thickness,
      bevelEnabled: false,
      curveSegments: 48,
    });
    geometry.translate(0, 0, -this.config.thickness / 2);

    this.plate.geometry?.dispose();
    this.plate.geometry = geometry;
  }

  spawn() {
    const { minHoleScale, maxHoleScale, spawnZ } = this.config;
    this.holeScale = THREE.MathUtils.randFloat(minHoleScale, maxHoleScale);
    this.buildGeometry();

    this.mesh.rotation.z = THREE.MathUtils.randFloatSpread(Math.PI * 2);
    this.mesh.position.set(0, 0, spawnZ);
    this.checked = false;

    gsap.killTweensOf(this.uniforms.color.value);
    this.uniforms.color.value.copy(this.baseColor);
  }

  /** Le personnage passe-t-il dans le trou ? */
  fits(rotation, scale) {
    const difference = rotation - this.mesh.rotation.z;
    const angle = Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference)));
    const angleOk = angle <= THREE.MathUtils.degToRad(this.config.angleTolerance);
    const scaleOk = Math.abs(scale - this.holeScale) <= this.config.scaleTolerance;
    return angleOk && scaleOk;
  }

  flash(hex) {
    const target = new THREE.Color(hex);
    gsap.killTweensOf(this.uniforms.color.value);
    gsap.to(this.uniforms.color.value, { r: target.r, g: target.g, b: target.b, duration: 0.15 });
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Obstacle");
    folder.add(this.config, "spawnZ", -150, -10, 1).name("spawn z");
    folder.add(this.config, "spinSpeed", -2, 2, 0.01).name("spin speed");
    folder.add(this.config, "angleTolerance", 1, 90, 1).name("tolerance angle");
    folder.add(this.config, "scaleTolerance", 0.01, 0.5, 0.01).name("tolerance scale");
    folder.add(this.config, "minHoleScale", 0.5, 1.5, 0.01).name("hole scale min");
    folder.add(this.config, "maxHoleScale", 0.5, 1.5, 0.01).name("hole scale max");
    folder.add(this, "spawn").name("Respawn");
  }

  /** Avance l'obstacle. Renvoie true au moment ou il atteint le personnage (z = 0). */
  update(speed) {
    const delta = this.time.delta;
    this.mesh.position.z += speed * delta;
    this.mesh.rotation.z += this.config.spinSpeed * delta;

    if (this.mesh.position.z > this.config.despawnZ) {
      this.spawn();
      return false;
    }

    if (!this.checked && this.mesh.position.z >= 0) {
      this.checked = true;
      return true;
    }
    return false;
  }
}
