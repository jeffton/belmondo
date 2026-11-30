import { isCoastLayout, type Track, type TrackFrame } from "./track.ts";
import * as THREE from "three";
import { createNearestPointIndex } from "./nearest-point-index.ts";
import {
  bridgeApproachGrade,
  roadCanals,
  roadStructure,
} from "./road-ground-profile.ts";
import { excavationHill, formationHeight } from "./terrain-excavations.ts";
import { buildRoadbed, indexRoadbed } from "./terrain-roadbed.ts";
import { vesperPodium } from "./vesper-podium.ts";
import { frontageAnchor } from "./waterfront-frontage.ts";
import { createFaultlineWorkingCut } from "./faultline-processing.ts";
import { carveMonsoonLock } from "./monsoon-lock-landform.ts";
import {
  createCoastSolarLandform,
  retainsCoastGallery,
} from "./coast-solar-landform.ts";
import {
  createNightHarborBasin,
  nightHarborBaseHeight,
} from "./night-harbor.ts";
import {
  createCinderRidgeLandform,
  cinderRidgeBaseHeight,
  cinderRidgeExposure,
  createCinderWorksLandform,
  cinderWorksLandHeight,
} from "./cinder-works.ts";
import { getWaterfrontDistricts } from "./course-geography.ts";
import { getFinishDistrictLayout } from "./finish-district.ts";
import {
  faultlineLandHeight,
  faultlineGroundColor,
  faultlineFloodedCut,
} from "./faultline-landform.ts";
import {
  newCourseRecipe,
  assertKnownEnvironment,
  biomeLandHeight,
} from "./new-course-recipes.ts";

const smooth = (a: number, b: number, x: number) =>
  THREE.MathUtils.smoothstep(x, a, b);
const STEP = 23;

/** Sink the transformed lower silhouette into the actual land, including slopes. */
export function groundedGeometryOffset(
  geometry: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  heightAt: (x: number, z: number) => number,
  embed = 1.2,
) {
  const positions = geometry.attributes.position;
  const points = [];
  let bottom = Infinity,
    top = -Infinity;
  for (let i = 0; i < positions.count; i++) {
    const p = new THREE.Vector3()
      .fromBufferAttribute(positions, i)
      .applyMatrix4(matrix);
    points.push(p);
    bottom = Math.min(bottom, p.y);
    top = Math.max(top, p.y);
  }
  const feet = points.filter((p) => p.y <= bottom + (top - bottom) * 0.2);
  return Math.min(...feet.map((p) => heightAt(p.x, p.z) - p.y)) - embed;
}

/**
 * One indexed surface is shared by scenery foundations and the rendered land.
 * `prepared` is the transferable CPU result from another createTerrain(track):
 * { heights: Float32Array, geometries: [{ attributes, index }] }, where each
 * attribute/index is { array: TypedArray, itemSize, normalized }. Hydration
 * skips earthworks and mesh generation; queries retain the exact same surface.
 */
