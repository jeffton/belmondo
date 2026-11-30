import * as THREE from "three";
import {
  roadFrame,
  roadStations,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import { monsoonWaterEdge, roadStructure } from "./road-ground-profile.ts";
import { roadFormationReserve } from "./road-formation-reserve.ts";
import type { Track, TrackFrame } from "./track.ts";

type Height = (x: number, z: number) => number;
type GroundColor = (
  x: number,
  y: number,
  z: number,
  color: THREE.Color,
) => void;
interface EarthChunk {
  positions: number[];
  indices: number[];
}

const WIDTH = 40;
const RESERVE_CELL = 72;

function lowerRoadReserve(track: Track, stations: number[]) {
  const bins = new Map<string, (TrackFrame & { branch: number })[]>();
  for (const u of stations) {
    if (track.gap(u)) continue;
    const [start, end] = track.config.split;
    for (const branch of u > start && u < end ? [-1, 1] : [0]) {
      const frame = track.frame(u * track.length, branch);
      const key = `${Math.floor(frame.p.x / RESERVE_CELL)}:${Math.floor(frame.p.z / RESERVE_CELL)}`;
      let bin = bins.get(key);
      if (!bin) bins.set(key, (bin = []));
      bin.push({ ...frame, branch });
    }
  }
  return (
    crest: THREE.Vector3,
    normal: THREE.Vector3,
    frame: RoadSurfaceFrame,
  ) => {
    const reach = WIDTH + 38;
    let width = WIDTH;
    for (
      let x = Math.floor((crest.x - reach) / RESERVE_CELL);
      x <= Math.floor((crest.x + reach) / RESERVE_CELL);
      x++
    )
      for (
        let z = Math.floor((crest.z - reach) / RESERVE_CELL);
        z <= Math.floor((crest.z + reach) / RESERVE_CELL);
        z++
      )
        for (const lower of bins.get(`${x}:${z}`) ?? []) {
          const stationsApart = Math.abs(frame.u - lower.u);
          if (
            lower.p.y + 10 >= crest.y ||
            (frame.branch === lower.branch &&
              Math.min(stationsApart, 1 - stationsApart) * track.length < 50)
          )
            continue;
          const dx = lower.p.x - crest.x,
            dz = lower.p.z - crest.z;
          const radius = lower.width + 8;
          const ahead = dx * normal.x + dz * normal.z;
          const aside = Math.abs(dx * normal.z - dz * normal.x);
          if (aside >= radius) continue;
          const reach = Math.sqrt(radius * radius - aside * aside);
          if (ahead + reach < 0) continue;
          width = Math.min(width, Math.max(0, ahead - reach));
        }
    return width;
  };
}

function verge(
  track: Track,
  frame: RoadSurfaceFrame,
  side: number,
  branch: number,
  baseHeight: Height,
  reserve: ReturnType<typeof lowerRoadReserve>,
  frontage: boolean,
) {
  const crest = roadSurfaceEdge(frame, side);
  const normal = new THREE.Vector3(frame.right.x, 0, frame.right.z)
    .normalize()
    .multiplyScalar(side);
  let width = reserve(crest, normal, frame);
  if (branch && side === frame.innerSide && !frame.forkBoundary) {
    const other = roadFrame(track, frame.u * track.length, -branch);
    const opposed = roadSurfaceEdge(other, other.innerSide);
    const gap = Math.max(0, opposed.clone().sub(crest).dot(normal));
    const across = Math.hypot(opposed.x - crest.x, opposed.z - crest.z);
    const sameLevel = Math.abs(crest.y - opposed.y) <= 6;
    if (
      !frame.connected &&
      !other.connected &&
      sameLevel &&
      gap > 0 &&
      across < 28 &&
      width >= across / 2 &&
      roadStructure(track, other.u, -branch) === "ground" &&
      !frontage
    ) {
      const median = crest.clone().lerp(opposed, 0.5);
      median.y += across * 0.045;
      return [0, 0.24, 0.53, 0.77, 1].map((t) => crest.clone().lerp(median, t));
    }
    if (Math.abs(frame.p.y - other.p.y) <= 12)
      width = Math.min(width, gap * 0.48);
  }
  if (width === 0) return Array.from({ length: 5 }, () => crest.clone());
  if (frontage) width = Math.min(width, 2.25);
  const outer = crest.clone().addScaledVector(normal, width);
  const terrainAtDaylight = baseHeight(outer.x, outer.z);
  const hillCut = terrainAtDaylight > crest.y + 2;
  const rockLedge = width < 10 && crest.y - terrainAtDaylight > width * 1.5;
  const points = [crest];
  for (const fraction of [0.24, 0.53, 0.77, 1]) {
    const p = crest.clone().addScaledVector(normal, width * fraction);
    const ground = baseHeight(p.x, p.z);
    const profile = hillCut
      ? Math.sin((fraction * Math.PI) / 2)
      : THREE.MathUtils.smoothstep(fraction, rockLedge ? 0.24 : 0.05, 1);
    const grade = THREE.MathUtils.lerp(crest.y, terrainAtDaylight, profile);
    const join = THREE.MathUtils.smoothstep(fraction, 0.39, 0.95);
    p.y = THREE.MathUtils.lerp(grade, ground - 1.4, join);
    points.push(p);
  }
  return points;
}

function closeAbutment(
  chunk: EarthChunk,
  row: THREE.Vector3[],
  tangent: THREE.Vector3,
  direction: number,
  baseHeight: Height,
) {
  for (let i = 1; i < row.length; i++) {
    const a = row[i - 1],
      b = row[i];
    const bottom = (p: THREE.Vector3) =>
      p.clone().setY(Math.min(p.y, baseHeight(p.x, p.z) - 1));
    const c = bottom(b),
      d = bottom(a);
    const across = b.clone().sub(a);
    if (across.x * across.x + across.z * across.z < 1e-8) continue;
    const first = chunk.positions.length / 3;
    for (const p of [a, b, c, d]) chunk.positions.push(...p.toArray());
    const facing = (across.z * tangent.x - across.x * tangent.z) * direction;
    const indices = facing >= 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    chunk.indices.push(...indices.map((n) => first + n));
  }
}

function writeRow(chunk: EarthChunk, row: THREE.Vector3[]) {
  const first = chunk.positions.length / 3;
  for (const p of row) chunk.positions.push(...p.toArray());
  return first;
}

function addFace(
  chunk: EarthChunk,
  a: number,
  b: number,
  c: number,
  face: readonly [THREE.Vector3, THREE.Vector3, THREE.Vector3],
  frame: RoadSurfaceFrame,
  occupies: ReturnType<typeof roadFormationReserve>,
) {
  const [p, q, r] = face;
  if (
    (q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z) > 1e-8 &&
    !occupies(face, frame)
  )
    chunk.indices.push(a, b, c);
}

/** The earthwork starts at the real tessellated road crown, not a parallel wall. */
export function buildRoadbed(
  track: Track,
  baseHeight: Height,
  colorAt: GroundColor,
  hasFrontage: (u: number, branch: number, side: number) => boolean,
) {
  if (track.config.biome === "metropolis") return [];
  const { split, jump } = track.config;
  const stations = roadStations(track);
  const reserve = lowerRoadReserve(track, stations);
  const occupies = roadFormationReserve(track, stations);
  const chunks = new Map<string, EarthChunk>();
  const previous = new Map<
    number,
    { station: number; row: THREE.Vector3[]; first: number; chunk: EarthChunk }
  >();
  const participates = (u: number, branch: number) =>
    roadStructure(track, u, branch) === "ground";
  const abutment = (u: number, branch: number) => {
    const structure = roadStructure(track, u, branch);
    return structure === "bridge" || structure === "gap";
  };
  for (let i = 0; i + 1 < stations.length; i++) {
    const u = stations[i],
      next = stations[i + 1];
    const midpoint = (u + next) / 2;
    for (const branch of midpoint >= split[0] && midpoint < split[1]
      ? [-1, 1]
      : [0]) {
      if (!participates(midpoint, branch)) continue;
      const a = roadFrame(track, u * track.length, branch);
      const b = roadFrame(
        track,
        next * track.length - (next === jump ? 1e-6 : 0),
        branch,
      );
      const key = `${Math.floor(a.p.x / 460)}:${Math.floor(a.p.z / 460)}`;
      let chunk = chunks.get(key);
      if (!chunk) {
        chunk = { positions: [], indices: [] };
        chunks.set(key, chunk);
      }
      const startCap = i > 0 && abutment((stations[i - 1] + u) / 2, branch);
      const endCap =
        i + 2 < stations.length &&
        abutment((next + stations[i + 2]) / 2, branch);
      for (const [active, frame, direction] of [
        [startCap, a, -1],
        [endCap, b, 1],
      ] as const) {
        if (!active) continue;
        const span = [-1, 1].map((side) => roadSurfaceEdge(frame, side));
        for (const point of span) point.y -= 0.12;
        closeAbutment(chunk, span, frame.tangent, direction, baseHeight);
      }
      for (const side of [-1, 1]) {
        if (monsoonWaterEdge(track, midpoint, side)) continue;
        if (branch && a.connected && b.connected && side === a.innerSide)
          continue;
        const key = branch * 4 + side;
        const preceding = previous.get(key);
        const cached = preceding?.station === i ? preceding : null;
        const start =
          cached?.row ??
          verge(
            track,
            a,
            side,
            branch,
            baseHeight,
            reserve,
            hasFrontage(u, branch, side),
          );
        const end = verge(
          track,
          b,
          side,
          branch,
          baseHeight,
          reserve,
          hasFrontage(next, branch, side),
        );
        const startIndex =
          cached?.chunk === chunk ? cached.first : writeRow(chunk, start);
        const endIndex = writeRow(chunk, end);
        previous.set(key, { station: i + 1, row: end, first: endIndex, chunk });
        if (startCap) closeAbutment(chunk, start, a.tangent, -1, baseHeight);
        if (endCap) closeAbutment(chunk, end, b.tangent, 1, baseHeight);
        for (let k = 0; k + 1 < start.length; k++) {
          const top = startIndex + k,
            bottom = endIndex + k;
          const p = start[k],
            q = start[k + 1],
            r = end[k],
            s = end[k + 1];
          if (side < 0) {
            addFace(chunk, top, top + 1, bottom, [p, q, r], a, occupies);
            addFace(chunk, top + 1, bottom + 1, bottom, [q, s, r], a, occupies);
          } else {
            addFace(chunk, top, bottom, top + 1, [p, r, q], a, occupies);
            addFace(chunk, top + 1, bottom, bottom + 1, [q, r, s], a, occupies);
          }
        }
      }
    }
  }
  return [...chunks.values()].map(({ positions, indices }) => {
    const geometry = new THREE.BufferGeometry();
    const colors = [],
      uv = [];
    const color = new THREE.Color();
    for (let i = 0; i < positions.length; i += 3) {
      const [x, y, z] = positions.slice(i, i + 3);
      colorAt(x, y, z, color);
      colors.push(color.r, color.g, color.b);
      uv.push(x / 45, z / 45);
    }
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  });
}

interface Face {
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
  normal: THREE.Vector3;
}

const CELL = 23;
const key = (x: number, z: number) => `${x}:${z}`;
const cell = (n: number) => Math.floor(n / CELL);

function faceHeight({ a, normal }: Face, x: number, z: number) {
  return a.y - ((x - a.x) * normal.x + (z - a.z) * normal.z) / normal.y;
}

function edgeSide(p: THREE.Vector3, q: THREE.Vector3, x: number, z: number) {
  return (q.z - p.z) * (x - p.x) - (q.x - p.x) * (z - p.z);
}

function contains({ a, b, c }: Face, x: number, z: number) {
  return (
    edgeSide(a, b, x, z) >= -1e-7 &&
    edgeSide(b, c, x, z) >= -1e-7 &&
    edgeSide(c, a, x, z) >= -1e-7
  );
}

function faceEntry(
  { a, b, c }: Face,
  start: THREE.Vector3,
  end: THREE.Vector3,
) {
  let enter = 0,
    leave = 1;
  for (const [p, q] of [
    [a, b],
    [b, c],
    [c, a],
  ]) {
    const front = edgeSide(p, q, start.x, start.z);
    const back = edgeSide(p, q, end.x, end.z);
    if (front < 0 && back < 0) return Infinity;
    if (front < 0) enter = Math.max(enter, front / (front - back));
    else if (back < 0) leave = Math.min(leave, front / (front - back));
  }
  return enter <= leave ? enter : Infinity;
}

function clipFootprint(
  polygon: THREE.Vector3[],
  center: THREE.Vector3,
  normal: THREE.Vector3,
  limit: number,
) {
  const clipped = [];
  const edgeDistance = (p: THREE.Vector3) =>
    limit - (p.x - center.x) * normal.x - (p.z - center.z) * normal.z;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length];
    const da = edgeDistance(a),
      db = edgeDistance(b);
    if (da >= 0) clipped.push(a);
    if (da < 0 !== db < 0) clipped.push(a.clone().lerp(b, da / (da - db)));
  }
  return clipped;
}

