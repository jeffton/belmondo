import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { buildStartGantry } from "../src/start-gantry.ts";
import { makeTrack, TRACKS, TRACK_INDEX } from "../src/track.ts";
import { Race, LAPS_BY_CLASS } from "../src/race.ts";
import { createTerrain } from "../src/terrain.ts";
import { roadFrame, roadSurfaceEdge } from "../src/road-cross-section.ts";

const LAPS = LAPS_BY_CLASS[2];

function assertPostLightingVisible(assembly, courseName) {
  const approach = new THREE.Vector3(0, 0, 1).transformDirection(
    assembly.matrixWorld,
  );
  const ray = new THREE.Raycaster(undefined, approach, 0, 4);
  for (const [name, height] of [
    ["coral", 4],
    ["mint", 2],
  ]) {
    const inlays = assembly.children.filter(
      (mesh) => mesh.name === `grid-signal-post-${name}`,
    );
    assert.equal(inlays.length, 2);
    for (const inlay of inlays) {
      assert.equal(inlay.scale.y, height, "light keeps its authored length");
      for (const y of [-0.48, 0, 0.48]) {
        ray.ray.origin
          .copy(inlay.localToWorld(new THREE.Vector3(0, y, 0)))
          .addScaledVector(approach, -3);
        const [hit] = ray.intersectObjects(assembly.children);
        assert(
          hit?.object === inlay,
          `${courseName}: full ${name} inlay is visible on approach`,
        );
      }
    }
  }
}

