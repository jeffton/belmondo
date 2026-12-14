import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, ridge, type Ridge, type Survey } from "./relief.ts";

function mesa(s: Survey, points: Ridge) {
  ridge(
    s,
    points,
    (h, w, i) => {
      const lean = i % 2 ? 0.02 : -0.07;
      return [
        [-w, -30],
        [-w * 0.7, h * 0.37],
        [-w * 0.56, h * 0.45],
        [-w * 0.49, h * 0.46],
        [-w * (0.44 + lean), h * 0.87],
        [-w * (0.47 + lean), h * 0.91],
        [-w * 0.31, h * 0.989],
        [w * 0.21, h],
        [w * 0.28, h * 0.95],
        [w * 0.27, h * 0.91],
        [w * 0.49, h * 0.43],
        [w * 0.57, h * 0.41],
        [w * 0.65, h * 0.35],
        [w, -30],
      ];
    },
    [
      0xbd654e, 0xffbc6d, 0xaf5740, 0xbe634c, 0x964334, 0xe68c55, 0xfcbe79,
      0xf0a762, 0xa35946, 0xca6947, 0xf1ae70, 0xb85d41, 0xc27557,
    ],
  );
}

function pans(s: Survey) {
  const red = 0x9b5948,
    cream = 0xffd99d,
    rubber = 0x493842;
  const berm = s.footing(0, 0, 391, 272, red);
  s.box(cream, [0, berm + 3, 0], [389, 6, 270]);
  for (const [x, z, w, d, c] of [
    [-115, -41, 145, 176, 0x758f97],
    [1, -41, 72, 176, 0x8db5a8],
    [114, -41, 139, 176, 0xd18d75],
    [-44, 91, 288, 73, 0xf7ba82],
  ])
    s.box(c, [x, berm + 6, z], [w, 2, d]);
  s.box(rubber, [143, berm + 19, 91], [79, 31, 68]);
  s.box(cream, [143, berm + 36, 91], [85, 5, 73]);
  s.drum(red, [141, berm + 72, 91], 17, 11, 69, 9);
  s.drum(cream, [141, berm + 106, 91], 15, 15, 12, 9);
  s.beam(rubber, [123, berm + 26, 70], [-165, berm + 26, 70], 6);
  for (const x of [-165, -42, 64]) {
    s.beam(rubber, [x, berm + 26, 70], [x, berm + 6, 70], 6);
    s.beam(cream, [x, berm + 26, 70], [x, berm + 10, 31], 4);
    s.box(red, [x, berm + 11, 31], [17, 9, 15]);
  }
}

export function buildSolarBasin(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const desert = { ...textures, concrete: textures.rock };
  const western = region(
    scene,
    "solar-western-escarpment",
    desert,
    environment,
  );
  mesa(western.local(0, 0), [
    [-3720, -796, 94, 194],
    [-3570, -529, 228, 224],
    [-3580, -358, 246, 278],
    [-3650, -297, 195, 206],
    [-3730, -210, 254, 248],
    [-3780, -95, 368, 237],
    [-3830, 158, 397, 236],
    [-3830, 334, 293, 200],
    [-3860, 418, 451, 161],
    [-3830, 569, 484, 210],
    [-3800, 650, 437, 193],
    [-3720, 824, 301, 175],
    [-3590, 995, 133, 149],
  ]);
  mesa(western.local(0, 0, Math.PI / 2), [
    [-1342, -3610, 92, 155],
    [-1465, -3234, 415, 187],
    [-1480, -3095, 503, 218],
    [-1490, -2880, 511, 192],
    [-1540, -2730, 365, 177],
    [-1510, -2560, 353, 159],
    [-1444, -2435, 124, 201],
    [-1381, -2160, 87, 176],
  ]);
  western.finish();

  const flats = region(scene, "solar-evaporation-basin", textures, environment);
  pans(flats.local(-1920, -206, -0.23));
  flats.finish();

  const valley = region(scene, "solar-salinas-rim", desert, environment);
  mesa(valley.local(0, 0), [
    [-2140, -843, 203, 127],
    [-2035, -758, 275, 192],
    [-2070, -656, 212, 190],
    [-2150, -509, 197, 156],
    [-2250, -384, 143, 124],
    [-2220, -105, 76, 105],
  ]);
  mesa(valley.local(0, 0, Math.PI / 2), [
    [1273, -3134, 64, 101],
    [1352, -2928, 164, 203],
    [1495, -2764, 315, 199],
    [1511, -2698, 325, 197],
    [1550, -2576, 238, 187],
    [1616, -2449, 105, 143],
    [1640, -2322, 179, 156],
    [1660, -2260, 183, 187],
    [1660, -2030, 85, 136],
  ]);
  mesa(valley.local(0, 0, Math.PI / 2), [
    [1490, -1790, 115, 173],
    [1570, -1460, 247, 191],
    [1590, -1260, 267, 202],
    [1600, -1084, 333, 171],
    [1580, -913, 348, 154],
    [1600, -737, 144, 148],
    [1488, -481, 77, 142],
  ]);
  mesa(valley.local(0, 0), [
    [-2820, -683, 149, 143],
    [-2922, -571, 279, 167],
    [-2981, -414, 342, 153],
    [-2996, -343, 354, 127],
    [-2992, -290, 288, 134],
    [-2988, -141, 162, 116],
    [-2842, 36, 82, 123],
  ]);
  mesa(valley.local(0, 0, Math.PI / 2), [
    [451, -1842, 119, 150],
    [496, -1601, 217, 155],
    [486, -1468, 329, 139],
    [485, -1328, 342, 163],
    [541, -1236, 317, 147],
    [533, -1045, 225, 199],
    [485, -864, 195, 142],
    [418, -812, 94, 119],
  ]);
  valley.finish();

  const east = region(scene, "solar-spectrum-mesa", desert, environment);
  mesa(east.local(0, 0), [
    [1170, -1330, 97, 186],
    [1140, -1170, 195, 245],
    [1240, -1035, 337, 262],
    [1350, -781, 387, 301],
    [1350, -707, 264, 238],
    [1325, -653, 283, 185],
    [1270, -556, 218, 162],
    [1240, -332, 112, 204],
  ]);
  mesa(east.local(0, 0), [
    [758, 68, 85, 168],
    [734, 202, 198, 174],
    [673, 334, 246, 175],
    [680, 422, 238, 160],
    [675, 604, 114, 154],
    [711, 786, 73, 163],
  ]);
  east.finish();
}
