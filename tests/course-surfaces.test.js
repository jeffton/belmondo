import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import * as THREE from "three";
import { makeTrack, TRACKS, TRACK_INDEX } from "../src/track.ts";
import { createTerrain } from "../src/terrain.ts";
import { buildCoastSolarPlaces } from "../src/coast-solar-places.ts";
import { buildMetropolis } from "../src/metropolis-world.ts";
import { buildDamRaceway } from "../src/dam-raceway.ts";
import { buildMonsoonFork } from "../src/monsoon-fork.ts";
import { buildNewCourseDistricts } from "../src/new-course-environments.ts";
import { buildFaultlineEnvironment } from "../src/faultline-environment.ts";
import {
  paintCourseSurface,
  resolveSurfaceTheme,
  SURFACE_DIMENSIONS,
} from "../src/course-surfaces.ts";

function recordingContext() {
  const ops = [];
  const state = { fillStyle: "", strokeStyle: "", lineWidth: 1 };
  const record =
    (name) =>
    (...args) =>
      ops.push([name, ...args]);
  const ctx = {
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(value) {
      state.fillStyle = value;
      ops.push(["fillStyle", value]);
    },
    get strokeStyle() {
      return state.strokeStyle;
    },
    set strokeStyle(value) {
      state.strokeStyle = value;
      ops.push(["strokeStyle", value]);
    },
    get lineWidth() {
      return state.lineWidth;
    },
    set lineWidth(value) {
      state.lineWidth = value;
      ops.push(["lineWidth", value]);
    },
    fillRect: record("fillRect"),
    rect: record("rect"),
    beginPath: record("beginPath"),
    closePath: record("closePath"),
    moveTo: record("moveTo"),
    lineTo: record("lineTo"),
    fill: record("fill"),
    stroke: record("stroke"),
    save: record("save"),
    restore: record("restore"),
    clip: record("clip"),
    createLinearGradient(x0, y0, x1, y1) {
      const stops = [];
      return {
        addColorStop(offset, color) {
          stops.push([offset, color]);
        },
        toJSON() {
          return ["grad", x0, y0, x1, y1, stops];
        },
      };
    },
  };
  return {
    ctx,
    digest: () =>
      createHash("sha256").update(JSON.stringify(ops)).digest("hex"),
  };
}

function disposeTree(root, terrain, textures) {
  const geometries = new Set(terrain ? terrain.geometries : []);
  const materials = new Set();
  root.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material)
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material])
        materials.add(material);
    if (object.isInstancedMesh) object.dispose();
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  Object.values(textures).forEach((texture) => texture?.dispose());
}

test("all eight active courses resolve to unique, deterministic architectural surface suites", () => {
  const themes = new Map();
  for (const config of TRACKS) {
    const theme = resolveSurfaceTheme(
      config.name,
      config.name === "PALM BREAKER",
    );
    assert(
      !themes.has(theme),
      `${config.name} shares surface theme ${theme} with ${themes.get(theme)}`,
    );
    themes.set(theme, config.name);
  }
  assert.equal(themes.size, TRACKS.length);

  for (const surface of ["concrete", "paint", "facade", "edge"]) {
    const [w, h] = SURFACE_DIMENSIONS[surface];
    assert(w >= 128 && h >= 128);
    const digests = new Set();
    for (const [theme] of themes) {
      const a = recordingContext();
      const b = recordingContext();
      paintCourseSurface(a.ctx, theme, surface, "#ff8844");
      paintCourseSurface(b.ctx, theme, surface, "#ff8844");
      assert.equal(
        a.digest(),
        b.digest(),
        `${theme}:${surface} must paint deterministically`,
      );
      digests.add(a.digest());
    }
    assert.equal(
      digests.size,
      TRACKS.length,
      `all eight courses must produce distinct ${surface} artwork`,
    );
  }
});

test("Palm Breaker and Solar Array places separate masonry, glazing and cladding with box UV scaling", () => {
  for (const index of [TRACK_INDEX.COAST, TRACK_INDEX.SOLAR]) {
    const track = makeTrack(index);
    const terrain = createTerrain(track);
    const textures = {
      concrete: new THREE.Texture(),
      paint: new THREE.Texture(),
      facade: new THREE.Texture(),
    };
    const root = buildCoastSolarPlaces(new THREE.Group(), track, textures, {
      terrain,
      heightAt: terrain.heightAt,
    });
    try {
      const maps = new Set();
      for (const mesh of root.children.filter((o) => o.isInstancedMesh)) {
        maps.add(mesh.material.map);
        const dims = mesh.geometry.getAttribute("architectureDimensions");
        if (mesh.geometry.type === "BoxGeometry")
          assert.equal(dims?.count, mesh.count);
        else assert.equal(dims, undefined);
      }
      assert(maps.has(textures.concrete));
      assert(maps.has(textures.paint));
      assert(maps.has(textures.facade));
    } finally {
      disposeTree(root, terrain, textures);
    }
  }
});

