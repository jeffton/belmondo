import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { buildPromenade, oceanClub } from "./palm-promenade.ts";
import type { SitePoint } from "./scenic-site.ts";
import { region, type Survey } from "./relief.ts";

type Coast = Survey;
type Section = [
  x: number,
  z: number,
  halfSpan: number,
  summit: number,
  rake: number,
];
const cream = 0xffe6ba,
  shell = 0xe7be91,
  coral = 0xe8684c,
  mint = 0x7dcaba,
  lagoon = 0x328c92,
  windows = 0x265969;

function limestone(s: Coast, sections: Section[]) {
  const strata = [
    0x898772, 0xd1b483, 0x9a795d, 0xe6cc9a, 0x40735a, 0x72954c, 0x98b25c,
    0x4b8055, 0xffe6b3, 0x806454, 0xdcbc8e, 0x927057, 0xc0ad86, 0x767a68,
  ];
  const slices = sections.map(([x, z, r, h, lean]) => {
    const p = (span: number, level: number, drift: number): SitePoint => [
      x + drift * lean * 0.28,
      -16 + (h + 16) * level,
      z + span * r + drift * lean,
    ];
    return [
      p(-1.12, -0.36, 0),
      p(-1, 0.12, 0),
      p(-0.74, 0.37, 0.02),
      p(-0.64, 0.4, 0.04),
      p(-0.57, 0.81, 0.56),
      p(-0.39, 0.89, 0.82),
      p(-0.13, 1, 1),
      p(0.27, 0.96, 0.84),
      p(0.52, 0.836, 0.66),
      p(0.51, 0.788, 0.55),
      p(0.39, 0.757, 0.48),
      p(0.52, 0.49, 0.19),
      p(0.73, 0.46, 0.12),
      p(0.85, 0.17, 0.02),
      p(1.05, -0.36, 0),
    ];
  });
  for (let i = 1; i < slices.length; i++) {
    const a = slices[i - 1],
      b = slices[i];
    strata.forEach((color, j) => s.face(color, a[j], a[j + 1], b[j + 1], b[j]));
  }
  for (const end of [slices[0], slices.at(-1)!]) {
    const toe: SitePoint = [end[6][0], -32, end[6][2]];
    strata.forEach((color, j) => s.face(color, end[j], end[j + 1], toe));
  }
}

function seaGate(s: Coast) {
  limestone(s, [
    [-532, -61, 58, 88, 0],
    [-449, -40, 136, 236, 51],
    [-399, -14, 152, 447, 34],
    [-327, 4, 197, 515, 20],
    [-264, 15, 173, 593, 3],
    [-189, 23, 150, 528, -40],
    [-141, 22, 107, 401, -40],
    [-113, 12, 51, 147, 12],
  ]);
  limestone(s, [
    [116, -6, 62, 241, -19],
    [162, -11, 126, 436, 28],
    [206, -15, 143, 478, 6],
    [292, -51, 182, 414, 6],
    [347, -118, 166, 272, -80],
    [409, -139, 131, 344, -28],
    [464, -189, 122, 378, -19],
    [526, -226, 42, 69, -25],
  ]);
  const vault = [
    [-222, 113, 475, 6, 98],
    [-140, 281, 501, -4, 80],
    [-82, 357, 446, 11, 81],
    [-48, 384, 459, 8, 77],
    [60, 368, 433, 18, 59],
    [122, 326, 470, 0, 80],
    [151, 261, 434, -6, 90],
    [201, 111, 394, -12, 94],
  ].map(([x, low, top, z, w]): SitePoint[] => [
    [x, low, z - w],
    [x, top - 16, z - w - 5],
    [x, top, z - w * 0.68],
    [x, top - 6, z + w * 0.55],
    [x, top - 20, z + w * 1.21],
    [x, top - 34, z + w * 1.29],
    [x, top - 41, z + w * 0.99],
    [x, low + 9, z + w * 1.03],
    [x, low, z + w * 0.82],
  ]);
  for (let i = 1; i < vault.length; i++) {
    const a = vault[i - 1],
      b = vault[i];
    [
      0xddbf95, 0x56834a, 0x87a852, 0x79934d, 0xffe9aa, 0x6a453d, 0xd7b581,
      0x928067, 0x5c504a,
    ].forEach((tint, j) => {
      const next = (j + 1) % a.length;
      s.face(tint, a[j], a[next], b[next], b[j]);
    });
  }
  limestone(s, [
    [-591, 193, 26, 33, 5],
    [-512, 217, 94, 187, 11],
    [-436, 204, 108, 259, 35],
    [-391, 210, 89, 217, 61],
    [-346, 218, 48, 123, 4],
    [-266, 246, 16, 19, 0],
  ]);
}

