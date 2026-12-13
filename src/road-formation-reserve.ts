import type * as THREE from "three";
import {
  roadDeckStrips,
  roadFrame,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import { roadStructure } from "./road-ground-profile.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import {
  roadFrame as legacyFrame,
  roadStations as legacyStations,
  roadStrip as legacyStrip,
} from "./simulation-road-cross-section.ts";
import type { Track } from "./track.ts";

export type FormationTriangle = readonly [
  THREE.Vector3,
  THREE.Vector3,
  THREE.Vector3,
];
type Bounds = readonly [
  lowX: number,
  highX: number,
  lowZ: number,
  highZ: number,
  lowY: number,
  highY: number,
];
type Plane = (p: THREE.Vector3) => number;
interface ReserveFace {
  bounds: Bounds;
  planes: Plane[];
  floor: number;
  ceiling: number;
  soffit: Plane[];
  saddle: Plane[];
  legacy: boolean;
  apronOnly: boolean;
  lastClip: number;
  u: number;
  branch: number;
}

const CELL = 48;
const bin = (value: number) => Math.floor(value / CELL);
const DECK_UNDER = 3.8;
const BANK_UNDER = 0.025;
const FASCIA_UNDER = -0.045;
const LEGACY_UNDER = -0.12;
const HEADROOM = 26;

function bounds([a, b, c]: FormationTriangle): Bounds {
  return [
    Math.min(a.x, b.x, c.x),
    Math.max(a.x, b.x, c.x),
    Math.min(a.z, b.z, c.z),
    Math.max(a.z, b.z, c.z),
    Math.min(a.y, b.y, c.y),
    Math.max(a.y, b.y, c.y),
  ];
}

function clearancePlanes(
  points: FormationTriangle,
  floor: number,
  ceiling: number,
) {
  const [a, b, c] = points;
  const n = b.clone().sub(a).cross(c.clone().sub(a));
  if (Math.abs(n.y) < 1e-8) return [];
  const winding = Math.sign(n.y);
  const planes = points.map((p, i) => {
    const next = points[(i + 1) % points.length];
    const dx = next.x - p.x;
    const dz = next.z - p.z;
    const scale = winding / Math.hypot(dx, dz);
    return (v: THREE.Vector3) => (dz * (v.x - p.x) - dx * (v.z - p.z)) * scale;
  });
  const height = (p: THREE.Vector3) =>
    p.y - a.y + ((p.x - a.x) * n.x + (p.z - a.z) * n.z) / n.y;
  planes.push((p) => height(p) + floor);
  if (Number.isFinite(ceiling)) planes.push((p) => ceiling - height(p));
  return planes;
}

function splitAt(polygon: readonly THREE.Vector3[], distance: Plane) {
  const inside: THREE.Vector3[] = [],
    outside: THREE.Vector3[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length];
    const da = distance(a),
      db = distance(b);
    (da >= 0 ? inside : outside).push(a);
    if (da >= 0 !== db >= 0) {
      const q = a.clone().lerp(b, da / (da - db));
      inside.push(q);
      outside.push(q);
    }
  }
  return { inside, outside };
}

function hasArea(points: readonly THREE.Vector3[]) {
  if (points.length < 3) return false;
  const a = points[0];
  for (let i = 2; i < points.length; i++) {
    const b = points[i - 1],
      c = points[i];
    const x = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
    const y = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    const z = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    if (x * x + y * y + z * z > 1e-12) return true;
  }
  return false;
}

