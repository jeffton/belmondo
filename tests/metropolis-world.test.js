import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACKS, TRACK_INDEX } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { vesperPodium } from "../src/vesper-podium.ts";
import { roadFrame, roadSurfaceEdge } from "../src/road-cross-section.ts";
import {
  buildMetropolis,
  clearsMetropolisRoad,
  METROPOLIS_SIGN_ATLAS,
} from "../src/metropolis-world.ts";
import { newCourseRecipe, biomeLandHeight } from "../src/new-course-recipes.ts";
import { getTrackPickups } from "../src/pickups.ts";
import { circuitSources } from "../src/light-sources.ts";
import { bakeLights } from "../src/circuit-light-volume.ts";
import { nearestLight } from "./helpers/light-volume.js";
import { createSky, paintSky } from "../src/sky.ts";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

function dispose(root) {
  const geometries = new Set(),
    materials = new Set();
  root.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.material) materials.add(o.material);
    if (o.isInstancedMesh) o.dispose();
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
}

test("VESPER has an explicit urban biome and distinct unaliased records/menu identity", () => {
  const course = TRACKS.find((c) => c.name === "VESPER CIRCUIT");
  assert(course);
  assert.equal(TRACKS.indexOf(course), TRACK_INDEX.VESPER);
  assert.equal(TRACKS.filter((c) => c.layoutId === course.layoutId).length, 1);
  const recipe = newCourseRecipe({ config: course });
  assert.equal(recipe.biome, "metropolis");
  assert.equal(biomeLandHeight(recipe, 0, 0, {}), 12);
  assert.equal(course.lighting, "night");
  assert.equal(
    course.night,
    false,
    "legacy Night route surgery stays disabled",
  );
});

