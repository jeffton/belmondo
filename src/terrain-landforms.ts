import { isCoastLayout, type Track, type TrackFrame } from "./track.ts";
import * as THREE from "three";
import { createNearestPointIndex } from "./nearest-point-index.ts";
import { bridgeApproachGrade, roadCanals } from "./road-ground-profile.ts";
import { excavationHill, formationHeight } from "./terrain-excavations.ts";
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
  createCinderWorksLandform,
  cinderWorksLandHeight,
} from "./cinder-works.ts";
import { getWaterfrontDistricts } from "./course-geography.ts";
import { getFinishDistrictLayout } from "./finish-district.ts";
import { finishStandSpecs } from "./finish-stand-specs.ts";
import {
  faultlineLandHeight,
  faultlineFloodedCut,
} from "./faultline-landform.ts";
import {
  biomeLandHeight,
  assertKnownEnvironment,
  newCourseRecipe,
} from "./new-course-recipes.ts";
import { TERRAIN_STEP as STEP } from "./terrain-grid.ts";

const smooth = (a: number, b: number, x: number) =>
  THREE.MathUtils.smoothstep(x, a, b);

type TerrainArrays = { heights: Float32Array; simulationHeights: Float32Array };

function simulationFinishStands(track: Track) {
  return finishStandSpecs(track).map((spec) => {
    const frame = track.frame(spec.u * track.length);
    const center = frame.p
      .clone()
      .addScaledVector(
        frame.right,
        spec.side * (frame.width + spec.shoulder + spec.width / 2),
      );
    const forward = new THREE.Vector3(
      frame.tangent.x,
      0,
      frame.tangent.z,
    ).normalize();
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    return { ...spec, frame, center, forward, right };
  });
}

