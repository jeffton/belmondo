import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, ridge, type Ridge, type Survey } from "./relief.ts";
import type { SitePoint } from "./scenic-site.ts";
import { TERRAIN_STEP } from "./terrain-grid.ts";

const slate = 0x354849,
  cream = 0xf2dfa8,
  clay = 0xb44e2e,
  pine = 0x214635,
  glass = 0x638989,
  copper = 0xd77435,
  moss = 0x588349,
  ochre = 0xc99c5a;

function fold(s: Survey, points: Ridge) {
  ridge(
    s,
    points,
    (y, w, i) => {
      const shoulder = i % 3 === 0 ? 0.31 : 0.23;
      return [
        [-w, 90],
        [-w * 0.66, y * 0.62],
        [-w * 0.55, y * 0.67],
        [-w * 0.45, y * 0.8],
        [-w * shoulder, y * 0.83],
        [-w * 0.14, y * 0.95],
        [w * 0.1, y],
        [w * 0.42, y * 0.91],
        [w * 0.57, y * 0.7],
        [w * 0.75, y * 0.63],
        [w, 90],
      ];
    },
    [
      moss,
      0x829c49,
      0x755848,
      0x99805a,
      0x936348,
      0xa7a652,
      0x668d49,
      0x395c3d,
      0x54743e,
      0x688948,
    ],
  );
}

function highCountry(s: Survey) {
  fold(s, [
    [-2630, -1810, 401, 435],
    [-2690, -1530, 566, 479],
    [-2690, -1185, 786, 583],
    [-2735, -930, 728, 505],
    [-2710, -550, 666, 453],
    [-2680, -130, 826, 476],
    [-2750, 97, 805, 467],
    [-2670, 362, 728, 476],
    [-2675, 525, 791, 412],
    [-2760, 796, 773, 486],
    [-2820, 1220, 564, 553],
    [-2770, 1560, 476, 493],
    [-2760, 1900, 636, 481],
    [-2730, 2080, 713, 478],
    [-2710, 2360, 542, 434],
    [-2520, 2650, 430, 449],
  ]);
  fold(s, [
    [2440, -2430, 206, 327],
    [2490, -2180, 390, 343],
    [2512, -1820, 471, 385],
    [2570, -1330, 604, 455],
    [2581, -1190, 661, 450],
    [2560, -975, 563, 401],
    [2580, -513, 543, 361],
    [2680, -28, 807, 462],
    [2680, 192, 885, 487],
    [2634, 358, 750, 476],
    [2632, 544, 827, 435],
    [2640, 846, 655, 443],
    [2610, 1241, 528, 515],
    [2680, 1770, 466, 449],
  ]);
}

function skyline(s: Survey) {
  fold(s, [
    [-2530, -2490, 420, 340],
    [-2490, -2110, 583, 368],
    [-2530, -1850, 724, 319],
    [-2580, -1680, 763, 389],
    [-2580, -1490, 687, 311],
    [-2610, -1254, 582, 362],
    [-2605, -940, 579, 336],
    [-2678, -760, 658, 362],
    [-2690, -610, 669, 372],
    [-2700, -240, 529, 328],
    [-2720, 32, 517, 372],
    [-2620, 310, 689, 422],
    [-2570, 492, 733, 472],
    [-2584, 636, 640, 454],
    [-2570, 965, 537, 335],
    [-2590, 1140, 612, 342],
    [-2594, 1570, 546, 325],
    [-2686, 2110, 435, 388],
  ]);
  fold(s, [
    [3100, -2160, 218, 285],
    [3120, -1934, 362, 274],
    [3090, -1638, 428, 270],
    [3100, -1444, 411, 307],
    [3142, -1296, 487, 236],
    [3150, -1130, 474, 245],
    [3180, -804, 292, 231],
    [3250, -608, 241, 172],
    [3310, -317, 192, 112],
  ]);
}

function gable(
  s: Survey,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  roof: number,
) {
  const y = s.footing(x, z, w + 7, d + 8, 0x937759);
  const a = x - w / 2,
    b = x + w / 2,
    t = y + h,
    r = t + d * 0.28;
  s.box(cream, [x, y + h / 2, z], [w, h, d]);
  s.box(glass, [x, t - h * 0.34, z], [w + 1, h * 0.23, d + 1]);
  for (const dx of [-0.39, -0.13, 0.13, 0.39])
    s.box(cream, [x + w * dx, t - h * 0.34, z], [5, h * 0.36, d + 2]);
  s.box(roof, [x + w * 0.31, r, z - d * 0.17], [9, 23, 8]);
  s.box(slate, [x + w * 0.31, r + 12, z - d * 0.17], [12, 4, 11]);
  for (const sign of [-1, 1]) {
    const e = z + sign * d * 0.53;
    s.face(roof, [a - 3, t, e], [b + 3, t, e], [b + 3, r, z], [a - 3, r, z]);
    const g = x + (sign * w) / 2;
    s.face(cream, [g, t, z - d / 2], [g, t, z + d / 2], [g, r, z]);
  }
  return y;
}

