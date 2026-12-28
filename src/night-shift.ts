import * as THREE from "three";
import { siteFrame, type scenicBatch, type SitePoint } from "./scenic-site.ts";
import type { EnvironmentSurface } from "./environment.ts";
import type { Survey } from "./relief.ts";

const slate = 0x303853,
  girder = 0x829eaa,
  ice = 0x9de6ea,
  sodium = 0xffc57b,
  oxide = 0xc04943;

type Block = [x: number, z: number, yaw: number, crown: number, rows: number];

// Glazing is visible from the far bank, but these are not floodlights.
export function nightShift(
  batch: ReturnType<typeof scenicBatch>,
  environment: EnvironmentSurface,
  blocks: Block[],
) {
  for (const [x, z, yaw, top, rows] of blocks) {
    const s = siteFrame(batch, new THREE.Vector3(x, 0, z), yaw, environment);
    const plinth = s.footing(0, 0, 124, 91, girder, top - rows * 21 - 44);
    s.box(slate, [0, (top + plinth) / 2, 0], [114, top - plinth, 73]);
    s.box(0x447384, [0, top - rows * 21 - 11, 0], [120, 17, 84]);
    s.box(girder, [0, top, 0], [128, 8, 90]);
    s.box(oxide, [-21, top + 9, 0], [65, 13, 56]);
    for (const sign of [-1, 1]) {
      s.box(
        girder,
        [sign * 55, (top + plinth) / 2, 0],
        [9, top - plinth + 6, 82],
      );
      s.box(oxide, [sign * 53, top - 32, 0], [16, 69, 85]);
    }
    for (let i = 0; i < rows; i++) {
      const level = top - 17 - i * 21;
      for (const sign of [-1, 1]) {
        const edge = (a: number, h: number): SitePoint => [
          a,
          level + h,
          sign * 37,
        ];
        const end = (a: number, h: number): SitePoint => [
          sign * 60,
          level + h,
          a,
        ];
        const row = (wall: typeof edge, n: number) => {
          for (let k = 0; k < n; k++) {
            const code = Math.abs(
              (x + 13 * z + 7 * i + 11 * k + 3 * k * i + 5 * i * i + sign) % 17,
            );
            if (code <= 6) continue;
            const left = (k - n / 2) * 15 + 2;
            const glass =
              code < 10
                ? 0x507993
                : code < 12
                  ? ice
                  : code < 15
                    ? 0xd88764
                    : sodium;
            batch.polygon(
              { lit: glass },
              [
                wall(left, 0),
                wall(left + 11, 0),
                wall(left + 11, 7),
                wall(left, 7),
              ].map(s.point),
            );
          }
        };
        row(edge, 6);
        if (i > 2) row(end, 4);
      }
    }
  }
}

export function relayTower(s: Survey, y: number) {
  const bed = s.footing(0, 0, 124, 128, slate, 34);
  s.drum(girder, [0, (bed + y - 80) / 2, 0], 55, 24, y - 80 - bed, 8);
  s.drum(oxide, [0, y - 131, 0], 36, 31, 42, 8);
  s.drum(slate, [0, y - 82, 0], 47, 53, 34);
  s.drum({ lit: sodium }, [0, y - 76, 0], 51, 53, 9);
}

