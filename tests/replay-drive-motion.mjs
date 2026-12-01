import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { localRecordKey } from "../src/records.ts";
import { LAPS_BY_CLASS } from "../src/race.ts";
import { SPEED_CLASSES } from "../src/speed-classes.ts";
import { makeTrack, TRACKS } from "../src/track.ts";
import { validateMotion } from "./helpers/drive-motion.mjs";

const report = JSON.parse(await readFile(process.argv[2], "utf8"));
assert.equal(report.scope, "drive");
assert.equal(report.cases.length, 1);
const {
  layoutId,
  speedClass,
  device,
  motionTrace,
  result,
  startingRecords,
  records,
  reloadedRecords,
} = report.cases[0];
const track = makeTrack(
  TRACKS.findIndex((config) => config.layoutId === layoutId),
);
const classSpec = SPEED_CLASSES[speedClass];
const targetLaps = LAPS_BY_CLASS[speedClass];
const interval = 1 / (30 * classSpec.pace);
const finalFrame = motionTrace.at(-1);
assert.equal(motionTrace[0].state, "race");
assert.equal(motionTrace[0].time, 0);
assert(motionTrace[0].countdown > 0);
assert.equal(finalFrame.state, "results");
assert.equal(result.state, "results");
assert.equal(result.layoutId, layoutId);
assert.equal(result.trackLength, track.length);
assert.equal(finalFrame.lap, targetLaps + 1);
assert.equal(finalFrame.time, result.time);
assert.deepEqual(finalFrame.worldPosition, result.worldPosition);
assert.equal(result.lapTimes.length, targetLaps);
assert(result.lapTimes.every((time) => time > 0));
const officialTime = result.lapTimes.reduce((a, b) => a + b, 0);
assert(Math.abs(officialTime - result.time) < 0.1);

for (let i = 1; i < motionTrace.length; i++)
  validateMotion(motionTrace[i - 1], motionTrace[i], track, interval);

const laps = result.lapTimes.map((seconds, index) => {
  const lap = index + 1;
  const frames = motionTrace.filter((frame) => frame.lap === lap);
  const separatedRoutes = new Set(
    frames
      .filter(
        (f) =>
          f.branch &&
          !track.bounds(f.progress * track.length, f.branch).connected,
      )
      .map((f) => f.branch),
  );
  if (layoutId === "coast-4-finish-end" && device === "keyboard")
    assert(
      separatedRoutes.has(lap % 2 ? -1 : 1),
      `Palm lap ${lap} missed the planned fork`,
    );
  let flight = null;
  let landing = null;
  if (track.config.jump !== null) {
    flight = frames.find((f) => !f.grounded && track.gap(f.progress));
    assert(flight, `Lap ${lap} missed the authored gap`);
    landing = frames.find(
      (f) =>
        f.time > flight.time &&
        f.grounded &&
        f.progress > track.config.jump + track.config.gapLength &&
        f.progress < track.config.sections.runway[1] + 0.015,
    );
    assert(landing, `Lap ${lap} missed the receiving apron`);
  }
  return {
    lap,
    seconds,
    separatedRoutes: [...separatedRoutes],
    flight: flight?.time,
    landing: landing?.time,
  };
});

let recordKey;
if (records) {
  const craft = result.selectedCraft;
  recordKey = localRecordKey(layoutId, craft, "trial", classSpec, targetLaps);
  assert(Math.abs(records[recordKey] - officialTime) < 0.00005);
  assert(records[recordKey] < startingRecords[recordKey]);
  assert.deepEqual(records, {
    ...startingRecords,
    [recordKey]: records[recordKey],
  });
  if (reloadedRecords) assert.deepEqual(reloadedRecords, records);
}
console.log(
  JSON.stringify(
    {
      layoutId,
      frames: motionTrace.length,
      laps,
      officialTime,
      simulationTime: result.time,
      recordKey: recordKey ?? null,
      reloadVerified: Boolean(reloadedRecords),
    },
    null,
    2,
  ),
);
