import type * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { buildCinderSiphons } from "./cinder-siphons.ts";
import { scenicSite, type SitePoint } from "./scenic-site.ts";

type Site = ReturnType<typeof scenicSite>;
const clinker = 0x5c4950,
  oxide = 0xac523d,
  iron = 0x393746,
  pumice = 0xd4a079;
const enamel = 0xffe6bc,
  rust = 0xd15d38,
  dark = 0x322d3b;

function spill(site: Site, a: SitePoint, b: SitePoint, reach: number) {
  const lip = (fraction: number, along: number): SitePoint => {
    const t = 0.48 + 0.23 * along;
    return [
      a[0] + (b[0] - a[0]) * t + reach * fraction,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
  };
  const flow = [
    [0, 0, 1, 0],
    [0.24, 0.12, 0.86, 0.07],
    [0.37, 0.51, 0.56, -0.13],
    [0.68, 0.67, 0.78, -0.08],
    [1, 1, 1.26, 0.28],
  ].map(([fraction, drop, width, shift]) =>
    [-1, -0.68, -0.2, 0.16, 0.83, 1].map((edge) => {
      const p = lip(fraction, edge * width + shift);
      const floor = site.ground(p[0], p[2]) - 14;
      p[1] += (floor - p[1]) * drop;
      return p;
    }),
  );
  for (let i = 1; i < flow.length; i++) {
    const top = flow[i - 1],
      base = flow[i];
    const crust = [
      oxide,
      { lit: 0xc83b1c },
      { lit: i === 1 ? 0xffdf7c : 0xffa53a },
      { lit: 0xee5c21 },
      oxide,
    ];
    for (const [j, color] of crust.entries()) {
      site.face(color, top[j], top[j + 1], base[j + 1], base[j]);
    }
    for (const edge of [0, 5]) {
      const behind = ([x, y, z]: SitePoint): SitePoint => [x - reach, y, z];
      site.face(
        clinker,
        top[edge],
        base[edge],
        behind(base[edge]),
        behind(top[edge]),
      );
    }
  }
}

// Each cross-section runs from a broken toe through an exposed bed of tuff
// to the long dip slope. The bed stays continuous across displaced blocks.
function escarpment(
  site: Site,
  run: number,
  crest: SitePoint[],
  bed: number,
  pours: [number, number][] = [],
) {
  const melt = pours.length > 0;
  const sections = crest.map(([x, h, z], i) => {
    const lip = x + run * 0.09;
    const seam = Math.max(
      site.ground(lip, z) + 7,
      site.deckY + bed + 0.12 * z + 0.09 * h,
    );
    const y = Math.max(site.deckY + h, seam + 10 + h * 0.25);
    const back = x + run;
    const joint = i % 2 === 0 ? -3 : 4;
    const bank = Math.sign(run);
    const thickness = (melt ? 3 : 2) + 2.4 * Math.sin(0.081 * z);
    return [
      [x, Math.min(site.ground(x, z) - 48, seam - 38), z],
      [lip, seam - 5, z + joint],
      [lip + bank * 4, seam, z + joint],
      [lip + bank * 1.5, seam + Math.max(0.4, thickness), z + joint],
      [x + run * 0.1 + bank * joint, y - 4, z + 7],
      [x + run * 0.32, y, z + 12],
      [back, Math.min(y, site.ground(back, z)) - 65, z],
    ] as SitePoint[];
  });
  const basalt = [clinker, oxide, pumice, 0x56434b, 0x997861, clinker];
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    for (let j = 0; j < basalt.length; j++) {
      const glow = melt && j === 2 && i > 1 && i < sections.length - 1;
      const tint = glow ? { lit: i === 3 ? 0xff9d46 : 0xf4632b } : basalt[j];
      site.face(tint, a[j], b[j], b[j + 1]);
      site.face(j === 3 ? 0x64525a : tint, a[j], b[j + 1], a[j + 1]);
    }
  }
  for (const [i, reach] of pours) {
    spill(site, sections[i][2], sections[i + 1][2], -Math.sign(run) * reach);
  }
  for (const a of [sections[0], sections.at(-1)!]) {
    for (let j = 1; j < a.length - 1; j++)
      site.face(j === 2 ? oxide : clinker, a[0], a[j], a[j + 1]);
  }
}

