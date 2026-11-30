import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { writeFile } from "node:fs/promises";
import { makeTrack, TRACKS } from "../src/track.ts";
import { Race, CRAFT, SPEED_CLASSES } from "../src/race.ts";
import { createTerrain } from "../src/terrain.ts";
import { sourceReceipt } from "./bank-redesign-provenance.mjs";

const [out, revision] = process.argv.slice(2);
const chosen = process.env.COURSE?.split(",").map(Number);
const classes = process.env.CLASS?.split(",").map(Number) ?? [
  ...SPEED_CLASSES.keys(),
];
const dt = 1 / 120;
const source = await sourceReceipt(process.cwd(), revision);
const result = { source, mode: "unarmed eight-NPC pack", dt, rows: [] };

function gridCheck(race) {
  assert.equal(race.position, 8);
  assert.equal(race.lapCount, [3, 4, 5, 5][race.speedClass]);
  assert.equal(new Set(race.racers.map((racer) => racer.s)).size, 8);
  assert(
    race.racers.every(
      (racer) =>
        racer.shield === 100 &&
        racer.lap === 1 &&
        racer.contactS === racer.checkpoint.s,
    ),
  );
  assert(race.racers.slice(1).every((racer) => racer.s > race.player.s));
  return race.racers.map((racer) => {
    const contact = race.surface.beneath(racer.position, 8);
    assert(racer.grounded && contact?.branch === 0);
    return {
      s: racer.s,
      x: racer.x,
      grounded: racer.grounded,
      world: racer.position.toArray(),
      surfaceY: contact.point.y,
    };
  });
}

function drivePack(race) {
  const grid = gridCheck(race);
  race.player.id = 8;
  for (const racer of race.racers) racer.aiFire = Infinity;
  assert.deepEqual(
    race.racers.map((r) => r.id).sort(),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
  const count = race.racers.map((racer) => ({
    id: racer.id,
    rails: 0,
    rescues: 0,
    air: 0,
    forks: Object.create(null),
  }));
  const max = race.countdown + (race.lapCount + 1) * 160;
  const start = performance.now();
  let steps = 0;
  while (!race.complete && steps < Math.ceil(max / dt)) {
    race.update(dt, {});
    steps++;
    if (race.countdown !== 0) continue;
    for (const [i, racer] of race.racers.entries()) {
      const c = count[i];
      if (c.stopped) continue;
      c.rails += Number(!!racer.wallTouched);
      c.rescues += Number(!!racer.recoveredThisStep);
      c.stopped = racer.finished || racer.eliminated;
      if (c.stopped) continue;
      c.air += Number(!racer.grounded);
      const branch = racer.branch;
      c.forks[branch] = (c.forks[branch] ?? 0) + 1;
    }
    race.events.length = 0;
  }
  const stats = race.racers.map((racer, i) => ({
    ...count[i],
    lap: racer.lap,
    finish: racer.finishTime ?? null,
    eliminated: racer.eliminated,
    station: racer.contactS,
    shield: racer.shield,
    finalPosition: racer.finalPosition,
  }));
  return {
    grid,
    complete: race.complete,
    finishers: race.finishers.length,
    packMs: performance.now() - start,
    raceSeconds: race.time,
    steps,
    stats,
  };
}

for (const [index, { name }] of TRACKS.entries()) {
  if (chosen && !chosen.includes(index)) continue;
  const track = makeTrack(index);
  const start = performance.now();
  const terrain = createTerrain(track);
  const simulation = terrain.simulation ?? terrain;
  const terrainMs = performance.now() - start;
  try {
    for (const speedClass of SPEED_CLASSES.keys()) {
      for (const craft of CRAFT.keys())
        gridCheck(new Race(track, craft, "race", speedClass, simulation));
    }
    for (const speedClass of classes) {
      assert(SPEED_CLASSES[speedClass]);
      const race = new Race(track, 0, "race", speedClass, simulation);
      const row = { index, name, speedClass, terrainMs, ...drivePack(race) };
      result.rows.push(row);
      await writeFile(out, JSON.stringify(result, null, 2));
      console.log(
        JSON.stringify({
          name,
          speedClass,
          terrainMs,
          packMs: row.packMs,
          finishers: row.finishers,
          rails: row.stats.map((r) => r.rails),
          rescues: row.stats.map((r) => r.rescues),
        }),
      );
    }
  } finally {
    terrain.geometries.forEach((geometry) => geometry.dispose());
  }
}
await writeFile(out, JSON.stringify(result, null, 2));
assert.equal(
  result.rows.length,
  (chosen?.length ?? TRACKS.length) * classes.length,
);
for (const row of result.rows) {
  assert(
    row.complete && row.finishers === 8,
    row.name + " expected all eight AI drivers to finish",
  );
  assert.deepEqual(
    row.stats.map((r) => r.finalPosition).sort(),
    [1, 2, 3, 4, 5, 6, 7, 8],
  );
}
