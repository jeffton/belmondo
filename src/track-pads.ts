import type { Track } from "./track.ts";
import type { circuitTextures } from "./materials.ts";
import * as THREE from "three";
import {
  getTrackPickups,
  pickupOutline,
  PICKUP_INSERT_HEIGHT,
  pickupPoint,
} from "./pickups.ts";

export function buildTrackPads(
  scene: THREE.Object3D,
  track: Track,
  textures: ReturnType<typeof circuitTextures>,
) {
  const chunks = new Map<
    string,
    {
      kind: keyof typeof materials;
      positions: number[];
      uv: number[];
      colors: number[];
    }
  >();
  const materials = {
    boost: new THREE.MeshBasicMaterial({ map: textures.boost }),
    weapon: new THREE.MeshBasicMaterial({ map: textures.arms }),
    trim: new THREE.MeshBasicMaterial({ vertexColors: true }),
  };
  const triangle = (
    kind: keyof typeof materials,
    points: THREE.Vector3[],
    coordinates: number[][],
    color = new THREE.Color(0xffffff),
  ) => {
    const key = `${kind}:${Math.floor(points[0].x / 256)}:${Math.floor(points[0].z / 256)}`;
    if (!chunks.has(key))
      chunks.set(key, { kind, positions: [], uv: [], colors: [] });
    const chunk = chunks.get(key)!;
    for (let i = 0; i < 3; i++) {
      chunk.positions.push(...points[i].toArray());
      chunk.uv.push(...coordinates[i]);
      chunk.colors.push(color.r, color.g, color.b);
    }
  };
  for (const pad of getTrackPickups(track)) {
    const point = (xz: [number, number], height: number) =>
      pickupPoint(track, pad, ...xz, height);
    const uv = ([x, z]: [number, number]) => [
      0.5 - x / pad.width,
      0.5 + z / pad.length,
    ];
    const perimeter = pickupOutline(pad);
    const center = point([0, 0], PICKUP_INSERT_HEIGHT);
    for (let i = 0; i < perimeter.length; i++) {
      const a = perimeter[i],
        b = perimeter[(i + 1) % perimeter.length];
      const topA = point(a, PICKUP_INSERT_HEIGHT),
        topB = point(b, PICKUP_INSERT_HEIGHT);
      triangle(pad.type, [center, topB, topA], [[0.5, 0.5], uv(b), uv(a)]);
      const lowerA = point(a, 0.045),
        lowerB = point(b, 0.045);
      const steel = new THREE.Color(i % 2 ? 0x485565 : 0x71818e);
      triangle(
        "trim",
        [lowerA, topA, topB],
        [
          [0, 0],
          [0, 1],
          [1, 1],
        ],
        steel,
      );
      triangle(
        "trim",
        [lowerA, topB, lowerB],
        [
          [0, 0],
          [1, 1],
          [1, 0],
        ],
        steel,
      );
    }
  }
  for (const chunk of chunks.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(chunk.positions, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(chunk.uv, 2));
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(chunk.colors, 3),
    );
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials[chunk.kind]);
    mesh.name = `track-pads-${chunk.kind}`;
    scene.add(mesh);
  }
}
