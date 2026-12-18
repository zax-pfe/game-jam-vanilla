import {
  AnimationMixer,
  BackSide,
  Box3,
  Color,
  Group,
  MathUtils,
  Mesh,
  MeshBasicNodeMaterial,
  Vector3,
} from "three/webgpu";
import {
  modelWorldMatrix,
  normalLocal,
  positionLocal,
  sin,
  time,
  uniform,
} from "three/tsl";
import { STAR, createStar } from "./star.js";

const FLIGHT = 0.75; // secondes pour qu'un bonus rejoigne le HUD
const HOP = 0.15; // part du vol passée à « décoller » sur place

// Contour lumineux des objets à ramasser : chaque type a le sien (static outline), réglable dans
// #debug > Collectibles. La couleur finale = color × glow : au-dessus de 1, le bloom le fait rayonner.
const outlines = new Map();

/** Les réglages du contour d'un type d'objet (créés une fois, partagés par tous ses exemplaires). */
export function outlineOf(Item) {
  if (!outlines.has(Item)) {
    const { color, width, glow, pulse } = Item.outline;
    outlines.set(Item, {
      color: uniform(new Color(color)),
      width: uniform(width),
      glow: uniform(glow),
      pulse: uniform(pulse),
    });
  }
  return outlines.get(Item);
}

/**
 * Un objet à ramasser : ce que TOUS les objets ont en commun.
 * Il tourne, flotte, file dans la bouche du Père Noël quand il est attrapé, puis revient au fond.
 *
 * Un nouvel objet = un fichier qui fait `extends Collectible`, avec model, sound, reach et onEat().
 */
export default class Collectible {
  static type = "collectible";
  static model = ""; // nom dans sources.js
  static sound = ""; // clé du son (soundLibrary.js)
  static voiceChance = 0.2; // chance que le Père Noël dise une réplique (1 = à chaque fois)
  // Attrapé s'il passe à moins de `xy` du Père Noël ; aspiré dès qu'il est à `ahead` devant lui.
  static reach = { ahead: 1.5, behind: 0.6, xy: 0.7 }; // 0,7 : il faut vraiment passer dessus (deux places voisines sont à 1,1)
  static size = 0.5; // taille à l'écran (le plus grand côté du modèle)
  // Contour : doré par défaut (les bonus sont chauds et lumineux). Un objet peut écrire le sien.
  static outline = { color: "#ffb347", width: 0.015, glow: 1.6, pulse: 0.35 };
  // Objets rares : une étoile discrète derrière, de la couleur de leur rôle (null = pas d'étoile).
  static star = null;
  // Bonus qui s'envole jusqu'au HUD au lieu d'être avalé : "lives" (bouteille de vie) ou "time" (chrono).
  static flyToHud = null;
  static puff = 0.1; // de combien le Père Noël gonfle en l'attrapant (bonus qui volent)

  /** Ce que fait l'objet quand il est avalé. Chaque objet écrit le sien. */
  onEat() {}

  /** Les animations du fichier .glb sont jouées en boucle. */
  constructor(parent, model, animations, { outline }) {
    // root (position + flotte) → spin (penché + tourne) → wrapper (face caméra) → modèle
    this.root = new Group();
    this.root.name = this.constructor.type;
    this.spin = new Group();
    this.wrapper = new Group();

    this.model = model;
    if (animations.length) {
      this.mixer = new AnimationMixer(model);
      for (const clip of animations) this.mixer.clipAction(clip).play();
    }
    const box = new Box3().setFromObject(model);
    const fileSize = box.getSize(new Vector3());
    model.position.sub(box.getCenter(new Vector3()));
    addOutline(model, outline);

    // Le côté le plus fin (l'épaisseur) regarde la caméra.
    if (fileSize.y < fileSize.x && fileSize.y < fileSize.z)
      this.wrapper.rotation.x = Math.PI / 2;
    else if (fileSize.x < fileSize.y && fileSize.x < fileSize.z)
      this.wrapper.rotation.y = Math.PI / 2;

    this.wrapper.add(model);
    this.spin.add(this.wrapper);
    this.root.add(this.spin);
    parent.add(this.root);

    this.baseScale = 1 / Math.max(fileSize.x, fileSize.y, fileSize.z);
    if (this.constructor.star) {
      this.star = createStar(this.constructor.star);
      this.star.position.z = -0.2 / this.constructor.size / this.baseScale;
      this.root.add(this.star);
    }
    this.settings = {
      size: this.constructor.size,
      spin: 0.6,
      tilt: 20,
      bob: 0.12,
    };
    this.home = new Vector3();
    this.elapsed = 0;
    this.reset();
  }

  /** Revenu au fond de la cheminée : redevient un objet normal. */
  reset() {
    this.collected = false;
    this.eating = null;
    this.flight = null;
    this.root.visible = true;
    this.root.scale.setScalar(this.settings.size * this.baseScale);
  }

