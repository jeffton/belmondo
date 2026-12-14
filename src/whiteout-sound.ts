import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, ridge, type Ridge, type Survey } from "./relief.ts";

function divide(s: Survey, points: Ridge) {
  ridge(
    s,
    points,
    (h, w, i) => {
      const shoulder = i % 3 === 1 ? 0.53 : 0.78;
      return [
        [-w, -68],
        [-w * 0.64, h * 0.35],
        [-w * 0.31, h * shoulder],
        [-w * 0.18, h * (shoulder + 0.04)],
        [0, h],
        [w * 0.08, h * 0.97],
        [w * 0.43, h * (1.22 - shoulder)],
        [w, -68],
      ];
    },
    [0x6086ac, 0x365276, 0x8db7d0, 0xe3f6fe, 0xffffff, 0x9ac4df, 0x6086a4],
  );
}

function cliff(s: Survey, points: Ridge) {
  ridge(
    s,
    points,
    (h, w) => [
      [-w, -68],
      [-w * 0.84, 0.22 * h],
      [-w * 0.82, 0.77 * h],
      [-w * 0.79, 0.84 * h],
      [-w * 0.63, 0.95 * h],
      [0, h],
      [w * 0.52, 0.77 * h],
      [w, -68],
    ],
    [0x285e89, 0x3e97b9, 0x94d8e3, 0x6ab8d2, 0xf4ffff, 0xc0e1eb, 0x5d91b1],
  );
}

function winterCamp(s: Survey) {
  const enamel = 0xff762d,
    steel = 0x234960,
    snow = 0xe9f7fe;
  const ice = s.footing(0, 0, 138, 50, 0x7ba8bc);
  const y = ice + 13;
  for (const x of [-59, -28, 28, 59]) {
    s.box(steel, [x, y - 6, 0], [6, 16, 31]);
  }
  s.box(enamel, [0, y + 4, 0], [123, 10, 12]);
  for (const x of [-44, 44]) {
    s.box(steel, [x, y, 0], [49, 6, 40]);
    s.box(x < 0 ? enamel : snow, [x, y + 13, 0], [46, 20, 37]);
    s.box(steel, [x, y + 15, 0], [47, 6, 38]);
    s.box(snow, [x, y + 25, 0], [50, 5, 39]);
  }
  s.drum(steel, [44, y + 33, 0], 16, 14, 12);
  s.drum(snow, [44, y + 46, 0], 16, 13, 14);
  s.drum(snow, [44, y + 57, 0], 13, 5, 8);
  s.drum(snow, [44, y + 61, 0], 5, 0, 2);
  s.beam(steel, [-53, y + 26, 0], [-53, y + 91, 0], 3);
  s.box(enamel, [-53, y + 76, 0], [23, 7, 5]);
}

export function buildWhiteoutSound(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const rock = { ...textures, concrete: environment.naturalMap! };
  const coast = region(scene, "whiteout-calving-sound", rock, environment);
  const across = coast.local(0, 0, Math.PI / 2);
  divide(across, [
    [-2150, 740, 52, 135],
    [-2350, 1000, 225, 279],
    [-2440, 1170, 308, 265],
    [-2480, 1320, 295, 281],
    [-2470, 1500, 465, 317],
    [-2450, 1600, 362, 322],
    [-2420, 1740, 335, 261],
    [-2430, 1890, 152, 196],
    [-2410, 2090, 85, 146],
  ]);
  cliff(across, [
    [-2170, 1060, 36, 78],
    [-2190, 1220, 175, 124],
    [-2160, 1300, 129, 117],
    [-2210, 1330, 97, 128],
    [-2200, 1400, 225, 136],
    [-2175, 1580, 253, 112],
    [-2190, 1665, 219, 129],
    [-2220, 1720, 103, 127],
    [-2160, 1760, 183, 117],
    [-2120, 1880, 153, 86],
    [-2210, 1990, 66, 119],
  ]);
  const east = coast.local(0, 0);
  divide(east, [
    [2380, 260, 95, 170],
    [2470, 440, 231, 247],
    [2580, 630, 435, 261],
    [2600, 720, 410, 240],
    [2608, 820, 294, 204],
    [2624, 887, 315, 210],
    [2660, 1000, 220, 255],
    [2690, 1180, 152, 201],
    [2690, 1490, 290, 173],
    [2700, 1580, 268, 202],
    [2640, 1750, 410, 238],
    [2690, 1850, 475, 315],
    [2640, 2130, 186, 225],
    [2660, 2440, 44, 189],
  ]);
  cliff(east, [
    [2410, 1510, 48, 88],
    [2440, 1620, 114, 90],
    [2450, 1710, 181, 106],
    [2480, 1780, 126, 126],
    [2440, 1840, 212, 90],
    [2480, 2010, 37, 177],
  ]);
  cliff(across, [
    [-2310, 1870, 87, 130],
    [-2300, 1960, 239, 154],
    [-2280, 2070, 360, 177],
    [-2210, 2150, 289, 162],
    [-2230, 2240, 325, 182],
    [-2160, 2400, 287, 146],
    [-2170, 2520, 88, 210],
  ]);
  coast.finish();

  const ridgeCamp = region(scene, "whiteout-rim-survey", textures, environment);
  winterCamp(ridgeCamp.local(68, -533, -Math.PI / 2));
  ridgeCamp.finish();

  const cape = region(scene, "whiteout-north-divide", rock, environment);
  divide(cape.local(0, 0, Math.PI / 2), [
    [624, -870, 136, 260],
    [726, -550, 294, 248],
    [692, -410, 430, 197],
    [708, -315, 404, 217],
    [801, -178, 291, 286],
    [765, 40, 279, 170],
    [740, 240, 356, 214],
    [678, 345, 421, 191],
    [650, 412, 385, 230],
    [514, 669, 161, 216],
  ]);
  divide(cape.local(0, 0), [
    [1230, -70, 67, 222],
    [1290, 167, 240, 334],
    [1314, 279, 372, 278],
    [1378, 348, 271, 336],
    [1430, 410, 302, 236],
    [1490, 535, 71, 196],
  ]);
  cliff(cape.local(0, 0, Math.PI / 2), [
    [-396, 784, 63, 131],
    [-505, 998, 112, 126],
    [-506, 1098, 201, 140],
    [-457, 1196, 182, 163],
    [-447, 1290, 124, 134],
    [-416, 1348, 164, 154],
    [-343, 1542, 145, 98],
    [-388, 1692, 54, 143],
  ]);
  cliff(cape.local(0, 0), [
    [1865, -63, 71, 179],
    [1820, 43, 264, 181],
    [1833, 138, 240, 204],
    [1780, 225, 314, 178],
    [1760, 286, 311, 146],
    [1770, 320, 191, 201],
    [1710, 448, 119, 190],
    [1650, 515, 58, 188],
  ]);
  cape.finish();

  const west = region(scene, "whiteout-broken-shelf", rock, environment);
  const channel = west.local(0, 0);
  divide(channel, [
    [-20, 593, 127, 245],
    [36, 816, 258, 293],
    [80, 893, 367, 235],
    [101, 968, 320, 224],
    [130, 1031, 327, 244],
    [132, 1170, 161, 190],
    [107, 1352, 222, 239],
    [38, 1470, 34, 217],
  ]);
  cliff(channel, [
    [267, 995, 56, 94],
    [310, 1044, 124, 159],
    [348, 1120, 197, 174],
    [301, 1215, 233, 176],
    [347, 1265, 142, 146],
    [354, 1382, 211, 183],
    [375, 1420, 190, 154],
    [402, 1560, 77, 162],
  ]);
  west.finish();
}
