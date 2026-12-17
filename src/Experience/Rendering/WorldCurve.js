import { Vector2 } from "three/webgpu";
import {
  Fn,
  cameraViewMatrix,
  cameraWorldMatrix,
  modelWorldMatrix,
  modelWorldMatrixInverse,
  positionLocal,
  uniform,
  vec4,
} from "three/tsl";

/**
 * Courbure du monde façon « curved world » : plus un sommet est loin de la caméra,
 * plus il est décalé sur le côté et/ou vers le bas, proportionnellement à distance².
 *
 * Le calcul se fait dans l'espace caméra (la courbe suit donc le regard), puis on revient
 * dans l'espace local de l'objet pour l'écrire dans `material.positionNode`.
 * Seul l'affichage est déformé : positions JS, collisions et logique restent droites.
 */
export const curve = {
  bend: uniform(new Vector2(0.0079, -0.0001)), // x : latéral, y : vertical (unités / distance²)
  start: uniform(10.1), // distance à la caméra où la courbe commence
  enabled: uniform(1), // 1 : courbure active, 0 : monde droit (interrupteur du debug)
};

// Les sources lumineuses n'ont pas de matériau : on courbe leur position côté JS.
export function bendViewPosition(position) {
  const depth = Math.max(0, -position.z - curve.start.value);
  const offset = depth * depth * curve.enabled.value;
  position.x += curve.bend.value.x * offset;
  position.y += curve.bend.value.y * offset;
  return position;
}

const curvedPosition = Fn(([position]) => {
  const view = cameraViewMatrix.mul(modelWorldMatrix.mul(vec4(position, 1)));
  const depth = view.z.negate().sub(curve.start).max(0);
  const bent = view.xy.add(curve.bend.mul(depth.mul(depth)).mul(curve.enabled));
  const world = cameraWorldMatrix.mul(vec4(bent, view.z, 1));
  return modelWorldMatrixInverse.mul(world).xyz;
});

/**
 * Applique la courbure à tous les matériaux d'un objet et de ses enfants.
 * À rappeler pour tout objet ajouté ou tout matériau remplacé après coup.
 * Fonctionne aussi avec les matériaux classiques (ceux des glTF) : WebGPURenderer
 * copie `positionNode` quand il les convertit en NodeMaterial.
 */
export function applyCurve(object) {
  object.traverse((child) => {
    if (!child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (material.userData.curved) continue;
      // On compose avec un éventuel positionNode existant (vent, vagues...)
      material.positionNode = curvedPosition(material.positionNode ?? positionLocal);
      material.userData.curved = true;
      material.needsUpdate = true;
    }
  });
}
