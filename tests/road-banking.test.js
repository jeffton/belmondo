import test from "node:test";
import { Vector3 } from "three";
import assert from "node:assert/strict";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { Race, SPEED_CLASSES } from "../src/race.ts";
import { createTerrain } from "../src/terrain.ts";
import { HOVER } from "../src/race-rules.ts";
import { roadFrame, roadSurfaceEdge } from "../src/road-cross-section.ts";
import { missileObstruction } from "../src/missile-aim.ts";
import { solveContacts } from "../src/contacts.ts";

const track = makeTrack(TRACK_INDEX.COAST);
const terrain = createTerrain(track);
const station = track.length * 0.04;
const step = 1 / 120;

function runout(speedClass, side, direction, outward) {
  const race = new Race(track, 0, "trial", speedClass, terrain);
  const racer = race.player;
  const f = roadFrame(track, station);
  const pace = race.classSpec.pace;
  race.countdown = 0;
  racer.s = racer.contactS = station;
  racer.position.copy(f.p).addScaledVector(f.right, side * (f.width - 0.5));
  racer.position.y += HOVER;
  racer.yaw = Math.atan2(direction * f.tangent.x, direction * f.tangent.z);
  racer.velocity.copy(f.tangent).multiplyScalar(direction * 98 * pace);
  racer.velocity.addScaledVector(f.right, side * outward * pace);

  let distance = 0,
    lift = 0,
    retreat = 0,
    bankRoll = 0;
  let wentAirborne = false,
    recovered = false;
  for (let i = 0; i < 120; i++) {
    race.update(step, { throttle: false, steer: 0 });
    const local = track.frame(racer.contactS);
    const excursion = racer.x * side - local.width;
    distance = Math.max(distance, excursion);
    retreat = Math.max(retreat, distance - excursion);
    bankRoll = Math.max(bankRoll, racer.bankRoll * side * direction);
    lift = Math.max(
      lift,
      racer.position.clone().sub(local.p).dot(local.up) - HOVER,
    );
    wentAirborne ||= !racer.grounded;
    assert(!racer.wallTouched, "no invisible rim before or beyond the crest");
    if (racer.recoveredThisStep) {
      recovered = true;
      break;
    }
  }
  return {
    race,
    racer,
    distance,
    lift,
    retreat,
    bankRoll,
    wentAirborne,
    recovered,
  };
}

for (let speedClass = 0; speedClass < SPEED_CLASSES.length; speedClass++) {
  test(`${SPEED_CLASSES[speedClass].name}: both banks support climbing and roll a grounded craft inward in either direction`, () => {
    for (const direction of [-1, 1]) {
      for (const side of [-1, 1]) {
        const { racer, distance, lift, retreat, bankRoll, wentAirborne } =
          runout(speedClass, side, direction, 42);
        const f = track.frame(racer.contactS);
        assert(
          distance > 4.5 && distance < 7,
          `climbed ${distance.toFixed(2)} m`,
        );
        assert(lift > 2, `rose ${lift.toFixed(2)} m on the real bank`);
        assert(!wentAirborne);
        assert(retreat > 0.5, "bank pushes back toward the lanes");
        assert(bankRoll > 0.3, "the swept hull banks into the rising shoulder");
        assert(
          racer.velocity.dot(f.tangent) * direction > 55,
          "keeps forward momentum in either direction",
        );
        assert.equal(racer.shield, 100);
      }
    }
  });
}

test("clearing an unguarded bank crest launches the craft and the visible adjoining ground recovers it", () => {
  const { race, racer, distance, lift, wentAirborne, recovered } = runout(
    0,
    1,
    1,
    52,
  );
  assert(distance > 7 && lift > 3.7);
  assert(wentAirborne && recovered);
  assert(race.events.some((event) => event.text === "GROUND IMPACT"));
  assert.equal(race.laps.length, 0);
  assert.equal(racer.gate, racer.checkpoint.gate);
});

