import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { TRACK_INDEX, makeTrack } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import {
  roadFrame,
  roadStations,
  roadSurfaceEdge,
  roadEdgeProfile,
} from "../src/road-cross-section.ts";
import { buildHinterland } from "../src/hinterland.ts";
import { buildPalmLandscape } from "../src/palm-landscape.ts";
import { buildMonsoonLandscape } from "../src/monsoon-landscape.ts";
import { buildWhiteoutLandscape } from "../src/whiteout-landscape.ts";
import { buildSolarLandscape } from "../src/solar-landscape.ts";
import { buildFaultlineLandscape } from "../src/faultline-landscape.ts";
import { buildCinderlineLandscape } from "../src/cinderline-landscape.ts";
import { buildNoctilucentLandscape } from "../src/noctilucent-landscape.ts";
import { buildRouteDistricts } from "../src/route-districts.ts";
import { buildVesperLandscape } from "../src/vesper-landscape.ts";

function routeVolumes(track) {
  const volumes = [];
  const [start, end] = track.config.split;
  const stations = roadStations(track);
  for (let i = 1; i < stations.length; i++) {
    const u = (stations[i - 1] + stations[i]) / 2;
    for (const branch of u > start && u < end ? [-1, 1] : [0]) {
      const a = roadFrame(track, stations[i - 1] * track.length, branch);
      const b = roadFrame(track, stations[i] * track.length, branch);
      const local = new THREE.Matrix4()
        .makeBasis(a.right, a.up, a.tangent)
        .setPosition(a.p)
        .invert();
      const box = new THREE.Box3();
      for (const frame of [a, b]) {
        for (const sign of [-1, 1]) {
          const edge = roadSurfaceEdge(frame, sign);
          box.expandByPoint(
            edge
              .clone()
              .addScaledVector(frame.up, -roadEdgeProfile(frame, sign).rise)
              .applyMatrix4(local),
          );
          box.expandByPoint(
            edge
              .addScaledVector(frame.up, track.gap(u) ? 80 : 16)
              .applyMatrix4(local),
          );
        }
      }
      const bounds = box.clone().applyMatrix4(local.clone().invert());
      volumes.push({ u, branch, local, box, bounds });
    }
  }
  return volumes;
}

function verifyMesh(mesh, volumes) {
  const { position } = mesh.geometry.attributes;
  const index = mesh.geometry.index;
  const bounds = new THREE.Box3().setFromObject(mesh);
  const nearby = volumes.filter((v) => v.bounds.intersectsBox(bounds));
  const face = new THREE.Triangle();
  const localFace = new THREE.Triangle();
  const faceBounds = new THREE.Box3();
  for (let i = 0; i < (index?.count ?? position.count); i += 3) {
    const vertices = [face.a, face.b, face.c];
    for (const [j, vertex] of vertices.entries())
      vertex
        .fromBufferAttribute(position, index ? index.getX(i + j) : i + j)
        .applyMatrix4(mesh.matrixWorld);
    faceBounds.setFromPoints(vertices);
    for (const { box, bounds, local, u, branch } of nearby) {
      if (!bounds.intersectsBox(faceBounds)) continue;
      localFace.a.copy(face.a).applyMatrix4(local);
      localFace.b.copy(face.b).applyMatrix4(local);
      localFace.c.copy(face.c).applyMatrix4(local);
      assert(
        !box.intersectsTriangle(localFace),
        `${mesh.name} face ${i / 3} overlaps bank or flight path at ${u}, branch ${branch}`,
      );
    }
  }
}

test("NOCTILUCENT: the beacon has one exposed facade below its amber strip", () => {
  const track = makeTrack(TRACK_INDEX.NOCTILUCENT);
  const terrain = createTerrain(track);
  const scene = new THREE.Group();
  buildNoctilucentLandscape(
    scene,
    track,
    { concrete: null },
    { terrain, heightAt: terrain.heightAt },
  );
  const beacon = scene.getObjectByName("night-beacon");
  const frame = track.frame(0.168 * track.length);
  const along = frame.tangent.clone().setY(0).normalize();
  const toward = new THREE.Vector3(along.z, 0, -along.x);
  for (const z of [-12, 0, 28, 40]) {
    const origin = frame.p.clone().addScaledVector(along, z);
    origin.y += 46;
    const ray = new THREE.Raycaster(origin, toward);
    const [front, next] = ray.intersectObject(beacon);
    assert.equal(front.object.name, "night-beacon-fabric");
    assert(
      next.distance - front.distance > 0.001,
      `overlapping wall at z=${z}`,
    );
    ray.ray.origin.y += 10;
    assert.equal(
      ray.intersectObject(beacon)[0].object.name,
      "night-beacon-lamps",
    );
  }
});

for (const [index, build] of [
  [
    TRACK_INDEX.COAST,
    (scene, track, _textures, env) => buildPalmLandscape(scene, track, env),
  ],
  [TRACK_INDEX.MONSOON, buildMonsoonLandscape],
  [TRACK_INDEX.WHITEOUT, buildWhiteoutLandscape],
  [TRACK_INDEX.SOLAR, buildSolarLandscape],
  [TRACK_INDEX.FAULTLINE, buildFaultlineLandscape],
  [TRACK_INDEX.CINDERLINE, buildCinderlineLandscape],
  [TRACK_INDEX.NOCTILUCENT, buildNoctilucentLandscape],
  [TRACK_INDEX.VESPER, buildVesperLandscape],
]) {
  const track = makeTrack(index);
  test(`${track.config.name}: landscape faces clear the swept banks, forks and flight lanes`, () => {
    const root = new THREE.Group();
    const terrain = createTerrain(track);
    const textures = { concrete: null, paint: null, rock: null, water: null };
    const environment = {
      heightAt: terrain.heightAt,
      terrain,
      naturalMap: null,
    };
    build(root, track, textures, environment);
    buildHinterland(root, track, textures, environment);
    if (
      [TRACK_INDEX.COAST, TRACK_INDEX.SOLAR, TRACK_INDEX.NOCTILUCENT].includes(
        index,
      )
    )
      buildRouteDistricts(root, track, textures, environment);
    root.updateMatrixWorld(true);
    const volumes = routeVolumes(track);
    let meshes = 0;
    root.traverse((mesh) => {
      if (!mesh.isMesh) return;
      verifyMesh(mesh, volumes);
      meshes++;
    });
    assert(meshes > 0);
  });
}
