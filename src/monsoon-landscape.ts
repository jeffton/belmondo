import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import {
  scenicBatch,
  scenicSite,
  siteFrame,
  type SitePoint,
} from "./scenic-site.ts";
import { LOCK_WATER_LEVEL } from "./hydraulic-lock.ts";

type Site = ReturnType<typeof scenicSite>;

const bone = 0xffefd0,
  concrete = 0xc9c9b8,
  slate = 0x445861;
const petrol = 0x156066,
  enamel = 0x42c7b1,
  glass = 0x163644;
const saffron = 0xffb426,
  clay = 0xdf653c;

function surgeTank(s: Site, x: number, z: number, head: number, r: number) {
  const bed = s.footing(x, z, r * 1.35, r * 1.35, slate);
  const neck = head - r * 1.25;
  const ring = (
    color: number,
    y: number,
    bottom: number,
    top: number,
    height: number,
  ) =>
    s.drum(
      color,
      [x, y + (height * r) / 2, z],
      bottom * r,
      top * r,
      height * r,
      12,
    );
  s.drum(
    concrete,
    [x, (neck + bed) / 2, z],
    r * 0.68,
    r * 0.44,
    neck - bed,
    12,
  );
  ring(petrol, neck, 0.44, 1, 0.62);
  ring(bone, neck + r * 0.62, 1.04, 1.04, 0.13);
  ring(enamel, neck + r * 0.75, 1, 1, 0.5);
  ring(glass, head, 0.9, 0.9, 0.16);
  ring(bone, head + r * 0.16, 1.06, 1.06, 0.09);
  ring(slate, head + r * 0.25, 0.89, 0.54, 0.12);
  ring(saffron, head + r * 0.37, 0.23, 0.23, 0.16);
  for (const a of [-0.95, 0.15, 1.25]) {
    const pipe = (y: number, d: number): SitePoint => [
      x + Math.sin(a) * r * d,
      y,
      z - Math.cos(a) * r * d,
    ];
    s.beam(petrol, pipe(bed, 0.6), pipe(neck + r * 0.53, 0.77), r * 0.17);
    s.beam(
      saffron,
      pipe(neck + r * 0.1, 0.75),
      pipe(neck + r * 0.25, 0.76),
      r * 0.22,
    );
  }
}

function floodOffice(
  s: Site,
  x: number,
  z: number,
  height: number,
  w: number,
  d: number,
) {
  const y = s.footing(x, z, w, d, slate);
  const crown = y + height;
  s.box(concrete, [x, (y + crown) / 2, z], [w * 0.88, height, d * 0.92]);
  s.box(
    petrol,
    [x - w * 0.28, crown - height * 0.42, z],
    [w * 0.16, height * 0.9, d],
  );
  s.box(
    bone,
    [x + w * 0.32, crown - height * 0.46, z],
    [w * 0.17, height * 1.08, d],
  );
  for (const level of [0, 1, 2]) {
    const top = crown - level * 15;
    s.box(glass, [x, top - 5, z], [w + 4, 10, d + 4]);
    s.box(level === 2 ? saffron : bone, [x, top + 1, z], [w + 10, 3, d + 10]);
    s.box(enamel, [x - w * 0.28, top - 4, z - d / 2 - 2], [w * 0.13, 11, 2]);
  }
  s.box(slate, [x - w * 0.18, crown + 6, z + 3], [w * 0.6, 8, d - 8]);
  s.box(clay, [x - w * 0.36, crown + 18, z + 3], [4, 23, 4]);
}

function districtExchange(s: Site) {
  const bed = s.footing(0, 0, 85, 154, slate);
  const ledge = Math.max(s.deckY + 34, bed + 37);
  s.box(concrete, [0, (bed + ledge) / 2, 0], [81, ledge - bed, 148]);
  s.box(petrol, [2, ledge - 4, 0], [84, 29, 150]);
  for (const z of [-49, 0, 49]) {
    s.box(glass, [6, ledge - 5, z], [81, 19, 41]);
    s.box(enamel, [7, ledge - 8, z], [82, 3, 41]);
    s.beam(bone, [41, ledge - 21, z - 20], [46, ledge + 17, z + 15], 6);
  }
  s.box(bone, [0, ledge + 13, 0], [96, 6, 164]);
  const mast: SitePoint = [-13, ledge + 87, 40];
  s.beam(petrol, [-14, ledge + 11, 58], mast, 14);
  s.box(saffron, mast, [18, 12, 16]);
  for (const x of [-32, 32]) {
    const corner: SitePoint = [x, ledge + 14, -74];
    s.beam(concrete, corner, [x, ledge + 54, 37], 8);
    s.beam(slate, corner, mast, 3);
  }
  s.face(
    enamel,
    [-35, ledge + 15, -76],
    [35, ledge + 15, -76],
    [35, ledge + 57, 38],
    [-35, ledge + 57, 38],
  );
  s.box(slate, [0, ledge + 34, 41], [67, 37, 18]);
}

