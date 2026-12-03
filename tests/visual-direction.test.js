import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { CraftTrails } from "../src/craft-trails.ts";
import { buildCourseGraphics } from "../src/course-graphics.ts";
import { makeTrack, TRACKS } from "../src/track.ts";
import { roadFrame } from "../src/road-cross-section.ts";
import { createTerrain } from "../src/terrain.ts";
import { vesperPodium } from "../src/vesper-podium.ts";
import { infrastructureCorridors } from "../src/racing-infrastructure.ts";

function measureRacerTrailSpanZ(trails, racerIndex) {
  const arr = trails.mesh.geometry.attributes.position.array;
  const floatsPerRacer = arr.length / 8;
  const start = racerIndex * floatsPerRacer;
  const end = start + floatsPerRacer;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = start; i < end; i += 3) {
    const x = arr[i];
    const y = arr[i + 1];
    const z = arr[i + 2];
    if (x === 0 && y === 0 && z === 0) continue;
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  return minZ <= maxZ ? maxZ - minZ : 0;
}

test("CraftTrails builds finite world-space ribbons, stays silent at rest, and resets on teleport", () => {
  const scene = new THREE.Scene();
  const trails = new CraftTrails(scene);
  const shipA = new THREE.Group();
  const shipB = new THREE.Group();
  const ships = [shipA, shipB];
  const racers = [
    { id: 0, craft: 0, speed: 0, boost: 0, eliminated: false },
    { id: 1, craft: 1, speed: 0, boost: 0, eliminated: false },
  ];
  const race = { racers, player: racers[0] };

  trails.update(race, ships, false, false);
  assert.equal(
    measureRacerTrailSpanZ(trails, 0),
    0,
    "stationary player emits no trail geometry",
  );
  assert.equal(
    measureRacerTrailSpanZ(trails, 1),
    0,
    "stationary AI emits no trail geometry",
  );

  racers[0].speed = 140;
  racers[1].speed = 160;
  for (let step = 0; step < 12; step++) {
    shipA.position.set(0, 2, step * 4);
    shipB.position.set(8, 2, step * 4.5);
    trails.update(race, ships, false, true);
  }
  assert.ok(
    measureRacerTrailSpanZ(trails, 0) > 18,
    "moving player emits world-space plasma ribbons",
  );
  assert.ok(
    measureRacerTrailSpanZ(trails, 1) > 22,
    "moving AI emits world-space plasma ribbons",
  );

  // Teleporting beyond the discontinuity threshold must reset rather than stretch.
  shipA.position.set(500, 2, 500);
  shipB.position.set(508, 2, 500);
  trails.update(race, ships, false, true);
  assert.equal(
    measureRacerTrailSpanZ(trails, 0),
    0,
    "single-frame respawn jump collapses old player segments cleanly",
  );
  assert.equal(
    measureRacerTrailSpanZ(trails, 1),
    0,
    "single-frame respawn jump collapses old AI segments cleanly",
  );

  trails.reset();
  assert.equal(
    measureRacerTrailSpanZ(trails, 0),
    0,
    "explicit reset clears trail geometry",
  );
});