type Parcel = [
  x: number,
  z: number,
  eave: number,
  width: number,
  depth: number,
  wall: number,
  tile: number,
];
function quarter(s: Coast, parcels: Parcel[]) {
  for (const [x, z, y, w, d, wall, roof] of parcels) {
    const base = y - 34;
    s.box(0xb69d79, [x, (base - 34) / 2, z], [w + 12, base + 34, d + 10]);
    s.box(cream, [x, base, z], [w + 13, 4, d + 11]);
    s.box(wall, [x, y - 17, z], [w, 34, d]);
    s.box(windows, [x, y - 9, z], [w + 1.6, 10, d + 1.6]);
    s.box(cream, [x, y - 3, z], [w + 6, 3, d + 6]);
    const hip = 8 + Math.min(w, d) * 0.11;
    for (const dir of [-1, 1]) {
      const v: SitePoint = [x + dir * w * 0.26, y + hip, z];
      const a: SitePoint = [x + dir * (w / 2 + 3), y, z + dir * (d / 2 + 3)];
      const b: SitePoint = [a[0], y, 2 * z - a[2]];
      s.face(roof, a, b, v);
      s.face(roof, a, v, [2 * x - v[0], v[1], z], [2 * x - a[0], y, a[2]]);
    }
  }
}

function hillTown(s: Coast) {
  limestone(s, [
    [-1950, -381, 57, 142, -6],
    [-1835, -384, 224, 220, -25],
    [-1710, -370, 305, 290, -95],
    [-1570, -302, 358, 253, -63],
    [-1370, -236, 370, 328, -72],
    [-1240, -197, 397, 262, -76],
    [-1100, -141, 316, 181, -45],
    [-850, -73, 271, 158, -35],
    [-656, 6, 221, 128, 26],
    [-528, 106, 82, 96, 0],
  ]);
  quarter(s, [
    [-1812, -102, 173, 71, 57, cream, lagoon],
    [-1711, -122, 197, 91, 58, mint, coral],
    [-1601, -82, 224, 91, 74, cream, coral],
    [-1581, 11, 166, 111, 63, shell, lagoon],
    [-1455, 39, 191, 102, 77, mint, coral],
    [-1330, 54, 213, 122, 70, cream, coral],
    [-1228, 93, 185, 54, 66, coral, shell],
    [-1126, 125, 164, 103, 63, cream, lagoon],
    [-925, 122, 153, 112, 67, mint, coral],
    [-805, 154, 144, 82, 59, shell, coral],
    [-710, 206, 131, 72, 48, cream, lagoon],
    [-613, 239, 124, 80, 62, coral, cream],
    [-1658, -617, 221, 115, 74, cream, coral],
    [-1539, -573, 198, 92, 60, coral, shell],
    [-1421, -550, 187, 115, 69, mint, coral],
    [-1291, -495, 203, 113, 67, cream, lagoon],
    [-1152, -445, 165, 109, 66, shell, coral],
    [-1012, -389, 151, 134, 74, cream, coral],
  ]);
  s.box(shell, [-1421, 184, -233], [105, 332, 125]);
  s.box(cream, [-1421, 351, -233], [116, 6, 136]);
  s.box(cream, [-1437, 385, -239], [43, 65, 47]);
  s.box(lagoon, [-1437, 417, -239], [54, 8, 56]);
  for (const dx of [-16, 16])
    for (const dz of [-16, 16])
      s.box(cream, [-1437 + dx, 440, -239 + dz], [9, 39, 9]);
  s.drum(coral, [-1437, 445, -239], 10, 10, 21, 8);
  s.box(cream, [-1437, 461, -239], [50, 6, 50]);
  s.drum(lagoon, [-1437, 469, -239], 25, 20, 11, 10);
  s.drum(mint, [-1437, 485, -239], 20, 3, 21, 10);
  s.box(cream, [-1392, 365, -211], [42, 29, 76]);
  s.drum(coral, [-1392, 390, -211], 24, 9, 24, 8);
}

