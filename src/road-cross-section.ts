import * as THREE from "three";
import {
  monsoonWaterEdge,
  monsoonWaterEdgeStations,
  roadStructure,
  roadStructureStations,
} from "./road-ground-profile.ts";
import {
  clamp,
  type RoadBounds,
  type Track,
  type TrackFrame,
} from "./track.ts";

export const BANK_RUN = 7;
const BANK_RISE = 4.3;
const EDGE_BLEND = 28;

export function hasRoadBarrier(track: Track, u: number, branch: number) {
  const structure = roadStructure(track, u, branch);
  return structure === "bridge" || structure === "enclosed";
}

interface RoadEdgeProfile {
  x: number;
  rise: number;
}

interface ForkCrossSection {
  left: THREE.Vector3;
  centre: THREE.Vector3;
  right: THREE.Vector3;
}
export type RoadSurfaceFrame = TrackFrame &
  RoadBounds & {
    branch?: number;
    forkBoundary?: ForkCrossSection;
    edgeLeft: RoadEdgeProfile;
    edgeRight: RoadEdgeProfile;
  };
const forkSections = new WeakMap<Track, Map<number, ForkCrossSection>>();

/** Exact authored fork endpoints share one common-road cross-section. */
export function roadFrame(
  track: Track,
  station: number,
  branch = 0,
): RoadSurfaceFrame {
  const frame = track.frame(station, branch) as RoadSurfaceFrame;
  Object.assign(frame, track.bounds(frame.u * track.length, branch));
  frame.branch = branch;
  frame.edgeLeft = computeEdge(track, frame, -1);
  frame.edgeRight = computeEdge(track, frame, 1);
  const boundary = track.config.split.find((u) => station === u * track.length);
  if (boundary === undefined) return frame;
  const common = track.frame(station, 0);
  let sections = forkSections.get(track);
  if (!sections) {
    sections = new Map();
    forkSections.set(track, sections);
  }
  let section = sections.get(boundary);
  if (!section) {
    section = {
      left: common.p.clone().addScaledVector(common.right, -common.width),
      centre: common.p.clone(),
      right: common.p.clone().addScaledVector(common.right, common.width),
    };
    sections.set(boundary, section);
  }
  Object.assign(frame, common);
  frame.forkBoundary = section;
  if (frame.seam) frame.seam = section.centre.clone();
  return frame;
}

function computeEdge(track: Track, frame: RoadSurfaceFrame, side: number) {
  const inner = frame.branch !== 0 && side === frame.innerSide;
  const branch = frame.branch!;
  if (
    hasRoadBarrier(track, frame.u, branch) ||
    track.gap(frame.u) ||
    monsoonWaterEdge(track, frame.u, side)
  )
    return { x: side < 0 ? frame.clipMin : frame.clipMax, rise: 0 };
  const distanceToTransition =
    Math.min(
      ...track.config.split.map((u) => Math.abs(frame.u - u)),
      ...roadStructureStations(track, branch).map((u) => Math.abs(frame.u - u)),
      ...monsoonWaterEdgeStations(track, side).map((u) =>
        Math.abs(frame.u - u),
      ),
      ...(track.config.jump === null
        ? []
        : [
            Math.abs(frame.u - track.config.jump),
            Math.abs(frame.u - track.config.jump - track.config.gapLength!),
          ]),
    ) * track.length;
  const t = clamp(distanceToTransition / EDGE_BLEND, 0, 1);
  let run = BANK_RUN * t * t * (3 - 2 * t);
  if (inner && frame.connected) run = 0;
  else if (
    inner &&
    frame.u > track.config.split[0] &&
    frame.u < track.config.split[1]
  ) {
    const s = frame.u * track.length;
    const other = track.frame(s, -frame.branch!);
    const axis = track.frame(s, 0).right;
    const gap =
      other.p
        .clone()
        .addScaledVector(other.right, -side * other.width)
        .sub(frame.p)
        .addScaledVector(frame.right, -side * frame.width)
        .dot(axis) * side;
    const height = Math.abs(other.p.y - frame.p.y);
    const independent = THREE.MathUtils.smoothstep(height, 3, 10);
    run = Math.min(run, Math.max(0, gap) * 0.42 + BANK_RUN * independent);
  }
  return {
    x: (side < 0 ? frame.clipMin : frame.clipMax) + side * run,
    rise: (BANK_RISE * run) / BANK_RUN,
  };
}