function luminance(hex) {
  const channels = hex.match(/[a-f\d]{2}/gi).map((part) => {
    const channel = parseInt(part, 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

// Canvas recording keeps this lifecycle/contrast check independent of a GPU.
test("physical start signal stays dark and legible across real countdown boundaries", async () => {
  const originalDocument = globalThis.document;
  const originalImage = globalThis.Image;
  const operations = [];
  const context = new Proxy(
    {
      fillRect(...args) {
        operations.push({ kind: "rect", args, color: this.fillStyle });
      },
      fillText(text, ...args) {
        operations.push({ kind: "text", text, args, color: this.fillStyle });
      },
      drawImage() {
        operations.push({ kind: "image", filter: this.filter });
      },
    },
    { get: (target, key) => (key in target ? target[key] : () => {}) },
  );
  globalThis.document = {
    createElement: () => ({ getContext: () => context }),
    fonts: { load: async () => [] },
  };
  globalThis.Image = class {
    set src(value) {
      queueMicrotask(() => this.onload());
    }
  };
  try {
    const scene = new THREE.Scene();
    const coast = makeTrack(TRACK_INDEX.COAST);
    const signal = buildStartGantry(
      scene,
      coast,
      createTerrain(coast).cameraHeightAt,
    );
    await Promise.resolve();
    await Promise.resolve();
    const display = signal.assembly.getObjectByName("grid-signal-display");
    assert.equal(display.material.toneMapped, false);
    const placement = display.position.clone();
    const resources = signal.assembly.children.map((mesh) => ({
      mesh,
      geometry: mesh.geometry,
      material: mesh.material,
      texture: mesh.material.map,
    }));
    const stages = [
      [{ countdown: 3.2, time: 0 }, "READY"],
      [{ countdown: 3, time: 0 }, "3"],
      [{ countdown: 2, time: 0 }, "2"],
      [{ countdown: 1, time: 0 }, "1"],
      [{ countdown: 0, time: 0 }, "GO"],
      [{ countdown: 0, time: 1.2, player: { lap: 1 } }, "LAP 1"],
      [{ countdown: 0, time: 40, player: { lap: 2 } }, "LAP 2"],
      [{ countdown: 0, time: 100, player: { lap: LAPS } }, `LAP ${LAPS}`],
      [
        { countdown: 0, time: 120, player: { lap: LAPS + 1 }, finished: true },
        "FINISH",
      ],
    ];
    for (const [race] of stages) race.lapCount = LAPS;
    for (const [race, expected] of stages) {
      operations.length = 0;
      const originalRace = structuredClone(race);
      signal.update(race);
      assert.deepEqual(race, originalRace);
      const background = operations.find(
        (op) => op.kind === "rect" && op.args[2] === 1024 && op.args[3] === 256,
      );
      assert.ok(background, `stage ${expected} repaints the board`);
      assert.ok(
        luminance(background.color) < 0.025,
        `stage ${expected} has a dark panel`,
      );
      const inset = operations.find(
        (op) => op.kind === "rect" && op.args[0] === 283,
      );
      const glyph = operations.find(
        (op) => op.kind === "text" && op.text === expected,
      );
      assert.ok(glyph, `actual countdown displays ${expected}`);
      const contrast =
        (luminance(glyph.color) + 0.05) / (luminance(inset.color) + 0.05);
      assert.ok(contrast >= 4.5, `${expected} contrast ${contrast.toFixed(2)}`);
      if (!expected.startsWith("LAP") && expected !== "FINISH")
        assert.ok(
          operations.find(
            (op) =>
              op.kind === "image" && op.filter === "brightness(0) invert(1)",
          ),
        );
      assert.ok(display.position.equals(placement));
      const version = display.material.map.version;
      signal.update(race);
      assert.equal(
        display.material.map.version,
        version,
        "unchanged stage reuses its texture",
      );
    }
    signal.update({ countdown: 2, time: 0 });
    operations.length = 0;
    signal.update({ countdown: 2, time: 0 }, true);
    assert.ok(operations.find((op) => op.kind === "text" && op.text === "B/"));
    // Production Race objects, seeded just before a timing gate: these are
    // bounded CPU transition fixtures, not claims of complete human-driven laps.
    for (let course = 0; course < TRACKS.length; course++) {
      const race = new Race(makeTrack(course), 0, "trial");
      race.countdown = 0;
      race.time = 10;
      const player = race.player;
      const terrain = createTerrain(race.track);
      const courseSignal = buildStartGantry(
        scene,
        race.track,
        terrain.cameraHeightAt,
      );
      const { assembly } = courseSignal;
      assembly.updateMatrixWorld(true);
      const frame = roadFrame(race.track, race.track.finishS);
      const footings = assembly.children.filter(
        (mesh) => mesh.name === "grid-signal-footing",
      );
      assert.equal(footings.length, 2);
      if (race.track.config.name === "CINDERLINE")
        assert(
          footings[0].position.y + footings[0].scale.y / 2 > 6.5,
          "test exercises the raised footing",
        );
      for (const footing of footings) {
        const side = Math.sign(footing.position.x);
        const crest = assembly.worldToLocal(roadSurfaceEdge(frame, side));
        assert(
          side * (footing.position.x - crest.x) > footing.scale.x / 2,
          "the actual gantry footing clears the full racing bank",
        );
        for (const dx of [-0.5, 0, 0.5])
          for (const z of [-0.5, 0, 0.5]) {
            const bottom = footing.localToWorld(new THREE.Vector3(dx, -0.5, z));
            const top = footing.localToWorld(new THREE.Vector3(dx, 0.5, z));
            const ground = terrain.cameraHeightAt(
              bottom.x,
              bottom.z,
              frame.p.y + 13.8,
            );
            assert(
              bottom.y < ground && ground < top.y,
              `${race.track.config.name}: footing ${[bottom.y, ground, top.y]} reaches visible ground`,
            );
            if (race.track.config.name === "VESPER CIRCUIT")
              assert(
                ground > terrain.heightAt(bottom.x, bottom.z),
                "gantry is anchored to the occupied podium roof",
              );
          }
      }
      assert(
        assembly.children
          .filter((mesh) => mesh.name === "grid-signal-post")
          .every((mesh) => mesh.scale.y > 0),
      );
      assertPostLightingVisible(assembly, race.track.config.name);
      terrain.geometries.forEach((geometry) => geometry.dispose());
      let painted = [];
      const draw = (expected, demo = false) => {
        operations.length = 0;
        courseSignal.update(race, demo);
        if (operations.length) painted = [...operations];
        assert.ok(
          painted.some((op) => op.text === expected),
          expected,
        );
      };
      draw("LAP 1");
      for (let lap = 1; lap <= race.lapCount; lap++) {
        player.lap = lap;
        player.s =
          (lap - 1 + race.track.config.sections.finishStraight[0]) *
            race.track.length -
          1;
        draw(`LAP ${lap}`);
        player.s = race.track.finishS + lap * race.track.length - 100;
        draw(lap === race.lapCount ? "FINISH" : `LAP ${lap + 1}`);
        assert.equal(race.finished, false, "preview does not finish the race");
        assert.ok(
          painted.some(
            (op) => op.text === (lap === race.lapCount ? "LINE" : "NEXT"),
          ),
        );
        assert.ok(!painted.some((op) => op.text === "COMPLETE"));
        // AI progress cannot alter the player's upcoming lap/finish preview.
        const version = courseSignal.assembly.getObjectByName(
          "grid-signal-display",
        ).material.map.version;
        race.racers.push({
          lap: race.lapCount + 1,
          s: race.track.length * (race.lapCount + 1),
        });
        courseSignal.update(race);
        assert.equal(
          courseSignal.assembly.getObjectByName("grid-signal-display").material
            .map.version,
          version,
        );
        race.racers.pop();
        const s = race.track.finishS + lap * race.track.length - 1;
        const frame = race.track.frame(s);
        player.lap = lap;
        player.s = s;
        player.contactS = s;
        player.gate = lap * 32;
        player.position.copy(frame.p);
        player.position.y += 2.2;
        player.velocity.copy(frame.tangent).multiplyScalar(50);
        player.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
        for (let step = 0; step < 120 && player.lap === lap; step++)
          race.update(1 / 120, {});
        assert.equal(
          player.lap,
          lap + 1,
          `course ${course} timing gate advances player`,
        );
        assert.equal(race.finished, lap === race.lapCount);
        draw(lap === race.lapCount ? "FINISH" : `LAP ${lap + 1}`);
        assert.ok(
          painted.some(
            (op) =>
              op.text === (lap === race.lapCount ? "COMPLETE" : "CURRENT"),
          ),
        );
      }
      draw("B/", true);
      draw("FINISH");
      operations.length = 0;
      courseSignal.update(new Race(makeTrack(course), 0, "trial"));
      assert.ok(operations.some((op) => op.text === "READY"));
    }
    assert.equal(signal.assembly.children.length, resources.length);
    for (const { mesh, geometry, material, texture } of resources) {
      assert.equal(mesh.geometry, geometry, "state transitions reuse geometry");
      assert.equal(
        mesh.material,
        material,
        "state transitions reuse materials",
      );
      assert.equal(
        mesh.material.map,
        texture,
        "one canvas texture serves every state",
      );
    }
    scene.traverse((object) => {
      object.geometry?.dispose();
      object.material?.map?.dispose();
      object.material?.dispose();
    });
  } finally {
    globalThis.document = originalDocument;
    globalThis.Image = originalImage;
  }
});
