import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import type { SitePoint } from "./scenic-site.ts";
import { region, type Survey } from "./relief.ts";

type Delta = Survey;
type Spur = [
  x: number,
  z: number,
  height: number,
  reach: number,
  drift: number,
];
type Bank = [left: number, right: number, z: number];
const basalt = 0x485d59,
  stone = 0xafafa0,
  concrete = 0xd6ceab,
  canopy = 0x1e664f,
  jade = 0x408960,
  reed = 0x92ad50,
  petrol = 0x175663,
  glazing = 0x163b48,
  saffron = 0xf5ae34,
  enamel = 0x59bca7;

function ridge(s: Delta, spurs: Spur[]) {
  const tints = [
    0x476c4f,
    0x679845,
    0x32594c,
    0x82aa51,
    0x426953,
    canopy,
    jade,
    0x5c9b50,
    canopy,
    0x2d594d,
    0x92b750,
    0x44634b,
    0x699649,
    0x355645,
  ];
  const cross = spurs.map(([x, z, h, reach, drift]) => {
    const p = (a: number, b: number, offset = 0): SitePoint => [
      x + offset * drift,
      h * b,
      z + reach * a + drift * b,
    ];
    return [
      p(-1.05, -0.4),
      p(-0.88, 0.29),
      p(-0.65, 0.31),
      p(-0.59, 0.45),
      p(-0.43, 0.48),
      p(-0.31, 0.77, -0.18),
      p(-0.19, 0.94),
      p(0, 1, 0.19),
      p(0.16, 0.88, 0.32),
      p(0.32, 0.73, 0.24),
      p(0.46, 0.47),
      p(0.65, 0.45),
      p(0.74, 0.29),
      p(0.91, 0.26),
      p(1.09, -0.4),
    ];
  });
  for (let i = 1; i < cross.length; i++) {
    const a = cross[i - 1],
      b = cross[i];
    tints.forEach((color, j) => s.face(color, a[j], a[j + 1], b[j + 1], b[j]));
  }
  for (const end of [cross[0], cross.at(-1)!]) {
    const foot: SitePoint = [end[7][0], -40, end[7][2]];
    tints.forEach((color, j) => s.face(color, end[j], end[j + 1], foot));
  }
}

function grove(
  s: Delta,
  crowns: [x: number, z: number, y: number, r: number][],
) {
  for (const [x, z, y, r] of crowns) {
    const loft: SitePoint = [x + r * 0.13, y, z - r * 0.15];
    const rim: SitePoint[] = [
      [-1, 0],
      [-0.66, -0.6],
      [0.44, -0.75],
      [1, 0.12],
      [0.29, 0.74],
      [-0.58, 0.59],
    ].map(([u, v]) => [x + u * r, y - r * (0.39 + v * 0.16), z + v * r]);
    const toe: SitePoint = [x, 0, z];
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % rim.length];
      s.face(upland(i), a, loft, b);
      s.face(canopy, b, toe, a);
    });
  }
}
function upland(i: number) {
  return [0x428748, 0x709a45, 0x9ebb54, 0x70a854, 0x488957, 0x297558][i];
}

function impound(s: Delta, level: number, stations: Bank[]) {
  const rim = stations.map(([left, right, z]) => {
    const bank = (x: number, dir: number): SitePoint[] => [
      [x, level, z],
      [x, level + 9, z],
      [x + dir * 11, level + 9, z],
      [x + dir * 16, level - 7, z],
      [x + dir * 42, level - 22, z],
      [x + dir * 65, -30, z],
    ];
    return [bank(left, -1), bank(right, 1)];
  });
  for (let i = 1; i < rim.length; i++) {
    const [a, b] = rim[i - 1],
      [c, d] = rim[i];
    s.face(0x439aa0, a[0], c[0], d[0], b[0]);
    for (const [first, last] of [
      [a, c],
      [b, d],
    ]) {
      [basalt, concrete, stone, reed, 0x518052].forEach((color, j) =>
        s.face(color, first[j], first[j + 1], last[j + 1], last[j]),
      );
    }
  }
  for (const ends of [rim[0], rim.at(-1)!]) {
    for (const bank of ends) {
      const [x, , z] = bank[0];
      const toe: SitePoint = [x, -30, z];
      for (let j = 1; j < bank.length - 1; j++)
        s.face(basalt, bank[j], bank[j + 1], toe);
    }
  }
  for (const [x1, x2, z] of [stations[0], stations.at(-1)!]) {
    s.box(
      basalt,
      [(x1 + x2) / 2, (level - 24) / 2, z],
      [x2 - x1 + 23, level + 36, 11],
    );
    s.box(concrete, [(x1 + x2) / 2, level + 7, z], [x2 - x1 + 25, 4, 14]);
  }
}

