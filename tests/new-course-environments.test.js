import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACKS, TRACK_INDEX } from "../src/track.ts";
import { buildEnvironment } from "../src/environment.ts";
import { buildCity } from "../src/city.ts";
import { createTerrain } from "../src/terrain.ts";
import { roadStructure } from "../src/road-ground-profile.ts";
import {
  getFinishDistrictLayout,
  buildFinishDistrict,
} from "../src/finish-district.ts";

function dispose(scene) {
  const geometries = new Set(),
    materials = new Set(),
    maps = new Set();
  scene.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    if (o.material)
      for (const material of Array.isArray(o.material)
        ? o.material
        : [o.material]) {
        materials.add(material);
        if (material.map) maps.add(material.map);
      }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  maps.forEach((m) => m.dispose());
}

for (const name of ["WHITEOUT", "MONSOON", "CINDERLINE"]) {
  test(`${name}: actual banked deck and both forks remain above exact rendered ground triangles`, () => {
    const index = TRACKS.findIndex((c) => c.name === name);
    assert(index >= 0, "new course is registered");
    const track = makeTrack(index),
      terrain = createTerrain(track);
    let grounded = 0,
      total = 0;
    for (let i = 0; i < 900; i++) {
      const u = i / 900;
      if (track.gap(u)) continue;
      for (const branch of u > track.config.split[0] &&
      u < track.config.split[1]
        ? [-1, 1]
        : [0]) {
        const f = track.frame(u * track.length, branch),
          b = track.bounds(u * track.length, branch);
        for (const fraction of [0.025, 0.5, 0.975]) {
          const lateral = THREE.MathUtils.lerp(b.clipMin, b.clipMax, fraction);
          const p = f.p.clone().addScaledVector(f.right, lateral);
          const clearance = p.y - terrain.heightAt(p.x, p.z);
          assert(
            clearance > 3.5,
            `terrain at ${u}/${branch}/${lateral}: ${clearance}`,
          );
          if (roadStructure(track, u, branch) !== "bridge") {
            if (clearance < 12) grounded++;
            total++;
          }
        }
      }
    }
    assert(
      grounded / total > 0.85,
      `route is on real land (${grounded}/${total}), not columns`,
    );
    // Raycast the actual triangle indices, not another copy of the height math.
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const meshes = terrain.geometries.map((g) => new THREE.Mesh(g, material));
    meshes.forEach((m) => m.updateMatrixWorld());
    const ray = new THREE.Raycaster();
    for (let i = 0; i < 24; i++) {
      const f = track.frame(((i + 0.37) / 24) * track.length);
      const p = f.p.clone().addScaledVector(f.right, 63.7);
      ray.set(new THREE.Vector3(p.x, 600, p.z), new THREE.Vector3(0, -1, 0));
      const hit = ray.intersectObjects(meshes)[0];
      assert(hit, "land has a rendered triangle here");
      assert(Math.abs(hit.point.y - terrain.heightAt(p.x, p.z)) < 0.001);
      const collision = terrain.sweepVisualSurface(
        new THREE.Vector3(p.x, 600, p.z),
        new THREE.Vector3(p.x, -100, p.z),
      );
      assert(collision && Math.abs(collision.point.y - hit.point.y) < 0.001);
    }
    if (name === "WHITEOUT")
      assert(
        terrain.heightAt(530, 0) - terrain.heightAt(0, 0) > 100,
        "spiral actually sits inside an enclosing glacial basin",
      );
    meshes.forEach((m) => m.geometry.dispose());
    material.dispose();
  });

  test(`${name}: grounded purposeful architecture clears every route, including support corridors`, () => {
    const track = makeTrack(TRACKS.findIndex((c) => c.name === name));
    const scene = new THREE.Scene();
    const textures = {
      concrete: null,
      paint: null,
      water: null,
      facade: null,
      road: null,
      edge: null,
    };
    const env = buildEnvironment(scene, track, textures);
    buildCity(scene, track, textures, env);
    const root = scene.getObjectByName(`${track.config.biome}-districts`);
    assert(
      root && root.userData.footprints.some((f) => f.foundation),
      "purposeful grounded districts remain alongside the principal installation",
    );
    const ground = scene.getObjectByName("terrain-surface");
    assert(
      ground.children.every((mesh) => mesh.material.map === env.naturalMap),
    );
    assert.notEqual(
      env.naturalMap,
      textures.concrete,
      "natural hills never use facade/concrete panels",
    );
    for (const f of root.userData.footprints) {
      for (const p of f.contacts) assert(p.y >= f.bottom && p.y < f.deck);
      // Interior peaks and rotated edges are enclosed by the actual foundation,
      // not merely a max taken at the footprint centre or its four corners.
      for (let x = -0.5; x <= 0.5; x += 0.1)
        for (let z = -0.5; z <= 0.5; z += 0.1) {
          const p = f.center
            .clone()
            .addScaledVector(f.right, x * f.width)
            .addScaledVector(f.forward, z * f.depth);
          assert(env.heightAt(p.x, p.z) < f.deck);
          assert(env.heightAt(p.x, p.z) > f.bottom);
        }
      for (const r of env.terrain.samples) {
        const d = r.p.clone().sub(f.center);
        const x = Math.max(0, Math.abs(d.dot(f.right)) - f.width / 2);
        const z = Math.max(0, Math.abs(d.dot(f.forward)) - f.depth / 2);
        assert(
          Math.hypot(x, z) > r.width + 9.99,
          `${f.name} enters a physical fork`,
        );
      }
    }
    scene.updateMatrixWorld(true);
    const meshes = [];
    root.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    const ray = new THREE.Raycaster();
    let galleryRoofHits = 0;
    for (let i = 0; i < 300; i++) {
      const u = i / 300;
      for (const branch of u > track.config.split[0] &&
      u < track.config.split[1]
        ? [-1, 1]
        : [0]) {
        const f = track.frame(u * track.length, branch);
        for (const x of [-f.width, 0, f.width]) {
          const p = f.p.clone().addScaledVector(f.right, x);
          ray.set(p, new THREE.Vector3(0, 1, 0));
          ray.far = 120;
          const hits = ray.intersectObjects(meshes);
          for (const hit of hits) {
            const intentionalGallery =
              name === "WHITEOUT" &&
              branch === 1 &&
              u >= 0.792 &&
              u <= 0.822 &&
              [
                "whiteout-icecut-gallery",
                "whiteout-snowbridge-steel",
                "whiteout-snowbridge-snow",
              ].includes(hit.object.name);
            const intentionalGate =
              name === "MONSOON" &&
              branch === 0 &&
              [0.326, 0.49].some((gate) => Math.abs(u - gate) < 0.004) &&
              [
                "monsoon-pump-chamber-machinery",
                "monsoon-pump-chamber-cap",
              ].includes(hit.object.name);
            const intentionalOpticalHouse =
              name === "WHITEOUT" &&
              branch === 0 &&
              u >= 0.312 &&
              u <= 0.36 &&
              hit.object.name.startsWith("whiteout-optical-wing-");
            assert(
              intentionalGallery || intentionalGate || intentionalOpticalHouse,
              `actual scene triangles over route ${u}/${branch}/${x}: ${hit.object.name}`,
            );
            if (intentionalGate || intentionalOpticalHouse)
              assert(
                hit.distance >= 39,
                "operational gate/instrument house clears the complete racing envelope",
              );
            // Match the emitted gallery's existing soffit-clearance contract.
            assert(
              hit.distance >= 26,
              "intentional gallery/crossing leaves its existing 26 wu racing airspace",
            );
            if (hit.object.name === "whiteout-icecut-gallery") {
              assert(
                hit.distance >= 29.5,
                "gallery roof retains its existing soffit clearance",
              );
              galleryRoofHits++;
            }
          }
        }
      }
    }
    if (name === "WHITEOUT")
      assert(galleryRoofHits > 0, "the lower route has an actual gallery roof");
    let naturalColumns = 0;
    for (const mesh of meshes) {
      if (
        mesh.isInstancedMesh &&
        mesh.geometry.parameters?.radialSegments === 6
      ) {
        const positions = mesh.geometry.attributes.position;
        for (let i = 0; i < mesh.count; i++) {
          const matrix = new THREE.Matrix4();
          mesh.getMatrixAt(i, matrix);
          matrix.premultiply(mesh.matrixWorld);
          const gaps = [];
          for (let j = 0; j < positions.count; j++)
            if (positions.getY(j) < -0.49) {
              const p = new THREE.Vector3()
                .fromBufferAttribute(positions, j)
                .applyMatrix4(matrix);
              gaps.push(p.y - env.heightAt(p.x, p.z));
            }
          assert(
            Math.max(...gaps) < -1.19 && Math.max(...gaps) > -1.21,
            "actual lower natural-column vertices root directly into existing land",
          );
          naturalColumns++;
        }
      }
    }
    if (name !== "MONSOON") assert(naturalColumns > 0);
    for (const f of root.userData.footprints.filter((f) => !f.foundation)) {
      assert(
        !root.userData.parts.some((part) => {
          const p = new THREE.Vector3(),
            q = new THREE.Quaternion(),
            scale = new THREE.Vector3();
          part.matrix.decompose(p, q, scale);
          return (
            part.shape === "box" &&
            Math.hypot(p.x - f.center.x, p.z - f.center.z) < 0.01 &&
            Math.abs(scale.x - f.width) < 0.01 &&
            Math.abs(scale.z - f.depth) < 0.01
          );
        }),
        "natural formations do not sit on rectangular full-footprint podiums",
      );
    }
    let triangles = 0;
    for (const mesh of meshes) {
      triangles +=
        ((mesh.geometry.index
          ? mesh.geometry.index.count
          : mesh.geometry.attributes.position.count) /
          3) *
        (mesh.isInstancedMesh ? mesh.count : 1);
      for (const material of Array.isArray(mesh.material)
        ? mesh.material
        : [mesh.material])
        assert.equal(material.transparent, false);
      assert(mesh.geometry.boundingSphere, "spatial culling bounds exist");
    }
    assert(Number.isFinite(triangles));
    const finish = getFinishDistrictLayout(track);
    assert(
      finish.every(
        (f) =>
          !f.kind.includes("civic") &&
          !f.kind.includes("sandstone") &&
          !f.kind.includes("quay"),
      ),
    );
    buildFinishDistrict(scene, track, textures, env);
    if (name === "MONSOON") {
      const lock = root.getObjectByName("curved-dry-lock-reservoirs");
      assert(lock, "the dry lock has continuous grounded reservoir geometry");
      const data = lock.userData;
      assert.deepEqual(
        data.reservoirSides,
        [1],
        "the left valley stays open to the driver",
      );
      for (const p of data.groundingContacts)
        assert(env.heightAt(p.x, p.z) - p.y >= 0.999);
      for (let i = 0; i < data.waterContacts.length; i += 2) {
        const next = i + 2;
        if (
          next >= data.waterContacts.length ||
          data.waterContacts[i].distanceTo(data.waterContacts[next]) > 40
        )
          continue;
        const p = data.waterContacts[i]
          .clone()
          .add(data.waterContacts[i + 1])
          .add(data.waterContacts[next])
          .add(data.waterContacts[next + 1])
          .multiplyScalar(0.25);
        assert(
          env.heightAt(p.x, p.z) < data.waterLevel - 1,
          "water stays above its land basin",
        );
        for (const f of root.userData.footprints) {
          const offset = p.clone().sub(f.center);
          assert(
            f.kind === "pump-island" ||
              Math.abs(offset.dot(f.right)) > f.width / 2 ||
              Math.abs(offset.dot(f.forward)) > f.depth / 2,
            `${f.name} must not occupy the retained reservoir`,
          );
        }
        ray.set(
          p.clone().add(new THREE.Vector3(0, 1, 0)),
          new THREE.Vector3(0, -1, 0),
        );
        ray.far = 2;
        const hit = ray.intersectObject(lock)[0];
        assert(
          hit && Math.abs(hit.point.y - data.waterLevel) < 0.001,
          "actual opaque water surface matches reservoir level",
        );
      }
      // Horizontal rays through the actual inner wall near ground level expose
      // floating segments that endpoint-only contact metadata cannot detect.
      for (let i = 0; i < 400; i++) {
        const u =
          data.range[0] + ((data.range[1] - data.range[0]) * (i + 0.5)) / 400;
        const f = track.frame(u * track.length);
        const right = new THREE.Vector3(
          f.tangent.z,
          0,
          -f.tangent.x,
        ).normalize();
        for (const side of data.reservoirSides)
          for (const wallOffset of data.wallOffsets) {
            const wall = f.p
              .clone()
              .addScaledVector(right, side * (f.width + wallOffset));
            const direction =
              side * (wallOffset === data.wallOffsets[0] ? 1 : -1);
            const from = wall.clone().addScaledVector(right, -direction * 2);
            from.y = env.heightAt(wall.x, wall.z) + 0.5;
            ray.set(from, right.clone().multiplyScalar(direction));
            ray.far = 5;
            assert(
              ray.intersectObject(lock).length > 0,
              `retaining wall grounds between stations at ${u}/${side}/${wallOffset}`,
            );
          }
      }
      const chamber = root.getObjectByName("monsoon-pump-chamber");
      assert(chamber, "one connected pump hall replaces the separate island");
      for (const footing of chamber.userData.foundations)
        for (const p of footing.contacts)
          assert(p.y > footing.bottom && p.y < footing.top);
      const raceWater = chamber.getObjectByName("monsoon-pump-chamber-water");
      assert(raceWater, "low water race and overflow faces are rendered");
      for (const { point, bottom, road } of chamber.userData.waterContacts) {
        assert(
          point.y > bottom + 0.5,
          "race-side water never hides under terrain",
        );
        assert(
          point.y < road - 6,
          "excavated race is below the road, exposing the retained head difference",
        );
        ray.set(
          point.clone().add(new THREE.Vector3(0, 1, 0)),
          new THREE.Vector3(0, -1, 0),
        );
        ray.far = 2;
        assert(
          ray.intersectObject(raceWater).length > 0,
          "water metadata belongs to actual rendered channel triangles",
        );
      }
      for (let i = 0; i <= 10; i++) {
        const u = data.range[0] + ((data.range[1] - data.range[0]) * i) / 10;
        assert(
          track.frame(u * track.length).p.y < data.waterLevel - 15,
          "dry lock road lies below neighboring reservoirs",
        );
      }
    }
    dispose(scene);
  });
}

test("unknown courses do not silently become coastal scenery", () => {
  const track = makeTrack(TRACK_INDEX.COAST);
  track.config = { ...track.config, name: "UNKNOWN" };
  assert.throws(() => createTerrain(track), /Unknown course environment/);
});