export interface TerrainAttribute {
  array: THREE.TypedArray;
  itemSize: number;
  normalized: boolean;
}
export interface PreparedTerrain {
  heights: Float32Array;
  roadbedChunks: number;
  geometries: {
    attributes: Record<string, TerrainAttribute>;
    index: TerrainAttribute;
  }[];
}
export type Terrain = ReturnType<typeof createTerrain>;
export function createTerrain(track: Track, prepared?: PreparedTerrain) {
  assertKnownEnvironment(track);
  const recipe = newCourseRecipe(track);
  const faultline = track.config.name === "FAULTLINE";
  const floodedCut = faultline ? faultlineFloodedCut(track) : null;
  const desert = track.config.name === "SOLAR ARRAY";
  const harbor = track.config.name === "NOCTILUCENT";
  const limestoneCoast = isCoastLayout(track.config.layoutId);
  const harborBasin = harbor ? createNightHarborBasin(track) : null;
  const volcanic = recipe?.biome === "volcanic";
  const cinderRidge = volcanic ? createCinderRidgeLandform(track) : null;
  const cinderWorks = volcanic ? createCinderWorksLandform(track) : null;
  const workingCut = faultline ? createFaultlineWorkingCut(track) : null;
  const slopeColored =
    faultline ||
    limestoneCoast ||
    ["polar", "hydraulic", "volcanic"].includes(recipe?.biome ?? "");
  const samples: (TrackFrame & { branch: number })[] = [];
  const count = Math.ceil(track.length / 7);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const branches =
      u > track.config.split[0] && u < track.config.split[1] ? [-1, 1] : [0];
    for (const branch of branches)
      samples.push({ ...track.frame(u * track.length, branch), branch });
  }
  const placesLandform = createCoastSolarLandform(track, samples);
  const galleries = limestoneCoast
    ? getWaterfrontDistricts(track).filter(([start]) =>
        retainsCoastGallery(start),
      )
    : [];
  const minX = Math.min(...samples.map((f) => f.p.x));
  const maxX = Math.max(...samples.map((f) => f.p.x));
  const minZ = Math.min(...samples.map((f) => f.p.z));
  const maxZ = Math.max(...samples.map((f) => f.p.z));
  const EXTENT =
    Math.ceil((Math.max(-minX, maxX, -minZ, maxZ) + 350) / (STEP * 10)) *
    STEP *
    10;
  const CELLS = (EXTENT * 2) / STEP;
  const STRIDE = CELLS + 1;
  const centerX = (minX + maxX) / 2,
    centerZ = (minZ + maxZ) / 2;
  const radiusX = (maxX - minX) / 2 + 300,
    radiusZ = (maxZ - minZ) / 2 + 300;
  const crossings = roadCanals(track).map((u) => {
    const f = track.frame(u * track.length);
    return {
      p: f.p,
      forward: new THREE.Vector2(f.tangent.x, f.tangent.z).normalize(),
    };
  });
  function waterway(x: number, z: number) {
    let cut = 0;
    for (const f of crossings) {
      const along = Math.abs(
        (x - f.p.x) * f.forward.x + (z - f.p.z) * f.forward.y,
      );
      const across = Math.abs(
        (x - f.p.x) * f.forward.y - (z - f.p.z) * f.forward.x,
      );
      cut = Math.max(
        cut,
        (1 - smooth(24, 60, along)) * (1 - smooth(230, 350, across)),
      );
    }
    return cut;
  }
  const jump =
    track.config.jump === null
      ? null
      : track.frame(
          (track.config.jump + track.config.gapLength! / 2) * track.length,
        );
  const ravineHalfLength = jump
    ? (track.config.gapLength! * track.length) / 2 + 12
    : null;
  const jumpForward = jump
    ? new THREE.Vector2(jump.tangent.x, jump.tangent.z).normalize()
    : null;
  function ravine(x: number, z: number) {
    if (!jump) return 0;
    const along = Math.abs(
      (x - jump.p.x) * jumpForward!.x + (z - jump.p.z) * jumpForward!.y,
    );
    const across = Math.abs(
      (x - jump.p.x) * jumpForward!.y - (z - jump.p.z) * jumpForward!.x,
    );
    return (
      (1 - smooth(ravineHalfLength!, ravineHalfLength! + 60, along)) *
      (1 - smooth(100, 230, across))
    );
  }
  const faultlineDistricts = faultline
    ? [
        [0.075, -1],
        [0.165, -1],
        [0.285, 1],
        [0.38, -1],
        [0.77, 1],
        [0.87, 1],
        [0.94, -1],
      ].map(([u, side]) => {
        const f = track.frame(u * track.length);
        const right = new THREE.Vector3(
          f.tangent.z,
          0,
          -f.tangent.x,
        ).normalize();
        const forward = new THREE.Vector3(
          f.tangent.x,
          0,
          f.tangent.z,
        ).normalize();
        return {
          center: f.p.clone().addScaledVector(right, side * (f.width + 100)),
          right,
          forward,
          y: f.p.y - 4.5,
        };
      })
    : [];
  const nearestIndex =
    !prepared && createNearestPointIndex(samples.map((f) => f.p));
  function nearest(x: number, z: number) {
    const frame =
      samples[
        (nearestIndex as ReturnType<typeof createNearestPointIndex>)(x, z)
      ];
    const distance2 = (x - frame.p.x) ** 2 + (z - frame.p.z) ** 2;
    return { frame, distance: Math.sqrt(distance2) };
  }
  function landHeight(x: number, z: number) {
    const { frame: f, distance } = nearest(x, z);
    const r = Math.hypot((x - centerX) / radiusX, (z - centerZ) / radiusZ);
    let base;
    if (faultline) {
      base = workingCut!(x, z, faultlineLandHeight(x, z));
    } else if (recipe) {
      base = biomeLandHeight(recipe, x, z, {
        centerX,
        centerZ,
        radiusX,
        radiusZ,
        distance,
        roadY: f.p.y,
      });
      if (volcanic) base = cinderRidgeBaseHeight(cinderRidge!, x, z, base);
    } else if (desert) {
      const strata = 12 * Math.sin(z * 0.006 + x * 0.002);
      const mesa = smooth(80, 170, distance) * (1 - smooth(350, 650, distance));
      base =
        40 + strata + mesa * (65 + 45 * Math.sin(x * 0.004 - z * 0.003) ** 2);
    } else if (harbor) {
      base = nightHarborBaseHeight(
        harborBasin!,
        x,
        z,
        -25 + (1 - smooth(0.85, 1.15, r)) * 66,
      );
    } else {
      const island = 1 - smooth(0.74, 1.05, r);
      const headland = (1 - smooth(0.2, 0.8, r)) * 64;
      base = -27 + island * 76 + headland + 8 * Math.sin(z * 0.006) * island;
    }
    const subgrade =
      f.p.y - (f.up.x * (x - f.p.x) + f.up.z * (z - f.p.z)) / f.up.y - 4.5;
    const native = excavationHill(track, f, x, z, base);
    const longitude =
      recipe?.biome === "metropolis" || (faultline && track.gap(f.u))
        ? 0
        : bridgeApproachGrade(track, f.u, f.branch);
    const reach = faultline ? 115 : desert ? 218 : 170;
    let y = formationHeight(
      distance - f.width,
      native,
      subgrade,
      longitude,
      reach,
    );
    if (floodedCut && distance > f.width + 29) {
      const dx = x - floodedCut.center.x,
        dz = z - floodedCut.center.z;
      const across =
        Math.abs(dx * floodedCut.right.x + dz * floodedCut.right.z) /
        floodedCut.width;
      const along =
        Math.abs(dx * floodedCut.forward.x + dz * floodedCut.forward.z) /
        floodedCut.length;
      // A retained working reservoir cut into the high BENCH, not a floating plane.
      const basin = 1 - smooth(0.79, 1.04, Math.max(across, along));
      y = THREE.MathUtils.lerp(y, Math.min(y, floodedCut.water - 19), basin);
    }
    // The outer Coast fork follows a sea cliff, beyond the existing occupied
    // waterfront galleries. The inner fork retains its sheltered rock shelf.
    if (!recipe && !desert && !harbor && f.branch === 1) {
      const along = smooth(0.315, 0.34, f.u) * (1 - smooth(0.405, 0.435, f.u));
      const outside = (x - f.p.x) * f.right.x + (z - f.p.z) * f.right.z;
      const inlet = along * smooth(f.width + 65, f.width + 125, outside);
      const viaduct =
        smooth(0.325, 0.345, f.u) *
        (1 - smooth(0.395, 0.415, f.u)) *
        (1 - smooth(f.width + 80, f.width + 180, distance));
      y = THREE.MathUtils.lerp(y, Math.min(y, -25), Math.max(inlet, viaduct));
    }
    if (!recipe && !desert && !harbor && f.branch === -1) {
      // The bore is excavated through a continuous headland, not a canopy
      // beside a second road. Its separate mesh provides the actual roof;
      // whole-cell excavation below keeps both real decks unobstructed.
      const headland =
        smooth(0.322, 0.337, f.u) * (1 - smooth(0.38, 0.395, f.u));
      const shoulder = smooth(f.width + 10, f.width + 48, distance);
      const outer = 1 - smooth(f.width + 105, f.width + 180, distance);
      y = THREE.MathUtils.lerp(
        y,
        Math.max(y, f.p.y + 50),
        headland * shoulder * outer,
      );
    }
    const channel = faultline ? 0 : Math.max(waterway(x, z), ravine(x, z));
    y = THREE.MathUtils.lerp(y, desert ? 15 : -25, channel);
    if (recipe?.biome === "volcanic" && f.branch === -1) {
      const [start, end] = track.config.split;
      const phase = (f.u - start) / (end - start);
      // A continuous excavated basalt gorge follows the lower reverse bends.
      // Keep both noses open; the upper rim remains exposed. Whole-cell deck
      // excavation below also clears the banked inside edge of this landform.
      const gorge = smooth(0.18, 0.32, phase) * (1 - smooth(0.68, 0.82, phase));
      const shoulder = smooth(f.width + 18, f.width + 48, distance);
      const rim = 1 - smooth(f.width + 70, f.width + 125, distance);
      y = THREE.MathUtils.lerp(
        y,
        Math.max(y, f.p.y + 34),
        gorge * shoulder * rim,
      );
    }
    if (recipe?.biome === "hydraulic") {
      const [start, end] = track.config.sections.dryLock!;
      // Excavated reservoir shelves stay below the retained local water, while
      // the dry road remains lower still. No water is placed on the deck.
      if (f.u >= start - 0.015 && f.u <= end + 0.015 && distance < 145)
        y = Math.min(y, f.p.y + 16);
    }
    for (const site of faultlineDistricts) {
      const dx = x - site.center.x,
        dz = z - site.center.z;
      const across = Math.abs(dx * site.right.x + dz * site.right.z);
      const along = Math.abs(dx * site.forward.x + dz * site.forward.z);
      const footprint =
        (1 - smooth(58, 87, across)) * (1 - smooth(39, 68, along));
      y = THREE.MathUtils.lerp(y, site.y, footprint);
    }
    if (volcanic) y = cinderWorksLandHeight(cinderWorks!, x, z, y);
    return placesLandform(x, z, y);
  }
  const heights = prepared?.heights ?? new Float32Array(STRIDE * STRIDE);
  if (!prepared) {
    for (let iz = 0; iz <= CELLS; iz++)
      for (let ix = 0; ix <= CELLS; ix++) {
        heights[iz * STRIDE + ix] = landHeight(
          -EXTENT + ix * STEP,
          -EXTENT + iz * STEP,
        );
      }
    // Constrain whole triangles intersecting ANY deck, including both split branches.
    // Clamping only a nearest centreline or individual vertices misses lower routes.
    const lowerCell = (
      x: number,
      z: number,
      ceiling: number | ((x: number, z: number) => number),
    ) => {
      const ix = Math.floor((x + EXTENT) / STEP),
        iz = Math.floor((z + EXTENT) / STEP);
      if (ix < 0 || iz < 0 || ix >= CELLS || iz >= CELLS) return;
      for (const index of [
        iz * STRIDE + ix,
        iz * STRIDE + ix + 1,
        (iz + 1) * STRIDE + ix,
        (iz + 1) * STRIDE + ix + 1,
      ]) {
        const vertexX = -EXTENT + (index % STRIDE) * STEP;
        const vertexZ = -EXTENT + Math.floor(index / STRIDE) * STEP;
        heights[index] = Math.min(
          heights[index],
          typeof ceiling === "function" ? ceiling(vertexX, vertexZ) : ceiling,
        );
      }
    };
    if (faultline) {
      // Reserve every actual spectator footprint in the shared collision land,
      // including end bays on both sides of the wrapped finish straight.
      for (const stand of getFinishDistrictLayout(track)) {
        for (let x = -stand.width / 2 - 3; x <= stand.width / 2 + 3; x += 2) {
          for (
            let z = -stand.length / 2 - 3;
            z <= stand.length / 2 + 3;
            z += 2
          ) {
            const p = stand.center
              .clone()
              .addScaledVector(stand.right, x)
              .addScaledVector(stand.forward, z);
            lowerCell(p.x, p.z, stand.frame.p.y - 4.5);
          }
        }
      }
    }
    if (recipe?.biome === "hydraulic") {
      carveMonsoonLock(track, lowerCell);
      // Excavate the full authored flume beneath its visible water mesh. Apply
      // the cut through lowerCell so heightAt and the rendered terrain triangles
      // share the same earthworks; the gravity path and water elevation stay put.
      const [start, end] = track.config.sections.spillwayDive!;
      const count = Math.ceil(((end - start) * track.length) / 12);
      for (let i = 0; i <= count; i++) {
        const u = start + ((end - start) * i) / count;
        const f = track.frame(u * track.length);
        const right = new THREE.Vector3(
          f.tangent.z,
          0,
          -f.tangent.x,
        ).normalize();
        for (let offset = f.width + 6; offset <= f.width + 59; offset += 3) {
          const p = f.p.clone().addScaledVector(right, offset);
          lowerCell(p.x, p.z, f.p.y - 3.5);
        }
      }
    }
    for (const f of samples) {
      const bounds = track.bounds(f.u * track.length, f.branch);
      // Grade against the actual sloped/banked deck plane at each CELL CORNER.
      // A single centreline ceiling either clips the lowered edge or leaves the
      // raised edge floating; banking rotates right/up but not the centreline.
      const deckCeiling = (x: number, z: number) =>
        f.p.y - (f.up.x * (x - f.p.x) + f.up.z * (z - f.p.z)) / f.up.y - 4.5;
      for (let x = bounds.clipMin - 7; x <= bounds.clipMax + 7; x += 3) {
        lowerCell(f.p.x + f.right.x * x, f.p.z + f.right.z * x, deckCeiling);
      }
    }
    if (!recipe && !desert && !harbor) {
      // Occupied waterfront floors are authored relative to the road. Clear their
      // basements in the land itself; do not push terrain through existing shops.
      for (const [start, end, branch, side] of galleries) {
        // Match the occupied basement slabs emitted by buildFlagship: each bay
        // has one horizontal longitudinal axis, not a continuously climbing floor.
        const bays = Math.ceil(((end - start) * track.length) / 25);
        for (let i = 0; i < bays; i++) {
          const a = track.frame(
            (start + ((end - start) * i) / bays) * track.length,
            branch,
          );
          const b = track.frame(
            (start + ((end - start) * (i + 1)) / bays) * track.length,
            branch,
          );
          const station =
            (start + ((end - start) * (i + 0.5)) / bays) * track.length;
          const f = track.frame(station, branch);
          const anchor = frontageAnchor(track, station, branch, side);
          const forward = new THREE.Vector2(
            f.tangent.x,
            f.tangent.z,
          ).normalize();
          const determinant = f.right.x * forward.y - f.right.z * forward.x;
          const ceiling = (px: number, pz: number) => {
            const localX =
              ((px - anchor.x) * forward.y - (pz - anchor.z) * forward.x) /
              determinant;
            return anchor.y + f.right.y * localX - 6.5;
          };
          const half = a.p.distanceTo(b.p) * 0.45 + 3;
          for (let x = f.width + 3; x <= f.width + 39; x += 3)
            for (let z = -half; z <= half + 3; z += 3)
              lowerCell(
                anchor.x + side * f.right.x * x + forward.x * z,
                anchor.z + side * f.right.z * x + forward.y * z,
                ceiling,
              );
        }
      }
      const terminal = track.frame(0.232 * track.length);
      const forward = new THREE.Vector2(
        terminal.tangent.x,
        terminal.tangent.z,
      ).normalize();
      for (let x = terminal.width + 22; x <= terminal.width + 133; x += 5)
        for (let z = -80; z <= 80; z += 5)
          lowerCell(
            terminal.p.x + terminal.right.x * x + forward.x * z,
            terminal.p.z + terminal.right.z * x + forward.y * z,
            terminal.p.y - 10,
          );
    }
  }
  function cellAt(x: number, z: number) {
    const gx = (x + EXTENT) / STEP,
      gz = (z + EXTENT) / STEP;
    if (gx < 0 || gz < 0 || gx >= CELLS || gz >= CELLS) return null;
    const ix = Math.floor(gx),
      iz = Math.floor(gz);
    return { ix, iz, u: gx - ix, v: gz - iz };
  }
  function baseHeight(x: number, z: number) {
    const cell = cellAt(x, z);
    if (!cell) return -25;
    const { ix, iz, u, v } = cell;
    const a = heights[iz * STRIDE + ix],
      b = heights[iz * STRIDE + ix + 1];
    const c = heights[(iz + 1) * STRIDE + ix],
      d = heights[(iz + 1) * STRIDE + ix + 1];
    return u + v <= 1
      ? a + (b - a) * u + (c - a) * v
      : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  function sweepBase(from: THREE.Vector3, to: THREE.Vector3, clearance = 1.1) {
    // Split the sweep at every crossed grid boundary and triangle diagonal.
    // Height difference is linear inside each exact rendered triangle.
    const delta = to.clone().sub(from);
    const times = [0, 1];
    for (const axis of ["x", "z"] as const) {
      if (delta[axis] === 0) continue;
      const low = Math.max(
        0,
        Math.ceil((Math.min(from[axis], to[axis]) + EXTENT) / STEP),
      );
      const high = Math.min(
        CELLS,
        Math.floor((Math.max(from[axis], to[axis]) + EXTENT) / STEP),
      );
      for (let n = low; n <= high; n++) {
        const t = (-EXTENT + n * STEP - from[axis]) / delta[axis];
        if (t > 0 && t < 1) times.push(t);
      }
    }
    times.sort((a, b) => a - b);
    const breaks = [...times];
    for (let i = 0; i < times.length - 1; i++) {
      const middle = (times[i] + times[i + 1]) / 2;
      const cell = cellAt(from.x + delta.x * middle, from.z + delta.z * middle);
      if (!cell || delta.x + delta.z === 0) continue;
      const diagonal = -2 * EXTENT + (cell.ix + cell.iz + 1) * STEP;
      const t = (diagonal - from.x - from.z) / (delta.x + delta.z);
      if (t > times[i] && t < times[i + 1]) breaks.push(t);
    }
    breaks.sort((a, b) => a - b);
    for (let i = 0; i < breaks.length - 1; i++) {
      const a = breaks[i],
        b = breaks[i + 1],
        middle = (a + b) / 2;
      const cell = cellAt(from.x + delta.x * middle, from.z + delta.z * middle);
      if (!cell) continue;
      // Get one triangle's plane, also valid at its boundary endpoints.
      const { ix, iz } = cell;
      const h00 = heights[iz * STRIDE + ix],
        h10 = heights[iz * STRIDE + ix + 1];
      const h01 = heights[(iz + 1) * STRIDE + ix],
        h11 = heights[(iz + 1) * STRIDE + ix + 1];
      const lower = cell.u + cell.v <= 1;
      const dx = (lower ? h10 - h00 : h11 - h01) / STEP;
      const dz = (lower ? h01 - h00 : h11 - h10) / STEP;
      const x0 = -EXTENT + ix * STEP,
        z0 = -EXTENT + iz * STEP;
      const plane = (x: number, z: number) =>
        lower
          ? h00 + (x - x0) * dx + (z - z0) * dz
          : h11 + (x - x0 - STEP) * dx + (z - z0 - STEP) * dz;
      const distance = (t: number) =>
        from.y +
        delta.y * t -
        clearance -
        plane(from.x + delta.x * t, from.z + delta.z * t);
      const da = distance(a),
        db = distance(b);
      if (da > 0 && db > 0) continue;
      const fraction = da <= 0 ? a : a + ((b - a) * da) / (da - db);
      const point = from.clone().addScaledVector(delta, fraction);
      point.y = plane(point.x, point.z);
      return {
        fraction,
        point,
        normal: new THREE.Vector3(-dx, 1, -dz).normalize(),
      };
    }
    return null;
  }
  const mineralTint = new THREE.Color();
  function meshSlope(x: number, z: number) {
    if (!slopeColored) return 0;
    const sample = (ix: number, iz: number) =>
      heights[
        THREE.MathUtils.clamp(iz, 0, CELLS) * STRIDE +
          THREE.MathUtils.clamp(ix, 0, CELLS)
      ];
    return (
      Math.hypot(
        sample(x + 1, z) - sample(x - 1, z),
        sample(x, z + 1) - sample(x, z - 1),
      ) /
      (STEP * 2)
    );
  }
  function paintGround(
    x: number,
    h: number,
    z: number,
    tint: THREE.Color,
    slope = meshSlope(
      Math.round((x + EXTENT) / STEP),
      Math.round((z + EXTENT) / STEP),
    ),
  ) {
    const variation = Math.sin(x * 0.021) * Math.cos(z * 0.017) * 0.025;
    if (faultline) {
      faultlineGroundColor(x, h, z, tint, slope);
    } else if (recipe) {
      const [hue, saturation, lightness] = recipe.ground;
      if (recipe.biome === "polar") {
        // Snow gathers on quiet shelves; steep cuts expose blue ice.
        tint.setHSL(0.53, 0.18, 0.83);
        mineralTint.setHSL(0.55, 0.44, 0.47);
        tint.lerp(mineralTint, smooth(0.35, 0.95, slope));
      } else if (recipe.biome === "hydraulic") {
        // Deep green uplands give way to earth on excavated banks.
        tint.setHSL(hue, 0.46, 0.26);
        mineralTint.setHSL(0.1, 0.25, 0.34);
        tint.lerp(mineralTint, smooth(0.24, 0.75, slope));
      } else if (recipe.biome === "volcanic") {
        // Cool basalt carries a few broad, softly bounded mineral beds.
        const sulfur =
          Math.sin(x * 0.0025 + z * 0.0018) +
          Math.cos(x * 0.0013 - z * 0.0021) * 0.25;
        tint.setHSL(
          0.64,
          saturation,
          lightness - smooth(0.3, 0.9, slope) * 0.035,
        );
        mineralTint.setHSL(0.145, 0.48, 0.49);
        tint.lerp(
          mineralTint,
          smooth(0.88, 1.12, sulfur) * (1 - smooth(0.65, 1.2, slope)),
        );
        mineralTint.setHSL(0.59, 0.16, 0.54);
        tint.lerp(
          mineralTint,
          cinderRidgeExposure(cinderRidge!, x, h, z, slope) * 0.72,
        );
      } else tint.setHSL(hue, saturation, lightness + variation);
    } else if (desert) tint.setHSL(0.052, 0.54, 0.47 + h * 0.0006 + variation);
    else if (harbor) tint.setHSL(0.61, 0.32, 0.3 + variation);
    else if (limestoneCoast) {
      tint.setHSL(0.235, 0.42, 0.4 + variation);
      mineralTint.setHSL(0.114, 0.34, 0.66 + variation);
      const cliff = smooth(0.24, 0.76, slope);
      const strand = 1 - smooth(-8, 23, h);
      tint.lerp(mineralTint, Math.max(cliff, strand));
    } else tint.setHSL(0.36, 0.46, 0.34 + h * 0.0005 + variation);
  }
  // Spatial chunks cull distant land instead of drawing the entire heightfield.
  const geometries = prepared
    ? prepared.geometries.map((data) => {
        const geometry = new THREE.BufferGeometry();
        for (const [name, attribute] of Object.entries(data.attributes))
          geometry.setAttribute(
            name,
            new THREE.BufferAttribute(
              attribute.array,
              attribute.itemSize,
              attribute.normalized,
            ),
          );
        geometry.setIndex(
          new THREE.BufferAttribute(
            data.index.array,
            data.index.itemSize,
            data.index.normalized,
          ),
        );
        geometry.computeBoundingSphere();
        return geometry;
      })
    : [];
  if (!prepared) {
    const chunkCells = 20;
    for (let row = 0; row < CELLS; row += chunkCells)
      for (let col = 0; col < CELLS; col += chunkCells) {
        const geometry = new THREE.PlaneGeometry(
          chunkCells * STEP,
          chunkCells * STEP,
          chunkCells,
          chunkCells,
        );
        geometry.rotateX(-Math.PI / 2);
        const positions = geometry.attributes.position;
        const uv = geometry.attributes.uv;
        const colors = [];
        const tint = new THREE.Color();
        for (let iz = 0; iz <= chunkCells; iz++)
          for (let ix = 0; ix <= chunkCells; ix++) {
            const index = iz * (chunkCells + 1) + ix;
            const x = -EXTENT + (col + ix) * STEP,
              z = -EXTENT + (row + iz) * STEP;
            const h = heights[(row + iz) * STRIDE + col + ix];
            positions.setXYZ(index, x, h, z);
            uv.setXY(index, x / 45, z / 45);
            paintGround(x, h, z, tint, meshSlope(col + ix, row + iz));
            colors.push(tint.r, tint.g, tint.b);
          }
        geometry.setAttribute(
          "color",
          new THREE.Float32BufferAttribute(colors, 3),
        );
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        geometries.push(geometry);
      }
  }
  const roadbed = prepared
    ? geometries.slice(geometries.length - prepared.roadbedChunks)
    : buildRoadbed(track, baseHeight, paintGround, (u, branch, side) =>
        galleries.some(
          ([start, end, route, flank]) =>
            route === branch &&
            flank === side &&
            u >= start - 0.002 &&
            u <= end + 0.002,
        ),
      );
  if (!prepared) geometries.push(...roadbed);
  let vergeIndex: ReturnType<typeof indexRoadbed>;
  let pavingIndex: ReturnType<typeof indexRoadbed>;
  const vergeSurface = () => (vergeIndex ??= indexRoadbed(roadbed));
  function pavingSurface() {
    if (!pavingIndex) {
      const { tops, walls } = vesperPodium(track);
      pavingIndex = indexRoadbed([...tops, ...walls]);
    }
    return pavingIndex;
  }
  const urban = recipe?.biome === "metropolis";
  const heightAt = (x: number, z: number) =>
    roadbed.length
      ? vergeSurface().heightAt(x, z, baseHeight(x, z))
      : baseHeight(x, z);
  const cameraHeightAt = (x: number, z: number, ceiling: number) =>
    urban
      ? pavingSurface().heightAt(x, z, baseHeight(x, z), ceiling)
      : heightAt(x, z);
  const formationFootprint: ReturnType<typeof indexRoadbed>["footprint"] = (
    ...args
  ) => (roadbed.length ? vergeSurface().footprint(...args) : []);
  function sweepSurface(
    from: THREE.Vector3,
    to: THREE.Vector3,
    clearance = 1.1,
  ) {
    const base = sweepBase(from, to, clearance);
    const apron = urban
      ? pavingSurface().sweep(from, to, clearance, false)
      : vergeSurface().sweep(from, to, clearance);
    if (!base) return apron;
    if (!apron) return base;
    return apron.fraction < base.fraction ||
      (apron.fraction === base.fraction && apron.point.y > base.point.y)
      ? apron
      : base;
  }
  const serializeAttribute = (
    attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  ) => ({
    array: attribute.array,
    itemSize: attribute.itemSize,
    normalized: attribute.normalized,
  });
  const result = prepared ?? {
    heights,
    roadbedChunks: roadbed.length,
    geometries: geometries.map((geometry) => ({
      attributes: Object.fromEntries(
        Object.entries(geometry.attributes).map(([name, attribute]) => [
          name,
          serializeAttribute(attribute),
        ]),
      ),
      index: serializeAttribute(geometry.index!),
    })),
  };
  function supportClearAt(u: number, branch = 0) {
    const f = track.frame(u * track.length, branch);
    const foot = heightAt(f.p.x, f.p.z) - 3;
    return samples.every(
      (lower) =>
        lower.p.y >= f.p.y - 12 ||
        lower.p.y <= foot + 1 ||
        Math.hypot(lower.p.x - f.p.x, lower.p.z - f.p.z) >
          lower.width + f.width + 10,
    );
  }
  const bridgeAt = (u: number, branch = 0) =>
    roadStructure(track, u, branch) === "bridge";
  return {
    heightAt,
    baseHeightAt: baseHeight,
    formationFootprint,
    cameraHeightAt,
    sweepSurface,
    prepared: result,
    geometries,
    samples,
    bridgeAt,
    supportClearAt,
    step: STEP,
    extent: EXTENT,
  };
}
