import type * as THREE from "three";
import type { Track } from "./track.ts";
import {
  hasRoadBarrier,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import { roadStructure } from "./road-ground-profile.ts";
import {
  railBackDepth,
  railHeight,
  railPoint,
  RAIL_BACK_DEPTH,
} from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import { tunnelReach, tunnelSegment } from "./tunnel-architecture.ts";

export interface RoadArchitectureFace {
  p: THREE.Vector3[];
  color: THREE.ColorRepresentation;
  kind: "structure" | "concrete" | "edge" | "light" | "tunnel";
  uv?: number[][];
  indices?: number[];
}

const BRIDGE_CONCRETE: Record<string, number> = {
  "PALM BREAKER": 0xb9b0a0,
  "KAISEKI COAST": 0xb9b0a0,
  "VESPER CIRCUIT": 0x677687,
  "SOLAR ARRAY": 0xb6ac95,
  NOCTILUCENT: 0x728398,
  WHITEOUT: 0x9cabb1,
  MONSOON: 0x929f9a,
  CINDERLINE: 0x817066,
};
const BORE_PLINTH_OUTSET = 9;
const DECK_THICKNESS = 2;

function deckBottom(frame: RoadSurfaceFrame, side: number) {
  return roadSurfaceEdge(frame, side).addScaledVector(
    frame.up,
    -DECK_THICKNESS,
  );
}

function sideShell(
  faces: RoadArchitectureFace[],
  track: Track,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
  bore: boolean,
  openStart: boolean,
  openEnd: boolean,
) {
  const color = bore ? 0x758077 : BRIDGE_CONCRETE[track.config.name];
  const kind = bore ? "concrete" : "structure";
  const { height, topOutset } = RAIL_PROFILE;
  for (const side of [-1, 1]) {
    if (railHeight(a, side) + railHeight(b, side) === 0) continue;
    const face = (...p: THREE.Vector3[]) => faces.push({ p, color, kind });
    const point = (f: RoadSurfaceFrame, y: number, depth = 0) =>
      railPoint(f, side < 0 ? f.clipMin : f.clipMax, side, y, depth);
    const depth = (f: RoadSurfaceFrame) =>
      bore ? BORE_PLINTH_OUTSET - topOutset : railBackDepth(track, f, side);
    const highA = point(a, height),
      highB = point(b, height);
    const capA = point(a, height, depth(a)),
      capB = point(b, height, depth(b));
    const lowA = point(a, 0),
      lowB = point(b, 0);
    face(lowA, lowB, highB, highA);
    face(highA, highB, capB, capA);
    if (bore) continue;
    const bottomA = deckBottom(a, side),
      bottomB = deckBottom(b, side);
    face(capA, capB, bottomB, bottomA);
    if (openStart) face(lowA, highA, capA, bottomA);
    if (openEnd) face(lowB, bottomB, capB, highB);
  }
}

export function roadArchitectureReach(track: Track, u: number, branch: number) {
  if (!hasRoadBarrier(track, u, branch)) return 0;
  if (track.isTunnel(u * track.length, branch)) return tunnelReach(track);
  const outset =
    roadStructure(track, u, branch) === "bridge"
      ? RAIL_PROFILE.topOutset + RAIL_BACK_DEPTH
      : BORE_PLINTH_OUTSET;
  return Math.hypot(RAIL_PROFILE.height, outset);
}

export function roadArchitectureSpan(
  track: Track,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
  u: number,
  branch: number,
): RoadArchitectureFace[] {
  if (!hasRoadBarrier(track, u, branch)) return [];
  if (track.isTunnel(u * track.length, branch))
    return tunnelSegment(a, b, track);
  const faces: RoadArchitectureFace[] = [];
  const bore = roadStructure(track, u, branch) === "enclosed";
  const apron = 0.001 / track.length;
  const openStart =
    !bore && roadStructure(track, a.u - apron, branch) !== "bridge";
  const openEnd =
    !bore && roadStructure(track, b.u + apron, branch) !== "bridge";
  if (!bore) {
    const face = (...p: THREE.Vector3[]) =>
      faces.push({ p, kind: "structure", color: 0x7a8589 });
    const al = deckBottom(a, -1),
      ar = deckBottom(a, 1);
    const bl = deckBottom(b, -1),
      br = deckBottom(b, 1);
    face(al, ar, br, bl);
    if (openStart) face(al, roadSurfaceEdge(a, -1), roadSurfaceEdge(a, 1), ar);
    if (openEnd) face(bl, br, roadSurfaceEdge(b, 1), roadSurfaceEdge(b, -1));
  }
  sideShell(faces, track, a, b, bore, openStart, openEnd);
  return faces;
}
