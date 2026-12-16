import { BoxGeometry, Color, Group, Mesh, MeshBasicNodeMaterial, Vector3 } from "three/webgpu";

/**
 * Le cookie éclate en miettes : plein de petits morceaux bruns qui jaillissent,
 * retombent (gravité) et restent derrière le Père Noël.
 *
 * Une seule réserve de miettes (pool), réutilisée à chaque cookie :
 * on ne crée rien pendant la partie.
 */
export const BURST = {
  count: 28, // miettes par cookie (35 avant : un peu moins présentes, on en mange beaucoup)
  speed: 2, // vitesse de départ
  gravity: 9, // elles retombent
  life: 0.5, // durée, en secondes
  size: 0.026, // taille moyenne d'une miette (Père Noël à sa taille normale)
};

const POOL = 80;

export default class CookieBurst {
  constructor(parent) {
    this.group = new Group();
    this.group.name = "Cookie burst";
    parent.add(this.group);

    const shape = new BoxGeometry(1, 0.8, 0.4); // éclats plats plutôt que des cubes
    // 2 bruns, pour que ça ressemble à de la pâte et du chocolat.
    const dough = new MeshBasicNodeMaterial({ color: new Color("#a8642c") });
    const chocolate = new MeshBasicNodeMaterial({ color: new Color("#4a2612") });

    this.particles = [];
    for (let i = 0; i < POOL; i++) {
      const mesh = new Mesh(shape, i % 4 === 0 ? chocolate : dough);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({ mesh, velocity: new Vector3(), age: 0, size: 1 });
    }
    this.next = 0;
  }

  /** Lance un éclat à cette position. scale : la taille du Père Noël (petit Père Noël = petites miettes). */
  emit(position, scale = 1) {
    for (let i = 0; i < BURST.count; i++) {
      const particle = this.particles[this.next];
      this.next = (this.next + 1) % POOL;

      particle.age = 0;
      particle.size = BURST.size * scale * (0.5 + Math.random()); // des grosses et des petites
      particle.mesh.visible = true;
      particle.mesh.position.copy(position);
      particle.mesh.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      // Dans tous les sens, plutôt vers le haut : elles retombent ensuite.
      const angle = Math.random() * Math.PI * 2;
      const speed = BURST.speed * (0.5 + 0.5 * scale) * (0.5 + Math.random());
      particle.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed + 1.5, (Math.random() - 0.2) * 1.5);
    }
  }

  /** scroll : la vitesse de la cheminée, pour que les miettes défilent avec le décor. */
  update(delta, scroll) {
    for (const particle of this.particles) {
      const { mesh, velocity } = particle;
      if (!mesh.visible) continue;
      particle.age += delta;
      const t = particle.age / BURST.life; // 0 → 1
      if (t >= 1) {
        mesh.visible = false;
        continue;
      }
      velocity.y -= BURST.gravity * delta; // elles retombent
      mesh.position.addScaledVector(velocity, delta);
      mesh.position.z += scroll * delta;
      mesh.rotation.x += delta * 10;
      mesh.scale.setScalar(particle.size * Math.min(1, (1 - t) * 4)); // fondent à la toute fin
    }
  }
}
