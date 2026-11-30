import assert from "node:assert/strict";
import test from "node:test";
import { Race } from "../src/race.ts";
import { circuit, straight } from "./physics-fixtures.js";
import {
  chooseMissileAim,
  missileForward,
  missileObstruction,
  missileSpeed,
} from "../src/missile-aim.ts";
import { advanceOrdnance } from "../src/race-ordnance.ts";
import { TRACK_INDEX, makeTrack } from "../src/track.ts";

function grid(track = straight()) {
  const race = new Race(track);
  race.countdown = 0;
  race.pickups = [];
  race.racers = race.racers.slice(0, 3);
  race.racers.forEach((r) => (r.aiFire = Infinity));
  race.player.weapon = "MISSILE";
  return race;
}

function place(
  race,
  id,
  s,
  { lane = 0, height = 2.2, branch = 0, speed = 0 } = {},
) {
  const r = race.racers[id];
  const frame = race.track.frame(s, branch);
  r.s = r.contactS = s;
  r.branch = branch;
  r.position
    .copy(frame.p)
    .addScaledVector(frame.right, lane)
    .addScaledVector(frame.up, height);
  r.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
  r.pitch = -Math.asin(frame.tangent.y);
  r.velocity.copy(frame.tangent).multiplyScalar(speed);
  r.speed = speed;
  return r;
}

test("a better moving intercept beats a nearer offset rival; the cue and actual launch agree", () => {
  const race = grid();
  const player = place(race, 0, 980, { speed: 110 });
  place(race, 1, 1010, { lane: 7, speed: 100 });
  const ahead = place(race, 2, 1040, { speed: 120 });
  race.update(1 / 120, { throttle: 1 });
  assert.equal(race.missileTarget, ahead);
  race.fire();
  assert.equal(race.missileTarget, null);
  assert.equal(race.shots[0].target, ahead.id);
  assert.ok(
    race.shots[0].velocity.angleTo(missileForward(player)) <=
      (10 * Math.PI) / 180 + 1e-9,
  );
  for (let i = 0; i < 120 && race.shots.length; i++)
    race.update(1 / 120, { throttle: 1 });
  assert.ok(ahead.weaponHit > 0);
  assert.equal(race.racers[1].shield, 100);
});

test("selection crosses both yaw and lap wraps but rejects a different stretch at the same bearing", () => {
  const race = grid(circuit());
  const half = race.track.length / 2;
  const player = place(race, 0, half);
  player.yaw = Math.PI - 0.015;
  const target = place(race, 1, half + 35);
  place(race, 2, half - 70);
  assert.ok(target.yaw < 0);
  assert.equal(chooseMissileAim(race, player)?.target, target);
  player.yaw = Math.PI / 2;
  assert.equal(chooseMissileAim(race, player), null);
  place(race, 0, race.track.length - 18);
  place(race, 1, 20);
  place(race, 2, race.track.length - 70);
  assert.equal(chooseMissileAim(race, player)?.target, target);
  target.contactS += race.track.length * 0.43;
  assert.equal(chooseMissileAim(race, player), null);
});

test("range, missed LOS and an impossible lead invalidate the retained target", () => {
  const race = grid();
  const player = place(race, 0, 980);
  place(race, 1, 900);
  const target = place(race, 2, 1090);
  assert.ok(chooseMissileAim(race, player));
  place(race, 2, 1201);
  assert.equal(chooseMissileAim(race, player, target), null);
  place(race, 2, 1090, { speed: missileSpeed(race) + 5 });
  assert.equal(chooseMissileAim(race, player, target), null);
  place(race, 2, 1090, { lane: 22, height: 1.5 });
  player.position.y = target.position.y;
  assert.ok(missileObstruction(race, player.position, target.position) < 1);
  assert.equal(chooseMissileAim(race, player, target), null);
  place(race, 2, 1090, { lane: 3 });
  assert.equal(chooseMissileAim(race, player, target)?.target, target);
});

test("a lateral stationary rival outside physical launch assist gets no cue", () => {
  const race = grid(straight(60));
  const player = place(race, 0, 980);
  place(race, 1, 1050, { lane: 20 });
  place(race, 2, 900);
  assert.equal(chooseMissileAim(race, player), null);
  race.fire();
  assert.equal(race.shots[0].target, undefined);
});

