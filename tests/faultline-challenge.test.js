import { test } from "node:test";
import assert from "node:assert/strict";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { Race } from "../src/race.ts";
import { createTerrain } from "../src/terrain.ts";
import { getTrackPickups } from "../src/pickups.ts";
import { playerPilot } from "./helpers/player-pilot.js";
import { pilotInputs } from "./pilot-inputs.js";

const track = makeTrack(TRACK_INDEX.FAULTLINE);

function curvature(s) {
  const a = track.frame(s - 2);
  const b = track.frame(s + 2);
  return (
    Math.abs(
      Math.atan2(
        a.tangent.z * b.tangent.x - a.tangent.x * b.tangent.z,
        a.tangent.x * b.tangent.x + a.tangent.z * b.tangent.z,
      ),
    ) / a.p.distanceTo(b.p)
  );
}

test("FAULTLINE return sustains technical corners rather than isolated curvature spikes", () => {
  let technicalMetres = 0;
  for (let s = 0.52 * track.length; s < 0.94 * track.length; s += 3) {
    const radius = 1 / curvature(s);
    assert(
      radius >= 150,
      "physical road never substitutes a kink for a corner",
    );
    if (radius < 200)
      technicalMetres += track.frame(s).p.distanceTo(track.frame(s + 3).p);
  }
  assert(
    technicalMetres > 1000,
    "a substantial length of sustained cornering survives line cutting",
  );
  for (const u of [
    track.config.returnRoute.start,
    track.config.returnRoute.end,
  ]) {
    const before = track.frame(u * track.length - 3);
    const after = track.frame(u * track.length + 3);
    assert(
      before.tangent.angleTo(after.tangent) < 0.05,
      "retained-deck seam has continuous heading",
    );
    assert(
      Math.abs(before.tangent.y - after.tangent.y) < 0.002,
      "retained-deck seam has continuous grade",
    );
  }
});

test("curvature reports physical turning radius when authored stations are compressed", () => {
  // The return route's first bend is now a 260m sweep; these stations remain
  // on authored 175m arcs. Keep the physical-radius check off the broadened turn.
  for (const u of [0.65, 0.81]) {
    const s = u * track.length;
    const a = track.frame(s - 6).p;
    const b = track.frame(s).p;
    const c = track.frame(s + 6).p;
    const ab = b.clone().sub(a).setY(0);
    const bc = c.clone().sub(b).setY(0);
    const ac = c.clone().sub(a).setY(0);
    // Independent three-point circumcircle, using only physical deck positions.
    const oracle =
      (2 * Math.abs(ab.x * bc.z - ab.z * bc.x)) /
      (ab.length() * bc.length() * ac.length());
    assert(track.frame(s).metric < 0.8, "exercises non-unit station spacing");
    for (const branch of [-1, 0, 1]) {
      const signed = track.curvature(s, branch);
      const reported = Math.abs(signed);
      assert.equal(
        Math.sign(signed),
        Math.sign(ab.z * bc.x - ab.x * bc.z),
        "retains physical turn direction for either selected fork",
      );
      assert(
        Math.abs(reported / oracle - 1) < 0.02,
        "AI receives actual physical curvature, not station-rate curvature",
      );
      assert(
        Math.abs(1 / reported - 175) < 7,
        "the known 175m arc is not reported as a broad sweep",
      );
    }
  }
});

test("FAULTLINE runtime fork rewards fit the road and leave the flight receiver clear", () => {
  const pads = getTrackPickups(track);
  for (const branch of [-1, 1]) {
    const reachable = pads.filter(
      (pad) => pad.branch === branch || pad.branch === 0,
    );
    assert.equal(reachable.filter((pad) => pad.type === "boost").length, 3);
    assert.equal(reachable.filter((pad) => pad.type === "weapon").length, 6);
  }
  for (const pad of pads) {
    assert(
      !(pad.u >= track.config.sections.runway[0] && pad.u <= 0.515),
      "launch and receiving apron have no pickup traps",
    );
    for (const point of pad.outline) {
      const f = track.frame(pad.s, pad.branch);
      assert(
        Math.abs(point.clone().sub(f.p).dot(f.right)) < f.width,
        "whole pickup silhouette fits its real carriageway",
      );
    }
    if (pad.type === "boost" && pad.u > 0.515)
      assert(
        curvature(pad.s) < 1 / 700,
        "return boosts reward corner exits, not blind apexes",
      );
  }
});

