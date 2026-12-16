import { Vector3 } from "three/webgpu";
import { outline } from "./Collectible.js";
import Cookie from "./Cookie.js";
import CookieBurst, { BURST } from "./CookieBurst.js";
import SantaEffects from "./SantaEffects.js";
import { layOut, place } from "./placement.js";

const TYPES = [{ Item: Cookie, count: 16 }];
const MOUTH = { y: 0.25, z: 0.3 };

/**
 * Fait vivre tous les objets à ramasser : les crée, les fait défiler avec la cheminée,
 * voit quand le Père Noël en touche un, et prévient le jeu avec onCollect(Item).
 */
export default class Collectibles {
  constructor(parent, items, santaRoll, santa, range) {
    this.santaRoll = santaRoll;
    this.santa = santa;
    this.range = range;
    this.mouth = new Vector3();

    this.crumbs = new CookieBurst(parent);
    this.santaEffects = new SantaEffects(santaRoll);
    this.effects = {
      crumbs: () => this.crumbs.emit(this.mouth, this.santa.root.scale.x),
      santa: this.santaEffects,
    };

    this.lines = TYPES.map(({ Item, count }) => {
      const gltf = items.get(Item.model);
      const list = Array.from(
        { length: count },
        () => new Item(parent, gltf.scene.clone()),
      );
      return { list, loop: layOut(list, range) };
    });
  }

  /** distance : le défilement de la cheminée. */
  update(delta, distance, chimney) {
    const santa = this.santaRoll.position;
    this.mouth.set(santa.x, santa.y + MOUTH.y, santa.z + MOUTH.z);

    for (const { list, loop } of this.lines) {
      for (const item of list) {
        const previousZ = item.home.z;
        let z = item.startZ + distance;
        if (z > chimney.recycleZ) {
          // Passé derrière la caméra : il revient au fond, à une nouvelle place.
          item.startZ -= loop;
          z -= loop;
          place(item, this.range);
          item.reset();
        }
        item.home.z = z;

        if (item.update(delta, this.mouth)) item.onEat(this.effects);
        if (!item.collected && this.touches(item, previousZ)) {
          item.startEating();
          this.onCollect?.(item.constructor);
        }
      }
    }

    this.crumbs.update(delta, chimney.speed);
    this.santaEffects.update(delta);
  }

  /** L'objet passe à la profondeur du Père Noël (cette image), assez près de lui. */
  touches(item, previousZ) {
    const santa = this.santaRoll.position;
    const { reach } = item.constructor;
    const z = item.home.z;
    const crossed =
      z >= santa.z - reach.ahead && previousZ <= santa.z + reach.behind;
    if (!crossed) return false;
    const dx = item.root.position.x - santa.x;
    const dy = item.root.position.y - santa.y;
    return Math.hypot(dx, dy) < reach.xy * this.santa.root.scale.x;
  }

  setDebug(folder) {
    folder.addColor(outline.color, "value").name("Contour : couleur");
    folder
      .add(outline.width, "value", 0, 0.15, 0.005)
      .name("Contour : épaisseur");
    folder.add(outline.glow, "value", 0, 5, 0.1).name("Contour : brillance");
    folder.add(outline.pulse, "value", 0, 1, 0.05).name("Contour : clignote");
    folder
      .add(Cookie.reach, "xy", 0.2, 3, 0.05)
      .name("Cookie : ramassage rayon");
    folder
      .add(Cookie.reach, "ahead", 0, 5, 0.1)
      .name("Cookie : aspiré à (devant)");
    folder.add(BURST, "count", 0, 40, 1).name("Miettes : nombre");
    folder.add(BURST, "speed", 0, 6, 0.1).name("Miettes : vitesse");
    folder.add(BURST, "gravity", 0, 20, 0.5).name("Miettes : gravité");
    folder.add(BURST, "life", 0.1, 1.5, 0.05).name("Miettes : durée");
    folder.add(BURST, "size", 0.01, 0.2, 0.005).name("Miettes : taille");
  }
}
