import test from "node:test";
import assert from "node:assert/strict";
import { Race } from "../src/race.ts";
import { railBounds } from "../src/rail-profile.ts";
import {
  projectRoad,
  ROAD_LOOK_AHEAD,
  ROAD_LOOK_BEHIND,
} from "../src/road-projection.ts";
import { createTerrain } from "../src/terrain.ts";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import {
  hasRoadBarrier,
  roadEdgeProfile,
  roadFrame,
} from "../src/road-cross-section.ts";

test("the local road projection and the canal guard stay fixed when the anchor or lap changes", () => {
  const track = makeTrack(TRACK_INDEX.COAST);
  for (const [u, guarded] of [
    [0.0001, false],
    [0.215, true],
    [54.5 / 120, false],
    [0.9999, false],
  ]) {
    const s = u * track.length;
    const frame = track.frame(s);
    const position = frame.p.clone().addScaledVector(frame.right, 17);
    position.y += 2.2;
    const hull = { yaw: Math.atan2(frame.tangent.x, frame.tangent.z) };
    const reference = projectRoad(track, position, s, 0);
    const expected = guarded ? railBounds(hull, reference, position) : null;
    for (const lap of [-1, 0, 1]) {
      for (const shift of [-3.1, 2.3]) {
        const projected = projectRoad(
          track,
          position,
          s + lap * track.length + shift,
          0,
        );
        assert.equal(projected.hasBarrier, guarded);
        if (guarded) {
          const actual = railBounds(hull, projected, position);
          assert(Math.abs(actual.max - expected.max) < 1e-8);
          assert(Math.abs(actual.min - expected.min) < 1e-8);
        } else {
          assert(projected.point.distanceTo(reference.point) < 1e-8);
          assert(Math.abs(projected.x - reference.x) < 1e-8);
        }
      }
    }
  }
});

test("a fixed rail chord cannot admit a projection outside the local search window", () => {
  const track = makeTrack(TRACK_INDEX.COAST);
  const anchor = track.length * 0.13;
  for (const offset of [-ROAD_LOOK_BEHIND - 2, ROAD_LOOK_AHEAD + 2]) {
    const position = track.frame(anchor + offset).p;
    const projected = projectRoad(track, position, anchor, 0);
    assert(projected.s >= anchor - ROAD_LOOK_BEHIND - 1e-8);
    assert(projected.s <= anchor + ROAD_LOOK_AHEAD + 1e-8);
  }
});

function startAtEdge(t, index, u, branch, side, height = 2.2) {
  const track = makeTrack(index);
  const terrain = createTerrain(track);
  t.after(() => terrain.geometries.forEach((geometry) => geometry.dispose()));
  const race = new Race(track, 1, "trial", 2, terrain);
  race.countdown = 0;
  const racer = race.player;
  const s = u * track.length;
  const frame = roadFrame(track, s, branch);
  racer.position.copy(frame.p);
  racer.position.y += height;
  racer.s = racer.contactS = s;
  racer.branch = branch;
  racer.gate = Math.floor(((s - track.finishS) / track.length) * 32) + 1;
  racer.yaw = Math.atan2(frame.tangent.x, frame.tangent.z) + side * 0.32;
  racer.pitch = -Math.asin(frame.tangent.y);
  racer.pitchRate = 0;
  racer.velocity
    .copy(frame.tangent)
    .multiplyScalar(110)
    .addScaledVector(frame.right, side * 45);
  if (hasRoadBarrier(track, u, branch)) {
    for (let iteration = 0; iteration < 4; iteration++) {
      const road = projectRoad(track, racer.position, s, branch);
      const bounds = railBounds(racer, road, racer.position);
      const edge = side > 0 ? bounds.max : bounds.min;
      racer.position.addScaledVector(road.right, edge - road.x - side * 0.12);
    }
  } else {
    const edge = roadEdgeProfile(frame, side);
    assert(edge.rise > 0);
    racer.position.addScaledVector(frame.right, edge.x - side * 0.5);
  }
  return race;
}

for (const [name, index, u, branch] of [
  ["Vesper's first podium crossing", TRACK_INDEX.VESPER, 0.301, 1],
  ["Palm Breaker's canal bridge", TRACK_INDEX.COAST, 0.215, 0],
]) {
  test(`${name}: pressing the outside rail scrapes rather than falling through and respawning`, (t) => {
    const race = startAtEdge(t, index, u, branch, 1);
    assert(hasRoadBarrier(race.track, u, branch));
    const racer = race.player;
    const start = racer.contactS;
    let scrapes = 0;
    for (let step = 0; step < 180; step++) {
      race.update(1 / 120, { throttle: true, steer: 1, air: 1 });
      assert(!racer.recoveredThisStep, `false rescue at step ${step}`);
      assert(racer.grounded, `hover lost against a solid rail at step ${step}`);
      scrapes += Number(racer.wallTouched);
    }
    assert(scrapes > 100, "sustained pressure actually engages the barrier");
    assert(racer.contactS - start > 20, "normal forward motion continues");
    assert(racer.shield < 95, "scraping the rail still costs shield");
  });
}

for (const [label, u, guarded] of [
  ["a real bridge guard", 0.215, true],
  ["the open bank after the fork", 54.5 / 120, false],
]) {
  test(`Palm Breaker: airborne over ${label} can leave the deck and legitimately respawn`, (t) => {
    const race = startAtEdge(t, TRACK_INDEX.COAST, u, 0, 1, 8.2);
    assert.equal(hasRoadBarrier(race.track, u, 0), guarded);
    const racer = race.player;
    racer.grounded = false;
    racer.flight = true;
    let leftRoad = false;
    let recovered = false;
    for (let step = 0; step < 360; step++) {
      race.update(1 / 120, { throttle: true, steer: 1, air: 1 });
      assert(
        !racer.wallTouched,
        "an overflight is not pulled back to the face",
      );
      if (racer.recoveredThisStep) {
        recovered = true;
        break;
      }
      if (
        !race.surface.beneath(racer.position.clone().setY(Infinity), Infinity)
      ) {
        leftRoad = true;
        assert(
          !racer.grounded,
          "off-deck air is not an invisible support plane",
        );
      }
    }
    assert(leftRoad, "the hull clears the actual roadway footprint");
    assert(recovered, "an actual off-course fall costs a checkpoint return");
    assert(
      race.events.some(
        (e) => e.text === "GROUND IMPACT" || e.text === "RESCUE",
      ),
    );
    assert.equal(racer.shield, 76);
    assert.equal(racer.s, racer.checkpoint.s);
  });
}