function headworks(s: Site) {
  const y = s.deckY;
  surgeTank(s, 19, 57, y + 110, 49);
  const floor = s.footing(-13, -44, 67, 93, slate);
  const crest = Math.max(y + 35, floor + 31);
  s.box(concrete, [-13, (floor + crest) / 2, -44], [62, crest - floor, 91]);
  s.box(glass, [-13, crest - 11, -44], [65, 18, 93]);
  s.box(bone, [-13, crest, -44], [74, 6, 104]);
  s.box(enamel, [-24, crest + 10, -44], [32, 14, 69]);
  for (const x of [-35, -12, 11]) {
    s.beam(saffron, [x, crest - 25, -91], [x, crest + 3, -91], 6);
    s.beam(petrol, [x, crest + 5, -30], [x + 28, y + 77, 50], 11);
  }
}

function screenHouse(s: Site) {
  const lip = s.deckY + 68;
  // The lifting arm services the existing upper pool from its high bank.
  const bed = s.footing(0, 0, 31, 96, slate);
  s.box(concrete, [0, (bed + lip) / 2, 0], [28, lip - bed, 89]);
  s.box(glass, [-2, lip + 2, 0], [38, 16, 92]);
  s.box(saffron, [-2, lip + 12, 0], [43, 5, 104]);
  s.box(petrol, [2, lip + 20, 10], [31, 12, 56]);
  for (const z of [-29, 29]) {
    s.beam(bone, [0, lip + 12, z], [0, lip + 55, z], 7);
    s.beam(enamel, [0, lip + 52, z], [-96, lip + 21, z], 5);
    s.beam(petrol, [13, lip + 20, z], [-109, lip + 20, z], 8);
    s.beam(slate, [-92, lip + 20, z], [-92, lip - 8, z], 2.5);
  }
  s.box(saffron, [-92, lip - 10, 0], [16, 8, 66]);
  s.box(slate, [-92, lip - 17, 0], [9, 9, 47]);
}

function plungeWorks(s: Site) {
  const y = s.deckY;
  const base = s.footing(3, 68, 118, 86, slate);
  const top = base + 48;
  s.box(bone, [3, base + 24, 68], [112, 48, 82]);
  s.box(glass, [3, top - 11, 68], [114, 12, 84]);
  s.box(petrol, [3, top, 68], [122, 8, 90]);
  s.box(clay, [21, top + 9, 62], [76, 10, 57]);
  const crown = Math.max(y + 56, top + 86);
  const foot = s.footing(5, -124, 87, 41, slate);
  s.box(concrete, [5, (crown + foot) / 2, -124], [84, crown - foot, 38]);
  s.box(petrol, [5, crown - 9, -124], [86, 18, 41]);
  s.box(saffron, [5, crown + 2, -124], [94, 6, 44]);
  for (const x of [-17, 5, 27]) {
    const start: SitePoint = [x, crown - 11, -118];
    const end: SitePoint = [x, top - 12, 44];
    s.beam(enamel, start, end, 17);
    for (const t of [0.2, 0.72]) {
      const at = (u: number): SitePoint => [
        x,
        start[1] + (end[1] - start[1]) * u,
        start[2] + (end[2] - start[2]) * u,
      ];
      s.beam(bone, at(t), at(t + 0.045), 21);
    }
  }
  for (const x of [-43, 51])
    s.beam(concrete, [x, base + 5, 64], [x * 0.82, crown - 10, -113], 10, 15);
}

function valveBridge(s: Site) {
  const y = s.deckY;
  for (const x of [-35, 35]) {
    const base = s.footing(x, 0, 23, 59, slate);
    s.box(concrete, [x, (base + y + 85) / 2, 0], [21, y + 85 - base, 54]);
    s.box(petrol, [x, y + 71, 0], [24, 22, 57]);
    s.box(saffron, [x, y + 73, -30], [15, 8, 6]);
    s.drum(bone, [x, y + 98, 0], 14, 14, 28, 8);
    s.drum(saffron, [x, y + 116, 0], 9, 9, 10, 8);
    s.beam(bone, [x, y + 42, -16], [x * 0.38, y + 74, -16], 7);
  }
  s.box(glass, [0, y + 77, 0], [103, 14, 45]);
  s.box(enamel, [0, y + 84, 0], [109, 5, 50]);
  s.box(saffron, [0, y + 54, 0], [53, 33, 12]);
  s.box(slate, [0, y + 36, 0], [57, 8, 15]);
  for (const x of [-14, 0, 14]) s.box(clay, [x, y + 54, -6], [5, 30, 4]);
}

