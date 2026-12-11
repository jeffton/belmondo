import { isCoastLayout, type Track } from "./track.ts";
import * as THREE from "three";
import { roadStructure } from "./road-ground-profile.ts";
import { buildRoadbed, indexRoadbed } from "./terrain-roadbed.ts";
import { vesperPodium } from "./vesper-podium.ts";
import { cinderRidgeExposure } from "./cinder-works.ts";
import { faultlineGroundColor } from "./faultline-landform.ts";
import { newCourseRecipe } from "./new-course-recipes.ts";
import { terrainLandforms } from "./terrain-landforms.ts";
import { TERRAIN_STEP as STEP, terrainGrid } from "./terrain-grid.ts";

const smooth = (a: number, b: number, x: number) =>
  THREE.MathUtils.smoothstep(x, a, b);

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

export interface TerrainAttribute {
  array: THREE.TypedArray;
  itemSize: number;
  normalized: boolean;
}
/** Transferable scenery meshes and independent scenery and race heightfields. */
export interface PreparedTerrain {
  heights: Float32Array;
  simulationHeights: Float32Array;
  roadbedChunks: number;
  geometries: {
    attributes: Record<string, TerrainAttribute>;
    index: TerrainAttribute;
  }[];
}
export type Terrain = ReturnType<typeof createTerrain>;
export function createTerrain(track: Track, prepared?: PreparedTerrain) {
  const {
    heights,
    simulationHeights,
    samples,
    galleries,
    cinderRidge,
    extent: EXTENT,
    cells: CELLS,
    stride: STRIDE,
  } = terrainLandforms(track, prepared);
  const simulation = terrainGrid(simulationHeights, EXTENT);
  const { heightAt: baseHeight, sweepSurface: sweepBase } = terrainGrid(
    heights,
    EXTENT,
  );
  const recipe = newCourseRecipe(track);
  const faultline = track.config.name === "FAULTLINE";
  const desert = track.config.name === "SOLAR ARRAY";
  const harbor = track.config.name === "NOCTILUCENT";
  const limestoneCoast = isCoastLayout(track.config.layoutId);
  const slopeColored =
    faultline ||
    limestoneCoast ||
    ["polar", "hydraulic", "volcanic"].includes(recipe?.biome ?? "");
  const mineralTint = new THREE.Color();
  const limestone = new THREE.Color(0xffcb95);
  const mole = limestoneCoast
    ? track.frame((track.config.jump! + track.config.gapLength!) * track.length)
    : null;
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
      if (mole) {
        const dx = x - mole.p.x,
          dz = z - mole.p.z;
        const along = dx * mole.tangent.x + dz * mole.tangent.z;
        const lateral = dx * mole.right.x + dz * mole.right.z;
        const across = Math.abs(lateral);
        const inlet = smooth(-440, -140, along) * (1 - smooth(470, 840, along));
        if (lateral < -60 && inlet) {
          const reef = smooth(-560, -280, lateral) * inlet;
          mineralTint.setHex(0x298594).lerp(limestone, smooth(9, 65, h));
          tint.lerp(mineralTint, reef);
        }
        // Only the vertical end cap, not the deck or the whole roadbed.
        if (Math.abs(along) < 0.2 && across < 65) {
          tint.setHex(
            across < 16 ? 0x185465 : across < 20 ? 0x39958e : 0x174151,
          );
          tint.multiplyScalar(0.5 + 0.5 * smooth(-16, 104, h));
        }
      }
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
  function sweepVisualSurface(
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
    simulationHeights,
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
    sweepVisualSurface,
    // Scenery queries include the visible roadbed and podium; flight uses only this grid.
    simulation,
    prepared: result,
    geometries,
    samples,
    bridgeAt,
    supportClearAt,
    step: STEP,
    extent: EXTENT,
  };
}