function regattaBay(s: Coast) {
  limestone(s, [
    [-1320, 1944, 43, 29, 0],
    [-1234, 1931, 163, 90, 48],
    [-1127, 1986, 159, 177, 49],
    [-1049, 2012, 191, 312, 28],
    [-948, 1996, 230, 346, 48],
    [-856, 1998, 174, 130, 38],
    [-726, 1941, 159, 109, 22],
    [-573, 1964, 41, 26, 0],
  ]);
  limestone(s, [
    [-620, 2060, 19, 29, 0],
    [-497, 2034, 111, 152, 12],
    [-412, 2004, 147, 343, 29],
    [-348, 2018, 132, 398, 13],
    [-278, 2018, 53, 59, 12],
    [-213, 2044, 18, 24, 0],
  ]);
  quarter(s, [
    [-1144, 1837, 82, 91, 42, mint, coral],
    [-1034, 1842, 128, 95, 49, cream, coral],
    [-912, 1810, 110, 110, 56, shell, lagoon],
    [-823, 1825, 75, 47, 51, cream, coral],
    [-739, 1809, 57, 92, 44, coral, shell],
    [-627, 1853, 42, 99, 47, cream, lagoon],
  ]);
  s.box(0x958570, [-778, -9, 1766], [374, 30, 27]);
  s.box(cream, [-778, 7, 1766], [377, 3, 29]);
  s.box(shell, [-597, -10, 1820], [18, 33, 112]);
  s.box(0x6a8880, [-910, -12, 1724], [18, 25, 61]);
}

function windwardKeys(s: Coast) {
  limestone(s, [
    [-2914, 2011, 21, 51, 10],
    [-2826, 1982, 134, 208, -3],
    [-2710, 2047, 206, 284, -51],
    [-2612, 2064, 190, 426, -62],
    [-2500, 2115, 216, 508, -17],
    [-2435, 2106, 192, 472, 24],
    [-2311, 2160, 145, 299, 33],
    [-2075, 2110, 87, 181, 16],
    [-1970, 2078, 24, 43, 7],
  ]);
  limestone(s, [
    [-2146, 2297, 43, 117, 0],
    [-1884, 2260, 146, 343, 64],
    [-1796, 2242, 175, 377, 19],
    [-1735, 2223, 184, 551, 23],
    [-1634, 2156, 202, 491, 44],
    [-1587, 2130, 192, 354, 96],
    [-1504, 2125, 143, 387, 68],
    [-1402, 2110, 80, 207, 15],
    [-1348, 2123, 31, 48, 0],
  ]);
  quarter(s, [
    [-2682, 1954, 281, 103, 55, shell, coral],
    [-2569, 1951, 327, 89, 49, cream, lagoon],
    [-2458, 1975, 401, 116, 71, cream, coral],
    [-2351, 2020, 326, 77, 57, mint, coral],
    [-2247, 2059, 236, 114, 51, shell, lagoon],
  ]);
}

