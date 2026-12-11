import { TERRAIN_STEP } from "./terrain-grid.ts";
import type { Track } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { buildCinderFumaroles } from "./cinder-fumaroles.ts";

// Three grounded landmarks: the opening approach, the ballistic caldera and
// the split's southern rim. Nothing crosses the road or changes its physics.
const volcanoes = [
  {
    name: "ASH CROWN",
    x: 462,
    z: 1775,
    rx: 280,
    rz: 250,
    height: 360,
    phase: 0.4,
  },
  {
    name: "CALDERA FURNACE",
    x: -1280,
    z: -1650,
    rx: 460,
    rz: 367,
    height: 450,
    phase: 1.7,
  },
  {
    name: "SULFUR SISTERS",
    x: 567,
    z: -1722,
    rx: 330,
    rz: 218,
    height: 252,
    phase: 3.1,
  },
];

// Walk the exact same grid edges and diagonals as the rendered ground. A
// straight chord between two buried points can otherwise bridge a whole gully.
function skirtEdge(
  a: THREE.Vector3,
  b: THREE.Vector3,
  heightAt: EnvironmentSurface["heightAt"],
) {
  const stops = [0, 1];
  for (const [from, to] of [
    [a.x, b.x],
    [a.z, b.z],
    [a.x + a.z, b.x + b.z],
  ]) {
    const first = Math.floor(Math.min(from, to) / TERRAIN_STEP) + 1;
    for (let i = first; i * TERRAIN_STEP < Math.max(from, to); i++) {
      stops.push((i * TERRAIN_STEP - from) / (to - from));
    }
  }
  return stops
    .sort((x, y) => x - y)
    .map((t) => {
      const p = a.clone().lerp(b, t);
      p.y = heightAt(p.x, p.z) - 5;
      return p;
    });
}

