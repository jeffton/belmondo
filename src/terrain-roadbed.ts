import * as THREE from "three";
import {
  roadFrame,
  roadStations,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import {
  monsoonWaterEdge,
  monsoonWaterEdgeStations,
  roadStructure,
} from "./road-ground-profile.ts";
import { bridgeEndProfile } from "./road-architecture.ts";
import {
  daylightReach,
  roadFormationReserve,
  type FormationTriangle,
} from "./road-formation-reserve.ts";
import type { Track } from "./track.ts";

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

type VergeRow = {
  points: THREE.Vector3[];
  retained: boolean;
  median?: boolean;
};
type EarthClip = ReturnType<typeof roadFormationReserve>["clip"];

const WIDTH = 40;
function wetFlank(track: Track, u: number, side: number) {
  if (!monsoonWaterEdge(track, u, side)) {
    const distance = Math.min(
      ...monsoonWaterEdgeStations(track, side).map(
        (edge) => Math.abs(edge - u) * track.length,
      ),
    );
    return THREE.MathUtils.smoothstep(25 - distance, 0, 25);
  }
  return 1;
}

function verge(
  track: Track,
  frame: RoadSurfaceFrame,
  side: number,
  branch: number,
  baseHeight: Height,
  reserve: ReturnType<typeof roadFormationReserve>,
  frontage: boolean,
): VergeRow {
  const crest = roadSurfaceEdge(frame, side);
  const normal = new THREE.Vector3(frame.right.x, 0, frame.right.z)
    .normalize()
    .multiplyScalar(side);
  const water = wetFlank(track, frame.u, side);
  const reach = reserve.reach(
    crest,
    normal,
    daylightReach(track, frame, side, WIDTH, crest),
    frame,
  );
  let { width } = reach;
  if (water > 0) {
    const [start, end] = track.config.sections.spillwayDive!;
    const spillway =
      frame.u >= start - 25 / track.length &&
      frame.u <= end + 25 / track.length;
    width = Math.min(
      width,
      THREE.MathUtils.lerp(WIDTH, spillway ? 1.35 : 1.1, water),
    );
  }
  if (branch && side === frame.innerSide && !frame.forkBoundary) {
    const other = roadFrame(track, frame.u * track.length, -branch);
    const opposed = roadSurfaceEdge(other, other.innerSide);
    const gap = opposed.clone().sub(crest).dot(normal);
    const across = Math.hypot(opposed.x - crest.x, opposed.z - crest.z);
    const sameLevel = Math.abs(crest.y - opposed.y) <= 6;
    if (
      !frame.connected &&
      !other.connected &&
      sameLevel &&
      across > 0 &&
      across < 28 &&
      roadStructure(track, other.u, -branch) === "ground" &&
      !frontage
    ) {
      const median = crest.clone().lerp(opposed, 0.5);
      // The splitter starts at lane grade and rises as the banks separate.
      // A raised median at the needle would cut through the older joined lane.
      const nose = (frame.p.y + other.p.y) / 2;
      median.y = THREE.MathUtils.lerp(
        nose,
        median.y + across * 0.045,
        THREE.MathUtils.smoothstep(across, 0, 8),
      );
      return {
        points: [0, 0.24, 0.53, 0.77, 1].map((t) =>
          crest.clone().lerp(median, t),
        ),
        retained: false,
        median: true,
      };
    }
    if (sameLevel) width = Math.min(width, Math.max(0, gap) * 0.5);
  }
  if (width === 0)
    return {
      points: Array.from({ length: 5 }, () => crest),
      retained: reach.retained,
    };
  if (frontage) width = Math.min(width, 2.25);
  const outer = crest.clone().addScaledVector(normal, width);
  const terrainAtDaylight = baseHeight(outer.x, outer.z);
  const hillCut = terrainAtDaylight > crest.y + 2;
  const drop = crest.y - terrainAtDaylight;
  const shelf =
    drop > 12 || (width < 2.6 && drop > 2) ? Math.min(2.6, width * 0.92) : 0;
  const points = [crest];
  const fractions = shelf ? [0, 0.36, 0.7, 1] : [0.24, 0.53, 0.77, 1];
  for (const fraction of fractions) {
    const p = crest
      .clone()
      .addScaledVector(normal, THREE.MathUtils.lerp(shelf, width, fraction));
    const ground = baseHeight(p.x, p.z);
    const profile = hillCut
      ? Math.sin((fraction * Math.PI) / 2)
      : THREE.MathUtils.smoothstep(fraction, 0.05, 1);
    const grade = THREE.MathUtils.lerp(
      crest.y - shelf * 0.22,
      terrainAtDaylight,
      profile,
    );
    const join = hillCut
      ? THREE.MathUtils.smoothstep(fraction, 0.58, 1)
      : THREE.MathUtils.smoothstep(fraction, 0.39, 0.95);
    p.y = THREE.MathUtils.lerp(grade, ground - 1.4, join);
    points.push(p);
  }
  return { points, retained: reach.retained };
}

function wall(
  chunk: EarthChunk,
  a: THREE.Vector3,
  b: THREE.Vector3,
  c: THREE.Vector3,
  d: THREE.Vector3,
  outward: THREE.Vector3,
  clear: EarthClip,
) {
  const facing = (b.z - a.z) * outward.x - (b.x - a.x) * outward.z;
  const triangles: FormationTriangle[] =
    facing >= 0
      ? [
          [a, b, c],
          [a, c, d],
        ]
      : [
          [a, c, b],
          [a, d, c],
        ];
  for (const face of triangles) appendFragments(chunk, clear(face, true));
}

function closeAbutment(
  chunk: EarthChunk,
  row: readonly THREE.Vector3[],
  tangent: THREE.Vector3,
  direction: number,
  baseHeight: Height,
  clear: EarthClip,
  behindLip?: (p: THREE.Vector3) => THREE.Vector3,
) {
  const outward = tangent.clone().multiplyScalar(direction);
  for (let i = 1; i < row.length; i++) {
    const a = behindLip ? behindLip(row[i - 1]) : row[i - 1];
    const b = behindLip ? behindLip(row[i]) : row[i];
    const bottom = (p: THREE.Vector3) =>
      p.clone().setY(Math.min(p.y, baseHeight(p.x, p.z) - 1));
    const c = bottom(b),
      d = bottom(a);
    if ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 > 1e-8)
      wall(chunk, a, b, c, d, outward, clear);
  }
}

