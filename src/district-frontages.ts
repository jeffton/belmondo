import type { siteFrame, SitePoint } from "./scenic-site.ts";

type Parcel = ReturnType<typeof siteFrame>;
const ivory = 0xffe6c1,
  coral = 0xe87554,
  jade = 0x22676a,
  ink = 0x243b52;
const amber = { lit: 0xffcd86 },
  glass = { lit: 0x80c4c7 };

function fanPalm(
  { beam, face }: Parcel,
  x: number,
  y: number,
  z: number,
  height: number,
  lean: number,
) {
  const crown: SitePoint = [x + lean, y + height, z + 1];
  beam(0x865037, [x, y, z], crown, height * 0.091);
  for (let i = 0; i < 7; i++) {
    const a = lean + (i * 2 * Math.PI) / 7;
    const reach = height * (i % 2 ? 0.54 : 0.69);
    const blade = (length: number, rise: number, side: number): SitePoint => [
      crown[0] + reach * (Math.sin(a) * length + Math.cos(a) * side),
      crown[1] + reach * rise,
      crown[2] + reach * (Math.cos(a) * length - Math.sin(a) * side),
    ];
    const left = blade(0.52, 0.22, -0.23),
      right = blade(0.48, 0.16, 0.25),
      tip = blade(1, i % 3 ? -0.15 : 0.07, 0);
    face(0x438251, crown, left, right);
    face(i % 2 ? 0x31634b : 0x87a64b, left, tip, right);
  }
}

function lido(site: Parcel, u: number, d: number, retaining: number) {
  const { box, beam, drum } = site;
  const garden = u < 0.905;
  const sign = garden ? 1 : -1;
  const edge = 17 * sign;
  const top = 2.8;
  box(ivory, [0, top / 2, 0], [34, top, d]);
  box(0x728a47, [0, top + 0.35, 0], [33, 0.7, d - 0.6]);
  if (retaining > 13) {
    box(
      0x957557,
      [edge + sign * 0.25, -retaining * 0.55, 0],
      [0.7, retaining * 0.89, d - 0.8],
    );
    box(0xe9b678, [edge + sign * 0.45, -1.7, 0], [1.2, 3.8, d]);
    for (const z of [-d * 0.37, d * 0.37])
      beam(ivory, [edge, -retaining, z], [edge + sign * 2, 2, z], 2.6, 3);
  }
  if (u < 0.128 || (u > 0.16 && u < 0.184) || (u > 0.91 && u < 0.93)) {
    fanPalm(site, 2, 3.5, 4, 16 + Math.cos(u * 150) * 4, 3.2);
    fanPalm(site, -6, 3.5, -5, 9, -2.5);
    drum(0x395d45, [-8, 4, 6], 5, 3, 3, 6);
    drum(0x77a34a, [10, 4, -3], 3, 6, 2.4, 7);
  } else if (u < 0.143 || (u > 0.93 && u < 0.939)) {
    const h = u > 0.135 && garden ? 18 : 10;
    box(jade, [-sign * 4, 3.5 + h / 2, 0], [19, h, d - 6]);
    for (const y of [4, 3.5 + h]) box(ivory, [0, y, 0], [31, 2, d - 2]);
    for (const z of [-d / 2 + 3, d / 2 - 3])
      beam(coral, [sign * 11, 4, z], [sign * 14, h + 3, z], 1.7);
    box(0x688d66, [0, h + 5, 0], [25, 1.3, d - 5]);
    fanPalm(site, 0, h + 5.6, 1, 11, 2);
  } else {
    const x = -sign * 5;
    drum(ivory, [x, 6, 0], 10, 10, 5);
    drum(0x3c7c75, [x, 10, 0], 9, 9, 3);
    drum(coral, [x, 12, 0], 12, 9, 2);
    fanPalm(site, sign * 10, 3.5, -6, 16, -2);
  }
}