test("a legal bank crossing earns its sector; a flight outside the crest cannot", () => {
  const gate = 3;
  const s = track.finishS + (gate * track.length) / 32;
  const f = roadFrame(track, s);
  const crest = roadSurfaceEdge(f, 1);
  for (const inside of [true, false]) {
    const race = new Race(track, 0, "trial", 0, terrain);
    const racer = race.player;
    race.countdown = 0;
    racer.s = racer.contactS = s - 2;
    racer.gate = gate;
    const crossing = crest.clone().addScaledVector(f.right, inside ? -2 : 1.5);
    crossing.y += 30;
    const top = race.surface.beneath(crossing, 50);
    assert.equal(Boolean(top), inside);
    const height = top?.point.y ?? crest.y;
    racer.position.copy(crossing).setY(height + HOVER + (inside ? 0 : 1.5));
    racer.position.addScaledVector(f.tangent, -2);
    racer.yaw = Math.atan2(f.tangent.x, f.tangent.z);
    racer.velocity.copy(f.tangent).multiplyScalar(105);
    racer.grounded = inside;
    racer.flight = !inside;
    for (let i = 0; i < 5; i++)
      race.update(step, { steer: 0, throttle: false });
    assert.equal(racer.gate, inside ? gate + 1 : gate);
  }
});

test("a tangent-aligned ship can earn a gate while straddling the bank's crest in frame space", () => {
  const race = new Race(track, 0, "trial", 0, terrain);
  race.countdown = 0;
  const p = race.player;
  const gate = 5;
  const s = track.finishS + (gate * track.length) / 32;
  const f = roadFrame(track, s);
  const planeCrossing = roadSurfaceEdge(f, 1).addScaledVector(f.right, -0.5);
  for (let i = 0; i < 6; i++) {
    const top = race.surface.beneath(
      planeCrossing.clone().setY(Infinity),
      Infinity,
    );
    assert.equal(top.bankSide, 1);
    planeCrossing.y = top.point.y + HOVER;
    planeCrossing.addScaledVector(
      f.tangent,
      -planeCrossing.clone().sub(f.p).dot(f.tangent),
    );
  }
  p.position.copy(planeCrossing).addScaledVector(f.tangent, -0.2);
  p.velocity.copy(f.tangent).multiplyScalar(100);
  p.pitch = -Math.asin(f.tangent.y);
  p.yaw = Math.atan2(f.tangent.x, f.tangent.z);
  p.gate = gate;
  p.contactS = p.s = s - 0.2;
  race.update(step, { throttle: false, steer: 0 });
  assert(p.grounded);
  assert.equal(p.gate, gate + 1);
});

test("banked craft with overlapping solid wing heights still exchange side contact", () => {
  const a = {
    craft: 0,
    yaw: 0,
    pitch: 0,
    bankRoll: Math.atan2(4.3, 7),
    position: new Vector3(3.6, 2.21, 0),
    velocity: new Vector3(-15, 0, 0),
  };
  const b = {
    ...a,
    position: new Vector3(0, 0, 0),
    velocity: new Vector3(15, 0, 0),
  };
  let impacts = 0;
  solveContacts(
    [a, b],
    () => {},
    () => impacts++,
  );
  assert(impacts > 0);
  assert(a.position.x - b.position.x > 6);
  assert(a.velocity.x > b.velocity.x);
});

test("Pulse hits a visible rival on the same bank, not only inside the original lanes", () => {
  const race = new Race(track, 0, "race", 0, terrain);
  race.countdown = 0;
  for (const [i, racer] of race.racers.entries()) {
    if (i > 1) {
      racer.eliminated = true;
      continue;
    }
    const s = station + i * 15;
    const f = track.frame(s);
    const point = f.p.clone().addScaledVector(f.right, f.width + 2);
    const surface = race.surface.beneath(
      point.clone().setY(Infinity),
      Infinity,
    );
    assert.equal(surface.bankSide, 1);
    racer.position.copy(surface.point);
    racer.position.y += HOVER;
    racer.contactS = racer.s = s;
    racer.yaw = Math.atan2(f.tangent.x, f.tangent.z);
  }
  race.player.weapon = "PULSE";
  race.fire();
  assert(race.racers[1].shield < 90);
});

test("a missile hits the bank itself but can cross freely above its crest", () => {
  const race = new Race(track, 0, "race", 0, terrain);
  const f = roadFrame(track, station);
  const start = f.p.clone().addScaledVector(f.right, f.width - 2);
  const end = roadSurfaceEdge(f, 1).addScaledVector(f.right, 2);
  const trace = (height) =>
    missileObstruction(
      race,
      start.clone().addScaledVector(f.up, height),
      end.clone().addScaledVector(f.up, height - 3.7),
    );
  assert(trace(1.5) < 1, "physical bank blocks the low shot");
  assert.equal(
    trace(6),
    Infinity,
    "no projectile-blocking wall beyond the bank",
  );
});
