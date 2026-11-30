import * as THREE from "three";
import {
  hasRailImpactBlock,
  railBackDepth,
  railPoint,
  RAIL_IMPACT_DEPTH,
} from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import {
  roadFrame,
  roadPoint,
  roadStrip,
  type RoadSurfaceFrame,
} from "./simulation-road-cross-section.ts";
import type { RoadSurface } from "./road-surface.ts";
import type { RaceTerrain } from "./race.ts";
import { clamp, type Track } from "./track.ts";
import {
  tunnelReach,
  tunnelSegment,
} from "./simulation-tunnel-architecture.ts";

const CELL = 32;
const railReach = Math.hypot(
  RAIL_PROFILE.height,
  RAIL_PROFILE.topOutset + RAIL_IMPACT_DEPTH,
);
const QUAD_INDICES = [0, 2, 1, 0, 3, 2];
type Face = { p: THREE.Vector3[]; indices?: number[] };

type Span = {
  from: number;
  to: number;
  branch: number;
  index: number;
  tunnel: boolean;
  bounds: THREE.Box3;
  faces?: Face[];
};

function wallFaces(track: Track, span: Span) {
  const a = roadFrame(track, span.from, span.branch);
  const b = roadFrame(track, span.to, span.branch);
  const underside = roadStrip(
    track,
    a,
    b,
    [
      clamp(-a.width, a.clipMin, a.clipMax),
      clamp(a.width, a.clipMin, a.clipMax),
      clamp(b.width, b.clipMin, b.clipMax),
      clamp(-b.width, b.clipMin, b.clipMax),
    ],
    -2,
    [0, 1],
    true,
  );
  const faces: Face[] = [underside];
  for (const side of [-1, 1]) {
    if (a.connected && b.connected && side === a.innerSide) continue;
    const edgeA = clamp(a.width * side, a.clipMin, a.clipMax);
    const edgeB = clamp(b.width * side, b.clipMin, b.clipMax);
    const dA = railBackDepth(track, a, side);
    const dB = railBackDepth(track, b, side);
    const { height } = RAIL_PROFILE;
    const baseA = railPoint(a, edgeA, side, 0);
    const baseB = railPoint(b, edgeB, side, 0);
    const topA = railPoint(a, edgeA, side, height);
    const topB = railPoint(b, edgeB, side, height);
    const rearA = railPoint(a, edgeA, side, height, dA);
    const rearB = railPoint(b, edgeB, side, height, dB);
    faces.push(
      { p: [baseA, baseB, topB, topA] },
      { p: [topA, topB, rearB, rearA] },
      {
        p: [
          railPoint(a, edgeA, side, 0, dA),
          railPoint(b, edgeB, side, 0, dB),
          rearB,
          rearA,
        ],
      },
      { p: [roadPoint(a, edgeA, -2), roadPoint(b, edgeB, -2), baseB, baseA] },
    );
    if (!hasRailImpactBlock(span.index, span.branch, side, a.innerSide))
      continue;
    const block = (f: RoadSurfaceFrame, edge: number, y: number) =>
      railPoint(f, edge, side, y, RAIL_IMPACT_DEPTH);
    const blockA = block(a, edgeA, height);
    const blockB = block(b, edgeB, height);
    const lowA = block(a, edgeA, -2);
    const lowB = block(b, edgeB, -2);
    faces.push(
      { p: [lowA, lowB, blockB, blockA] },
      { p: [rearA, rearB, blockB, blockA] },
      { p: [railPoint(a, edgeA, side, -2, dA), rearA, blockA, lowA] },
      { p: [railPoint(b, edgeB, side, -2, dB), rearB, blockB, lowB] },
    );
  }
  if (span.tunnel) faces.push(...tunnelSegment(a, b, track));
  return faces;
}

export class MissileObstacles {
  private cells = new Map<number, Map<number, Span[]>>();

  constructor(track: Track) {
    this.track = track;
  }

  private readonly track: Track;

  addSpan(
    a: RoadSurfaceFrame,
    b: RoadSurfaceFrame,
    from: number,
    to: number,
    branch: number,
    index: number,
  ) {
    const tunnel = Boolean(this.track.isTunnel?.(from, branch));
    const bounds = new THREE.Box3();
    for (const frame of [a, b]) {
      bounds.expandByPoint(roadPoint(frame, -frame.width, 0));
      bounds.expandByPoint(roadPoint(frame, frame.width, 0));
    }
    bounds.expandByScalar(tunnel ? tunnelReach(this.track) : railReach);
    const span: Span = { from, to, branch, index, tunnel, bounds };
    for (let x = cell(bounds.min.x); x <= cell(bounds.max.x); x++) {
      let column = this.cells.get(x);
      if (!column) this.cells.set(x, (column = new Map()));
      for (let z = cell(bounds.min.z); z <= cell(bounds.max.z); z++) {
        let spans = column.get(z);
        if (!spans) column.set(z, (spans = []));
        spans.push(span);
      }
    }
  }

  firstImpact(
    surface: RoadSurface,
    terrain: RaceTerrain | null,
    from: THREE.Vector3,
    to: THREE.Vector3,
  ): number {
    let best = terrain?.sweepSurface(from, to, 0)?.fraction ?? Infinity;
    if (best === 0) return best;
    const ray = new THREE.Ray(from, to.clone().sub(from));
    const length = ray.direction.length();
    if (!length) return best;
    ray.direction.divideScalar(length);
    const hit = new THREE.Vector3();
    const check = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      if (!ray.intersectTriangle(a, b, c, false, hit)) return;
      const fraction = from.distanceTo(hit) / length;
      if (fraction <= 1 && fraction < best) best = fraction;
    };
    const bounds = new THREE.Box3().setFromPoints([from, to]);
    const { min, max } = bounds;
    surface.forEachTriangle(min.x, max.x, min.z, max.z, ({ a, b, c }) => {
      if (min.y > Math.max(a.y, b.y, c.y) || max.y < Math.min(a.y, b.y, c.y))
        return;
      check(a as THREE.Vector3, b as THREE.Vector3, c as THREE.Vector3);
    });
    const visited = new Set<Span>();
    for (let x = cell(min.x); x <= cell(max.x); x++) {
      const column = this.cells.get(x);
      if (!column) continue;
      for (let z = cell(min.z); z <= cell(max.z); z++) {
        const spans = column.get(z);
        if (!spans) continue;
        for (const span of spans) {
          if (visited.has(span)) continue;
          visited.add(span);
          if (
            !bounds.intersectsBox(span.bounds) ||
            !ray.intersectsBox(span.bounds)
          )
            continue;
          for (const { p, indices = QUAD_INDICES } of (span.faces ??= wallFaces(
            this.track,
            span,
          )))
            for (let i = 0; i < indices.length; i += 3)
              check(p[indices[i]], p[indices[i + 1]], p[indices[i + 2]]);
        }
      }
    }
    return best;
  }
}

function cell(value: number) {
  return Math.floor(value / CELL);
}
