import { Group, Vector3 } from "three/webgpu";
import { OBSTACLE_SPACING } from "../../Game/config.js";
import { createOutlineMaterial, outlineOf } from "./Collectible.js";
import Cookie from "./Cookie.js";
import Shot from "./Shot.js";
import Bottle from "./Bottle.js";
import CookieBurst, { BURST } from "./CookieBurst.js";
import SantaEffects from "./SantaEffects.js";
import { RULES, planSegment } from "./placement.js";

// Objets de la partie
const TYPES = [Cookie, Shot, Bottle];

const MOUTH = { y: 0.25, z: 0.3 };
const AHEAD = 70;

/**
 * Fait vivre tous les objets à ramasser : les place mur par mur, les fait défiler avec la cheminée,
 * voit quand le Père Noël en touche un, et prévient le jeu avec onCollect(Item).
 */
export default class Collectibles {
  constructor(parent, items, santaRoll, santa, range) {
    // Cachés pendant la chute libre : GameScene les montre une fois le premier mur apparu.
    this.root = new Group();
    this.root.name = "Collectibles";
    this.root.visible = false;
    parent.add(this.root);
    this.santaRoll = santaRoll;
    this.santa = santa;
    this.range = range;
    this.mouth = new Vector3();
    this.enabled = true; // faux : les objets défilent sans pouvoir être ramassés

    // Ce qu'un objet peut déclencher dans onEat().
    this.crumbs = new CookieBurst(parent);
    this.santaEffects = new SantaEffects(santaRoll);
    this.effects = {
      crumbs: () => this.crumbs.emit(this.mouth, this.santa.root.scale.x),
      santa: this.santaEffects,
    };

    // Une réserve par type : les objets sont réutilisés, on en crée seulement s'il en manque.
    this.kinds = new Map(
      TYPES.map((Item) => [
        Item.type,
        {
          Item,
          gltf: items.get(Item.model),
          farModel: Item.lod ? items.get(Item.lod)?.scene : null,
          pool: [],
        },
      ]),
    );
    this.nextSegment = 1; // rien à ramasser avant le premier mur
    this.fill(0);
  }

  /** Remplit les espaces entre les murs jusqu'à AHEAD devant. */
  fill(distance) {
    while (-this.nextSegment * OBSTACLE_SPACING + distance > -AHEAD) {
      for (const spawn of planSegment(this.nextSegment, this.range))
        this.spawn(spawn, distance);
      this.nextSegment++;
    }
  }

  create(kind) {
    const item = new kind.Item(this.root, kind.gltf.scene.clone(), kind.gltf.animations, {
      outline: kind.outline ??= createOutlineMaterial(kind.Item),
      farModel: kind.farModel?.clone(),
    });
    this.prepare?.(item.root);
    kind.pool.push(item);
    return item;
  }

  /** Un exemplaire en réserve de chaque type absent, pour que les bonus rares soient aussi préchauffés. */
  prewarm() {
    for (const kind of this.kinds.values()) {
      if (kind.pool.length) continue;
      const item = this.create(kind);
      item.active = false;
      item.root.visible = false;
    }
  }

  spawn({ type, x, y, z }, distance) {
    const kind = this.kinds.get(type);
    const item = kind.pool.find((candidate) => !candidate.active) ?? this.create(kind);
    item.reset();
    item.active = true;
    item.startZ = z;
    item.home.set(x, y, z + distance);
  }

  /** distance : le défilement de la cheminée. */
  update(delta, distance, chimney, cameraZ) {
    this.fill(distance);
    const santa = this.santaRoll.position;
    this.mouth.set(santa.x, santa.y + MOUTH.y, santa.z + MOUTH.z);

    for (const { pool } of this.kinds.values()) {
      for (const item of pool) {
        if (!item.active) continue;
        const previousZ = item.home.z;
        item.home.z = item.startZ + distance;
        // Recyclé une fois passé derrière la caméra (sauf s'il est en train de voler vers le HUD).
        if (item.home.z > chimney.recycleZ && !item.flight) {
          item.active = false;
          item.root.visible = false;
          continue;
        }
        item.updateDetail?.(cameraZ - item.home.z);

        if (item.update(delta, this.mouth, this.hudTarget)) {
          item.onEat(this.effects);
          // Un objet qui vole jusqu'au HUD (la bouteille) compte à son arrivée dans la jauge.
          if (item.constructor.flyToHud) this.onCollect?.(item.constructor);
        }
        if (this.enabled && !item.collected && this.touches(item, previousZ)) {
          item.startEating(this.effects);
          this.onPick?.(item.constructor); // le son : toujours au moment où il l'attrape
          if (!item.constructor.flyToHud) this.onCollect?.(item.constructor);
        }
      }
    }

    this.crumbs.update(delta, chimney.fallSpeed);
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
    folder
      .add(RULES.cookieLines, "min", 0, 8, 1)
      .name("Lignes de cookies : min");
    folder
      .add(RULES.cookieLines, "max", 0, 8, 1)
      .name("Lignes de cookies : max");
    folder
      .add(RULES.cookiesPerLine, "min", 1, 8, 1)
      .name("Cookies par ligne : min");
    folder
      .add(RULES.cookiesPerLine, "max", 1, 8, 1)
      .name("Cookies par ligne : max");
    folder.add(RULES, "shotChance", 0, 1, 0.05).name("Shots : chance par mur");
    folder.add(RULES.shots, "min", 0, 4, 1).name("Shots : min");
    folder.add(RULES.shots, "max", 0, 4, 1).name("Shots : max");
    folder.add(RULES, "bottleChance", 0, 1, 0.05).name("Bouteille : chance par mur");
    for (const Item of TYPES) {
      const outline = outlineOf(Item);
      const name = `Contour ${Item.type}`;
      folder.addColor(outline.color, "value").name(`${name} : couleur`);
      folder.add(outline.width, "value", 0, 0.15, 0.005).name(`${name} : épaisseur`);
      folder.add(outline.glow, "value", 0, 5, 0.1).name(`${name} : brillance`);
      folder.add(outline.pulse, "value", 0, 1, 0.05).name(`${name} : clignote`);
    }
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
