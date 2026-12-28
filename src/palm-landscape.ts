import * as THREE from "three";
import type { Track } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import { PalmFacets } from "./palm-facets.ts";

type Pair = [number, number];
type Local = [number, number, number];
type Course = [
  rise: number,
  width: number,
  depth: number,
  tint: number,
  edge?: number,
  slide?: number,
];
type Site = ReturnType<typeof plot>;
const cream = 0xffe6b4,
  shell = 0xe9c99c,
  rust = 0xa34b41,
  coral = 0xf66b4d;
const glass = 0x397985,
  teal = 0x488b8a,
  deep = 0x233d48;
const island: Local[] = [
  [-1, 7, -0.34],
  [-0.66, 28, -0.48],
  [-0.53, 19, -0.84],
  [-0.32, 2, -1],
  [0.08, 14, -0.86],
  [0.48, 31, -0.9],
  [0.9, 7, -0.55],
  [1, 16, 0.22],
  [0.47, 6, 0.86],
  [-0.24, 26, 1],
  [-0.63, 3, 0.75],
  [-0.9, 20, 0.59],
];
const ellipse: Pair[] = Array.from({ length: 10 }, (_, i) => [
  Math.cos((i * Math.PI) / 5),
  Math.sin((i * Math.PI) / 5),
]);
const terrace: Pair[] = [
  [-1, -0.58],
  [-0.72, -0.9],
  [0.16, -1],
  [0.8, -0.81],
  [1, -0.45],
  [1, 0.72],
  [0.58, 1],
  [-1, 0.91],
];

function plot(
  mesh: PalmFacets,
  track: Track,
  env: EnvironmentSurface,
  u: number,
  offset: number,
  branch = 0,
) {
  const f = track.frame(u * track.length, branch);
  const bearing = Math.atan2(f.tangent.x, f.tangent.z);
  const right = new THREE.Vector3(Math.cos(bearing), 0, -Math.sin(bearing));
  const origin = f.p.clone().addScaledVector(right, offset);
  const along = new THREE.Vector3(-right.z, 0, right.x);
  const p = (x: number, y: number, z: number) =>
    origin
      .clone()
      .addScaledVector(right, x)
      .addScaledVector(along, z)
      .setY(origin.y + y);
  const ground = (x: number, z: number) => {
    const v = p(x, 0, z);
    return env.heightAt(v.x, v.z) - origin.y;
  };

  function courses(
    plan: Pair[],
    center: Local,
    rows: Course[],
    grounded = false,
  ) {
    const [cx, cy, cz] = center;
    function ring([y, rx, rz, , , sweep = 0]: Course, foot: boolean) {
      return plan.map(([x, z]) => {
        const a = cx + x * rx + sweep,
          b = cz + z * rz;
        return p(a, foot ? Math.min(cy + y, ground(a, b) - 4) : cy + y, b);
      });
    }
    let lower = ring(rows[0], grounded);
    for (const row of rows.slice(1)) {
      const upper = ring(row, false);
      for (let j = 0; j < plan.length; j++) {
        const k = (j + 1) % plan.length;
        const tint =
          plan[j][0] + plan[k][0] < -0.5
            ? 0.68
            : plan[j][1] + plan[k][1] < 0
              ? 0.9
              : 1;
        mesh.quad(
          lower[j],
          lower[k],
          upper[k],
          upper[j],
          shade(row[3], tint),
          shade(row[4] ?? row[3], tint),
        );
      }
      lower = upper;
    }
    for (let i = 2; i < lower.length; i++)
      mesh.triangle(
        lower[0],
        lower[i - 1],
        lower[i],
        rows.at(-1)![4] ?? rows.at(-1)![3],
      );
  }

  return { mesh, p, ground, courses };
}

const tint = new THREE.Color();
function shade(rgb: number, weight: number) {
  return tint.setHex(rgb).multiplyScalar(weight).getHex();
}