function powerHouse(
  s: Delta,
  x: number,
  z: number,
  deck: number,
  span: number,
) {
  s.box(stone, [x, (deck - 20) / 2, z], [span, deck + 20, 63]);
  s.box(petrol, [x, deck + 10, z], [span + 2, 29, 60]);
  s.box(glazing, [x, deck + 16, z], [span + 6, 10, 64]);
  s.box(concrete, [x, deck + 27, z], [span + 17, 6, 79]);
  for (const side of [-1, 1]) {
    const edge = x + side * (span / 2 - 9);
    s.box(basalt, [edge, deck + 11, z], [15, 63, 75]);
    s.box(saffron, [edge, deck + 39, z], [18, 10, 77]);
  }
  s.box(enamel, [x, deck + 42, z], [span - 31, 13, 31]);
  s.box(glazing, [x, deck + 48, z], [span - 30, 6, 34]);
  s.box(concrete, [x, deck + 53, z], [span - 24, 5, 45]);
}

function highBasin(s: Delta) {
  ridge(s, [
    [-336, -105, 116, 112, 0],
    [-244, -99, 185, 196, 48],
    [-123, -135, 214, 278, 70],
    [-18, -197, 163, 265, 14],
    [63, -284, 223, 297, -16],
    [138, -342, 309, 296, -46],
    [227, -411, 268, 283, -32],
    [327, -491, 207, 236, -49],
    [445, -595, 185, 118, -19],
    [544, -647, 137, 84, -11],
  ]);
  ridge(s, [
    [762, -530, 112, 117, -2],
    [847, -466, 184, 199, -13],
    [923, -352, 251, 249, 42],
    [1006, -243, 302, 293, 26],
    [1058, -173, 272, 356, 65],
    [1104, -51, 201, 321, 58],
    [1124, 118, 236, 283, 15],
    [1159, 265, 168, 184, 7],
  ]);
  grove(s, [
    [-241, -77, 212, 59],
    [-167, -54, 243, 76],
    [-72, -110, 192, 64],
    [32, -142, 203, 68],
    [114, -290, 288, 69],
    [171, -327, 319, 52],
    [949, -287, 272, 67],
    [1017, -198, 328, 66],
    [1084, -65, 260, 62],
    [1097, 46, 242, 56],
    [1061, 107, 225, 62],
  ]);
  impound(s, 178, [
    [529, 698, -617],
    [446, 769, -520],
    [397, 802, -413],
    [385, 759, -258],
    [451, 773, -147],
    [468, 811, -47],
    [533, 772, 59],
    [571, 735, 122],
  ]);
  impound(s, 109, [
    [546, 758, 242],
    [546, 758, 339],
    [514, 685, 426],
    [495, 607, 526],
  ]);
  for (const x of [571, 653, 735]) {
    s.box(stone, [x, 91, 151], [20, 216, 76]);
    s.box(petrol, [x, 206, 149], [23, 28, 69]);
    s.box(saffron, [x, 222, 149], [28, 8, 79]);
    s.beam(concrete, [x, 171, 169], [x, 109, 264], 12, 29);
  }
  for (const x of [612, 694]) {
    s.box(basalt, [x, 97, 163], [66, 164, 72]);
    s.box(enamel, [x, 160, 197], [60, 38, 10]);
    s.beam(0x6bb7b4, [x, 164, 199], [x, 110, 267], 64, 9);
    s.box(0xd0e2d4, [x, 113, 271], [63, 6, 19]);
  }
  s.box(glazing, [653, 216, 151], [218, 13, 39]);
  s.box(concrete, [653, 225, 151], [224, 5, 45]);
  s.box(saffron, [664, 234, 151], [86, 14, 30]);
  powerHouse(s, 549, 538, 119, 145);
  impound(s, 119, [
    [206, 324, -67],
    [146, 292, 41],
    [70, 206, 120],
    [31, 149, 188],
  ]);
  powerHouse(s, 90, 201, 130, 144);
  s.box(basalt, [430, 90, -161], [53, 194, 163]);
  s.box(enamel, [430, 195, -161], [60, 20, 169]);
  s.box(concrete, [430, 208, -161], [69, 6, 177]);
  for (const offset of [-28, 0, 28]) {
    s.beam(petrol, [427, 175, -161 + offset], [269, 119, -52 + offset], 21);
    s.beam(stone, [367, 154, -120 + offset], [351, 148, -109 + offset], 25);
  }
  s.box(stone, [263, 65, -61], [136, 134, 26]);
  s.box(saffron, [263, 135, -61], [142, 7, 30]);
}