export function indexRoadbed(geometries: THREE.BufferGeometry[]) {
  const buckets = new Map<string, Face[]>();
  for (const geometry of geometries) {
    const index = geometry.index!;
    const position = geometry.attributes.position;
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [i, i + 1, i + 2].map((n) =>
        new THREE.Vector3().fromBufferAttribute(position, index.getX(n)),
      );
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize();
      if (!normal.lengthSq()) continue;
      const face = { a, b, c, normal };
      for (
        let x = cell(Math.min(a.x, b.x, c.x));
        x <= cell(Math.max(a.x, b.x, c.x));
        x++
      )
        for (
          let z = cell(Math.min(a.z, b.z, c.z));
          z <= cell(Math.max(a.z, b.z, c.z));
          z++
        ) {
          const k = key(x, z);
          let list = buckets.get(k);
          if (!list) buckets.set(k, (list = []));
          list.push(face);
        }
    }
  }
  function facesIn(lowX: number, highX: number, lowZ: number, highZ: number) {
    const faces = new Set<Face>();
    for (let x = cell(lowX); x <= cell(highX); x++)
      for (let z = cell(lowZ); z <= cell(highZ); z++)
        for (const face of buckets.get(key(x, z)) ?? []) faces.add(face);
    return faces;
  }
  return {
    footprint(
      center: THREE.Vector3,
      right: THREE.Vector3,
      forward: THREE.Vector3,
      width: number,
      depth: number,
    ) {
      const rx =
        (Math.abs(right.x) * width) / 2 + (Math.abs(forward.x) * depth) / 2;
      const rz =
        (Math.abs(right.z) * width) / 2 + (Math.abs(forward.z) * depth) / 2;
      const faces = facesIn(
        center.x - rx,
        center.x + rx,
        center.z - rz,
        center.z + rz,
      );
      const sides = [
        [right, width / 2],
        [right.clone().negate(), width / 2],
        [forward, depth / 2],
        [forward.clone().negate(), depth / 2],
      ] as const;
      const points: THREE.Vector3[] = [];
      for (const { a, b, c, normal } of faces) {
        if (normal.y <= 0) continue;
        let polygon = [a, b, c];
        for (const [normal, limit] of sides)
          polygon = clipFootprint(polygon, center, normal, limit);
        points.push(...polygon);
      }
      return points;
    },
    heightAt(x: number, z: number, base: number, ceiling = Infinity) {
      for (const face of buckets.get(key(cell(x), cell(z))) ?? []) {
        if (face.normal.y <= 0 || !contains(face, x, z)) continue;
        const height = faceHeight(face, x, z);
        if (height <= ceiling) base = Math.max(base, height);
      }
      return base;
    },
    sweep(
      from: THREE.Vector3,
      to: THREE.Vector3,
      clearance: number,
      solid = true,
    ) {
      const delta = to.clone().sub(from),
        start = from.clone().setY(from.y - clearance);
      let hit: {
        fraction: number;
        point: THREE.Vector3;
        normal: THREE.Vector3;
      } | null = null;
      const length = delta.length();
      const ray = new THREE.Ray(start, delta.clone().normalize());
      const faces = facesIn(
        Math.min(from.x, to.x),
        Math.max(from.x, to.x),
        Math.min(from.z, to.z),
        Math.max(from.z, to.z),
      );
      for (const face of faces) {
        if (face.normal.y <= 0) {
          if (!length) continue;
          const point = ray.intersectTriangle(
            face.a,
            face.b,
            face.c,
            false,
            new THREE.Vector3(),
          );
          if (!point) continue;
          const fraction = point.distanceTo(start) / length;
          if (fraction <= 1 && fraction < (hit?.fraction ?? Infinity))
            hit = { fraction, point, normal: face.normal.clone() };
          continue;
        }
        if (solid) {
          const entry = faceEntry(face, from, to);
          if (entry <= (hit?.fraction ?? 1)) {
            const point = start.clone().addScaledVector(delta, entry);
            const h = faceHeight(face, point.x, point.z);
            if (
              point.y <= h &&
              (entry < (hit?.fraction ?? Infinity) || h > hit!.point.y)
            ) {
              hit = {
                fraction: entry,
                point: point.setY(h),
                normal: face.normal.clone(),
              };
              continue;
            }
          }
        }
        const speed = delta.dot(face.normal);
        if (speed >= 0) continue;
        const t = face.normal.dot(face.a.clone().sub(start)) / speed;
        if (t < 0 || t > 1 || (hit && t >= hit.fraction)) continue;
        const point = start.clone().addScaledVector(delta, t);
        if (contains(face, point.x, point.z))
          hit = { fraction: t, point, normal: face.normal.clone() };
      }
      return hit;
    },
  };
}
