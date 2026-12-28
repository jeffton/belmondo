import * as THREE from "three";
import {
  downlink,
  fittingBasin,
  nightShift,
  relayTower,
} from "./night-shift.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { nightGlazing } from "./night-glazing.ts";
import { NIGHT_HARBOR_SEA } from "./night-harbor.ts";
import { scenicBatch, siteFrame, type SitePoint } from "./scenic-site.ts";
import { region, ridge, type Ridge } from "./relief.ts";

type Wharf = ReturnType<typeof siteFrame>;
const shale = 0x394765,
  steel = 0x7596ac,
  chalk = 0xc3cfce,
  petrol = 0x347989,
  rust = 0xc15448;
const sodium = { lit: 0xffb570 },
  ice = { lit: 0x88dce4 },
  port = { lit: 0xef6554 };

function reclaim(
  s: Wharf,
  x: number,
  z: number,
  w: number,
  d: number,
  level: number,
) {
  s.box(shale, [x, (level - 44) / 2, z], [w, level + 36, d]);
  s.box(steel, [x, level - 3, z], [w + 3, 6, d + 3]);
}

function mill(
  s: Wharf,
  x: number,
  z: number,
  base: number,
  top: number,
  w: number,
  d: number,
) {
  s.box(petrol, [x, (base + top) / 2, z], [w, top - base, d]);
  s.box(shale, [x, top - 19, z], [w + 4, 21, d + 4]);
  for (const side of [-1, 1]) {
    s.box(
      sodium,
      [x - w * 0.13, top - 18, z + side * (d / 2 + 3)],
      [w * 0.58, 9, 4],
    );
    s.box(steel, [x + side * w * 0.4, top - 9, z], [w * 0.12, 38, d + 12]);
  }
  s.box(chalk, [x, top, z], [w + 19, 10, d + 19]);
}

function headland(s: Wharf, points: Ridge) {
  ridge(
    s,
    points,
    (h, w, i) => {
      const shelf = i % 3 === 1 ? 0.46 : 0.63;
      return [
        [-w, -72],
        [-w * 0.88, h * 0.24],
        [-w * 0.63, h * 0.29],
        [-w * 0.59, h * shelf],
        [-w * 0.34, h * (shelf + 0.07)],
        [-w * 0.22, h * 0.93],
        [w * 0.04, h],
        [w * 0.35, h * 0.85],
        [w * 0.57, h * 0.34],
        [w * 0.87, h * 0.19],
        [w, -72],
      ];
    },
    [
      0x1e2d48, 0x23636d, 0x323d59, 0x2d6871, 0x263552, 0x7394a1, 0x396271,
      0x2a3950, 0x347179, 0x25314c,
    ],
  );
}

function outerSound(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const ash = { ...textures, concrete: textures.rock };
  const cape = region(scene, "night-outer-sound", ash, environment);
  const cove = cape.local(0, 0, Math.PI / 2);
  headland(cove, [
    [-1355, -879, 80, 219],
    [-1320, -720, 235, 214],
    [-1320, -534, 256, 239],
    [-1300, -414, 392, 214],
    [-1240, -351, 346, 146],
    [-1310, -220, 197, 160],
    [-1390, -140, 134, 182],
    [-1440, 100, 147, 216],
    [-1450, 190, 303, 221],
    [-1450, 348, 454, 224],
    [-1440, 390, 425, 237],
    [-1390, 474, 346, 216],
    [-1370, 584, 309, 212],
    [-1360, 672, 153, 190],
    [-1390, 820, 73, 230],
  ]);
  headland(cove, [
    [-1301, 677, 73, 217],
    [-1283, 810, 178, 231],
    [-1248, 902, 311, 209],
    [-1214, 1012, 279, 147],
    [-1169, 1118, 183, 153],
    [-1092, 1238, 162, 183],
    [-1021, 1331, 83, 171],
  ]);
  cape.finish();
  const banks = region(scene, "night-quarry-rim", ash, environment);
  headland(banks.local(0, 0), [
    [-2821, -1820, 68, 135],
    [-2892, -1541, 214, 278],
    [-2871, -1440, 321, 254],
    [-2873, -1310, 347, 217],
    [-2884, -1230, 228, 276],
    [-2930, -1150, 201, 253],
    [-3031, -1098, 113, 196],
    [-3106, -942, 274, 201],
    [-3172, -854, 284, 198],
    [-3213, -769, 427, 206],
    [-3267, -648, 387, 199],
    [-3279, -466, 213, 216],
    [-3301, -184, 161, 205],
    [-3305, 92, 79, 196],
  ]);
  headland(banks.local(0, 0, Math.PI / 2), [
    [1488, -421, 74, 175],
    [1420, -270, 257, 205],
    [1392, -186, 298, 197],
    [1340, -91, 199, 230],
    [1281, 163, 216, 195],
    [1288, 314, 310, 183],
    [1248, 423, 277, 204],
    [1187, 634, 186, 211],
    [1090, 687, 257, 195],
    [1049, 858, 151, 192],
    [992, 1005, 84, 157],
  ]);
  banks.finish();
}

