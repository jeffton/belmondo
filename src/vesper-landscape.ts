import type * as THREE from "three";
import { nightGlazing } from "./night-glazing.ts";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { buildVesperMidtown } from "./vesper-midtown.ts";
import { scenicSite, type SitePoint } from "./scenic-site.ts";
import type { VesperVolume } from "./vesper-districts.ts";

type Part = (
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  color: number,
  material?: string,
  shape?: string,
  rise?: number,
) => void;

/** Work in each surveyed block's own axes. -Z faces the approaching driver. */
export function vesperFrontage(
  block: VesperVolume & { side: number; u: number },
  part: Part,
) {
  const { width: w, depth: d, side: s, top, u } = block;
  const deck = block.center.y;
  const front = 1.5 - d / 2;
  const edge = -s * (w / 2 - 1.5);
  function rake(
    x: number,
    y: number,
    z: number,
    span: number,
    rise: number,
    thickness: number,
    depth: number,
    ink: number,
  ) {
    part(
      x,
      y,
      z,
      span,
      Math.abs(rise) + thickness,
      depth,
      ink,
      "facade",
      "box",
      rise,
    );
  }
  function bay(
    x: number,
    y: number,
    z: number,
    span: number,
    height: number,
    color: number,
    panes: number,
  ) {
    part(x, y, z - 0.32, span, height, 1, color, "neon");
    for (let i = 1; i < panes; i++)
      part(
        x + span * (i / panes - 0.5),
        y,
        z - 0.86,
        0.95,
        height + 0.4,
        0.95,
        0x243546,
      );
  }

  function skyport(roof: number) {
    const control =
      (u < 0.06 && s < 0) ||
      (u > 0.09 && u < 0.12 && s > 0) ||
      (u > 0.15 && s < 0);
    if (control) {
      const span = Math.min(w, d) * 0.58;
      part(
        0,
        roof + 4,
        0,
        span * 0.65,
        8,
        span * 0.65,
        0x56697d,
        "facade",
        "drum",
      );
      part(0, roof + 9, 0, span, 3, span, 0x81d8dc, "neon", "drum");
      part(
        0,
        roof + 11.5,
        0,
        span + 4,
        2,
        span + 4,
        0x72889a,
        "facade",
        "drum",
      );
      part(0, roof + 15.2, 0, 2, 6, 2, 0x6a6b80);
      part(0, top - 1, 0, 2.4, 2, 2.4, 0xff7963, "neon");
    } else {
      const sweep = s * (u < 0.11 ? 1 : -1);
      part(0, roof + 3, 0, w * 0.5, 6, d * 0.75, 0x476879);
      rake(0, roof + 7, 0, w * 0.96, sweep * 14, 3, d * 0.81, 0x83a6b4);
      rake(0, roof + 6, -d * 0.41, w * 0.96, sweep * 14, 2, 2, 0x437397);
      bay(0, roof + 2, -d * 0.375, w * 0.43, 3.8, 0x6291ab, 4);
    }
    const sill = Math.max(roof - 28, Math.min(deck, roof - 12));
    bay(0, sill + 5, front, w * 0.78, 6, control ? 0xf9ae76 : 0x5caabf, 5);
    part(
      edge - s * 0.25,
      roof - 2,
      d * 0.08,
      1.3,
      2.4,
      d * 0.69,
      control ? 0x7af7fa : 0x538398,
      "neon",
    );
    for (const z of [-0.36, 0.36])
      part(edge + s * 3, roof - 11, z * d, 8, 24, d * 0.09, 0x8195a3);
    if (roof - sill > 19) {
      rake(0, sill + 14, front - 0.45, w * 0.88, s * 8, 2.4, 1.6, 0x9ab5bd);
      part(
        edge - s * 0.3,
        roof - 11,
        -d * 0.36,
        2.3,
        15,
        2.7,
        0x73ddf6,
        "neon",
      );
    }
  }

  function residences(low: number, middle: number) {
    const warm = u < 0.29 ? 0xfbb17b : 0xe79180;
    const x = s * w * 0.09;
    const spine = x - s * w * 0.36;
    const face = -d * 0.42;
    for (let i = 0; i < 3; i++) {
      const y = middle - 6 - i * 8;
      if (y < low + 3) break;
      bay(
        x + s * w * (i === 1 ? 0.08 : -0.035),
        y,
        face,
        w * (i === 1 ? 0.36 : 0.52),
        3.6,
        i === 1 ? 0x87708b : warm,
        4,
      );
      part(x, y - 2.8, face, w * 0.68, 1.4, 4, 0x8991a5);
      if (i !== 0)
        part(
          spine,
          y,
          d * (i === 1 ? 0.15 : -0.08),
          0.8,
          3.5,
          d * 0.45,
          i === 1 ? 0x9c7983 : 0xefa776,
          "neon",
        );
    }
    const penthouse = s * w * 0.16;
    const height = top - 8 - middle;
    const tower = height > 22;
    if (tower) {
      const end = -d * 0.14;
      const rooms = height > 40 ? 3 : 2;
      for (let i = 0; i < rooms; i++) {
        const y = middle + 6 + i * 8;
        bay(penthouse, y, end, w * 0.32, 3.5, i === 1 ? 0x718395 : warm, 3);
        part(penthouse, y - 2.6, end, w * 0.43, 1.3, 5, 0x92899b);
      }
      part(
        penthouse - s * w * 0.22,
        middle + height / 2,
        -d * 0.07,
        3.8,
        height + 1,
        d * 0.13,
        0x9089a4,
      );
      if (u > 0.28 && u < 0.35)
        part(
          penthouse - s * (w * 0.22 + 1.7),
          middle + height * 0.56,
          -d * 0.07,
          1,
          height * 0.61,
          d * 0.06,
          0x8cdfeb,
          "neon",
        );
    }
    if (w > 55 && height > 18) {
      const pitch = s * 10;
      rake(
        penthouse,
        top - 8,
        -d * 0.07,
        w * 0.6,
        pitch,
        2.4,
        d * 0.24,
        0xb08d9b,
      );
    }
  }

  function market(roof: number) {
    const x = s * 6;
    const span = w - 15;
    const fabric = u < 0.49 ? 0xf0716c : u < 0.56 ? 0x79d4ce : 0xf49551;
    const high = roof - deck > 32;
    bay(x, deck + 8, front, span * 0.78, 7, high ? fabric : 0xffbd73, 4);
    part(x, deck + 12.6, front, span * 0.92, 2.4, 2.8, 0x923e56);
    if (high) {
      const sign = x - s * span * 0.29;
      part(sign, deck + 22, front, span * 0.29, 17, 1.8, 0x452542);
      for (const row of [-1, 0, 1])
        part(
          sign,
          deck + 22 + row * 5,
          front - 1,
          span * (row === 0 ? 0.12 : 0.22),
          3,
          0.7,
          row === 0 ? 0xffdda1 : fabric,
          "neon",
        );
      bay(x + s * span * 0.15, deck + 20, front, span * 0.43, 4, 0xce7e76, 3);
    }
    if (roof - deck > 41 && (s < 0 || u < 0.54)) {
      const row = roof - 6;
      bay(x, row, front, span * 0.71, 3.8, u < 0.5 ? 0xf1a378 : 0x9b839e, 5);
      rake(x, row + 3.8, front - 0.45, span * 0.98, s * 4, 2, 1.8, 0xda826a);
      part(edge + s * 8, row, 0, 13, 9, d * 0.66, 0x60344a);
      part(
        edge + s * 1.6,
        row,
        0,
        1.4,
        4,
        d * 0.54,
        u < 0.54 ? 0xb77882 : 0xef9459,
        "neon",
      );
    }
    const full = u < 0.49 || (u > 0.56 && s < 0);
    if (full) {
      for (const side of [-1, 1])
        rake(
          x + side * span * 0.24,
          roof + 2,
          0,
          span * 0.48,
          -side * 5,
          2,
          d * 0.94,
          0xaf5362,
        );
    } else {
      part(x, roof + 2, 0, span * 0.62, 4, d * 0.58, 0x313f50);
      part(x, roof + 4.4, 0, span * 0.8, 1.4, d * 0.68, 0x926271);
    }
    const stallX = edge + s * 6;
    const end = s * (u < 0.535 ? 1 : -1);
    const z = d * end * 0.3;
    part(stallX, deck + 17, z, 7, 9, 7, 0x5b334c);
    part(stallX - s * 3.5, deck + 17, z, 1.3, 7, 5, fabric, "neon");
    rake(edge + s * 6.5, deck + 14.2, 0, 14, s * 3, 1.4, d * 0.52, 0xc96b6a);
  }

  function civic(podium: number) {
    const harbor = u < 0.68;
    const exchange = u >= 0.68 && u < 0.732;
    const twin = exchange || (harbor && s > 0);
    const ink = harbor ? 0x57cde4 : exchange ? 0xe9aa7d : 0x77c8ec;
    const flank = harbor ? 0x355374 : exchange ? 0x533d65 : 0x293f65;
    const x = s * w * 0.075;
    const width = w * 0.76;
    const height = top - podium;
    const shaft = top - 18;
    const rotunda =
      (s < 0 &&
        (u < 0.655 || (u > 0.687 && u < 0.694) || (u > 0.739 && u < 0.748))) ||
      (s > 0 && ((u > 0.701 && u < 0.71) || (u > 0.77 && u < 0.777)));
    if (rotunda) {
      const size = Math.min(w, d) * 0.91;
      const waist = podium + height * 0.58;
      const cylinder = (
        bottom: number,
        roof: number,
        diameter: number,
        color: number,
        material = "facade",
      ) =>
        part(
          0,
          (bottom + roof) / 2,
          0,
          diameter,
          roof - bottom,
          diameter,
          color,
          material,
          "drum",
        );
      cylinder(podium, waist, size * 0.72, 0x27364f);
      cylinder(waist - 1, waist + 4, size, 0x788699);
      cylinder(waist + 3.8, waist + 7, size * 0.96, 0x9fc8cf, "neon");
      cylinder(waist + 6.8, waist + 10, size, 0x788699);
      cylinder(waist + 9, top - 5, size * 0.55, 0x40385a);
      cylinder(top - 5, top, size * 0.61, 0x866d80);
      return;
    }
    const face = x - (s * width) / 2;
    const z = -d * 0.315;
    part(x, (podium + shaft) / 2, 0, width, shaft - podium, d * 0.63, flank);
    const vanes = twin ? [-1, 1] : [s];
    for (const dir of vanes) {
      const peak = top - (dir === s ? 0 : 10);
      const spine = x + dir * width * 0.34;
      part(
        spine,
        (podium + peak) / 2,
        -d * 0.29,
        width * 0.18,
        peak - podium,
        d * 0.23,
        0x72829c,
      );
      part(spine, peak - 7, -d * 0.404, width * 0.09, 9, 1.5, ink, "neon");
    }
    rake(x, top - 16, 0, width * 0.99, s * 19, 5, d * 0.67, 0x68869e);
    const floors = Math.floor((shaft - podium - 4) / 8);
    for (let floor = 0; floor < floors; floor++) {
      const y = podium + 5 + floor * 8;
      const color =
        floor % 4 === 0 ? ink : floor % 3 === 0 ? 0x916683 : 0x426986;
      if (floor % 4 !== 2) bay(x, y, z, width * 0.46, 3.6, color, 3);
      if (floor % 3 !== 1)
        part(
          face,
          y,
          -d * 0.04,
          1,
          3.6,
          d * (floor % 3 === 0 ? 0.41 : 0.26),
          color,
          "neon",
        );
    }
    const curb = face - s * w * 0.06;
    if (twin) {
      for (const dir of [-1, 1]) {
        part(
          curb,
          (podium + shaft) / 2,
          dir * d * 0.19,
          w * 0.13,
          shaft - podium,
          d * 0.09,
          0x657491,
        );
        part(
          curb - s * w * 0.065,
          podium + (shaft - podium) * 0.53,
          dir * d * 0.19,
          1,
          height * 0.57,
          d * 0.034,
          ink,
          "neon",
        );
      }
      part(face, podium + 14, 0, w * 0.2, 6, d * 0.57, 0x8894ae);
    } else {
      const steps = height > 110 ? 3 : 2;
      const rise = (shaft - podium - 5) / steps;
      for (let i = 0; i < steps; i++)
        rake(
          x,
          podium + 3 + (i + 0.5) * rise,
          z - 1.5,
          width * (i % 2 === 0 ? 0.65 : 0.655),
          (i % 2 === 0 ? s : -s) * rise,
          4,
          i % 2 === 0 ? 4 : 4.4,
          0xb5b6c1,
        );
      const motor = face - s * 2;
      part(
        motor,
        (podium + shaft) / 2,
        d * 0.19,
        6,
        shaft - podium,
        d * 0.21,
        0x354765,
      );
      part(
        motor - s * 3,
        podium + (shaft - podium) * 0.45,
        d * 0.19,
        1.2,
        height * 0.42,
        d * 0.094,
        ink,
        "neon",
      );
    }
    bay(0, podium - 7, front, w * 0.7, 6, 0xdb9d77, 5);
  }

  function freight(roof: number, transfer: boolean) {
    const clearance = roof - deck;
    if (clearance > 16)
      bay(0, roof - 11, front, w * 0.74, 5, transfer ? 0xfdb575 : 0x7797ab, 6);
    if (transfer) return;
    if (u < 0.838 || (u > 0.88 && s > 0)) {
      for (const dir of [-1, 1]) {
        const x = dir * w * 0.2;
        part(
          x,
          roof + 6,
          0,
          w * 0.34,
          12,
          d * 0.56,
          0x8d9fab,
          "facade",
          "drum",
        );
        part(
          x,
          roof + 13,
          0,
          w * 0.34,
          2,
          d * 0.56,
          dir === s ? 0xdc9565 : 0x72a9af,
          "neon",
          "drum",
        );
        part(
          x,
          roof + 15,
          0,
          w * 0.35,
          2,
          d * 0.57,
          0x566478,
          "facade",
          "drum",
        );
      }
    } else {
      part(s * w * 0.12, roof + 4, 0, w * 0.61, 8, d * 0.76, 0x606f7b);
      rake(0, roof + 9, 0, w * 0.93, -s * 12, 2.8, d * 0.84, 0x8999a0);
      rake(0, roof + 9, -d * 0.43, w * 0.93, -s * 12, 2, 2, 0xba7148);
    }
  }
  return { skyport, residences, market, civic, freight };
}

