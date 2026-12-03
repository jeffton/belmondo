import type { Track } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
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
  textures: Pick<CircuitTextures, "boost" | "arms">,
) {
  const inlay = (map: THREE.Texture) =>
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
  const materials = {
    boost: inlay(textures.boost),
    weapon: inlay(textures.arms),
  };
  const chunks = new Map<
    string,
    {
      kind: keyof typeof materials;
      positions: number[];
      uv: number[];
    }
  >();
  for (const pad of getTrackPickups(track)) {
    const point = ([x, z]: [number, number]) =>
      pickupPoint(track, pad, x, z, PICKUP_INSERT_HEIGHT);
    const uv = ([x, z]: [number, number]) => [
      0.5 - x / pad.width,
      0.5 + z / pad.length,
    ];
    const perimeter = pickupOutline(pad);
    const center = point([0, 0]);
    const key = `${pad.type}:${Math.floor(center.x / 256)}:${Math.floor(center.z / 256)}`;
    if (!chunks.has(key))
      chunks.set(key, { kind: pad.type, positions: [], uv: [] });
    const batch = chunks.get(key)!;
    for (let i = 0; i < perimeter.length; i++) {
      const a = perimeter[i],
        b = perimeter[(i + 1) % perimeter.length];
      batch.positions.push(
        ...center.toArray(),
        ...point(b).toArray(),
        ...point(a).toArray(),
      );
      batch.uv.push(0.5, 0.5, ...uv(b), ...uv(a));
    }
  }
  for (const chunk of chunks.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(chunk.positions, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(chunk.uv, 2));
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, materials[chunk.kind]);
    mesh.name = `track-pads-${chunk.kind}`;
    mesh.renderOrder = -1;
    scene.add(mesh);
  }
}