function northCrossing(s: Wharf) {
  reclaim(s, -2500, -1490, 490, 260, 18);
  reclaim(s, -2360, -1320, 225, 99, 14);
  reclaim(s, -849, -1410, 485, 420, 53);
  reclaim(s, -984, -1134, 176, 157, 41);
  mill(s, -2540, -1490, 18, 244, 268, 204);
  for (const [x, top] of [
    [-2627, 315],
    [-2511, 372],
  ]) {
    s.drum(shale, [x, top / 2, -1490], 36, 27, top, 10);
    s.drum(chalk, [x, top - 23, -1490], 32, 32, 36, 10);
    s.drum(rust, [x, top, -1490], 39, 39, 12, 10);
    s.box(port, [x, top + 9, -1490], [15, 9, 16]);
  }
  mill(s, -819, -1465, 53, 162, 312, 178);
  s.box(steel, [-1691, 122, -1480], [1440, 27, 68]);
  s.box(shale, [-1691, 105, -1480], [1440, 18, 42]);
  for (const x of [-2290, -2070, -1250, -1040]) {
    s.box(shale, [x, 35, -1480], [46, 145, 52]);
    s.box(sodium, [x, 129, -1480], [84, 9, 73]);
  }
  for (const x of [-1900, -1420]) {
    reclaim(s, x, -1480, 110, 211, 2);
    for (const sign of [-1, 1]) {
      s.beam(
        chalk,
        [x, 0, -1480 + sign * 72],
        [x, 425, -1480 + sign * 8],
        32,
        29,
      );
      s.beam(
        rust,
        [x, 210, -1480 + sign * 47],
        [x, 406, -1480 + sign * 20],
        36,
        12,
      );
      for (const reach of [98, 167, 229]) {
        s.beam(
          steel,
          [x, 243 + reach * 0.63, -1480 + sign * 14],
          [x + sign * reach, 135, -1480],
          6,
        );
      }
    }
    s.box(shale, [x, 412, -1480], [47, 42, 63]);
    s.box(port, [x, 439, -1480], [25, 12, 34]);
    s.box(ice, [x, 213, -1480], [29, 13, 94]);
  }
  for (const x of [-2360, -1015]) s.box(rust, [x, 79, -1480], [73, 123, 108]);
  s.beam(petrol, [-2410, 106, -1430], [-2320, 29, -1310], 22, 21);
  s.box(shale, [-2320, 22, -1310], [52, 33, 55]);
}

function grainHarbor(s: Wharf) {
  reclaim(s, 1065, 1160, 136, 666, 19);
  mill(s, 1065, 1400, 19, 201, 91, 140);
  for (const z of [880, 959, 1038, 1117]) {
    const top = z < 1000 ? 242 : 167;
    s.drum(steel, [1065, (top + 19) / 2, z], 38, 38, top - 19, 10);
    s.drum(petrol, [1065, top + 8, z], 39, 18, 19, 10);
    s.drum(rust, [1065, top - 22, z], 39, 39, 12, 10);
    if (top < 200) s.box(shale, [1065, 219, z], [24, 76, 26]);
  }
  s.box(shale, [1065, 269, 1113], [33, 28, 478]);
  s.box(sodium, [1047, 271, 1109], [5, 7, 423]);
  for (const [z, h, reach] of [
    [1225, 480, -263],
    [1336, 370, 156],
  ]) {
    for (const side of [-1, 1]) {
      s.beam(chalk, [1065 + side * 51, 17, z], [1065, h, z], 19, 17);
    }
    const tip: SitePoint = [1065, h - 68, z + reach];
    s.beam(rust, [1065, 286, z], tip, 26, 19);
    s.beam(steel, [1065, h, z], tip, 6);
    s.box(shale, [1065, 279, z], [67, 51, 64]);
    s.box(ice, [1065, 285, z], [72, 11, 68]);
    s.box(port, [1065, h, z], [15, 11, 14]);
  }
}

