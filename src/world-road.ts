import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
import type { buildTrackLighting } from "./track-lighting.ts";
import {
  BANK_RUN,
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
import { applyJumpMarkings } from "./jump-markings.ts";
import {
  BANK_INLAYS,
  bankLiveryPitch,
  createRoadFinish,
} from "./road-finish.ts";
import { bankLiveryWeight } from "./road-bank-livery.ts";
import { applyForkCues, forkCueDistance, forkCueLayout } from "./fork-cues.ts";

type RoadKind = "road" | RoadArchitectureFace["kind"];
type SurfaceQuad = Omit<RoadArchitectureFace, "kind"> & {
  kind: RoadKind;
  normalPlane?: number;
  bankPaint?: Array<readonly [number, number, number]>;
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

function bankPaint(
  strip: Strip,
  a: RoadSurfaceFrame,
  b: RoadSurfaceFrame,
  course: string,
  fade: number,
) {
  const { bankSide, ends, uv } = strip;
  if (!bankSide) return;
  const at = (f: RoadSurfaceFrame) => {
    const toe = roadShoulderToe(f, bankSide);
    return {
      toe,
      run: roadEdgeProfile(f, bankSide).x - toe,
      livery: bankLiveryWeight(course, f.u, bankSide, f.branch ?? 0, fade),
    };
  };
  const rows = [at(a), at(b)];
  return uv.map(([x], i) => {
    const { toe, run, livery } = rows[ends[i]];
    return [
      run === 0 ? 0 : (x * 32 - toe) / run,
      run / BANK_RUN,
      livery,
    ] as const;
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
    const shades = q.p.map((p) => new THREE.Color(lighting.shade(p, q.color)));
    const directions =
      normals && q.p.map((p) => normals.at(p, q.normalPlane ?? 0).normalize());
    for (const i of q.indices ?? QUAD_INDICES) {
      const color = shades[i];
      positions.push(...q.p[i].toArray());
      colors.push(color.r, color.g, color.b);
      texture.push(...(q.uv ?? QUAD_UV)[i]);
      if (directions) {
        normal.push(...directions[i].toArray());
        bank.push(...(q.bankPaint?.[i] ?? [0, 0, 0]));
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
      new THREE.Float32BufferAttribute(bank, 3),
    );
  } else geometry.computeVertexNormals();
  return geometry;
}

function materialFor(kind: RoadKind, track: Track, textures: CircuitTextures) {
  if (kind === "road")
    return createRoadFinish(track.config.name, textures.road, track.length);
  if (kind === "light")
    return new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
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
  const bankFade = bankLiveryPitch(finish, track.length) / track.length;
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
          bankPaint: bankPaint(strip, a, b, cfg.name, bankFade),
          forkDistance: forkCue
            ? strip.p.map((p, j) => forkCueDistance(strip.ends[j] ? b : a, p))
            : undefined,
        });
      }
      quads.push(...roadArchitectureSpan(track, a, b, (u + next) / 2, branch));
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
    const material = materialFor(kind, track, textures);
    if (kind === "road") {
      applyJumpMarkings(material, track);
      if (forkCue) applyForkCues(material, forkCue);
    }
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