function lockGalleries(s: Site, control: boolean) {
  const y = s.deckY;
  // A gantry cantilevered off the pumping hall, above the intake grilles.
  s.box(petrol, [3, y + 38, 0], [12, 3, 95]);
  s.box(saffron, [9, y + 40, 0], [1, 2, 95]);
  for (const z of [-40, -16, 16, 40]) {
    s.beam(slate, [-3, y + 29, z], [8, y + 37, z], 2);
    s.beam(bone, [7, y + 39, z], [7, y + 54, z], 2);
  }
  s.box(bone, [3, y + 55, 0], [15, 3, 96]);
  s.box(glass, [2, y + 47, 0], [10, 12, 84]);
  for (const z of [-29, 0, 29])
    s.box({ lit: 0xe9c687 }, [7, y + 48, z], [1, 3, 18]);
  if (control) {
    s.box(enamel, [-4, y + 59, 16], [22, 7, 30]);
    s.box(slate, [-4, y + 70, 16], [16, 21, 24]);
    s.box(bone, [-4, y + 81, 16], [22, 4, 30]);
    s.box(saffron, [-4, y + 92, 16], [5, 20, 5]);
  }
}

function scoopIntake(s: Site) {
  const y = s.deckY;
  s.box(petrol, [1, y + 27, 0], [8, 46, 96]);
  for (const z of [-44, 44]) {
    s.box(bone, [4, y + 29, z], [10, 58, 8]);
    s.box(saffron, [7, y + 16, z], [7, 11, 9]);
  }
  for (const z of [-26, 14]) {
    s.box(glass, [5, y + 29, z + 5], [2, 35, 36]);
    for (const level of [16, 24, 32, 40]) {
      s.beam(
        enamel,
        [4, y + level + 5, z + 5],
        [10, y + level, z + 5],
        35,
        2.2,
      );
    }
  }
  s.box(bone, [4, y + 50, 0], [13, 4, 91]);
  s.box(saffron, [6, y + 45, 0], [8, 5, 81]);
  s.box(slate, [1, y + 54, 16], [11, 8, 36]);
}

function feedHeader(s: Site) {
  const y = s.deckY;
  s.box(0x244844, [0, y + 29, 0], [9, 44, 106]);
  for (const z of [-39, -20, 15, 34]) {
    s.box(concrete, [3, y + 26, z], [10, 36, 16]);
    s.box(petrol, [6, y + 22, z], [7, 28, 12]);
    s.beam(saffron, [5, y + 56, z], [8, y + 28, z], 7);
    s.box(clay, [7, y + 30, z], [8, 6, 9]);
    s.beam(bone, [0, y + 62, z], [5, y + 55, z], 7);
  }
  s.box(slate, [4, y + 58, 0], [12, 7, 93]);
  s.box(enamel, [5, y + 13, 0], [11, 5, 97]);
  for (const z of [-48, -2, 48]) {
    s.box(saffron, [3, y + 21, z], [12, 36, 4]);
  }
}

function lockPier(s: Site, tall: boolean) {
  const crown = LOCK_WATER_LEVEL - s.point([0, 0, 0]).y + 4;
  const deck = s.footing(0, 0, 14, 43, slate, crown);
  const top = deck + (tall ? 76 : 38);
  s.box(bone, [0, (deck + top) / 2, 0], [12, top - deck, 39]);
  s.box(petrol, [-6, (deck + top) / 2, 0], [5, top - deck, 22]);
  s.box(saffron, [0, top - 8, 0], [17, 12, 40]);
  s.box(slate, [-3, top + 1, 0], [29, 7, 47]);
  s.box(enamel, [-8, top + 7, 0], [36, 6, 39]);
  s.box(glass, [-8, top + 15, 0], [34, 10, 37]);
  s.box(bone, [-8, top + 21, 0], [40, 4, 44]);
  if (tall) {
    s.box(slate, [4, top + 36, 0], [6, 33, 12]);
    s.beam(saffron, [4, top + 51, 0], [-52, top + 25, 0], 4);
    s.box(petrol, [-21, top + 25, 0], [87, 6, 13]);
    s.box(enamel, [-53, top + 20, 0], [17, 9, 10]);
    for (const z of [-3, 3])
      s.beam(glass, [-53, top + 20, z], [-53, top - 12, z], 1.6);
    s.box(saffron, [-53, top - 13, 0], [10, 5, 28]);
  } else {
    s.box(glass, [-8, top + 26, 6], [24, 7, 13]);
    s.box(saffron, [-8, top + 31, 6], [26, 4, 17]);
  }
  for (const z of [-14, 14]) {
    s.beam(concrete, [-3, deck + 3, z], [-18, top + 6, z], 5);
    s.beam(slate, [-5, top + 8, z], [-24, top + 20, z], 2);
  }
}

