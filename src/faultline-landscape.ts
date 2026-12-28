import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { buildFaultlineWaterworks } from "./faultline-waterworks.ts";
import {
  scenicSite,
  scenicBatch,
  siteFrame,
  type SitePoint,
} from "./scenic-site.ts";

type Site = ReturnType<typeof scenicSite>;
type Cut = [station: number, setback: number, height: number, seam: number];
const slate = 0x5c6261,
  ironstone = 0xb5704f,
  ochre = 0xd6a065,
  limestone = 0xf5d196,
  shale = 0x493f3b,
  copper = 0x789688;
const steel = 0x33474b,
  safety = 0xed7936,
  green = 0x277671,
  cream = 0xfce6ae;

function outcrop(
  site: Site,
  track: Track,
  side: number,
  survey: Cut[],
  branch: number,
  colors: number[],
) {
  const surveyFrame = track.frame(survey[0][0] * track.length, branch);
  const yaw = Math.atan2(surveyFrame.tangent.x, surveyFrame.tangent.z);
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const sections: Cut[] = [survey[0]];
  for (let i = 1; i < survey.length; i++) {
    const [u0, d0, h0, y0] = survey[i - 1],
      [u1, d1, h1, y1] = survey[i];
    const count = Math.ceil(((u1 - u0) * track.length) / 32);
    for (let n = 1; n <= count; n++) {
      const t = n / count;
      sections.push([
        u0 + (u1 - u0) * t,
        d0 + (d1 - d0) * t,
        h0 + (h1 - h0) * t,
        y0 + (y1 - y0) * t,
      ]);
    }
  }
  const cut = sections.map(([u, step, h, seam], index) => {
    const f = track.frame(u * track.length, branch);
    const heading = Math.atan2(f.tangent.x, f.tangent.z);
    const vertex = (d: number, y: number): SitePoint => {
      const relief = step - 10;
      const cleft = relief * (index % 4 === 0 ? 0.55 : 0.18);
      const distance = (f.width + 6.1 + cleft + d) * side;
      const x = f.p.x - surveyFrame.p.x + distance * Math.cos(heading);
      const z = f.p.z - surveyFrame.p.z - distance * Math.sin(heading);
      return [
        cos * x - sin * z,
        site.deckY + f.p.y - surveyFrame.p.y + y,
        sin * x + cos * z,
      ];
    };
    return [
      vertex(0, -4),
      vertex(1, seam * 0.29),
      vertex(3 + (step - 10) * 0.13, seam * 0.43),
      vertex(0.6, seam * 0.54),
      vertex((step - 10) * 0.09, seam),
      vertex(9 + (step - 10) * 0.38, h - 21),
      vertex(23, h - 17),
      vertex(26, h),
      vertex(60, h - 10),
      vertex(67, -20),
    ];
  });
  for (let i = 1; i < cut.length; i++) {
    const a = cut[i - 1],
      b = cut[i];
    for (let k = 0; k < colors.length; k++)
      site.face(colors[k], a[k], a[k + 1], b[k + 1], b[k]);
  }
  for (const end of [cut[0], cut.at(-1)!]) {
    for (let k = 1; k + 1 < end.length; k++)
      site.face(colors[k - 1], end[0], end[k], end[k + 1]);
  }
  site.finish();
}

