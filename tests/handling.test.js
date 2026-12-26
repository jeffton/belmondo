import test from "node:test";
import assert from "node:assert/strict";
import { Race, CRAFT, SPEED_CLASSES } from "../src/race.ts";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { projectRoad } from "../src/road-projection.ts";
import { railBounds } from "../src/rail-profile.ts";
import { straight, drive } from "./physics-fixtures.js";

const dt = 1 / 120;

function rolling(speed, craft = 0) {
  const race = new Race(straight(70), craft, "trial");
  race.countdown = 0;
  race.player.velocity.z = race.player.speed = speed;
  return race;
}

test("a brake tap pivots the nose ahead of momentum, with authority from airflow", () => {
  const turns = [0, 30, 150].map((speed) => {
    const race = rolling(speed);
    const p = race.player;
    race.update(dt, { airLeft: 1 });
    const first = p.yawRate;
    drive(race, 23 * dt, { airLeft: 1 });
    const yaw = p.yaw;
    const rate = p.yawRate;
    const travel = Math.atan2(p.velocity.x, p.velocity.z);
    if (speed) {
      assert(first > 0 && first < rate * 0.5);
      assert(yaw > travel * 2 && travel > 0);
      race.update(dt, {});
      assert(p.yawRate < rate && p.yawRate > rate * 0.5);
      drive(race, 0.2, {});
      assert(p.yawRate < rate * 0.01);
    }
    return yaw;
  });
  assert.equal(turns[0], 0);
  assert(turns[2] > turns[1] * 1.8);
});

test("craft respond differently to the same slide, turn-in and throttle reapplication", () => {
  const [striker, raptor, wraith] = CRAFT.map(({ thrust, handling }, craft) => {
    const slide = rolling(191, craft);
    slide.player.velocity.x = 5;
    drive(slide, 0.2);
    const turn = rolling(150, craft);
    drive(turn, 0.1, { steer: 1 });
    const rev = rolling(150, craft),
      coast = rolling(150, craft);
    drive(rev, 0.2, {});
    drive(rev, 0.05);
    drive(coast, 0.25, {});
    return {
      drift: slide.player.velocity.x / 5,
      turn: turn.player.yawRate / handling,
      response: (rev.player.speed - coast.player.speed) / thrust,
    };
  });
  assert(
    raptor.drift > striker.drift * 1.2 && striker.drift > wraith.drift * 1.2,
  );
  assert(raptor.turn < striker.turn && striker.turn < wraith.turn);
  assert(
    raptor.response < striker.response && striker.response < wraith.response,
  );
});

test("a shallow brush sparks without taking steering away; a hard strike bites", () => {
  function approach(sideSpeed) {
    const race = rolling(150);
    const p = race.player;
    const road = projectRoad(race.track, p.position, p.s, 0);
    p.position.x = railBounds(p, road, p.position).max - 0.005;
    p.velocity.x = sideSpeed;
    race.update(dt, {});
    assert(p.wallTouched && p.shield < 100);
    assert(race.events.some((e) => e.kind === "scrape" && e.text === "IMPACT"));
    return race;
  }
  const clean = rolling(150),
    skim = approach(2),
    hard = approach(50);
  clean.update(dt, {});
  assert(skim.player.velocity.z > clean.player.velocity.z * 0.995);
  assert(skim.player.velocity.z < clean.player.velocity.z);
  assert(hard.player.velocity.z < skim.player.velocity.z * 0.9);
  assert(hard.player.shield < skim.player.shield);
  for (const race of [clean, skim, hard]) race.update(dt, { steer: -1 });
  assert.equal(skim.player.yawRate, clean.player.yawRate);
  assert(Math.abs(hard.player.yawRate) < Math.abs(skim.player.yawRate));
});