type Site = ReturnType<typeof scenicSite>;

function meridianWheel(site: Site) {
  const seat = site.footing(0, 0, 148, 60, 0x283349);
  const height = 116;
  for (const z of [-19, 19]) {
    for (const side of [-1, 1]) {
      const x = side * 55;
      site.box(0x675072, [x, seat + 5, z], [27, 10, 19]);
      site.beam(
        0xb79299,
        [x, seat + 8, z],
        [0, height, z],
        side < 0 ? 9 : 10,
        10,
      );
    }
  }
  site.beam(0x796888, [0, height, -26], [0, height, 26], 20);
  site.box({ lit: 0xffae6d }, [0, height, -26], [13, 13, 2]);
  const polar = (i: number, r: number, z = 0): SitePoint => {
    const a = (i * Math.PI) / 12;
    return [r * Math.cos(a), height + r * Math.sin(a), z];
  };
  for (let i = 0; i < 24; i++) {
    const beam = (
      r: number,
      z: number,
      outer: number,
      back: number,
      ink: number | { lit: number },
    ) =>
      site.face(
        ink,
        polar(i, r, z),
        polar(i + 1, r, z),
        polar(i + 1, outer, back),
        polar(i, outer, back),
      );
    beam(83, -4.5, 91, -4.5, 0x9e5476);
    beam(91, -4.5, 91, 4.5, 0x9e5476);
    beam(83, 4.5, 91, 4.5, 0x603958);
    beam(83, -4.5, 83, 4.5, 0x603958);
    const color = { lit: i >= 12 ? 0xe25271 : 0xff9f68 };
    beam(84.9, -4.5, 85.5, -5.4, color);
    beam(85.5, -5.4, 88.5, -5.4, color);
    beam(88.5, -5.4, 89.1, -4.5, color);
    if (i % 2 === 0) {
      const [x, y] = polar(i, 93);
      site.beam(0xb87582, [0, height, 0], polar(i, 88), 2);
      site.box(0x762850, [x, y, 0], [12, 12, 12]);
      site.box({ lit: 0xffcf82 }, [x, y, -6], [8, 6, 1.8]);
    }
  }
}