test("Vesper assigns distinct cladding maps across tower, market and freight districts", () => {
  const track = makeTrack(TRACK_INDEX.VESPER);
  const terrain = createTerrain(track);
  const scene = new THREE.Scene();
  const textures = {
    concrete: new THREE.Texture(),
    paint: new THREE.Texture(),
    facade: new THREE.Texture(),
  };
  try {
    buildMetropolis(scene, track, textures, {
      terrain,
      heightAt: terrain.heightAt,
    });
    const root = scene.getObjectByName("metropolis-districts");
    const boxMaps = new Set();
    for (const child of root.children) {
      if (!child.isInstancedMesh || !child.material.map) continue;
      if (child.geometry.type === "BoxGeometry") {
        boxMaps.add(child.material.map);
        assert.equal(
          child.geometry.getAttribute("architectureDimensions")?.count,
          child.count,
        );
      }
    }
    assert(boxMaps.has(textures.concrete), "freight/podium concrete map used");
    assert(boxMaps.has(textures.facade), "skyport/civic tower facade map used");
    assert(boxMaps.has(textures.paint), "terraces/market rainscreen map used");
  } finally {
    disposeTree(scene, terrain, textures);
  }
});

test("Monsoon raceway and fork separate concrete walls from machinery cladding with physical UVs", () => {
  const track = makeTrack(TRACK_INDEX.MONSOON);
  const terrain = createTerrain(track);
  const textures = {
    concrete: new THREE.Texture(),
    paint: new THREE.Texture(),
    water: new THREE.Texture(),
  };
  const scene = new THREE.Scene();
  try {
    const env = { terrain, heightAt: terrain.heightAt };
    const raceway = buildDamRaceway(scene, track, textures, env);
    const fork = buildMonsoonFork(scene, track, textures, env);
    for (const group of [raceway, fork]) {
      const maps = new Set();
      for (const mesh of group.children.filter((o) => o.isInstancedMesh)) {
        maps.add(mesh.material.map);
        assert.equal(
          mesh.geometry.getAttribute("architectureDimensions")?.count,
          mesh.count,
        );
      }
      assert(maps.has(textures.concrete));
      assert(maps.has(textures.paint));
    }
  } finally {
    disposeTree(scene, terrain, textures);
  }
});

test("New-course and Faultline box infrastructure preserves physical architectureDimensions UVs", () => {
  const textures = {
    concrete: new THREE.Texture(),
    paint: new THREE.Texture(),
    facade: new THREE.Texture(),
    water: new THREE.Texture(),
  };
  const monsoon = makeTrack(TRACK_INDEX.MONSOON);
  const monsoonTerrain = createTerrain(monsoon);
  const monsoonScene = new THREE.Scene();
  const naturalMap = new THREE.Texture();
  try {
    buildNewCourseDistricts(monsoonScene, monsoon, textures, {
      terrain: monsoonTerrain,
      heightAt: monsoonTerrain.heightAt,
      naturalMap,
    });
    const root = monsoonScene.getObjectByName("hydraulic-districts");
    const boxMeshes = root.children.filter(
      (o) =>
        o.isInstancedMesh &&
        o.geometry.type === "BoxGeometry" &&
        o.material.map !== naturalMap,
    );
    assert(boxMeshes.length > 0);
    for (const mesh of boxMeshes)
      assert.equal(
        mesh.geometry.getAttribute("architectureDimensions")?.count,
        mesh.count,
      );
  } finally {
    disposeTree(monsoonScene, monsoonTerrain, { ...textures, naturalMap });
  }

  const faultline = makeTrack(TRACK_INDEX.FAULTLINE);
  const faultlineTerrain = createTerrain(faultline);
  const faultlineScene = new THREE.Scene();
  const fTextures = {
    concrete: new THREE.Texture(),
    paint: new THREE.Texture(),
    facade: new THREE.Texture(),
  };
  try {
    const { group: root } = buildFaultlineEnvironment(
      faultlineScene,
      faultline,
      fTextures,
      faultlineTerrain,
    );
    for (const name of [
      "faultline-pale-infrastructure",
      "faultline-teal-infrastructure",
    ]) {
      const meshes = root.children.filter((o) => o.name === name);
      assert(meshes.length > 0);
      for (const mesh of meshes)
        assert.equal(
          mesh.geometry.getAttribute("architectureDimensions")?.count,
          mesh.count,
        );
    }
  } finally {
    disposeTree(faultlineScene, faultlineTerrain, fTextures);
  }
});