export function roadEdgeProfile(frame: RoadSurfaceFrame, side: number) {
  return side < 0 ? frame.edgeLeft : frame.edgeRight;
}

export function roadSurfaceEdge(frame: RoadSurfaceFrame, side: number) {
  const { x, rise } = roadEdgeProfile(frame, side);
  return roadPoint(frame, x, rise);
}

export function roadDriveEdges(
  track: Track,
  s: number,
  frame: RoadSurfaceFrame,
) {
  let left = frame.edgeLeft.x;
  let right = frame.edgeRight.x;
  if (frame.connected && frame.branch) {
    const other = roadFrame(track, s, -frame.branch);
    const far = roadSurfaceEdge(other, frame.innerSide)
      .sub(frame.p)
      .dot(frame.right);
    if (frame.innerSide < 0) left = far;
    else right = far;
  }
  return { left, right };
}

export function* roadDeckStrips(
  track: Track,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
) {
  const divisions = track.config.name === "NOCTILUCENT" ? 8 : 1;
  for (let i = 0; i < divisions; i++) {
    const t = i / divisions,
      next = (i + 1) / divisions;
    yield {
      ...roadStrip(
        track,
        a,
        b,
        [
          THREE.MathUtils.lerp(a.clipMin, a.clipMax, t),
          THREE.MathUtils.lerp(a.clipMin, a.clipMax, next),
          THREE.MathUtils.lerp(b.clipMin, b.clipMax, next),
          THREE.MathUtils.lerp(b.clipMin, b.clipMax, t),
        ],
        0,
        [t, next],
        true,
      ),
      bankSide: 0,
    };
  }
  for (const side of [-1, 1]) {
    const edgeA = roadEdgeProfile(a, side),
      edgeB = roadEdgeProfile(b, side);
    if (edgeA.rise === 0 && edgeB.rise === 0) continue;
    const xA = side < 0 ? a.clipMin : a.clipMax;
    const xB = side < 0 ? b.clipMin : b.clipMax;
    const leftA = side < 0 ? edgeA.x : xA;
    const rightA = side < 0 ? xA : edgeA.x;
    const leftB = side < 0 ? edgeB.x : xB;
    const rightB = side < 0 ? xB : edgeB.x;
    const strip = roadStrip(
      track,
      a,
      b,
      [leftA, rightA, rightB, leftB],
      0,
      [0, 1],
      false,
    );
    strip.p[side < 0 ? 0 : 1].addScaledVector(a.up, edgeA.rise);
    strip.p[side < 0 ? 3 : 2].addScaledVector(b.up, edgeB.rise);
    yield { ...strip, bankSide: side };
  }
}

function boundaryFraction(frame: RoadSurfaceFrame, fraction: number) {
  return frame.branch && frame.connected
    ? frame.innerSide === 1
      ? fraction / 2
      : 0.5 + fraction / 2
    : fraction;
}
function boundaryPoint(frame: RoadSurfaceFrame, fraction: number, y: number) {
  const section = frame.forkBoundary!;
  return (
    fraction <= 0.5
      ? section.left.clone().lerp(section.centre, fraction * 2)
      : section.centre.clone().lerp(section.right, fraction * 2 - 1)
  ).addScaledVector(frame.up, y);
}