test("nose down follows a crest; nose up cushions a trough on Noctilucent", () => {
  const track = makeTrack(TRACK_INDEX.NOCTILUCENT);
  function clearance(u, pitch) {
    const race = new Race(track, 0, "trial");
    race.countdown = 0;
    const p = race.player;
    const s = u * track.length - 35;
    const f = track.frame(s);
    p.position.copy(f.p);
    p.position.y += 2.2 - 35 / 90;
    p.s = p.contactS = s;
    p.gate = Math.floor((s / track.length) * 32) + 1;
    p.yaw = Math.atan2(f.tangent.x, f.tangent.z);
    p.pitch = -Math.asin(f.tangent.y);
    p.velocity.copy(f.tangent).multiplyScalar(145);
    drive(race, 0.35, { throttle: true, pitch });
    assert(p.grounded && p.shield === 100);
    const road = track.frame(p.contactS);
    return p.position.clone().sub(road.p).dot(road.up);
  }
  assert(clearance(0.846, 1) < clearance(0.846, 0) - 0.1);
  assert(clearance(0.894, -1) > clearance(0.894, 0) + 0.1);
});

test("a misaligned landing returns one damped stroke, not another jump", () => {
  for (const pitch of [0, 0.38]) {
    const race = rolling(100);
    const p = race.player;
    p.position.y = 33.5;
    p.velocity.y = -32;
    p.pitch = pitch;
    p.grounded = false;
    p.flight = true;
    let rises = 0,
      rising = false;
    for (let i = 0; i < 180; i++) {
      race.update(dt, {});
      if (p.vy > 2 && !rising) rises++;
      rising = p.vy > 2;
      assert(p.grounded && p.shield === 100);
    }
    assert.equal(rises, pitch ? 1 : 0);
    assert.equal(race.events.filter((e) => e.kind === "land").length, 1);
    assert(Math.abs(p.position.y - (32.2 - 35 / 90)) < 0.01);
  }
});

test("a steep nose striking the deck near the hover limit cannot launch a second flight", () => {
  for (const [craft, speed] of [10, 5, 12].entries()) {
    const race = rolling(speed, craft);
    const p = race.player;
    p.position.y = 42;
    p.grounded = false;
    p.flight = true;
    drive(race, 2, {});
    assert.equal(race.events.filter((e) => e.kind === "land").length, 1);
    assert(p.grounded && p.shield === 100);
    assert(Math.abs(p.position.y - (32.2 - 35 / 90)) < 0.01);
  }
});

test("a real pad kicks along the track once without shortening or respooling TURBO", () => {
  const track = makeTrack(TRACK_INDEX.SOLAR);
  for (const speedClass of SPEED_CLASSES.keys()) {
    const race = new Race(track, 0, "trial", speedClass);
    const reference = new Race(track, 0, "trial", speedClass);
    const pad = race.pickups.find((p) => p.u === 0.968);
    const f = track.frame(pad.s);
    reference.pickups = [];
    for (const run of [race, reference]) {
      run.countdown = 0;
      const p = run.player;
      p.position.copy(pad.center).addScaledVector(f.up, 2.2);
      p.velocity.copy(f.tangent).multiplyScalar(150 * race.classSpec.pace);
      p.yaw = Math.atan2(f.tangent.x, f.tangent.z) + 0.25;
      p.s = p.contactS = pad.s;
      p.gate = 31;
      p.weapon = "TURBO";
      run.fire();
      run.update(dt, {});
    }
    const p = race.player;
    const impulse = p.velocity.clone().sub(reference.player.velocity);
    assert(impulse.length() > 5 * race.classSpec.pace);
    assert(impulse.normalize().dot(f.tangent) > 0.99999);
    assert.equal(p.speed, Math.hypot(p.velocity.x, p.velocity.z));
    assert.equal(p.surge, reference.player.surge);
    assert.equal(p.boost, reference.player.boost);
    const before = p.speed;
    race.update(dt, {});
    assert(p.speed < before + 1);
    assert.equal(race.events.filter((e) => e.kind === "boost").length, 1);
  }
});