test("FAULTLINE linked return gives legal airbrakes measurable value with the same throttle policy", (t) => {
  const terrain = createTerrain(track);
  const [shelfStart, shelfEnd] = track.config.sections.lowerShelves;
  const [, returnEnd] = track.config.sections.reclamationClimb;

  function run({ airEnabled, returnSpeed }) {
    const race = new Race(track, 1, "trial", 1, terrain);
    race.countdown = 0;
    const {
      player: r,
      classSpec: { pace },
    } = race;
    let bankFrames = 0;
    let shelfEntry = null;
    let shelfExit = null;
    let rescue = null;
    for (let step = 0; step < 120 * 150 && r.lap < 2; step++) {
      const input = playerPilot(track, r, -1, 1);
      const u = r.contactS / track.length;
      if (returnSpeed && u > shelfStart - 0.02 && u < returnEnd) {
        const target = returnSpeed * pace;
        const coupled = pilotInputs({
          throttle: input.throttle && r.speed < target + 3,
          steer: input.steer,
          air: input.airLeft - input.airRight,
          slowing: Math.min(1, Math.max(0, (r.speed - target) / 18)),
        });
        input.throttle = coupled.throttle;
        input.airLeft = Math.max(input.airLeft, coupled.airLeft);
        input.airRight = Math.max(input.airRight, coupled.airRight);
      }
      if (!airEnabled) {
        input.airLeft = input.airRight = (input.airLeft + input.airRight) / 2;
      }
      const checkpoint = r.checkpoint;
      race.update(1 / 120, input);
      assert.equal(r.wallTouched, false, "the open shelf has no hidden rail");
      if (r.recoveredThisStep) {
        assert.equal(r.contactS, checkpoint.s);
        assert.equal(r.gate, checkpoint.gate, "a fall earns no new sector");
        rescue = { u, gate: r.gate };
        break;
      }
      const nextU = r.contactS / track.length;
      if (nextU >= shelfStart) shelfEntry ??= race.time;
      if (nextU >= shelfEnd) shelfExit ??= race.time;
      if (
        nextU >= shelfStart &&
        nextU < shelfEnd &&
        r.grounded &&
        race.surface.beneath(r.position, Infinity)?.bankSide
      ) {
        bankFrames++;
      }
      race.events.length = 0;
    }
    return {
      lap: r.lap,
      gate: r.gate,
      bankFrames,
      rescue,
      shelfSeconds: shelfExit === null ? null : shelfExit - shelfEntry,
      shield: r.shield,
      seconds: race.time,
    };
  }
  try {
    const optimized = run({ airEnabled: true, returnSpeed: 112 });
    const pairedOnly = run({ airEnabled: false, returnSpeed: 112 });
    const overrun = run({ airEnabled: false });
    for (const result of [optimized, pairedOnly]) {
      assert.equal(result.rescue, null);
      assert.equal(result.lap, 2);
      assert.equal(result.gate, 33);
      assert.equal(result.shield, 100);
    }
    assert.equal(optimized.bankFrames, 0);
    assert(
      pairedOnly.bankFrames > 0,
      "without rotation the craft rides the bank",
    );
    assert(
      pairedOnly.seconds > optimized.seconds,
      "paired-only control costs lap time",
    );
    assert(
      pairedOnly.shelfSeconds > optimized.shelfSeconds,
      "paired-only control costs time on the shelves",
    );
    assert(
      overrun.rescue,
      "the uncapped paired-only run leaves the supporting surface",
    );
    assert(overrun.rescue.u > shelfStart && overrun.rescue.u < shelfEnd);
    assert(overrun.bankFrames > 0, "the overrun rides the bank before falling");
    assert.equal(overrun.lap, 1);
    assert(
      overrun.shield < optimized.shield,
      "falling still has a damage cost",
    );
    t.diagnostic(JSON.stringify({ optimized, pairedOnly, overrun }));
  } finally {
    terrain.geometries.forEach((geometry) => geometry.dispose());
  }
});