function subtract(
  polygon: readonly THREE.Vector3[],
  planes: Plane[],
  seat = false,
) {
  // The first failing half-space owns each surviving piece. Keep an untouched
  // face verbatim if the final intersection was empty or only touched an edge.
  // Most nearby polygons lie wholly outside one plane. Avoid allocating
  // fragments in that common case.
  for (const plane of planes) {
    let outside = true;
    for (const point of polygon)
      if (!(plane(point) < 0)) {
        outside = false;
        break;
      }
    if (outside) return null;
  }
  let remainder = polygon;
  const surviving: THREE.Vector3[][] = [];
  for (const plane of planes) {
    const { inside, outside } = splitAt(remainder, plane);
    if (!hasArea(inside)) return null;
    if (hasArea(outside)) surviving.push(outside);
    remainder = inside;
  }
  if (seat) {
    const floor = planes[3];
    surviving.push(
      remainder.map((p) => p.clone().setY(p.y - floor(p) - 0.035)),
    );
  }
  return surviving;
}

/** Clip only the occupied airspace above actual top faces, not the full vertical projection of another level. */
export function roadFormationReserve(track: Track, stations: number[]) {
  const buckets = new Map<string, ReserveFace[]>();
  const bridgeHeadroom = track.config.name === "WHITEOUT" ? HEADROOM : 16;
  // The banked, 44.5 m quarry vault needs a taller vertical cut through the upper bench.
  const boreHeadroom = track.config.name === "FAULTLINE" ? 46 : HEADROOM;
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
      for (const strip of roadDeckStrips(track, a, b)) {
        for (let i = 0; i < strip.indices.length; i += 3) {
          const points = [
            strip.p[strip.indices[i]],
            strip.p[strip.indices[i + 1]],
            strip.p[strip.indices[i + 2]],
          ] as const;
          reserve(points, u, branch, strip.bankSide ? BANK_UNDER : DECK_UNDER);
        }
      }
    }
  }
  // The old flat gameplay envelope still reaches beneath the inner part
  // of the visual plane. Soil and abutment trim must clear that space too.
  const legacy = legacyStations(track);
  for (let i = 0; i + 1 < legacy.length; i++) {
    const start = legacy[i],
      end = legacy[i + 1],
      u = (start + end) / 2;
    for (const branch of u > splitStart && u < splitEnd ? [-1, 1] : [0]) {
      const a = legacyFrame(track, start * track.length, branch);
      const b = legacyFrame(
        track,
        end * track.length - (end === track.config.jump ? 1e-6 : 0),
        branch,
      );
      for (const outset of [
        RAIL_PROFILE.topOutset / 2,
        RAIL_PROFILE.topOutset,
      ]) {
        const strip = legacyStrip(
          track,
          a,
          b,
          [
            a.clipMin - outset,
            a.clipMax + outset,
            b.clipMax + outset,
            b.clipMin - outset,
          ],
          0,
          [0, 1],
          true,
        );
        for (let j = 0; j < strip.indices.length; j += 3)
          reserve(
            [
              strip.p[strip.indices[j]],
              strip.p[strip.indices[j + 1]],
              strip.p[strip.indices[j + 2]],
            ],
            u,
            branch,
            DECK_UNDER,
            true,
            outset === RAIL_PROFILE.topOutset,
          );
      }
    }
  }

  function reserve(
    points: FormationTriangle,
    u: number,
    branch: number,
    floor: number,
    legacy = false,
    apronOnly = false,
  ) {
    // A bore can have actual occupied land above its protected airspace.
    // Extending a grade over an open route would instead create a fake roof.
    const ceiling =
      roadStructure(track, u, branch) === "enclosed" ? boreHeadroom : Infinity;
    const planes = clearancePlanes(points, floor, ceiling);
    if (!planes.length) return;
    const face = {
      bounds: bounds(points),
      planes,
      floor,
      ceiling,
      soffit: clearancePlanes(
        points,
        legacy ? LEGACY_UNDER : FASCIA_UNDER,
        Math.min(ceiling, bridgeHeadroom),
      ),
      saddle: legacy ? clearancePlanes(points, LEGACY_UNDER, ceiling) : planes,
      legacy,
      apronOnly,
      lastClip: 0,
      u,
      branch,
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

  let clipRun = 0;
  function clip(points: FormationTriangle, structure = false, median = false) {
    const [x0, x1, z0, z1, y0, y1] = bounds(points);
    const run = ++clipRun;
    let polygons: (readonly THREE.Vector3[])[] = [points];
    for (let x = bin(x0); x <= bin(x1); x++)
      for (let z = bin(z0); z <= bin(z1); z++) {
        const entries = buckets.get(`${x}:${z}`);
        if (!entries) continue;
        for (const face of entries) {
          if (face.lastClip === run) continue;
          face.lastClip = run;
          const [a, b, c, d, low, high] = face.bounds;
          if (
            (face.apronOnly && !structure) ||
            b < x0 ||
            a > x1 ||
            d < z0 ||
            c > z1 ||
            low -
              (structure || median
                ? face.legacy
                  ? LEGACY_UNDER
                  : structure
                    ? FASCIA_UNDER
                    : face.floor
                : face.floor) >
              y1 ||
            high + (structure ? bridgeHeadroom : face.ceiling) < y0
          )
            continue;
          const planes = structure
            ? face.soffit
            : median
              ? face.saddle
              : face.planes;
          let updated: typeof polygons | undefined;
          for (let i = 0; i < polygons.length; i++) {
            const polygon = polygons[i];
            const fragments = subtract(polygon, planes, median && face.legacy);
            if (fragments)
              (updated ??= polygons.slice(0, i)).push(...fragments);
            else updated?.push(polygon);
          }
          if (updated) polygons = updated;
          if (!polygons.length) return polygons;
        }
      }
    return polygons;
  }

  function reach(
    crown: THREE.Vector3,
    normal: THREE.Vector3,
    width: number,
    frame: RoadSurfaceFrame,
  ) {
    const end = crown.clone().addScaledVector(normal, width);
    const lowX = Math.min(crown.x, end.x),
      highX = Math.max(crown.x, end.x);
    const lowZ = Math.min(crown.z, end.z),
      highZ = Math.max(crown.z, end.z);
    let limit = width;
    let retained = false;
    for (let x = bin(lowX); x <= bin(highX); x++)
      for (let z = bin(lowZ); z <= bin(highZ); z++)
        for (const face of buckets.get(`${x}:${z}`) ?? []) {
          const [a, b, c, d, , high] = face.bounds;
          if (
            face.legacy ||
            Number.isFinite(face.ceiling) ||
            high > crown.y + 6 ||
            b < lowX ||
            a > highX ||
            d < lowZ ||
            c > highZ
          )
            continue;
          const apart = Math.abs(face.u - frame.u);
          if (
            face.branch === frame.branch &&
            Math.min(apart, 1 - apart) * track.length < 50
          )
            continue;
          let entry = 0,
            exit = 1;
          for (let i = 0; i < 3; i++) {
            const da = face.planes[i](crown),
              db = face.planes[i](end);
            if (da < 0 && db < 0) {
              entry = Infinity;
              break;
            }
            if (da < 0) entry = Math.max(entry, da / (da - db));
            else if (db < 0) exit = Math.min(exit, da / (da - db));
          }
          if (entry <= exit) {
            const overlap = width * entry;
            if (overlap < 0.25 && crown.y - high > bridgeHeadroom + 1)
              retained = true;
            limit = Math.min(limit, overlap);
          }
        }
    return { width: limit, retained };
  }

  return { clip, reach };
}

/** Constrain offset rows to the inner bend's radius; the pavement crown is fixed. */
export function daylightReach(
  track: Track,
  frame: RoadSurfaceFrame,
  side: number,
  width: number,
  crown: THREE.Vector3,
) {
  const inward = track.curvature(frame.u * track.length, frame.branch) * side;
  if (inward <= 0) return width;
  const across = Math.abs(crown.clone().sub(frame.p).dot(frame.right));
  return Math.min(width, Math.max(Math.min(width, 2), 0.88 / inward - across));
}
