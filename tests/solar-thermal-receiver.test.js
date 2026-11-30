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

function sweepBounds(root, head) {
  const b = new THREE.Box3();
  const points = vertices(head);
  const radial = Math.max(...points.map((p) => Math.hypot(p.y, p.z)));
  for (const x of [
    Math.min(...points.map((p) => p.x)),
    Math.max(...points.map((p) => p.x)),
  ])
    for (const y of [-radial, radial])
      for (const z of [-radial, radial])
        b.expandByPoint(root.localToWorld(new THREE.Vector3(x, y, z)));
  return b;
}

test("the Solar receiver is roof-supported, clears the whole flight corridor and pitches visibly on approach", (t) => {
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
      assets.add(mesh.material);
      if (mesh.material.map) assets.add(mesh.material.map);
    });
    assets.forEach((asset) => asset.dispose());
  });

  const landing = district.userData.sites.find(
    (site) => site.name === "RECEIVING STATION",
  );
  assert.equal(landing.u, 0.698);
  const root = district.getObjectByName("solar-thermal-receiver");
  const fork = root.getObjectByName("solar-receiver-fork");
  const head = root.getObjectByName("solar-receiver-head");
  const roof = landing.floor + 54.5;
  const forkPoints = vertices(fork).map((p) => fork.localToWorld(p));
  const feet = forkPoints.filter((p) => p.y < roof);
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
  const swept = sweepBounds(root, head);
  assert(swept.min.y > roof, "the head's sweep enters the station roof");
  forkPoints.forEach((p) => swept.expandByPoint(p));
  for (const { p, width } of terrain.samples) {
    const x = Math.max(0, swept.min.x - p.x, p.x - swept.max.x);
    const z = Math.max(0, swept.min.z - p.z, p.z - swept.max.z);
    assert(
      Math.hypot(x, z) > width + 8,
      "the receiver's sweep reaches the road or jump corridor",
    );
  }

  const mouthStart = head.localToWorld(new THREE.Vector3(0, 6.5, 50));
  const mouthEnd = head.localToWorld(new THREE.Vector3(0, 6.5, -50));
  const mouthRay = new THREE.Raycaster(
    mouthStart,
    mouthEnd.sub(mouthStart).normalize(),
    0,
    100,
  );
  assert.equal(
    mouthRay.intersectObject(head).length,
    0,
    "the mouth is not open behind the absorber tube",
  );

  const base = fork.matrixWorld.clone();
  const hinge = head.getWorldPosition(new THREE.Vector3());
  const pitches = [];
  for (const [station, time] of [
    [0.648, 0.9],
    [0.663, 1.95],
    [0.674, 2.7],
  ]) {
    environment.animateLandmark(time);
    district.updateMatrixWorld(true);
    pitches.push(head.rotation.x);
    assert(head.getWorldPosition(new THREE.Vector3()).equals(hinge));
    assert(fork.matrixWorld.equals(base));
    const frame = track.frame(station * track.length);
    const forward = new THREE.Vector3(
      frame.tangent.x,
      0,
      frame.tangent.z,
    ).normalize();
    const chase = frame.p
      .clone()
      .addScaledVector(forward, -11.2)
      .addScaledVector(up, 6.7);
    const core = head.localToWorld(new THREE.Vector3(0, 0, 20));
    const line = core.clone().sub(chase);
    const ray = new THREE.Raycaster(chase, line.clone().normalize());
    const hit = ray.intersectObjects([root, ...buildings], true)[0];
    assert.equal(hit?.object, head, "the supports hide the absorber tube");
    const facePoint = head.worldToLocal(hit.point.clone());
    const radius = Math.hypot(facePoint.y, facePoint.z - 20);
    assert(
      radius >= 5.3 && radius <= 5.5 && Math.abs(facePoint.x) < 29,
      "the mouth hides the absorber tube on approach",
    );
    for (let d = 5; d < line.length(); d += 5) {
      const point = chase.clone().addScaledVector(ray.ray.direction, d);
      assert(
        point.y > terrain.heightAt(point.x, point.z),
        "the launch crest masks the receiver",
      );
    }
  }
  assert(
    pitches[2] - pitches[0] > Math.PI / 4,
    "the receiver does not complete a visible nod during the approach",
  );
});
