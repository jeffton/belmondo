import type * as THREE from "three";
import {
  roadFrame,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import type { Track } from "./track.ts";

type Triangle = readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3];
type Bounds = readonly [
  lowX: number,
  highX: number,
  lowZ: number,
  highZ: number,
];
interface ReserveFace {
  points: Triangle;
  bounds: Bounds;
  u: number;
  branch: number;
  low: number;
}

const CELL = 48;
const bin = (value: number) => Math.floor(value / CELL);

function bounds([a, b, c]: Triangle): Bounds {
  return [
    Math.min(a.x, b.x, c.x),
    Math.max(a.x, b.x, c.x),
    Math.min(a.z, b.z, c.z),
    Math.max(a.z, b.z, c.z),
  ];
}

function trianglesMeet(a: Triangle, b: Triangle) {
  for (const polygon of [a, b])
    for (let i = 0; i < 3; i++) {
      const p = polygon[i],
        q = polygon[(i + 1) % 3];
      const x = q.z - p.z,
        z = p.x - q.x;
      const project = (r: THREE.Vector3) => r.x * x + r.z * z;
      const pa = a.map(project),
        pb = b.map(project);
      if (
        Math.max(...pa) < Math.min(...pb) ||
        Math.max(...pb) < Math.min(...pa)
      )
        return false;
    }
  return true;
}

/** Protect the swept outline of a lower rendered roadway, including both drivable banks. */
export function roadFormationReserve(track: Track, stations: number[]) {
  const buckets = new Map<string, ReserveFace[]>();
  const [splitStart, splitEnd] = track.config.split;
  for (let i = 0; i + 1 < stations.length; i++) {
    const start = stations[i],
      end = stations[i + 1],
      u = (start + end) / 2;
    if (track.gap(u)) continue;
    for (const branch of u > splitStart && u < splitEnd ? [-1, 1] : [0]) {
      const a = roadFrame(track, start * track.length, branch);
      const b = roadFrame(
        track,
        end * track.length - (end === track.config.jump ? 1e-6 : 0),
        branch,
      );
      const p = roadSurfaceEdge(a, -1),
        q = roadSurfaceEdge(a, 1);
      const r = roadSurfaceEdge(b, 1),
        s = roadSurfaceEdge(b, -1);
      for (const points of [
        [p, q, r],
        [p, r, s],
      ] as const) {
        const face: ReserveFace = {
          points,
          bounds: bounds(points),
          u,
          branch,
          low: Math.min(...points.map((point) => point.y)),
        };
        const [x0, x1, z0, z1] = face.bounds;
        for (let x = bin(x0); x <= bin(x1); x++)
          for (let z = bin(z0); z <= bin(z1); z++) {
            const key = `${x}:${z}`;
            let entries = buckets.get(key);
            if (!entries) buckets.set(key, (entries = []));
            entries.push(face);
          }
      }
    }
  }
  return (points: Triangle, frame: RoadSurfaceFrame) => {
    const [x0, x1, z0, z1] = bounds(points);
    const high = Math.max(...points.map((p) => p.y));
    for (let x = bin(x0); x <= bin(x1); x++)
      for (let z = bin(z0); z <= bin(z1); z++) {
        for (const face of buckets.get(`${x}:${z}`) ?? []) {
          if (face.low + 10 >= high) continue;
          const apart = Math.abs(face.u - frame.u);
          if (
            face.branch === frame.branch &&
            Math.min(apart, 1 - apart) * track.length < 50
          )
            continue;
          const [a, b, c, d] = face.bounds;
          if (b < x0 || a > x1 || d < z0 || c > z1) continue;
          if (trianglesMeet(points, face.points)) return true;
        }
      }
    return false;
  };
}
