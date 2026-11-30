import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACKS } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import {
  buildFinishDistrict,
  getFinishDistrictLayout,
} from "../src/finish-district.ts";
import { getWaterfrontDistricts } from "../src/course-geography.ts";
import { roadFrame, roadSurfaceEdge } from "../src/road-cross-section.ts";

for (const [index, config] of TRACKS.entries()) {
  test(`${config.name}: finish district is grounded, clears the racing corridor and culminates at the real line`, () => {
    const track = makeTrack(index);
    const terrain = createTerrain(track);
    const scene = new THREE.Scene();
    const textures = Object.fromEntries(
      ["concrete", "paint", "facade", "road"].map((key) => [
        key,
        new THREE.Texture(),
      ]),
    );
    const district = buildFinishDistrict(scene, track, textures, {
      terrain,
    });
    const samples = Array.from({ length: 1800 }, (_, i) =>
      track.frame((i / 1800) * track.length),
    );
    const nearest = (p) => {
      let best,
        distance = Infinity;
      for (const frame of samples) {
        const d = Math.hypot(frame.p.x - p.x, frame.p.z - p.z);
        if (d < distance) {
          distance = d;
          best = frame;
        }
      }
      return { frame: best, distance };
    };
    for (const foundation of district.foundations) {
      const nx = Math.ceil(foundation.width / 2),
        nz = Math.ceil(foundation.length / 2);
      for (let ix = 0; ix <= nx; ix++)
        for (let iz = 0; iz <= nz; iz++) {
          const p = foundation.center
            .clone()
            .addScaledVector(
              foundation.right,
              (ix / nx - 0.5) * foundation.width,
            )
            .addScaledVector(
              foundation.forward,
              (iz / nz - 0.5) * foundation.length,
            );
          const ground = terrain.cameraHeightAt(
            p.x,
            p.z,
            foundation.center.y + 8,
          );
          assert(
            ground >= foundation.bottom,
            "footing must intersect visible land, not hover",
          );
          assert(
            ground <= foundation.deck,
            "land must not penetrate the spectator deck",
          );
          if (config.name === "VESPER CIRCUIT")
            assert(
              ground > terrain.heightAt(p.x, p.z),
              "spectator foundation is seated on the occupied podium roof",
            );
          const { frame, distance } = nearest(p);
          assert(
            distance > frame.width + 4,
            "full foundation must clear the racing deck and barrier",
          );
          if (track.config.name === "PALM BREAKER") {
            const side = Math.sign(p.clone().sub(frame.p).dot(frame.right));
            for (const [
              start,
              end,
              branch,
              gallerySide,
            ] of getWaterfrontDistricts(track)) {
              if (branch !== 0) continue;
              assert(
                !(side === gallerySide && frame.u >= start && frame.u <= end),
                "finish stands cannot duplicate an occupied waterfront gallery",
              );
            }
          }
        }
    }
    // Check each built box, not merely its building's nominal centre. Low scenery
    // must remain outside the deck; the finish header alone crosses above it.
    for (const body of district.bodies) {
      const matrix = body.group.matrixWorld.clone().multiply(body.matrix);
      for (const x of [-0.5, 0, 0.5])
        for (const z of [-0.5, 0, 0.5]) {
          const p = new THREE.Vector3(x, -0.5, z).applyMatrix4(matrix);
          const { frame, distance } = nearest(p);
          if (distance <= frame.width + 1)
            assert(
              p.y > frame.p.y + 12,
              "finish architecture must leave the fast racing sightline clear",
            );
        }
    }
    for (const distance of [300, 160, 60]) {
      const frame = roadFrame(track, track.finishS - distance);
      const crest = roadSurfaceEdge(frame, -1);
      const group = scene.getObjectByName(`finish-approach-${distance}`);
      const crestLocal = group.worldToLocal(crest.clone());
      const approach = district.bodies.filter((body) => body.group === group);
      assert(
        approach.length > 5,
        "distance board, footing and lettering remain",
      );
      for (const { matrix } of approach)
        for (const x of [-0.5, 0.5]) {
          const point = new THREE.Vector3(x, -0.5, 0).applyMatrix4(matrix);
          assert(
            point.x < crestLocal.x,
            "entire distance board is beyond the bank",
          );
        }
      const [foot] = approach;
      const bottom = group.localToWorld(
        new THREE.Vector3(0, -0.5, 0).applyMatrix4(foot.matrix),
      );
      assert(
        bottom.y < terrain.cameraHeightAt(bottom.x, bottom.z, crest.y + 8),
        "the distance board's footing reaches visible ground",
      );
    }
    assert.equal(
      scene.getObjectByName("finish-line-portal"),
      undefined,
      "the dynamic board is the only finish arch",
    );
    assert.equal(
      scene.getObjectByName("timing-line-stripe").userData.finishS,
      track.finishS,
    );
    assert(
      district.root.userData.spectators > 0,
      "final sector needs an occupied spectator district",
    );
    let crowdBatches = 0;
    scene.traverse((object) => {
      if (object.name === "spectators") crowdBatches++;
    });
    assert.equal(
      crowdBatches,
      getFinishDistrictLayout(track).length,
      "crowd rendering stays instanced per cullable straight section",
    );
    const start = track.finishGridStartS;
    const end = track.finishS;
    const checker = scene.getObjectByName("finish-straight-checker");
    assert(checker, "checkers belong in the road, not only on finish signs");
    const ray = new THREE.Raycaster();
    for (let i = 0; i < 9; i++) {
      const f = track.frame(start + ((i + 0.3) * (end - start)) / 9);
      ray.set(
        f.p.clone().add(new THREE.Vector3(0, 10, 0)),
        new THREE.Vector3(0, -1, 0),
      );
      const hit = ray.intersectObject(checker)[0];
      assert(
        hit && Math.abs(hit.point.y - f.p.y - 0.035) < 0.02,
        "checkerboard follows every grid row and ends at the timing plane",
      );
    }
    ray.set(
      track.frame(start - 5).p.add(new THREE.Vector3(0, 10, 0)),
      new THREE.Vector3(0, -1, 0),
    );
    assert.equal(
      ray.intersectObject(checker).length,
      0,
      "approach asphalt stays unpainted",
    );
    let crowdTriangles = 0;
    scene.traverse((object) => {
      if (object.name === "spectators")
        crowdTriangles += (object.geometry.index.count / 3) * object.count;
    });
    assert(
      crowdTriangles <= district.root.userData.spectators * 2,
      "long-straight crowd density must not multiply box-body triangle cost",
    );
    const before = scene.getObjectByName("spectators").instanceMatrix.version;
    district.update(5);
    district.update(6);
    assert.equal(
      scene.getObjectByName("spectators").instanceMatrix.version,
      before,
      "cheering cannot upload every spectator transform per frame",
    );
    const geometries = new Set(),
      materials = new Set();
    scene.traverse((object) => {
      if (object.isInstancedMesh) object.dispose();
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    terrain.geometries.forEach((geometry) => geometry.dispose());
  });
}