test("separated fork decks cannot acquire a lock; connected neck does not reject the other lane", () => {
  const race = grid(circuit({ split: true }));
  const { length } = race.track;
  const player = place(race, 0, length * 0.33, { branch: -1 });
  place(race, 2, player.s - 50, { branch: -1 });
  const rival = place(race, 1, player.s + 34, { branch: 1 });
  player.yaw = Math.atan2(
    rival.position.x - player.position.x,
    rival.position.z - player.position.z,
  );
  assert.equal(chooseMissileAim(race, player), null);
  place(race, 0, length * 0.251, { branch: -1 });
  place(race, 1, player.s + 22, { branch: 1 });
  player.yaw = Math.atan2(
    rival.position.x - player.position.x,
    rival.position.z - player.position.z,
  );
  place(race, 2, player.s - 50);
  assert.equal(chooseMissileAim(race, player)?.target, rival);
});

test("projectile obstruction follows the real banked deck, rail and tunnel ceiling", () => {
  const track = makeTrack(TRACK_INDEX.FAULTLINE);
  const race = grid(track);
  const [start, end] = track.config.tunnel;
  const s = ((start + end) * track.length) / 2;
  const branch = track.config.tunnelBranches[0];
  const { p, up, right, width } = track.frame(s, branch);
  const at = (x, y) =>
    p.clone().addScaledVector(right, x).addScaledVector(up, y);
  assert.ok(missileObstruction(race, at(0, 2), at(0, -2)) < 1, "deck");
  assert.ok(missileObstruction(race, at(0, 2), at(width + 3, 2)) < 1, "rail");
  assert.ok(missileObstruction(race, at(0, 34), at(0, 45)) < 1, "bore ceiling");
});

test("solid bridge underside and outer guard shell stop shots from outside", () => {
  const race = grid();
  const { p, right, up } = race.track.frame(977);
  const at = (x, y) =>
    p.clone().addScaledVector(right, x).addScaledVector(up, y);
  assert.equal(missileObstruction(race, at(0, -3), at(0, -1)), 0.5);
  assert.ok(
    missileObstruction(race, at(19, 1), at(16, 1)) < 1,
    "the visible outer face of the bridge guard",
  );
});

test("evasion drops guidance for good; a different hull can still intercept by actual sweep", () => {
  const race = grid(straight(50));
  const player = place(race, 0, 980);
  const intended = place(race, 1, 1035);
  const crossing = place(race, 2, 1006, { lane: -18 });
  race.fire();
  const [shot] = race.shots;
  assert.equal(shot.target, intended.id);
  advanceOrdnance(race, 0.08, 0.08, new Map());
  place(race, 1, 1035, { lane: 33 });
  advanceOrdnance(race, 0.01, 0.01, new Map());
  assert.equal(shot.target, undefined);
  place(race, 1, 1044, { lane: 12 });
  const before = place(race, 2, 1026, { lane: -12 }).position.clone();
  place(race, 2, 1026, { lane: 12 });
  advanceOrdnance(race, 0.1, 0.1, new Map([[crossing, before]]));
  assert.equal(race.shots.length, 0);
  assert.ok(crossing.weaponHit > 0);
  assert.equal(intended.shield, 100);
  assert.equal(player.shield, 100);
});

test("a rival arriving later in the same tick cannot be hit after missile expiry", () => {
  const race = grid();
  place(race, 0, 980);
  const rival = place(race, 1, 982, { lane: -20 });
  place(race, 2, 900);
  race.fire();
  race.shots[0].life = 0.015 * race.classSpec.pace;
  const before = rival.position.clone();
  place(race, 1, 982);
  advanceOrdnance(
    race,
    0.1,
    0.1 * race.classSpec.pace,
    new Map([[rival, before]]),
  );
  assert.equal(race.shots.length, 0);
  assert.equal(rival.shield, 100);
});

test("blind fire cannot splash a close rival through an intervening rail", () => {
  const race = grid();
  place(race, 0, 980, { lane: 11, height: 1.4 }).yaw = Math.PI / 2;
  const rival = place(race, 1, 980, { lane: 18, height: 1.4 });
  place(race, 2, 1035);
  race.fire();
  const [shot] = race.shots;
  assert.equal(shot.target, undefined);
  advanceOrdnance(race, 0.08, 0.08, new Map());
  assert.equal(race.shots.length, 0);
  assert.equal(rival.shield, 100);
  assert.ok(shot.position.x > 15 && shot.position.x < 17);
});