function writeRow(chunk: EarthChunk, row: readonly THREE.Vector3[]) {
  const first = chunk.positions.length / 3;
  for (const p of row) chunk.positions.push(...p.toArray());
  return first;
}

function addFace(
  chunk: EarthChunk,
  a: number,
  b: number,
  c: number,
  face: FormationTriangle,
  clear: EarthClip,
  median: boolean,
) {
  const [p, q, r] = face;
  if ((q.z - p.z) * (r.x - p.x) - (q.x - p.x) * (r.z - p.z) <= 1e-8) return;
  const fragments = clear(face, false, median);
  if (fragments[0] === face) {
    chunk.indices.push(a, b, c);
    return;
  }
  appendFragments(chunk, fragments);
}

function appendFragments(chunk: EarthChunk, fragments: ReturnType<EarthClip>) {
  for (const polygon of fragments) {
    const first = writeRow(chunk, polygon);
    for (let i = 1; i + 1 < polygon.length; i++)
      chunk.indices.push(first, first + i, first + i + 1);
  }
}

function launchPlane(track: Track, jump: number) {
  const { right, tangent, p } = track.frame(jump * track.length);
  const forward = new THREE.Vector3(-right.z, 0, right.x).normalize();
  if (forward.dot(tangent) < 0) forward.negate();
  return (point: THREE.Vector3) =>
    point
      .clone()
      .addScaledVector(
        forward,
        -Math.max(point.clone().sub(p).dot(forward) + 0.015, 0),
      );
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
  const behindLip = jump === null ? undefined : launchPlane(track, jump);
  const stations = roadStations(track);
  const reserve = roadFormationReserve(track, stations);
  const { clip: clear } = reserve;
  const chunks = new Map<string, EarthChunk>();
  const previous = new Map<
    number,
    { station: number; row: VergeRow; first: number; chunk: EarthChunk }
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
        const span = bridgeEndProfile(frame);
        for (const point of span) point.addScaledVector(frame.up, -0.12);
        closeAbutment(
          chunk,
          span,
          frame.tangent,
          direction,
          baseHeight,
          clear,
          direction > 0 && next === jump ? behindLip : undefined,
        );
      }
      for (const side of [-1, 1]) {
        if (branch && a.connected && b.connected && side === a.innerSide)
          continue;
        const key = branch * 4 + side;
        const preceding = previous.get(key);
        const cached = preceding?.station === i ? preceding : null;
        const startRow =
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
        const endRow = verge(
          track,
          b,
          side,
          branch,
          baseHeight,
          reserve,
          hasFrontage(next, branch, side),
        );
        const start = startRow.points,
          end = endRow.points;
        const startIndex =
          cached?.chunk === chunk ? cached.first : writeRow(chunk, start);
        const endIndex = writeRow(chunk, end);
        previous.set(key, {
          station: i + 1,
          row: endRow,
          first: endIndex,
          chunk,
        });
        if (startCap)
          closeAbutment(chunk, start, a.tangent, -1, baseHeight, clear);
        if (endCap)
          closeAbutment(
            chunk,
            end,
            b.tangent,
            1,
            baseHeight,
            clear,
            next === jump ? behindLip : undefined,
          );
        if (startRow.retained || endRow.retained) {
          const [p, q] = [start[0], end[0]];
          const foot = (
            point: THREE.Vector3,
            frame: RoadSurfaceFrame,
            active: boolean,
          ) => point.clone().addScaledVector(frame.up, active ? -5 : 0);
          wall(
            chunk,
            p,
            q,
            foot(q, b, endRow.retained),
            foot(p, a, startRow.retained),
            a.right.clone().multiplyScalar(side),
            clear,
          );
        }
        const median = !!(startRow.median || endRow.median);
        for (let k = 0; k + 1 < start.length; k++) {
          const top = startIndex + k,
            bottom = endIndex + k;
          const p = start[k],
            q = start[k + 1],
            r = end[k],
            s = end[k + 1];
          if (side < 0) {
            addFace(chunk, top, top + 1, bottom, [p, q, r], clear, median);
            addFace(
              chunk,
              top + 1,
              bottom + 1,
              bottom,
              [q, s, r],
              clear,
              median,
            );
          } else {
            addFace(chunk, top, bottom, top + 1, [p, r, q], clear, median);
            addFace(
              chunk,
              top + 1,
              bottom,
              bottom + 1,
              [q, r, s],
              clear,
              median,
            );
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
      const x = Math.fround(positions[i]),
        y = Math.fround(positions[i + 1]),
        z = Math.fround(positions[i + 2]);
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