// A bent trunk and a folded fan. The crown is readable in silhouette at the crest.
function palm({ mesh, p }: Site, [x, y, z]: Local, size: number, lean: number) {
  const base = p(x, y - 1.6, z);
  const knee = p(x + lean * 0.24, y + size * 0.51, z + size * 0.04);
  const crown = p(x + lean, y + size, z + size * 0.075);
  const pole = (a: THREE.Vector3, r: number) =>
    [
      [r, r],
      [-r, r],
      [-r, -r],
      [r, -r],
    ].map(([dx, dz]) => a.clone().add(new THREE.Vector3(dx, 0, dz)));
  const [foot, bend, head] = [
    pole(base, size * 0.04),
    pole(knee, size * 0.027),
    pole(crown, size * 0.021),
  ];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    mesh.quad(foot[i], foot[j], bend[j], bend[i], 0x604a37, 0xaa8451);
    mesh.quad(bend[i], bend[j], head[j], head[i], 0xaa8451, 0x554634);
  }
  for (let i = 0; i < 7; i++) {
    const a = lean + (i * 2 * Math.PI) / 7;
    const leaf = (reach: number, side: number, h: number) =>
      crown
        .clone()
        .add(
          new THREE.Vector3(
            Math.cos(a) * reach - Math.sin(a) * side,
            h,
            Math.sin(a) * reach + Math.cos(a) * side,
          ).multiplyScalar(size),
        );
    const el = leaf(0.26, -0.136, 0.14),
      er = leaf(0.29, 0.13, 0.08);
    const tip = leaf(i % 2 ? 0.56 : 0.69, 0.08, i % 2 ? -0.21 : -0.12);
    const vein = leaf(0.34, 0, 0.19);
    mesh.triangle(crown, el, vein, 0x2a5a46, 0x728a47);
    mesh.triangle(crown, vein, er, 0x26533b, 0x74984c);
    mesh.triangle(el, vein, tip, i % 2 ? 0x9ca747 : 0x659952, 0x285846);
    mesh.triangle(vein, er, tip, i % 2 ? 0x54783b : 0x33684c, 0x22433e);
  }
}

function sail(
  { mesh, p }: Site,
  floor: number,
  corners: Local[],
  cloth: number,
) {
  const anchors = corners.map(([x, y, z]) => {
    const tip = p(x, floor + y, z);
    const section = (h: number, r: number) =>
      [
        [r, r],
        [-r, r],
        [-r, -r],
        [r, -r],
      ].map(([dx, dz]) => p(x + dx, h, z + dz));
    const base = section(floor - 0.3, 1.32),
      head = section(floor + y, 0.6);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      mesh.quad(
        base[i],
        base[j],
        head[j],
        head[i],
        deep,
        i % 2 ? shell : cream,
      );
    }
    mesh.quad(head[0], head[1], head[2], head[3], cream);
    return tip;
  });
  const center = anchors
    .reduce((v, a) => v.add(a), new THREE.Vector3())
    .multiplyScalar(0.25);
  center.y -= 10;
  for (let i = 0; i < 4; i++) {
    const a = anchors[i],
      b = anchors[(i + 1) % 4];
    const mid = a.clone().lerp(b, 0.5).lerp(center, 0.18);
    mid.y -= 3;
    const ac = a.clone().lerp(center, 0.14),
      bc = b.clone().lerp(center, 0.14),
      mc = mid.clone().lerp(center, 0.14);
    for (const [x, y, u, v] of [
      [a, mid, ac, mc],
      [mid, b, mc, bc],
    ]) {
      mesh.quad(x, y, v, u, rust, coral);
      mesh.triangle(u, v, center, i % 2 ? cloth : shade(cloth, 0.7), cream);
    }
  }
}

function lido(
  site: Site,
  floor: number,
  length: number,
  peak: number,
  cloth: number,
  reverse: boolean,
) {
  const d = reverse ? -1 : 1;
  site.courses(
    terrace,
    [0, floor, 0],
    [
      [-7, 36, length, 0],
      [-4, 33, length * 0.99, 0x64776c, 0xa59c78],
      [-2, 34, length, deep, glass],
      [0, 34, length, coral, cream],
    ],
    true,
  );
  sail(
    site,
    floor,
    [
      [-25, 27, -d * length * 0.48],
      [18, peak, -d * length * 0.73],
      [27, 19, d * length * 0.45],
      [-19, peak * 0.74, d * length * 0.72],
    ],
    cloth,
  );
  palm(site, [-17, floor, -d * length * 0.74], 24, 4);
  palm(site, [-7, floor, -d * length * 0.8], 31, 5);
  palm(site, [15, floor, d * length * 0.69], 19, -3);
}

function hotel(
  site: Site,
  [x, y, z]: Local,
  w: number,
  d: number,
  floors: number,
  slide: number,
  trim: number,
) {
  const tiers: Course[] = [
    [-11, w * 1.12, d * 1.1, 0],
    [-3, w * 1.1, d * 1.08, 0x5a766c, 0x98a487],
    [0, w, d, deep, teal],
  ];
  for (let i = 0; i < floors; i++) {
    const base = 14 * i;
    const width = w - i * 1.65;
    const shift = slide * i;
    tiers.push(
      [base + 3, width, d, shell, cream, shift],
      [base + 4, width - 4, d - 4, 0x70695c, deep, shift],
      [base + 12, width - 4, d - 4, teal, deep, shift],
      [base + 14, width, d, trim, trim, shift],
    );
  }
  const top = floors * 14;
  tiers.push([
    top + 2,
    w - floors * 1.65,
    d,
    cream,
    shell,
    slide * (floors - 1),
  ]);
  site.courses(terrace, [x, y, z], tiers, true);
}