function karst(s: Delta, x: number, z: number, height: number, radius: number) {
  const rim = [
    [-1, -0.15],
    [-0.62, -0.74],
    [0.12, -0.9],
    [0.75, -0.55],
    [1, 0.1],
    [0.47, 0.65],
    [-0.56, 0.69],
  ].map(([dx, dz], i) => {
    const point = (r: number, h: number): SitePoint => [
      x + dx * radius * r,
      h * height,
      z + dz * radius * r,
    ];
    const lip = 0.86 + dx * 0.04 + (i % 3) * 0.035;
    return [
      point(1.43, 0),
      point(0.84, 0.42 + dz * 0.12),
      point(0.67, lip - 0.09),
      point(0.7, lip),
      point(0.48, lip + 0.06),
    ];
  });
  const crown: SitePoint = [x, height, z];
  rim.forEach((a, i) => {
    const b = rim[(i + 1) % rim.length];
    [canopy, i % 2 ? 0x84a498 : 0xa2b4a1, 0x41784b, 0x72a846].forEach(
      (color, j) => s.face(color, a[j], b[j], b[j + 1], a[j + 1]),
    );
    s.face(upland(i % 6), a[4], b[4], crown);
  });
  grove(s, [
    [x + radius * 0.28, z, height + radius * 0.19, radius * 0.51],
    [
      x - radius * 0.23,
      z - radius * 0.11,
      height + radius * 0.05,
      radius * 0.42,
    ],
    [x + radius * 0.41, z - radius * 0.52, height * 0.8, radius * 0.46],
  ]);
}

