import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, ridge, type Ridge, type Survey } from "./relief.ts";

function scarp(s: Survey, points: Ridge) {
  ridge(
    s,
    points,
    (h, w, i) => {
      const seam = h * 0.47 + (i % 3) * 8;
      return [
        [-w, -28],
        [-w * 0.52, h * 0.29],
        [-w * 0.36, seam],
        [-w * 0.32, seam + 5],
        [-w * 0.18, h * 0.92],
        [w * 0.07, h],
        [w * 0.35, h * 0.63],
        [w, -28],
      ];
    },
    [0x4b4049, 0x302b3d, 0xaf5237, 0x4f393c, 0x965840, 0x5d4141, 0x383142],
  );
}

function lavaTongue(s: Survey, points: Ridge) {
  ridge(
    s,
    points,
    (h, w, i) => {
      const bank = i % 2 ? 0.14 : 0.27;
      return [
        [-w, -22],
        [-w * 0.65, h - 5],
        [-w * 0.29, h + 7],
        [-w * bank, h],
        [w * 0.06, h - 1],
        [w * 0.35, h + 3],
        [w * 0.68, h - 4],
        [w, -22],
      ];
    },
    [
      0x342f40,
      0x543a43,
      0x9f351e,
      { lit: 0xff7632 },
      0xac3b26,
      0x47343c,
      0x362b37,
    ],
  );
}

function extraction(s: Survey) {
  const pipe = 0xebad76,
    graphite = 0x383345,
    vermilion = 0xc6552d;
  const pad = s.footing(0, 0, 133, 98, graphite);
  s.box(0x9a5945, [0, pad + 24, 0], [131, 48, 94]);
  s.box(graphite, [0, pad + 52, 0], [140, 10, 102]);
  s.box({ lit: 0xf9a348 }, [0, pad + 41, 0], [132, 5, 96]);
  for (const [x, z, height] of [
    [-31, -17, 147],
    [12, -17, 115],
    [36, 19, 89],
  ]) {
    const y = pad + 57,
      h = height - 57;
    s.drum(graphite, [x, y + h * 0.35, z], 21, 12, h * 0.7, 9);
    s.drum(pipe, [x, y + h * 0.84, z], 12, 16, h * 0.32, 9);
    s.drum(vermilion, [x, y + h, z], 17, 17, 7, 9);
    s.drum(graphite, [x, y + h + 4, z], 11, 11, 2, 9);
  }
  const route = [
    [0, 40],
    [0, 157],
    [-108, 257],
    [-108, 416],
    [-65, 506],
  ];
  const level = pad + 26;
  for (const [i, [x, z]] of route.entries()) {
    if (!i) continue;
    const foot = s.footing(x, z, 24, 17, graphite);
    s.beam(graphite, [x, foot, z], [x, level, z], 11);
    const [a, b] = route[i - 1];
    s.beam(pipe, [a, level, b], [x, level, z], 12);
    s.drum(vermilion, [x, level, z], 10, 10, 16, 8);
  }
  const [x, z] = route.at(-1)!;
  const well = s.footing(x, z, 54, 49, graphite, level - 12);
  s.drum(graphite, [x, well + 30, z], 22, 19, 60);
  s.drum(pipe, [x, well + 60, z], 24, 24, 8);
  s.drum(vermilion, [x, well + 74, z], 14, 14, 24);
}

export function buildCinderCaldera(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const ash = { ...textures, concrete: environment.naturalMap! };
  const vent = region(scene, "cinder-furnace-lava-field", ash, environment);
  const west = vent.local(0, 0);
  scarp(west, [
    [-1650, -1510, 130, 287],
    [-1670, -1210, 267, 322],
    [-1730, -1090, 212, 296],
    [-1690, -964, 226, 257],
    [-1620, -861, 92, 198],
    [-1520, -710, 75, 164],
    [-1510, -575, 116, 132],
    [-1500, -543, 154, 127],
    [-1510, -410, 52, 162],
  ]);
  lavaTongue(west, [
    [-1240, -1474, 118, 92],
    [-1210, -1355, 92, 61],
    [-1268, -1210, 68, 93],
    [-1210, -1060, 47, 51],
    [-1254, -907, 36, 82],
    [-1310, -842, 33, 98],
    [-1300, -790, 27, 118],
    [-1250, -658, 11, 101],
  ]);
  lavaTongue(west, [
    [-1260, -1208, 67, 52],
    [-1330, -1093, 50, 45],
    [-1396, -1041, 41, 41],
    [-1430, -926, 19, 73],
    [-1490, -774, 7, 60],
  ]);
  scarp(west, [
    [-532, -1185, 104, 197],
    [-527, -1036, 128, 244],
    [-466, -985, 177, 278],
    [-432, -821, 169, 216],
    [-440, -780, 131, 208],
    [-403, -550, 42, 183],
  ]);
  vent.finish();
  const works = region(scene, "cinder-steam-field", textures, environment);
  extraction(works.local(-487, -440, 0.07));
  works.finish();
  const rim = region(scene, "cinder-broken-rim", ash, environment);
  scarp(rim.local(0, 0), [
    [1442, -1550, 42, 176],
    [1410, -1340, 186, 317],
    [1492, -1190, 247, 340],
    [1554, -990, 198, 254],
    [1690, -821, 289, 253],
    [1802, -718, 305, 270],
    [1819, -595, 152, 214],
    [1853, -356, 82, 223],
  ]);
  scarp(rim.local(0, 0, Math.PI / 2), [
    [-1504, -1433, 49, 204],
    [-1530, -1055, 125, 262],
    [-1512, -902, 222, 308],
    [-1540, -810, 243, 302],
    [-1570, -706, 158, 240],
    [-1638, -436, 123, 271],
    [-1707, -255, 184, 212],
    [-1710, -79, 122, 246],
    [-1688, 277, 46, 124],
  ]);
  scarp(rim.local(0, 0), [
    [919, -432, 124, 170],
    [818, -242, 208, 248],
    [821, -87, 212, 267],
    [865, 42, 124, 251],
    [911, 262, 92, 188],
    [892, 340, 104, 242],
    [839, 485, 153, 242],
    [899, 618, 49, 126],
  ]);
  scarp(rim.local(0, 0), [
    [1860, -435, 67, 182],
    [1836, -239, 99, 194],
    [1820, -89, 182, 206],
    [1800, 127, 290, 176],
    [1820, 210, 270, 169],
    [1875, 316, 156, 214],
    [1890, 542, 197, 225],
    [1810, 785, 121, 207],
    [1701, 995, 78, 190],
  ]);
  scarp(rim.local(0, 0), [
    [-1540, -496, 52, 146],
    [-1470, -330, 134, 193],
    [-1410, -184, 159, 156],
    [-1390, -125, 205, 158],
    [-1420, -48, 162, 183],
    [-1460, 117, 107, 223],
    [-1520, 359, 73, 170],
  ]);
  rim.finish();
}
