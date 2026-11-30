import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { Race, SPEED_CLASSES } from "../src/race.ts";
import { craftSupport } from "../src/contacts.ts";
import { createTerrain } from "../src/terrain.ts";
import { HOVER_REACH } from "../src/hover-support.ts";
import { projectRoad, roadHeight } from "../src/road-projection.ts";
import { railBounds } from "../src/rail-profile.ts";
import {
  hasRoadBarrier,
  roadEdgeProfile,
  roadFrame,
  roadPoint,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";
import { getTrackPickups, pickupPoint, crossesPickup } from "../src/pickups.ts";

function bends(track) {
  const frames = Array.from({ length: 500 }, (_, i) => {
    const s = (i / 500) * track.length;
    return { s, ...track.frame(s) };
    // branch 0 is only a reference line between separated fork decks, not a
    // surface on which the physical rail/hover fixtures can place a racer.
  }).filter(
    (f) =>
      f.u <= track.config.split[0] ||
      f.u >= track.config.split[1] ||
      track.bounds(f.s, 0).connected,
  );
  return [
    frames.reduce((a, b) => (a.bank > b.bank ? a : b)),
    frames.reduce((a, b) => (a.bank < b.bank ? a : b)),
  ].filter((f) => Math.abs(f.bank) > 0.04);
}

const structuralGuards = [
  [0.2155, 0], // Palm Breaker canal bridge
  [0.8225, -1], // Monsoon pressure conduit
  [0.797, -1], // Whiteout snowbridge
  [0.2015, 0], // Solar Array tunnel
  [0.2625, -1], // Faultline BORE
  [0.8195, 1], // Cinderline elevated branch
  [0.1385, 0], // Noctilucent canal bridge
  [0.301, 1], // Vesper podium crossing
];

const neutral = { throttle: false, steer: 0, air: 0 };

function placeRacer(race, f, branch, x) {
  race.countdown = 0;
  const p = race.player;
  p.s = p.contactS = f.u * race.track.length;
  p.branch = branch;
  p.gate =
    Math.floor(((p.s - race.track.finishS) / race.track.length) * 32) + 1;
  p.yaw = Math.atan2(f.tangent.x, f.tangent.z);
  p.pitch = -Math.asin(f.tangent.y);
  p.position.copy(f.p).addScaledVector(f.right, x);
  p.position.y += 2.2;
  return p;
}

function openBends(track) {
  const frames = Array.from({ length: 500 }, (_, i) =>
    roadFrame(track, (i * track.length) / 500),
  ).filter(
    (f) =>
      (f.u < track.config.split[0] || f.u > track.config.split[1]) &&
      !hasRoadBarrier(track, f.u, 0) &&
      [-1, 1].every((side) => roadEdgeProfile(f, side).rise > 4.2),
  );
  return [
    frames.reduce((a, b) => (a.bank > b.bank ? a : b)),
    frames.reduce((a, b) => (a.bank < b.bank ? a : b)),
  ];
}

for (const index of Object.values(TRACK_INDEX)) {
  test(`course ${index}: composed banks are smooth, inward, and absent at connected seams/jumps/start`, () => {
    const track = makeTrack(index);
    const spacing = 0.25;
    let previous = track.frame(0);
    for (let s = spacing; s < track.length; s += spacing) {
      const f = track.frame(s);
      assert(Math.abs(f.bank) <= 0.18 + 1e-12);
      assert(
        Math.abs(f.bank - previous.bank) < 0.008 * spacing,
        "no roll step between road samples",
      );
      assert(Math.abs(f.up.dot(f.right)) < 1e-10);
      assert(Math.abs(f.up.dot(f.tangent)) < 1e-10);
      assert(Math.abs(f.right.dot(f.tangent)) < 1e-10);
      if (Math.abs(f.bank) > 0.04) {
        const right = new THREE.Vector3(
          f.tangent.z,
          0,
          -f.tangent.x,
        ).normalize();
        assert(
          f.up.dot(right) * f.bank > 0,
          "road normal leans toward the turn's inside",
        );
      }
      previous = f;
    }
    for (const branch of [-1, 0, 1])
      for (let i = 0; i <= 80; i++) {
        const u =
          track.config.split[0] +
          ((track.config.split[1] - track.config.split[0]) * i) / 80;
        if (track.bounds(u * track.length, branch).connected)
          assert.equal(Math.abs(track.frame(u * track.length, branch).bank), 0);
      }
    for (const u of [
      0,
      0.99,
      ...(track.config.jump === null
        ? []
        : [
            track.config.jump - 0.018,
            track.config.jump,
            track.config.jump + 0.07,
          ]),
    ])
      assert.equal(Math.abs(track.frame(u * track.length).bank), 0);
    assert(bends(track).length >= 1, "course has a meaningful banked turn");
  });

  test(`course ${index}: open shoulders support the hull, but actual guards contact in every class`, (t) => {
    const track = makeTrack(index);
    const terrain = createTerrain(track);
    t.after(() => terrain.geometries.forEach((geometry) => geometry.dispose()));
    const corners = openBends(track);
    assert(corners[0].bank > 0.04 && corners[1].bank < -0.04);
    const [u, branch] = structuralGuards[index];
    const guard = roadFrame(track, u * track.length, branch);
    assert(hasRoadBarrier(track, u, branch));
    for (let c = 0; c < SPEED_CLASSES.length; c++) {
      for (const side of [-1, 1]) {
        for (const bend of corners) {
          const race = new Race(track, 0, "trial", c, terrain);
          const p = placeRacer(race, bend, 0, side * (bend.width - 0.4));
          p.velocity
            .copy(bend.tangent)
            .multiplyScalar(40 * race.classSpec.pace)
            .addScaledVector(bend.right, side * 30 * race.classSpec.pace);
          let supported = 0;
          let excursion = 0;
          for (let i = 0; i < 20; i++) {
            race.update(1 / 120, neutral);
            assert(p.grounded && !p.wallTouched);
            assert.equal(p.shield, 100);
            const top = race.surface.beneath(p.position, 5);
            assert(top, "a physical deck supports the climbing hull");
            if (top.bankSide === side) {
              const local = roadFrame(track, top.s);
              const base = roadPoint(
                local,
                side < 0 ? local.clipMin : local.clipMax,
                0,
              );
              const uphill = roadSurfaceEdge(local, side).sub(base).normalize();
              assert(
                Math.abs(uphill.dot(top.up)) < 0.035,
                "contact normal follows the visible bank",
              );
              supported++;
              excursion = Math.max(excursion, side * p.x - local.width);
            }
          }
          assert(
            supported >= 4 && excursion > 1,
            "craft actually rides beyond the former wall",
          );
        }

        const race = new Race(track, 0, "trial", c, terrain);
        const p = placeRacer(race, guard, branch, 0);
        assert.equal(roadEdgeProfile(guard, side).rise, 0);
        for (let i = 0; i < 4; i++) {
          const road = projectRoad(track, p.position, p.contactS, branch);
          const bounds = railBounds(p, road, p.position);
          const edge = side > 0 ? bounds.max : bounds.min;
          p.position.addScaledVector(road.right, edge - road.x - side * 0.12);
        }
        const projected = projectRoad(track, p.position, p.contactS, branch);
        assert(projected.hasBarrier);
        assert(projected.up.dot(guard.up) > 0.999);
        assert(
          Math.abs(p.position.y - roadHeight(projected, p.position) - 2.2) <
            0.08,
        );
        p.velocity
          .copy(guard.tangent)
          .multiplyScalar(45 * race.classSpec.pace)
          .addScaledVector(guard.right, side * 65 * race.classSpec.pace);
        race.update(1 / 120, neutral);
        assert(p.wallTouched, "the visible structural guard must make contact");
        assert(
          p.shield < 100 && p.grounded,
          "guard contact damages without a fall",
        );
        const contact = projectRoad(track, p.position, p.contactS, p.branch);
        const profile = railBounds(p, contact, p.position);
        assert(
          contact.x >= profile.min - 0.05 && contact.x <= profile.max + 0.05,
        );
      }
    }
  });

  test(`course ${index}: banked hover provides physical support without rotating a passive ship`, () => {
    const track = makeTrack(index);
    for (const f of bends(track))
      for (let c = 0; c < 3; c++) {
        const race = new Race(track, 0, "trial", c);
        race.countdown = 0;
        const p = race.player;
        p.position.copy(f.p).addScaledVector(f.right, f.width * 0.4);
        p.position.y += 2.2;
        p.contactS = p.s = f.s;
        p.gate = Math.floor((f.s / track.length) * 32) + 1;
        p.yaw = Math.atan2(f.tangent.x, f.tangent.z);
        p.pitch = -Math.asin(f.tangent.y);
        p.pitchRate = 0;
        const yaw = p.yaw;
        for (let i = 0; i < 24; i++)
          race.update(1 / 120, { throttle: false, steer: 0, air: 0 });
        assert.equal(
          p.yaw,
          yaw,
          "bank support must not steer or align heading",
        );
        assert.equal(p.shield, 100);
        assert(p.grounded);
        const road = projectRoad(track, p.position, p.contactS, p.branch);
        assert(
          Math.abs(p.position.y - roadHeight(road, p.position) - 2.2) < 0.5,
        );
      }
  });

  test(`course ${index}: banked pickup silhouettes sit on their real road plane`, () => {
    const track = makeTrack(index);
    const pads = getTrackPickups(track).filter(
      (p) => Math.abs(track.frame(p.s, p.branch).bank) > 0.02,
    );
    assert(pads.length > 0);
    for (const pad of pads) {
      const f = track.frame(pad.s, pad.branch),
        point = pickupPoint(track, pad, 0, 0, 0.14);
      const road = projectRoad(track, point, pad.s, pad.branch);
      assert(Math.abs(point.y - roadHeight(road, point) - 0.14 * f.up.y) < 0.2);
      const before = pickupPoint(track, pad, 0, -pad.length, 2.2);
      const after = pickupPoint(track, pad, 0, pad.length, 2.2);
      assert(crossesPickup(track, pad, before, after, pad.branch));
    }
  });
}

for (const [name, index, reversal] of [
  ["Cinderline", TRACK_INDEX.CINDERLINE, 0.205],
  ["Vesper", TRACK_INDEX.VESPER, 0.137],
]) {
  test(`${name}: driving across the bank reversal preserves hover and visible road support`, () => {
    const track = makeTrack(index);
    for (let c = 0; c < SPEED_CLASSES.length; c++) {
      const race = new Race(track, 0, "trial", c);
      race.countdown = 0;
      const p = race.player;
      const s = reversal * track.length - 25;
      const f = track.frame(s);
      p.s = p.contactS = s;
      p.gate = Math.floor((s / track.length) * 32) + 1;
      p.position.copy(f.p);
      p.position.y += 2.2;
      p.yaw = Math.atan2(f.tangent.x, f.tangent.z);
      p.pitch = -Math.asin(f.tangent.y);
      p.pitchRate = 0;
      p.velocity.copy(f.tangent).multiplyScalar(160 * race.classSpec.pace);
      // Coast for the same class-time window as SINGULARITY at higher pace.
      // This tests the same bank transition, not the next corner without steering.
      const steps = Math.min(
        48,
        Math.ceil((48 * SPEED_CLASSES[2].pace) / race.classSpec.pace),
      );
      for (let i = 0; i < steps; i++) {
        race.update(1 / 120, { throttle: false, steer: 0, air: 0 });
        assert(p.grounded, "bank reversal must support a moving racer");
        assert.equal(
          p.shield,
          100,
          "bank transition must not cause rail damage",
        );
        assert(!p.wallTouched);
        const road = projectRoad(track, p.position, p.contactS, p.branch);
        const surface = race.surface.beneath(p.position, Infinity);
        assert(surface, "the moving hull retains a physical deck beneath it");
        const clearance =
          p.position.clone().sub(surface.point).dot(surface.up) -
          craftSupport(p, surface.up);
        assert(
          clearance >= -1e-8,
          "suspension compression cannot penetrate the hull",
        );
        assert(
          p.h < HOVER_REACH,
          "the racer remains inside normal hover reach",
        );
        const visible = track.frame(road.s, p.branch);
        assert(road.up.dot(visible.up) > 0.999);
      }
      assert(
        p.contactS > reversal * track.length,
        "fixture crosses the reversal",
      );
    }
  });
}

test("banked corners cover both left and right turn directions", () => {
  const banks = Object.values(TRACK_INDEX)
    .flatMap((i) => bends(makeTrack(i)))
    .map((f) => f.bank);
  assert(banks.some((b) => b > 0.04));
  assert(banks.some((b) => b < -0.04));
});