function overlandMain(s: Site, rise: number) {
  const y = s.deckY + 34;
  for (const x of [-84, 84]) {
    const top = s.footing(x, 0, 31, 66, slate, y);
    s.box(petrol, [x, top + 6, 0], [32, 14, 68]);
    s.box(bone, [x, top + 14, 0], [38, 6, 74]);
    s.box(saffron, [x, top - 6, 0], [33, 8, 68]);
  }
  for (const z of [-18, 18]) {
    const p = (i: number): SitePoint => [
      84 * Math.cos((Math.PI * i) / 10),
      y + 9 + rise * Math.sin((Math.PI * i) / 10),
      z,
    ];
    for (let i = 0; i < 10; i++) {
      s.beam(z < 0 ? enamel : petrol, p(i), p(i + 1), 15, 14);
      s.beam(
        i === 2 || i === 8 ? saffron : bone,
        p(i - 0.1),
        p(i + 0.1),
        17,
        16,
      );
      if (i % 2 === 1 && z < 0) s.box(slate, [p(i)[0], p(i)[1], 0], [8, 8, 34]);
    }
  }
}

function bucketWheel(
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const batch = scenicBatch();
  const s = siteFrame(batch, new THREE.Vector3(), 0, environment);
  const point = (x: number, r: number, i: number): SitePoint => {
    const a = (i * Math.PI) / 10;
    return [x, r * Math.sin(a), r * Math.cos(a)];
  };
  for (let i = 0; i < 20; i++) {
    for (const x of [-10, 10]) {
      s.face(
        x < 0 ? bone : petrol,
        point(x, 35, i),
        point(x, 40, i),
        point(x, 40, i + 1),
        point(x, 35, i + 1),
      );
      if (i % 2 === 0)
        s.beam(
          x < 0 ? enamel : petrol,
          point(x, 2, i),
          point(x, 37, i + 0.7),
          3.6,
          4.2,
        );
    }
    s.face(
      glass,
      point(-10, 35, i),
      point(10, 35, i),
      point(10, 35, i + 1),
      point(-10, 35, i + 1),
    );
    s.face(
      enamel,
      point(-10, 40, i),
      point(10, 40, i),
      point(10, 40, i + 1),
      point(-10, 40, i + 1),
    );
    s.face(
      saffron,
      point(-12, 39, i),
      point(12, 39, i),
      point(12, 44, i + 0.32),
      point(-12, 44, i + 0.32),
    );
    s.face(
      clay,
      point(-12, 44, i + 0.32),
      point(12, 44, i + 0.32),
      point(12, 44, i + 0.47),
      point(-12, 44, i + 0.47),
    );
  }
  const wheel = new THREE.Group();
  batch.mount(wheel, "monsoon-wheel", textures);
  return wheel;
}

