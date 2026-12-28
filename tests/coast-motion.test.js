import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildCoastSkywayQuay } from "../src/coast-skyway-quay.ts";
import { createTerrain } from "../src/terrain.ts";
import { buildHinterland } from "../src/hinterland.ts";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";

const pose = (mesh, i = 0) => {
  const local = new THREE.Matrix4();
  mesh.getMatrixAt(i, local);
  return local.premultiply(mesh.matrixWorld);
};
const position = (mesh, i = 0) =>
  new THREE.Vector3().setFromMatrixPosition(pose(mesh, i));

test("Palm cabins stay upright on their axles and travel both ways while the quay runs", () => {
  const track = makeTrack(TRACK_INDEX.COAST);
  const terrain = createTerrain(track);
  const { heightAt } = terrain;
  const scene = new THREE.Scene();
  const { hoist, update } = buildCoastSkywayQuay(track, heightAt, () => {});
  scene.add(hoist);
  const env = { terrain, heightAt, animateLandmark: update };
  buildHinterland(scene, track, { concrete: null, paint: null }, env);
  const seats = scene.getObjectByName("palm-lido-gondolas");
  const rim = scene.getObjectByName("palm-rim-fabric");
  const lift = scene.getObjectByName("palm-cable-cars");
  const up = new THREE.Vector3(0, 1, 0);
  const sample = (t) => {
    env.animateLandmark(t);
    scene.updateMatrixWorld(true);
    return [position(seats), position(lift), position(hoist)];
  };
  sample(0);
  const pins = Array.from({ length: seats.count }, (_, i) =>
    rim.worldToLocal(position(seats, i)),
  );
  const start = sample(0);
  let minZ = Infinity,
    maxZ = -Infinity;
  let previous = start[1];
  for (let i = 1; i <= 360; i++) {
    const current = sample(i / 4);
    for (const [j, pin] of pins.entries()) {
      assert(
        position(seats, j).distanceTo(rim.localToWorld(pin.clone())) < 0.001,
      );
      assert(
        up.clone().transformDirection(pose(seats, j)).distanceTo(up) < 0.0001,
      );
    }
    const dz = current[1].z - previous.z;
    minZ = Math.min(minZ, dz);
    maxZ = Math.max(maxZ, dz);
    assert(
      current[1].distanceTo(previous) < 6,
      "continuous travel through stations",
    );
    previous = current[1];
    if (i === 8)
      current.forEach((point, j) => assert(point.distanceTo(start[j]) > 5));
  }
  assert(minZ < -4 && maxZ > 4, "both sides of the cable loop are served");
  assert.deepEqual(sample(0), start);
});