test("CraftTrails preserves consistent bounded world length across 20 Hz, 30 Hz, 60 Hz, and 120 Hz", () => {
  const speed = 155;
  const durationSec = 1.5;
  const aiLengths = [];
  const playerLengths = [];

  for (const hz of [20, 30, 60, 120]) {
    const scene = new THREE.Scene();
    const trails = new CraftTrails(scene);
    const shipPlayer = new THREE.Group();
    const shipAi = new THREE.Group();
    const racers = [
      { id: 0, craft: 0, speed, boost: 0, eliminated: false },
      { id: 1, craft: 1, speed, boost: 0, eliminated: false },
    ];
    const race = { racers, player: racers[0] };
    const steps = Math.round(durationSec * hz);
    for (let i = 0; i <= steps; i++) {
      const z = (i / hz) * speed;
      shipPlayer.position.set(0, 2, z);
      shipAi.position.set(10, 2, z);
      trails.update(race, [shipPlayer, shipAi], false, false);
    }
    const pLen = measureRacerTrailSpanZ(trails, 0);
    const aLen = measureRacerTrailSpanZ(trails, 1);
    playerLengths.push({ hz, len: pLen });
    aiLengths.push({ hz, len: aLen });
    assert.ok(
      pLen >= 22 && pLen <= 27,
      `player trail length at ${hz} Hz stays bounded (${pLen.toFixed(2)} m)`,
    );
    assert.ok(
      aLen >= 27 && aLen <= 32,
      `AI trail length at ${hz} Hz stays bounded (${aLen.toFixed(2)} m)`,
    );
  }

  const aiSpread =
    Math.max(...aiLengths.map((x) => x.len)) -
    Math.min(...aiLengths.map((x) => x.len));
  const playerSpread =
    Math.max(...playerLengths.map((x) => x.len)) -
    Math.min(...playerLengths.map((x) => x.len));
  assert.ok(
    aiSpread < 0.5,
    `AI trail length invariant across 20-120 Hz (spread=${aiSpread.toFixed(3)} m)`,
  );
  assert.ok(
    playerSpread < 0.5,
    `player trail length invariant across 20-120 Hz (spread=${playerSpread.toFixed(3)} m)`,
  );
});

