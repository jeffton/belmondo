import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import {
  roadDeckStrips,
  roadFrame,
  roadStations,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";
import { roadStructure } from "../src/road-ground-profile.ts";
import { createTerrain } from "../src/terrain.ts";
import {
  localClearance,
  terrainOverRoad,
} from "./helpers/visual-road-clearance.js";

const profiles = [
  [TRACK_INDEX.COAST, 0.64, 1],
  [TRACK_INDEX.MONSOON, 0.38, -1],
  [TRACK_INDEX.WHITEOUT, 0.405, -1],
  [TRACK_INDEX.SOLAR, 0.151, -1],
  [TRACK_INDEX.FAULTLINE, 0.539, -1],
  [TRACK_INDEX.CINDERLINE, 0.188, -1],
  [TRACK_INDEX.NOCTILUCENT, 0.899, 1],
];

function crownProbe(track, u, branch, side) {
  const station = roadStations(track).reduce((near, candidate) =>
    Math.abs(candidate - u) < Math.abs(near - u) ? candidate : near,
  );
  const frame = roadFrame(track, station * track.length, branch);
  const crown = roadSurfaceEdge(frame, side);
  const outside = frame.right.clone().setY(0).normalize().multiplyScalar(side);
  return {
    crown,
    at: (distance) => crown.clone().addScaledVector(outside, distance),
  };
}

function assertDeckClear(track, terrain) {
  const stations = roadStations(track);
  const { split, jump } = track.config;
  const formation = terrainOverRoad(terrain);
  for (let i = 1; i < stations.length; i++) {
    const start = stations[i - 1],
      end = stations[i],
      u = (start + end) / 2;
    if (track.gap(u)) continue;
    for (const branch of u > split[0] && u < split[1] ? [-1, 1] : [0]) {
      const a = roadFrame(track, start * track.length, branch);
      const b = roadFrame(
        track,
        end * track.length - (end === jump ? 1e-6 : 0),
        branch,
      );
      for (const strip of roadDeckStrips(track, a, b)) {
        for (let k = 0; k < strip.indices.length; k += 3) {
          const [p, q, r] = strip.indices
            .slice(k, k + 3)
            .map((v) => strip.p[v]);
          const centroid = p
            .clone()
            .add(q)
            .add(r)
            .multiplyScalar(1 / 3);
          const clearance = localClearance(
            terrain,
            formation,
            centroid,
            roadStructure(track, u, branch),
          );
          assert(
            clearance > (strip.bankSide ? -0.025 : 3.5),
            `earth enters emitted roadway at ${u}/${branch}/${strip.bankSide}: ${clearance}m`,
          );
        }
      }
    }
  }
}

test("FAULTLINE: bench earthworks leave the full lower vault open", () => {
  const track = makeTrack(TRACK_INDEX.FAULTLINE);
  const terrain = createTerrain(track);
  const formation = terrainOverRoad(terrain);
  const [start, end] = track.config.tunnel;
  for (let s = start * track.length; s < end * track.length; s += 3) {
    const frame = roadFrame(track, s, -1);
    for (const t of [-0.75, -0.5, 0, 0.5, 0.75]) {
      const p = frame.p.clone().addScaledVector(frame.right, t * frame.width);
      const floor = formation.heightAt(
        p.x,
        p.z,
        terrain.baseHeightAt(p.x, p.z),
        p.y + 44.5,
      );
      assert(
        floor < p.y,
        `upper verge breaks through vault at ${s}, offset ${t}`,
      );
    }
  }
});

test("FAULTLINE: the BORE shoulders stay open beneath the BENCH crossing", () => {
  const track = makeTrack(TRACK_INDEX.FAULTLINE);
  const terrain = createTerrain(track);
  for (let s = 0.33 * track.length; s < 0.336 * track.length; s++) {
    const frame = roadFrame(track, s, -1);
    for (const side of [-1, 1]) {
      const crown = roadSurfaceEdge(frame, side);
      const outward = frame.right
        .clone()
        .setY(0)
        .normalize()
        .multiplyScalar(side);
      for (let offset = 0; offset <= 10; offset++) {
        const p = crown.clone().addScaledVector(outward, offset);
        const rise = terrain.heightAt(p.x, p.z) - crown.y;
        assert(
          rise < 16,
          `BENCH soil rises ${rise} above BORE at ${frame.u}/${side}/${offset}`,
        );
      }
    }
  }
});

for (const [index, u, side] of profiles) {
  const track = makeTrack(index);
  test(`${track.config.name}: a true cut stands higher than the racing crown and meets its paved edge`, () => {
    const terrain = createTerrain(track);
    assertDeckClear(track, terrain);
    const { crown, at } = crownProbe(track, u, 0, side);
    const heights = [0.1, 10, 20, 35, 70].map((distance) => {
      const p = at(distance);
      return terrain.heightAt(p.x, p.z) - crown.y;
    });
    assert(Math.abs(heights[0]) < 0.3, `visible crown gap: ${heights[0]}`);
    assert(
      heights[1] > 4 && heights[3] > 10 && heights[4] > heights[3],
      `the verge never joins real uphill land: ${heights}`,
    );
    const p = at(10);
    const y = terrain.heightAt(p.x, p.z);
    const from = p.clone().setY(y + 20);
    const to = p.clone().setY(y - 20);
    const material = new THREE.MeshBasicMaterial();
    const meshes = terrain.geometries.map((g) => new THREE.Mesh(g, material));
    const ray = new THREE.Raycaster(from, new THREE.Vector3(0, -1, 0));
    const visible = ray.intersectObjects(meshes)[0];
    const sweep = terrain.sweepVisualSurface(from, to);
    assert(visible && sweep);
    assert(Math.abs(visible.point.y - y) < 1e-4);
    assert(Math.abs(sweep.point.y - y) < 1e-4);
    material.dispose();
  });
}

for (const [index, bridge, spanMiddle, branch, side, opening] of [
  [TRACK_INDEX.COAST, 0.414, 0.37, 1, 1, 90],
  [TRACK_INDEX.MONSOON, 0.075, 0.1, 0, -1, 30],
  [TRACK_INDEX.WHITEOUT, 0.815, 0.805, -1, 1, 20],
  [TRACK_INDEX.CINDERLINE, 0.852, 0.829, 1, 1, 12],
]) {
  const track = makeTrack(index);
  test(`${track.config.name}: the bank meets a closed abutment but does not fill the actual bridge opening`, () => {
    const terrain = createTerrain(track);
    const frame = track.frame(spanMiddle * track.length, branch);
    assert.equal(roadStructure(track, spanMiddle, branch), "bridge");
    assert(
      frame.p.y - terrain.heightAt(frame.p.x, frame.p.z) > opening,
      "earth blocks the bridge opening",
    );
    const stations = roadStations(track);
    const end = stations.indexOf(bridge);
    const approach = stations[end + Math.sign(bridge - spanMiddle)];
    assert.equal(roadStructure(track, approach, branch), "ground");
    const { crown, at } = crownProbe(track, approach, branch, side);
    const off = at(0.1);
    assert(
      Math.abs(terrain.heightAt(off.x, off.z) - crown.y) < 0.75,
      "crown floats before the abutment",
    );
    const face = roadFrame(track, bridge * track.length, branch);
    const midpoint = face.p.clone();
    const forward = face.tangent
      .clone()
      .setY(0)
      .normalize()
      .multiplyScalar(Math.sign(bridge - spanMiddle));
    const from = midpoint.clone().addScaledVector(forward, -2);
    const to = midpoint.clone().addScaledVector(forward, 2);
    const approachGround = Math.max(
      terrain.heightAt(from.x, from.z),
      terrain.baseHeightAt(midpoint.x, midpoint.z),
      terrain.baseHeightAt(to.x, to.z),
    );
    from.y = to.y = (midpoint.y + approachGround) / 2;
    const material = new THREE.MeshBasicMaterial();
    const meshes = terrain.geometries.map((g) => new THREE.Mesh(g, material));
    const ray = new THREE.Raycaster(from, forward, 0, 4);
    const cap = ray.intersectObjects(meshes)[0];
    const sweep = terrain.sweepVisualSurface(from, to, 0);
    for (const depth of [2.15, 2.8, 3.5]) {
      const belowSoffit = midpoint.clone().addScaledVector(face.up, -depth);
      ray.set(belowSoffit.clone().addScaledVector(forward, -2), forward);
      ray.far = 4;
      assert(
        ray.intersectObjects(meshes).length > 0,
        `a slit separates shell and terrain abutment at ${depth} m`,
      );
    }
    assert(
      cap && sweep,
      "the abutment must stop horizontal sweeps at its visible face",
    );
    assert(
      sweep.point.distanceTo(cap.point) < 0.001,
      "the visual sweep misses the rendered abutment",
    );
    material.dispose();
  });
}

for (const [index, u, bothGround] of [
  [TRACK_INDEX.MONSOON, 0.802144, true],
  [TRACK_INDEX.CINDERLINE, 0.88468, true],
  [TRACK_INDEX.NOCTILUCENT, 0.418661, false],
  [TRACK_INDEX.COAST, 0.412198, false],
]) {
  const track = makeTrack(index);
  test(`${track.config.name}: even a narrow fork median meets its paved crown`, () => {
    const terrain = createTerrain(track);
    const station = roadStations(track).reduce((near, candidate) =>
      Math.abs(candidate - u) < Math.abs(near - u) ? candidate : near,
    );
    const [a, b] = [-1, 1].map((branch) =>
      roadFrame(track, station * track.length, branch),
    );
    const crown = roadSurfaceEdge(a, a.innerSide);
    const other = roadSurfaceEdge(b, b.innerSide);
    const middle = crown.clone().lerp(other, 0.5);
    const direction = other.clone().sub(crown).setY(0).normalize();
    const near = crown.clone().addScaledVector(direction, 0.1);
    assert(!a.connected && !b.connected);
    assert(Math.abs(terrain.heightAt(near.x, near.z) - crown.y) < 0.3);
    if (bothGround)
      assert(Math.abs(terrain.heightAt(middle.x, middle.z) - middle.y) < 0.8);
  });
}

test("Vesper plazas affect visual sweeps and raised scenery height, not street foundations", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const terrain = createTerrain(track);
  const { crown, at } = crownProbe(track, 0.174, 0, 1);
  const p = at(8);
  const street = terrain.heightAt(p.x, p.z);
  assert.equal(street, 12);
  assert.equal(terrain.cameraHeightAt(p.x, p.z, crown.y - 8), street);
  assert(
    Math.abs(terrain.cameraHeightAt(p.x, p.z, crown.y + 8) - crown.y) < 0.2,
  );
  const hit = terrain.sweepVisualSurface(
    p.clone().setY(crown.y + 12),
    p.clone().setY(crown.y - 12),
  );
  assert(hit && Math.abs(hit.point.y - crown.y) < 0.2);
  assert.equal(
    terrain.sweepVisualSurface(
      p.clone().setY(crown.y - 3),
      p.clone().setY(crown.y - 9),
    ),
    null,
  );
});