test("VESPER architecture grounds on actual rendered terrain and clears banked hulls on both forks", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const terrain = createTerrain(track);
  const scene = new THREE.Scene();
  // A real map exercises the generated sign UVs and disposal ownership without
  // a browser/network dependency.
  const signMap = new THREE.DataTexture(new Uint8Array(16), 2, 2);
  buildMetropolis(
    scene,
    track,
    { concrete: null, paint: null, facade: null },
    { terrain, heightAt: terrain.heightAt },
    signMap,
  );
  const root = scene.getObjectByName("metropolis-districts");
  const { volumes, arcadeParts } = root.userData;
  assert(
    volumes.length > 150,
    `close inhabited frontage, not remote skyline: ${volumes.length}`,
  );
  for (const volume of volumes) {
    assert(
      clearsMetropolisRoad(volume, terrain.samples),
      "all route envelopes clear actual oriented building volume",
    );
    const contacts = [-1, 1].flatMap((x) =>
      [-1, 1].map((z) => {
        const p = volume.center
          .clone()
          .addScaledVector(volume.right, (x * volume.width) / 2)
          .addScaledVector(volume.forward, (z * volume.depth) / 2);
        return terrain.heightAt(p.x, p.z);
      }),
    );
    assert(
      volume.bottom < Math.min(...contacts),
      "four foundation corners embed in real terrain",
    );
    assert(
      volume.top > Math.max(...contacts),
      "occupied floors rise above ground",
    );
  }
  assert(
    root.userData.interchangeProgram.reduce(
      (length, part) => length + part.depth,
      0,
    ) >
      (track.config.split[1] - track.config.split[0]) * track.length * 0.35,
    "lower route passes through a substantial connected terminal, not just a parallel road",
  );
  for (const part of arcadeParts) {
    assert.equal(part.branch, -1, "high route stays open to the skyline");
    assert(
      clearsMetropolisRoad(part, terrain.samples),
      "arcade clears both physical road/hull envelopes",
    );
    if (part.kind === "market-column")
      assert.equal(
        part.bottom,
        terrain.heightAt(part.center.x, part.center.z) - 1,
      );
  }
  const skyline = root.getObjectByName("occupied-rooftop-foundations");
  const paving = root.getObjectByName("vesper-plaza-paving");
  for (const mesh of skyline.children) {
    const positions = mesh.geometry.attributes.position;
    for (let i = 0; i < positions.count; i += 4) {
      for (const j of [1, 2]) {
        const p = new THREE.Vector3().fromBufferAttribute(positions, i + j);
        assert(
          Math.abs(p.y - (terrain.heightAt(p.x, p.z) - 1)) < 0.001,
          "every occupied podium has street-level footings",
        );
      }
      assert(positions.getY(i) > positions.getY(i + 1));
    }
  }
  const ray = new THREE.Raycaster();
  for (const [u, branch] of [
    [0.09, 0],
    [0.52, 0],
    [0.75, 0],
    [0.32, -1],
    [0.32, 1],
  ]) {
    const frame = roadFrame(track, u * track.length, branch);
    const side = branch || 1;
    const crown = roadSurfaceEdge(frame, side);
    for (const gap of [0.2, 12, 20]) {
      const query = crown
        .clone()
        .addScaledVector(frame.right.clone().setY(0).normalize(), gap * side);
      ray.set(query.clone().setY(crown.y + 30), new THREE.Vector3(0, -1, 0));
      const [hit] = ray.intersectObject(paving, true);
      assert(
        hit && Math.abs(crown.y - hit.point.y) < 0.16,
        `street paving actually meets the crown across the ${gap} m apron at ${u}/${branch}`,
      );
    }
  }
  for (const u of [0.3, 0.34]) {
    const f = roadFrame(track, u * track.length, 1);
    const beyond = roadSurfaceEdge(f, 1).addScaledVector(f.right, 8);
    ray.set(beyond.clone().setY(f.p.y + 6), new THREE.Vector3(0, -1, 0));
    assert(
      !ray.intersectObject(paving, true).length,
      "open skywalk between occupied blocks, no platform floating underneath it",
    );
  }
  for (let i = 0; i < 500; i++) {
    const u = i / 500;
    for (const branch of u > track.config.split[0] && u < track.config.split[1]
      ? [-1, 1]
      : [0]) {
      const f = track.frame(u * track.length, branch);
      const b = track.bounds(u * track.length, branch);
      for (const lateral of [b.clipMin - 3, 0, b.clipMax + 3]) {
        const p = f.p.clone().addScaledVector(f.right, lateral);
        assert(
          p.y - terrain.heightAt(p.x, p.z) > 8,
          "city datum does not swell into rooftops",
        );
      }
    }
  }
  const lanterns = circuitSources(root.getObjectByName("vesper-lantern-glow"));
  const spill = bakeLights(lanterns);
  for (const u of [0.446, 0.484, 0.537, 0.583, 0.606]) {
    const road = track.frame(u * track.length);
    for (const lane of [-1, 0, 1]) {
      const point = road.p
        .clone()
        .addScaledVector(road.right, lane * road.width);
      const [[red, , blue], [, y]] = nearestLight(spill, point);
      assert(
        red > blue && y > 128,
        `warm overhead light reaches the deck at ${u}, lane ${lane}`,
      );
    }
  }
  spill.dispose();
  assert(root.getObjectByName("broken-neon-deck-reflections"));
  const signs = root.children.filter((o) => o.name === "vesper-municipal-sign");
  assert.equal(signs.length, 4, "all municipal signs clear the race corridor");
  for (const sign of signs) {
    assert.equal(sign.material.map, signMap);
    for (const value of sign.geometry.attributes.uv.array)
      assert(value >= 0 && value <= 1);
  }
  const instances = root.children.filter((o) => o.isInstancedMesh);
  assert(
    instances.length < 100,
    `spatial instancing budget: ${instances.length}`,
  );
  assert(root.userData.sceneryInstances < 12000);
  dispose(scene);
  terrain.geometries.forEach((g) => g.dispose());
  signMap.dispose();
});

