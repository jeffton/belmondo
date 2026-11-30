import * as THREE from "three";
import {
  tunnelShoulderRoom,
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

import { railHeight } from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";

export const BANK_RUN = 7;
const BANK_RISE = 3.5;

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
  const clip = side < 0 ? frame.clipMin : frame.clipMax;
  const height = railHeight(frame, side);
  if (height === 0) return { x: clip, rise: 0 };
  const toeRun = (height * RAIL_PROFILE.topOutset) / RAIL_PROFILE.height;
  const full = BANK_RUN - RAIL_PROFILE.topOutset;
  let shoulder = full * tunnelShoulderRoom(track, frame.u, frame.branch ?? 0);
  if (shoulder && frame.branch && side === frame.innerSide) {
    const s = frame.u * track.length;
    const other = Object.assign(
      track.frame(s, -frame.branch),
      track.bounds(s, -frame.branch),
    );
    const otherClip = side > 0 ? other.clipMin : other.clipMax;
    const otherHeight = railHeight(other, -side);
    const otherTop = other.p
      .clone()
      .addScaledVector(
        other.right,
        otherClip -
          (side * otherHeight * RAIL_PROFILE.topOutset) / RAIL_PROFILE.height,
      )
      .addScaledVector(other.up, otherHeight);
    const top = frame.p
      .clone()
      .addScaledVector(frame.right, clip + side * toeRun)
      .addScaledVector(frame.up, height);
    const across = otherTop.sub(top);
    const space = Math.max(0, side * across.dot(track.frame(s, 0).right));
    const independent = THREE.MathUtils.smoothstep(
      Math.abs(frame.p.y - other.p.y),
      3,
      10,
    );
    shoulder = Math.min(shoulder, space * 0.42 + full * independent);
  }
  return {
    x: clip + side * (toeRun + shoulder),
    rise: height + ((BANK_RISE - RAIL_PROFILE.height) * shoulder) / full,
  };
}

export function roadEdgeProfile(frame: RoadSurfaceFrame, side: number) {
  return side < 0 ? frame.edgeLeft : frame.edgeRight;
}

function edgePoint(
  frame: RoadSurfaceFrame,
  side: number,
  x: number,
  rise: number,
) {
  const clip = side < 0 ? frame.clipMin : frame.clipMax;
  return roadPoint(frame, clip, 0)
    .addScaledVector(frame.right, x - clip)
    .addScaledVector(frame.up, rise);
}

export function roadSurfaceEdge(frame: RoadSurfaceFrame, side: number) {
  const { x, rise } = roadEdgeProfile(frame, side);
  return edgePoint(frame, side, x, rise);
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
      normalPlane: 0,
    };
  }
  for (const side of [-1, 1]) {
    const stages = (frame: RoadSurfaceFrame) => {
      const clip = side < 0 ? frame.clipMin : frame.clipMax;
      const height = railHeight(frame, side);
      const levels = [0, 0.38, RAIL_PROFILE.height - 0.25, RAIL_PROFILE.height];
      return [
        ...levels.map((level) => {
          const rise = Math.min(level, height);
          return {
            x:
              clip +
              (side * rise * RAIL_PROFILE.topOutset) / RAIL_PROFILE.height,
            rise,
          };
        }),
        roadEdgeProfile(frame, side),
      ];
    };
    const rows = [stages(a), stages(b)];
    for (let tier = 0; tier < 4; tier++) {
      if (rows.every((r) => r[tier].x === r[tier + 1].x)) continue;
      const left = side < 0 ? tier + 1 : tier,
        right = side < 0 ? tier : tier + 1;
      const coords = [
        rows[0][left],
        rows[0][right],
        rows[1][right],
        rows[1][left],
      ];
      const ends = [0, 0, 1, 1];
      const p = coords.map(({ x, rise }, i) =>
        edgePoint(ends[i] ? b : a, side, x, rise),
      );
      const uv = coords.map(({ x }, i) => [
        x / 32,
        ((ends[i] ? (b.u < a.u ? b.u + 1 : b.u) : a.u) * track.length) / 32,
      ]);
      yield {
        p,
        uv,
        ends,
        indices: side < 0 && tier < 3 ? [0, 3, 1, 1, 3, 2] : [0, 2, 1, 0, 3, 2],
        bankSide: side,
        normalPlane: side * (tier === 3 ? 2 : 1),
      };
    }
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
