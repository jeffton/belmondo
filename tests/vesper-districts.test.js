import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import {
  buildMetropolis,
  clearsMetropolisRoad,
} from "../src/metropolis-world.ts";
import {
  buildVesperDistricts,
  overlapsVesperVolume,
  VESPER_DISTRICTS,
} from "../src/vesper-districts.ts";

function assertMountedLights(block, parts) {
  const bounds = ({ center, dims }) => {
    const offset = center.clone().sub(block.center);
    return new THREE.Box3().setFromCenterAndSize(
      new THREE.Vector3(
        offset.dot(block.right),
        center.y,
        offset.dot(block.forward),
      ),
      new THREE.Vector3(...dims),
    );
  };
  const supports = parts
    .filter((p) => ["facade", "tower", "market"].includes(p.material))
    .map((p) => bounds(p).expandByScalar(1e-5));
  for (const part of parts.filter((p) => p.material === "neon")) {
    const light = bounds(part);
    const [width, height, depth] = part.dims;
    const strip = width < height && height < depth;
    assert(
      supports.some(
        (wall) =>
          wall.intersectsBox(light) &&
          (!strip || (wall.min.z <= light.min.z && wall.max.z >= light.max.z)),
      ),
      `${block.kind} at ${block.u}: lights must touch their structure and strips need backing to both ends`,
    );
  }
}

function assertContinuousFlight(city, traffic, lanes) {
  const before = new THREE.Matrix4();
  const after = new THREE.Matrix4();
  const unitScale = new THREE.Vector3(1, 1, 1);
  const localForward = new THREE.Vector3(0, 0, 1);
  const start = new THREE.Vector3();
  const travel = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const heading = new THREE.Vector3();
  const delta = 0.01;
  for (const [index, lane] of lanes.entries()) {
    if (lane.kind === "civic-skytram") continue;
    assert(lane.turnRadius > 0, lane.kind);
    const straight = lane.length - 2 * lane.turnRadius;
    const leg = straight + Math.PI * lane.turnRadius;
    const loop = 2 * leg;
    for (let car = 0; car < 3; car++) {
      const instance = index * 3 + car;
      for (const mark of [0, straight, leg, leg + straight, loop]) {
        const time = (mark + loop * (1 - car / 3)) / lane.speed;
        city.update(time - delta);
        traffic.getMatrixAt(instance, before);
        city.update(time + delta);
        traffic.getMatrixAt(instance, after);
        const label = `${lane.kind} ${car} at ${mark}`;
        for (const pose of [before, after]) {
          scale.setFromMatrixScale(pose);
          assert(scale.distanceTo(unitScale) < 1e-5, label);
        }
        start.setFromMatrixPosition(before);
        travel.setFromMatrixPosition(after).sub(start);
        assert(
          Math.abs(travel.length() - 2 * delta * lane.speed) < 0.001,
          label,
        );
        heading.copy(localForward).transformDirection(before);
        assert(heading.dot(travel.normalize()) > 0.999, label);
        heading.copy(localForward).transformDirection(after);
        assert(heading.dot(travel) > 0.999, label);
      }
    }
  }
}

test("Vesper inhabited districts preserve road, advertising views and complete architectural footprints", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const terrain = createTerrain(track);
  const parts = [];
  const architecture = buildVesperDistricts(
    track,
    { terrain, heightAt: terrain.heightAt },
    (material, center, yaw, dims) =>
      parts.push({ material, center, yaw, dims }),
    clearsMetropolisRoad,
  );
  for (const district of VESPER_DISTRICTS)
    assert(architecture.districtCounts[district.name] > 0, district.name);
  for (const [i, volume] of architecture.volumes.entries()) {
    assert(clearsMetropolisRoad(volume, terrain.samples));
    for (const other of architecture.volumes.slice(i + 1))
      assert(
        !overlapsVesperVolume(volume, other),
        "complete city blocks cannot intersect",
      );
    for (const reservation of architecture.reservations)
      assert(
        !overlapsVesperVolume(volume, reservation, 3),
        "ads retain their actual face/post footprints and approach view",
      );
  }
  assert(
    architecture.inhabitants.length > 0,
    "market balconies have inhabitants",
  );
  for (const person of architecture.inhabitants) {
    assert(
      architecture.solids.every((wall) => !overlapsVesperVolume(person, wall)),
      "market occupants stand outside opaque building masses, not inside the shop wall",
    );
  }
  // Test the submitted decorative geometry, not only its declared envelopes.
  // All box/cylinder/crown shapes fit their unit cube before the supplied scale.
  const blocks = Map.groupBy(parts, (part) => {
    const corners = [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((y) =>
        [-1, 1].map((z) =>
          new THREE.Vector3(
            (x * part.dims[0]) / 2,
            (y * part.dims[1]) / 2,
            (z * part.dims[2]) / 2,
          )
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), part.yaw)
            .add(part.center),
        ),
      ),
    );
    const block = architecture.volumes.find((v) =>
      corners.every((p) => {
        const d = p.clone().sub(v.center);
        return (
          Math.abs(d.dot(v.right)) <= v.width / 2 + 0.001 &&
          Math.abs(d.dot(v.forward)) <= v.depth / 2 + 0.001 &&
          p.y >= v.bottom - 0.001 &&
          p.y <= v.top + 0.001
        );
      }),
    );
    assert(
      block,
      "every facade, balcony, planter, person and machine fits an actually checked road-clear building",
    );
    return block;
  });
  for (const [block, fixtures] of blocks) assertMountedLights(block, fixtures);
  terrain.geometries.forEach((g) => g.dispose());
});

