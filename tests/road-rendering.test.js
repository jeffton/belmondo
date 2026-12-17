import assert from "node:assert/strict";
import { test } from "node:test";
import {
  Line3,
  Mesh,
  MeshBasicMaterial,
  Raycaster,
  Scene,
  Texture,
  Vector3,
} from "three";
import {
  roadEdgeProfile,
  roadFrame,
  roadPoint,
  roadStations,
  roadSurfaceEdge,
} from "../src/road-cross-section.ts";
import { roadStructure } from "../src/road-ground-profile.ts";
import { TRACKS, TRACK_INDEX, makeTrack } from "../src/track.ts";
import { vesperPodium } from "../src/vesper-podium.ts";
import { buildRoadMesh } from "../src/world-road.ts";
import { circuitSources } from "../src/light-sources.ts";

const roadMap = new Texture();
const textures = {
  road: roadMap,
  concrete: new Texture(),
  edge: new Texture(),
};
const lighting = { shade: (_point, color) => color };

function sections(track, stations) {
  return stations.slice(0, -1).flatMap((a, i) => {
    const u = (a + stations[i + 1]) / 2;
    const split = u > track.config.split[0] && u < track.config.split[1];
    return (split ? [-1, 1] : [0]).map((branch) => ({
      structure: roadStructure(track, u, branch),
      frame: roadFrame(track, u * track.length, branch),
    }));
  });
}

function cast(meshes, frame, x, y = 6, end = 10) {
  const origin = roadPoint(frame, x, y);
  const direction = frame.up.clone().negate();
  return new Raycaster(origin, direction, 0, end).intersectObjects(meshes);
}

for (const [index, config] of TRACKS.entries()) {
  test(`${config.name}: one inclined face runs from the flat lane to the crown, with a fascia only on real spans`, () => {
    const track = makeTrack(index),
      stations = roadStations(track),
      scene = new Scene();
    for (const _ of buildRoadMesh(
      scene,
      track,
      stations,
      textures,
      lighting,
      0,
    )) {
    }
    const roads = scene.children.filter((mesh) => mesh.name === "road-surface");
    const structures = scene.children.filter(
      (mesh) => mesh.name === "road-structure",
    );
    const candidates = sections(track, stations);
    for (let i = 0; i < candidates.length; i += 37) {
      const { frame } = candidates[i];
      if (track.gap(frame.u)) continue;
      for (const side of [-1, 1]) {
        const { toe, x, rise } = roadEdgeProfile(frame, side);
        if (rise < 0.5) continue;
        const hit = cast(roads, frame, (toe + x) / 2)[0];
        assert.ok(hit, `no bank at ${frame.u}/${frame.branch}/${side}`);
        const uv = hit.object.geometry.attributes.deckBank;
        assert.deepEqual(
          [hit.face.a, hit.face.b, hit.face.c].map((j) => uv.getY(j)),
          [side, side, side],
          `unpainted bank at ${frame.u}/${frame.branch}/${side}`,
        );
      }
    }
    const ground = candidates.find(
      ({ frame, structure }) =>
        structure === "ground" &&
        !frame.branch &&
        frame.u > 0.025 &&
        roadEdgeProfile(frame, 1).rise > 2,
    );
    assert.ok(
      ground,
      "course exposes a fully formed bank outside a special section",
    );
    const { frame } = ground,
      { toe, x: lip } = roadEdgeProfile(frame, 1);
    const x = (t) => toe + (lip - toe) * t;
    const hits = [0, 0.09, 0.28, 0.55, 0.81, 0.94].map(
      (t) => cast(roads, frame, x(t))[0],
    );
    assert.ok(
      hits.every(Boolean),
      "no holes between the main deck and the crown",
    );
    const heights = hits.map(({ point }) =>
      point.clone().sub(frame.p).dot(frame.up),
    );
    assert.ok(heights.slice(1).every((height, i) => height > heights[i]));
    assert.ok(
      heights.at(-1) - heights[0] > 3.2 && heights.at(-1) - heights[0] < 3.75,
      "the lower civil shoulder has real relief beyond the rail",
    );
    const floorMaterial = cast(roads, frame, toe - 1)[0].object.material;
    assert.equal(floorMaterial.map.name, "deck-asphalt");
    assert.notEqual(
      floorMaterial.map,
      roadMap,
      "scenery keeps its existing texture",
    );
    assert.ok(
      hits.every(({ object }) => object.material === floorMaterial),
      "lane and bank use the same finish and draw material",
    );
    const { geometry } = hits[0].object;
    assert.equal(
      geometry.attributes.normal.count,
      geometry.attributes.position.count,
    );
    assert.ok(geometry.attributes.normal.array.every(Number.isFinite));
    const floor = cast(roads, frame, toe - 1)[0],
      bank = hits[3];
    assert.ok(
      floor.normal.dot(bank.normal) < 0.94,
      "the flat deck has a visible crease where the single plane begins",
    );
    for (const hit of hits.slice(1))
      assert.ok(
        bank.normal.dot(hit.normal) > 0.99,
        "no second horizontal facet from toe to crown",
      );
    const inlay = (hit) =>
      hit.object.geometry.attributes.deckBank.getY(hit.face.a);
    assert.equal(
      inlay(floor),
      0,
      "bank pigment never reaches the established racing lane",
    );
    assert.ok(inlay(bank) > 0);
    assert.equal(
      cast(roads, frame, lip + 0.35).length,
      0,
      "the roadway ends at the natural crown",
    );
    assert.equal(
      cast(structures, frame, frame.clipMax / 2).length,
      0,
      "no hidden generic concrete underneath the land",
    );
    const bridge = candidates.find(
      ({ structure, frame }) => structure === "bridge" && frame.u > 0.02,
    );
    if (bridge) {
      const beneath = cast(structures, bridge.frame, 0, -0.5, 3);
      assert.ok(beneath.length, "authored bridge retains its underside");
      assert.ok(
        new Raycaster(
          roadPoint(bridge.frame, roadEdgeProfile(bridge.frame, 1).x + 2, 0.5),
          bridge.frame.right.clone().negate(),
          0,
          4,
        ).intersectObjects(structures).length,
        "the outside edge of the bridge has a real supporting fascia below its crown",
      );
    }
  });
}

