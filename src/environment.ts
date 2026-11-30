import type { Track, TrackFrame } from "./track.ts";
import * as THREE from "three";
import { createTerrain } from "./terrain.ts";
import { buildForkEnvironments } from "./fork-environments.ts";
import { buildCourseGeography } from "./course-geography.ts";
import { newCourseRecipe } from "./new-course-recipes.ts";
import { buildNewTerrainSurface } from "./new-course-environments.ts";
import { mineralGroundTexture } from "./mineral-ground-texture.ts";
import { buildFaultlineEnvironment } from "./faultline-environment.ts";

export interface CircuitTextures {
  road: THREE.Texture;
  concrete: THREE.Texture;
  facade: THREE.Texture;
  paint: THREE.Texture;
  rock: THREE.Texture;
  edge: THREE.Texture;
  water: THREE.Texture;
  boost: THREE.Texture;
  arms: THREE.Texture;
  rail?: THREE.Texture;
}
export type TerrainSurface = ReturnType<typeof createTerrain>;
export interface EnvironmentSurface {
  heightAt(x: number, z: number): number;
  group: THREE.Group;
  terrain: TerrainSurface;
  bridgeAt: TerrainSurface["bridgeAt"];
  supportClearAt: TerrainSurface["supportClearAt"];
  naturalMap?: THREE.Texture;
  animateLandmark?: (time: number) => void;
  buildingPosition?: (point: THREE.Vector3) => THREE.Vector3;
}

const SEA_LEVEL = -16;