/** Shared top/concrete strip tessellation; UVs retain the full original width. */
export function roadStrip(
  track: Track,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
  x: readonly number[],
  y: number,
  fractions: readonly [number, number],
  fullDeck: boolean,
) {
  const v0 = (a.u * track.length) / 32;
  const v1 = ((b.u < a.u ? b.u + 1 : b.u) * track.length) / 32;
  const at = (frame: RoadSurfaceFrame, value: number, fraction: number) =>
    fullDeck && frame.forkBoundary
      ? boundaryPoint(frame, boundaryFraction(frame, fraction), y)
      : roadPoint(frame, value, y);
  const [left, right] = fractions;
  const p = [
    at(a, x[0], left),
    at(a, x[1], right),
    at(b, x[2], right),
    at(b, x[3], left),
  ];
  const uv = [
    [x[0] / 32, v0],
    [x[1] / 32, v0],
    [x[2] / 32, v1],
    [x[3] / 32, v1],
  ];
  const ends = [0, 0, 1, 1];
  const splitA = fullDeck && !a.branch && a.forkBoundary;
  const splitB = fullDeck && !b.branch && b.forkBoundary;
  const midpoint = (left + right) / 2;
  let indices = [0, 2, 1, 0, 3, 2];
  if (splitA) {
    p.push(at(a, (x[0] + x[1]) / 2, midpoint));
    uv.push([(x[0] + x[1]) / 64, v0]);
    ends.push(0);
  }
  if (splitB) {
    p.push(at(b, (x[2] + x[3]) / 2, midpoint));
    uv.push([(x[2] + x[3]) / 64, v1]);
    ends.push(1);
  }
  if (splitA && splitB) indices = [0, 5, 4, 0, 3, 5, 4, 2, 1, 4, 5, 2];
  else if (splitA) indices = [0, 2, 4, 4, 2, 1, 0, 3, 2];
  else if (splitB) indices = [0, 2, 1, 0, 4, 2, 0, 3, 4];
  return { p, uv, indices, ends };
}

/** The renderer's exact longitudinal stations, including coplanar fork tips. */
export function roadStations(track: Track): number[] {
  const cfg = track.config;
  const steps = Math.ceil(track.length / 5);
  const anchors = [
    0,
    1,
    ...cfg.split,
    ...roadStructureStations(track),
    ...monsoonWaterEdgeStations(track, 1),
    ...(cfg.ramp ? [cfg.ramp.start] : []),
    ...(cfg.jump === null ? [] : [cfg.jump, cfg.jump + cfg.gapLength!]),
  ].filter((u) => u >= 0 && u <= 1);
  const stations = [
    ...new Set([
      ...Array.from({ length: steps + 1 }, (_, i) => i / steps),
      ...anchors,
    ]),
  ].sort((a, b) => a - b);
  const connectedAt = (u: number) => {
    const f = track.frame(u * track.length, -1);
    return track.bounds(f.u * track.length, -1).connected;
  };
  const transitions: number[] = [];
  for (let i = 0; i < stations.length - 1; i++) {
    let left = stations[i],
      right = stations[i + 1];
    if (left < cfg.split[0] || right > cfg.split[1]) continue;
    const leftConnected = connectedAt(left);
    if (leftConnected === connectedAt(right)) continue;
    while (true) {
      const middle = (left + right) / 2;
      if (middle === left || middle === right) break;
      if (connectedAt(middle) === leftConnected) left = middle;
      else right = middle;
    }
    transitions.push(leftConnected ? left : right);
  }
  // Give the common seam room to join the independent edges without a
  // short, backwards-folded span where the two route tangents disagree.
  return [
    ...new Set([
      ...stations.filter(
        (u) =>
          anchors.includes(u) ||
          transitions.every((t) => Math.abs(u - t) >= 2.5 / track.length),
      ),
      ...transitions,
    ]),
  ].sort((a, b) => a - b);
}

/** The renderer's exact banked edge position, including a shared fork seam. */
export function roadPoint(
  frame: RoadSurfaceFrame,
  x: number,
  y: number,
): THREE.Vector3 {
  if (frame.forkBoundary) {
    const fraction = (x - frame.clipMin) / (frame.clipMax - frame.clipMin);
    return boundaryPoint(frame, boundaryFraction(frame, fraction), y);
  }
  const inner =
    frame.seam &&
    ((frame.innerSide === 1 && x === frame.clipMax) ||
      (frame.innerSide === -1 && x === frame.clipMin));
  return (
    inner
      ? frame.seam!.clone()
      : frame.p.clone().addScaledVector(frame.right, x)
  ).addScaledVector(frame.up, y);
}
