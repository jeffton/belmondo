import * as THREE from "three";
import {
  roadArchitectureReach,
  roadArchitectureSpan,
} from "./road-architecture.ts";
import {
  roadFrame,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import type { RoadSurface } from "./road-surface.ts";
import type { RaceTerrain } from "./race.ts";
import type { Track } from "./track.ts";

const CELL = 32;
const QUAD_INDICES = [0, 2, 1, 0, 3, 2];
type Face = { p: THREE.Vector3[]; indices?: number[] };

type Span = {
  from: number;
  to: number;
  branch: number;
  u: number;
  bounds: THREE.Box3;
  faces?: Face[];
};

function wallFaces(track: Track, span: Span) {
  const a = roadFrame(track, span.from, span.branch);
  const b = roadFrame(track, span.to, span.branch);
  return roadArchitectureSpan(track, a, b, span.u, span.branch);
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
  ) {
    const u = (from + to) / (2 * this.track.length);
    const reach = roadArchitectureReach(this.track, u, branch);
    if (reach === 0) return;
    const bounds = new THREE.Box3();
    for (const frame of [a, b]) {
      bounds.expandByPoint(roadSurfaceEdge(frame, -1));
      bounds.expandByPoint(roadSurfaceEdge(frame, 1));
    }
    bounds.expandByScalar(reach);
    const span: Span = { from, to, branch, u, bounds };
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