  /** Attrapé : il va filer dans la bouche du Père Noël (comme Kirby), ou s'envoler vers le HUD. */
  startEating(effects) {
    this.collected = true;
    if (this.constructor.flyToHud) {
      effects?.santa.grow(this.constructor.puff); // il gonfle tout de suite
      // Une courbe un peu différente à chaque fois : plus ou moins haute, penchée d'un côté ou de l'autre.
      this.flight = {
        from: this.root.position.clone(), t: 0, target: new Vector3(),
        lift: 0.4 + Math.random() * 0.4, side: (Math.random() * 2 - 1) * 0.5,
      };
      return;
    }
    this.eating = { from: this.root.position.clone(), t: 0 };
  }

  /** Le vol vers le HUD. hudTarget(target, "lives" | "time") : le point 3D qui tombe sur le HUD à l'écran. */
  updateFlight(delta, hudTarget) {
    if (!this.root.visible) return false;
    const flight = this.flight;
    flight.t = Math.min(1, flight.t + delta / FLIGHT);
    const u = flight.t;
    const k = u < HOP ? 0 : 1 - (1 - (u - HOP) / (1 - HOP)) ** 3;
    hudTarget(flight.target, this.constructor.flyToHud); // recalculé à chaque image : la caméra bouge
    this.root.position.lerpVectors(flight.from, flight.target, k);
    const arc = Math.sin(k * Math.PI);
    this.root.position.y += arc * flight.lift;
    this.root.position.x += arc * flight.side;
    // Un petit saut au départ, puis il rétrécit en approchant du HUD ; il tourne sur lui-même.
    const pop = u < HOP ? 1 + Math.sin((u / HOP) * Math.PI) * 0.25 : 1;
    this.root.scale.setScalar(this.settings.size * this.baseScale * pop * MathUtils.lerp(1, 0.25, k));
    this.spin.rotation.set(0.3, this.elapsed * 9, Math.sin(this.elapsed * 12) * 0.3);
    if (this.star) {
      // Les étincelles du bonus l'accompagnent : l'étoile tourne plus vite pendant le vol.
      this.star.material.rotation = this.elapsed * STAR.spin * 3;
      this.star.scale.setScalar((STAR.size * (1 + Math.sin(this.elapsed * 8) * STAR.breathe)) / this.baseScale);
    }
    if (u < 1) return false;
    this.root.visible = false;
    this.flight = null;
    return true;
  }

  /** mouth : la bouche du Père Noël. Renvoie true l'image où il a fini d'être avalé (ou d'arriver au HUD). */
  update(delta, mouth, hudTarget) {
    this.elapsed += delta;
    this.mixer?.update(delta);
    if (this.flight && hudTarget) return this.updateFlight(delta, hudTarget);
    const { spin, tilt, bob, size } = this.settings;
    this.spin.rotation.set(
      MathUtils.degToRad(tilt),
      this.elapsed * spin * Math.PI * 2,
      0,
    );

    if (this.eating) {
      if (!this.root.visible) return false; // déjà avalé
      // 0,15 s : il file dans la bouche, en s'écrasant en largeur et s'étirant en hauteur.
      this.eating.t = Math.min(1, this.eating.t + delta / 0.15);
      const k = this.eating.t;
      this.root.position.lerpVectors(this.eating.from, mouth, k * k);
      const base = size * this.baseScale;
      this.root.scale.set(
        base * (1 - 0.7 * k),
        base * (1 + 0.8 * k),
        base * (1 - 0.7 * k),
      );
      if (k < 1) return false;
      this.root.visible = false;
      return true;
    }

    if (this.star) {
      this.star.material.rotation = this.elapsed * STAR.spin;
      const breathe = 1 + Math.sin(this.elapsed * 2.2) * STAR.breathe;
      this.star.scale.setScalar((STAR.size * breathe) / this.baseScale);
    }
    this.root.position.x = this.home.x;
    this.root.position.y = this.home.y + Math.sin(this.elapsed * 3) * bob;
    this.root.position.z = this.home.z;
    return false;
  }
}

/**
 * Coque inversée : une copie du maillage, gonflée le long de ses normales,
 * dont on ne dessine que l'intérieur (BackSide). Le vrai objet la cache, sauf sur les bords.
 */
export function createOutlineMaterial(Item) {
  const outline = outlineOf(Item);
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  const scale = modelWorldMatrix.element(0).xyz.length();
  material.positionNode = positionLocal.add(
    normalLocal.mul(outline.width.div(scale)),
  );
  const pulse = sin(time.mul(5))
    .mul(0.5)
    .add(0.5)
    .mul(outline.pulse)
    .oneMinus();
  material.colorNode = outline.color.mul(outline.glow).mul(pulse);
  return material;
}

export function addOutline(model, material) {
  const meshes = [];
  model.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  for (const mesh of meshes) mesh.add(new Mesh(mesh.geometry, material));
}