function noria(
  s: Site,
  wheel: THREE.Group,
  water: ReturnType<typeof scenicBatch>,
) {
  const y = s.deckY + 34;
  wheel.position.copy(s.point([0, y, 0]));
  const axle = s.point([1, y, 0]).sub(wheel.position);
  wheel.rotation.set(0, Math.atan2(-axle.z, axle.x), 0, "YXZ");
  const race = s.deckY - 7;
  const pool = LOCK_WATER_LEVEL - s.point([0, 0, 0]).y;
  function flow(
    profile: number[][],
    edge: (distance: number, height: number, side: number) => SitePoint,
    colors: number[],
  ) {
    const rows = profile.map(([d, h]) => [
      s.point(edge(d, h, -1)),
      s.point(edge(d, h, 1)),
    ]);
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = rows[i - 1],
        [c, d] = rows[i];
      water.polygon(colors[i - 1], [a, b, d, c]);
    }
  }
  // A low wave in the existing pump race; both ends meet the channel surface.
  const wake = [
    [-36, -0.2],
    [-25, 1.3],
    [-20, 2.4],
    [-14, 1.5],
    [21, 0.6],
    [36, -0.2],
  ];
  const wash = 0x86dcd9,
    foam = 0xcbffff;
  flow(wake, (z, h, side) => [side * 13, race + h, z], [
    wash,
    foam,
    wash,
    wash,
    0x63acba,
  ]);
  for (const x of [-16.5, 16.5]) {
    const top: SitePoint = [x, y, 0];
    const foot = s.footing(x, 0, 8, 74, slate, race + 4);
    s.box(bone, [x, foot, 0], [8.5, 2, 75]);
    for (const z of [-20, 20]) {
      s.beam(concrete, [x, foot, z], top, 7, 9);
    }
    s.box(petrol, top, [8, 17, 19]);
  }
  s.box(glass, [0, y, 0], [43, 11, 11]);
  s.box(saffron, [-22, y, 0], [4, 9, 9]);
  // Raised collection trough from the bucket lips back into the high pool.
  const quay = s.footing(68, 0, 21, 30, slate, y + 3);
  s.box(concrete, [68, quay + 8, 0], [17, 16, 24]);
  s.beam(petrol, [13, y + 28, 0], [88, y + 14, 0], 18, 6);
  for (const z of [-7.5, 7.5])
    s.beam(bone, [13, y + 31, z], [88, y + 17, z], 3, 6);
  const outfall = [
    [9.5, y + 39],
    [14, y + 32],
    [88, y + 18],
    [93, y + 15],
    [99, pool + 1],
    [105, pool - 0.3],
  ];
  flow(outfall, (x, h, side) => [x, h, side * 6], [
    foam,
    0x62c5cc,
    wash,
    0x8bcbd9,
    foam,
  ]);
  s.beam(enamel, [16, y, 0], [16, y + 29, 0], 6);
  s.beam(slate, [16, y, 0], [50, y + 22, 0], 5);

  // The headrace wall carries the split millhouse, with the flume between its wings.
  for (const side of [-1, 1]) {
    const z = side * 37;
    const floor = s.footing(51, z, 27, 49, slate, pool + 5);
    const roof = y + (side < 0 ? 23 : 51);
    s.box(concrete, [51, (floor + roof) / 2, z], [26, roof - floor, 48]);
    s.box(petrol, [47, roof - 8, z], [36, 16, 51]);
    s.box(glass, [46, roof - 6, z], [38, 7, 52]);
    s.box(bone, [46, roof + 2, z], [43, 4, 56]);
    s.box(saffron, [34, roof - 15, z], [12, 4, 52]);
    s.beam(slate, [38, floor, z], [24, roof - 16, z], 4);
  }
  s.box(enamel, [49, y + 9, 0], [19, 9, 30]);
  s.box(glass, [37, pool - 7, -47], [4, 17, 24]);
  s.box(saffron, [34, pool + 2, -47], [8, 3, 26]);
  flow(
    [
      [36, pool - 1],
      [30, pool - 2],
      [24, pool - 7],
      [14, race + 2],
      [9, race + 2.5],
      [-3, race - 0.3],
    ],
    (x, h, side) => [x, h, -47 + side * 10],
    [foam, wash, 0x56baca, foam, wash],
  );
}

function leafMass(
  s: Site,
  [x, y, z]: SitePoint,
  radius: number,
  height: number,
  tint: number,
  angle: number,
) {
  const high: SitePoint = [x + radius * 0.18, y + height, z];
  const low: SitePoint = [x, y - height * 0.54, z];
  const rim = (i: number): SitePoint => {
    const a = angle + (i * Math.PI) / 3;
    const r = radius * (i % 2 === 0 ? 1 : 0.81);
    return [
      x + r * Math.cos(a),
      y + Math.sin(2 * a) * height * 0.2,
      z + r * Math.sin(a),
    ];
  };
  for (let i = 0; i < 6; i++) {
    s.face(tint, rim(i), high, rim(i + 1));
    s.face(0x317549, rim(i + 1), low, rim(i));
  }
}

function rainTree(s: Site, x: number, z: number, h: number, spread: number) {
  const bed = s.ground(x, z);
  const stem: SitePoint = [x, bed + h * 0.58, z];
  s.beam(0x564633, [x + 1, bed - 4, z], stem, h * 0.12);
  for (const [a, b, k, color] of [
    [-0.43, 0.13, 0.77, 0x3ca36b],
    [0.42, 0.24, 0.86, 0x68b13b],
    [0, -0.23, 1, 0x9ccf46],
  ]) {
    const p: SitePoint = [x + a * spread, bed + h * k, z + b * spread];
    s.beam(0x584d33, stem, p, h * 0.08);
    leafMass(s, p, spread * 0.72, h * 0.32, color, k * h);
  }
}

