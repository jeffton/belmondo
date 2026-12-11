import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { buildCoralAir } from "../src/coral-air.ts";
import { buildCoastSolarPlaces } from "../src/coast-solar-places.ts";
import { buildPalmBreakerAirport } from "../src/palm-breaker-airport.ts";
import { SPEED_CLASSES } from "../src/speed-classes.ts";
import { createTerrain } from "../src/terrain.ts";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";

const track = makeTrack(TRACK_INDEX.COAST);

function departure() {
  const scene = new THREE.Scene();
  const draw = buildCoralAir(scene, track);
  const liner = scene.getObjectByName("coral-air");
  const race = {
    time: 0,
    player: { lap: 1, contactS: 0.77 * track.length },
    classSpec: SPEED_CLASSES[0],
  };
  return { scene, draw, liner, race };
}

test("Coral Air follows race time through a pause or rescue, once per lap and race", () => {
  const { draw, liner, race } = departure();
  const parked = liner.position.clone();
  draw(race, true);
  race.time = 10;
  draw(race, false);
  assert(parked.equals(liner.position));
  race.time += 3;
  draw(race, false);
  const aboveBay = liner.position.clone();
  assert(aboveBay.y > parked.y + 40);
  race.player.contactS = 0.74 * track.length;
  draw(race, false);
  assert(aboveBay.equals(liner.position));
  race.player.contactS = 0.78 * track.length;
  race.time += 1;
  draw(race, false);
  assert(liner.position.z > aboveBay.z);
  race.player.lap++;
  race.player.contactS += track.length;
  draw(race, false);
  assert(parked.equals(liner.position));
  race.time += 3;
  draw(race, false);
  assert(aboveBay.equals(liner.position));
  race.player = { ...race.player };
  race.time = 0;
  race.classSpec = SPEED_CLASSES[3];
  draw(race, false);
  race.time = 2;
  draw(race, false);
  assert(aboveBay.distanceTo(liner.position) < 1e-8);
});

test("The swept liner clears the launch rail, the airborne racing line and the terminal", () => {
  const { draw, scene, race, liner } = departure();
  const terrain = createTerrain(track);
  const environment = { terrain, heightAt: terrain.heightAt };
  const texture = new THREE.Texture();
  const places = buildCoastSolarPlaces(
    scene,
    track,
    { concrete: texture, paint: texture },
    environment,
  );
  buildPalmBreakerAirport(scene, track, environment);
  scene.updateMatrixWorld();
  const rail = liner.parent;
  const pads = places.userData.sites
    .filter((s) => s.u >= 0.785)
    .map((s) => ({
      z: rail.worldToLocal(new THREE.Vector3(...s.center)).z,
      half: s.depth / 2,
      top: s.floor + 2.7,
    }));
  const terminal = new THREE.Box3().setFromObject(
    scene.getObjectByName("palm-breaker-airport"),
    true,
  );
  const routes = terrain.samples.filter((s) => s.u < 0.77 || s.u > 0.9);
  const positions = liner.geometry.getAttribute("position");
  const hull = new THREE.Box3();
  const face = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let step = 0; step <= 15 * 60; step++) {
    race.time = step / 60;
    draw(race, false);
    liner.updateMatrix();
    hull.makeEmpty();
    for (let i = 0; i < positions.count; i += 3) {
      face.makeEmpty();
      for (let j = 0; j < 3; j++) {
        point.fromBufferAttribute(positions, i + j).applyMatrix4(liner.matrix);
        face.expandByPoint(point);
        hull.expandByPoint(point);
      }
      // TURBO with held pitch reaches y=129. Include both rails and the chase camera.
      assert(face.min.x > 26 || face.max.x < -26 || face.min.y > 135);
      if (face.min.y < 105 && face.min.x <= 86 && face.max.x >= 50) {
        for (const pad of pads) {
          if (face.max.z >= pad.z - pad.half && face.min.z <= pad.z + pad.half)
            assert(face.min.y > pad.top);
        }
      }
    }
    hull.applyMatrix4(rail.matrixWorld);
    assert(!hull.intersectsBox(terminal));
    for (const sample of routes)
      assert(hull.distanceToPoint(sample.p) > sample.width + 12);
  }
  assert(hull.min.y > Math.max(...terrain.samples.map((s) => s.p.y)) + 30);
});
