import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACKS } from "../src/track.ts";
import { buildEnvironment } from "../src/environment.ts";
import { roadStructure } from "../src/road-ground-profile.ts";

for (const [index, config] of TRACKS.entries()) {
  test(`${config.name}: landscape stays below every route and buildings have land foundations`, () => {
    const track = makeTrack(index),
      scene = new THREE.Scene();
    const textures = Object.fromEntries(
      ["concrete", "road", "facade", "paint", "edge", "water"].map((k) => [
        k,
        new THREE.Texture(),
      ]),
    );
    const env = buildEnvironment(scene, track, textures);
    const surface = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const terrainMeshes = env.terrain.geometries.map(
      (geometry) => new THREE.Mesh(geometry, surface),
    );
    const down = new THREE.Vector3(0, -1, 0);
    const ray = new THREE.Raycaster();
    for (let i = 0; i < 300; i++) {
      const u = i / 300;
      for (const branch of u > config.split[0] && u < config.split[1]
        ? [-1, 1]
        : [0]) {
        const { p } = track.frame(u * track.length, branch);
        const ground = env.heightAt(p.x, p.z);
        if (ground < p.y - 3.5) continue;
        // A separate occupied BENCH can be visible far above the lower BORE.
        // Only the authored bore uses a bounded volume; open routes keep the sky check.
        const coveredBore =
          config.name === "FAULTLINE" &&
          branch === -1 &&
          roadStructure(track, u, branch) === "enclosed";
        assert(
          coveredBore,
          `terrain cannot occlude the racing deck at ${u}/${branch}`,
        );
        assert(
          env.terrain.baseHeightAt(p.x, p.z) < p.y - 3.5,
          `bore subgrade remains below the deck at ${u}`,
        );
        ray.set(p.clone().setY(p.y + 26), down);
        ray.far = 29.5;
        assert.equal(
          ray.intersectObjects(terrainMeshes).length,
          0,
          `no rendered terrain between the bore's underside and 26 wu of air at ${u}`,
        );
      }
    }
    surface.dispose();
    // The legacy tower locator is not used by the authored biome districts.
    // Their real foundations/forks/triangles are covered by the new-course tests.
    if (["PALM BREAKER", "SOLAR ARRAY", "NOCTILUCENT"].includes(config.name))
      for (let i = 0; i < 30; i++) {
        const f = track.frame((i / 30) * track.length),
          candidate = f.p
            .clone()
            .addScaledVector(f.right, (i % 2 ? -1 : 1) * 150);
        const p = env.buildingPosition(candidate);
        for (const dx of [-30, 30])
          for (const dz of [-30, 30]) {
            const ground = env.heightAt(p.x + dx, p.z + dz);
            assert(
              ground >= 0 && ground <= p.y,
              "foundation footprint is on land, below tower bottom",
            );
          }
        for (let j = 0; j < 300; j++)
          for (const branch of [-1, 1]) {
            const q = track.frame((j / 300) * track.length, branch).p;
            assert(
              Math.hypot(p.x - q.x, p.z - q.z) > 70,
              "building footprint clears all racing routes",
            );
          }
      }
    scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      o.geometry?.dispose();
      o.material?.dispose();
    });
  });
}
