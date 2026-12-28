import * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { railBed, studioExpress } from "./vesper-express.ts";
import { nightGlazing } from "./night-glazing.ts";
import { VESPER_STREET_DATUM } from "./metropolis-course.ts";
import { scenicBatch, siteFrame, type SitePoint } from "./scenic-site.ts";

type Block = ReturnType<typeof siteFrame>;
type Parcel = [
  x: number,
  z: number,
  width: number,
  depth: number,
  roof: number,
];
const slate = 0x394263,
  lilac = 0x817590,
  copper = 0x955366,
  lagoon = 0x326579;
const apricot = 0xf2ad78,
  aqua = 0x73c6da,
  peach = 0xe98979,
  lavender = 0xb5abcb;

function avenue(
  s: Block,
  start: number,
  end: number,
  z: number,
  stops: number[],
  reach = 179,
) {
  const mid = (start + end) / 2;
  s.box(0x282e45, [mid, 1, z], [end - start, 4, 43]);
  for (const side of [-1, 1]) {
    const verge = z + side * 19;
    s.box({ lit: 0xb27572 }, [mid, 3, verge], [end - start, 3, 4]);
    for (const x of stops) {
      s.box(slate, [x, 1, z + side * (21.5 + reach / 2)], [29, 3, reach]);
      s.box(
        { lit: 0x956982 },
        [x + 9, 3, z + side * (30 + reach * 0.36)],
        [5, 2, reach * 0.72],
      );
    }
  }
}

function gallery(
  s: Block,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  light: number,
  side: number,
) {
  const front = z + side * (d / 2 + 0.9);
  const corner = x + w / 2 + 0.9;
  const inner = x + w * 0.12;
  s.face(
    { lit: light },
    [inner, y, front],
    [corner, y, front],
    [corner, y + 5, front],
    [inner, y + 5, front],
  );
  s.face(
    { lit: light },
    [corner, y, front],
    [corner, y, z],
    [corner, y + 5, z],
    [corner, y + 5, front],
  );
  const back = z - side * (d / 2 + 0.9);
  const edge = x - w / 2 - 0.9;
  s.face(
    { lit: light },
    [edge, y, back],
    [x, y, back],
    [x, y + 5, back],
    [edge, y + 5, back],
  );
  s.face(
    { lit: light },
    [edge, y, back],
    [edge, y, z],
    [edge, y + 5, z],
    [edge, y + 5, back],
  );
}

function flats(s: Block, parcels: Parcel[], facade: number, glow: number) {
  for (const [x, z, w, d, h] of parcels) {
    const facing = z < 0 ? 1 : -1;
    s.box(facade, [x, h / 2 - 1, z], [w, h + 2, d]);
    const step = h > 125 ? 28 : 13;
    if (facade === copper) {
      const ridge: SitePoint = [x - 0.08 * w, h + 22, z];
      s.beam(lilac, [x - w * 0.52, h, z], ridge, d + 6, 7);
      s.beam(slate, ridge, [x + w * 0.52, h, z], d + 6, 7);
      for (const sign of [-1, 1]) {
        const end = z + (sign * d) / 2;
        s.face(
          copper,
          [x - w / 2, h, end],
          [ridge[0], ridge[1], end],
          [x + w / 2, h, end],
        );
      }
    } else {
      s.box(slate, [x - w * 0.14, h + step / 2, z], [w * 0.6, step, d * 0.66]);
    }
    gallery(s, x, h - 18, z, w, d, glow, facing);
    if (h > 86) gallery(s, x, h - 35, z, w, d, 0x9b869c, -facing);
    if (facade === copper) {
      s.box({ lit: 0xb87160 }, [x, h * 0.43, z], [w + 3, 6, d + 3]);
    } else if (facade === lagoon && d > w) {
      const edge = x - w * 0.37;
      s.box(lilac, [edge, h * 0.49, z], [w * 0.14, h * 1.02, d + 10]);
      s.box({ lit: glow }, [edge, h * 0.67, z], [6, h * 0.49, d + 13]);
    } else if (h > 125) {
      s.box(lilac, [x + w * 0.32, h * 0.6, z], [w * 0.16, h * 0.87, d + 7]);
      gallery(s, x - w * 0.14, h + 9, z, w * 0.6, d * 0.66, glow, -facing);
    }
  }
}