test("Vesper skywalk entries clear a racing hull while the actual podium sides stop a sweep", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const terrain = createTerrain(track);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const walls = vesperPodium(track).walls.map(
    (g) => new THREE.Mesh(g, material),
  );
  const ray = new THREE.Raycaster();
  function wallHit(a, b) {
    const d = b.clone().sub(a);
    ray.far = d.length();
    ray.set(a, d.normalize());
    return ray.intersectObjects(walls)[0];
  }
  for (const u of [0.296, 0.306, 0.334, 0.344]) {
    for (const lateral of [-0.8, 0, 0.8]) {
      let previous;
      for (let offset = -14; offset <= 14; offset += 2) {
        const frame = roadFrame(track, u * track.length + offset, 1);
        const point = frame.p
          .clone()
          .addScaledVector(frame.right, lateral * frame.width);
        point.y += 1;
        if (previous) {
          assert(
            !wallHit(previous, point),
            `bridge end protrudes into the road at ${u}/${lateral}`,
          );
          assert.equal(terrain.sweepVisualSurface(previous, point, 0), null);
        }
        previous = point;
      }
    }
  }
  const roof = roadFrame(track, 0.52 * track.length);
  const side = roof.right.clone().setY(0).normalize();
  const a = roof.p.clone().addScaledVector(side, roof.width + 105);
  a.y -= 14;
  const b = a.clone().addScaledVector(side, -90);
  const visible = wallHit(a, b);
  const collision = terrain.sweepVisualSurface(a, b, 0);
  assert(
    visible && collision && visible.point.distanceTo(collision.point) < 0.002,
    "external podium facade and visual sweep intersect at the same point",
  );
  material.dispose();
});

test("VESPER deliberate pickup choices fit their real decks and trade branch rewards", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const pads = getTrackPickups(track);
  assert(pads.length >= 8);
  assert(pads.some((p) => p.branch === -1 && p.type === "weapon"));
  assert(pads.some((p) => p.branch === 1 && p.type === "boost"));
  for (const pad of pads) {
    assert(pad.purpose.length > 20);
    const f = track.frame(pad.s, pad.branch);
    assert(Math.abs(pad.lateral) + pad.width / 2 < f.width - 2);
    assert(!track.gap(pad.u));
  }
});

test("VESPER original 2048 full-sphere panorama has no horizontal seam and sign provenance matches asset", () => {
  const course = TRACKS[TRACK_INDEX.VESPER];
  const sky = createSky(course, course.fog);
  assert.equal(sky.image.width, 2048);
  assert.equal(sky.image.height, 1024);
  assert.equal(sky.magFilter, THREE.LinearFilter);
  assert.equal(sky.mapping, THREE.EquirectangularReflectionMapping);
  const image = paintSky(course, course.fog, 256, 128);
  for (let row = 0; row < image.height; row++) {
    const a = row * image.width * 4;
    const b = (row * image.width + image.width - 1) * 4;
    // Authored city silhouette is periodic too, not only the gradient/clouds.
    for (let channel = 0; channel < 3; channel++)
      assert(
        Math.abs(image.data[a + channel] - image.data[b + channel]) < 4,
        `sky seam row ${row}`,
      );
  }
  sky.dispose();
});

test("Vesper loads the original municipal plates with all four district labels", () => {
  const url = new URL(`../public${METROPOLIS_SIGN_ATLAS}`, import.meta.url);
  const provenance = JSON.parse(
    readFileSync(new URL("municipal-plates.provenance.json", url), "utf8"),
  );
  assert.equal(
    createHash("sha256").update(readFileSync(url)).digest("hex"),
    provenance.sha256,
  );
  assert.deepEqual(provenance.labels, [
    "VESPER",
    "NIGHT MARKET",
    "ROOF TRANSIT",
    "EAST STACK",
  ]);
});
