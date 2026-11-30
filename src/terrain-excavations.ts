import { MathUtils } from "three";
import type { Track, TrackFrame } from "./track.ts";

type Cut = readonly [
  start: number,
  end: number,
  side: number,
  relief: number,
  branch?: number,
];

const cuts: Record<string, Cut[]> = {
  "PALM BREAKER": [
    [0.072, 0.167, -1, 47],
    [0.474, 0.52, 1, 43],
    [0.54, 0.69, 1, 67],
  ],
  MONSOON: [
    [0.13, 0.194, -1, 44],
    [0.237, 0.573, -1, 45],
    [0.603, 0.738, 1, 37],
  ],
  WHITEOUT: [
    [0.265, 0.364, 1, 55],
    [0.365, 0.478, -1, 58],
    [0.655, 0.738, -1, 58],
    [0.773, 0.848, 1, 39, 1],
  ],
  "SOLAR ARRAY": [
    [0.073, 0.195, -1, 66],
    [0.322, 0.427, -1, 47, -1],
    [0.785, 0.892, 1, 56],
  ],
  FAULTLINE: [
    [0.084, 0.181, 1, 55],
    [0.485, 0.592, -1, 52],
    [0.683, 0.805, -1, 42],
  ],
  CINDERLINE: [
    [0.151, 0.268, -1, 49],
    [0.365, 0.444, 1, 46],
    [0.785, 0.873, -1, 59, -1],
  ],
  NOCTILUCENT: [
    [0.077, 0.173, 1, 53],
    [0.236, 0.287, 1, 47],
    [0.86, 0.944, 1, 57],
  ],
};

const blend = (a: number, b: number, x: number) =>
  MathUtils.smoothstep(x, a, b);

/** Shape the occupied uphill mass before cutting the formation and preserving place footprints. */
export function excavationHill(
  track: Track,
  frame: TrackFrame & { branch: number },
  x: number,
  z: number,
  native: number,
) {
  const dx = x - frame.p.x;
  const dz = z - frame.p.z;
  const right =
    (dx * frame.right.x + dz * frame.right.z) /
    Math.hypot(frame.right.x, frame.right.z);
  let height = native;
  for (const [start, end, side, relief, branch = 0] of cuts[
    track.config.name
  ] ?? []) {
    if (frame.branch !== branch || frame.u <= start || frame.u >= end) continue;
    const flank = right * side - frame.width;
    const distanceTaper = blend(2, 37, flank) * (1 - blend(96, 182, flank));
    const lengthTaper =
      blend(start, start + 0.018, frame.u) *
      (1 - blend(end - 0.018, end, frame.u));
    const folds =
      0.83 +
      0.13 * Math.sin(x * 0.015 + z * 0.008) +
      0.07 * Math.cos(z * 0.032 - x * 0.019);
    const summit = frame.p.y + relief * folds;
    height = MathUtils.lerp(
      height,
      Math.max(height, summit),
      distanceTaper * lengthTaper,
    );
  }
  return height;
}

/** A low-side embankment daylights outward; an uphill cut starts rising just past the road reserve. */
export function formationHeight(
  shoulder: number,
  native: number,
  subgrade: number,
  longitudinal: number,
  reach: number,
) {
  const relief = native - subgrade;
  if (relief > 0) {
    const cut = blend(13, reach * 0.7, shoulder);
    const cutSlope = Math.max(0, shoulder - 12) * 0.59;
    return MathUtils.lerp(
      native,
      Math.min(native, subgrade + cutSlope),
      longitudinal * (1 - cut),
    );
  }
  const fill = blend(43, reach, shoulder);
  return MathUtils.lerp(native, subgrade, longitudinal * (1 - fill));
}
