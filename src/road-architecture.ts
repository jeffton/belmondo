import type * as THREE from "three";
import type { Track } from "./track.ts";
import {
  roadPoint,
  roadShoulderToe,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import { roadStructure } from "./road-ground-profile.ts";
import { railPoint } from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import { tunnelSegment, type TunnelLight } from "./tunnel-architecture.ts";

export interface RoadArchitectureFace {
  p: THREE.Vector3[];
  color: THREE.ColorRepresentation;
  kind: "structure" | "concrete" | "edge" | "light" | "tunnel" | "glass";
  uv?: number[][];
  indices?: number[];
  light?: TunnelLight;
}

const BRIDGE_CONCRETE: Record<string, number> = {
  "PALM BREAKER": 0xb9b0a0,
  "KAISEKI COAST": 0xb9b0a0,
  "VESPER CIRCUIT": 0x677687,
  "SOLAR ARRAY": 0xb6ac95,
  NOCTILUCENT: 0x728398,
  WHITEOUT: 0x9cabb1,
  MONSOON: 0x929f9a,
  FAULTLINE: 0xb9ae95,
  CINDERLINE: 0x817066,
};
const BORE_PLINTH_OUTSET = 9;
const DECK_THICKNESS = 2;
const clip = (frame: RoadSurfaceFrame, side: number) =>
  side < 0 ? frame.clipMin : frame.clipMax;

export function bridgeEndProfile(frame: RoadSurfaceFrame) {
  const toe = (side: number) =>
    roadPoint(frame, roadShoulderToe(frame, side), 0);
  return [
    roadSurfaceEdge(frame, -1),
    toe(-1),
    toe(1),
    roadSurfaceEdge(frame, 1),
  ] as const;
}

function underside(frame: RoadSurfaceFrame, p: THREE.Vector3) {
  const height = p.clone().sub(frame.p).dot(frame.up);
  return p.clone().addScaledVector(frame.up, -DECK_THICKNESS - height);
}

function endCap(
  frame: RoadSurfaceFrame,
  color: number,
): RoadArchitectureFace[] {
  const top = bridgeEndProfile(frame);
  return top.slice(1).flatMap((b, i) => {
    const a = top[i];
    return a.distanceToSquared(b) > 0
      ? [
          {
            p: [a, b, underside(frame, b), underside(frame, a)],
            color,
            kind: "structure",
          },
        ]
      : [];
  });
}

function bridgeShell(
  track: Track,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
  u: number,
  branch: number,
): RoadArchitectureFace[] {
  const color = BRIDGE_CONCRETE[track.config.name];
  const [al, ar, bl, br] = [
    roadSurfaceEdge(a, -1),
    roadSurfaceEdge(a, 1),
    roadSurfaceEdge(b, -1),
    roadSurfaceEdge(b, 1),
  ];
  const [la, ra, lb, rb] = [
    underside(a, al),
    underside(a, ar),
    underside(b, bl),
    underside(b, br),
  ];
  const faces: RoadArchitectureFace[] = [
    { p: [la, ra, rb, lb], color: 0x7a8589, kind: "structure" },
  ];
  const pairedDeck =
    branch &&
    a.connected &&
    b.connected &&
    roadStructure(track, u, -branch) === "bridge";
  for (const [side, p] of [
    [-1, [al, bl, lb, la]],
    [1, [ar, br, rb, ra]],
  ] as const) {
    if (pairedDeck && a.innerSide === side) continue;
    faces.push({ p: [...p], color, kind: "structure" });
  }
  const epsilon = 0.001 / track.length;
  if (roadStructure(track, a.u - epsilon, branch) !== "bridge")
    faces.push(...endCap(a, color));
  if (roadStructure(track, b.u + epsilon, branch) !== "bridge")
    faces.push(...endCap(b, color));
  return faces;
}

function borePlinth(
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
): RoadArchitectureFace[] {
  return [-1, 1].map((side) => {
    const out = (f: RoadSurfaceFrame) =>
      railPoint(
        f,
        clip(f, side),
        side,
        RAIL_PROFILE.height,
        BORE_PLINTH_OUTSET - RAIL_PROFILE.topOutset,
      );
    return {
      p: [roadSurfaceEdge(a, side), roadSurfaceEdge(b, side), out(b), out(a)],
      color: 0x758077,
      kind: "concrete",
    };
  });
}

export function roadArchitectureSpan(
  track: Track,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
  u: number,
  branch: number,
): RoadArchitectureFace[] {
  const structure = roadStructure(track, u, branch);
  if (structure === "bridge") return bridgeShell(track, a, b, u, branch);
  if (structure !== "enclosed") return [];
  return track.isTunnel(u * track.length, branch)
    ? tunnelSegment(a, b, track)
    : borePlinth(a, b);
}