function southPolders(s: Delta) {
  karst(s, 679, 1460, 149, 39);
  karst(s, 651, 1575, 194, 34);
  karst(s, 1104, 1316, 219, 71);
  karst(s, 1196, 1341, 287, 107);
  karst(s, 1285, 1352, 249, 86);
  karst(s, 1372, 1273, 188, 80);
  ridge(s, [
    [-789, 1178, 66, 103, 7],
    [-665, 1191, 117, 311, 49],
    [-545, 1138, 164, 363, 40],
    [-453, 1123, 194, 333, -72],
    [-361, 1198, 164, 403, -59],
    [-210, 1298, 123, 448, -27],
    [-83, 1316, 153, 372, -69],
    [28, 1351, 131, 288, -54],
    [139, 1374, 92, 193, 10],
    [212, 1469, 71, 134, 0],
  ]);
  grove(s, [
    [-587, 1036, 158, 66],
    [-514, 1043, 183, 63],
    [-436, 1096, 211, 79],
    [-353, 1088, 183, 70],
    [-293, 1002, 151, 57],
    [-177, 1131, 114, 80],
    [-114, 1177, 156, 61],
    [-73, 1224, 172, 46],
  ]);
  impound(s, 79, [
    [386, 714, 1329],
    [304, 631, 1457],
    [249, 608, 1582],
    [218, 559, 1752],
  ]);
  impound(s, 79, [
    [807, 996, 1331],
    [732, 1075, 1457],
    [704, 1153, 1582],
    [648, 1191, 1752],
  ]);
  powerHouse(s, 764, 1340, 94, 153);
  for (const x of [711, 761, 811])
    s.beam(petrol, [x, 118, 1344], [x - 353, 57, 1238], 14);
  s.box(basalt, [408, 29, 1238], [147, 76, 45]);
  s.box(concrete, [408, 70, 1238], [159, 9, 47]);
  s.box(enamel, [408, 80, 1238], [106, 13, 34]);
  for (const [x, z] of [
    [328, 1519],
    [460, 1504],
    [896, 1563],
    [1001, 1663],
  ]) {
    s.box(0x608952, [x, 83, z], [32, 11, 101], -0.31);
    s.box(0xacc666, [x, 89, z], [24, 3, 101], -0.31);
  }
  ridge(s, [
    [1155, 1532, 98, 137, 0],
    [1261, 1508, 149, 215, 22],
    [1401, 1476, 298, 362, 37],
    [1544, 1416, 227, 340, 12],
    [1629, 1358, 201, 314, -37],
    [1736, 1263, 162, 315, -52],
    [1819, 1155, 118, 233, -25],
  ]);
}

function tideBarrier(s: Delta) {
  karst(s, 1532, -727, 261, 70);
  karst(s, 1621, -751, 318, 95);
  karst(s, 1705, -822, 224, 85);
  ridge(s, [
    [1756, -681, 82, 178, 11],
    [1853, -659, 127, 326, 50],
    [1964, -731, 209, 364, 33],
    [2104, -875, 238, 334, 57],
    [2183, -932, 142, 223, -8],
    [2284, -969, 47, 105, -3],
  ]);
  ridge(s, [
    [1946, 578, 101, 178, 17],
    [2022, 485, 214, 261, 27],
    [2129, 415, 349, 433, 82],
    [2211, 290, 396, 462, -9],
    [2286, 162, 312, 548, -44],
    [2420, 103, 284, 685, 21],
    [2552, -15, 87, 768, 14],
  ]);
  impound(s, 121, [
    [1871, 2029, -479],
    [1846, 2158, -208],
    [1830, 2180, 118],
    [1826, 2125, 517],
    [1807, 2013, 707],
    [1761, 1932, 937],
  ]);
  powerHouse(s, 1846, 940, 131, 192);
  for (const z of [-183, 142, 467]) {
    s.box(stone, [1897, 72, z], [47, 209, 38]);
    s.box(petrol, [1897, 188, z], [64, 34, 42]);
    s.box(saffron, [1897, 205, z], [68, 9, 49]);
    s.beam(concrete, [1897, 182, z], [1879, 136, z + 76], 10);
    s.beam(concrete, [1897, 182, z], [1879, 136, z - 76], 10);
  }
  s.beam(stone, [1897, 202, -183], [1897, 202, 467], 18, 12);
  for (const z of [-20, 301]) {
    s.box(petrol, [1897, 191, z], [50, 97, 46]);
    s.box(saffron, [1897, 241, z], [57, 8, 55]);
    s.drum(glazing, [1897, 265, z], 22, 19, 41, 8);
    s.drum(concrete, [1897, 288, z], 27, 26, 9, 8);
  }
  s.box(petrol, [1877, 140, 142], [26, 13, 814]);
  s.box(concrete, [1877, 148, 142], [32, 4, 820]);
  for (const z of [-255, 539]) s.box(basalt, [1877, 55, z], [36, 174, 25]);
  s.beam(stone, [1877, 141, 539], [1846, 140, 922], 16, 10);
}