function furnaceIsland(s: Wharf) {
  reclaim(s, -1940, 215, 612, 492, 52);
  reclaim(s, -2080, -148, 260, 254, 49);
  mill(s, -2116, 250, 52, 200, 187, 325);
  mill(s, -2075, -131, 49, 135, 184, 159);
  for (const [x, z, h, r] of [
    [-1830, 105, 292, 105],
    [-1760, 311, 216, 84],
  ]) {
    const waist = h * 0.69;
    s.drum(steel, [x, 52 + waist / 2, z], r, r * 0.5, waist, 12);
    s.drum(
      chalk,
      [x, 52 + waist + (h - waist) / 2, z],
      r * 0.5,
      r * 0.62,
      h - waist,
      12,
    );
    s.drum(rust, [x, h + 53, z], r * 0.66, r * 0.66, 14, 12);
    s.drum(shale, [x, h + 61, z], r * 0.56, r * 0.56, 3, 12);
    s.box(port, [x, h + 66, z - r * 0.6], [14, 9, 11]);
    s.beam(steel, [-2070, 145, z], [x, 122, z], 36, 25);
  }
  for (const [x, z, y] of [
    [-2006, 145, 459],
    [-2006, 231, 357],
    [-2158, -78, 246],
  ]) {
    s.drum(shale, [x, (y + 50) / 2, z], 31, 16, y - 50, 8);
    s.drum(rust, [x, y - 44, z], 20, 19, 61, 8);
    s.drum(chalk, [x, y - 25, z], 20, 20, 15, 8);
    s.box(port, [x, y + 2, z], [16, 8, 19]);
  }
  s.beam(petrol, [-2006, 277, 145], [-2006, 277, 231], 26, 19);
  s.box(sodium, [-2006, 278, 188], [29, 9, 63]);
}

function dryDock(s: Wharf) {
  reclaim(s, -2960, -233, 220, 1180, 29);
  reclaim(s, -2798, -715, 126, 216, 26);
  mill(s, -2950, 83, 29, 175, 143, 385);
  mill(s, -2950, -660, 29, 216, 160, 215);
  for (const [z, y] of [
    [-507, 507],
    [-227, 459],
  ]) {
    for (const x of [-3028, -2869]) {
      for (const side of [-1, 1])
        s.beam(steel, [x, 25, z + side * 75], [x, y, z], 28, 23);
      s.box(chalk, [x, y - 36, z], [42, 79, 53]);
      s.box(ice, [x, y - 43, z], [46, 12, 57]);
    }
    s.box(rust, [-2910, y, z], [374, 44, 57]);
    s.box(shale, [-3014, y + 28, z], [132, 27, 42]);
    s.box(sodium, [-2760, y - 18, z], [61, 22, 60]);
    s.box(port, [-2730, y + 25, z], [17, 11, 29]);
  }
  reclaim(s, -2780, 361, 102, 97, 33);
  s.beam(shale, [-2950, 52, 209], [-2770, 39, 370], 40, 23);
}

function bulkPier(s: Wharf) {
  reclaim(s, -1610, 1260, 639, 134, 27);
  reclaim(s, -1350, 1172, 144, 142, 35);
  mill(s, -1380, 1241, 27, 162, 137, 113);
  s.box(steel, [-1634, 117, 1273], [459, 25, 24]);
  for (const [x, h, reach] of [
    [-1842, 262, 53],
    [-1598, 201, 101],
  ]) {
    for (const z of [1214, 1305])
      s.beam(shale, [x, 24, z], [x, h, 1260], 27, 26);
    s.box(rust, [x, 152, 1263], [42, 50, 82]);
    s.box(sodium, [x, 148, 1263], [47, 13, 87]);
    s.beam(steel, [x, 171, 1260], [x, 147, 1302 + reach], 25, 19);
    s.beam(chalk, [x, h, 1260], [x, 147, 1302 + reach], 7);
    s.box(port, [x, h, 1260], [14, 12, 16]);
  }
}