function crown(
  s: Block,
  [x, z, w, d, h]: Parcel,
  glass: number,
  glow: number,
  dir: number,
) {
  const ridge = h + w * 0.42;
  s.box(glass, [x, h / 2 - 1, z], [w, h + 2, d]);
  const tall = x + (dir * w) / 2;
  const low = x - (dir * w) / 2;
  const point = (side: number, raised: boolean): SitePoint => [
    raised ? tall : low,
    raised ? ridge : h,
    z + (side * d) / 2,
  ];
  for (const side of [-1, 1]) {
    const foot: SitePoint = [tall, h, z + (side * d) / 2];
    s.face(slate, point(side, false), foot, point(side, true));
    s.beam({ lit: glow }, point(side, false), point(side, true), 5, 7);
    s.box(lilac, [tall, h * 0.51, z + side * d * 0.39], [12, h * 1.04, 17]);
    s.box(
      { lit: glow },
      [tall + dir * 6, h * 0.84, z + side * d * 0.39],
      [5, h * 0.24, 10],
    );
  }
  s.face(
    lilac,
    point(-1, false),
    point(1, false),
    point(1, true),
    point(-1, true),
  );
  s.face(
    glass,
    point(-1, true),
    point(1, true),
    [tall, h, z + d / 2],
    [tall, h, z - d / 2],
  );
  for (let y = h - 28; y > 44; y -= 39)
    gallery(s, x, y, z, w, d, y < h / 2 ? 0x8e88a1 : glow, dir);
}

function rotunda(
  s: Block,
  x: number,
  z: number,
  h: number,
  r: number,
  light: number,
) {
  s.drum(slate, [x, h / 2 - 1, z], r * 0.96, r * 0.68, h + 2, 10);
  s.drum(lilac, [x, h - 12, z], r * 0.72, r * 1.12, 26, 10);
  s.drum({ lit: light }, [x, h + 7, z], r * 1.1, r * 1.1, 13, 10);
  s.drum(slate, [x, h + 22, z], r * 1.16, r * 0.91, 17, 10);
  s.drum(lilac, [x, h + 39, z], r * 0.61, r * 0.53, 18, 10);
}

function exchange(s: Block) {
  avenue(s, -544, 577, 0, [-324, 86, 468]);
  flats(
    s,
    [
      [-475, -121, 117, 127, 99],
      [-238, -97, 91, 106, 65],
      [-211, 112, 147, 135, 90],
      [181, 92, 115, 91, 107],
      [372, -116, 94, 152, 123],
      [542, 104, 75, 136, 68],
    ],
    slate,
    apricot,
  );
  flats(
    s,
    [
      [-452, 114, 144, 157, 157],
      [6, -128, 82, 113, 194],
      [176, -100, 107, 134, 116],
      [400, 113, 82, 168, 174],
      [550, -142, 67, 113, 126],
    ],
    lagoon,
    lavender,
  );
  crown(s, [-97, -104, 87, 135, 271], lagoon, aqua, 1);
  crown(s, [-43, 102, 101, 129, 234], slate, apricot, -1);
  s.beam(lilac, [-97, 160, -69], [-43, 160, 63], 36, 27);
  s.beam({ lit: 0xbc8679 }, [-97, 160, -69], [-43, 160, 63], 38, 7);
  s.box(slate, [275, 2, 336], [373, 7, 203]);
  s.box(copper, [261, 41, 340], [318, 79, 139]);
  s.box({ lit: peach }, [261, 73, 340], [321, 9, 142]);
  for (const x of [180, 338]) {
    s.beam(lilac, [x - 77, 82, 339], [x + 77, 117, 339], 154, 15);
    s.box(slate, [x, 90, 339], [141, 25, 136]);
  }
  rotunda(s, 313, 107, 149, 49, peach);
  s.box(lagoon, [306, 25, 527], [397, 54, 132]);
  flats(
    s,
    [
      [180, 541, 96, 82, 94],
      [435, 534, 86, 91, 126],
      [633, 332, 119, 124, 153],
      [794, 499, 154, 88, 83],
      [836, 644, 89, 116, 137],
      [554, 617, 104, 93, 105],
    ],
    copper,
    apricot,
  );
  s.box({ lit: 0xd19a81 }, [305, 49, 527], [401, 6, 136]);
}