function headland(
  { ground, p, mesh }: Site,
  width: number,
  depth: number,
  top: number,
  lean: number,
) {
  // Broken bedding planes cut diagonally across the limestone. The cap
  // closes around a level core for the beacon, belvedere or sundeck.
  const ledges = island.map(([x, notch, z]) => {
    const foot = Math.min(ground(x * width, z * depth) - 6, top - 66);
    const fault = top - notch - 17 - z * 8;
    const shelf = 0.8 + notch * 0.005;
    const strata = (y: number, k: number, dx: number) =>
      p(x * width * k + lean * dx, y, z * depth * k);
    return [
      strata(foot, 1, 0),
      strata(fault - 6, shelf, 0.38),
      strata(fault, shelf - 0.11, 0.47),
      strata(fault + 4, shelf - 0.08, 0.49),
      strata(top - notch * 0.45 - 4, shelf - 0.18, 0.8),
      strata(top - notch * 0.45, shelf - 0.2, 0.88),
      strata(top, 0.45, 1),
    ];
  });
  const facets = [
    [0x526862, 0xbca479],
    [0xb69b77, 0x765d4f],
    [0x795b49, 0xbaa37c],
    [0xb6a17e, 0xe6ca96],
    [0x44583e, 0x315c46],
    [0x417456, 0x94a656],
  ];
  for (let j = 0; j < ledges.length; j++) {
    const a = ledges[j],
      b = ledges[(j + 1) % ledges.length];
    const exposure = 0.5 + island[j][1] * 0.015;
    for (const [k, [base, rim]] of facets.entries()) {
      mesh.quad(
        a[k],
        b[k],
        b[k + 1],
        a[k + 1],
        shade(base, exposure),
        shade(rim, exposure),
      );
    }
    mesh.triangle(a.at(-1)!, b.at(-1)!, p(lean, top, 0), 0x92a452, 0x829342);
  }
}

function thicket(
  site: Site,
  at: Local,
  width: number,
  height: number,
  grounded = false,
) {
  const [x, y, z] = at;
  const leaves = [
    [-0.22, -0.47, 0.75],
    [0.09, 0.25, 1],
    [-0.13, 0.77, 0.58],
  ];
  for (const [dx, dz, b] of leaves) {
    site.courses(
      ellipse,
      [x + dx * width, y, z + dz * width],
      [
        [-2, width * 0.27, width * 0.34, 0],
        [height * b * 0.53, width * 0.45, width * 0.66, 0x234d41, 0x47724b],
        [height * b, width * 0.26, width * 0.44, 0x588250, 0x8e9f4d],
      ],
      grounded,
    );
  }
}

function lightHouse(site: Site, y: number, scale: number) {
  const rows: Course[] = [
    [0, 24, 24, 0],
    [10, 23, 23, deep, teal],
    [13, 24, 24, shell, cream],
    [14, 15, 15, deep, deep],
    [42, 12, 12, cream, shell],
    [56, 10, 10, rust, coral],
    [80, 8, 8, cream, shell],
    [83, 17, 17, deep, rust],
    [87, 17, 17, coral, cream],
    [88, 10, 10, deep],
    [100, 10, 10, 0xff9f4f, 0xffefb7],
    [102, 15, 15, deep],
    [106, 15, 15, coral],
    [113, 3, 3, coral, rust],
    [125, 1, 1, deep],
  ];
  site.courses(
    ellipse,
    [0, y, 0],
    rows.map(([h, w, d, c, e]) => [h * scale, w * scale, d * scale, c, e]),
  );
}