function observatory(site: Site) {
  const plaza = site.footing(0, 0, 126, 108, 0x423e5d);
  site.drum(0x514967, [0, plaza + 20, 0], 52, 38, 40);
  for (const side of [-1, 1]) {
    const contour: SitePoint[] = [
      [side * 25, plaza + 31, 0],
      [side * 44, 106, 0],
      [side * 37, 169, 0],
      [side * 13, 211, 0],
    ];
    for (let i = 1; i < contour.length; i++) {
      const lo = contour[i - 1],
        hi = contour[i];
      const depth = 34 - 2 * i;
      site.beam(0x839bb8, lo, hi, depth, 18);
      const face = ([x, y]: SitePoint): SitePoint => [x, y, -depth / 2];
      site.beam({ lit: 0x78cad8 }, face(lo), face(hi), 2.6, 4.5);
    }
  }
  site.drum(0x635475, [0, 215, 0], 27, 62, 20, 16);
  site.drum({ lit: 0xffb476 }, [0, 229, 0], 57, 57, 9, 16);
  site.drum(0x7787a7, [0, 238, 0], 64, 37, 10, 16);
  site.drum(0x4c4567, [0, 256, 0], 22, 11, 30);
  site.drum(0xb47387, [0, 300, 0], 6, 2.4, 62, 6);
  site.drum({ lit: 0xff604f }, [0, 334, 0], 3.5, 2, 7, 6);
}

