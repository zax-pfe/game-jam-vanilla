const GRADES = [
  ["Excellent", 6, 0.04],
  ["Perfect", 12, 0.08],
  ["Good", 20, 0.13],
  ["OK", 30, 0.18],
];
const NUMBER_TOLERANCE = 1e-9;

export function isUndersized(scale, obstacle) {
  const maximumScaleError = GRADES.at(-1)[2];
  return scale / obstacle.scale < 1 - maximumScaleError - NUMBER_TOLERANCE;
}

export function fitsOpening(angle, scale, obstacle, angleStepDegrees) {
  const { scaleRanges } = obstacle.cheater;
  const degrees = angleToTarget(obstacle.angle, angle) * 180 / Math.PI;
  const index = (Math.round(degrees / angleStepDegrees) + scaleRanges.length) % scaleRanges.length;
  const ratio = scale / obstacle.scale;
  return scaleRanges[index].some(([min, max]) => ratio > min && ratio < max);
}

export function angleToTarget(angle, target) {
  const difference = target - angle;
  return Math.atan2(Math.sin(difference), Math.cos(difference));
}

export function measurePassage(angle, scale, obstacle) {
  const angleError = Math.abs(angleToTarget(angle, obstacle.angle)) * 180 / Math.PI;
  const scaleError = Math.abs(scale / obstacle.scale - 1);
  for (const [label, angleLimit, scaleLimit] of GRADES) {
    if (angleError <= angleLimit + NUMBER_TOLERANCE && scaleError <= scaleLimit + NUMBER_TOLERANCE) {
      return { grade: label, angleError, scaleError };
    }
  }
  return { grade: "Not passed", angleError, scaleError };
}