// Columnar joints fan out from a common cooling plane. Each organ pipe retains
// its own lip and fractured head instead of a uniform cylinder cap.
function basaltFan(site: Site, lean: number, heads: SitePoint[]) {
  for (const [x, h, z] of heads) {
    const y = Math.max(site.deckY + h, site.ground(x, z) + 0.4 * h);
    const radius = 9 + h * 0.11;
    const top: SitePoint[] = [],
      joint: SitePoint[] = [],
      bottom: SitePoint[] = [];
    const strata = 0.36 + 0.22 * Math.cos(z * 0.07);
    for (let i = 0; i < 6; i++) {
      const t = (i * Math.PI) / 3 + lean + z * 0.014,
        dx = radius * Math.cos(t),
        dz = radius * Math.sin(t);
      const xx = x + dx * 1.14,
        zz = z + dz * 1.55;
      const foot = site.ground(xx, zz);
      bottom.push([xx, Math.min(y - 45, foot - 22), zz]);
      joint.push([
        x + dx + lean * h * 0.52,
        foot + (y - foot) * strata + dx * 0.45,
        z + dz * 1.28,
      ]);
      top.push([
        x + dx * 0.61 + lean * h,
        y + dx * 0.75 + dz * 0.34,
        z + dz * 0.69 + h * 0.22,
      ]);
    }
    const crown: SitePoint = [x + lean * h, y + radius * 0.58, z + h * 0.22];
    for (let i = 0; i < 6; i++) {
      const j = (i + 1) % 6;
      site.face(
        i === 1 ? 0x956b57 : clinker,
        bottom[i],
        bottom[j],
        joint[j],
        joint[i],
      );
      site.face(
        [0x956b57, 0x453944, 0x866764, 0xac725d, 0x53434f, 0x6a5557][i],
        joint[i],
        joint[j],
        top[j],
      );
      site.face(i === 4 ? oxide : 0x705256, joint[i], top[j], top[i]);
      site.face(i === 2 ? 0xb07d5f : 0x80625a, crown, top[i], top[j]);
    }
  }
}

function coldTower(site: Site, x: number, z: number, r: number) {
  const ground = site.footing(x, z, 2 * r, 2 * r, clinker);
  const local = (radius: number, i: number, y: number): SitePoint => {
    const t = (i * Math.PI) / 8;
    return [
      x + r * radius * Math.cos(t),
      ground + y * r,
      z + r * radius * Math.sin(t),
    ];
  };
  const throat = [
    [1, 0.42],
    [0.83, 0.74],
    [0.59, 1.56],
    [0.53, 2.1],
    [0.57, 2.64],
    [0.63, 2.9],
    [0.66, 3.05],
    [0.58, 3.05],
    [0.5, 2.7],
  ];
  const tint = [
    0xa1776b,
    enamel,
    0xdec4ae,
    enamel,
    rust,
    enamel,
    clinker,
    iron,
  ];
  for (let i = 0; i < 16; i++) {
    site.beam(clinker, local(1, i, 0), local(1, i + 1, 0.45), r * 0.086);
    site.beam(clinker, local(1, i + 1, 0), local(1, i, 0.45), r * 0.086);
    for (let j = 1; j < throat.length; j++) {
      const [a, y] = throat[j - 1],
        [b, h] = throat[j];
      site.face(
        tint[j - 1],
        local(a, i, y),
        local(a, i + 1, y),
        local(b, i + 1, h),
        local(b, i, h),
      );
    }
  }
  site.drum(iron, [x, ground + r * 0.25, z], r * 0.85, r * 0.82, r * 0.5, 16);
}