function containerPort(site: Site) {
  const deck = site.footing(0, 0, 128, 276, 0x41405a);
  for (const [x, z, height, reach] of [
    [-19, -50, 137, 80],
    [21, 52, 176, 56],
  ]) {
    const y = deck + height;
    for (const dir of [-1, 1]) {
      const a = x + dir * 11;
      site.beam(0x985e58, [a, deck - 1, z - 25], [a, y, z], 8);
      site.beam(0x985e58, [a, deck - 1, z + 25], [a, y, z], 7, 8);
      site.beam(0x9c5e55, [a, y, z - 15], [a, y + 42, z], 5);
      site.beam(0x9c5e55, [a, y, z + 15], [a, y + 42, z], 4, 5);
      site.beam(0xcaa783, [a, y + 42, z], [a, y, z - reach + 4], 1.6);
      site.beam(0xcaa783, [a, y + 42, z], [a, y, z + 45], 1.6);
    }
    site.box(0xe28856, [x, y, z + (50 - reach) / 2], [30, 9, reach + 50]);
    site.box(0x65697b, [x, y + 11, z + 34], [28, 14, 24]);
    site.box({ lit: 0xffc97e }, [x, y - 6, z - 22], [14, 7, 14]);
    site.box({ lit: 0xff664a }, [x, y, z - reach], [26, 5, 2]);
    site.box(0xe2966d, [x, y + 42, z], [28, 5, 6]);
    site.box({ lit: 0xff7c51 }, [x, y + 45, z], [8, 3, 5]);
  }
}

export function buildVesperLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  buildVesperMidtown(scene, track, textures, environment);
  const sites = [
    ["observatory", 0.345, -235, 0, observatory],
    ["meridian-wheel", 0.408, -212, -1.03, meridianWheel],
    ["container-port", 0.909, 245, -0.47, containerPort],
  ] as const;
  for (const [name, u, offset, angle, build] of sites) {
    const site = scenicSite(
      scene,
      "vesper-" + name,
      track,
      textures,
      environment,
      u,
      offset,
      0,
      angle,
      name === "observatory" ? nightGlazing(textures) : undefined,
    );
    build(site);
    site.finish();
  }
}
