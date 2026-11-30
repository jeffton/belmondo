import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import { roadArchitectureSpan } from "../src/road-architecture.ts";
import {
  roadDeckStrips,
  roadFrame,
  roadStations,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";
import { roadStructure } from "../src/road-ground-profile.ts";
import { roadFrame as originalRoadFrame } from "../src/simulation-road-cross-section.ts";
import { railHeight, railPoint } from "../src/rail-geometry.ts";
import { RAIL_PROFILE } from "../src/rail-profile.ts";
import { makeTrack, TRACKS, TRACK_INDEX } from "../src/track.ts";

function span(track, start, end, branch) {
  const a = roadFrame(track, start * track.length, branch);
  const b = roadFrame(
    track,
    end * track.length - (end === track.config.jump ? 1e-6 : 0),
    branch,
  );
  return {
    a,
    b,
    faces: roadArchitectureSpan(track, a, b, (start + end) / 2, branch),
  };
}

function verifyOldFace(track, a, b, start, end, branch) {
  const sections = [...roadDeckStrips(track, a, b)];
  const rail = (f, side, height) =>
    railPoint(f, side < 0 ? f.clipMin : f.clipMax, side, height);
  const oldA = originalRoadFrame(track, start * track.length, branch);
  const oldB = originalRoadFrame(
    track,
    end * track.length - (end === track.config.jump ? 1e-6 : 0),
    branch,
  );
  for (const side of [-1, 1]) {
    const faces = sections.filter((strip) => strip.normalPlane === side);
    if (railHeight(oldA, side) + railHeight(oldB, side) === 0) {
      assert(
        faces.length === 0,
        "shared fork seams must not acquire a new physical divider",
      );
      continue;
    }
    const levels = [0, 0.38, RAIL_PROFILE.height - 0.25, RAIL_PROFILE.height];
    for (let k = 1; k < levels.length; k++) {
      const al = rail(oldA, side, levels[k - 1]),
        ah = rail(oldA, side, levels[k]);
      const bl = rail(oldB, side, levels[k - 1]),
        bh = rail(oldB, side, levels[k]);
      if (al.distanceToSquared(ah) < 1e-18 && bl.distanceToSquared(bh) < 1e-18)
        continue;
      const face = faces.find(({ p }) =>
        [al, ah, bl, bh].every((v) => p.some((q) => q.distanceTo(v) < 1e-7)),
      );
      assert(
        face,
        `old contact-band corners at ${start}/${branch}/${side}/${levels[k]}`,
      );
      for (let i = 0; i < 6; i += 3) {
        const tri = face.indices.slice(i, i + 3).map((index) => face.p[index]);
        assert(
          [al, bh].every((v) => tri.some((q) => q.distanceTo(v) < 1e-7)),
          "both triangles use the legacy contact diagonal through a twisting span",
        );
      }
    }
  }
}

for (const [index, config] of TRACKS.entries()) {
  test(`${config.name}: only genuine bridges get fascia, continuous edge joins and a closed underside`, () => {
    const track = makeTrack(index);
    const stations = roadStations(track);
    let bridge = 0;
    let ends = 0;
    let gap = 0;
    let sharedNonBridge = 0;
    for (let i = 0; i + 1 < stations.length; i++) {
      const start = stations[i],
        end = stations[i + 1];
      const u = (start + end) / 2;
      const split = u > config.split[0] && u < config.split[1];
      for (const branch of split ? [-1, 1] : [0]) {
        const structure = roadStructure(track, u, branch);
        const { a, b, faces } = span(track, start, end, branch);
        if (structure !== "gap") verifyOldFace(track, a, b, start, end, branch);
        if (structure === "enclosed") continue;
        if (structure !== "bridge") {
          assert.equal(
            faces.length,
            0,
            `${structure} is not an artificial bridge shell`,
          );
          if (structure === "gap") gap++;
          continue;
        }
        bridge++;
        const [bottom, ...sidesAndCaps] = faces;
        const shared = branch && a.connected && b.connected;
        const otherBridge =
          shared && roadStructure(track, u, -branch) === "bridge";
        const sides = [-1, 1].filter(
          (side) => !(otherBridge && side === a.innerSide),
        );
        if (shared && !otherBridge) {
          const seam = sidesAndCaps[sides.indexOf(a.innerSide)];
          assert(
            seam && seam.p[0].distanceTo(a.seam) < 1e-8,
            "an unpaired half-bridge closes below the shared running surface",
          );
          assert(seam.p[3].clone().sub(a.p).dot(a.up) < -1.99);
          sharedNonBridge++;
        }
        for (const [i, side] of sides.entries()) {
          const face = sidesAndCaps[i];
          assert(
            face && face.p[0].distanceTo(roadSurfaceEdge(a, side)) < 1e-8,
            `exterior ${side} joins the entry crown at ${u}/${branch}`,
          );
          assert(
            face.p[1].distanceTo(roadSurfaceEdge(b, side)) < 1e-8,
            `exterior ${side} joins the exit crown at ${u}/${branch}`,
          );
        }
        for (const [point, frame] of bottom.p.map((p, k) => [
          p,
          k <= 1 ? a : b,
        ])) {
          assert(Math.abs(point.clone().sub(frame.p).dot(frame.up) + 2) < 1e-8);
        }
        if (sidesAndCaps.length > sides.length) ends++;
      }
    }
    if (config.jump !== null) assert(gap > 0);
    if ([TRACK_INDEX.NOCTILUCENT, TRACK_INDEX.VESPER].includes(index))
      assert(sharedNonBridge > 0);
    if (index !== TRACK_INDEX.SOLAR && index !== TRACK_INDEX.FAULTLINE)
      assert(bridge > 0 && ends > 0);
  });
}

test("Palm canal and inlet flyover have two actual side surfaces and no transverse wall across the lane", () => {
  const track = makeTrack(TRACK_INDEX.COAST);
  const stations = roadStations(track);
  const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  for (const [bridge, port, branch] of [
    [0.215, 0.215 - 53 / track.length, 0],
    [0.37, 0.329, 1],
  ]) {
    const i = stations.findIndex((u) => u > bridge);
    const j = stations.indexOf(port);
    assert(i > 0 && j >= 0);
    const main = span(track, stations[i - 1], stations[i], branch);
    const entry = span(track, stations[j], stations[j + 1], branch);
    const meshes = ({ faces }) =>
      faces.map(({ p }) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute(
          "position",
          new THREE.Float32BufferAttribute(
            p.flatMap((v) => v.toArray()),
            3,
          ),
        );
        g.setIndex([0, 2, 1, 0, 3, 2]);
        return new THREE.Mesh(g, material);
      });
    const body = meshes(main),
      abutment = meshes(entry);
    const ray = new THREE.Raycaster();
    ray.far = 8;
    for (const side of [-1, 1]) {
      const mid = roadSurfaceEdge(main.a, side).lerp(
        roadSurfaceEdge(main.b, side),
        0.5,
      );
      const right = main.a.right.clone().multiplyScalar(side);
      mid.addScaledVector(main.a.up, -1.25).addScaledVector(right, 3);
      ray.set(mid, right.clone().negate());
      assert(
        ray.intersectObjects(body).length > 0,
        `exposed bridge side ${side} must be real material`,
      );
    }
    ray.set(
      entry.a.p
        .clone()
        .addScaledVector(entry.a.tangent, -2)
        .addScaledVector(entry.a.up, 1),
      entry.a.tangent,
    );
    assert.equal(
      ray.intersectObjects(abutment).length,
      0,
      "entry cap cannot cut across the open driving envelope",
    );
    ray.set(
      entry.a.p
        .clone()
        .addScaledVector(entry.a.tangent, -2)
        .addScaledVector(entry.a.up, -1),
      entry.a.tangent,
    );
    assert(
      ray.intersectObjects(abutment).length > 0,
      "entry cap closes the deck structure underneath the lane",
    );
    [...body, ...abutment].forEach(({ geometry }) => geometry.dispose());
  }
  material.dispose();
});