function excavations(
  track: Track,
  rock: (name: string, u: number, b: number) => Site,
) {
  const red = [
    ironstone,
    ochre,
    shale,
    0x854934,
    ironstone,
    ochre,
    slate,
    limestone,
    shale,
  ];
  const oxide = [
    slate,
    shale,
    copper,
    0x637169,
    ironstone,
    limestone,
    shale,
    ochre,
    slate,
  ];
  const chalk = [
    ochre,
    limestone,
    ironstone,
    0xaa895e,
    ochre,
    limestone,
    ironstone,
    limestone,
    ironstone,
  ];
  const spur = (
    name: string,
    side: number,
    colors: number[],
    points: Cut[],
    branch = 0,
  ) => {
    outcrop(
      rock(name, points[0][0], branch),
      track,
      side,
      points,
      branch,
      colors,
    );
  };
  spur("grid-steps", 1, red, [
    [0.039, 38, 106, 65],
    [0.041, 15, 144, 71],
    [0.044, 11, 166, 81],
    [0.045, 25, 167, 84],
    [0.047, 17, 178, 92],
    [0.051, 12, 174, 95],
    [0.054, 27, 146, 96],
    [0.055, 39, 133, 91],
  ]);
  spur("tilted-cap", -1, oxide, [
    [0.046, 30, 125, 61],
    [0.05, 22, 157, 72],
    [0.052, 12, 168, 75],
    [0.056, 13, 163, 61],
    [0.057, 23, 149, 58],
    [0.059, 19, 141, 54],
    [0.062, 11, 128, 50],
    [0.064, 18, 119, 48],
    [0.066, 35, 102, 45],
  ]);
  spur("lime-saddle", 1, chalk, [
    [0.062, 40, 130, 86],
    [0.063, 20, 155, 83],
    [0.066, 11, 143, 72],
    [0.069, 16, 126, 56],
    [0.071, 25, 118, 54],
    [0.075, 18, 119, 50],
    [0.079, 12, 113, 49],
    [0.08, 24, 124, 62],
    [0.082, 13, 150, 62],
    [0.085, 20, 155, 66],
    [0.09, 33, 125, 74],
    [0.093, 55, 121, 73],
  ]);
  spur(
    "blue-lens",
    1,
    oxide,
    [
      [0.299, 26, 108, 55],
      [0.302, 14, 112, 50],
      [0.305, 28, 143, 64],
      [0.306, 16, 156, 62],
      [0.308, 13, 162, 63],
      [0.31, 33, 140, 66],
    ],
    -1,
  );
  spur(
    "lower-shear",
    -1,
    red,
    [
      [0.302, 34, 132, 88],
      [0.305, 14, 154, 85],
      [0.307, 10, 151, 82],
      [0.309, 18, 134, 78],
      [0.312, 13, 117, 63],
      [0.316, 11, 106, 53],
      [0.318, 18, 95, 52],
      [0.32, 13, 82, 43],
      [0.321, 31, 67, 31],
    ],
    -1,
  );
  spur(
    "bench-shear",
    -1,
    chalk,
    [
      [0.302, 40, 71, 35],
      [0.305, 23, 88, 41],
      [0.309, 13, 91, 47],
      [0.312, 15, 81, 39],
      [0.313, 27, 76, 33],
      [0.316, 17, 68, 31],
      [0.321, 22, 61, 24],
      [0.323, 36, 53, 21],
    ],
    1,
  );

  spur("deep-seam", -1, oxide, [
    [0.596, 36, 88, 49],
    [0.6, 18, 122, 52],
    [0.607, 11, 155, 54],
    [0.61, 18, 147, 66],
    [0.614, 24, 125, 64],
    [0.617, 12, 118, 66],
    [0.619, 22, 119, 64],
    [0.624, 36, 112, 59],
  ]);
  spur("copper-toe", 1, red, [
    [0.648, 21, 101, 57],
    [0.652, 16, 98, 56],
    [0.655, 10, 101, 49],
    [0.66, 13, 94, 42],
    [0.663, 21, 80, 40],
    [0.666, 16, 84, 38],
    [0.67, 12, 78, 35],
    [0.673, 20, 73, 36],
  ]);
  spur("climb-beds", -1, chalk, [
    [0.682, 22, 91, 43],
    [0.687, 14, 101, 45],
    [0.693, 10, 98, 52],
    [0.699, 17, 107, 58],
    [0.701, 12, 113, 59],
    [0.705, 15, 103, 54],
    [0.709, 32, 89, 48],
  ]);
  spur("home-thrust", 1, oxide, [
    [0.948, 57, 65, 21],
    [0.951, 29, 79, 29],
    [0.953, 22, 88, 33],
    [0.956, 11, 95, 34],
    [0.957, 18, 101, 38],
    [0.959, 13, 112, 45],
    [0.963, 12, 130, 54],
    [0.965, 23, 127, 58],
    [0.968, 11, 145, 63],
    [0.972, 15, 138, 69],
    [0.974, 26, 128, 75],
    [0.977, 41, 111, 71],
  ]);
  spur("home-lens", -1, red, [
    [0.962, 32, 101, 63],
    [0.966, 18, 138, 60],
    [0.968, 13, 127, 54],
    [0.972, 12, 122, 47],
    [0.973, 21, 128, 46],
    [0.975, 14, 118, 42],
    [0.98, 11, 111, 40],
    [0.983, 24, 105, 38],
    [0.986, 18, 99, 36],
    [0.99, 13, 93, 33],
    [0.993, 24, 87, 35],
    [0.996, 37, 77, 33],
  ]);
  spur("grid-sill", 1, chalk, [
    [0.995, 40, 115, 44],
    [0.997, 12, 120, 51],
    [1, 15, 113, 59],
    [1.002, 21, 107, 60],
    [1.004, 14, 135, 63],
    [1.007, 12, 141, 68],
    [1.01, 28, 146, 72],
    [1.013, 44, 116, 70],
  ]);
}