function steeple(s: Survey, x: number, z: number) {
  const y = gable(s, x, z, 96, 46, 57, slate);
  s.box(cream, [x - 35, y + 58, z], [36, 116, 36]);
  s.box(slate, [x - 35, y + 99, z], [38, 16, 38]);
  s.box(cream, [x - 35, y + 117, z], [43, 7, 43]);
  s.drum(0x356762, [x - 35, y + 155, z], 30, 1, 73, 4);
}

function terracedFields(
  s: Survey,
  patches: [number, number, number, number, number][],
) {
  // Follow the same diagonal as the graded terrain so the crops hug every fold.
  const crop = (i: number, j: number): SitePoint => {
    const x = i * TERRAIN_STEP,
      z = j * TERRAIN_STEP;
    return [x, s.ground(x, z) + 1.2, z];
  };
  function apron(a: SitePoint, b: SitePoint) {
    s.face(0x937759, a, b, [b[0], b[1] - 2, b[2]], [a[0], a[1] - 2, a[2]]);
  }
  for (const [x, z, w, d, color] of patches) {
    for (let i = x; i < x + w; i++)
      for (let j = z; j < z + d; j++)
        s.face(
          color,
          crop(i, j + 1),
          crop(i + 1, j + 1),
          crop(i + 1, j),
          crop(i, j),
        );
    for (let i = x; i < x + w; i++) {
      const a = crop(i, z),
        b = crop(i + 1, z);
      s.beam(pine, a, b, 7, 12);
      apron(crop(i, z + d), crop(i + 1, z + d));
    }
    for (let j = z; j < z + d; j++) {
      apron(crop(x, j), crop(x, j + 1));
      apron(crop(x + w, j), crop(x + w, j + 1));
    }
  }
}

function reservoirFarms(s: Survey) {
  terracedFields(s, [
    [-76, 33, 5, 6, 0xb9b954],
    [-70, 32, 6, 8, 0x548440],
    [-75, 27, 8, 4, 0xc69b50],
    [-73, 21, 6, 5, 0x829e4a],
    [-101, 42, 7, 10, 0x829e4a],
    [-93, 40, 5, 14, 0xbda650],
    [-99, 55, 9, 7, 0xb9b954],
    [-98, 63, 12, 8, 0x719541],
    [-85, 62, 6, 9, 0xc69b50],
    [-78, 71, 7, 5, 0x9ca847],
    [-70, 73, 8, 6, 0xbeb859],
    [-61, 73, 6, 5, 0x548440],
  ]);
  gable(s, -2083, 1440, 102, 49, 39, slate);
  gable(s, -2166, 1451, 38, 53, 43, clay);
  gable(s, -2028, 1508, 74, 39, 29, clay);
}

function meadows(s: Survey) {
  terracedFields(s, [
    [-99, 77, 12, 8, 0xc0ad57],
    [-86, 77, 8, 8, 0x548440],
    [-76, 77, 6, 9, 0x9ca847],
    [-68, 80, 10, 8, 0xbfb755],
    [-57, 80, 4, 5, 0x7d9d3e],
    [-44, 84, 9, 2, 0xb6b94e],
    [-94, 87, 9, 8, 0x719541],
    [-84, 87, 14, 9, 0xc69b50],
    [-69, 92, 10, 7, 0x749e48],
    [-58, 88, 8, 9, 0xb2b556],
    [-47, 87, 12, 8, 0x528046],
    [-33, 90, 8, 5, 0xc69744],
    [-27, 82, 11, 6, 0xbabb6c],
    [-14, 78, 8, 10, 0x77994c],
    [-4, 76, 15, 8, 0xc7ac61],
  ]);
  steeple(s, -919, 1832);
  for (const [x, z, w, d, h, roof] of [
    [-794, 1830, 79, 47, 38, clay],
    [-1017, 1862, 56, 39, 41, slate],
    [-1131, 1874, 109, 42, 37, clay],
    [-748, 1927, 72, 48, 53, slate],
    [-623, 1794, 59, 39, 35, clay],
    [-1064, 1760, 89, 43, 33, clay],
    [-523, 1790, 82, 45, 33, clay],
    [-430, 1762, 74, 45, 36, slate],
    [-334, 1670, 94, 53, 43, clay],
    [-1431, 2056, 125, 48, 54, clay],
    [-1537, 2049, 30, 51, 32, slate],
  ])
    gable(s, x, z, w, d, h, roof);
}

