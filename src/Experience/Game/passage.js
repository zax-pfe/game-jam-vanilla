import clearance from "./pose-clearance.json" with { type: "json" };

const GRADES = [
  ["Perfect", 9, 0.06],
  ["Excellent", 17, 0.11],
  ["Good", 27, 0.17],
  ["OK", 38, 0.23],
];
const NUMBER_TOLERANCE = 1e-9;

function isUndersized(scale, obstacle) {
  const maximumScaleError = GRADES.at(-1)[2];
  return scale / obstacle.scale < 1 - maximumScaleError - NUMBER_TOLERANCE;
}

export function fitsOpening(angle, scale, obstacle) {
  const { scaleRanges } = clearance.poses[obstacle.clip];
  const degrees = angleToTarget(obstacle.angle, angle) * 180 / Math.PI;
  const index = (Math.round(degrees / clearance.angleStepDegrees) + scaleRanges.length) % scaleRanges.length;
  const ratio = scale / obstacle.scale;
  return scaleRanges[index].some(([min, max]) => ratio > min && ratio < max);
}

export function angleToTarget(angle, target) {
  const difference = target - angle;
  return Math.atan2(Math.sin(difference), Math.cos(difference));
}

export function fitsOpeningThroughTurn(angle, scale, obstacle) {
  const turn = angleToTarget(angle, obstacle.angle);
  const angleStep = clearance.angleStepDegrees * Math.PI / 180;
  const steps = Math.max(1, Math.ceil(Math.abs(turn) / angleStep));
  for (let step = 0; step <= steps; step++) {
    if (!fitsOpening(angle + turn * step / steps, scale, obstacle)) return false;
  }
  return true;
}

export function allowsPassageAssist(grade) {
  return grade === "Good" || grade === "Excellent" || grade === "Perfect";
}

export function measurePassage(angle, scale, obstacle) {
  const angleError = Math.abs(angleToTarget(angle, obstacle.angle)) * 180 / Math.PI;
  const scaleError = Math.abs(scale / obstacle.scale - 1);
  if (isUndersized(scale, obstacle)) {
    if (fitsOpening(angle, scale, obstacle)) {
      return { grade: "Good", angleError, scaleError, requiresClearance: true };
    }
    return { grade: "Not passed", angleError, scaleError };
  }
  for (const [label, angleLimit, scaleLimit] of GRADES) {
    if (angleError <= angleLimit + NUMBER_TOLERANCE && scaleError <= scaleLimit + NUMBER_TOLERANCE) {
      return { grade: label, angleError, scaleError };
    }
  }
  return { grade: "Not passed", angleError, scaleError };
}