/** Authored land, earthworks and ground infrastructure share the visible surface. */
export function buildEnvironment(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  preparedTerrain?: Parameters<typeof createTerrain>[1],
): EnvironmentSurface {
  if (track.config.name === "FAULTLINE")
    return buildFaultlineEnvironment(
      scene,
      track,
      textures,
      createTerrain(track, preparedTerrain),
    );
  if (newCourseRecipe(track))
    return buildNewTerrainSurface(
      scene,
      track,
      textures,
      createTerrain(track, preparedTerrain),
    );
  const desert = track.config.name === "SOLAR ARRAY";
  const harbor = track.config.name === "NOCTILUCENT";
  const terrain = createTerrain(track, preparedTerrain);
  const { heightAt } = terrain;
  const group = new THREE.Group();
  group.name = "environment";
  scene.add(group);
  const material = (
    color: THREE.ColorRepresentation,
    map: THREE.Texture | null,
  ) => new THREE.MeshLambertMaterial({ color, map, flatShading: true });
  const concrete = material(harbor ? 0x627ba0 : 0xb6c7be, textures.concrete);
  const asphalt = material(desert ? 0x9b6153 : 0x45697a, textures.road);
  const metal = material(harbor ? 0x365d88 : 0x4e8b96, textures.facade);
  const paint = material(track.config.color, textures.paint);
  const vegetated = !desert && !harbor;
  const groundMap = mineralGroundTexture((_u, v, fold, basin) => {
    // Authored mineral beds and wet/dry masses, not per-pixel gravel.
    const stratum = Math.sin(v * (desert ? 3 : 2) + fold);
    return (
      (vegetated ? 222 : 219) +
      fold * (vegetated ? 16 : 6) +
      basin * (vegetated ? 14 : 7) -
      (desert && stratum > 0.92 ? 17 : 0) -
      (!desert && basin + fold * 0.4 < -0.5 ? (vegetated ? 20 : 8) : 0)
    );
  });
  const groundMaterial = new THREE.MeshLambertMaterial({
    vertexColors: true,
    map: groundMap,
    flatShading: true,
  });
  const ground = new THREE.Group();
  ground.name = "terrain-surface";
  for (const geometry of terrain.geometries)
    ground.add(new THREE.Mesh(geometry, groundMaterial));
  group.add(ground);

  const batches = new Map<
    string,
    { mat: THREE.Material; matrices: THREE.Matrix4[] }
  >();
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  const transform = new THREE.Object3D();
  function box(
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rotation = 0,
  ) {
    const key = `${mat.id}:${Math.floor(x / 256)}:${Math.floor(z / 256)}`;
    if (!batches.has(key)) batches.set(key, { mat, matrices: [] });
    transform.position.set(x, y, z);
    transform.scale.set(w, h, d);
    transform.rotation.set(0, rotation, 0);
    transform.updateMatrix();
    batches.get(key)!.matrices.push(transform.matrix.clone());
  }
  const clearOfRoad = (x: number, z: number, radius: number) =>
    terrain.samples.every(
      (f) => Math.hypot(x - f.p.x, z - f.p.z) > f.width + radius + 8,
    );

  // Infrastructure belongs to the actual districts, not a second floating city
  // arranged around the world origin. Small pads embed into the visible land.
  function pad(x: number, z: number, w: number, d: number) {
    const corners = [-w / 2, w / 2].flatMap((dx) =>
      [-d / 2, d / 2].map((dz) => heightAt(x + dx, z + dz)),
    );
    const low = Math.min(...corners) - 1;
    const top = Math.max(...corners, heightAt(x, z)) + 0.5;
    if (low < SEA_LEVEL + 2 || !clearOfRoad(x, z, Math.hypot(w, d) / 2))
      return null;
    box(concrete, x, (low + top) / 2, z, w, top - low, d);
    box(asphalt, x, top + 0.1, z, w - 1, 0.2, d - 1);
    return top + 0.2;
  }
  if (desert) {
    const panels = material(0x244b80, textures.facade);
    // Two differently aligned fields occupy graded shelves beside the basin.
    for (const [u, side, columns, rows] of [
      [0.17, -1, 7, 5],
      [0.72, 1, 5, 8],
    ]) {
      const f = track.frame(u * track.length);
      for (let row = 0; row < rows; row++)
        for (let col = 0; col < columns; col++) {
          const p = f.p
            .clone()
            .addScaledVector(f.right, side * (155 + col * 27))
            .addScaledVector(f.tangent, (row - rows / 2) * 30);
          const y = pad(p.x, p.z, 22, 19);
          if (y === null) continue;
          box(metal, p.x, y + 1.1, p.z, 2, 2.2, 2);
          box(
            panels,
            p.x,
            y + 2.5,
            p.z,
            20,
            0.8,
            16,
            Math.atan2(f.tangent.x, f.tangent.z),
          );
        }
    }
  } else if (harbor) {
    // Waterfront walls follow the two real canal crossings. Their tops touch
    // reclaimed land; the water stays open beneath the short race bridges.
    for (const u of [0.135, 0.5]) {
      const f = track.frame(u * track.length);
      const yaw = Math.atan2(f.tangent.x, f.tangent.z);
      for (const bank of [-1, 1])
        for (let i = -6; i <= 6; i++) {
          const p = f.p
            .clone()
            .addScaledVector(f.tangent, bank * 64)
            .addScaledVector(f.right, i * 24);
          if (!clearOfRoad(p.x, p.z, 16)) continue;
          const y = heightAt(p.x, p.z);
          const bottom = -26;
          box(concrete, p.x, (bottom + y) / 2, p.z, 24.5, y - bottom, 6, yaw);
          box(paint, p.x, y + 0.25, p.z, 22, 0.5, 6.3, yaw);
        }
    }
  }

  for (const { mat, matrices } of batches.values()) {
    const mesh = new THREE.InstancedMesh(boxGeometry, mat, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  function buildingPosition(p: THREE.Vector3) {
    const bound = terrain.extent - 60;
    const searchExtent = Math.hypot(
      Math.abs(p.x) + bound,
      Math.abs(p.z) + bound,
    );
    for (let radius = 0; radius <= searchExtent + 50; radius += 50) {
      const steps = radius === 0 ? 1 : Math.ceil((radius * Math.PI * 2) / 50);
      for (let i = 0; i < steps; i++) {
        const angle = (i / steps) * Math.PI * 2;
        const x = p.x + Math.cos(angle) * radius,
          z = p.z + Math.sin(angle) * radius;
        if (Math.abs(x) > bound || Math.abs(z) > bound) continue;
        if (!clearOfRoad(x, z, 45)) continue;
        const corners = [-30, 0, 30].flatMap((dx) =>
          [-30, 0, 30].map((dz) => heightAt(x + dx, z + dz)),
        );
        if (
          Math.min(...corners) < 0 ||
          Math.max(...corners) - Math.min(...corners) > 12
        )
          continue;
        return new THREE.Vector3(x, Math.max(...corners), z);
      }
    }
    throw new Error("No land footprint available for building placement");
  }
  buildCourseGeography(
    group,
    track,
    { ...textures, rock: groundMap },
    { heightAt, supportClearAt: terrain.supportClearAt },
  );
  buildForkEnvironments(
    group,
    track,
    { ...textures, rock: groundMap },
    terrain,
  );
  return {
    heightAt,
    buildingPosition,
    group,
    terrain,
    bridgeAt: terrain.bridgeAt,
    supportClearAt: terrain.supportClearAt,
  };
}
