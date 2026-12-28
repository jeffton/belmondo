import type { Survey } from "./relief.ts";
import type { SitePoint } from "./scenic-site.ts";

const midnight = 0x23233e;
const pearl = 0xffe6d9;
const enamel = 0xd95352;
const satin = 0x8db0bc;

export function railBed(
  site: Survey,
  x: number,
  y: number,
  z: number,
  width: number,
) {
  for (const sign of [-1, 1]) {
    site.box(midnight, [x, y + 7.6, z + sign * 7], [width, 2, 4]);
    site.box(satin, [x, y + 8.8, z + sign * 7], [width, 1.3, 2]);
    site.box(midnight, [x, y + 5, z + sign * 17], [width, 4, 2]);
    site.box(satin, [x, y - 6, z + sign * 16], [width, 2.4, 4]);
    for (let i = 0; i < 8; i++) {
      const left = x - width / 2 + ((i + 0.5) * width) / 8;
      site.box(
        { lit: 0xbb7593 },
        [left, y + 5, z + sign * 18],
        [width / 8 - 8, 1.3, 1],
      );
    }
  }
}

function cab(s: Survey, sign: number) {
  const shape = [
    [114, 9, 7],
    [128, 10, 9],
    [145, 12, 6],
    [150, 15, 4],
    [148, 18, 5],
    [131, 23, 9],
    [120, 29, 9],
    [114, 30, 8],
  ];
  const p = (i: number, side: number): SitePoint => {
    const [x, y, z] = shape[i];
    return [sign * x, y, side * z];
  };
  for (const [i, tint] of [
    midnight,
    midnight,
    enamel,
    pearl,
    midnight,
    0x54607a,
    pearl,
  ].entries()) {
    s.face(tint, p(i, -1), p(i, 1), p(i + 1, 1), p(i + 1, -1));
  }
  for (const side of [-1, 1]) {
    const rear = (y: number, w: number): SitePoint => [sign * 114, y, side * w];
    s.face(satin, p(0, side), p(1, side), rear(12, 11));
    s.face(pearl, rear(12, 11), p(1, side), p(5, side), rear(26, 11));
    s.face(midnight, p(6, side), p(5, side), rear(26, 11), rear(28, 10));
    s.face(satin, p(7, side), p(6, side), rear(28, 10));
    s.face(enamel, p(1, side), p(2, side), p(3, side), p(4, side));
    s.face(pearl, p(1, side), p(4, side), p(5, side));
    s.face(
      { lit: 0x8fbbd4 },
      rear(20, 11.12),
      [sign * 129, 22, side * 9.5],
      [sign * 118, 26, side * 10.4],
      rear(26, 11.12),
    );
    s.face(
      { lit: 0x96aab6 },
      rear(14.1, 11.1),
      [sign * 139, 16, side * 7.5],
      [sign * 137, 17, side * 8.2],
      rear(15, 11.1),
    );
    s.box({ lit: 0xffeac2 }, [sign * 147.7, 16, side * 4.8], [5, 1.8, 1.9]);
  }
}

export function studioExpress(s: Survey) {
  for (const sign of [-1, 1]) cab(s, sign);
  const profile = [
    [7, 9, midnight],
    [11, 12, satin],
    [11, 14, enamel],
    [11, 17, pearl],
    [11, 26, midnight],
    [10, 28, pearl],
    [8, 30, satin],
    [-8, 30, satin],
  ];
  for (let car = 0; car < 3; car++) {
    const x = (car - 1) * 77;
    const a = x - 37,
      b = x + 37;
    s.face(midnight, [a, 9, -7], [b, 9, -7], [b, 9, 7], [a, 9, 7]);
    if (car < 2) {
      s.box(midnight, [x + 38.5, 19, 0], [4, 18, 19]);
      for (const end of [b, b + 3]) {
        s.face(
          midnight,
          [end, 9, -7],
          [end, 9, 7],
          [end, 12, 11],
          [end, 12, -11],
        );
        s.face(
          midnight,
          [end, 12, -11],
          [end, 12, 11],
          [end, 26, 11],
          [end, 26, -11],
        );
        s.face(
          midnight,
          [end, 26, -11],
          [end, 26, 11],
          [end, 30, 8],
          [end, 30, -8],
        );
      }
    }
    for (const side of [-1, 1]) {
      const wall = (dx: number, y: number, w = 11.15): SitePoint => [
        dx,
        y,
        side * w,
      ];
      for (let j = 1; j < profile.length; j++) {
        const [w, y] = profile[j - 1],
          [top, h, color] = profile[j];
        if (top < 0 && side === -1) continue;
        s.face(
          color,
          wall(a, y, w),
          wall(b, y, w),
          wall(b, h, top),
          wall(a, h, top),
        );
      }
      s.face(
        { lit: 0xb1a59f },
        wall(a + 2, 14),
        wall(b - 2, 14),
        wall(b - 2, 15),
        wall(a + 2, 15),
      );
      for (let i = 0; i < 7; i++) {
        const k = x + (i - 3) * 9;
        const tint = (i + car * 3) % 7;
        const hue = [
          0x88798b, 0xe69d68, 0xffdca1, 0x997980, 0xe48d5d, 0xc78167, 0x7d89a2,
        ][tint];
        s.face(
          { lit: hue },
          wall(k - 3.8, 20),
          wall(k + 2.7, 20),
          wall(k + 3.8, 25),
          wall(k - 2.7, 25),
        );
        if (tint < 4)
          s.face(
            midnight,
            wall(k - 2.1, 19, 11.3),
            wall(k + 1.6, 19, 11.3),
            wall(k + 0.8, 22, 11.3),
            wall(k - 1.6, 22, 11.3),
          );
      }
      s.face(
        { lit: 0xf19660 },
        wall(a + 4, 26),
        wall(b - 4, 26),
        wall(b - 6, 26.8),
        wall(a + 4, 26.8),
      );
      for (const end of [-1, 1]) {
        const edge = x + end * 34;
        s.face(
          enamel,
          wall(edge - 2.1, 13),
          wall(edge + 2.1, 13),
          wall(edge + 2.1, 25),
          wall(edge - 2.1, 25),
        );
        s.face(
          { lit: 0xadccce },
          wall(edge - 1.1, 19, 11.4),
          wall(edge + 1.1, 19, 11.4),
          wall(edge + 1.1, 24, 11.4),
          wall(edge - 1.1, 24, 11.4),
        );
      }
    }
    s.box(satin, [x, 30.5, 0], [32, 2, 12]);
    for (const dx of [-26, 26]) s.box(midnight, [x + dx, 10, 0], [14, 4, 16]);
  }
}