// Stepped terrazzo wings, blue-green curtain wall and sun fins at the crown.
function strandHotel(
  s: Coast,
  x: number,
  z: number,
  h: number,
  w: number,
  accent: number,
) {
  const d = w * 0.71;
  s.box(0x9d846d, [x, 17, z], [w + 23, 102, d + 18]);
  s.box(cream, [x, 68, z], [w + 27, 8, d + 22]);
  const top = h - 39;
  s.box(windows, [x, (top + 66) / 2, z], [w, top - 66, d]);
  for (const side of [-1, 1]) {
    const wing = top - w * (side < 0 ? 0.23 : 0.61);
    const cx = x + w * 0.42 * side;
    s.box(cream, [cx, (wing + 62) / 2, z], [w * 0.28, wing - 62, d + 11]);
    s.box(accent, [cx, wing - 16, z], [w * 0.3, 11, d + 13]);
    s.box(
      windows,
      [cx + side * w * 0.14, (wing + 50) / 2, z],
      [4, wing - 99, d * 0.6],
    );
  }
  for (let y = top - 13; y > 81; y -= 38)
    s.box(mint, [x, y, z], [w * 1.17, 7, d + 3]);
  s.box(cream, [x, top, z], [w + 6, 10, d + 9]);
  s.box(accent, [x, top + 14, z], [w * 0.75, 19, d * 0.8]);
  s.box(cream, [x, top + 28, z], [w * 0.5, 12, d * 0.76]);
  s.box(shell, [x, h - 33, z], [w * 0.19, 74, d + 12]);
}