function skyGardens(s: Site, tiers: number, trim: number) {
  const bed = s.footing(0, 0, 86, 79, slate);
  const base = Math.max(s.deckY + 3, bed + 12);
  s.box(petrol, [0, (base + bed) / 2, 0], [78, base - bed, 68]);
  function terrace(x: number, z: number, y: number, n: number) {
    const top = y + 22 * n;
    s.box(glass, [x, (top + y) / 2, z], [58, top - y, 56]);
    for (let i = 0; i <= n; i++) {
      const level = y + i * 22;
      s.box(i % 3 === 0 ? trim : bone, [x, level, z], [69, 5, 66]);
      if (i < n) {
        s.box(0x398986, [x, level + 9, z], [59, 5, 57]);
        s.box(0x348b57, [x + 19, level + 5, z - 26], [29, 7, 14]);
        if (i % 2 === 0)
          leafMass(s, [x + 25, level + 11, z - 31], 14, 11, 0x93c646, i);
      }
    }
    for (const sign of [-1, 1]) {
      s.beam(
        concrete,
        [x + sign * 24, y - 3, z - 29],
        [x + sign * 18, top + 7, z - 29],
        6,
      );
      s.box(
        petrol,
        [x + sign * 28, (y + top) / 2, z + 12],
        [13, top - y + 10, 23],
      );
    }
    s.box(trim, [x - 16, top + 7, z + 5], [18, 10, 41]);
    for (const side of [-1, 1]) {
      const centre: SitePoint = [x + 7, top + 27, z];
      const eave: SitePoint = [x + 7 + side * 35, top + 14, z - 29];
      s.face(trim, eave, [eave[0], top + 14, z + 29], centre);
      s.face(
        trim,
        [x - 28, top + 14, z + side * 29],
        [x + 42, top + 14, z + side * 29],
        centre,
      );
      s.beam(
        bone,
        [x + 7 + side * 22, top, z],
        [x + 7 + side * 22, top + 19, z],
        4,
      );
    }
    return top;
  }
  const top = terrace(0, 0, base, tiers);
  const deck = s.footing(58, 99, 76, 80, slate, base);
  const lower = terrace(58, 99, deck, tiers - 2);
  s.beam(petrol, [0, lower - 16, 0], [58, lower - 16, 99], 17, 10);
  s.beam(bone, [0, lower - 10, 0], [58, lower - 10, 99], 21, 3);
  s.beam(trim, [0, top - 12, 0], [50, lower - 9, 74], 3);
  s.beam(bone, [58, lower - 52, 99], [23, lower - 21, 39], 5);
}

function hillside(s: Site) {
  for (const [x, z, r, h] of [
    [-21, -76, 24, 52],
    [-49, -47, 34, 32],
    [4, -33, 17, 45],
    [8, -6, 32, 31],
    [-42, 12, 35, 65],
    [-9, 48, 31, 34],
    [-34, 90, 25, 48],
  ]) {
    const floor = s.ground(x, z);
    s.beam(0x5d5636, [x, floor - 5, z], [x, floor + h * 0.67, z], 4);
    leafMass(s, [x, floor + h * 0.51, z], r, h * 0.8, 0x458e56, z);
    leafMass(s, [x - 4, floor + h * 0.8, z], r * 0.7, h * 0.6, 0x8dbf45, z);
  }
}

function pavilion(
  s: Site,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  color: number,
) {
  const ground = s.footing(x, z, w - 4, d - 4, 0x656856);
  const y = ground + h;
  s.box(bone, [x, y - h / 2, z], [w - 6, h, d - 6]);
  s.box(glass, [x, y - 6, z], [w - 4, 8, d - 4]);
  s.box(petrol, [x, y - 1, z], [w, 2, d]);
  s.box(glass, [x, ground + h * 0.37, z], [w - 5, h * 0.48, d - 5]);
  s.box(0x7ab299, [x, ground + h * 0.48, z], [w - 4, 2.5, d - 4]);
  const shade = color === petrol ? saffron : color;
  for (const side of [-1, 1]) {
    const edge = x + side * (w / 2 - 3);
    const porch = edge + side * 7;
    const beamY = ground + h * 0.7;
    s.beam(shade, [edge, beamY, z], [porch, beamY - 4, z], d - 1, 2);
    s.box(bone, [porch, beamY - 4, z], [2, 2, d - 1]);
    for (const t of [-0.38, 0, 0.38]) {
      s.box(concrete, [edge, ground + h * 0.35, z + d * t], [5, h * 0.7, 3]);
      s.beam(
        petrol,
        [edge, beamY - 10, z + d * t],
        [porch, beamY - 4, z + d * t],
        2,
      );
    }
  }
  for (const side of [-1, 1]) {
    s.box(color, [x + side * (w / 2 - 6), y - h / 2, z], [5, h, d - 3]);
    const tip: SitePoint = [x, y + 11, z + side * d * 0.32];
    const corner: SitePoint = [x + w / 2 + 4, y, z + side * (d / 2 + 4)];
    s.face(color, corner, tip, [x - w / 2 - 4, y, corner[2]]);
    s.face(
      color,
      [x + side * (w / 2 + 4), y, corner[2]],
      [x + side * (w / 2 + 4), y, 2 * z - corner[2]],
      [x, y + 11, 2 * z - tip[2]],
      tip,
    );
  }
  s.box(bone, [x, y + 11, z], [3, 2, d * 0.74]);
}

