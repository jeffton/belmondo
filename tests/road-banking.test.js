import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import { createTerrain } from "../src/terrain.ts";
import { Race, SPEED_CLASSES } from "../src/race.ts";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import {
  roadDeckStrips,
  roadEdgeProfile,
  roadFrame,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";

const track = makeTrack(TRACK_INDEX.COAST);
const terrain = createTerrain(track);
const step = 1 / 120;
const canal = 0.215 * track.length;
// Per-tick traces captured independently from immutable 965fb5b (live release 3dbdaf7).
const baseline = [
  "1328f8ce441036f84f1f09c4277c57c71967813d57aaf5cb779e65c9b6c5b3fc",
  "d74196ae6978e8ccdd6bb509ed22b5d43fb6c0d0fec2271533a97c3595a30313",
  "264c2c56c82fee63f03fef42f76f5a1e81c067110f9b8f3e579d927d751b1fb7",
  "b1cae8818f4dc11d1b84db7b0205b9f8b2d7a639eab2d26d2f35c2c2cec580c3",
];

function replay(speedClass, direction, side, speed, offset, altitude = 2.2) {
  const race = new Race(track, 1, "trial", speedClass, terrain.simulation);
  race.countdown = 0;
  const p = race.player;
  const start = canal + offset * direction;
  const f = track.frame(start);
  p.position.copy(f.p).addScaledVector(f.right, side * (f.width - 4));
  p.position.y += altitude;
  p.yaw =
    Math.atan2(f.tangent.x * direction, f.tangent.z * direction) +
    0.1 * side * direction;
  p.pitch = -Math.asin(f.tangent.y * direction);
  p.s = p.contactS = start;
  p.gate = Math.floor(((start - track.finishS) / track.length) * 32) + 1;
  p.velocity
    .copy(f.tangent)
    .multiplyScalar(direction * speed)
    .addScaledVector(f.right, side * 5);
  p.speed = speed;
  p.flight = altitude > 2.2;
  p.grounded = !p.flight;
  const trace = [];
  let contact = false;
  let offDeck = false;
  let recovered = false;
  for (let i = 0; i < 240; i++) {
    race.update(step, {
      throttle: true,
      steer: side * direction,
      air: side * direction,
    });
    trace.push([
      ...[
        ...p.position.toArray(),
        ...p.velocity.toArray(),
        p.yaw,
        p.pitch,
        p.s,
        p.contactS,
        p.shield,
      ].map((value) => value.toFixed(6)),
      p.grounded,
      p.wallTouched,
      p.recoveredThisStep,
      p.eliminated,
      p.gate,
      race.events.map((event) => [event.kind, event.text]),
    ]);
    race.events.length = 0;
    contact ||= p.wallTouched;
    if (!race.surface.beneath(p.position.clone().setY(Infinity), Infinity))
      offDeck = true;
    if (p.recoveredThisStep) {
      recovered = true;
      break;
    }
  }
  return { trace, contact, offDeck, recovered };
}

function compareClass(speedClass) {
  const hash = createHash("sha256");
  for (const direction of [-1, 1]) {
    for (const side of [-1, 1]) {
      for (const speed of [130, 180]) {
        for (const offset of [-85, -57, 45]) {
          const proof = replay(speedClass, direction, side, speed, offset);
          hash.update(JSON.stringify(proof));
          assert(
            proof.contact,
            `true guard contact: direction ${direction}, side ${side}, speed ${speed}, offset ${offset}`,
          );
          if (direction === 1 || speed === 130) {
            assert(
              !proof.offDeck && !proof.recovered,
              "normal race steering cannot fly through the bridge guard",
            );
          }
        }
      }
    }
  }
  const airborne = replay(speedClass, 1, 1, 130, 0, 8.2);
  hash.update(JSON.stringify(airborne));
  assert(
    airborne.offDeck && airborne.recovered,
    "a high crest overflight still reaches real terrain",
  );
  assert(!airborne.contact, "an already-airborne ship clears the finite guard");
  return hash.digest("hex");
}

for (const [index, speedClass] of SPEED_CLASSES.entries()) {
  test(`Palm canal bridge ${speedClass.name}: exact legacy approach, impact, exit and true overflight`, () => {
    assert.equal(compareClass(index), baseline[index]);
  });
}

test("the visual outer slopes extend past, but do not enlarge, the legacy racing deck", () => {
  const s = 0.04 * track.length;
  const a = roadFrame(track, s);
  const b = roadFrame(track, s + 4);
  const strips = [...roadDeckStrips(track, a, b)];
  const race = new Race(track, 0, "trial", 0, terrain.simulation);
  for (const side of [-1, 1]) {
    const edge = roadEdgeProfile(a, side);
    assert(Math.abs(edge.x) > a.width && Math.abs(edge.toe) < a.width);
    assert(
      Math.abs(Math.abs(edge.x - edge.toe) - 7) < 1e-7,
      "the single visual panel straddles the original contact boundary",
    );
    assert(edge.rise > 3, "the planar visual embankment remains substantial");
    assert(strips.some((strip) => strip.bankSide === side));
    const crest = roadSurfaceEdge(a, side);
    assert.equal(race.surface.beneath(crest.setY(Infinity), Infinity), null);
  }
  assert(race.surface.beneath(a.p.clone().setY(Infinity), Infinity));
});

test.after(() => terrain.geometries.forEach((geometry) => geometry.dispose()));