function inductionKiln(site: Site, r: number) {
  const { footing, box, beam, face, drum } = site;
  const pad = footing(0, 0, r * 2.35, r * 1.72, dark);
  const y = pad + r * 1.4;
  const ring = (radius: number, z: number, i: number): SitePoint => {
    const a = (i * Math.PI) / 8;
    return [r * radius * Math.cos(a), y + r * radius * Math.sin(a), r * z];
  };
  box(iron, [0, pad + 8, 0], [r * 2.3, 17, r * 1.68]);
  for (const d of [-1, 1]) {
    beam(enamel, [d * r, pad, 0], [d * r * 0.62, y, 0], r * 0.23, r);
    beam(
      rust,
      [d * r, pad + 14, -r * 0.65],
      [d * r * 0.72, y - r * 0.5, -r * 0.65],
      8,
    );
  }
  const rings = [
    [0.56, 0.73],
    [1, 0.19],
    [1, -0.73],
    [1.04, -0.85],
    [0.84, -0.85],
    [0.7, -0.36],
    [0.41, -0.25],
  ];
  const shell = [oxide, iron, rust, enamel, dark, { lit: 0xc8441d }];
  for (let i = 0; i < 16; i++) {
    const point = (j: number, d: number) =>
      ring(rings[j][0], rings[j][1], i + d);
    for (const [j, color] of shell.entries())
      face(color, point(j, 0), point(j, 1), point(j + 1, 1), point(j + 1, 0));
    face(clinker, point(0, 0), point(0, 1), ring(0, 0.73, 0));
    face({ lit: 0xffac47 }, point(6, 0), point(6, 1), ring(0, -0.25, 0));
  }
  for (const d of [-0.48, -0.24, 0, 0.24, 0.48]) {
    const half = Math.sqrt(0.75 ** 2 - d ** 2) * r;
    box(dark, [r * d, y, -r * 0.48], [r * 0.105, 2 * half, 6]);
  }
  const top = y + r * 1.76;
  drum(iron, [0, top - r * 0.68, r * 0.33], r * 0.32, r * 0.21, r * 1.36, 10);
  drum(enamel, [0, top - 9, r * 0.33], r * 0.24, r * 0.24, 11, 10);
  drum(rust, [0, top, r * 0.33], r * 0.29, r * 0.3, 9, 10);
  drum(dark, [0, top + 5, r * 0.33], r * 0.22, r * 0.22, 4, 10);
  const x = r * 0.96,
    z = r * 0.51;
  steamMain(
    site,
    [
      [x, pad + 12, z],
      [x, top - 28, z],
      [0, top - 28, z],
    ],
    8,
  );
  site.finish();
}

function steamMain(site: Site, path: SitePoint[], diameter: number) {
  for (let i = 1; i < path.length; i++) {
    site.beam(enamel, path[i - 1], path[i], diameter);
    site.box(rust, path[i], [diameter + 1.6, diameter + 1.6, diameter + 1.6]);
  }
}

function pipeTrestle(site: Site, span: number, height: number) {
  const { footing, box, beam } = site;
  const y = site.deckY + height;
  for (const z of [-span, 0, span]) {
    const base = footing(0, z, 31, 16, clinker);
    for (const s of [-1, 1]) {
      beam(enamel, [s * 13, base, z], [s * 7, y, z], 5, 7);
      beam(rust, [s * 10, base + (y - base) * 0.3, z], [-s * 7, y, z], 2.7);
    }
    box(dark, [0, y, z], [31, 6, 13]);
  }
  for (const s of [-1, 1]) {
    const x = s * 7;
    steamMain(
      site,
      [
        [x, site.ground(x, -span - 12) - 8, -span - 12],
        [x, y + 7, -span - 12],
        [x, y + 7, span + 12],
        [x, site.ground(x, span + 12) - 8, span + 12],
      ],
      8,
    );
    box(rust, [s * 12, y + 4, 0], [2, 4, 2 * span + 7]);
    for (const z of [-span, 0, span]) box(rust, [x, y + 7, z], [9.4, 9.4, 4]);
  }
  box(dark, [0, y + 14, span], [28, 6, 23]);
  box(rust, [0, y + 20, span], [20, 6, 21]);
  box(iron, [0, y + 26, span], [21, 6, 22]);
  box(enamel, [0, y + 30, span], [26, 3, 25]);
}