function blastFace(
  site: Site,
  blocks: [
    x: number,
    z: number,
    radius: number,
    halfLength: number,
    rise: number,
    tilt: number,
    stone: number,
  ][],
) {
  const edge = [
    [-0.88, -0.73],
    [-0.35, -1],
    [0.73, -0.84],
    [1, -0.38],
    [0.88, 0.5],
    [0.29, 0.94],
    [-0.75, 0.71],
  ];
  for (const [x, z, r, l, h, tilt, stone] of blocks) {
    const base = site.deckY;
    const ring = (y: number, size: number, slip: number): SitePoint[] =>
      edge.map(([a, b]) => {
        const dx = x + (a * size - slip) * r,
          dz = z + b * size * l + y * tilt;
        return [
          dx,
          y === 0
            ? Math.min(site.ground(dx, dz) - 5, base - 8)
            : base + y * h + tilt * (a * 0.3 - b * 0.42),
          dz,
        ];
      });
    let bottom = ring(0, 1, 0);
    for (const [level, size, slip, tint] of [
      [0.45, 0.84, 0.05, stone],
      [0.68, 0.73, 0.02, stone],
      [0.71, 0.69, 0.1, slate],
      [1, 0.55, 0.19, stone],
    ]) {
      const top = ring(level, size, slip);
      for (let i = 0; i < edge.length; i++) {
        const j = (i + 1) % edge.length;
        site.face(tint, bottom[i], top[i], top[j], bottom[j]);
      }
      bottom = top;
    }
    for (let i = 1; i < bottom.length - 1; i++)
      site.face(ochre, bottom[0], bottom[i], bottom[i + 1]);
  }
  site.finish();
}

function crusher(site: Site) {
  const floor = site.footing(0, 0, 58, 58, slate);
  const foot = site.footing(28, 173, 46, 48, steel);
  const top = floor + 106;
  const tail = foot + 48;
  for (const x of [-21, 21]) {
    for (const z of [-19, 19]) {
      site.beam(steel, [x, floor, z], [x, top, z], 7);
      site.beam(safety, [-x, floor + 5, z], [x, top - 30, z], 4);
    }
    site.beam(green, [x, top - 33, -20], [x, top - 33, 20], 8);
  }
  site.drum(ironstone, [0, top - 22, 0], 7, 27, 42, 8);
  site.drum(safety, [0, top + 7, 0], 31, 31, 16, 8);
  site.drum(steel, [0, top + 16, 0], 29, 29, 4, 8);
  site.box(green, [-20, top - 18, -20], [22, 22, 25]);
  site.box(cream, [-21, top - 8, -20], [25, 3, 28]);
  site.box(steel, [-21, top - 13, -20], [24, 5, 26]);
  site.box(green, [28, foot + 24, 173], [39, 48, 43]);
  site.box(cream, [28, tail, 173], [44, 5, 49]);
  site.beam(steel, [0, top - 10, 15], [28, tail, 173], 16, 13);
  for (const x of [-7, 7]) {
    site.beam(safety, [x, top - 5, 15], [28 + x, tail + 5, 173], 3);
    site.beam(green, [x, top - 15, 15], [28 + x, tail - 5, 173], 3);
  }
  site.finish();
}