test("Noctilucent's dock lamps and dispatch windows reach their lower tunnel bays", () => {
  const track = makeTrack(TRACK_INDEX.NOCTILUCENT);
  const scene = new Scene();
  const entry = track.config.tunnel[0] * track.length;
  for (const _ of buildRoadMesh(
    scene,
    track,
    roadStations(track),
    textures,
    lighting,
    0,
  )) {
  }
  const lamps = circuitSources(scene).filter(({ cover }) => !cover);
  function range(s, branch, lateral = 0) {
    const frame = roadFrame(track, entry + s, branch);
    const point = roadPoint(frame, lateral, 0);
    return lamps.filter(
      ({ start, end, radius }) =>
        new Line3(start, end)
          .closestPointToPoint(point, true, new Vector3())
          .distanceTo(point) < radius,
    );
  }
  assert(range(69, -1).some(({ color }) => color.b > color.r));
  assert(range(193, -1, 17).some(({ color }) => color.r > color.b));
  assert.equal(range(69, 1).length, 0, "upper route is separated at this dock");
});

test("the outer slopes stay welded at both ends of every split, including the Solar tunnel exit", () => {
  for (const [index] of TRACKS.entries()) {
    const track = makeTrack(index);
    for (const u of track.config.split) {
      const single = roadFrame(track, u * track.length, 0);
      for (const branch of [-1, 1]) {
        const fork = roadFrame(track, u * track.length, branch);
        const outer = -fork.innerSide;
        assert(
          roadSurfaceEdge(fork, outer).distanceTo(
            roadSurfaceEdge(single, outer),
          ) < 0.001,
          `${track.config.name} ${u} crown on fork ${branch}`,
        );
        const toe = (f) => roadPoint(f, roadEdgeProfile(f, outer).toe, 0);
        assert(
          toe(fork).distanceTo(toe(single)) < 0.001,
          `${track.config.name} ${u} toe on fork ${branch}`,
        );
      }
    }
  }
});

test("Vesper plazas reach the precise paved crown on the ground side of the fork bridges", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const stations = roadStations(track);
  const { tops } = vesperPodium(track);
  const material = new MeshBasicMaterial();
  const plazas = tops.map((geometry) => new Mesh(geometry, material));
  const terrain = (u, side) => {
    const i = stations.findIndex((station) => station > u);
    const a = roadFrame(track, stations[i - 1] * track.length, 1);
    const b = roadFrame(track, stations[i] * track.length, 1);
    const f = roadFrame(track, u * track.length, 1);
    const fraction = (u - stations[i - 1]) / (stations[i] - stations[i - 1]);
    const crown = roadSurfaceEdge(a, side).lerp(
      roadSurfaceEdge(b, side),
      fraction,
    );
    const right = f.right.clone().setY(0).normalize();
    const probe = crown.clone().addScaledVector(right, 0.1 * side);
    const origin = probe.clone().add(new Vector3(0, 0.5, 0));
    return new Raycaster(origin, new Vector3(0, -1, 0), 0, 1).intersectObjects(
      plazas,
    );
  };
  for (const [start, end] of [
    [0.296, 0.306],
    [0.334, 0.344],
  ]) {
    const near = 0.1 / track.length;
    assert.ok(terrain(start - near, 1).length, `floating approach at ${start}`);
    assert.ok(terrain(end + near, 1).length, `floating exit at ${end}`);
    for (const u of [start + near, (start + end) / 2, end - near])
      assert.equal(
        terrain(u, 1).length,
        0,
        "plaza crosses authored open bridge",
      );
  }
  material.dispose();
});
