import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { projectRoad } from "../src/road-projection.ts";
import { getRoadSurface } from "../src/road-surface.ts";
import {
  hasRoadBarrier,
  roadDeckStrips,
  roadFrame,
  roadPoint,
  roadStations,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";
import { elevatedDesign } from "../src/elevated-structures.ts";
import { Race } from "../src/race.ts";
import { buildRoadMesh } from "../src/world-road.ts";

const track = makeTrack(TRACK_INDEX.COAST);

test("Coast's distinct routes share continuous necks and a stable progression identity", () => {
  assert.equal(track.config.layoutId, "coast-4-finish-end");
  assert.deepEqual(track.config.split, [0.285, 0.445]);
  for (const u of track.config.split) {
    const a = track.frame(u * track.length, -1),
      b = track.frame(u * track.length, 1);
    assert(a.p.distanceTo(b.p) < 0.002);
    assert(a.tangent.dot(b.tangent) > 0.9999);
    assert(track.bounds(u * track.length, -1).connected);
    assert(track.bounds(u * track.length, 1).connected);
  }
});

test("Coast has separate headland-bore and inlet-flyover itineraries, not neighbouring spline offsets", () => {
  let divergentHeadings = 0;
  for (let u = 0.345; u <= 0.39; u += 0.001) {
    const a = track.frame(u * track.length, -1),
      b = track.frame(u * track.length, 1);
    assert(
      b.p.y - a.p.y > 100,
      "different vertical journeys persist through the interior",
    );
    assert(
      Math.hypot(b.p.x - a.p.x, b.p.z - a.p.z) > 250,
      "the other road is not alongside the pilot",
    );
    const angle = a.tangent
      .clone()
      .setY(0)
      .normalize()
      .angleTo(b.tangent.clone().setY(0).normalize());
    if (angle > (25 * Math.PI) / 180) divergentHeadings++;
  }
  assert(
    divergentHeadings > 20,
    "actual driving headings differ, not just the scenery",
  );
  for (let u = 0.315; u <= 0.415; u += 0.0005) {
    for (const branch of [-1, 1]) {
      const f = track.frame(u * track.length, branch);
      assert(
        Math.abs(track.curvature(u * track.length, branch)) < 0.01,
        "no abrupt hairpin joins",
      );
      assert(
        f.metric > 0.8 && f.metric < 1.4,
        "stations remain local enough for projection and physical gates",
      );
      const p = f.p.clone().add(new THREE.Vector3(0, 2.2, 0));
      assert.equal(
        projectRoad(track, p, u * track.length, branch).branch,
        branch,
      );
    }
  }
});

test("Coast's real sea inlet, full road envelopes and broad merge apron stay unobstructed", () => {
  const terrain = createTerrain(track);
  try {
    const stations = roadStations(track);
    let banks = 0,
      guarded = 0;
    for (let i = 1; i < stations.length; i++) {
      const start = stations[i - 1],
        end = stations[i],
        u = (start + end) / 2;
      if (u < track.config.split[0] || u > 0.47) continue;
      for (const branch of u < track.config.split[1] ? [-1, 1] : [0]) {
        const a = roadFrame(track, start * track.length, branch);
        const b = roadFrame(track, end * track.length, branch);
        const inGuard = hasRoadBarrier(track, u, branch);
        const insideStructure =
          inGuard &&
          hasRoadBarrier(track, (stations[i - 2] + start) / 2, branch) &&
          hasRoadBarrier(track, (end + stations[i + 1]) / 2, branch);
        for (const strip of roadDeckStrips(track, a, b)) {
          for (let j = 0; j < strip.indices.length; j += 3) {
            const [p, q, r] = strip.indices
              .slice(j, j + 3)
              .map((k) => strip.p[k]);
            const midpoint = p
              .clone()
              .add(q)
              .add(r)
              .multiplyScalar(1 / 3);
            const points = [
              p,
              q,
              r,
              p.clone().lerp(q, 0.5),
              q.clone().lerp(r, 0.5),
              r.clone().lerp(p, 0.5),
              midpoint,
            ];
            for (const point of points) {
              const clearance = point.y - terrain.heightAt(point.x, point.z);
              assert(
                clearance >= -0.001,
                `land penetrates the actual fork/merge deck at ${u}/${branch}: ${clearance}`,
              );
              if (insideStructure) {
                assert(
                  clearance > 1,
                  `land must stay away from the unwelded guard span at ${u}/${branch}: ${clearance}`,
                );
                guarded++;
              }
            }
            if (!strip.bankSide) {
              assert(
                midpoint.y - terrain.heightAt(midpoint.x, midpoint.z) > 1,
                "the lane interior stays clear of land",
              );
            } else if (!inGuard && new THREE.Triangle(p, q, r).getArea() > 0) {
              banks++;
            }
          }
        }
      }
    }
    assert(
      guarded > 0 && banks > 0,
      "exercise separate bridge spans and open visual banks",
    );
    for (const [u, branch, side] of [
      [track.config.split[0], 0, 1],
      [elevatedDesign(track).range[0], 1, 1],
      [track.config.sections.headlandBore[0], -1, -1],
    ]) {
      const crown = roadSurfaceEdge(
        roadFrame(track, u * track.length, branch),
        side,
      );
      const emitted = new THREE.Vector3();
      assert(
        terrain.geometries.some(({ attributes: { position }, index }) => {
          for (let i = 0; i < index.count; i++) {
            emitted.fromBufferAttribute(position, index.getX(i));
            if (emitted.distanceToSquared(crown) < 0.001 ** 2) return true;
          }
          return false;
        }),
        `a rendered terrain triangle shares the visual crown at ${u}/${branch}`,
      );
    }
    const flyover = track.frame(0.37 * track.length, 1);
    assert(terrain.heightAt(flyover.p.x, flyover.p.z) < -16);
    assert(terrain.bridgeAt(0.37, 1));
    assert(
      track.frame(0.447 * track.length).width > 21,
      "a real common apron gives both approaches merge space",
    );
  } finally {
    terrain.geometries.forEach((geometry) => geometry.dispose());
  }
});

test("Coast's emitted shoulders rise outside the original suspension edge", () => {
  const scene = new THREE.Scene();
  const textures = { road: null, edge: null, concrete: null };
  const lighting = { shade: (_point, color) => color };
  const builder = buildRoadMesh(
    scene,
    track,
    roadStations(track),
    textures,
    lighting,
    performance.now(),
  );
  while (!builder.next().done) {}
  try {
    const frame = roadFrame(track, 0.46 * track.length);
    const surface = getRoadSurface(track);
    const meshes = scene.children.filter(
      (mesh) => mesh.name === "road-surface",
    );
    for (const side of [-1, 1]) {
      const edge = side < 0 ? frame.clipMin : frame.clipMax;
      const height = (x) => roadPoint(frame, x, 0);
      const inside = height(edge - side * 0.2);
      const outside = height(edge + side * 0.2);
      const suspension = (point) =>
        surface.beneath(point.clone().add(new THREE.Vector3(0, 8, 0)), 10);
      const rises = [0.2, 1.2, 2.2].map((outward) => {
        const point = height(edge + side * outward);
        const caster = new THREE.Raycaster(
          point.clone().add(new THREE.Vector3(0, 8, 0)),
          new THREE.Vector3(0, -1, 0),
          0,
          10,
        );
        const hit = caster.intersectObjects(meshes, false)[0];
        assert(hit, "emitted road triangles extend beyond the old edge");
        return hit.point.y - point.y;
      });
      assert(rises[0] > 0.5 && rises[1] > rises[0]);
      assert(
        Math.abs(rises[0] + rises[2] - 2 * rises[1]) < 0.01,
        "the emitted shoulder rises at one constant slope",
      );
      const contact = suspension(inside);
      assert(
        contact && Math.abs(contact.point.y - inside.y) < 0.03,
        "original suspension stays flat immediately inside the old edge",
      );
      assert.equal(
        suspension(outside),
        null,
        "the visible bank does not extend suspension past the old edge",
      );
    }
  } finally {
    const materials = new Set();
    scene.traverse((mesh) => {
      mesh.geometry?.dispose();
      if (mesh.material) materials.add(mesh.material);
    });
    materials.forEach((material) => material.dispose());
  }
});

test("Coast TURBO approaches earn both routes and the common merge for every craft/class", () => {
  const terrain = createTerrain(track);
  const [start, end] = track.config.split;
  const clear = (end + 0.015) * track.length;
  const expectedGate =
    Math.floor(((clear - track.finishS) / track.length) * 32) + 1;
  try {
    for (let speedClass = 0; speedClass < 3; speedClass++) {
      for (let craft = 0; craft < 3; craft++) {
        for (const branch of [-1, 1]) {
          const race = new Race(
            track,
            craft,
            "trial",
            speedClass,
            terrain.simulation,
          );
          race.countdown = 0;
          race.pickups = [];
          const racer = race.player;
          racer.id = branch < 0 ? 1 : 2;
          let fired = false;
          let merged = false;
          let gate = racer.gate;
          for (let step = 0; step < 180 * 120; step++) {
            if (!fired && racer.contactS > (start - 0.025) * track.length) {
              racer.weapon = "TURBO";
              race.fire(racer);
              fired = true;
            }
            race.update(1 / 120, {});
            assert(racer.gate >= gate && racer.gate <= gate + 1);
            gate = racer.gate;
            if (!fired) continue;
            assert.equal(racer.wallTouched, false);
            assert.equal(racer.recoveredThisStep, false);
            assert.equal(racer.shield, 100);
            if (racer.contactS >= clear) {
              assert(racer.gate >= expectedGate);
              merged = true;
              break;
            }
          }
          assert(fired && merged, `${craft}/${speedClass}/${branch}`);
        }
      }
    }
  } finally {
    terrain.geometries.forEach((geometry) => geometry.dispose());
  }
});
