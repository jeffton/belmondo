import * as THREE from "three";
import {
  roadFrame,
  roadStations,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import { roadStructure } from "./road-ground-profile.ts";
import { bridgeEndProfile } from "./road-architecture.ts";
import { daylightReach } from "./road-formation-reserve.ts";
import type { Track } from "./track.ts";
import { VESPER_DISTRICTS } from "./vesper-districts.ts";
import { VESPER_STREET_DATUM } from "./metropolis-course.ts";

interface Surface {
  position: number[];
  color: number[];
  uv: number[];
  index: number[];
}

const surface = (): Surface => ({ position: [], color: [], uv: [], index: [] });
const cache = new WeakMap<Track, ReturnType<typeof buildPodium>>();
const districtFinish: Record<string, [number, number, number]> = {
  skyport: [0x879eac, 29, 48],
  terraces: [0x958d9c, 44, 31],
  "night-market": [0xb09082, 38, 46],
  "civic-canyon": [0x8794aa, 40, 35],
  "freight-ward": [0x7f899a, 30, 39],
};
const finishBoulevard = [0x8d9db2, 35, 35] as const;

function quad(
  surface: Surface,
  corners: THREE.Vector3[],
  color: THREE.Color,
  wall = false,
) {
  const first = surface.position.length / 3;
  const [a] = corners;
  const alongX = Math.abs(corners[3].x - a.x) >= Math.abs(corners[3].z - a.z);
  for (const p of corners) {
    surface.position.push(p.x, p.y, p.z);
    surface.color.push(color.r, color.g, color.b);
    surface.uv.push(
      wall ? (alongX ? p.x : p.z) / 24 : p.x / 8,
      wall ? p.y / 18 : p.z / 8,
    );
  }
  for (const [b, c] of [
    [1, 2],
    [2, 3],
  ]) {
    const p = corners[b],
      q = corners[c];
    const upward = (p.z - a.z) * (q.x - a.x) - (p.x - a.x) * (q.z - a.z);
    if (!wall && Math.abs(upward) < 1e-7) continue;
    if (wall || upward > 0) surface.index.push(first, first + b, first + c);
    else surface.index.push(first, first + c, first + b);
  }
}

function geometry(data: Surface) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(data.position, 3),
  );
  g.setAttribute("color", new THREE.Float32BufferAttribute(data.color, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(data.uv, 2));
  g.setIndex(data.index);
  g.computeVertexNormals();
  g.computeBoundingSphere();
  return g;
}

function apron(
  track: Track,
  f: RoadSurfaceFrame,
  side: number,
  other?: RoadSurfaceFrame,
) {
  const crown = roadSurfaceEdge(f, side);
  const district = VESPER_DISTRICTS.find((d) => f.u >= d.start && f.u < d.end);
  const [, left, right] = district
    ? districtFinish[district.name]
    : finishBoulevard;
  const reach = daylightReach(track, f, side, side < 0 ? left : right, crown);
  const horizontal = f.right.clone().setY(0).normalize().multiplyScalar(side);
  if (other && side === f.innerSide) {
    if (f.connected || f.forkBoundary) return [crown, crown];
    const across = roadSurfaceEdge(other, other.innerSide).sub(crown);
    const gap = across.dot(horizontal);
    if (Math.abs(across.y) < 6) {
      if (gap <= 0) return [crown, crown];
      // Only a second occupied roof can supply the other half of the splitter.
      const share =
        roadStructure(track, other.u, other.branch) === "bridge" ? 1 : 0.5;
      const fraction = Math.min(share, reach / gap);
      const rim = crown.clone().addScaledVector(across, fraction);
      rim.y = crown.y;
      return [crown, rim];
    }
  }
  return [crown, crown.clone().addScaledVector(horizontal, reach)];
}