function windingHouse(
  site: Site,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const batch = scenicBatch();
  const wheel = siteFrame(batch, new THREE.Vector3(), 0, environment);
  const y = site.footing(0, 0, 66, 72, slate);
  site.box(steel, [0, y + 11, 0], [64, 22, 68]);
  site.box(green, [0, y + 26, 0], [60, 8, 66]);
  site.box(cream, [0, y + 31, 0], [65, 3, 69]);
  for (const x of [-21, 21]) {
    site.beam(steel, [x, y + 32, -25], [x, y + 128, -25], 9, 10);
    site.beam(safety, [x, y + 26, 26], [x, y + 132, -22], 9, 10);
    site.beam(steel, [x, y + 30, -24], [x, y + 68, 9], 6, 6);
    site.beam(steel, [x, y + 68, 9], [x, y + 98, -24], 6, 6);
  }
  site.box(steel, [0, y + 82, -21], [48, 7, 9]);
  site.box(green, [0, y + 120, -20], [56, 12, 32]);
  site.box(cream, [0, y + 127, -21], [63, 3, 39]);
  for (const x of [-13, 13]) {
    const p = (angle: number): SitePoint => [
      x,
      20 * Math.sin(angle),
      20 * Math.cos(angle),
    ];
    for (let i = 0; i < 12; i++) {
      const a = p((i * Math.PI) / 6),
        b = p(((i + 1) * Math.PI) / 6);
      wheel.beam(safety, a, b, 6, 4);
      if (!(i % 2)) wheel.beam(i === 0 ? cream : safety, [x, 0, 0], a, 3, 3);
    }
    site.box(steel, [x * 1.7, y + 142, -23], [7, 30, 10]);
    site.beam(steel, [x, y + 170, -10], [x, y + 39, 131], 2);
  }
  const low = site.footing(0, 132, 54, 49, slate, y + 3);
  site.box(green, [0, (low + y + 41) / 2, 132], [52, y + 41 - low, 48]);
  site.box(cream, [0, y + 42, 132], [56, 5, 50]);
  site.box(steel, [0, y + 154, -23], [49, 6, 6]);
  const frame = new THREE.Group();
  frame.position.copy(site.point([0, y + 154, -23]));
  const forward = site.point([0, y + 154, -22]).sub(frame.position);
  frame.rotation.y = Math.atan2(forward.x, forward.z);
  const wheels = new THREE.Group();
  wheels.name = "quarry-winding-wheels";
  batch.mount(wheels, wheels.name, textures);
  frame.add(wheels);
  site.finish().add(frame);
  return wheels;
}

function incline(
  site: Site,
  track: Track,
  u: number,
  length: number,
  rise: number,
  branch = 0,
) {
  const frame = track.frame(u * track.length, branch);
  const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw);
  const count = Math.ceil(length / 24);
  const foot = (t: number) => {
    const f = track.frame(u * track.length + length * t, branch);
    const heading = Math.atan2(f.tangent.x, f.tangent.z);
    const course = site.deckY + f.p.y - frame.p.y;
    return (out: number, y: number): SitePoint => {
      const x = f.p.x - frame.p.x + (f.width + out) * Math.cos(heading);
      const z = f.p.z - frame.p.z - (f.width + out) * Math.sin(heading);
      return [cos * x - sin * z, course + y, sin * x + cos * z];
    };
  };
  const lower = rise > 0 ? 28 : 65;
  const line = Array.from({ length: count + 1 }, (_, i) => ({
    at: foot(i / count),
    height: lower + (i / count) * rise,
  }));
  for (let i = 1; i < line.length; i++) {
    const { at: a, height: p } = line[i - 1],
      { at: b, height: q } = line[i];
    site.face(
      steel,
      a(6.5, p - 7),
      a(6.5, p + 6),
      b(6.5, q + 6),
      b(6.5, q - 7),
    );
    site.face(
      safety,
      a(6.5, p + 6),
      a(6.5, p + 10),
      b(6.5, q + 10),
      b(6.5, q + 6),
    );
    site.face(
      green,
      a(6.5, p - 10),
      a(6.5, p - 7),
      b(6.5, q - 7),
      b(6.5, q - 10),
    );
    site.face(
      steel,
      a(6.5, p - 10),
      a(27, p - 10),
      b(27, q - 10),
      b(6.5, q - 10),
    );
    site.face(
      slate,
      a(6.5, p + 10),
      a(27, p + 10),
      b(27, q + 10),
      b(6.5, q + 10),
    );
    if (i === 1 || i === count || i === count - 1 || i === 4) {
      const d = i === 1 ? a : b,
        y = i === 1 ? p : q;
      site.beam(steel, d(11, y - 9), d(19, y - 32), 6);
      site.beam(safety, d(7.7, y - 12), d(7.7, y + 11), 2.7, 4);
      site.face(
        green,
        d(6.5, y - 10),
        d(27, y - 10),
        d(27, y + 10),
        d(6.5, y + 10),
      );
    }
  }
  const station = rise > 0 ? 1 : count - 2;
  for (let i = station; i < station + 2; i++) {
    const { at: a } = line[i],
      { at: b } = line[i + 1],
      y = line[station].height;
    const plate = (d: number, lo: number, hi: number, c: number) => {
      site.face(c, a(d, lo), a(d, hi), b(d, hi), b(d, lo));
      const end = i === station ? a : b;
      site.face(c, end(d, lo), end(30, lo), end(30, hi), end(d, hi));
    };
    plate(6.1, -3, y + 14, green);
    plate(6.1, y + 14, y + 23, steel);
    plate(6.1, y + 23, y + 27, cream);
    site.face(
      slate,
      a(6.1, y + 27),
      a(30, y + 27),
      b(30, y + 27),
      b(6.1, y + 27),
    );
  }
  site.finish();
}