function westernCatchment(s: Delta) {
  ridge(s, [
    [-1828, -240, 141, 467, 52],
    [-1741, -247, 215, 602, -39],
    [-1666, -154, 285, 706, 118],
    [-1584, 3, 242, 583, 162],
    [-1495, 180, 203, 534, 96],
    [-1433, 380, 165, 457, 67],
    [-1362, 525, 109, 363, 36],
    [-1269, 639, 76, 208, 0],
  ]);
  ridge(s, [
    [-1676, -933, 95, 183, 17],
    [-1490, -955, 166, 224, 55],
    [-1294, -907, 132, 203, 16],
    [-1169, -971, 205, 256, 26],
    [-1092, -1073, 261, 321, -42],
    [-959, -1162, 187, 426, 35],
    [-802, -1167, 167, 313, 78],
    [-684, -1210, 132, 298, 58],
    [-560, -1373, 113, 247, 38],
    [-391, -1482, 98, 211, 15],
  ]);
  grove(s, [
    [-1566, -425, 196, 87],
    [-1518, -335, 165, 76],
    [-1565, -209, 194, 92],
    [-1536, -53, 228, 121],
    [-1499, 82, 209, 94],
    [-1468, 170, 219, 79],
    [-1451, 242, 193, 74],
    [-1410, 323, 156, 81],
    [-1339, 477, 113, 64],
    [-1163, -870, 196, 88],
    [-1033, -924, 201, 79],
    [-943, -983, 179, 93],
    [-847, -1007, 176, 77],
    [-753, -1026, 181, 64],
    [-673, -1066, 150, 71],
  ]);
  impound(s, 93, [
    [-1340, -1262, -461],
    [-1402, -1324, -298],
    [-1433, -1329, -62],
    [-1409, -1326, 164],
    [-1359, -1246, 337],
  ]);
  powerHouse(s, -1304, 343, 100, 132);
  for (const x of [-1325, -1285])
    s.beam(enamel, [x, 124, 354], [x + 182, 53, 530], 16);
  s.box(stone, [-1123, 18, 530], [47, 73, 125]);
  s.box(petrol, [-1123, 62, 530], [52, 17, 133]);
  s.box(saffron, [-1123, 73, 530], [56, 6, 142]);
}

export function buildMonsoonWatershed(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const district = (name: string, draw: (s: Survey) => void) => {
    const area = region(scene, "monsoon-" + name, textures, environment);
    draw(area.local(0, 0));
    area.finish();
  };
  district("cascade", highBasin);
  district("reed-beds", southPolders);
  district("catchment", westernCatchment);
  district("tide-barrier", tideBarrier);
  district("cloud-forest", (s) => {
    ridge(s, [
      [-353, -1656, 107, 122, 16],
      [-247, -1619, 164, 183, -12],
      [-91, -1626, 218, 156, 23],
      [69, -1653, 177, 177, 42],
      [179, -1646, 129, 173, 29],
      [324, -1635, 115, 164, -15],
      [544, -1668, 159, 153, 46],
      [744, -1667, 223, 146, 38],
      [891, -1678, 276, 145, 22],
      [1004, -1649, 237, 182, 32],
      [1146, -1629, 167, 196, 56],
      [1304, -1556, 135, 238, 53],
      [1448, -1417, 206, 291, 56],
      [1541, -1338, 225, 283, -71],
      [1716, -1302, 155, 368, -47],
      [1823, -1204, 109, 341, -38],
    ]);
    grove(s, [
      [55, -1496, 171, 78],
      [139, -1515, 158, 66],
      [247, -1517, 107, 68],
      [1326, -1366, 138, 79],
      [1414, -1341, 185, 84],
      [1455, -1239, 192, 65],
      [1540, -1175, 158, 69],
      [1608, -1129, 146, 74],
    ]);
  });
}
