import type { Track, TrackFrame } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { terrainFootprint } from "./terrain-footprint.ts";
import { buildDamRaceway } from "./dam-raceway.ts";
import {
  SPILL_GATE_STATION,
  spillParapetHeight,
} from "./monsoon-spill-gate.ts";
import { buildMonsoonFork } from "./monsoon-fork.ts";
import { buildMonsoonPumpChamber } from "./monsoon-pump-chamber.ts";

export const LOCK_WATER_LEVEL = 42;

/** A continuously curved, dry racing cutting between two retained reservoirs. */
export function buildHydraulicLock(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const [start, end] = track.config.sections.dryLock!;
  const stations = Math.ceil(((end - start - 0.02) * track.length) / 14);
  const waterLevel = LOCK_WATER_LEVEL;
  const wallTop = waterLevel + 4;
  const positions: number[] = [],
    colors: number[] = [],
    uv: number[] = [];
  const waterPositions: number[] = [],
    waterColors: number[] = [],
    waterUV: number[] = [];
  const groundingContacts = [];
  const waterContacts = [];
  const triangle = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: THREE.ColorRepresentation,
    water: boolean,
  ) => {
    const tint = new THREE.Color(color);
    for (const p of [a, b, c]) {
      (water ? waterPositions : positions).push(p.x, p.y, p.z);
      (water ? waterColors : colors).push(tint.r, tint.g, tint.b);
      if (water) waterUV.push(p.x / 32, p.z / 32);
      else uv.push((p.x + p.z * 0.3) / 24, p.y / 18);
    }
  };
  const quad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: THREE.ColorRepresentation,
    water = false,
  ) => {
    triangle(a, b, c, color, water);
    triangle(a, c, d, color, water);
  };
  // One retained reservoir leaves the opposite side open to the valley;
  // the racing plunge and water remain visible instead of becoming a corridor.
  for (const side of [1]) {
    const profiles = [];
    for (let i = 0; i <= stations; i++) {
      const u = start + 0.01 + ((end - start - 0.02) * i) / stations;
      const f = track.frame(u * track.length);
      const right = new THREE.Vector3(f.tangent.z, 0, -f.tangent.x).normalize();
      const at = (offset: number, y: number) =>
        f.p
          .clone()
          .addScaledVector(right, side * offset)
          .setY(y);
      const point = (offset: number, y: number) => at(f.width + offset, y);
      const inner = point(112, 0),
        outer = point(198, 0);
      inner.y = environment.heightAt(inner.x, inner.z) - 1;
      outer.y = environment.heightAt(outer.x, outer.z) - 1;
      groundingContacts.push(inner, outer);
      const waterA = point(120, waterLevel),
        waterB = point(190, waterLevel);
      waterContacts.push(waterA, waterB);
      const crest = spillParapetHeight(
        (u - SPILL_GATE_STATION) * track.length,
        waterLevel,
        wallTop,
      );
      profiles.push([
        inner,
        point(112, crest),
        point(120, crest),
        waterA,
        waterB,
        point(190, wallTop),
        point(198, wallTop),
        outer,
      ]);
    }
    // A wall's linear bottom edge must sit below every intervening land
    // triangle, including troughs between stations. Endpoint grounding alone
    // leaves real holes below the retained water on a sloping cutting.
    for (let i = 0; i < stations; i++) {
      for (const index of [0, 7]) {
        const a = profiles[i][index],
          b = profiles[i + 1][index];
        const forward = b.clone().sub(a).setY(0).normalize();
        const right = new THREE.Vector3(forward.z, 0, -forward.x);
        const center = a.clone().lerp(b, 0.5);
        const length = Math.hypot(b.x - a.x, b.z - a.z);
        const floor =
          Math.min(
            ...terrainFootprint(
              environment.terrain,
              center,
              right,
              forward,
              1,
              length,
            ).map((p) => p.y),
          ) - 1;
        a.y = Math.min(a.y, floor);
        b.y = Math.min(b.y, floor);
      }
    }
    for (let i = 0; i < stations; i++) {
      const a = profiles[i],
        b = profiles[i + 1];
      for (let j = 0; j < a.length - 1; j++)
        quad(
          a[j],
          b[j],
          b[j + 1],
          a[j + 1],
          j === 3
            ? 0x3d8692
            : j === 1 || j === 5
              ? 0xd3cdbe
              : j === 2 || j === 4
                ? 0x496261
                : 0x9d988b,
          j === 3,
        );
    }
    // Solid transverse retaining dams close both ends; no open water curtains.
    for (const index of [0, stations]) {
      const p = profiles[index];
      const low = Math.min(p[0].y, p[7].y);
      const a = p[0].clone().setY(low),
        b = p[7].clone().setY(low);
      quad(a, b, p[6], p[1], 0x88877e);
      quad(p[1], p[6], p[5], p[2], 0xd0ccbf);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute([...positions, ...waterPositions], 3),
  );
  geometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute([...colors, ...waterColors], 3),
  );
  geometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute([...uv, ...waterUV], 2),
  );
  // Two contiguous opaque groups, not one draw for every reservoir segment.
  geometry.addGroup(0, positions.length / 3, 0);
  geometry.addGroup(positions.length / 3, waterPositions.length / 3, 1);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    geometry,
    [textures.concrete, textures.water].map(
      (map) =>
        new THREE.MeshLambertMaterial({
          vertexColors: true,
          map,
          flatShading: true,
          side: THREE.DoubleSide,
        }),
    ),
  );
  mesh.name = "curved-dry-lock-reservoirs";
  mesh.userData = {
    groundingContacts,
    waterContacts,
    waterLevel,
    reservoirSides: [1],
    wallOffsets: [112, 198],
    range: [start + 0.01, end - 0.01],
  };
  parent.add(mesh);
  buildMonsoonPumpChamber(parent, track, textures, environment);
  buildDamRaceway(parent, track, textures, environment);
  buildMonsoonFork(parent, track, textures, environment);
  return mesh;
}