function terminal(s: Wharf) {
  reclaim(s, 168, 127, 546, 438, 53);
  reclaim(s, 240, 418, 315, 175, 49);
  mill(s, 279, 13, 53, 152, 234, 131);
  mill(s, 298, 184, 53, 112, 173, 151);
  for (const [x, z, r, h] of [
    [-4, 9, 74, 201],
    [71, 168, 74, 144],
    [-40, 239, 41, 98],
  ]) {
    s.drum(chalk, [x, 53 + h / 2, z], r, r, h, 10);
    s.drum(petrol, [x, h + 42, z], r + 3, r + 3, 32, 10);
    s.drum(steel, [x, h + 69, z], r, r * 0.38, 22, 10);
    s.box(ice, [x, h + 83, z], [23, 9, 21]);
  }
  for (const [x, z, y, w] of [
    [250, 32, 396, 58],
    [349, 57, 514, 51],
    [350, 155, 377, 49],
  ]) {
    s.box(shale, [x, (53 + y) / 2, z], [w, y - 53, w]);
    s.box(rust, [x, y - 41, z], [w + 7, 82, w + 7]);
    s.box(steel, [x, y - 8, z], [w + 20, 29, w + 20]);
    s.box(ice, [x, y - 14, z], [w + 24, 8, w + 24]);
    s.box(port, [x, y + 9, z], [13, 8, 13]);
  }
  s.beam(chalk, [250, 333, 32], [349, 333, 57], 24, 33);
  s.beam(steel, [349, 271, 57], [350, 271, 155], 36, 28);
  s.box(shale, [188, 192, 273], [68, 283, 66]);
  s.box(steel, [188, 319, 273], [93, 66, 95]);
  s.box(sodium, [188, 324, 273], [95, 16, 97]);
  s.beam(rust, [188, 286, 273], [71, 168, 168], 28, 31);
  s.beam(rust, [188, 286, 273], [259, 129, 433], 28, 31);
  s.box(petrol, [259, 94, 433], [96, 91, 104]);
  s.box(ice, [259, 125, 433], [100, 11, 108]);
}

function roadstead(s: Wharf) {
  reclaim(s, 1233, 182, 232, 972, 16);
  reclaim(s, 1170, 712, 350, 151, 14);
  reclaim(s, 1146, -379, 412, 178, 45);
  mill(s, 1230, 109, 16, 163, 149, 277);
  mill(s, 1260, 504, 16, 93, 119, 158);
  for (const [x, z, h] of [
    [1280, -369, 247],
    [1223, 706, 329],
  ]) {
    s.drum(shale, [x, (h + 14) / 2, z], 53, 28, h - 14, 8);
    s.drum(rust, [x, h - 59, z], 40, 41, 44, 8);
    s.drum(steel, [x, h - 12, z], 33, 72, 48, 8);
    s.drum(ice, [x, h + 18, z], 69, 69, 13, 8);
    s.drum(shale, [x, h + 32, z], 77, 51, 17, 8);
    s.box(chalk, [x, h + 65, z], [12, 53, 13]);
    s.box(port, [x, h + 95, z], [14, 11, 15]);
  }
  s.beam(steel, [1230, 92, 109], [1223, 92, 706], 35, 21);
  s.beam(petrol, [1280, 112, -369], [1230, 112, 109], 31, 22);
  s.box(shale, [1252, 60, -157], [36, 109, 33]);
  s.box(sodium, [1252, 105, -157], [52, 16, 42]);
}

function freighter(s: Wharf, ferry: boolean) {
  const sections = [
    [-183, 29],
    [-130, 46],
    [102, 46],
    [159, 29],
    [204, 2],
  ];
  for (const side of [-1, 1]) {
    const rail = (i: number, y: number): SitePoint => [
      side * sections[i][1],
      y,
      sections[i][0],
    ];
    for (let i = 1; i < sections.length; i++) {
      s.face(
        ferry ? petrol : rust,
        rail(i - 1, -9),
        rail(i, -9),
        rail(i, 28),
        rail(i - 1, 28),
      );
      s.face(
        steel,
        rail(i - 1, 28),
        rail(i, 28),
        [0, 28, sections[i][0]],
        [0, 28, sections[i - 1][0]],
      );
    }
  }
  s.box(shale, [0, 10, 204], [4, 36, 2]);
  s.box(shale, [0, 10, -183], [58, 36, 3]);
  s.box(ice, [0, 29, 203], [9, 9, 8]);
  const z = ferry ? 41 : -102;
  s.box(chalk, [0, 54, z], [69, 53, ferry ? 185 : 45]);
  s.box(shale, [0, 81, z], [88, 21, 54]);
  s.box(sodium, [0, 82, z], [91, 9, 57]);
  s.box(steel, [0, 115, z], [7, 49, 9]);
  s.box(port, [0, 141, z], [9, 9, 10]);
  if (ferry) {
    s.box(sodium, [0, 54, 30], [72, 10, 151]);
    s.box(chalk, [0, 95, -63], [48, 41, 32]);
    s.box(rust, [0, 111, -63], [53, 25, 38]);
    s.box(shale, [0, 54, -75], [64, 52, 61]);
  } else {
    for (const [p, h, color] of [
      [-44, 32, petrol],
      [12, 51, shale],
      [68, 41, rust],
      [119, 25, chalk],
    ]) {
      s.box(color, [0, 28 + h / 2, p], [67, h, 47]);
      s.box(steel, [0, 28 + h, p], [70, 6, 49]);
    }
  }
}

