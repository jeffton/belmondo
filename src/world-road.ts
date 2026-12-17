import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
import type { buildTrackLighting } from "./track-lighting.ts";
import {
  roadDeckStrips,
  roadEdgeProfile,
  roadFrame,
  roadShoulderToe,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import {
  roadArchitectureSpan,
  type RoadArchitectureFace,
} from "./road-architecture.ts";
import { BANK_INLAYS, createRoadFinish } from "./road-finish.ts";
import { forkCueDistance, forkCueLayout } from "./fork-cues.ts";
import { asphaltTexture } from "./asphalt-texture.ts";
import { lightStrip } from "./light-sources.ts";

type RoadKind = "road" | RoadArchitectureFace["kind"];
type SurfaceQuad = Omit<RoadArchitectureFace, "kind"> & {
  kind: RoadKind;
  tunnelTints?: number[];
  normalPlane?: number;
  bankPaint?: Array<readonly [number, number]>;
  forkDistance?: number[];
};
type Strip =
  ReturnType<typeof roadDeckStrips> extends Generator<infer Section>
    ? Section
    : never;
export type CourseLighting = ReturnType<typeof buildTrackLighting>;
const QUAD_INDICES = [0, 2, 1, 0, 3, 2];
const QUAD_UV = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

class RoadNormals {
  private readonly normals = new Map<string, THREE.Vector3>();
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly normal = new THREE.Vector3();

  private key(p: THREE.Vector3, plane: number) {
    return `${Math.fround(p.x)}:${Math.fround(p.y)}:${Math.fround(p.z)}:${plane}`;
  }

  add(strip: Strip) {
    const points = strip.p.map((p) => this.at(p, strip.normalPlane));
    const { p, indices } = strip;
    for (let i = 0; i < indices.length; i += 3) {
      const first = indices[i],
        second = indices[i + 1],
        third = indices[i + 2];
      this.normal.crossVectors(
        this.a.subVectors(p[second], p[first]),
        this.b.subVectors(p[third], p[first]),
      );
      this.normal.normalize();
      points[first].add(this.normal);
      points[second].add(this.normal);
      points[third].add(this.normal);
    }
  }

  at(p: THREE.Vector3, plane: number) {
    const key = this.key(p, plane);
    if (!this.normals.has(key)) this.normals.set(key, new THREE.Vector3());
    return this.normals.get(key)!;
  }
}

function bankPaint(strip: Strip, a: RoadSurfaceFrame, b: RoadSurfaceFrame) {
  const { bankSide, ends, uv } = strip;
  if (!bankSide) return;
  return uv.map(([x], i) => {
    const frame = ends[i] ? b : a;
    const toe = roadShoulderToe(frame, bankSide);
    const run = roadEdgeProfile(frame, bankSide).x - toe;
    return [run === 0 ? 0 : (x * 32 - toe) / run, bankSide] as const;
  });
}

function quadGeometry(
  quads: SurfaceQuad[],
  lighting: CourseLighting,
  normals?: RoadNormals,
) {
  const positions: number[] = [],
    colors: number[] = [],
    texture: number[] = [],
    normal: number[] = [],
    bank: number[] = [],
    forkDistance: number[] = [];
  for (const q of quads) {
    const shades = q.p.map(
      (p, i) =>
        new THREE.Color(lighting.shade(p, q.tunnelTints?.[i] ?? q.color)),
    );
    const directions =
      normals && q.p.map((p) => normals.at(p, q.normalPlane ?? 0).normalize());
    for (const i of q.indices ?? QUAD_INDICES) {
      const color = shades[i];
      positions.push(...q.p[i].toArray());
      colors.push(color.r, color.g, color.b);
      texture.push(...(q.uv ?? QUAD_UV)[i]);
      if (directions) {
        normal.push(...directions[i].toArray());
        bank.push(...(q.bankPaint?.[i] ?? [0, 0]));
      }
      if (q.forkDistance) forkDistance.push(q.forkDistance[i]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(texture, 2));
  if (forkDistance.length)
    geometry.setAttribute(
      "forkCueDistance",
      new THREE.Float32BufferAttribute(forkDistance, 1),
    );
  if (normals) {
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(normal, 3),
    );
    geometry.setAttribute(
      "deckBank",
      new THREE.Float32BufferAttribute(bank, 2),
    );
  } else geometry.computeVertexNormals();
  return geometry;
}

function safetyGlass() {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const edge = Math.min(x, size - x - 1, y, size - y - 1);
      const diagonal = (x - 0.6 * y) / size;
      const glint = Math.max(0, 1 - Math.abs(diagonal + 0.22) * 17);
      const sheen = Math.max(0, 1 - Math.abs(diagonal - 0.46) * 3);
      pixels[(y * size + x) * 4 + 3] =
        edge < 2 ? 96 : 12 + 25 * glint + 12 * sheen;
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return new THREE.MeshBasicMaterial({
    map,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
}

function materialFor(
  kind: RoadKind,
  track: Track,
  textures: CircuitTextures,
  fork: ReturnType<typeof forkCueLayout>,
) {
  if (kind === "road") return createRoadFinish(track, asphaltTexture(), fork);
  if (kind === "glass") return safetyGlass();
  if (
    kind === "light" ||
    (kind === "tunnel" && track.config.name === "FAULTLINE")
  )
    return new THREE.MeshBasicMaterial({
      vertexColors: true,
      map: kind === "tunnel" ? textures.rock : null,
      side: THREE.DoubleSide,
      userData: { rockReceiver: kind === "tunnel" },
    });
  return new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: kind === "edge" ? textures.edge : textures.concrete,
    emissive: kind === "tunnel" ? 0x202632 : 0x000000,
    side: THREE.DoubleSide,
    flatShading: true,
  });
}

export function* buildRoadMesh(
  scene: THREE.Scene,
  track: Track,
  stations: number[],
  textures: CircuitTextures,
  lighting: CourseLighting,
  sliceStart: number,
) {
  const cfg = track.config;
  const quads: SurfaceQuad[] = [];
  const normals = new RoadNormals();
  const forkCue = forkCueLayout(track, stations);
  const finish = BANK_INLAYS[cfg.name];
  for (let i = 0; i < stations.length - 1; i++) {
    const u = stations[i],
      next = stations[i + 1];
    if (performance.now() - sliceStart >= 1000 / 60) {
      yield;
      sliceStart = performance.now();
    }
    if (track.gap(u)) continue;
    const split = u >= cfg.split[0] && u < cfg.split[1];
    const band = i % 9 < 2;
    const color = finish?.asphalt ?? (band ? 0xb6bdc4 : 0xc1c3c3);
    for (const branch of split ? [-1, 1] : [0]) {
      const a = roadFrame(track, u * track.length, branch);
      const b = roadFrame(
        track,
        next * track.length - (next === cfg.jump ? 0.000001 : 0),
        branch,
      );
      for (const strip of roadDeckStrips(track, a, b)) {
        normals.add(strip);
        quads.push({
          ...strip,
          color,
          kind: "road",
          bankPaint: bankPaint(strip, a, b),
          forkDistance: forkCue
            ? strip.p.map((p, j) => forkCueDistance(strip.ends[j] ? b : a, p))
            : undefined,
        });
      }
      const architecture = roadArchitectureSpan(
        track,
        a,
        b,
        (u + next) / 2,
        branch,
      );
      for (const q of architecture) {
        if (q.light) lightStrip(scene, ...q.light, a.up);
        quads.push(q);
      }
    }
  }

  const chunkSize = cfg.name === "FAULTLINE" ? 512 : 256;
  const chunks = new Map<RoadKind, Map<string, SurfaceQuad[]>>();
  for (const q of quads) {
    const p = q.p[0];
    const key = `${Math.floor(p.x / chunkSize)}:${Math.floor(p.z / chunkSize)}`;
    if (!chunks.has(q.kind)) chunks.set(q.kind, new Map());
    const kind = chunks.get(q.kind)!;
    if (!kind.has(key)) kind.set(key, []);
    kind.get(key)!.push(q);
  }
  for (const [kind, regions] of chunks) {
    const material = materialFor(kind, track, textures, forkCue);
    for (const chunk of regions.values()) {
      const mesh = new THREE.Mesh(
        quadGeometry(chunk, lighting, kind === "road" ? normals : undefined),
        material,
      );
      mesh.name =
        kind === "road"
          ? "road-surface"
          : kind === "structure"
            ? "road-structure"
            : "tunnel-lining";
      scene.add(mesh);
      if (performance.now() - sliceStart >= 1000 / 60) {
        yield;
        sliceStart = performance.now();
      }
    }
  }
  return sliceStart;
}