function sunsetCauseway(s: Coast) {
  limestone(s, [
    [-1070, 123, 40, 58, 12],
    [-951, 122, 151, 226, -45],
    [-876, 87, 189, 334, -36],
    [-789, 68, 205, 381, -28],
    [-731, 55, 195, 322, 24],
    [-619, 16, 134, 176, 38],
    [-497, 2, 47, 63, 14],
  ]);
  limestone(s, [
    [496, -38, 37, 48, 0],
    [621, -22, 134, 178, 38],
    [811, 3, 179, 161, 22],
    [921, -67, 225, 279, -39],
    [1014, -66, 208, 183, 12],
    [1139, -43, 44, 69, 0],
  ]);
  s.box(windows, [0, 151, 0], [1290, 25, 54]);
  s.box(cream, [0, 166, 0], [1291, 9, 63]);
  for (const x of [-476, 0, 476]) {
    const span = x === 0 ? 240 : 236;
    for (const z of [-29, 29]) {
      const pin = (t: number): SitePoint => {
        const rise = x === 0 ? t * t : ((1 - Math.sign(x) * t) / 2) ** 2;
        return [x + t * span, 176 + 212 * rise, z];
      };
      for (let j = 0; j < 12; j++) {
        const point = pin(j / 6 - 1);
        s.beam(coral, point, pin((j + 1) / 6 - 1), 7);
        if (j > 0) s.beam(shell, [point[0], 162, z], point, 4);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 240;
    s.box(0x958570, [x, 19, 0], [71, 96, 124]);
    s.box(cream, [x, 69, 0], [77, 12, 126]);
    for (const z of [-35, 35]) {
      s.box(shell, [x, 232, z], [44, 335, 29]);
      s.box(coral, [x, 258, z], [19, 337, 32]);
      s.box(cream, [x, 418, z], [36, 19, 30]);
      s.box(cream, [x, 437, z], [19, 27, 19]);
    }
    for (const y of [125, 335, 381]) s.box(cream, [x, y, 0], [42, 18, 75]);
    for (const dx of [143, 255])
      s.box(shell, [x + dx * side, 57, 0], [21, 176, 49]);
  }
  strandHotel(s, 735, 88, 319, 126, coral);
  strandHotel(s, 861, 104, 436, 86, lagoon);
  strandHotel(s, 998, 120, 238, 122, coral);
  quarter(s, [
    [-802, 216, 197, 122, 73, mint, coral],
    [-681, 188, 153, 95, 89, cream, lagoon],
    [641, 151, 110, 79, 71, shell, coral],
    [736, 196, 141, 96, 74, cream, lagoon],
    [874, 222, 108, 148, 77, shell, coral],
    [1032, 217, 131, 111, 58, cream, coral],
  ]);
}

function northGardens(s: Coast) {
  limestone(s, [
    [-869, 224, 83, 147, -21],
    [-774, 262, 155, 204, -31],
    [-678, 291, 133, 271, -26],
    [-578, 281, 128, 245, 21],
    [-472, 331, 184, 179, 24],
    [-349, 418, 126, 224, 9],
    [-261, 470, 99, 149, 11],
    [-186, 459, 57, 86, 7],
  ]);
  quarter(s, [
    [-746, 408, 193, 78, 62, shell, coral],
    [-644, 411, 222, 108, 71, cream, lagoon],
    [-541, 425, 191, 79, 83, mint, coral],
    [-432, 488, 164, 103, 63, cream, coral],
    [-444, 157, 187, 86, 58, shell, lagoon],
    [-351, 251, 181, 64, 69, cream, coral],
    [-296, 339, 194, 81, 69, mint, coral],
  ]);
  const x = -576,
    z = 285;
  s.drum(cream, [x, 163, z], 95, 83, 224, 12);
  s.drum(windows, [x, 290, z], 80, 74, 30, 12);
  s.drum(coral, [x, 305, z], 85, 83, 8, 12);
  for (const side of [-1, 1]) {
    const dx = x + side * 64;
    s.drum(shell, [dx, 221, z], 43, 38, 116);
    s.drum(lagoon, [dx, 293, z], 39, 30, 32);
    s.drum(mint, [dx, 317, z], 30, 7, 17);
  }
  s.drum(lagoon, [x, 330, z], 72, 63, 43, 12);
  s.drum(mint, [x, 366, z], 63, 38, 29, 12);
  s.drum(cream, [x, 387, z], 38, 13, 14, 12);
  s.drum(coral, [x, 402, z], 9, 4, 19);
}

export function buildPalmArchipelago(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const district = (name: string, draw: (s: Survey) => void) => {
    const area = region(scene, "palm-" + name, textures, environment);
    draw(area.local(0, 0));
    area.finish();
  };
  const enamel = { ...textures, concrete: textures.paint };
  const promenade = region(scene, "palm-lido", enamel, environment);
  limestone(promenade.local(0, 0), [
    [-570, 1708, 46, 61, 0],
    [-477, 1696, 91, 154, -9],
    [-402, 1680, 114, 234, 3],
    [-314, 1681, 108, 222, 2],
    [-236, 1677, 95, 162, 20],
    [-163, 1639, 36, 37, 8],
  ]);
  const animate = buildPromenade(scene, promenade, enamel, environment);
  promenade.finish();
  const westernPassage = region(
    scene,
    "palm-needle-gate",
    textures,
    environment,
  );
  seaGate(westernPassage.local(-3250, 971, 1.19));
  westernPassage.finish();
  district("windward-keys", windwardKeys);
  const crossing = region(scene, "palm-sunset-causeway", textures, environment);
  sunsetCauseway(crossing.local(-1442, -2110, 0.06));
  crossing.finish();
  district("north-gardens", northGardens);
  const hill = region(scene, "palm-bell-hill", textures, environment);
  hillTown(hill.local(0, 0));
  oceanClub(hill.local(-1460, 434, 2.77), 122, 8, coral);
  oceanClub(hill.local(-1304, 402, 2.67), 122, 4, mint);
  quarter(hill.local(0, 0), [
    [-1601, 443, 164, 92, 59, mint, coral],
    [-1538, 337, 167, 119, 63, shell, lagoon],
    [-1396, 318, 164, 95, 52, cream, coral],
    [-1254, 292, 175, 123, 68, mint, coral],
    [-1174, 422, 161, 91, 52, cream, lagoon],
  ]);
  hill.finish();
  const gardenResort = region(
    scene,
    "palm-winter-gardens",
    enamel,
    environment,
  );
  quarter(gardenResort.local(0, 0), [
    [-1810, -968, 133, 81, 73, cream, coral],
    [-1768, -1112, 111, 85, 87, shell, lagoon],
    [-1500, -1067, 102, 124, 75, cream, coral],
    [-1584, -1204, 99, 69, 55, mint, coral],
  ]);
  const gardens = gardenResort.local(-1651, -1091, -1.34);
  const roof = oceanClub(gardens, 78, 9, mint);
  gardens.beam(cream, [-19, roof, 14], [-19, roof + 91, 14], 3);
  gardens.face(
    coral,
    [-19, roof + 91, 14],
    [28, roof + 79, 14],
    [-19, roof + 72, 14],
  );
  const sunroom = gardenResort.local(-1636, -940, -1.57);
  const gardenDeck = sunroom.footing(0, 0, 133, 126, shell, 100);
  sunroom.drum(cream, [0, gardenDeck + 31, 0], 64, 56, 62, 12);
  sunroom.drum(windows, [0, gardenDeck + 80, 0], 56, 62, 36, 12);
  sunroom.drum(coral, [0, gardenDeck + 102, 0], 69, 70, 10, 12);
  sunroom.drum(lagoon, [0, gardenDeck + 123, 0], 62, 44, 34, 12);
  sunroom.drum(mint, [0, gardenDeck + 145, 0], 44, 4, 11, 12);
  gardenResort.finish();
  district("old-port", (s) => {
    limestone(s, [
      [-1619, 1488, 70, 61, 6],
      [-1530, 1440, 182, 224, 29],
      [-1444, 1400, 178, 312, -16],
      [-1388, 1380, 207, 321, 27],
      [-1338, 1380, 221, 242, -3],
      [-1288, 1401, 200, 201, 8],
      [-1240, 1438, 123, 108, 6],
      [-1190, 1480, 35, 51, -5],
    ]);
    quarter(s, [
      [-1483, 1253, 198, 102, 62, mint, coral],
      [-1381, 1257, 217, 83, 53, cream, lagoon],
      [-1283, 1304, 165, 91, 61, cream, coral],
      [-1349, 1581, 181, 91, 74, shell, lagoon],
      [-1247, 1545, 147, 109, 61, cream, coral],
      [-1202, 1459, 153, 74, 81, mint, coral],
    ]);
  });
  district("airport-heights", (s) => {
    limestone(s, [
      [-1120, -764, 78, 71, -9],
      [-944, -772, 204, 139, 21],
      [-760, -763, 174, 178, 24],
      [-648, -790, 191, 131, 43],
      [-502, -746, 202, 180, 34],
      [-423, -728, 140, 124, 11],
      [-320, -686, 69, 84, -5],
    ]);
    quarter(s, [
      [-992, -914, 138, 108, 67, cream, coral],
      [-890, -917, 149, 77, 66, shell, lagoon],
      [-787, -899, 169, 99, 69, cream, coral],
      [-680, -893, 144, 89, 49, mint, coral],
      [-563, -887, 151, 117, 59, shell, lagoon],
      [-470, -853, 118, 61, 57, cream, coral],
      [-395, -811, 96, 65, 53, mint, shell],
    ]);
  });
  const regatta = region(scene, "palm-regatta-bay", enamel, environment);
  regattaBay(regatta.local(0, 0));
  oceanClub(regatta.local(-1027, 1920, 1.8), 277, 5, coral);
  regatta.finish();
  district("outer-cape", (s) => {
    limestone(s, [
      [-3390, -481, 60, 58, 0],
      [-3315, -485, 182, 163, -6],
      [-3174, -513, 196, 274, -47],
      [-3060, -613, 243, 302, -52],
      [-2997, -721, 184, 383, -33],
      [-2919, -824, 188, 298, -16],
      [-2856, -881, 149, 208, 13],
      [-2750, -967, 64, 73, 4],
    ]);
    limestone(s, [
      [-2674, -1371, 32, 55, 0],
      [-2560, -1410, 120, 128, 52],
      [-2488, -1426, 189, 173, -9],
      [-2426, -1472, 137, 261, -23],
      [-2330, -1536, 69, 106, -19],
      [-2240, -1581, 25, 35, 0],
    ]);
  });
  const marina = region(scene, "palm-marina-club", enamel, environment);
  oceanClub(marina.local(173, -931, 1.13), 38, 8, coral);
  oceanClub(marina.local(196, -765, 1.47), 38, 5, mint);
  const link = marina.local(0, 0);
  for (const [material, y, h, w] of [
    [cream, 126, 5, 39],
    [windows, 136, 16, 30],
    [coral, 145, 5, 45],
  ])
    link.beam(material, [173, y, -906], [196, y, -791], w, h);
  quarter(link, [
    [198, -1078, 84, 86, 75, mint, coral],
    [288, -1034, 73, 62, 81, cream, coral],
    [299, -884, 102, 68, 124, cream, lagoon],
    [312, -744, 69, 74, 92, shell, coral],
  ]);
  marina.finish();
  district("ocean-drive", (s) => {
    limestone(s, [
      [287, -1520, 92, 62, 0],
      [341, -1653, 124, 156, 63],
      [436, -1684, 176, 222, 42],
      [459, -1592, 177, 152, 18],
      [471, -1445, 169, 123, 21],
      [610, -1382, 211, 183, 25],
      [752, -1341, 196, 268, -11],
      [907, -1270, 147, 214, -24],
      [976, -1050, 88, 78, 7],
    ]);
    quarter(s, [
      [374, -1460, 135, 86, 75, mint, coral],
      [458, -1385, 158, 73, 55, cream, lagoon],
      [516, -1322, 136, 68, 58, shell, coral],
    ]);
    strandHotel(s, 390, -1212, 238, 86, lagoon);
    strandHotel(s, 525, -1172, 361, 122, coral);
    strandHotel(s, 659, -1112, 295, 91, cream);
    strandHotel(s, 763, -1027, 441, 86, lagoon);
    strandHotel(s, 894, -920, 223, 122, coral);
    quarter(s, [
      [407, -1042, 111, 92, 83, shell, lagoon],
      [506, -1003, 117, 91, 64, mint, coral],
      [612, -951, 128, 103, 63, cream, coral],
      [713, -893, 153, 89, 60, shell, lagoon],
      [809, -801, 108, 123, 66, cream, coral],
    ]);
  });
  district("eastern-roadstead", (s) => {
    limestone(s, [
      [343, -127, 40, 41, 5],
      [427, -69, 95, 128, -13],
      [516, 15, 139, 193, 26],
      [626, 71, 122, 129, 25],
      [731, 159, 93, 98, 10],
      [812, 239, 51, 35, 8],
    ]);
    quarter(s, [
      [414, 31, 92, 83, 64, cream, coral],
      [483, 119, 108, 59, 73, shell, lagoon],
      [563, 173, 129, 83, 62, mint, coral],
    ]);
    limestone(s, [
      [372, -606, 33, 21, 0],
      [451, -592, 103, 98, 32],
      [532, -533, 148, 173, 26],
      [596, -532, 168, 195, 36],
      [696, -523, 130, 91, 6],
      [775, -532, 39, 24, 0],
    ]);
    limestone(s, [
      [412, 612, 38, 33, 0],
      [481, 572, 172, 87, 62],
      [558, 567, 231, 141, 72],
      [637, 619, 215, 226, 76],
      [731, 729, 295, 204, 52],
      [825, 886, 201, 130, 84],
      [937, 1002, 135, 104, 34],
      [1006, 1072, 37, 29, 0],
    ]);
    quarter(s, [
      [452, 330, 43, 68, 61, cream, coral],
      [545, 380, 73, 88, 57, mint, coral],
      [647, 447, 108, 93, 61, shell, lagoon],
      [747, 491, 96, 72, 52, cream, coral],
      [800, 602, 61, 68, 65, coral, cream],
    ]);
  });
  return animate;
}
