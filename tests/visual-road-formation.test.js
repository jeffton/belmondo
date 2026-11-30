import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  roadDeckStrips,
  roadEdgeProfile,
  roadFrame,
  roadStations,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";
import { roadStructure } from "../src/road-ground-profile.ts";
import { indexRoadbed } from "../src/terrain-roadbed.ts";
import { createTerrain } from "../src/terrain.ts";
import { makeTrack, TRACKS, TRACK_INDEX } from "../src/track.ts";
import { vesperPodium } from "../src/vesper-podium.ts";
import { terrainOverRoad } from "./helpers/visual-road-clearance.js";

function visualSections(track) {
  const [split, join] = track.config.split;
  const steps = roadStations(track);
  return steps.slice(1).flatMap((next, i) => {
    const u = (steps[i] + next) / 2;
    if (track.gap(u)) return [];
    return (u > split && u < join ? [-1, 1] : [0]).map((branch) => ({
      u,
      branch,
      a: roadFrame(track, steps[i] * track.length, branch),
      b: roadFrame(
        track,
        next * track.length - (next === track.config.jump ? 1e-6 : 0),
        branch,
      ),
    }));
  });
}

function indexPavement(track, sections) {
  const coordinates = [];
  for (const { a, b } of sections)
    for (const strip of roadDeckStrips(track, a, b))
      for (const i of strip.indices) coordinates.push(...strip.p[i].toArray());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(coordinates, 3),
  );
  geometry.setIndex(
    Array.from({ length: coordinates.length / 3 }, (_, i) => i),
  );
  const result = indexRoadbed([geometry]);
  geometry.dispose();
  return result;
}

for (const [i, config] of TRACKS.entries())
  test(`${config.name}: actual longitudinal crest meets land, an adjacent deck, or a true stacked fascia`, () => {
    const track = makeTrack(i),
      terrain = createTerrain(track);
    const sections = visualSections(track);
    const pavement = indexPavement(track, sections);
    const urban = i === TRACK_INDEX.VESPER;
    const terrainMesh = urban
      ? indexRoadbed([
          ...vesperPodium(track).tops,
          ...vesperPodium(track).walls,
        ])
      : terrainOverRoad(terrain);
    const failures = [];
    let surveyed = 0;
    for (const { a, b, branch, u } of sections) {
      if (roadStructure(track, u, branch) !== "ground") continue;
      for (const side of [-1, 1]) {
        if (a.connected && b.connected && side === a.innerSide) continue;
        surveyed++;
        const crestA = roadSurfaceEdge(a, side),
          crestB = roadSurfaceEdge(b, side);
        const crest = crestA.clone().lerp(crestB, 0.5);
        const along = crestB.sub(crestA).normalize();
        const outward = new THREE.Vector3(along.z, 0, -along.x)
          .normalize()
          .multiplyScalar(side);
        if (outward.dot(a.right) * side < 0) outward.negate();
        const near = crest.clone().addScaledVector(outward, 0.055);
        const { x, z } = near;
        const base = terrain.baseHeightAt(x, z);
        const ground = terrainMesh.heightAt(x, z, base, crest.y + 1);
        const otherDeck = pavement.heightAt(x, z, -Infinity, crest.y + 1);
        if (Math.max(otherDeck, ground) > crest.y - 0.9) continue;

        // At a point where two banks peel apart, the narrow splitter seats
        // below the full-width original lane instead of punching through it.
        if (branch && side === a.innerSide && side === b.innerSide) {
          const other = roadFrame(track, u * track.length, -branch);
          const opposing = roadSurfaceEdge(other, other.innerSide);
          const rise = Math.max(
            roadEdgeProfile(a, side).rise,
            roadEdgeProfile(b, side).rise,
          );
          if (
            Math.hypot(opposing.x - crest.x, opposing.z - crest.z) < 8 &&
            Math.abs(opposing.y - crest.y) < 6 &&
            ground > base &&
            ground >= crest.y - rise - 0.2
          )
            continue;
        }
        const from = near
          .clone()
          .addScaledVector(outward, 0.4)
          .setY(crest.y - 0.45);
        const to = crest.clone().addScaledVector(outward, -0.2).setY(from.y);
        const fascia = terrainMesh.sweep(from, to, 0, false);
        const headroom = i === TRACK_INDEX.WHITEOUT ? 26 : 16;
        const lower = pavement.heightAt(x, z, -Infinity, crest.y - headroom);
        if (fascia && Number.isFinite(lower)) continue;
        failures.push(
          `${u.toFixed(5)}/${branch}/${side} soil=${(ground - crest.y).toFixed(2)} road=${(otherDeck - crest.y).toFixed(2)}`,
        );
      }
    }
    assert(
      surveyed >= track.length / 5,
      "both edges of all ground spans and their forks were actually traversed",
    );
    assert.equal(failures.length, 0, failures.slice(0, 10).join("; "));
    terrain.geometries.forEach((geometry) => geometry.dispose());
  });

test("Faultline's occupied BENCH passes over the actual BORE without filling its flight envelope", () => {
  const track = makeTrack(TRACK_INDEX.FAULTLINE),
    terrain = createTerrain(track);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const meshes = terrain.geometries.map(
    (geometry) => new THREE.Mesh(geometry, material),
  );
  const ray = new THREE.Raycaster();
  let overhead = 0;
  for (let u = 0.261; u <= 0.282; u += 0.0005) {
    assert.equal(roadStructure(track, u, -1), "enclosed");
    const f = roadFrame(track, u * track.length, -1);
    for (const offset of [-0.8, 0, 0.8]) {
      const point = f.p.clone().addScaledVector(f.right, offset * f.width);
      ray.set(point.clone().setY(point.y - 3.49), new THREE.Vector3(0, 1, 0));
      ray.far = 29.4;
      assert.equal(
        ray.intersectObjects(meshes).length,
        0,
        `bore terrain intrusion ${u}/${offset}`,
      );
      ray.far = 300;
      if (ray.intersectObjects(meshes).length) overhead++;
    }
  }
  assert(
    overhead > 20,
    "the upper occupied ground was not culled over the lower route",
  );
  material.dispose();
  terrain.geometries.forEach((geometry) => geometry.dispose());
});