export function buildCinderVolcanoes(
  root: THREE.Object3D,
  track: Track,
  environment: EnvironmentSurface,
  atmosphere: THREE.Object3D,
) {
  const stone: number[] = [],
    stoneColors: number[] = [],
    lava: number[] = [],
    lavaColors: number[] = [];
  const vents = [];
  const landmarks = [];
  // Preserve distant silhouettes in an ash-haze palette, beyond the short
  // road fog range, without another lighting or rendering pass.
  const haze = new THREE.Color(track.config.fog);
  const dark = new THREE.Color(0x313039).lerp(haze, 0.3);
  const ash = new THREE.Color(0x77635a).lerp(haze, 0.3);
  const hot = new THREE.Color(0xff6b25).lerp(haze, 0.15);
  const crust = new THREE.Color(0xac3422).lerp(haze, 0.15);
  function triangle(
    vertices: number[],
    colors: number[],
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: THREE.Color,
  ) {
    for (const p of [a, b, c]) {
      vertices.push(...p.toArray());
      colors.push(color.r, color.g, color.b);
    }
  }
  for (const v of volcanoes) {
    const base = environment.heightAt(v.x, v.z);
    const center = new THREE.Vector3(v.x, base, v.z);
    const segments = 32;
    const furnace = v.name === "CALDERA FURNACE";
    const sisters = v.name === "SULFUR SISTERS";
    const profile = [
      [1, 0],
      [0.82, 0.16],
      [0.6, 0.37],
      [0.46, 0.65],
      [0.355, 0.9],
      [0.26, 0.74],
      [0.15, 0.69],
    ];
    const rings = profile.map(([radius, elevation], ring) =>
      Array.from({ length: segments }, (_, i) => {
        // The channel narrows, meanders and fans out below the lip.
        const centerline = [7, 7.3, 6.65, 7.27, 7.1, 7, 7][ring];
        const span = [1, 0.23, 0.47, 0.35, 0.92, 0.72, 0.84][ring];
        const spoke =
          furnace && i >= 6 && i <= 8 ? centerline + (i - 7) * span : i;
        const angle = (spoke * Math.PI * 2) / segments;
        const flank = Math.cos(angle);
        const fold =
          Math.sin(angle * 5 + v.phase) * 0.07 + Math.cos(angle * 9) * 0.025;
        const noise = ring === 0 ? 1 : 1 + fold;
        const gap = furnace ? Math.max(0, 1 - Math.abs(i - 7) / 2.3) : 0;
        const peak = sisters
          ? 0.74 + 0.5 * Math.abs(Math.cos(angle - 0.42)) ** 3
          : furnace
            ? 0.992 - 0.17 * flank + 0.075 * Math.sin(angle * 3)
            : 1 + 0.115 * Math.sin(3 * angle);
        const lift =
          ring === 4
            ? Math.max(0.74, peak + fold - gap * 0.45)
            : ring === 5
              ? 0.715 + fold * 0.13
              : ring === 6
                ? 0.69
                : Math.max(
                    0,
                    elevation * (0.9 + 0.15 * peak + fold) -
                      gap * gap * elevation * 0.42,
                  );
        const x = v.x + flank * v.rx * radius * noise;
        const z = v.z + Math.sin(angle) * v.rz * radius * noise;
        return new THREE.Vector3(
          x,
          ring === 0 ? environment.heightAt(x, z) - 5 : base + v.height * lift,
          z,
        );
      }),
    );
    for (let ring = 0; ring < rings.length - 1; ring++) {
      for (let i = 0; i < segments; i++) {
        const next = (i + 1) % segments;
        const a = rings[ring][i],
          b = rings[ring + 1][i],
          c = rings[ring][next],
          d = rings[ring + 1][next];
        const flow = furnace && ring >= 1 && (i === 6 || i === 7);
        const color = dark
          .clone()
          .lerp(
            ash,
            [0.52, 0.25, 0.61, 0.29, 0.43, 0.14][ring] +
              0.13 * Math.sin(i * 2.3 + v.phase),
          );
        if (flow) {
          const core = ring === 1 || (i === 6 && ring === 2) ? crust : hot;
          triangle(lava, lavaColors, a, b, c, core);
          triangle(
            lava,
            lavaColors,
            c,
            b,
            d,
            ring >= 3 && i === 7 ? new THREE.Color(0xffbd4e) : crust,
          );
          continue;
        }
        if (ring === 0) {
          const points = skirtEdge(a, c, environment.heightAt);
          for (let j = 1; j < points.length; j++)
            triangle(stone, stoneColors, points[j - 1], b, points[j], color);
        } else triangle(stone, stoneColors, a, b, c, color);
        triangle(stone, stoneColors, c, b, d, color);
      }
    }
    const floor = center.clone().add(new THREE.Vector3(0, v.height * 0.68, 0));
    for (let i = 0; i < segments; i++) {
      triangle(
        lava,
        lavaColors,
        floor,
        rings[6][(i + 1) % segments],
        rings[6][i],
        hot,
      );
    }
    vents.push({
      origin: center.clone().setY(base + v.height * 0.705),
      height: v.height * (furnace ? 1.12 : 0.84),
      phase: v.phase,
      eruption: furnace,
    });
    landmarks.push({ ...v, center, rings });
  }
  function mesh(
    name: string,
    positions: number[],
    colors: number[],
    material: THREE.Material,
  ) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const result = new THREE.Mesh(geometry, material);
    result.name = name;
    root.add(result);
  }
  const basalt = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  // Let the apron disappear into the same depth fog as the valley, while the
  // high crown remains a landmark from the far side of the caldera.
  const molten = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  for (const material of [basalt, molten])
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <fog_vertex>",
        `#include <fog_vertex>
      #ifdef USE_FOG
        vFogDepth *= 1.0 - 0.8 * smoothstep(44.0, 265.0, position.y);
      #endif`,
      );
    };
  mesh("cinder-volcano-rock", stone, stoneColors, basalt);
  mesh("cinder-volcano-lava", lava, lavaColors, molten);
  root.userData.volcanoes = landmarks;
  return buildCinderFumaroles(atmosphere, vents, haze);
}