test("course graphics leave the road overhead open and every billboard-sized chevron points into its bend", () => {
  let totalChevrons = 0;

  for (let i = 0; i < TRACKS.length; i++) {
    const track = makeTrack(i);
    const scene = new THREE.Scene();
    const terrain = createTerrain(track);
    buildCourseGraphics(scene, track, { terrain });
    const terrainMaterial = new THREE.MeshBasicMaterial({
      side: THREE.DoubleSide,
    });
    const ground = [
      ...terrain.geometries,
      ...(track.config.biome === "metropolis" ? vesperPodium(track).tops : []),
    ].map((geometry) => new THREE.Mesh(geometry, terrainMaterial));
    const ray = new THREE.Raycaster(
      new THREE.Vector3(),
      new THREE.Vector3(0, -1, 0),
    );
    const groundAt = (point) => {
      ray.ray.origin.copy(point).y += 500;
      return ray.intersectObjects(ground)[0]?.point.y;
    };
    const corridorClear = infrastructureCorridors(track);
    const group = scene.getObjectByName("course-graphics");
    assert.ok(group, `${track.config.name}: course-graphics group added`);
    const steel = group.getObjectByName("course-graphics-steel");
    assert.ok(
      steel && steel.count > 0,
      `${track.config.name}: placed course graphic structures`,
    );

    assert.deepEqual(
      group.children.map((mesh) => mesh.name),
      ["course-graphics-steel", "course-graphics-chevrons"],
      "only bend billboards and their posts; no overhead portals",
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
      if (k % 3 !== 0) {
        const groundY = groundAt(pos);
        assert.ok(
          bottomY <= groundY && pos.y + scale.y * 0.5 > groundY,
          `${track.config.name}: post ${k} is seated in the actual terrain`,
        );
      }
      for (const x of [-0.5, -0.25, 0, 0.25, 0.5])
        for (const y of [-0.5, 0, 0.5])
          for (const z of [-0.5, 0.5])
            assert.ok(
              corridorClear(new THREE.Vector3(x, y, z).applyMatrix4(m)),
              `${track.config.name}: structure ${k} stays clear of every deck`,
            );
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

    // Verify every rendered chevron quad sits on the OUTSIDE of the bend
    // and its +U arrow direction points INTO the upcoming turn from the approaching racer's view.
    const chevrons = group.getObjectByName("course-graphics-chevrons");
    if (chevrons) {
      const pAttr = chevrons.geometry.attributes.position;
      const uvAttr = chevrons.geometry.attributes.uv;
      const quadCount = pAttr.count / 6;
      assert.equal(
        steel.count,
        3 * quadCount,
        "one back and two posts per board",
      );
      totalChevrons += quadCount;
      for (let q = 0; q < quadCount; q++) {
        const base = q * 6;
        const v0 = new THREE.Vector3().fromBufferAttribute(pAttr, base);
        const v1 = new THREE.Vector3().fromBufferAttribute(pAttr, base + 1);
        const v2 = new THREE.Vector3().fromBufferAttribute(pAttr, base + 2);
        const v3 = new THREE.Vector3().fromBufferAttribute(pAttr, base + 5);
        const u0 = uvAttr.getX(base);
        const u1 = uvAttr.getX(base + 1);

        const center = new THREE.Vector3()
          .add(v0)
          .add(v1)
          .add(v2)
          .add(v3)
          .multiplyScalar(0.25);
        const e1 = v1.clone().sub(v0);
        const e2 = v2.clone().sub(v0);
        for (let t = 0; t <= 1; t += 1 / 16) {
          const point = v0.clone().lerp(v1, t);
          assert.ok(
            point.y > groundAt(point) + 0.5,
            `${track.config.name} chevron ${q}: full face is above the rendered terrain`,
          );
        }
        assert.ok(
          e1.length() >= 15 && v3.distanceTo(v0) >= 6,
          `${track.config.name} chevron ${q}: racing-distance face, not a roadside marker`,
        );
        const normal = new THREE.Vector3().crossVectors(e1, e2).normalize();
        // Chevrons in makeChevronTexture point toward +U.
        const arrowDir = e1
          .clone()
          .multiplyScalar(u1 > u0 ? 1 : -1)
          .setY(0)
          .normalize();

        // Locate nearest centerline station on the track.
        let bestS = 0;
        let bestDistSq = Infinity;
        for (let s = 0; s < track.length; s += 2) {
          const f = roadFrame(track, s, 0);
          const dSq =
            (f.p.x - center.x) * (f.p.x - center.x) +
            (f.p.z - center.z) * (f.p.z - center.z);
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            bestS = s;
          }
        }
        const prev = roadFrame(track, bestS - 32, 0);
        const curr = roadFrame(track, bestS, 0);
        const next = roadFrame(track, bestS + 32, 0);

        // Approaching camera at prev.p looking toward curr.p: screenRight = viewFwd x +Y.
        const viewFwd = curr.p.clone().sub(prev.p).setY(0).normalize();
        const screenRight = new THREE.Vector3(-viewFwd.z, 0, viewFwd.x);
        const nextFwd = new THREE.Vector3(
          next.tangent.x,
          0,
          next.tangent.z,
        ).normalize();
        const bendScreen = nextFwd.dot(screenRight);
        const boardOffsetScreen = center
          .clone()
          .sub(curr.p)
          .setY(0)
          .dot(screenRight);
        const arrowScreen = arrowDir.dot(screenRight);

        assert.ok(
          Math.abs(bendScreen) > 0.1,
          `${track.config.name} chevron ${q}: sits at a real bend`,
        );
        assert.ok(
          boardOffsetScreen * bendScreen < 0,
          `${track.config.name} chevron ${q}: sits on OUTSIDE of bend (offset=${boardOffsetScreen.toFixed(1)}, bend=${bendScreen.toFixed(2)})`,
        );
        assert.ok(
          arrowScreen * bendScreen > 0 && arrowDir.dot(nextFwd) > 0.25,
          `${track.config.name} chevron ${q}: +U arrow points INTO bend from approaching view (arrowScreen=${arrowScreen.toFixed(2)}, bend=${bendScreen.toFixed(2)}, dotNext=${arrowDir.dot(nextFwd).toFixed(2)})`,
        );
        assert.ok(
          normal.dot(prev.p.clone().sub(center).setY(0).normalize()) > 0.5,
          `${track.config.name} chevron ${q}: front face faces approaching racer`,
        );
      }
    }
    for (const mesh of ground) mesh.geometry.dispose();
    terrainMaterial.dispose();
  }

  assert.ok(
    totalChevrons >= 10,
    `verified projected direction on all ${totalChevrons} chevron boards across courses`,
  );
});
