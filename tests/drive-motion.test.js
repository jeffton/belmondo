import assert from "node:assert/strict";
import { test } from "node:test";
import { makeTrack } from "../src/track.ts";
import { validateMotion } from "./helpers/drive-motion.mjs";

const track = makeTrack(0);
const interval = 1 / 36;

function sample(s, time, lap = 1) {
  const frame = track.frame(s);
  return {
    state: "race",
    countdown: 0,
    time,
    frameTimestamp: time * 1000,
    lap,
    progress: frame.u,
    branch: 0,
    worldPosition: frame.p.toArray(),
    velocity: frame.tangent.multiplyScalar(110).toArray(),
  };
}

test("dense observations follow both the authored coordinate seam and the actual timing line", () => {
  validateMotion(sample(-1, 0), sample(1, interval), track, interval);
  validateMotion(
    sample(track.finishS - 1, 0),
    sample(track.finishS + 1, interval, 2),
    track,
    interval,
  );
});

test("terminal frame checks the bounded finish coast without extending the race clock", () => {
  const from = sample(track.finishS - 0.1, 0, 3);
  const terminal = {
    ...sample(track.finishS + 5.14, 1 / 120, 4),
    frameTimestamp: interval * 1000,
    state: "results",
  };
  validateMotion(from, terminal, track, interval);
  const [x, y, z] = terminal.worldPosition;
  const sideways = track
    .frame(track.finishS)
    .right.multiplyScalar(80)
    .toArray();
  const offRail = terminal.worldPosition.map((v, i) => v + sideways[i]);
  for (const [changes, error] of [
    [{ time: interval + 1 / 60 }, /skipped a driven frame/],
    [{ worldPosition: [x, y + 39, z] }, /Vertical snap/],
    [{ worldPosition: offRail }, /World-plane snap/],
  ])
    assert.throws(
      () => validateMotion(from, { ...terminal, ...changes }, track, interval),
      error,
    );
});

test("motion rejects missing frames, wrong-level snaps and distant checkpoint or rail relocations", () => {
  const from = sample(100, 0);
  const next = sample(102, interval);
  const [x, y, z] = next.worldPosition;
  for (const [changes, error] of [
    [{ time: 1.68, frameTimestamp: 1680 }, /skipped a driven frame/],
    [{ time: 0 }, /simulation did not track/],
    [{ lap: 2 }, /Lap increment did not cross/],
    [{ worldPosition: [x, y + 39, z] }, /Vertical snap/],
    [{ worldPosition: [x + 80, y, z] }, /World-plane snap/],
    [{ progress: next.progress + 0.25 }, /Station advance/],
    [{ progress: next.progress - 0.1 }, /Backwards checkpoint jump/],
  ])
    assert.throws(
      () => validateMotion(from, { ...next, ...changes }, track, interval),
      error,
    );
});