function stand(site: Site, trees: SitePoint[]) {
  function canopy(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    tint: number,
  ) {
    const peaks: SitePoint[] = [
      [x - r, y, z - 0.3 * r],
      [x - 0.2 * r, y - h * 0.26, z - 0.67 * r],
      [x + 0.65 * r, y, z - 0.6 * r],
      [x + r, y + h * 0.17, z + 0.12 * r],
      [x + 0.33 * r, y, z + 0.67 * r],
      [x - 0.68 * r, y, z + 0.49 * r],
    ];
    for (let i = 0; i < peaks.length; i++) {
      const a = peaks[i],
        b = peaks[(i + 1) % peaks.length];
      site.face(tint, a, [x + r * 0.23, y + h, z], b);
      site.face(0x326053, b, [x, y - h * 0.45, z], a);
    }
  }
  for (const [x, h, z] of trees) {
    const y = site.ground(x, z),
      f = h * 0.1;
    const fork: SitePoint = [x + f, y + h * 0.51, z];
    site.beam(0x715741, [x, y - 4, z], fork, f * 0.87);
    site.beam(0x776451, fork, [x - f, y + h * 0.72, z], f * 0.57);
    site.beam(0x6a604d, fork, [x + f * 2.7, y + h * 0.85, z], f * 0.66);
    canopy(x - f, y + h * 0.72, z, 3.8 * f, 2.4 * f, 0x53874a);
    canopy(x + f * 2.7, y + h * 0.83, z, 3.7 * f, 2 * f, 0x729548);
    canopy(x + f * 1.6, y + h * 0.57, z + 0.6 * f, 2.8 * f, 1.4 * f, 0x477851);
  }
  site.finish();
}

function hauler(site: Site) {
  const y = site.footing(0, 0, 45, 95, slate);
  site.box(steel, [0, y + 7, 2], [23, 7, 58]);
  for (const x of [-14, 14]) {
    for (const z of [-18, 17]) {
      const corner = (angle: number, dx: number): SitePoint => [
        x + dx,
        y + 8 + 8 * Math.sin(angle),
        z + 8 * Math.cos(angle),
      ];
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 + Math.PI / 10,
          b = ((i + 1) * Math.PI) / 5 + Math.PI / 10;
        site.face(
          0x302f2e,
          corner(a, -4),
          corner(b, -4),
          corner(b, 4),
          corner(a, 4),
        );
        for (const d of [-4, 4])
          site.face(0x242c2c, corner(a, d), corner(b, d), [x + d, y + 8, z]);
      }
      site.beam(ochre, [x - 4.5, y + 8, z], [x + 4.5, y + 8, z], 7);
    }
    const e = x * 1.35;
    site.face(
      safety,
      [x, y + 12, -11],
      [e, y + 27, -18],
      [e, y + 27, 35],
      [x, y + 12, 21],
    );
    site.beam(cream, [e, y + 27, -18], [e, y + 27, 35], 2);
  }
  site.face(
    safety,
    [-14, y + 12, 21],
    [-19, y + 27, 35],
    [19, y + 27, 35],
    [14, y + 12, 21],
  );
  site.box(steel, [0, y + 12, 5], [28, 2, 34]);
  site.box(safety, [0, y + 15, -21], [34, 10, 19]);
  site.box(steel, [0, y + 15, -31], [25, 7, 2]);
  site.box(green, [5, y + 23, -21], [13, 7, 16]);
  site.box(cream, [5, y + 27, -21], [16, 2, 18]);
  site.box(safety, [0, y + 28, -15], [38, 3, 14]);
  site.finish();
}