export function terrainLandforms(track: Track, prepared?: TerrainArrays) {
  assertKnownEnvironment(track);
  const recipe = newCourseRecipe(track);
  const faultline = track.config.name === "FAULTLINE";
  const limestoneCoast = isCoastLayout(track.config.layoutId);
  const samples: (TrackFrame & { branch: number; station: number })[] = [];
  const count = Math.ceil(track.length / 7);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const branches =
      u > track.config.split[0] && u < track.config.split[1] ? [-1, 1] : [0];
    const station = u * track.length;
    for (const branch of branches)
      samples.push({ ...track.frame(station, branch), branch, station });
  }
  const galleries = limestoneCoast
    ? getWaterfrontDistricts(track).filter(([start]) =>
        retainsCoastGallery(start),
      )
    : [];
  const reference = samples.map(
    ({ station, branch, p }) => track.landReference?.(station, branch, p) ?? p,
  );
  const minX = Math.min(...reference.map((p) => p.x));
  const maxX = Math.max(...reference.map((p) => p.x));
  const minZ = Math.min(...reference.map((p) => p.z));
  const maxZ = Math.max(...reference.map((p) => p.z));
  const roadExtent = samples.reduce(
    (extent, { p }) => Math.max(extent, Math.abs(p.x), Math.abs(p.z)),
    0,
  );
  const EXTENT =
    Math.ceil(
      (Math.max(-minX, maxX, -minZ, maxZ, roadExtent) + 350) / (STEP * 10),
    ) *
    STEP *
    10;
  const CELLS = (EXTENT * 2) / STEP;
  const STRIDE = CELLS + 1;
  const centerX = (minX + maxX) / 2,
    centerZ = (minZ + maxZ) / 2;
  const radiusX = (maxX - minX) / 2 + 300,
    radiusZ = (maxZ - minZ) / 2 + 300;
  const volcanic = recipe?.biome === "volcanic";
  const cinderRidge =
    !prepared && volcanic ? createCinderRidgeLandform(track) : null;
  if (prepared)
    return {
      ...terrainMetadata(),
      heights: prepared.heights,
      simulationHeights: prepared.simulationHeights,
    };

  const floodedCut = faultline ? faultlineFloodedCut(track) : null;
  const desert = track.config.name === "SOLAR ARRAY";
  const harbor = track.config.name === "NOCTILUCENT";
  const harborBasin = harbor ? createNightHarborBasin(track) : null;
  const cinderWorks = volcanic ? createCinderWorksLandform(track) : null;
  const workingCut = faultline ? createFaultlineWorkingCut(track) : null;
  const placesLandform = createCoastSolarLandform(track);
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
  const nearestIndex = createNearestPointIndex(samples.map((f) => f.p));
  const nativeRoadIndex =
    track.landReference && (desert || volcanic)
      ? createNearestPointIndex(reference)
      : nearestIndex;
  function nearest(x: number, z: number) {
    const frame = samples[nearestIndex(x, z)];
    const distance2 = (x - frame.p.x) ** 2 + (z - frame.p.z) ** 2;
    return { frame, distance: Math.sqrt(distance2) };
  }
  const distanceTo = (x: number, z: number, origin: THREE.Vector3) =>
    Math.sqrt((x - origin.x) ** 2 + (z - origin.z) ** 2);
  const heights = new Float32Array(STRIDE * STRIDE);
  const simulationHeights = new Float32Array(STRIDE * STRIDE);
  const upperBridge = track.config.sections.upperBridge;
  const elevations = [0, 0];
  function writeLandHeights(index: number, x: number, z: number) {
    const { frame: f, distance } = nearest(x, z);
    const r = Math.hypot((x - centerX) / radiusX, (z - centerZ) / radiusZ);
    let base;
    if (faultline) {
      base = workingCut!(x, z, faultlineLandHeight(x, z));
    } else if (recipe) {
      const origin = volcanic ? reference[nativeRoadIndex(x, z)] : f.p;
      base = biomeLandHeight(recipe, x, z, {
        centerX,
        centerZ,
        radiusX,
        radiusZ,
        distance: volcanic ? distanceTo(x, z, origin) : distance,
        roadY: origin.y,
      });
      if (volcanic) base = cinderRidgeBaseHeight(cinderRidge!, x, z, base);
    } else if (desert) {
      const strata = 12 * Math.sin(z * 0.006 + x * 0.002);
      const origin = reference[nativeRoadIndex(x, z)];
      const nativeDistance = distanceTo(x, z, origin);
      const mesa =
        smooth(80, 170, nativeDistance) *
        (1 - smooth(350, 650, nativeDistance));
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
    const sceneryY = formationHeight(
      distance - f.width,
      native,
      subgrade,
      longitude,
      reach,
    );
    const originalGrade =
      recipe?.biome === "metropolis" ||
      (upperBridge && f.u >= upperBridge[0] && f.u <= upperBridge[1]) ||
      (faultline && track.gap(f.u))
        ? 0
        : faultline
          ? 1 - smooth(f.width + 38, f.width + 115, distance)
          : 1 - smooth(desert ? 75 : 65, desert ? 240 : 190, distance);
    let originalY = THREE.MathUtils.lerp(base, subgrade, originalGrade);
    if (distance > f.width + (faultline ? 95 : 38))
      originalY = Math.max(originalY, base);

    elevations[0] = sceneryY;
    elevations[1] = originalY;
    shapeLand(x, z, f, distance);
    placesLandform?.(x, z, f, elevations);
    heights[index] = elevations[0];
    simulationHeights[index] = elevations[1];
  }

  function blendElevations(
    target: number,
    strength: number,
    mode: "cut" | "fill" | "set" = "set",
  ) {
    for (let i = 0; i < elevations.length; i++) {
      const y = elevations[i];
      const goal =
        mode === "cut"
          ? Math.min(y, target)
          : mode === "fill"
            ? Math.max(y, target)
            : target;
      elevations[i] = THREE.MathUtils.lerp(y, goal, strength);
    }
  }

  function shapeLand(
    x: number,
    z: number,
    f: (typeof samples)[number],
    distance: number,
  ) {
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
      blendElevations(floodedCut.water - 19, basin, "cut");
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
      blendElevations(-25, Math.max(inlet, viaduct), "cut");
    }
    if (!recipe && !desert && !harbor && f.branch === -1) {
      // The bore is excavated through a continuous headland, not a canopy
      // beside a second road. Its separate mesh provides the actual roof;
      // whole-cell excavation below keeps both real decks unobstructed.
      const headland =
        smooth(0.322, 0.337, f.u) * (1 - smooth(0.38, 0.395, f.u));
      const shoulder = smooth(f.width + 10, f.width + 48, distance);
      const outer = 1 - smooth(f.width + 105, f.width + 180, distance);
      blendElevations(f.p.y + 50, headland * shoulder * outer, "fill");
    }
    const channel = faultline ? 0 : Math.max(waterway(x, z), ravine(x, z));
    blendElevations(desert ? 15 : -25, channel);
    if (recipe?.biome === "volcanic" && f.branch === -1) {
      const [start, end] = track.config.split;
      const phase = (f.u - start) / (end - start);
      // A continuous excavated basalt gorge follows the lower reverse bends.
      // Keep both noses open; the upper rim remains exposed. Whole-cell deck
      // excavation below also clears the banked inside edge of this landform.
      const gorge = smooth(0.18, 0.32, phase) * (1 - smooth(0.68, 0.82, phase));
      const shoulder = smooth(f.width + 18, f.width + 48, distance);
      const rim = 1 - smooth(f.width + 70, f.width + 125, distance);
      blendElevations(f.p.y + 34, gorge * shoulder * rim, "fill");
    }
    if (recipe?.biome === "hydraulic") {
      const [start, end] = track.config.sections.dryLock!;
      // Excavated reservoir shelves stay below the retained local water, while
      // the dry road remains lower still. No water is placed on the deck.
      if (f.u >= start - 0.015 && f.u <= end + 0.015 && distance < 145)
        for (let i = 0; i < elevations.length; i++)
          elevations[i] = Math.min(elevations[i], f.p.y + 16);
    }
    for (const site of faultlineDistricts) {
      const dx = x - site.center.x,
        dz = z - site.center.z;
      const across = Math.abs(dx * site.right.x + dz * site.right.z);
      const along = Math.abs(dx * site.forward.x + dz * site.forward.z);
      const footprint =
        (1 - smooth(58, 87, across)) * (1 - smooth(39, 68, along));
      blendElevations(site.y, footprint);
    }
    if (volcanic)
      for (let i = 0; i < elevations.length; i++)
        elevations[i] = cinderWorksLandHeight(
          cinderWorks!,
          x,
          z,
          elevations[i],
        );
  }
  for (let iz = 0; iz <= CELLS; iz++)
    for (let ix = 0; ix <= CELLS; ix++)
      writeLandHeights(
        iz * STRIDE + ix,
        -EXTENT + ix * STEP,
        -EXTENT + iz * STEP,
      );

  const lowerScenery = lowerGrid(heights);
  const lowerSimulation = lowerGrid(simulationHeights);
  const lowerBoth = lowerGrid(heights, simulationHeights);
  type LowerCell = (
    x: number,
    z: number,
    ceiling: number | ((x: number, z: number) => number),
  ) => void;
  function lowerGrid(...grids: Float32Array[]): LowerCell {
    // Constrain whole triangles intersecting ANY deck, including both split branches.
    // Clamping only a nearest centreline or individual vertices misses lower routes.
    return (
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
        const y =
          typeof ceiling === "function" ? ceiling(vertexX, vertexZ) : ceiling;
        for (const grid of grids) grid[index] = Math.min(grid[index], y);
      }
    };
  }
  function carveFinishStands(
    stands: ReturnType<typeof simulationFinishStands>,
    lowerCell: LowerCell,
  ) {
    for (const stand of stands) {
      for (let x = -stand.width / 2 - 3; x <= stand.width / 2 + 3; x += 2) {
        for (let z = -stand.length / 2 - 3; z <= stand.length / 2 + 3; z += 2) {
          const p = stand.center
            .clone()
            .addScaledVector(stand.right, x)
            .addScaledVector(stand.forward, z);
          lowerCell(p.x, p.z, stand.frame.p.y - 4.5);
        }
      }
    }
  }
  if (faultline) {
    carveFinishStands(getFinishDistrictLayout(track), lowerScenery);
    carveFinishStands(simulationFinishStands(track), lowerSimulation);
  }
  if (recipe?.biome === "hydraulic") {
    carveMonsoonLock(track, lowerScenery);
    carveMonsoonLock(track, lowerSimulation, "simulation");
    // Excavate the full authored flume beneath its visible water mesh. Apply
    // the cut through lowerCell so heightAt and the rendered terrain triangles
    // share the same earthworks; the gravity path and water elevation stay put.
    const [start, end] = track.config.sections.spillwayDive!;
    const count = Math.ceil(((end - start) * track.length) / 12);
    for (let i = 0; i <= count; i++) {
      const u = start + ((end - start) * i) / count;
      const f = track.frame(u * track.length);
      const right = new THREE.Vector3(f.tangent.z, 0, -f.tangent.x).normalize();
      for (let offset = f.width + 6; offset <= f.width + 59; offset += 3) {
        const p = f.p.clone().addScaledVector(right, offset);
        lowerBoth(p.x, p.z, f.p.y - 3.5);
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
      lowerBoth(f.p.x + f.right.x * x, f.p.z + f.right.z * x, deckCeiling);
    }
  }
  if (!recipe && !desert && !harbor) {
    carveCoastGalleries(lowerScenery, true);
    carveCoastGalleries(lowerSimulation, false);
    const terminal = track.frame(0.232 * track.length);
    const forward = new THREE.Vector2(
      terminal.tangent.x,
      terminal.tangent.z,
    ).normalize();
    for (let x = terminal.width + 22; x <= terminal.width + 133; x += 5)
      for (let z = -80; z <= 80; z += 5)
        lowerBoth(
          terminal.p.x + terminal.right.x * x + forward.x * z,
          terminal.p.z + terminal.right.z * x + forward.y * z,
          terminal.p.y - 10,
        );
  }
  return { ...terrainMetadata(), heights, simulationHeights };

  function terrainMetadata() {
    return {
      samples,
      galleries,
      cinderRidge,
      extent: EXTENT,
      cells: CELLS,
      stride: STRIDE,
    };
  }
  function carveCoastGalleries(lowerCell: LowerCell, useFrontage: boolean) {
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
        const anchor = useFrontage
          ? frontageAnchor(track, station, branch, side)
          : f.p;
        const forward = new THREE.Vector2(f.tangent.x, f.tangent.z).normalize();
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
  }
}