export function buildPalmLandscape(
  parent: THREE.Object3D,
  track: Track,
  env: EnvironmentSurface,
) {
  const mesh = new PalmFacets("palm-riviera", undefined, 512);
  const site = (u: number, offset: number, branch = 0) =>
    plot(mesh, track, env, u, offset, branch);
  const gardens = (u: number, offset: number, grove: Local[], branch = 0) => {
    const s = site(u, offset, branch);
    for (const [x, h, z] of grove)
      palm(s, [x, s.ground(x, z), z], h, Math.sign(offset) * ((x % 7) - 2));
  };
  const outcrop = (
    u: number,
    offset: number,
    w: number,
    d: number,
    h: number,
    lean: number,
    branch = 0,
  ) => {
    const s = site(u, offset, branch);
    headland(s, w, d, h, lean);
    return s;
  };
  const resort = (
    u: number,
    offset: number,
    y: number,
    w: number,
    d: number,
    floors: number,
    slide: number,
    trim = coral,
  ) => {
    const s = site(u, offset);
    hotel(s, [0, y, 0], w, d, floors, slide, trim);
    return s;
  };

  // The garden ridge separates the long views from the finish and ferry quay.
  const hammock = (u: number, offset: number, scale: number) => {
    const s = site(u, offset);
    for (const [x, z, height, span] of [
      [-13, 35, 27, 42],
      [12, -42, 19, 34],
      [-28, -15, 16, 35],
      [0, 2, 34, 43],
    ]) {
      const px = x * scale,
        pz = z * scale;
      const base = s.ground(px, pz);
      thicket(s, [px, base - 5, pz], span * scale, height * scale, true);
      palm(s, [px, base, pz], (height + 23) * scale, x * 0.39);
    }
  };
  hammock(0.247, -153, 1.12);
  hammock(0.255, -295, 1.34);
  hammock(0.273, -126, 0.93);
  hammock(0.546, 186, 0.94);
  hammock(0.573, 139, 0.79);
  hammock(0.588, 83, 0.79);
  hammock(0.615, 114, 0.91);
  hammock(0.633, 101, 1.04);
  hammock(0.653, 93, 1.14);
  hammock(0.666, 90, 0.82);
  hammock(0.679, 164, 1.12);
  hammock(0.933, -191, 1.38);
  hammock(0.961, -214, 1.23);
  hammock(0.98, -143, 0.86);
  hammock(0.012, -286, 1.32);

  // The waterfront curls up to the open-air regatta gardens.
  resort(0.034, -129, 2, 52, 98, 4, 5);
  gardens(0.046, 72, [
    [0, 30, -32],
    [-8, 44, 0],
    [4, 32, 14],
  ]);
  gardens(0.106, 69, [
    [8, 28, -20],
    [-6, 41, -5],
    [0, 30, 9],
  ]);
  lido(site(0.121, 71), 14, 71, 55, 0xffdb87, false);
  lido(site(0.143, 74), 10, 94, 77, 0x66ccbf, true);
  const crest = resort(0.156, -155, 36, 52, 79, 6, 6, teal);
  hotel(crest, [-31, 85, 31], 25, 38, 5, 0, coral);
  gardens(0.159, 70, [
    [0, 38, -27],
    [-9, 31, 0],
    [2, 43, 9],
    [8, 27, 34],
  ]);
  lido(site(0.176, 72), 8, 70, 53, 0xff9967, false);
  gardens(0.196, 73, [
    [0, 35, -20],
    [-5, 42, -5],
    [13, 26, 15],
  ]);

  // The approach above the ferry terminal opens towards a stepped resort.
  resort(0.221, -234, -45, 72, 93, 7, 5);
  gardens(0.232, -70, [
    [0, 22, -9],
    [11, 40, 0],
    [2, 29, 25],
  ]);
  const club = resort(0.246, -163, -4, 54, 78, 3, 5, teal);
  hotel(club, [-26, 48, 38], 25, 43, 4, 0, coral);
  gardens(0.275, -58, [
    [0, 21, -25],
    [9, 27, -9],
    [2, 35, 0],
    [-13, 26, 34],
  ]);
  const head = outcrop(0.288, -145, 71, 93, 64, 12);
  thicket(head, [14, 64, -4], 27, 12);
  palm(head, [21, 64, 5], 28, -5);
  gardens(
    0.312,
    83,
    [
      [9, 26, -32],
      [-9, 32, 2],
      [5, 26, 14],
    ],
    1,
  );

  // Exposed sea stacks in the inlet, below the outside arc of the Skyway.
  outcrop(0.346, 240, 136, 123, 33, 19, 1);
  const stack = outcrop(0.355, 316, 132, 106, 82, -34, 1);
  palm(stack, [-21, 82, -8], 34, 7);
  palm(stack, [-34, 82, 2], 29, -4);
  gardens(
    0.393,
    -60,
    [
      [-7, 26, -12],
      [4, 37, 11],
      [8, 25, 26],
    ],
    -1,
  );
  const point = outcrop(0.452, 217, 129, 161, 53, -3);
  lightHouse(point, 53, 1.14);
  thicket(point, [-31, 53, -3], 19, 15);
  palm(point, [-34, 53, -24], 29, -9);
  palm(point, [18, 53, -38], 27, 9);
  outcrop(0.441, 290, 134, 96, 11, -14);

  // The ravine opens onto a limestone high road and botanical gardens.
  const spur = outcrop(0.493, 147, 94, 121, 73, 3);
  palm(spur, [14, 73, -25], 33, -4);
  palm(spur, [2, 73, -7], 46, 6);
  outcrop(0.506, 176, 81, 146, 103, -11);
  gardens(0.488, 68, [
    [3, 26, -18],
    [8, 43, 4],
    [0, 30, 18],
  ]);
  gardens(0.522, 59, [
    [4, 23, -23],
    [13, 33, -7],
    [2, 38, 12],
    [9, 24, 21],
  ]);
  const belvedere = outcrop(0.543, 137, 93, 110, 27, 7);
  hotel(belvedere, [7, 27, 0], 33, 39, 3, -2, teal);
  palm(belvedere, [-22, 27, 32], 48, -7);
  gardens(0.553, 67, [
    [-3, 32, -33],
    [7, 38, 9],
  ]);
  gardens(0.568, 73, [
    [1, 28, -13],
    [-5, 37, 5],
    [4, 23, 26],
  ]);
  const ledge = outcrop(0.583, 120, 59, 87, 67, 0);
  thicket(ledge, [2, 67, 0], 17, 16);
  palm(ledge, [-6, 67, -13], 41, -9);
  gardens(0.599, 78, [
    [-14, 41, -38],
    [2, 32, -2],
    [6, 22, 10],
  ]);
  const cape = outcrop(0.625, 135, 74, 116, 76, -2);
  cape.courses(
    ellipse,
    [0, 76, 0],
    [
      [0, 32, 42, 0],
      [13, 26, 38, cream, shell],
      [30, 23, 32, teal, deep],
      [33, 36, 49, coral],
      [35, 37, 48, cream],
      [38, 22, 32, deep],
      [49, 19, 25, glass, teal],
      [61, 9, 13, teal, cream],
      [63, 5, 8, cream],
    ],
  );
  gardens(0.636, 67, [
    [-2, 27, -32],
    [7, 38, -17],
    [-1, 33, 12],
    [5, 20, 27],
  ]);
  const ridge = outcrop(0.656, 117, 62, 107, 65, 11);
  palm(ridge, [1, 65, -10], 32, -4);
  gardens(0.655, 60, [
    [3, 36, -8],
    [6, 24, 7],
  ]);
  resort(0.686, -211, 5, 56, 95, 5, 6);
  gardens(0.698, -60, [
    [0, 30, -28],
    [6, 39, -6],
    [2, 25, 11],
  ]);

  // Set the skyline back from the airport. Keep the centre of the climb empty.
  const marina = resort(0.744, -173, -11, 53, 92, 2, 5, teal);
  sail(
    marina,
    19,
    [
      [-29, 66, -54],
      [29, 27, -62],
      [31, 51, 48],
      [-25, 12, 52],
    ],
    0xffb95e,
  );
  palm(marina, [28, 19, 12], 26, 5);
  palm(marina, [32, 19, -4], 19, 6);
  gardens(0.758, -57, [
    [1, 31, -13],
    [-7, 24, 2],
    [2, 38, 23],
  ]);
  outcrop(0.787, -262, 122, 173, 26, -4);
  outcrop(0.798, -319, 105, 107, 68, -7);
  const estuary = outcrop(0.884, -193, 137, 123, 27, 4);
  hotel(estuary, [-8, 27, 9], 46, 64, 4, 4, teal);
  palm(estuary, [42, 27, -7], 41, 12);
  palm(estuary, [49, 27, -21], 23, 8);
  palm(estuary, [42, 27, 12], 33, 6);
  gardens(0.904, -95, [
    [0, 27, -17],
    [9, 34, 2],
    [-8, 25, 28],
  ]);
  resort(0.945, -182, -3, 58, 84, 6, -5, coral);
  gardens(0.947, 74, [
    [1, 26, -17],
    [-8, 41, 4],
    [12, 21, 29],
  ]);
  const regatta = outcrop(0.98, 218, 143, 205, 12, -5);
  sail(
    regatta,
    12,
    [
      [-38, 49, -35],
      [26, 100, -47],
      [39, 33, 27],
      [-40, 65, 41],
    ],
    0x77c8bb,
  );
  palm(regatta, [-15, 12, -55], 28, 4);
  thicket(regatta, [15, 12, -30], 23, 11);
  mesh.finish(parent);
}