function marina(site: Parcel, u: number, d: number) {
  const { box, beam, face, drum } = site;
  if (u < 0.242 || u > 0.273) {
    const height = u > 0.273 ? 26 : u < 0.24 ? 10 : 16;
    drum(ivory, [0, height / 2, 0], 9, 5, height, 8);
    drum(jade, [0, height + 2, 0], 9, 10, 5, 8);
    drum(coral, [0, height + 5, 0], 11, 8, 2, 8);
    beam(ivory, [0, height + 6, 0], [0, height + 12, 0], 1.2);
    return;
  }
  if (u > 0.25 && u < 0.266) {
    box(jade, [0, 3, 0], [28, 6, d - 5]);
    const mast: SitePoint = [0, u < 0.256 ? 43 : u < 0.26 ? 29 : 19, 0];
    beam(ivory, [0, 6, 0], mast, 1.2);
    beam(ivory, [-13, 10, -10], [0, 9, 0], 1);
    beam(ivory, [0, 9, 0], [9, 9, 12], 1);
    face(u < 0.256 ? coral : 0xe3bb51, mast, [0, 9, -1], [-13, 10, -10]);
    face(ivory, mast, [0, 9, 1], [9, 9, 12]);
    return;
  }
  for (const z of [-d / 2 + 3, d / 2 - 3]) {
    beam(ivory, [-13, 0, z], [-10, 16, z], 2.4);
    beam(ivory, [10, 0, z], [10, 23, z], 2.4);
  }
  box(jade, [8, 5, 0], [10, 10, d - 4]);
  beam(coral, [-16, 14, 0], [15, 24.5, 0], d, 2.2);
}

function switchyard(site: Parcel, u: number, d: number) {
  const { box, beam, drum } = site;
  const stone = 0xc9a47b,
    red = 0x9d5034,
    iron = 0x554039;
  if (u < 0.49 || (u > 0.515 && u < 0.527)) {
    const h = u < 0.48 ? 13 : u < 0.49 ? 19 : 27;
    for (const z of [-d * 0.23, d * 0.23]) {
      drum(stone, [2, h * 0.5, z], 6, 6, h);
      drum(red, [2, h - 2, z], 6.3, 6.3, 2);
      drum(iron, [2, h + 1.6, z], 6.1, 2.1, 3.2);
      beam(iron, [-10, 3, z], [0, 3, z], 2.5);
    }
    box(red, [-11, 2.5, 0], [4, 5, d - 3]);
  } else if (u > 0.558 || (u > 0.491 && u < 0.503)) {
    const height = u < 0.53 ? 17 : 10;
    box(stone, [1, height / 2, 0], [25, height, d - 4]);
    box(iron, [-11.8, height / 2, -1], [1, height - 4, d * 0.54]);
    box(0x42545b, [-4, height + 2, 0], [13, 4, d - 6]);
    beam(red, [-16, height + 6, 0], [16, height + 0.5, 0], d, 2.1);
  } else if (u > 0.528 && u < 0.548) {
    const h = u < 0.54 ? 45 : 30;
    for (const x of [-10, 10])
      for (const z of [-9, 9])
        beam(iron, [x, 0, z], [x * 0.5, h, z * 0.7], 2.6);
    box(stone, [0, h, 0], [19, 6, 19]);
    box(ink, [0, h + 5, 0], [17, 4, 17]);
    box(red, [0, h + 8, 0], [22, 2, 22]);
    box(0xa8593b, [0, 6, 0], [15, 12, d - 2]);
  } else {
    for (const x of [-9, 9]) {
      box(iron, [x, 1.5, 0], [12, 3, d - 4]);
      for (const z of [-d * 0.27, 0, d * 0.27]) {
        drum(red, [x, 8, z], 2.2, 1.6, 10, 6);
        drum(stone, [x, 11, z], 3, 3, 2, 6);
      }
      box(0x9d7850, [x, 14, 0], [3, 2, d - 3]);
    }
  }
}

function freight(site: Parcel, u: number, d: number) {
  const { box, beam } = site;
  const rust = 0x9d4845,
    steel = 0x6a8188;
  if (u < 0.178 || u > 0.204) {
    for (const x of [-10, 1, 12]) {
      const stack = x < 0 ? 2 : u > 0.204 ? 3 : 1;
      for (let i = 0; i < stack; i++) {
        const y = 3.7 + i * 7.4;
        box(i === 1 || x === 1 ? rust : steel, [x, y, 0], [10, 7.4, d - 2]);
        box(ink, [x, y, -d / 2 + 0.8], [8, 5.6, 0.6]);
      }
    }
  } else if (u < 0.187) {
    for (const x of [-12, 12])
      for (const z of [-d * 0.35, d * 0.35])
        beam(rust, [x, 0, z], [x, 30, z], 3, 4);
    box(steel, [0, 30, 0], [31, 6, d - 3]);
    box(ink, [9, 24, 0], [10, 7, d - 5]);
    box(amber, [14.1, 24, 0], [0.8, 2, d - 8]);
  } else {
    box(steel, [0, 6, 0], [30, 12, d - 4]);
    box(ink, [15, 5, 0], [1, 9, d - 7]);
    box(glass, [15.6, 8, 0], [0.8, 1.8, d - 10]);
    box(rust, [0, 13, 0], [34, 2, d - 1]);
  }
}