function buildPodium(track: Track) {
  const stations = roadStations(track);
  const blocks = new Map<string, { roof: Surface; wall: Surface }>();
  const masonry = new THREE.Color(0x4b526a);
  const ground = (p: THREE.Vector3) => p.clone().setY(VESPER_STREET_DATUM - 1);
  for (let i = 0; i < stations.length - 1; i++) {
    const a = stations[i],
      b = stations[i + 1];
    const u = (a + b) / 2;
    const branches =
      u > track.config.split[0] && u < track.config.split[1] ? [-1, 1] : [0];
    const rows = [a, b].map((v) =>
      branches.map((branch) => roadFrame(track, v * track.length, branch)),
    );
    for (const [j, branch] of branches.entries()) {
      if (roadStructure(track, u, branch) !== "ground") continue;
      const f = rows[0][j],
        g = rows[1][j];
      const district = VESPER_DISTRICTS.find((d) => u >= d.start && u < d.end);
      const color = new THREE.Color(
        district ? districtFinish[district.name][0] : finishBoulevard[0],
      );
      const key = `${Math.floor(f.p.x / 768)}:${Math.floor(f.p.z / 768)}`;
      if (!blocks.has(key))
        blocks.set(key, { roof: surface(), wall: surface() });
      const { roof, wall } = blocks.get(key)!;
      const ends: THREE.Vector3[][] = [[], []];
      for (const side of [-1, 1]) {
        const [ca, ra] = apron(track, f, side, rows[0][1 - j]);
        const [cb, rb] = apron(track, g, side, rows[1][1 - j]);
        ends[0].push(ra);
        ends[1].push(rb);
        if (ra === ca && rb === cb) continue;
        quad(roof, [ca, ra, rb, cb], color);
        quad(wall, [ra, ground(ra), ground(rb), rb], masonry, true);
      }
      for (const [end, nextU] of [
        [0, stations[i - 1]],
        [1, stations[i + 2]],
      ] as const) {
        const station = end === 0 ? a : b;
        if (
          nextU === undefined ||
          roadStructure(track, (station + nextU) / 2, branch) !== "bridge"
        )
          continue;
        const frame = rows[end][j];
        const cut = [
          ends[end][0],
          ...bridgeEndProfile(frame).map((point) =>
            point.addScaledVector(frame.up, -0.12),
          ),
          ends[end][1],
        ];
        for (let k = 1; k < cut.length; k++) {
          const l = cut[k - 1],
            r = cut[k];
          if (l.distanceToSquared(r) > 1e-8)
            quad(wall, [l, ground(l), ground(r), r], masonry, true);
        }
      }
    }
  }
  return {
    tops: [...blocks.values()].map((part) => geometry(part.roof)),
    walls: [...blocks.values()].map((part) => geometry(part.wall)),
  };
}

export function vesperPodium(track: Track) {
  let result = cache.get(track);
  if (!result) {
    result = buildPodium(track);
    cache.set(track, result);
  }
  return result;
}

function pavers() {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const row = Math.floor(y / 16);
      const s = (x + (row % 2) * 16) % 32;
      const value =
        y % 16 === 0 || s === 0
          ? 152
          : 218 + ((row * 3 + Math.floor((x + (row % 2) * 16) / 32)) % 4) * 6;
      data.set([value, value, value, 255], (x + y * size) * 4);
    }
  const t = new THREE.DataTexture(data, size, size);
  t.name = "vesper-plaza-pavers";
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = t.needsUpdate = true;
  return t;
}

export function buildVesperPodium(
  root: THREE.Object3D,
  track: Track,
  concrete: THREE.Texture,
) {
  const { tops, walls } = vesperPodium(track);
  const roof = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: pavers(),
  });
  const facade = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: concrete,
    side: THREE.DoubleSide,
  });
  for (const [data, material, name] of [
    [tops, roof, "vesper-plaza-paving"],
    [walls, facade, "occupied-rooftop-foundations"],
  ] as const) {
    const part = new THREE.Group();
    part.name = name;
    for (const g of data) part.add(new THREE.Mesh(g, material));
    root.add(part);
  }
}
