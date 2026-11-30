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
  pickupPaintHeight,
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
  const point = ([x, z], height) => pickupPoint(track, pad, x, z, height);
  const center = point([0, 0], pickupPaintHeight.insert);
  const perimeter = pickupOutline(pad).map((xz) =>
    point(xz, pickupPaintHeight.insert),
  );
  const insert = perimeter.map((p, i) =>
    face([center, p, perimeter[(i + 1) % perimeter.length]]),
  );
  const guides = boostGuidePolygons(pad.width).flatMap((polygon) => {
    const [a, b, c, d] = polygon.map((xz) =>
      point(xz, pickupPaintHeight.guide),
    );
    return [face([a, b, c]), face([a, c, d])];
  });
  return { insert, guides };
}

const crossXZ = (p, q, v) =>
  (q.x - p.x) * (v.z - p.z) - (q.z - p.z) * (v.x - p.x);

function clipToFace(polygon, triangle) {
  const sign = Math.sign(crossXZ(...triangle));
  for (let i = 0; i < 3 && polygon.length; i++) {
    const p = triangle[i],
      q = triangle[(i + 1) % 3];
    const distance = (v) => crossXZ(p, q, v) * sign;
    polygon = polygon.flatMap((v, j) => {
      const next = polygon[(j + 1) % polygon.length];
      const a = distance(v),
        b = distance(next);
      const points = a >= 0 ? [v] : [];
      if (a * b < 0) points.push(v.clone().lerp(next, a / (a - b)));
      return points;
    });
  }
  return polygon;
}

function heightAt(face, point) {
  const plane = new THREE.Plane().setFromCoplanarPoints(...face.points);
  const { x, y, z } = plane.normal;
  return -(x * point.x + z * point.z + plane.constant) / y;
}

function paintOverlaps(a, b) {
  const x = a.bounds,
    y = b.bounds;
  const paintLayer = pickupPaintHeight.insert + 0.001;
  if (
    x.min.x > y.max.x ||
    x.max.x < y.min.x ||
    x.min.z > y.max.z ||
    x.max.z < y.min.z ||
    x.min.y > y.max.y + paintLayer ||
    x.max.y < y.min.y - paintLayer
  )
    return false;

  const overlap = clipToFace(a.points, b.points);
  const area = overlap
    .slice(1, -1)
    .reduce((sum, p, i) => sum + crossXZ(overlap[0], p, overlap[i + 2]), 0);
  if (!area) return false;

  // Decks may cross in plan without sharing a surface. Compare their elevations
  // inside the intersection rather than on unrelated corners of the triangles.
  const heightDifferences = overlap.map((p) => heightAt(a, p) - heightAt(b, p));
  return (
    Math.min(...heightDifferences) <= paintLayer &&
    Math.max(...heightDifferences) >= -paintLayer
  );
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
    const hits = [];
    for (const mesh of meshes) {
      const finish = meshFaces(mesh);
      for (const pad of boosts) {
        for (const [part, patch] of Object.entries(padFootprint(track, pad))) {
          if (patch.some((a) => finish.some((b) => paintOverlaps(a, b))))
            hits.push(`${pad.id} ${part} overlaps ${mesh.name}`);
        }
      }
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    road.dispose();
    assert.deepEqual(hits, []);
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
