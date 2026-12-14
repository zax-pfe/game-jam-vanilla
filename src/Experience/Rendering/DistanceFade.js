import { Color } from "three/webgpu";
import { Fn, mix, output, positionView, smoothstep, uniform, vec4 } from "three/tsl";

/**
 * Fondu de distance : au-delà de `near`, la couleur finale des objets (éclairage compris)
 * se mélange progressivement à `color`, jusqu'à la remplacer entièrement à `far`.
 *
 * Les uniforms sont partagés par tous les matériaux : les modifier (Debug) met
 * toute la scène à jour. La distance est mesurée après la courbure du monde,
 * le fondu suit donc ce que voit le joueur.
 */
export const fade = {
  color: uniform(new Color("#f2870d")), // couleur vers laquelle les objets s'estompent
  near: uniform(19.2), // profondeur caméra où le fondu commence
  far: uniform(41.2), // profondeur caméra où la couleur est totalement remplacée
};

const fadedOutput = Fn(([color]) => {
  const depth = positionView.z.negate(); // la caméra regarde vers -Z
  const factor = smoothstep(fade.near, fade.far, depth);
  // On garde l'alpha d'origine : la transparence (fumée) n'est pas touchée.
  return vec4(mix(color.rgb, fade.color, factor), color.a);
});

/**
 * Applique le fondu à tous les matériaux d'un objet et de ses enfants.
 * À rappeler pour tout objet ajouté ou tout matériau remplacé après coup.
 */
export function applyFade(object) {
  object.traverse((child) => {
    if (!child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (material.userData.faded) continue;
      // On compose avec un éventuel outputNode existant
      material.outputNode = fadedOutput(material.outputNode ?? output);
      material.userData.faded = true;
      material.needsUpdate = true;
    }
  });
}
