import { Color } from "three/webgpu";
import { Fn, If, color, float, mix, output, positionView, screenUV, select, smoothstep, step, uniform, vec2, vec3, vec4 } from "three/tsl";

/**
 * Fondu de distance : au-delà de `near`, la couleur finale des objets (éclairage compris)
 * se mélange progressivement à `color`, jusqu'à la remplacer entièrement à `far`.
 *
 * Les uniforms sont partagés par tous les matériaux : les modifier (Debug) met
 * toute la scène à jour. La distance est mesurée après la courbure du monde,
 * le fondu suit donc ce que voit le joueur.
 */
export const fade = {
  color: uniform(new Color("#9a6f47")),
  near: uniform(38.2),
  far: uniform(60),
  enabled: uniform(1), // 1 : fondu actif, 0 : couleurs d'origine (interrupteur du debug)
  cutaway: uniform(0),
  cutawayEdge: uniform(0),
};

const warmHaze = color("#321d1c");

const nonZero = Fn(([value]) => value.abs().max(0.0001).mul(select(value.lessThan(0), -1, 1)));

// Intersection avec quatre plans : slope * distance <= margin.
const beamPlanes = Fn(([slope, margin]) => {
  const crossing = margin.div(slope.abs().max(0.0001)).toVar();
  const forward = step(0, slope).toVar();
  const parallel = step(slope.abs(), 0.0001);
  const lo = mix(crossing.negate(), vec4(-10000), forward.max(parallel)).toVar();
  const hi = mix(crossing, vec4(10000), forward.oneMinus());
  const parallelHi = mix(vec4(-1), vec4(10000), step(0, margin));
  const end = mix(hi, parallelHi, parallel).toVar();
  return vec2(lo.x.max(lo.y).max(lo.z).max(lo.w), end.x.min(end.y).min(end.z).min(end.w));
});

const beamSides = Fn(([p]) => vec4(p.x, p.y, p.x.negate(), p.y.negate()));
const beamCorners = Fn(([p]) => vec4(p.x.add(p.y), p.x.sub(p.y), p.y.sub(p.x), p.x.add(p.y).negate()));

const ventScattering = Fn(([ray, distance, camera, center, frame, corner, strength, length, spread, radiusSquared]) => {
  const fog = float(0).toVar();
  const boundOffset = center.sub(ray.mul(ray.dot(center)));
  const nearBeam = boundOffset.dot(boundOffset).lessThan(radiusSquared);

  If(nearBeam.and(strength.greaterThan(0.0001)), () => {
    // Dans le repère du faisceau, la section initiale est exactement celle de la brique.
    const direction = frame.mul(ray).toVar();
    const invRate = nonZero(direction.z).reciprocal();
    const start = camera.z.negate().mul(invRate);
    const end = length.sub(camera.z).mul(invRate);
    const width = camera.z.mul(spread).add(1).toVar();
    const growth = direction.z.mul(spread).toVar();
    const sides = beamPlanes(beamSides(direction).sub(growth), width.sub(beamSides(camera))).toVar();
    const corners = beamPlanes(
      beamCorners(direction).sub(growth.mul(corner)),
      width.mul(corner).sub(beamCorners(camera)),
    ).toVar();
    const entry = start.min(end).max(0).max(sides.x).max(corners.x).toVar();
    const exit = start.max(end).min(distance).min(sides.y).min(corners.y).toVar();

    If(exit.greaterThan(entry), () => {
      const sample = camera.add(direction.mul(entry.add(exit).mul(0.5))).toVar();
      const w = sample.z.mul(spread).add(1);
      const cross = sample.xy.abs().div(w);
      const edgeRatio = cross.x.max(cross.y).max(cross.x.add(cross.y).div(corner));
      const edge = smoothstep(0.4, 1, edgeRatio).oneMinus();
      const falloff = sample.z.div(length).oneMinus().clamp();
      const feather = mix(0.62, 0.26, smoothstep(0, 1.4, sample.z));
      const density = exit.sub(entry).mul(falloff.mul(falloff)).mul(mix(feather, 1, edge));
      fog.assign(density.mul(-1.5).exp().oneMinus().mul(strength));
    });
  });
  return fog;
});

function distanceFog(depth) {
  const warmBand = smoothstep(fade.near, fade.near.add(9), depth)
    .mul(smoothstep(fade.far.sub(12), fade.far, depth).oneMinus());
  const lowerHaze = smoothstep(-1.3, 1.6, positionView.y).oneMinus();
  return mix(fade.color, warmHaze, warmBand.mul(mix(0.37, 0.72, lowerHaze)));
}

function beamGlow(vents, fadeFactor) {
  return Fn(() => {
    const glow = vec3(0).toVar();
    If(fadeFactor.lessThan(1), () => {
      const distance = positionView.length().toVar();
      const ray = positionView.div(distance.max(0.001)).toVar();
      for (const { beamCamera, beamCenter, beamFrame, corner, strength, beam, beamRadiusSquared } of vents) {
        const scattering = ventScattering(ray, distance, beamCamera, beamCenter, beamFrame, corner, strength,
          beam.length, beam.spread, beamRadiusSquared);
        glow.addAssign(beam.color.mul(scattering));
      }
    });
    return glow.mul(fadeFactor.oneMinus());
  })();
}

function fadedOutput(surface, vents) {
  const depth = positionView.z.negate(); // la caméra regarde vers -Z
  const factor = smoothstep(fade.near, fade.far, depth);
  // L'interrupteur ne coupe que le brouillard : les faisceaux gardent leur atténuation.
  const surfaceColor = mix(surface.rgb, distanceFog(depth), factor.mul(fade.enabled));
  return Fn(() => {
    const rgb = (vents.length ? surfaceColor.add(beamGlow(vents, factor)) : surfaceColor).toVar();
    If(fade.cutaway.greaterThan(0), () => {
      const horizontal = screenUV.x.sub(0.5).abs().mul(2);
      const edgeFade = smoothstep(fade.cutawayEdge.sub(0.15), fade.cutawayEdge, horizontal);
      rgb.assign(mix(rgb, fade.color, edgeFade.mul(fade.cutaway)));
    });
    // On garde l'alpha d'origine : la transparence (fumée) n'est pas touchée.
    return vec4(rgb, surface.a);
  })();
}

/**
 * Applique le fondu à tous les matériaux d'un objet et de ses enfants.
 * À rappeler pour tout objet ajouté ou tout matériau remplacé après coup.
 */
export function applyFade(object, vents = []) {
  object.traverse((child) => {
    if (!child.material) return;
    const materials = Array.isArray(child.material) ? child.material : [child.material];
    for (const material of materials) {
      if (material.userData.faded) continue;
      // On compose avec un éventuel outputNode existant
      material.outputNode = fadedOutput(material.outputNode ?? output, vents);
      material.userData.faded = true;
      material.needsUpdate = true;
    }
  });
}