function ferry(site: Parcel, u: number, w: number, d: number) {
  const { box, beam, face } = site;
  const wall = 0x91aabc;
  const ferry = u < 0.13;
  const s = ferry ? -1 : 1;
  const edge = s * (w / 2 - 1);
  if (u > 0.12 && u < 0.13) {
    box(wall, [2, 5.5, 3], [w - 4, 11, d - 6]);
    box(ink, [2, 4.3, -d / 2 + 5.85], [w - 6, 8.6, 0.5]);
    for (const x of [-2, 2, 6])
      box(amber, [x, 6.3, -d / 2 + 5.5], [2.6, 1.4, 0.4]);
    for (const z of [-d / 2 + 1, d / 2 - 1])
      box(wall, [edge, 5, z], [1.5, 10, 1.5]);
    box(0x93566c, [0, 10.5, 0], [w + 2, 1.6, d + 2]);
    box(glass, [edge - 1, 9.4, 0], [0.8, 1, d - 2]);
    box(amber, [1, 9.4, -d / 2 + 0.1], [w - 4, 1, 0.6]);
  } else if (u < 0.068 || (u > 0.298 && u < 0.308)) {
    const h = u < 0.06 || u > 0.303 ? 19 : 27;
    for (const z of [-d * 0.42, d * 0.42]) {
      beam(wall, [-13, 0, z], [-11, h, z], 3);
      beam(wall, [13, 0, z], [11, h, z], 3);
    }
    box(ink, [0, h, 0], [32, 5, d]);
    box(0x426575, [0, h + 4, 0], [26, 4, d - 5]);
    box(glass, [0, h + 4, -d / 2 + 2.4], [22, 2, 1]);
    box(amber, [edge, h, 1], [0.8, 1.5, d - 8]);
    box(0x8c4a4b, [5, 3, 0], [9, 6, d - 6]);
  } else if (u < 0.097 || (u > 0.28 && u < 0.29)) {
    const h = u < 0.084 ? 19 : 12;
    box(0x44647a, [0, h / 2, 0], [w - 4, h, d - 5]);
    box(ink, [0, 6, -d / 2 + 2.2], [w - 10, 11, 1]);
    for (const z of [-d / 2 + 2.5, d / 2 - 2.5]) {
      face(wall, [-w / 2, h, z], [0, h + 8, z], [w / 2, h, z]);
    }
    for (const side of [-1, 1])
      beam(0x7d5866, [0, h + 8, 0], [(side * w) / 2, h, 0], d, 2);
    box(amber, [edge - s * 0.8, h - 3, 0], [1, 2, d - 9]);
  } else {
    const h = u < 0.115 ? 10 : 14;
    box(0x386074, [0, h / 2, 0], [w, h, d - 1]);
    box(ink, [edge + s, h - 3, 0], [0.8, 4, d - 3]);
    for (const z of [-d * 0.3, 0, d * 0.3])
      box(
        u < 0.115 ? amber : glass,
        [edge + s * 1.35, h - 3, z],
        [0.6, 2, d * 0.19],
      );
    box(0x627085, [0, h + 1, 0], [w + 3, 2, d + 1]);
    box(ink, [-s * w * 0.21, h + 4, 2], [w * 0.32, 4, d * 0.54]);
  }
}

export function buildFrontage(
  site: Parcel,
  name: string,
  u: number,
  width: number,
  depth: number,
  retaining: number,
) {
  switch (name) {
    case "LIDO GARDENS":
    case "BREAKWATER PROMENADE":
      return lido(site, u, depth, retaining);
    case "PALM MARINA":
      return marina(site, u, depth);
    case "MAINTENANCE SETTLEMENT":
      return switchyard(site, u, depth);
    case "BONDED QUAY":
      return freight(site, u, depth);
    case "FERRY WORKS":
    case "SHIPWRIGHTS":
      return ferry(site, u, width, depth);
  }
}
