import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";
import {
  buildFinishMarkings,
  buildTimingStripe,
} from "../src/finish-district.ts";
import {
  boostGuidePolygons,
  getTrackPickups,
  pickupOutline,
  pickupPoint,
} from "../src/pickups.ts";
import { makeTrack, TRACKS } from "../src/track.ts";

function face(points) {
  return { points, bounds: new THREE.Box3().setFromPoints(points) };
}

function meshFaces(mesh) {
  const positions = mesh.geometry.getAttribute("position");
  return Array.from({ length: positions.count / 3 }, (_, i) =>
    face(
      [0, 1, 2].map((j) =>
        new THREE.Vector3().fromBufferAttribute(positions, i * 3 + j),
      ),
    ),
  );
}

function padFootprint(track, pad) {
  const perimeter = pad.outline;
  const active = perimeter.map((point, i) =>
    face([pad.center, point, perimeter[(i + 1) % perimeter.length]]),
  );
  const guides = boostGuidePolygons(pad.width).flatMap((polygon) => {
    const [a, b, c, d] = polygon.map(([x, z]) => pickupPoint(track, pad, x, z));
    return [face([a, b, c]), face([a, c, d])];
  });
  return [...active, ...guides];
}

function paintOverlaps(a, b) {
  const x = a.bounds,
    y = b.bounds;
  const paintLayer = 0.07;
  if (
    x.min.x > y.max.x ||
    x.max.x < y.min.x ||
    x.min.z > y.max.z ||
    x.max.z < y.min.z ||
    x.min.y > y.max.y + paintLayer ||
    x.max.y < y.min.y - paintLayer
  )
    return false;

  // Compare triangles on the road plan; the paint layer itself floats just above it.
  const separated = (points) =>
    points.some((p, i) => {
      const q = points[(i + 1) % 3];
      const project = (v) => v.x * (q.z - p.z) + v.z * (p.x - q.x);
      const u = a.points.map(project),
        v = b.points.map(project);
      return Math.max(...u) < Math.min(...v) || Math.min(...u) > Math.max(...v);
    });
  return !separated(a.points) && !separated(b.points);
}

for (let i = 0; i < TRACKS.length; i++) {
  const track = makeTrack(i);
  const boosts = getTrackPickups(track).filter((pad) => pad.type === "boost");

  test(`${track.config.name}: boost inserts and guide paint clear the actual finish markings`, () => {
    const root = new THREE.Group();
    const road = new THREE.Texture();
    const meshes = [
      buildFinishMarkings(root, track, { road }),
      buildTimingStripe(root, track),
    ];
    for (const mesh of meshes) {
      const finish = meshFaces(mesh);
      for (const pad of boosts) {
        const patch = padFootprint(track, pad);
        assert(
          !patch.some((a) => finish.some((b) => paintOverlaps(a, b))),
          `${pad.id} overlaps ${mesh.name}`,
        );
      }
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    road.dispose();
  });

  test(`${track.config.name}: branch-neutral boosts stay on shared deck, away from fork necks and launch lips`, () => {
    const { split, jump, gapLength, ramp } = track.config;
    for (const pad of boosts) {
      const offsets = [pickupOutline(pad), ...boostGuidePolygons(pad.width)]
        .flat()
        .map(([, z]) => z);
      const lo = (pad.s + Math.min(...offsets)) / track.length;
      const hi = (pad.s + Math.max(...offsets)) / track.length;
      assert(
        pad.branch
          ? lo > split[0] && hi < split[1]
          : hi < split[0] || lo > split[1],
        `${pad.id} spans a fork boundary or uses reference-only deck`,
      );
      if (jump !== null)
        assert(
          hi < (ramp?.start ?? jump) || lo > jump + gapLength,
          `${pad.id} overlaps the takeoff ramp or airborne gap`,
        );
    }
  });
}
