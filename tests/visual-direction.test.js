import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { CraftTrails } from "../src/craft-trails.ts";
import { buildCourseGraphics } from "../src/course-graphics.ts";
import { makeTrack, TRACKS } from "../src/track.ts";
import { roadFrame } from "../src/road-cross-section.ts";

test("CraftTrails builds finite world-space ribbons, stays silent at rest, and resets on teleport", () => {
  const scene = new THREE.Scene();
  const trails = new CraftTrails(scene, 2);
  const shipA = new THREE.Group();
  const shipB = new THREE.Group();
  const ships = [shipA, shipB];
  const racers = [
    { id: 0, craft: 0, speed: 0, boost: 0, eliminated: false },
    { id: 1, craft: 1, speed: 0, boost: 0, eliminated: false },
  ];
  const race = { racers, player: racers[0] };

  trails.update(race, ships, false, false);
  const posAttr = trails.mesh.geometry.attributes.position;
  const maxAbs = () => {
    let m = 0;
    for (let i = 0; i < posAttr.array.length; i++) {
      assert.ok(Number.isFinite(posAttr.array[i]));
      m = Math.max(m, Math.abs(posAttr.array[i]));
    }
    return m;
  };
  assert.equal(maxAbs(), 0, "stationary ships emit no trail geometry");

  racers[0].speed = 140;
  racers[1].speed = 160;
  for (let step = 0; step < 8; step++) {
    shipA.position.set(0, 2, step * 4);
    shipB.position.set(8, 2, step * 4.5);
    trails.update(race, ships, false, true);
  }
  assert.ok(maxAbs() > 10, "moving ships emit world-space plasma ribbons");

  // Teleporting beyond the discontinuity threshold must reset rather than stretch.
  shipA.position.set(500, 2, 500);
  shipB.position.set(508, 2, 500);
  trails.update(race, ships, false, true);
  assert.equal(
    maxAbs(),
    0,
    "single-frame respawn jump collapses old segments cleanly",
  );

  trails.reset();
  assert.equal(maxAbs(), 0, "explicit reset clears trail geometry");
});

test("buildCourseGraphics places overhead portals and turn chevrons clear of the racing corridor on every course", () => {
  for (let i = 0; i < TRACKS.length; i++) {
    const track = makeTrack(i);
    const scene = new THREE.Scene();
    const env = {
      terrain: {
        cameraHeightAt: (_x, _z, y) => y - 14,
      },
    };
    buildCourseGraphics(scene, track, env);
    const group = scene.getObjectByName("course-graphics");
    assert.ok(group, `${track.config.name}: course-graphics group added`);
    const steel = group.getObjectByName("course-graphics-steel");
    assert.ok(
      steel && steel.count > 0,
      `${track.config.name}: placed course graphic structures`,
    );
    const samples = [];
    const stepCount = Math.ceil(track.length / 4);
    for (let s = 0; s < stepCount; s++) {
      const u = s / stepCount;
      const split = u > track.config.split[0] && u < track.config.split[1];
      for (const branch of split ? [-1, 1] : [0]) {
        samples.push(roadFrame(track, u * track.length, branch));
      }
    }
    const m = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let k = 0; k < steel.count; k++) {
      steel.getMatrixAt(k, m);
      m.decompose(pos, quat, scale);
      assert.ok(
        Number.isFinite(pos.x) &&
          Number.isFinite(pos.y) &&
          Number.isFinite(pos.z),
        `${track.config.name}: finite structure transform`,
      );
      const bottomY = pos.y - scale.y * 0.5;
      for (const frame of samples) {
        const dx = pos.x - frame.p.x;
        const dz = pos.z - frame.p.z;
        const along = dx * frame.tangent.x + dz * frame.tangent.z;
        if (Math.abs(along) > 2.5) continue;
        const lateral = Math.abs(dx * frame.right.x + dz * frame.right.z);
        const relBottom = bottomY - frame.p.y;
        const relTop = pos.y + scale.y * 0.5 - frame.p.y;
        if (relTop < -0.5) continue;
        assert.ok(
          lateral > frame.width + 0.5 || relBottom > 8.5,
          `${track.config.name}: structure ${k} clears driving corridor (lat=${lateral.toFixed(1)}, w=${frame.width.toFixed(1)}, bottom=${relBottom.toFixed(1)})`,
        );
      }
    }
  }
});
