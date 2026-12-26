import type { Survey } from "./relief.ts";
import type { SitePoint } from "./scenic-site.ts";

const shell = 0xffe6bc,
  jade = 0x53b8aa,
  coral = 0xff6142,
  gold = 0xffb03d,
  stone = 0xa48168,
  shadow = 0x22535f;

function cabin(s: Survey, [x, y, z]: SitePoint, paint: number) {
  s.box(shadow, [x, y - 4, z], [3, 9, 3]);
  s.box(shell, [x, y - 9, z], [20, 3, 17]);
  s.box(shadow, [x, y - 15, z], [16, 10, 14]);
  s.box(paint, [x, y - 21, z], [18, 8, 16]);
  for (const d of [-1, 1]) s.box(paint, [x + 7 * d, y - 14, z], [2, 10, 15]);
}

export function lidoWheel(s: Survey) {
  const deck = s.footing(0, 0, 156, 100, stone, 248);
  const hub = deck + 154;
  s.box(shadow, [0, deck + 7, 0], [148, 14, 89]);
  s.box(shell, [0, deck + 14, 0], [166, 5, 96]);
  for (const side of [-1, 1]) {
    for (const foot of [-65, 65]) {
      s.beam(shell, [foot, deck + 15, 39 * side], [0, hub, 18 * side], 10);
      s.beam(coral, [foot, deck + 15, 39 * side], [0, hub - 35, 18 * side], 5);
    }
    s.beam(jade, [0, hub - 45, 18 * side], [0, hub, 18 * side], 13);
  }
  s.beam(coral, [0, hub, -28], [0, hub, 28], 23);
  const rim = (i: number, radius: number, z: number): SitePoint => {
    const angle = (i * Math.PI) / 16;
    return [radius * Math.cos(angle), hub + radius * Math.sin(angle), z];
  };
  for (let i = 0; i < 32; i++) {
    for (const z of [-11, 11]) {
      s.face(
        shell,
        rim(i, 103, z),
        rim(i, 112, z),
        rim(i + 1, 112, z),
        rim(i + 1, 103, z),
      );
      if (i % 2 === 0) s.beam(jade, [0, hub, z], rim(i, 107, z), 3);
    }
    s.face(
      coral,
      rim(i, 112, -11),
      rim(i, 112, 11),
      rim(i + 1, 112, 11),
      rim(i + 1, 112, -11),
    );
    if (i % 2 === 0) {
      s.beam(shadow, rim(i, 108, -11), rim(i, 108, 11), 4);
      cabin(s, rim(i, 108, 0), i % 4 ? gold : coral);
    }
  }
}

function cableStation(s: Survey, [x, y, z]: SitePoint) {
  const base = s.footing(x, z, 63, 64, stone, y - 118);
  s.box(shell, [x, base, z], [71, 6, 71]);
  s.drum(shadow, [x, base + 8, z], 33, 31, 13);
  s.drum(coral, [x, base + 16, z], 35, 35, 5);
  s.drum(shell, [x, (base + y - 17) / 2, z], 30, 20, y - 49 - base);
  s.drum(jade, [x, y - 32, z], 21, 43, 14);
  s.drum(shadow, [x, y - 12, z], 39, 43, 26);
  s.drum(coral, [x, y + 2, z], 48, 48, 6);
  s.drum(shell, [x, y + 10, z], 48, 19, 11);
  s.drum(jade, [x, y + 21, z], 19, 6, 12);
  for (const side of [-1, 1])
    s.beam(shell, [x + side * 20, y - 37, z], [x + side * 42, y + 1, z], 6, 16);
}

export function ridgeLift(s: Survey) {
  const stations: SitePoint[] = [
    [-2310, 410, 214],
    [-2615, 537, -232],
    [-2610, 495, -602],
  ];
  stations.forEach((station) => cableStation(s, station));
  for (let i = 1; i < stations.length; i++) {
    const [x, y, z] = stations[i - 1];
    const [a, b, c] = stations[i];
    for (const side of [-1, 1]) {
      const cable = (t: number): SitePoint => [
        x + t * (a - x) + side * 16,
        y + t * (b - y) - 74 * t * (1 - t),
        z + t * (c - z),
      ];
      for (let j = 0; j < 8; j++)
        s.beam(shadow, cable(j / 8), cable((j + 1) / 8), 1.65);
      for (const t of side === 1 ? [0.25, 0.75] : [0.5])
        cabin(s, cable(t), side === 1 ? coral : gold);
    }
  }
}

export function oceanClub(
  s: Survey,
  deck: number,
  floors: number,
  accent: number,
) {
  const base = s.footing(0, 0, 118, 117, stone, deck);
  const top = base + 27 + floors * 19;
  s.box(shell, [0, base + 5, 0], [122, 10, 120]);
  s.box(shadow, [0, base + 16, 0], [103, 13, 104]);
  s.box(accent, [0, base + 24, 0], [126, 6, 118]);
  const curve = [
    [-48, -26],
    [-39, -44],
    [-18, -52],
    [12, -53],
    [36, -46],
    [46, -31],
    [46, 30],
    [32, 46],
    [-37, 46],
    [-48, 28],
  ];
  for (let j = 0; j < curve.length; j++) {
    const p = (i: number, y: number, size: number): SitePoint => {
      const [x, z] = curve[i % curve.length];
      return [x * size, y, z * size];
    };
    const band = (
      paint: number,
      lo: number,
      hi: number,
      r: number,
      k: number,
    ) =>
      s.face(paint, p(j, lo, r), p(j + 1, lo, r), p(j + 1, hi, k), p(j, hi, k));
    for (let i = 0; i < floors; i++) {
      const y = base + 27 + i * 19;
      band(j % 4 === 0 ? 0x428f99 : shadow, y, y + 12, 0.93, 0.93);
      band(stone, y + 12, y + 14, 0.93, 1.05);
      band(shell, y + 14, y + 19, 1.05, 1.05);
      if (i + 1 < floors)
        band(j % 2 ? jade : accent, y + 19, y + 19, 1.05, 0.93);
    }
    s.face(shell, p(j, top, 1.05), p(j + 1, top, 1.05), [0, top, 0]);
  }
  for (const x of [-39, 39])
    s.box(accent, [x, (base + top) / 2 + 17, 21], [19, top - base + 9, 62]);
  s.box(shell, [0, top + 8, 7], [58, 16, 54]);
  s.box(shadow, [0, top + 20, 7], [63, 9, 63]);
  s.box(accent, [0, top + 26, 7], [77, 5, 70]);
  for (const x of [-12, 0, 12])
    s.box(shell, [x, top + 36, 7], [6, 36 - Math.abs(x), 30]);
  return top;
}
