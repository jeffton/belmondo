import assert from "node:assert/strict";
import { test } from "node:test";
import { makeTrack, TRACKS } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { vesperPodium } from "../src/vesper-podium.ts";
import {
  gridFingerprint,
  podiumFingerprint,
} from "./helpers/finish-fingerprints.js";
import {
  homeTerrainQuery,
  terrainFingerprint,
  terrainQueries,
} from "./helpers/terrain-fingerprint.js";
import fixture from "./fixtures/finish-geometry.json" with { type: "json" };
import reference from "./fixtures/simulation-terrain-3dbdaf7.json" with { type: "json" };

for (const [index, { name }] of TRACKS.entries()) {
  test(`${name}: scenery and collision terrain match the finish work and untouched land after hydration`, () => {
    const track = makeTrack(index);
    const built = createTerrain(track);
    const packed = built.prepared;
    const transferable = structuredClone(packed, {
      transfer: [packed.heights.buffer, packed.simulationHeights.buffer],
    });
    assert.notEqual(
      transferable.heights.buffer,
      transferable.simulationHeights.buffer,
    );
    const hydrated = createTerrain(track, transferable);
    const { extent, step, prepared } = hydrated;
    const { window, terrain } = fixture.tracks[name];
    assert.equal(extent, terrain.extent);
    assert.equal(step, terrain.step);
    for (const [field, expected] of Object.entries(terrain.grid)) {
      const { outside, local } = gridFingerprint(
        prepared[field],
        extent,
        step,
        terrain.region,
      );
      assert.deepEqual(outside, expected.outside, `${field} outside the work`);
      assert.deepEqual(local, expected.home, `${field} within the work`);
    }
    if (terrain.queries) {
      const local = homeTerrainQuery(track, window, terrain.region);
      assert.deepEqual(
        terrainQueries(
          track,
          hydrated.simulation,
          extent,
          (...args) => !local(...args),
        ),
        terrain.queries.outside,
      );
      assert.deepEqual(
        terrainQueries(track, hydrated.simulation, extent, local),
        terrain.queries.home,
      );
    } else {
      assert.deepEqual(
        terrainFingerprint(
          track,
          hydrated.simulation,
          prepared.simulationHeights,
          extent,
          step,
        ),
        reference.tracks[name],
      );
    }
  });
}

test("Vesper's existing podium paving and facades stay exact away from the finish", () => {
  const track = makeTrack(
    TRACKS.findIndex(({ name }) => name === "VESPER CIRCUIT"),
  );
  const { region, tops, walls } = fixture.tracks[track.config.name].podium;
  const podium = vesperPodium(track);
  assert.deepEqual(podiumFingerprint(podium.tops, region), tops);
  assert.deepEqual(podiumFingerprint(podium.walls, region), walls);
});