function skyrail(s: Block) {
  avenue(s, -658, 1645, 0, [-282, 206, 845, 1220, 1525]);
  s.box(slate, [494, 89, 0], [2306, 18, 31]);
  for (const x of [
    -619, -418, -138, 71, 339, 524, 723, 967, 1172, 1368, 1602,
  ]) {
    s.box(lilac, [x, 41, 0], [15, 82, 15]);
    s.box(lagoon, [x, 75, 0], [44, 21, 28]);
  }
  for (const side of [-1, 1]) {
    s.box({ lit: 0x749eaf }, [494, 94, side * 15], [2305, 6, 4]);
    for (const x of [-602, 514, 1579]) {
      s.box(lagoon, [x, 54, side * 28], [129, 108, 27]);
      s.box({ lit: aqua }, [x, 122, side * 30], [147, 10, 9]);
      s.box(slate, [x, 110, side * 30], [148, 19, 14]);
    }
  }
  for (const x of [-602, 514, 1579]) s.box(lilac, [x, 133, 0], [155, 13, 90]);
  flats(
    s,
    [
      [-491, -126, 97, 145, 129],
      [-368, 122, 91, 138, 196],
      [-155, 135, 134, 179, 73],
      [64, 129, 139, 112, 136],
      [330, -110, 149, 128, 112],
      [480, 119, 93, 107, 168],
      [729, -123, 91, 168, 122],
      [970, 159, 171, 153, 96],
      [1111, -108, 135, 124, 143],
      [1390, 132, 167, 119, 166],
      [1638, -163, 176, 154, 156],
    ],
    lagoon,
    aqua,
  );
  flats(
    s,
    [
      [-573, 119, 143, 112, 89],
      [-147, -153, 115, 86, 211],
      [47, -135, 108, 153, 82],
      [339, 141, 111, 138, 79],
      [519, -175, 152, 121, 90],
      [681, 141, 168, 172, 147],
      [948, -122, 124, 118, 167],
      [1316, -129, 95, 156, 122],
      [1474, -117, 95, 118, 89],
      [1607, 149, 96, 142, 116],
    ],
    slate,
    apricot,
  );
  crown(s, [-369, -107, 92, 101, 267], lagoon, lavender, 1);
  crown(s, [1141, 131, 94, 141, 286], slate, aqua, -1);
  rotunda(s, 649, -98, 193, 29, apricot);
}

function oldTown(s: Block) {
  avenue(s, -719, 1800, 0, [-331, 38, 478, 893, 1346, 1589]);
  flats(
    s,
    [
      [-653, 103, 116, 134, 104],
      [-535, -136, 147, 185, 173],
      [-170, 129, 126, 133, 129],
      [170, -104, 162, 94, 66],
      [337, 146, 144, 186, 132],
      [568, -121, 114, 152, 101],
      [775, 147, 152, 191, 178],
      [1002, -131, 145, 115, 86],
      [1184, 126, 194, 88, 119],
      [1453, -158, 96, 142, 124],
      [1726, 105, 143, 129, 92],
    ],
    copper,
    apricot,
  );
  flats(
    s,
    [
      [-460, 128, 122, 169, 74],
      [-236, -98, 114, 108, 94],
      [-88, -139, 115, 174, 157],
      [189, 133, 170, 135, 80],
      [361, -132, 123, 136, 116],
      [601, 133, 139, 145, 106],
      [798, -151, 110, 155, 134],
      [980, 119, 105, 111, 156],
      [1229, -96, 124, 89, 95],
      [1486, 133, 134, 118, 166],
      [1710, -98, 117, 114, 71],
    ],
    slate,
    peach,
  );
  rotunda(s, 1115, -134, 186, 45, lavender);
  for (const [x, z, h] of [
    [-437, -132, 195],
    [701, -130, 182],
    [1391, 102, 211],
  ]) {
    s.box(lilac, [x, h / 2 - 1, z], [42, h + 2, 54]);
    s.box(slate, [x, h, z], [54, 41, 66]);
    s.box({ lit: apricot }, [x, h, z], [56, 18, 68]);
    s.drum(copper, [x, h + 49, z], 38, 6, 63, 4);
  }
}

function northBank(s: Block) {
  avenue(s, -1450, 904, 0, [-1178, -807, -403, 128, 485, 740]);
  flats(
    s,
    [
      [-1367, 117, 130, 114, 121],
      [-1033, -139, 190, 126, 68],
      [-936, 146, 127, 114, 98],
      [-706, -105, 116, 123, 158],
      [-554, 130, 157, 167, 97],
      [-326, 122, 96, 125, 124],
      [-134, -132, 133, 146, 75],
      [242, 158, 133, 154, 123],
      [403, -115, 111, 125, 166],
      [595, 116, 142, 136, 149],
      [839, -124, 112, 158, 96],
    ],
    slate,
    lavender,
  );
  flats(
    s,
    [
      [-1322, -147, 137, 159, 85],
      [-1049, 116, 72, 131, 161],
      [-718, 106, 96, 101, 92],
      [-522, -114, 115, 145, 86],
      [-308, -164, 118, 133, 127],
      [-92, 118, 84, 108, 147],
      [289, -138, 78, 152, 98],
      [601, -108, 163, 126, 113],
      [835, 124, 142, 98, 87],
    ],
    lagoon,
    apricot,
  );
  crown(s, [35, -138, 130, 156, 259], slate, peach, 1);
  crown(s, [46, 111, 88, 138, 214], copper, apricot, -1);
  s.box(slate, [7, 25, 392], [345, 53, 221]);
  for (const [x, z, h] of [
    [-80, 326, 118],
    [5, 443, 165],
    [120, 379, 93],
  ]) {
    s.box(lilac, [x, h / 2 + 21, z], [71, h - 34, 89]);
    s.box({ lit: lavender }, [x, h, z], [76, 12, 93]);
    s.box(slate, [x, h + 12, z], [81, 14, 97]);
  }
}

