const GRADES = [
  ["Excellent", 6, 0.04],
  ["Perfect", 12, 0.08],
  ["Good", 20, 0.13],
  ["OK", 30, 0.18],
];
const NUMBER_TOLERANCE = 1e-9;

export function angleToTarget(angle, target) {
  const difference = target - angle;
  return Math.atan2(Math.sin(difference), Math.cos(difference));
}

export function gradePassage(angle, scale, obstacle) {
  const angleError = Math.abs(angleToTarget(angle, obstacle.angle)) * 180 / Math.PI;
  const scaleError = Math.abs(scale / obstacle.scale - 1);
  for (const [label, angleLimit, scaleLimit] of GRADES) {
    if (angleError <= angleLimit + NUMBER_TOLERANCE && scaleError <= scaleLimit + NUMBER_TOLERANCE) {
      return label;
    }
  }
  return "Not passed";
}