function flashPlant(site: Site) {
  const { box, footing, drum, beam } = site;
  const y = footing(0, 0, 50, 123, iron);
  box(clinker, [0, y + 2, 0], [52, 4, 126]);
  const drumHeight = [48, 78, 56];
  for (let i = 0; i < 3; i++) {
    const z = (i - 1) * 38,
      h = drumHeight[i];
    drum(iron, [3, y + 10, z], 16, 11, 12);
    drum(enamel, [3, y + 11 + h / 2, z], 12, 12, h - 10, 12);
    drum(rust, [3, y + h - 4, z], 12.4, 12.4, 7, 12);
    drum(pumice, [3, y + h + 5, z], 12, 5, 8, 12);
    drum(iron, [3, y + h + 10, z], 5, 5, 3);
    steamMain(
      site,
      [
        [3, y + h + 10, z],
        [-18, y + h + 10, z],
        [-18, y + 13, z],
      ],
      5,
    );
  }
  box(rust, [-18, y + 13, 0], [9, 9, 119]);
  for (const z of [-52, 18, 53]) box(iron, [-18, y + 6, z], [12, 9, 6]);
  for (const z of [-20, 20]) {
    for (const x of [-14, 16]) {
      beam(iron, [x, y + 3, z], [x, y + 42, z], 4);
      beam(rust, [x, y + 7, z], [-x, y + 40, z], 2.7);
    }
    box(enamel, [1, y + 43, z], [40, 4, 8]);
  }
  box(dark, [15, y + 42, 0], [9, 7, 79]);
  box(rust, [15, y + 46, 0], [10, 2, 80]);
}