export function buildFaultlineLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const oreway = buildFaultlineWaterworks(scene, track, textures, environment);
  const strata = { ...textures, concrete: environment.naturalMap! };
  const site = (name: string, u: number, d = 0, b = 0, palette = textures) =>
    scenicSite(scene, "quarry-" + name, track, palette, environment, u, d, b);
  excavations(track, (name, u, b) => site(name, u, 0, b, strata));
  const east = windingHouse(
    site("east-headgear", 0.455, -139),
    textures,
    environment,
  );
  blastFace(site("blast-rim", 0.483, -172, 0, strata), [
    [-49, -139, 79, 115, 142, -33, 0xac765e],
    [13, -68, 88, 103, 103, 21, 0xc79962],
    [0, 71, 87, 68, 124, 39, 0x876257],
    [20, 167, 84, 86, 174, 42, ironstone],
    [62, 187, 50, 73, 79, -14, 0xbf8959],
  ]);
  blastFace(site("hanging-wall", 0.502, -146, 0, strata), [
    [8, -168, 70, 95, 153, 16, 0xbe875c],
    [17, -81, 70, 62, 132, -26, 0x786357],
    [-43, 28, 90, 120, 190, -35, ironstone],
    [36, 25, 61, 87, 128, -44, 0xd19357],
    [64, 96, 46, 45, 79, 21, 0x92755f],
    [23, 159, 68, 95, 123, -26, 0xc7a779],
  ]);
  blastFace(site("spoil-apron", 0.544, -114, 0, strata), [
    [4, -80, 50, 87, 85, 18, 0x857059],
    [38, -2, 42, 63, 75, -12, 0xbe8661],
    [-26, 58, 64, 76, 108, 32, 0xc79462],
    [9, 136, 54, 94, 83, 28, 0x856155],
  ]);
  crusher(site("ore-bin", 0.522, 111));
  hauler(site("haul-truck", 0.53, 66));
  const smelter = windingHouse(
    site("smelter-headgear", 0.559, 135),
    textures,
    environment,
  );
  const excavator = environment.animateLandmark;
  environment.animateLandmark = (time) => {
    excavator?.(time);
    oreway(time);
    east.rotation.x = 1.18 * time;
    smelter.rotation.x = -1.05 * time;
  };
  environment.animateLandmark(0);
  const woods = (
    name: string,
    u: number,
    d: number,
    trees: SitePoint[],
    b = 0,
  ) => stand(site(name, u, d, b, strata), trees);
  woods("seed-bank", 0.144, 79, [
    [28, 39, -86],
    [3, 52, -58],
    [-9, 31, -31],
    [23, 61, -22],
    [0, 37, 8],
    [6, 55, 28],
    [19, 36, 77],
  ]);
  woods("rim-copse", 0.178, -76, [
    [0, 34, -53],
    [6, 42, -25],
    [-3, 32, 28],
  ]);
  woods(
    "headland",
    0.222,
    105,
    [
      [-36, 33, -142],
      [-19, 55, -86],
      [4, 62, -57],
      [54, 59, -39],
      [-17, 29, -17],
      [-31, 54, 22],
      [10, 56, 48],
      [18, 33, 76],
      [-27, 51, 134],
    ],
    1,
  );
  woods(
    "high-bank",
    0.254,
    83,
    [
      [11, 44, -56],
      [-7, 39, -38],
      [-19, 53, 0],
      [22, 30, 4],
      [-20, 26, 55],
    ],
    1,
  );
  woods("pine-notch", 0.743, -84, [
    [5, 32, -62],
    [26, 38, -33],
    [-7, 47, -21],
    [17, 52, 9],
    [30, 28, 44],
  ]);
  woods("reservoir-bank", 0.796, -94, [
    [15, 26, -76],
    [-27, 39, -58],
    [-12, 47, -29],
    [28, 39, -3],
    [6, 24, 17],
    [-22, 34, 41],
  ]);
  woods("upland", 0.834, 97, [
    [19, 40, -67],
    [-23, 58, -41],
    [0, 40, -11],
    [34, 60, 8],
    [-14, 52, 59],
    [29, 34, 90],
  ]);
  woods("chalk-ridge", 0.921, -81, [
    [0, 47, -67],
    [-13, 28, -33],
    [26, 33, -6],
    [8, 43, 9],
    [0, 48, 36],
    [23, 27, 83],
  ]);
  incline(site("underbench", 0.287, 0, -1), track, 0.287, 295, 49, -1);
  incline(site("hauling-gallery", 0.978), track, 0.978, 276, -34);
}
