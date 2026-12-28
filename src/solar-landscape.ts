import type * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { scenicSite, type SitePoint } from "./scenic-site.ts";

import { buildConcentrator, buildSolarFurnaces } from "./solar-furnaces.ts";
import { buildSolarGrid } from "./solar-grid.ts";

type Site = ReturnType<typeof scenicSite>;
type Bed = [elevation: number, scale: number, shift: number, colour: number];

const escarpment: Bed[] = [
  [0.21, 0.8, 0.12, 0xdd9360],
  [0.29, 0.6, 0.17, 0xfac587],
  [0.38, 0.58, 0.21, 0xac5841],
  [0.78, 0.54, 0.23, 0xcb6847],
  [0.82, 0.55, 0.24, 0x904637],
  [0.94, 0.56, 0.27, 0xeb9853],
  [1, 0.41, 0.26, 0xffcb85],
];
const fin: Bed[] = [
  [0.32, 0.66, -0.1, 0xf0af6c],
  [0.46, 0.49, -0.13, 0x995042],
  [0.92, 0.4, -0.14, 0xd9754b],
  [1, 0.36, -0.16, 0xffb762],
];
const dune: Bed[] = [
  [0.53, 0.68, 0.15, 0xe6884c],
  [0.74, 0.45, 0.32, 0xffcc87],
  [1, 0.21, 0.53, 0xc96a49],
];

function butte(
  site: Site,
  x: number,
  z: number,
  width: number,
  length: number,
  height: number,
  dip: number,
  beds: Bed[],
) {
  const rim = [
    [-0.98, -0.21],
    [-0.65, -0.79],
    [-0.18, -0.94],
    [0.56, -1],
    [0.89, -0.68],
    [0.76, -0.38],
    [1, -0.28],
    [0.87, 0.26],
    [0.53, 0.39],
    [0.57, 0.72],
    [-0.36, 1],
    [-0.88, 0.59],
  ];
  const layer = (y: number, k: number, shift: number): SitePoint[] =>
    rim.map(([i, j]) => {
      const a = x + i * k * width,
        b = z + (j * k + shift) * length;
      return [
        a,
        y === 0
          ? Math.min(site.ground(a, b) - 10, site.deckY - 10)
          : site.deckY + y * height + (b - z) * dip + i * height * 0.06,
        b,
      ];
    });
  let lower = layer(0, 1, 0);
  for (const [elevation, k, shift, colour] of beds) {
    const upper = layer(elevation, k, shift);
    for (let i = 0; i < rim.length; i++) {
      const j = (i + 1) % rim.length;
      site.face(colour, lower[i], upper[i], upper[j], lower[j]);
    }
    lower = upper;
  }
  for (let i = 0; i < rim.length; i++)
    site.face(
      0xffc583,
      lower[i],
      [x, site.deckY + height, z + beds.at(-1)![2] * length],
      lower[(i + 1) % rim.length],
    );
}

function windArch(site: Site) {
  const rise = 179,
    dip = -0.13;
  const strata = [0x833e37, 0xcb6944, 0x904136, 0xf59856, 0xffc885];
  const ribs = [
    [-165, -1, -1.4, 50, 5],
    [-127, 0.66, -1, 40, 1],
    [-109, 0.85, -1, 47, 3],
    [-91, 0.86, 0.16, 38, 7],
    [-78, 0.96, 0.52, 32, 1],
    [-42, 0.95, 0.71, 26, -4],
    [-14, 1, 0.79, 19, -6],
    [23, 1.02, 0.78, 23, 1],
    [49, 0.97, 0.68, 29, 6],
    [61, 0.99, 0.47, 36, 4],
    [75, 0.92, 0.21, 30, 0],
    [83, 0.97, -1, 39, 4],
    [109, 0.89, -1, 42, 0],
    [130, -1, -1.4, 45, -8],
  ].map(([z, crown, arch, width, x]) => {
    const crest = site.deckY + rise * crown + z * dip;
    const floor = site.deckY + rise * arch + z * dip;
    const section = (d: number): SitePoint[] => [
      [x + 0.62 * d, floor, z],
      [x + d, floor + (crest - floor) * 0.32, z],
      [x + 0.75 * d, crest - 14, z],
      [x + 0.83 * d, crest - 10, z],
      [x + 0.52 * d, crest + 0.11 * d, z],
    ];
    return [...section(width), ...section(-width).reverse()];
  });
  const colors = [...strata, ...strata.slice(0, 4).reverse(), 0x723036];
  for (let i = 1; i < ribs.length; i++) {
    const a = ribs[i - 1],
      b = ribs[i];
    for (const [j, color] of colors.entries()) {
      const next = (j + 1) % a.length;
      site.face(color, a[j], b[j], b[next], a[next]);
    }
  }
  site.finish();
}

const basalt = 0x433d43,
  copper = 0xd35e33,
  ivory = 0xffdb9c,
  iron = 0x334a54,
  glass = 0x699398;

function storage(site: Site, x: number, z: number, r: number, h: number) {
  const y = site.footing(x, z, 2 * r + 4, 2 * r + 4, basalt);
  site.drum(iron, [x, y + h * 0.32, z], r, r * 0.94, h * 0.65, 12);
  site.drum(ivory, [x, y + h * 0.78, z], r * 0.95, r * 0.95, h * 0.3, 12);
  site.drum(copper, [x, y + h * 0.95, z], r, r, h * 0.1, 12);
  site.drum(ivory, [x, y + h + 3, z], r * 0.98, r * 0.26, 6, 12);
  site.drum(iron, [x, y + h + 7, z], r * 0.26, r * 0.26, 3);
  return y + h + 7;
}

