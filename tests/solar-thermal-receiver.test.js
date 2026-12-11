import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { buildCoastSolarPlaces } from "../src/coast-solar-places.ts";

const up = new THREE.Vector3(0, 1, 0);

function vertices(mesh) {
  const { position } = mesh.geometry.attributes;
  return Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3().fromBufferAttribute(position, i),
  );
}

function sweepBounds(root, jaw) {
  const b = new THREE.Box3();
  const points = vertices(jaw);
  const radial = Math.max(...points.map((p) => Math.hypot(p.y, p.z)));
  for (const x of [
    Math.min(...points.map((p) => p.x)),
    Math.max(...points.map((p) => p.x)),
  ])
    for (const y of [-radial, radial])
      for (const z of [-radial, radial])
        b.expandByPoint(
          root.localToWorld(new THREE.Vector3(x, y, z).add(jaw.position)),
        );
  return b;
}

function bearingSpan(root, mesh, side, y, z) {
  const outward = new THREE.Vector3(side, 0, 0).transformDirection(
    root.matrixWorld,
  );
  return [22, 54].map((x, i) => {
    const origin = root.localToWorld(new THREE.Vector3(side * x, y, z));
    const direction = outward.clone().multiplyScalar(i ? -1 : 1);
    const hits = new THREE.Raycaster(origin, direction, 0, 32).intersectObject(
      mesh,
    );
    assert(hits.length > 0, `the bearing has an open end on side ${side}`);
    return x + hits[0].distance * (i ? -1 : 1);
  });
}

function tubeClearance(points) {
  const center = new THREE.Vector3(0, 0, 22);
  let nearest = Infinity;
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3).map((p) => p.clone().setX(0));
    const triangle = new THREE.Triangle(a, b, c);
    if (triangle.getArea() > 1e-8 && triangle.containsPoint(center)) return 0;
    for (const [start, end] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      if (start.equals(end)) continue;
      const p = new THREE.Line3(start, end).closestPointToPoint(
        center,
        true,
        new THREE.Vector3(),
      );
      nearest = Math.min(nearest, center.distanceTo(p));
    }
  }
  return nearest;
}

test("the Solar receiver jaw stays seated in its bearings and opens above a fixed absorber and roof", (t) => {
  const track = makeTrack(TRACK_INDEX.SOLAR);
  const terrain = createTerrain(track);
  const texture = new THREE.Texture();
  const environment = { terrain, heightAt: terrain.heightAt };
  const district = buildCoastSolarPlaces(
    new THREE.Group(),
    track,
    { concrete: texture, paint: texture },
    environment,
  );
  district.updateMatrixWorld(true);
  t.after(() => {
    const assets = new Set([texture, ...terrain.geometries]);
    district.traverse((mesh) => {
      if (!mesh.isMesh) return;
      assets.add(mesh.geometry);
      for (const material of [mesh.material].flat()) {
        assets.add(material);
        if (material.map) assets.add(material.map);
      }
    });
    assets.forEach((asset) => asset.dispose());
  });

  const landing = district.userData.sites.find(
    (site) => site.name === "RECEIVING STATION",
  );
  assert.equal(landing.u, 0.698);
  const root = district.getObjectByName("solar-thermal-receiver");
  const frame = root.getObjectByName("solar-receiver-frame");
  const jaw = root.getObjectByName("solar-receiver-jaw");
  const roof = landing.floor + 54.5;
  const framePoints = vertices(frame).map((p) => frame.localToWorld(p));
  const feet = framePoints.filter((p) => p.y < roof);
  const buildings = district.children.filter((mesh) => mesh.isInstancedMesh);
  assert(feet.length > 0);
  for (const foot of feet) {
    const ray = new THREE.Raycaster(
      foot.clone().setY(roof + 2),
      up.clone().negate(),
      0,
      3,
    );
    const hit = ray.intersectObjects(buildings)[0];
    assert(
      hit && Math.abs(hit.point.y - roof) < 0.001,
      "a fork foot misses the receiving station roof",
    );
  }

  // An unrestricted rotation envelope is stricter than the actual bounded pitch.
  const swept = sweepBounds(root, jaw);
  assert(swept.min.y > roof, "the jaw's sweep enters the station roof");
  framePoints.forEach((p) => swept.expandByPoint(p));
  for (const { p, width } of terrain.samples) {
    const x = Math.max(0, swept.min.x - p.x, p.x - swept.max.x);
    const z = Math.max(0, swept.min.z - p.z, p.z - swept.max.z);
    assert(
      Math.hypot(x, z) > width + 8,
      "the receiver's sweep reaches the road or jump corridor",
    );
  }

  const base = frame.matrixWorld.clone();
  const hinge = jaw.getWorldPosition(new THREE.Vector3());
  const heights = [];
  const heat = [];
  for (let i = 0; i <= 16; i++) {
    environment.animateLandmark(0.45 + (i * 3.4) / 16);
    district.updateMatrixWorld(true);
    assert(jaw.getWorldPosition(new THREE.Vector3()).equals(hinge));
    assert(frame.matrixWorld.equals(base));
    const points = vertices(jaw).map((p) => p.applyMatrix4(jaw.matrix));
    heights.push(Math.max(...points.map((p) => p.y)));
    heat.push(frame.material[1].color.g);
    assert(
      Math.min(...points.map((p) => p.y)) > -8,
      "jaw crosses the lower scoop",
    );
    assert(tubeClearance(points) > 8.5, "jaw reaches an absorber collar");
    for (const side of [-1, 1]) {
      const axle = bearingSpan(
        root,
        frame,
        side,
        jaw.position.y,
        jaw.position.z,
      );
      const collar = bearingSpan(
        root,
        jaw,
        side,
        jaw.position.y,
        jaw.position.z,
      );
      const engagement =
        Math.min(axle[1], collar[1]) - Math.max(axle[0], collar[0]);
      assert(engagement > 8, `jaw lifts off the shaft on side ${side}`);
    }
  }
  assert(
    Math.max(...heights) - Math.min(...heights) > 40,
    "jaw cannot open wide over the stationary frame",
  );

  assert(
    heat[8] > heat[0] && heat[8] > heat[16],
    "the tube heats as the jaw opens",
  );
  const core = frame.localToWorld(new THREE.Vector3(0, 0, 22));
  for (const [station, time] of [
    [0.644, 0.82],
    [0.658, 1.68],
    [0.675, 2.66],
  ]) {
    environment.animateLandmark(time);
    district.updateMatrixWorld(true);
    const f = track.frame(station * track.length);
    const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
    const chase = f.p
      .clone()
      .addScaledVector(forward, -11.2)
      .addScaledVector(up, 6.7);
    const line = core.clone().sub(chase);
    const ray = new THREE.Raycaster(chase, line.clone().normalize());
    const hit = ray.intersectObjects([root, ...buildings], true)[0];
    assert.equal(
      hit?.object,
      frame,
      "the jaw hides the absorber tube on approach",
    );
    assert.equal(
      hit.face.materialIndex,
      1,
      "the illuminated absorber faces the jump",
    );
    const facePoint = frame.worldToLocal(hit.point.clone());
    const radius = Math.hypot(facePoint.y, facePoint.z - 22);
    assert(
      radius >= 6.25 && radius <= 6.5001 && Math.abs(facePoint.x) < 25,
      "the supports hide the absorber tube on approach",
    );
    for (let d = 5; d < line.length(); d += 5) {
      const point = chase.clone().addScaledVector(ray.ray.direction, d);
      assert(
        point.y > terrain.heightAt(point.x, point.z),
        "the launch crest masks the receiver",
      );
    }
  }
});