export function buildCinderlineLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const stone = { ...textures, concrete: environment.naturalMap! };
  const works = { ...textures, concrete: textures.paint };
  const place = (name: string, u: number, x: number, b = 0) =>
    scenicSite(scene, "cinder-" + name, track, stone, environment, u, x, b);
  const factory = (name: string, u: number, x: number, b = 0, yaw = 0) =>
    scenicSite(
      scene,
      "cinder-" + name,
      track,
      works,
      environment,
      u,
      x,
      b,
      yaw,
    );

  buildCinderSiphons(scene, works, environment);

  inductionKiln(factory("slag-kiln", 0.619, -118, 0, -0.91), 46);
  inductionKiln(factory("clinker-kiln", 0.895, -131, -1, -0.19), 36);
  inductionKiln(factory("return-kiln", 0.962, -113, 0, -0.63), 46);
  inductionKiln(factory("finishing-kiln", 0.976, -128, 0, -0.65), 38);

  const crack = place("hanging-rim", 0.073, 95);
  escarpment(
    crack,
    106,
    [
      [31, 23, -119],
      [-17, 37, -61],
      [2, 89, -8],
      [-19, 53, 24],
      [3, 42, 76],
      [15, 16, 130],
    ],
    16,
  );
  crack.finish();
  const rift = place("red-beds", 0.087, -72);
  escarpment(
    rift,
    -116,
    [
      [2, 18, -164],
      [16, 47, -89],
      [-6, 39, -42],
      [8, 58, -6],
      [0, 62, 47],
      [18, 37, 77],
      [3, 23, 144],
    ],
    18,
  );
  rift.finish();

  const ash = place("ash-crown-toe", 0.145, 48);
  escarpment(
    ash,
    63,
    [
      [25, 45, -112],
      [-8, 67, -49],
      [3, 78, -15],
      [-11, 61, 23],
      [-15, 45, 68],
      [-17, 83, 115],
    ],
    26,
  );
  basaltFan(ash, 0.13, [
    [3, 47, -72],
    [8, 74, -46],
    [6, 55, -24],
    [2, 34, -8],
  ]);
  ash.finish();

  const high = place("eastern-buttress", 0.137, -86);
  basaltFan(high, 0.22, [
    [5, 48, -92],
    [14, 63, -74],
    [-19, 96, -46],
    [-30, 141, -16],
    [11, 75, 4],
    [-8, 118, 36],
    [6, 82, 62],
    [-8, 51, 84],
  ]);
  high.finish();
  const heat = place("magma-dike", 0.174, -42);
  escarpment(
    heat,
    -88,
    [
      [-14, 41, -96],
      [3, 52, -61],
      [6, 65, -32],
      [-8, 86, -10],
      [-3, 55, 18],
      [1, 68, 53],
      [-4, 70, 94],
    ],
    27,
    [[3, 25]],
  );
  heat.finish();
  const intake = factory("hot-intake", 0.175, 63);
  pipeTrestle(intake, 49, 81);
  intake.finish();

  const joint = place("fracture-fan", 0.209, 54);
  basaltFan(joint, -0.18, [
    [1, 32, -89],
    [7, 49, -69],
    [2, 58, -40],
    [21, 97, -13],
    [22, 104, 17],
    [2, 41, 20],
    [9, 74, 45],
    [8, 39, 71],
  ]);
  joint.finish();

  const crown = place("ash-veil", 0.207, -40);
  escarpment(
    crown,
    -33,
    [
      [-12, 43, -112],
      [4, 53, -77],
      [2, 61, -51],
      [-12, 70, -22],
      [-7, 39, 3],
      [2, 42, 23],
    ],
    26,
  );
  crown.finish();
  const bed = place("iron-bastion", 0.252, 60);
  escarpment(
    bed,
    78,
    [
      [8, 92, -123],
      [-11, 67, -62],
      [-18, 76, -26],
      [4, 58, 14],
      [-9, 53, 48],
      [-21, 38, 86],
      [8, 44, 132],
    ],
    33,
  );
  bed.finish();
  const outlet = place("valley-sill", 0.276, -69);
  basaltFan(outlet, 0.14, [
    [0, 19, -64],
    [-10, 37, -38],
    [-9, 31, -12],
    [-20, 62, 13],
    [-8, 50, 32],
    [3, 21, 52],
  ]);
  escarpment(
    outlet,
    -74,
    [
      [5, 18, -87],
      [19, 31, -45],
      [2, 29, 6],
      [9, 26, 34],
      [1, 11, 75],
    ],
    11,
  );
  outlet.finish();

  const screen = place("caldera-flank", 0.313, 97);
  escarpment(
    screen,
    156,
    [
      [13, 25, -171],
      [21, 91, -78],
      [-6, 110, -26],
      [-23, 57, 38],
      [-8, 75, 88],
      [17, 33, 160],
    ],
    18,
  );
  screen.finish();
  const plant = factory("cooling-basin", 0.353, -112);
  coldTower(plant, 0, -12, 47);
  coldTower(plant, 9, 87, 32);
  const y = plant.footing(46, 45, 18, 174, clinker);
  for (const x of [42, 51]) {
    steamMain(
      plant,
      [
        [x, y, -36],
        [x, y + 18, -36],
        [x, y + 18, 108],
        [x, y, 108],
      ],
      6,
    );
    plant.box(iron, [x, y + 8, 45], [9, 17, 7]);
  }
  plant.finish();
  const lip = place("inner-caldera", 0.375, 89);
  escarpment(
    lip,
    133,
    [
      [18, 19, -180],
      [-17, 51, -119],
      [-8, 57, -84],
      [-24, 32, -35],
      [11, 77, 6],
      [1, 61, 66],
      [-4, 87, 118],
      [25, 67, 165],
      [3, 51, 196],
    ],
    22,
  );
  lip.finish();

  const tuff = place("sheared-apron", 0.421, -72);
  escarpment(
    tuff,
    -165,
    [
      [3, 18, -192],
      [-8, 42, -116],
      [15, 59, -68],
      [-3, 32, 1],
      [9, 77, 48],
      [-21, 72, 86],
      [8, 31, 124],
      [1, 13, 157],
    ],
    10,
    [
      [1, 24],
      [3, 17],
    ],
  );
  tuff.finish();

  const crag = place("broken-shoulder", 0.477, -141);
  escarpment(
    crag,
    -188,
    [
      [16, 7, -152],
      [27, 38, -88],
      [2, 87, -30],
      [-36, 81, 12],
      [13, 40, 58],
      [27, 53, 94],
      [7, 3, 142],
    ],
    6,
  );
  crag.finish();
  const ledge = place("runout-cliff", 0.587, -121);
  escarpment(
    ledge,
    -130,
    [
      [4, -33, -192],
      [-5, -22, -137],
      [8, 4, -78],
      [13, 13, -13],
      [26, 33, 55],
      [-2, 19, 100],
      [-11, 7, 132],
    ],
    -18,
  );
  ledge.finish();

  const kiln = place("brittle-crust", 0.644, -78);
  basaltFan(kiln, 0.1, [
    [8, 28, -62],
    [-13, 63, -34],
    [2, 60, -11],
    [13, 39, 14],
    [-13, 80, 40],
    [-2, 67, 72],
    [7, 45, 95],
  ]);
  kiln.finish();

  const outletPipe = factory("flash-separation", 0.696, 75);
  flashPlant(outletPipe);
  outletPipe.finish();

  const flank = place("mantle", 0.702, -101);
  escarpment(
    flank,
    -90,
    [
      [23, 67, -135],
      [-5, 99, -80],
      [6, 136, -45],
      [31, 74, 7],
      [-13, 123, 36],
      [8, 137, 78],
      [27, 58, 115],
    ],
    49,
  );
  flank.finish();
  const vent = place("southern-scarp", 0.738, -77);
  escarpment(
    vent,
    -139,
    [
      [13, 38, -166],
      [-4, 76, -108],
      [14, 58, -68],
      [-3, 93, 0],
      [6, 70, 32],
      [0, 61, 102],
      [9, 79, 158],
    ],
    23,
    [
      [1, 33],
      [3, 31],
    ],
  );
  basaltFan(vent, 0.09, [
    [0, 36, 39],
    [3, 57, 69],
    [-2, 81, 91],
    [-11, 112, 113],
    [6, 57, 139],
  ]);
  vent.finish();

  const ravine = place("gorge-organ", 0.804, -80, -1);
  basaltFan(ravine, 0.12, [
    [-7, 41, -105],
    [6, 74, -77],
    [-4, 97, -52],
    [-9, 88, -24],
    [0, 32, -6],
    [10, 43, 9],
    [-11, 92, 42],
    [8, 72, 64],
    [11, 41, 87],
  ]);
  escarpment(
    ravine,
    -62,
    [
      [3, 18, -109],
      [19, 30, -66],
      [12, 41, -10],
      [3, 30, 33],
      [-6, 21, 81],
    ],
    15,
  );
  ravine.finish();
  const lift = factory("pressure-lift", 0.822, 95, -1);
  pipeTrestle(lift, 67, 61);
  lift.finish();
  const rim = place("sunset-flow", 0.826, 77, 1);
  escarpment(
    rim,
    104,
    [
      [3, 36, -151],
      [2, 49, -98],
      [-22, 25, -35],
      [-9, 58, 21],
      [14, 69, 62],
      [-19, 39, 88],
      [4, 13, 157],
    ],
    11,
  );
  basaltFan(rim, -0.18, [
    [8, 87, -77],
    [11, 118, -39],
    [-5, 57, -15],
    [13, 84, 31],
    [0, 42, 57],
  ]);
  rim.finish();
  const ridge = place("fault-step", 0.859, -82, -1);
  escarpment(
    ridge,
    -92,
    [
      [9, 26, -129],
      [20, 39, -71],
      [8, 107, -39],
      [-8, 132, -5],
      [27, 61, 43],
      [17, 51, 83],
      [-12, 23, 135],
    ],
    29,
    [
      [2, 25],
      [4, 32],
    ],
  );
  ridge.finish();

  const gap = place("folded-wall", 0.881, 75, 1);
  escarpment(
    gap,
    88,
    [
      [18, 17, -135],
      [-8, 24, -78],
      [12, 51, -54],
      [-5, 69, -10],
      [3, 39, 27],
      [21, 46, 57],
      [-10, 24, 95],
    ],
    8,
  );
  gap.finish();
  const returnWorks = factory("return-stack", 0.918, -96);
  coldTower(returnWorks, 0, 0, 39);
  const pit = returnWorks.footing(9, -73, 49, 44, clinker);
  returnWorks.box(rust, [9, pit + 11, -73], [48, 22, 44]);
  returnWorks.box(dark, [9, pit + 24, -73], [47, 5, 41]);
  returnWorks.box(enamel, [9, pit + 28, -73], [51, 4, 47]);
  for (const x of [1, 17])
    steamMain(
      returnWorks,
      [
        [x, pit + 30, -72],
        [x, pit + 42, -72],
        [x, pit + 42, -14],
      ],
      6,
    );
  returnWorks.finish();
  const coast = place("furnace-shore", 0.946, 88);
  escarpment(
    coast,
    151,
    [
      [2, 9, -196],
      [-5, 29, -112],
      [12, 59, -51],
      [-24, 39, -4],
      [7, 66, 34],
      [1, 51, 99],
      [-8, 14, 144],
    ],
    12,
  );
  coast.finish();
}