function powerBlock(site: Site) {
  const y = site.footing(0, 0, 66, 54, basalt);
  for (const s of [-1, 1]) {
    site.beam(ivory, [s * 26, y, 0], [s * 14, y + 105, 0], 12, 40);
    site.beam(copper, [s * 20, y + 65, -19], [s * 13, y + 132, -19], 6, 7);
    site.beam(iron, [s * 18, y + 28, 0], [s * 74, y + 28, 0], 9);
    site.beam(
      basalt,
      [s * 74, y + 28, 0],
      [s * 74, site.ground(s * 74, 0) - 2, 0],
      9,
    );
  }
  site.box(iron, [0, y + 54, 0], [32, 108, 31]);
  site.box(glass, [0, y + 101, 0], [51, 17, 49]);
  site.box(basalt, [0, y + 111, 0], [61, 5, 50]);
  site.box(ivory, [0, y + 116, 0], [56, 6, 52]);
  site.drum(iron, [0, y + 137, 0], 19, 24, 36);
  site.drum(copper, [0, y + 157, 0], 27, 26, 8);
  site.drum(ivory, [0, y + 164, 0], 22, 22, 6);
  site.beam(iron, [0, y + 167, 0], [0, y + 188, 0], 2.5);
  site.finish();
}

export function buildSolarLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const rock = { ...textures, concrete: textures.rock };
  function site(
    name: string,
    u: number,
    d: number,
    branch = 0,
    paint = textures,
  ) {
    return scenicSite(
      scene,
      "solar-" + name,
      track,
      paint,
      environment,
      u,
      d,
      branch,
    );
  }
  const strata = (name: string, u: number, d: number, branch = 0) =>
    site(name, u, d, branch, rock);
  const needles = strata("dawn-needles", 0.066, -173);
  butte(needles, -69, -109, 102, 194, 88, 0.13, dune);
  butte(needles, 0, 18, 76, 108, 157, 0.12, fin);
  butte(needles, 48, 98, 49, 71, 94, 0.12, fin);
  needles.finish();

  const red = strata("ochre-ramp", 0.109, -122);
  butte(red, 4, -164, 72, 148, 106, 0.29, escarpment);
  butte(red, -29, 6, 96, 173, 161, 0.37, escarpment);
  butte(red, 24, 151, 53, 162, 165, 0.36, dune);
  red.finish();

  const rim = strata("portal-crag", 0.149, -118);
  butte(rim, 2, -44, 74, 148, 120, 0.08, fin);
  butte(rim, -74, 19, 80, 141, 148, 0.14, dune);
  rim.finish();

  buildSolarGrid(scene, textures, environment);
  buildSolarFurnaces(scene, track, textures, environment);

  const saddle = strata("split-saddle", 0.327, -149, -1);
  butte(saddle, -9, -124, 71, 156, 111, 0.15, fin);
  butte(saddle, 3, 33, 90, 151, 154, 0.09, escarpment);
  saddle.finish();
  const crest = site("west-collector", 0.372, 248, 1);
  storage(crest, 0, 0, 21, 76);
  const tankTop = storage(crest, 13, 57, 18, 44);
  buildConcentrator(crest, textures, environment, tankTop);

  const bluff = strata("wind-gap", 0.398, -152, -1);
  butte(bluff, -16, -67, 82, 105, 126, -0.17, dune);
  butte(bluff, 37, 48, 59, 86, 88, -0.2, fin);
  bluff.finish();

  windArch(
    scenicSite(
      scene,
      "solar-salinas-window",
      track,
      rock,
      environment,
      0.46,
      -164,
      -1,
      0.52,
    ),
  );

  const lagoon = strata("salinas", 0.497, -292);
  butte(lagoon, 0, -184, 161, 271, 131, -0.19, escarpment);
  butte(lagoon, 155, -35, 68, 124, 73, -0.08, dune);
  lagoon.finish();
  powerBlock(site("salt-tower", 0.532, -158));
  const tanks = site("thermal-storage", 0.524, -150);
  storage(tanks, 0, -47, 33, 64);
  storage(tanks, 41, 21, 24, 38);
  tanks.finish();

  const salt = strata("salt-shelf", 0.604, -359);
  butte(salt, 22, -107, 152, 214, 115, -0.03, escarpment);
  butte(salt, 46, 74, 89, 82, 164, -0.03, fin);
  salt.finish();

  const heat = site("steam-exchange", 0.766, -194);
  storage(heat, 8, -73, 34, 136);
  storage(heat, 4, 11, 30, 82);
  storage(heat, -57, 72, 25, 90);
  heat.finish();

  const spine = strata("return-spine", 0.756, 162);
  butte(spine, 5, -69, 96, 178, 105, -0.2, dune);
  butte(spine, 0, 65, 84, 102, 100, -0.22, fin);
  spine.finish();
  const gate = strata("basin-overlook", 0.848, 113);
  butte(gate, -14, -101, 57, 142, 125, 0.09, escarpment);
  butte(gate, 8, 86, 61, 126, 180, 0.14, fin);
  gate.finish();

  const still = site("distillery", 0.858, -157);
  storage(still, 0, -31, 17, 172);
  storage(still, 0, 20, 19, 131);
  const a = still.footing(43, 65, 21, 26, iron);
  still.beam(iron, [43, a, 65], [43, 117, 65], 14, 18);
  still.box(ivory, [43, 120, 65], [24, 18, 27]);
  still.box(glass, [43, 123, 65], [26, 5, 28]);
  still.beam(copper, [0, 102, 20], [43, 102, 65], 7, 7);
  still.finish();
}
