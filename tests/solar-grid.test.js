import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { buildSolarCollectorHillside } from "../src/solar-collector-hillside.ts";
import { buildSolarLandscape } from "../src/solar-landscape.ts";

const track = makeTrack(TRACK_INDEX.SOLAR);
const terrain = createTerrain(track);
const scene = new THREE.Group();
const textures = { concrete: null, paint: null, rock: null };
const environment = { terrain, heightAt: terrain.heightAt };
const collector = buildSolarCollectorHillside(
  scene,
  track,
  textures,
  environment,
);
buildSolarLandscape(scene, track, textures, environment);
scene.updateMatrixWorld(true);

function meshes(root) {
  const result = [];
  root.traverse((object) => {
    if (object.isMesh) result.push(object);
  });
  return result;
}

function position(mesh, i) {
  return new THREE.Vector3()
    .fromBufferAttribute(mesh.geometry.attributes.position, i)
    .applyMatrix4(mesh.matrixWorld);
}

function triangles(parts, plan = false) {
  return parts.flatMap((mesh) => {
    const { index, attributes } = mesh.geometry;
    const count = index?.count ?? attributes.position.count;
    return Array.from({ length: count / 3 }, (_, i) => {
      const vertices = [0, 1, 2].map((j) => {
        const k = i * 3 + j;
        const p = position(mesh, index ? index.getX(k) : k);
        if (plan) p.y = 0;
        return p;
      });
      return {
        triangle: new THREE.Triangle(...vertices),
        bounds: new THREE.Box3().setFromPoints(vertices),
      };
    });
  });
}

function hashAttributes(parts, attributes) {
  const hash = createHash("sha256");
  for (const mesh of parts)
    for (const name of attributes) {
      const values =
        name === "position"
          ? Float32Array.from(
              Array.from(
                { length: mesh.geometry.attributes.position.count },
                (_, i) => position(mesh, i).toArray(),
              ).flat(),
            )
          : mesh.geometry.attributes[name].array;
      hash.update(
        new Uint8Array(values.buffer, values.byteOffset, values.byteLength),
      );
    }
  return hash.digest("hex");
}

const panels = meshes(collector).filter(
  (mesh) => mesh.name === "collector-panel",
);
const edges = meshes(collector).filter(
  (mesh) => mesh.name === "collector-edge",
);
const grid = meshes(scene.getObjectByName("solar-grid"));
const wires = meshes(scene.getObjectByName("solar-conductors"));
const yards = meshes(scene.getObjectByName("solar-switchgear"));
const tanks = meshes(scene.getObjectByName("solar-west-collector"));

test("Solar retains the original 260 emitted collector quads and grounded retaining walls", () => {
  assert.equal(
    panels.reduce((n, m) => n + m.geometry.attributes.position.count / 6, 0),
    260,
  );
  assert.equal(
    hashAttributes(panels, ["position", "uv", "color", "normal"]),
    "144a328c0cde635d1c9416cf6e3e56532ab0b40c2c869e2c89db6d1d6ba7704f",
  );
  const ray = new THREE.Raycaster();
  ray.far = 0.1;
  for (const mesh of edges) {
    for (let i = 0; i < mesh.geometry.attributes.position.count; i += 6) {
      const a = position(mesh, i),
        b = position(mesh, i + 2);
      const normal = new THREE.Vector3(a.z - b.z, 0, b.x - a.x).normalize();
      const steps = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z));
      for (let j = 1; j < steps; j++) {
        const point = a.clone().lerp(b, j / steps);
        point.y = terrain.heightAt(point.x, point.z);
        ray.set(point.addScaledVector(normal, -0.05), normal);
        assert.ok(
          ray.intersectObjects(edges).length > 0,
          `retaining wall above ground at ${point.toArray()}`,
        );
      }
    }
  }
});

// A beam emits six quads; its final two faces are the physical end caps.
function prisms(parts) {
  return parts.flatMap((mesh) =>
    Array.from(
      { length: mesh.geometry.attributes.position.count / 24 },
      (_, i) => {
        const vertices = Array.from({ length: 24 }, (_, j) =>
          position(mesh, i * 24 + j),
        );
        const centers = [16, 20].map((start) =>
          vertices
            .slice(start, start + 4)
            .reduce((sum, p) => sum.add(p), new THREE.Vector3())
            .multiplyScalar(0.25),
        );
        return {
          vertices,
          centers,
          bounds: new THREE.Box3().setFromPoints(vertices),
        };
      },
    ),
  );
}

const spans = prisms(wires);