function serviceVillage(s: Site) {
  pavilion(s, 0, 0, 65, 58, 43, clay);
  pavilion(s, 15, 73, 81, 62, 28, petrol);
  pavilion(s, 86, 38, 49, 82, 60, clay);
  pavilion(s, 75, -52, 70, 62, 37, 0x9b472e);
  rainTree(s, -18, -56, 48, 37);
  rainTree(s, 57, 102, 62, 43);
  rainTree(s, -25, 93, 31, 24);
}

export function buildMonsoonLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const site = (
    name: string,
    u: number,
    x: number,
    draw: (s: Site) => void,
    branch = 0,
    yaw = 0,
  ) => {
    const s = scenicSite(
      scene,
      "monsoon-" + name,
      track,
      textures,
      environment,
      u,
      x,
      branch,
      yaw,
    );
    draw(s);
    s.finish();
  };
  const wheel = bucketWheel(textures, environment);
  const water = scenicBatch();
  site("outlet-mill", 0.507, 88, (s) => noria(s, wheel, water));
  scene.add(wheel);
  const channels = new THREE.Group();
  water.mount(channels, "monsoon-noria-water", {
    ...textures,
    concrete: textures.water,
  });
  scene.add(channels);
  const pumps = environment.animateLandmark;
  environment.animateLandmark = (time) => {
    pumps?.(time);
    wheel.rotation.x = -time * 0.32;
  };
  site("garden-main", 0.698, 0, (s) => overlandMain(s, 52), 0, 0.41);
  site("delta-main", 0.963, 0, (s) => overlandMain(s, 38), 0, -0.17);
  site("civic-gardens", 0.052, 163, (s) => skyGardens(s, 7, clay), 0, 1);
  site(
    "polder-gardens",
    0.219,
    209,
    (s) => skyGardens(s, 9, saffron),
    0,
    -0.91,
  );
  site("works-gardens", 0.244, -213, (s) => skyGardens(s, 6, clay), 0, -0.21);
  site(
    "descent-gardens",
    0.143,
    -207,
    (s) => skyGardens(s, 5, enamel),
    0,
    -0.36,
  );
  site("lock-gardens", 0.628, -148, (s) => skyGardens(s, 5, clay), 0, -0.28);
  site("garden-tiers", 0.745, 220, (s) => skyGardens(s, 8, enamel), 0, 0.1);
  site("hill-tiers", 0.759, -176, (s) => skyGardens(s, 5, saffron), 0, -0.97);
  site("headworks", 0.086, 114, headworks);
  site("intake-house", 0.105, -100, (s) =>
    floodOffice(s, 0, 0, s.deckY + 69, 58, 72),
  );
  site("penstocks", 0.158, 161, plungeWorks);
  site("valve-house", 0.194, -137, valveBridge);
  site("screen-house", 0.21, 165, screenHouse);
  site("spill-forecourt", 0.229, -90, (s) => {
    pavilion(s, 0, 0, 58, 81, 32, petrol);
    rainTree(s, 6, -67, 47, 37);
    rainTree(s, -44, 34, 32, 29);
  });
  site("green-weir", 0.26, -119, hillside);
  site("upper-regulator", 0.273, 280, (s) => surgeTank(s, 0, 0, 99, 51));
  site("inlet-tower", 0.305, -110, (s) => floodOffice(s, 0, 0, 114, 47, 71));
  for (const [i, u] of [0.343, 0.393, 0.46].entries()) {
    site("intake-gallery-" + i, u, -41, (s) => lockGalleries(s, i === 1));
  }
  site("filter-bank", 0.366, -41, scoopIntake);
  site("pressure-header", 0.422, -41, feedHeader);
  for (const [i, u] of [0.366, 0.389, 0.465, 0.524].entries()) {
    site("spill-station-" + i, u, 135, (s) => lockPier(s, i === 0 || i === 2));
  }
  site("lock-terraces", 0.519, -95, (s) => {
    pavilion(s, 0, 0, 66, 79, 43, clay);
    pavilion(s, -59, 54, 46, 87, 26, petrol);
    rainTree(s, 4, 79, 43, 33);
    rainTree(s, 12, -70, 62, 45);
  });
  site("lower-gardens", 0.554, -107, hillside);
  site("washhouse", 0.574, 104, serviceVillage);
  site("lower-orchard", 0.601, -92, (s) => {
    rainTree(s, -31, -101, 65, 52);
    rainTree(s, 18, -67, 39, 26);
    rainTree(s, 3, -15, 51, 43);
    pavilion(s, -13, 70, 81, 65, 39, petrol);
  });
  site(
    "market",
    0.658,
    112,
    (s) => {
      pavilion(s, 0, 0, 78, 105, 38, petrol);
      pavilion(s, 80, -44, 67, 50, 59, clay);
      rainTree(s, -23, 86, 59, 31);
      rainTree(s, 45, -96, 38, 34);
      rainTree(s, 81, 40, 52, 30);
    },
    0,
    0.26,
  );
  site("river-terrace", 0.682, -104, (s) => {
    pavilion(s, -31, -12, 90, 90, 35, clay);
    rainTree(s, 38, 0, 49, 33);
    rainTree(s, -11, -90, 47, 41);
    rainTree(s, -24, 66, 42, 27);
  });
  site("hillside", 0.681, 121, hillside);
  site("irrigation", 0.72, 133, (s) => {
    surgeTank(s, 0, 0, 107, 39);
    pavilion(s, 42, 101, 93, 65, 42, petrol);
    rainTree(s, -38, 55, 59, 43);
    rainTree(s, 8, 163, 53, 37);
  });
  site(
    "hill-station",
    0.779,
    -112,
    (s) => {
      floodOffice(s, 0, 0, 121, 59, 84);
      pavilion(s, 5, 82, 65, 49, 29, clay);
    },
    -1,
  );
  site("crest-gardens", 0.759, 116, hillside);
  site("balance-chamber", 0.837, 153, valveBridge, 1);
  site(
    "dam-control",
    0.939,
    -179,
    (s) => {
      floodOffice(s, 0, 0, 266, 72, 112);
      const foot = s.footing(-80, 19, 71, 122, slate);
      s.box(concrete, [-80, foot + 84, 19], [67, 168, 120]);
      s.box(glass, [-80, foot + 157, 19], [70, 32, 122]);
      s.box(petrol, [-80, foot + 175, 19], [77, 6, 129]);
      for (const z of [-38, -15, 11]) {
        s.beam(enamel, [-106, foot + 179, z], [-20, 249, z], 10);
      }
      s.box(petrol, [0, 139, -54], [55, 14, 9]);
      s.box(saffron, [0, 151, -54], [55, 7, 9]);
    },
    -1,
  );
  site("district-risers", 0.969, -210, (s) => {
    const foot = s.footing(0, 0, 125, 124, slate);
    const y = s.deckY;
    s.box(concrete, [0, (foot + y) / 2, 0], [121, y - foot, 118]);
    for (const [x, z, height, span] of [
      [-32, 14, 106, 42],
      [28, -27, 46, 57],
      [34, 33, 27, 42],
    ]) {
      const top = y + height;
      s.box(petrol, [x, y + height / 2, z], [span, height, span]);
      s.box(glass, [x, top - 9, z], [span + 2, 17, span + 2]);
      s.box(x < 0 ? clay : bone, [x, top, z], [span + 5, 6, span + 5]);
      s.box(enamel, [x + span / 2, y + height / 2, z], [4, height, 9]);
    }
    s.beam(saffron, [-32, y + 75, 14], [28, y + 38, -27], 10);
    s.beam(bone, [-32, y + 61, 14], [34, y + 19, 33], 7);
  });
  site("water-authority", 0.974, 182, (s) => {
    surgeTank(s, 0, 0, 352, 67);
    const wall = s.footing(53, 141, 84, 86, slate);
    s.box(concrete, [53, (wall + 222) / 2, 141], [82, 222 - wall, 81]);
    s.box(petrol, [53, 219, 141], [86, 27, 84]);
    s.box(saffron, [53, 230, 141], [92, 7, 91]);
    s.beam(bone, [0, 285, 0], [53, 216, 141], 16, 22);
  });
  site("distribution", 0.01, -128, districtExchange);
}
