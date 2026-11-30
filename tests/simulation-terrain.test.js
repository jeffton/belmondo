import assert from "node:assert/strict";
import { test } from "node:test";
import { makeTrack, TRACKS } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { terrainFingerprint } from "./helpers/terrain-fingerprint.js";
import reference from "./fixtures/simulation-terrain-3dbdaf7.json" with { type: "json" };

// Captured by running terrainFingerprint against createTerrain in git archive 3dbdaf7.
for (const [index, { name }] of TRACKS.entries()) {
  test(`${name} retains the original physics heightfield and queries after worker hydration`, () => {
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
    assert.deepEqual(
      terrainFingerprint(
        track,
        hydrated.simulation,
        hydrated.prepared.simulationHeights,
        hydrated.extent,
        hydrated.step,
      ),
      reference.tracks[name],
    );
  });
}