export function buildNightEstuary(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  outerSound(scene, textures, environment);
  const relay = region(
    scene,
    "night-harbor-relay",
    textures,
    environment,
    "spill",
    nightGlazing(textures),
  );
  function receiver(x: number, z: number, y: number, radius: number) {
    relayTower(relay.local(x, z), y);
    const head = scenicBatch("self-lit");
    downlink(siteFrame(head, new THREE.Vector3(), 0, environment), y, radius);
    const pivot = new THREE.Group();
    pivot.name = "night-tracking-dish";
    head.mount(pivot, pivot.name, textures);
    scene.add(pivot);
    pivot.position.set(x, 0, z);
    return pivot;
  }
  const main = receiver(-2635, -1020, 435, 118);
  const remote = receiver(-2680, -746, 332, 78);
  const pier = relay.local(-2657, -882, 0);
  pier.box(shale, [0, -6, 0], [62, 47, 215]);
  pier.box(steel, [0, 20, 0], [70, 9, 215]);
  relay.finish();
  const districts = [
    ["north-crossing", northCrossing],
    ["furnace-island", furnaceIsland],
    ["bulk-pier", bulkPier],
    ["dry-dock", dryDock],
    ["inland-terminal", terminal],
    ["roadstead", roadstead],
    ["grain-harbor", grainHarbor],
  ] as const;
  for (const [name, build] of districts) {
    const batch = scenicBatch("spill", nightGlazing(textures));
    const z = name === "north-crossing" ? -110 : 0;
    build(siteFrame(batch, new THREE.Vector3(0, 0, z), 0, environment));
    if (name === "bulk-pier")
      fittingBasin(
        siteFrame(batch, new THREE.Vector3(-1130, 0, 736), -0.64, environment),
      );
    if (name === "inland-terminal")
      nightShift(batch, environment, [
        [580, 403, 1.57, 154, 4],
        [551, 250, 1.57, 255, 8],
        [579, 111, 1.57, 207, 6],
        [550, -78, 1.57, 138, 3],
        [588, -196, 1.02, 148, 4],
        [403, -244, 0, 238, 8],
        [265, -244, 0, 176, 5],
        [125, -223, 0, 140, 3],
      ]);
    if (name === "north-crossing")
      nightShift(batch, environment, [
        [-2451, -1367, 0, 359, 8],
        [-2309, -1377, 0, 296, 7],
        [-2172, -1401, 0.26, 391, 11],
        [-212, -1080, -0.23, 302, 9],
        [-367, -1047, -0.23, 358, 11],
        [-508, -1013, -0.23, 415, 13],
        [-634, -931, -0.71, 336, 9],
        [-742, -822, -0.71, 284, 7],
      ]);
    if (name === "roadstead" || name === "bulk-pier") {
      const ferry = name === "roadstead";
      const berth = ferry
        ? new THREE.Vector3(1440, NIGHT_HARBOR_SEA, 416)
        : new THREE.Vector3(-1660, NIGHT_HARBOR_SEA, 1400);
      freighter(
        siteFrame(batch, berth, ferry ? Math.PI : Math.PI / 2, environment),
        ferry,
      );
    }
    const root = new THREE.Group();
    root.name = "night-estuary-" + name;
    batch.mount(root, root.name, textures);
    scene.add(root);
  }
  const update = (time: number) => {
    main.rotation.y = 0.94 + 0.74 * Math.sin(time * 0.53);
    remote.rotation.y = 1.35 - 0.8 * Math.sin(time * 0.68);
  };
  update(0);
  return update;
}