function southExpress(s: Block) {
  s.box(slate, [1082, 247, 19], [1412, 15, 33]);
  railBed(s, 1082, 247, 19, 1412);
  for (const x of [433, 696, 919, 1160, 1447, 1731]) {
    s.box(lagoon, [x, 120, 19], [31, 241, 31]);
    for (const sign of [-1, 1])
      s.beam(lilac, [x, 172, 19], [x + sign * 64, 242, 19], 25, 16);
  }
  for (const x of [476, 1688]) {
    s.box(slate, [x, 225, 19], [172, 32, 81]);
    s.box({ lit: apricot }, [x, 233, 19], [176, 6, 85]);
    for (const side of [-1, 1])
      s.box(lilac, [x, 262, 19 + side * 33], [170, 49, 13]);
    s.box(lagoon, [x, 292, 19], [191, 12, 88]);
  }
  crown(s, [1640, 267, 121, 105, 341], slate, aqua, -1);
  crown(s, [1491, 300, 87, 107, 267], lagoon, lavender, 1);
  crown(s, [792, 273, 113, 132, 307], slate, peach, 1);
  flats(
    s,
    [
      [574, 281, 162, 162, 191],
      [975, 332, 114, 139, 236],
      [1159, 290, 168, 110, 150],
      [1804, 176, 110, 118, 187],
    ],
    lagoon,
    apricot,
  );
}

function southQuarters(s: Block) {
  avenue(s, -1810, -348, 0, [-1558, -1123, -716]);
  flats(
    s,
    [
      [-1717, -98, 118, 102, 110],
      [-1451, 104, 133, 113, 88],
      [-1259, -114, 197, 107, 119],
      [-984, 121, 175, 134, 77],
      [-831, -103, 102, 129, 101],
      [-569, 127, 213, 104, 122],
      [-399, -97, 86, 97, 75],
    ],
    copper,
    peach,
  );
  flats(
    s,
    [
      [-1681, 108, 122, 129, 86],
      [-1459, -123, 106, 123, 174],
      [-1265, 123, 157, 94, 149],
      [-990, -131, 132, 157, 146],
      [-603, -99, 135, 110, 152],
    ],
    slate,
    apricot,
  );
  rotunda(s, -845, 112, 194, 56, apricot);
  avenue(s, 378, 1714, 19, [602, 1070, 1419], 86);
  flats(
    s,
    [
      [496, 92, 137, 79, 112],
      [714, -38, 118, 60, 85],
      [817, 103, 166, 88, 165],
      [977, -43, 104, 66, 129],
      [1191, 96, 122, 96, 81],
      [1335, -46, 90, 67, 92],
      [1586, 111, 193, 97, 146],
    ],
    slate,
    lavender,
  );
  crown(s, [1231, -44, 80, 70, 217], lagoon, peach, -1);
}

export function buildVesperNeighborhoods(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const quarters = [
    ["exchange", 0, 735, 0, exchange],
    ["skyrail", 1900, 0, -Math.PI / 2, skyrail],
    ["old-town", -1920, 0, -Math.PI / 2, oldTown],
    ["north-bank", 0, -1475, 0, northBank],
    ["south-quarters", 0, 2100, 0, southQuarters],
  ] as const;
  for (const [name, x, z, yaw, build] of quarters) {
    const batch = scenicBatch("spill", nightGlazing(textures));
    const origin = new THREE.Vector3(x, VESPER_STREET_DATUM, z);
    if (build === southQuarters) {
      // The elevated line is hundreds of metres beyond the road's light volume.
      southExpress(
        siteFrame({ ...batch, lights: null }, origin, yaw, environment),
      );
    }
    build(siteFrame(batch, origin, yaw, environment));
    const root = new THREE.Group();
    root.name = "vesper-" + name;
    batch.mount(root, root.name, textures);
    scene.add(root);
  }

  const batch = scenicBatch("self-lit");
  studioExpress(siteFrame(batch, new THREE.Vector3(), 0, environment));
  const studio = new THREE.Group();
  studio.name = "vesper-studio-express";
  batch.mount(studio, studio.name, { concrete: null });
  const south = studio.clone();
  south.name = "vesper-south-express";
  scene.add(studio, south);
  const update = (time: number) => {
    studio.position.set(408 + 264 * Math.sin(time * 0.26), 154, -268);
    south.position.set(
      1082 + 541 * Math.cos(time * 0.18),
      VESPER_STREET_DATUM + 247,
      2119,
    );
  };
  update(0);
  return update;
}