test("two continuous conductors attach to the pylons and terminate in both switchyards", () => {
  const joints = [];
  function joint(point) {
    const previous = joints.find(
      (node) => node.point.distanceToSquared(point) < 0.002 ** 2,
    );
    if (previous) return previous;
    const node = { point, links: [] };
    joints.push(node);
    return node;
  }
  for (const { centers } of spans) {
    const [a, b] = centers.map(joint);
    a.links.push(b);
    b.links.push(a);
  }
  const insulators = prisms(grid).filter(({ bounds, centers: [a, b] }) => {
    const size = bounds.getSize(new THREE.Vector3());
    return (
      Math.hypot(a.x - b.x, a.z - b.z) < 0.002 &&
      size.y > 2 * Math.max(size.x, size.z)
    );
  });
  const ray = new THREE.Raycaster();
  const touchesYard = (point) =>
    [-1, 1].every((direction) => {
      ray.set(point, new THREE.Vector3(direction, 0, 0));
      ray.far = 6;
      return ray.intersectObjects(yards).length > 0;
    });
  const terminals = joints
    .filter((node) => node.links.length === 1)
    .sort((a, b) => a.point.x - b.point.x);
  assert.equal(terminals.length, 4);
  assert.ok(joints.every((node) => node.links.length <= 2));
  assert.ok(
    terminals.every(({ point }) => touchesYard(point)),
    "loose switchyard terminal",
  );
  const atArray = new Set(terminals.slice(0, 2).map((node) => node.point));
  const remaining = new Set(joints);
  const runs = [];
  for (const terminal of terminals) {
    if (!remaining.has(terminal)) continue;
    const run = [];
    let next = terminal;
    while (next) {
      remaining.delete(next);
      run.push(next.point);
      next = next.links.find((node) => remaining.has(node));
    }
    assert.ok(
      atArray.has(run[0]) && !atArray.has(run.at(-1)),
      "conductor must join opposite yards",
    );
    runs.push(run);
  }
  assert.equal(remaining.size, 0, "disconnected loop or floating wire");
  assert.equal(runs.length, 2);
  const supported = runs.map(() => 0);
  for (const { bounds } of insulators) {
    const hits = runs.map(
      (run) => run.filter((point) => bounds.containsPoint(point)).length,
    );
    assert.equal(
      hits[0] + hits[1],
      1,
      "pylon insulator is disconnected or shorts both conductors",
    );
    for (const [i, hit] of hits.entries()) supported[i] += hit;
  }
  assert.ok(supported[0] > 1, "conductor bypasses the pylons");
  assert.equal(supported[0], supported[1]);
});

function overlapInPlan(a, b) {
  if (!a.bounds.intersectsBox(b.bounds)) return false;
  const points = ({ triangle: { a, b, c } }) => [a, b, c];
  const p = points(a);
  const q = points(b);
  return [p, q].every((vertices) =>
    vertices.every((v, i) => {
      const end = vertices[(i + 1) % 3];
      const along = (w) => (end.z - v.z) * w.x - (end.x - v.x) * w.z;
      const x = p.map(along);
      const y = q.map(along);
      return (
        Math.max(...x) >= Math.min(...y) && Math.max(...y) >= Math.min(...x)
      );
    }),
  );
}

function surfacesCross(a, b) {
  if (!a.bounds.intersectsBox(b.bounds)) return false;
  const ray = new THREE.Ray();
  return [
    [a.triangle, b.triangle],
    [b.triangle, a.triangle],
  ].some(([from, to]) =>
    [
      [from.a, from.b],
      [from.b, from.c],
      [from.c, from.a],
    ].some(([start, end]) => {
      ray.origin.copy(start);
      ray.direction.subVectors(end, start).normalize();
      const hit = ray.intersectTriangle(
        to.a,
        to.b,
        to.c,
        false,
        new THREE.Vector3(),
      );
      return (
        hit && hit.distanceToSquared(start) <= start.distanceToSquared(end)
      );
    }),
  );
}

test("emitted conductors clear terrain and both road routes; hardware clears every collector surface", () => {
  for (const {
    vertices,
    centers: [a, b],
  } of spans) {
    const steps = Math.ceil(a.distanceTo(b) / 2);
    const radius = Math.max(
      ...vertices.slice(16, 20).map((p) => p.distanceTo(a)),
    );
    for (let i = 0; i <= steps; i++) {
      const p = a.clone().lerp(b, i / steps);
      for (let j = 0; j < 4; j++) {
        const corner = vertices[16 + j]
          .clone()
          .lerp(vertices[23 - j], i / steps);
        assert.ok(
          corner.y > terrain.heightAt(corner.x, corner.z),
          `buried conductor at ${corner.toArray()}`,
        );
      }
      assert.ok(
        terrain.samples.every(
          ({ p: road, width }) =>
            Math.hypot(p.x - road.x, p.z - road.z) > width + radius,
        ),
        `conductor crosses road at ${p.toArray()}`,
      );
    }
  }
  const field = triangles(panels, true);
  for (const part of [...grid, ...wires, ...tanks])
    for (const face of triangles([part], true))
      assert.ok(
        field.every((cell) => !overlapInPlan(cell, face)),
        `${part.name} overlaps a panel footprint`,
      );
  // The inlet may cross the retaining wall beneath a panel, but not the panel itself.
  const surfaces = triangles(panels);
  const switchgear = triangles(yards);
  for (const face of switchgear)
    assert.ok(
      surfaces.every((cell) => !surfacesCross(cell, face)),
      "switchgear cuts through a panel",
    );
  const walls = triangles(edges);
  assert.ok(
    switchgear.some((face) => walls.some((wall) => surfacesCross(wall, face))),
    "array inlet does not reach the retaining wall",
  );
});