test("Vesper commuter movement stays inside checked lanes and all tram piers clear the race", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const terrain = createTerrain(track);
  const scene = new THREE.Scene();
  const city = buildMetropolis(
    scene,
    track,
    { concrete: null, paint: null, facade: null },
    { terrain, heightAt: terrain.heightAt },
  );
  const root = scene.getObjectByName("metropolis-districts");
  const sign = root.getObjectByName("yuzu-citrus-fizz");
  sign.updateWorldMatrix(true, false);
  const position = sign.geometry.attributes.position;
  const vertices = Array.from({ length: position.count }, (_, i) =>
    new THREE.Vector3()
      .fromBufferAttribute(position, i)
      .applyMatrix4(sign.matrixWorld),
  );
  assert(
    root.userData.volumes.some((v) =>
      vertices.every((p) => {
        const d = p.clone().sub(v.center);
        return (
          Math.abs(d.dot(v.right)) <= v.width / 2 &&
          Math.abs(d.dot(v.forward)) <= v.depth / 2 &&
          p.y >= v.bottom &&
          p.y <= v.top
        );
      }),
    ),
    "Yuzu stays inside the freight tower's checked footprint",
  );
  const lanes = root.userData.trafficLanes;
  assert.equal(
    lanes.length,
    5,
    "all five deliberately placed service movements are feasible",
  );
  assert(
    lanes.some(
      (lane) => lane.kind === "civic-skytram" && lane.piers.length === 4,
    ),
  );
  const traffic = root.getObjectByName("vesper-city-traffic");
  assert.equal(traffic.count, 15);
  const positions = traffic.geometry.attributes.position;
  const matrix = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  let moving = false;
  const first = new THREE.Matrix4();
  traffic.getMatrixAt(0, first);
  for (const time of [0, 1.5, 5, 10, 19, 40, 70]) {
    city.update(time);
    for (const [index, lane] of lanes.entries()) {
      for (const volume of [lane, ...lane.piers]) {
        assert(clearsMetropolisRoad(volume, terrain.samples));
        assert(
          root.userData.volumes.every(
            (v) => !overlapsVesperVolume(volume, v, 2),
          ),
        );
        assert(
          root.userData.advertisingReservations.every(
            (v) => !overlapsVesperVolume(volume, v, 4),
          ),
        );
      }
      for (let car = 0; car < 3; car++) {
        traffic.getMatrixAt(index * 3 + car, matrix);
        scale.setFromMatrixScale(matrix);
        if (index === 0 && car === 0 && !matrix.equals(first)) moving = true;
        assert(
          scale.distanceTo(new THREE.Vector3(1, 1, 1)) < 1e-5,
          `${lane.kind} stays full size`,
        );
        for (let vertex = 0; vertex < positions.count; vertex++) {
          const p = new THREE.Vector3()
            .fromBufferAttribute(positions, vertex)
            .applyMatrix4(matrix);
          const local = p.clone().sub(lane.center);
          assert(Math.abs(local.dot(lane.right)) <= lane.width / 2 + 0.001);
          assert(Math.abs(local.dot(lane.forward)) <= lane.depth / 2 + 0.001);
          assert(p.y >= lane.bottom && p.y <= lane.top);
          assert(
            traffic.boundingSphere.containsPoint(p),
            "animated mesh bounds cover the whole service lane",
          );
        }
      }
    }
  }
  assert(moving, "service vehicles actually move through the city");
  assertContinuousFlight(city, traffic, lanes);
  const geometries = new Set(),
    materials = new Set();
  scene.traverse((mesh) => {
    if (mesh.geometry) geometries.add(mesh.geometry);
    if (mesh.material) materials.add(mesh.material);
    if (mesh.isInstancedMesh) mesh.dispose();
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  terrain.geometries.forEach((g) => g.dispose());
});