export function downlink(s: Survey, y: number, radius: number) {
  for (const sign of [-1, 1]) {
    s.beam(girder, [sign * 34, y - 72, 0], [sign * 14, y, -8], 17);
    s.beam(oxide, [sign * 14, y, -8], [0, y, -3], 12);
  }
  const bowl = (i: number, r: number, d: number): SitePoint => {
    const angle = (i * Math.PI) / 8;
    const h = r * Math.sin(angle);
    return [
      radius * r * Math.cos(angle),
      y + radius * (h * 0.8 + d * 0.6),
      radius * (d * 0.8 - h * 0.6),
    ];
  };
  const focus = bowl(0, 0, 0.87);
  for (let i = 0; i < 16; i++) {
    s.face(
      0x9dc5c7,
      bowl(0, 0, 0),
      bowl(i, 0.55, 0.09),
      bowl(i + 1, 0.55, 0.09),
    );
    s.face(
      i % 2 ? 0xcee0e6 : 0x9fbad1,
      bowl(i, 0.55, 0.09),
      bowl(i, 1, 0.32),
      bowl(i + 1, 1, 0.32),
      bowl(i + 1, 0.55, 0.09),
    );
    s.beam(oxide, bowl(i, 1, 0.32), bowl(i + 1, 1, 0.32), 6);
    if (i % 4 === 0) s.beam(slate, bowl(i, 1, 0.32), focus, 4);
  }
  s.box(slate, focus, [16, 16, 18]);
  s.box({ lit: 0xff7562 }, focus, [17, 4, 19]);
}

export function fittingBasin(s: Survey) {
  const dock = s.footing(0, 0, 219, 417, slate, 8);
  for (const side of [-1, 1]) {
    s.box(girder, [side * 92, dock + 14, 0], [28, 28, 400]);
    s.box(oxide, [side * 92, dock + 31, 0], [14, 8, 401]);
    const hull = [
      [-192, 4],
      [-126, 53],
      [-58, 67],
      [117, 67],
      [171, 53],
    ];
    for (let i = 0; i < hull.length - 1; i++) {
      const section = (j: number, y: number, scale: number): SitePoint => [
        side * hull[j][1] * scale,
        dock + y,
        hull[j][0],
      ];
      for (const [color, y0, y1, r0, r1] of [
        [oxide, 8, 51, 0.68, 0.91],
        [0x447384, 51, 84, 0.91, 1],
        [girder, 84, 91, 1, 1],
      ]) {
        s.face(
          color,
          section(i, y0, r0),
          section(i + 1, y0, r0),
          section(i + 1, y1, r1),
          section(i, y1, r1),
        );
      }
      s.face(
        slate,
        section(i, 91, 1),
        section(i + 1, 91, 1),
        section(i + 1, 91, 0),
        section(i, 91, 0),
      );
    }
    for (const z of [-46, -8, 30, 68, 106]) {
      s.beam(
        girder,
        [side * 48, dock + 90, z],
        [side * 63, dock + 150, z],
        8,
        9,
      );
      s.beam(
        oxide,
        [side * 63, dock + 150, z],
        [side * 45, dock + 169, z],
        9,
        9,
      );
    }
  }
  s.box(slate, [0, dock + 6, 0], [73, 12, 300]);
  s.box(oxide, [0, dock + 50, -192], [8, 83, 4]);
  s.box(slate, [0, dock + 50, 171], [107, 83, 4]);
  s.box(girder, [0, dock + 114, -81], [78, 48, 53]);
  s.box(slate, [0, dock + 138, -81], [98, 23, 63]);
  s.box({ lit: sodium }, [0, dock + 141, -81], [101, 9, 65]);
  s.box(girder, [0, dock + 152, -81], [109, 9, 70]);
  for (const [z, top] of [
    [-114, 245],
    [92, 286],
  ]) {
    const y = dock + top;
    for (const side of [-1, 1]) {
      for (const dir of [-1, 1])
        s.beam(
          oxide,
          [side * 92, dock + 31, z + dir * 56],
          [side * 96, y, z],
          13,
          16,
        );
      s.box(slate, [side * 96, y - 30, z], [29, 45, 43]);
      s.box({ lit: ice }, [side * 96, y - 25, z], [31, 8, 47]);
    }
    s.box(oxide, [0, y, z], [253, 25, 32]);
    s.box(girder, [0, y + 14, z], [263, 6, 37]);
    s.box(slate, [33, y - 16, z], [62, 29, 39]);
    s.box({ lit: sodium }, [33, y - 19, z], [64, 9, 42]);
    for (const x of [22, 44])
      s.beam(slate, [x, y - 28, z], [x, dock + 190, z], 3);
    s.box(oxide, [33, dock + 190, z], [51, 11, 16]);
  }
}