function viaduct(s: Survey) {
  const level = 309;
  const piers = [
    [340, -2898],
    [503, -2900],
    [681, -2870],
    [869, -2790],
    [1049, -2688],
    [1237, -2581],
    [1418, -2496],
    [1609, -2452],
    [1819, -2440],
    [2011, -2438],
    [2208, -2440],
  ];
  for (const [i, [x, z]] of piers.entries()) {
    const pad = s.footing(x, z, 37, 62, slate);
    s.box(0xc8b488, [x, (pad + level) / 2, z], [27, level - pad, 49]);
    s.box(cream, [x, level - 12, z], [55, 17, 63]);
    if (i === 0) continue;
    const [a, b] = piers[i - 1];
    s.beam(slate, [a, level, b], [x, level, z], 52, 20);
    s.beam(ochre, [a, level + 9, b], [x, level + 9, z], 56, 8);
    for (const side of [-1, 1]) {
      const root = side === 1 ? [a, b] : [x, z];
      const dx = (x - a) * side,
        dz = (z - b) * side;
      s.beam(
        0xb8754a,
        [root[0], level - 78, root[1]],
        [root[0] + dx * 0.36, level - 9, root[1] + dz * 0.36],
        24,
        18,
      );
    }
  }
  for (const [x, z] of [piers[0], piers.at(-1)!]) {
    const pad = s.footing(x, z, 121, 99, slate);
    s.box(0x426563, [x, (pad + level) / 2, z], [106, level - pad + 4, 93]);
    s.box(cream, [x, level + 31, z], [95, 63, 82]);
    s.box(copper, [x, level + 65, z], [106, 12, 96]);
    s.box(slate, [x, level + 43, z], [98, 18, 85]);
  }
  for (const [x, z, w, d, h, roof] of [
    [512, -2706, 114, 52, 48, clay],
    [640, -2642, 90, 58, 43, slate],
    [772, -2600, 124, 44, 33, clay],
    [591, -2541, 104, 48, 49, clay],
    [842, -2505, 72, 49, 53, slate],
    [922, -2513, 59, 53, 38, clay],
  ])
    gable(s, x, z, w, d, h, roof);
  terracedFields(s, [
    [45, -109, 12, 8, 0xc9a452],
    [58, -107, 11, 9, 0x90ad53],
    [70, -104, 17, 8, 0xc6b958],
    [72, -95, 11, 6, 0x639544],
    [51, -100, 9, 5, 0x8caa53],
    [88, -102, 11, 8, 0x92a743],
  ]);
}

function foundry(s: Survey) {
  const pad = s.footing(0, 0, 410, 238, slate);
  s.box(0x81705d, [0, pad + 49, 0], [339, 98, 165]);
  s.box(0x3e6760, [0, pad + 96, 0], [342, 27, 176]);
  s.box(cream, [0, pad + 113, 0], [355, 9, 187]);
  for (const [x, z, h] of [
    [-126, -36, 262],
    [-64, -36, 305],
    [92, 23, 204],
  ]) {
    s.drum(slate, [x, pad + h / 2, z], 31, 17, h, 9);
    s.drum(clay, [x, pad + h - 36, z], 23, 22, 58, 9);
    s.drum(cream, [x, pad + h - 14, z], 23, 23, 16, 9);
    s.drum(slate, [x, pad + h, z], 22, 22, 10, 9);
  }
  for (const [x, z, h] of [
    [-72, 210, 151],
    [20, 210, 107],
    [104, 211, 79],
  ]) {
    const y = s.footing(x, z, 81, 81, slate);
    s.drum(ochre, [x, y + h / 2, z], 38, 36, h, 10);
    s.drum(copper, [x, y + h - 13, z], 38, 38, 18, 10);
    s.drum(cream, [x, y + h + 9, z], 39, 16, 19, 10);
    s.beam(slate, [x, y + h + 18, z], [x, pad + 99, 50], 14, 16);
  }
  s.beam(cream, [-126, pad + 187, -36], [-64, pad + 187, -36], 12, 9);
}

export function buildFaultlineCountry(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const hills = region(
    scene,
    "faultline-high-country",
    { ...textures, concrete: environment.naturalMap! },
    environment,
  );
  highCountry(hills.local(0, 0));
  skyline(hills.local(0, 0, Math.PI / 2));
  hills.finish();
  const valley = region(scene, "faultline-lowland", textures, environment);
  viaduct(valley.local(0, 0));
  valley.finish();
  const township = region(scene, "faultline-crofts", textures, environment);
  meadows(township.local(0, 0));
  township.finish();
  const farms = region(
    scene,
    "faultline-reservoir-farms",
    textures,
    environment,
  );
  reservoirFarms(farms.local(0, 0));
  farms.finish();
  const copperworks = region(
    scene,
    "faultline-rim-smelter",
    textures,
    environment,
  );
  foundry(copperworks.local(2197, -146, 0.11));
  copperworks.finish();
}
