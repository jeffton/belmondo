import * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import type { Track } from "./track.ts";
import {
  scenicBatch,
  scenicSite,
  siteFrame,
  type SitePoint,
} from "./scenic-site.ts";

const ceramic = 0xffe6bb,
  alloy = 0x536e76,
  umber = 0x663b34,
  vermilion = 0xf16832,
  carbon = 0x233141;

const dishRadius = 72;

function trackingDish(
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const batch = scenicBatch("self-lit");
  const site = siteFrame(batch, new THREE.Vector3(), 0, environment);
  const r = dishRadius;
  const dish = (i: number, radius: number, depth: number): SitePoint => {
    const a = (i * Math.PI) / 10;
    const h = Math.sin(a) * radius;
    return [
      r * Math.cos(a) * radius,
      r * (0.94 * h + 0.34 * (depth + 0.15)),
      r * (0.94 * (depth + 0.15) - 0.34 * h),
    ];
  };
  const focus = dish(0, 0, 0.79);
  for (let i = 0; i < 20; i++) {
    const edge = (radius: number, depth: number) =>
      [dish(i, radius, depth), dish(i + 1, radius, depth)] as const;
    const [a, b] = edge(1, 0.26);
    const [c, d] = edge(1, 0.19);
    site.face(ceramic, a, b, d, c);
    site.face(alloy, c, d, dish(0, 0, -0.15));
    if (i % 5 === 2) site.beam(carbon, a, focus, 2.8);
    const [l, m] = edge(0.52, 0.07);
    const [p, q] = edge(0.96, 0.26);
    site.face(carbon, a, b, q, p);
    const reflection = [
      0x476792, 0x354968, 0x263953, 0x253550, 0x39527c, 0x708ca1, 0xf5c080,
      0xffe7a5, 0xb38b71, 0x4c6d91,
    ][i % 10];
    batch.polygon({ lit: reflection }, [p, q, m, l].map(site.point));
    batch.polygon(
      { lit: i % 10 === 7 ? 0xefd2a1 : 0x20344c },
      [l, m, dish(0, 0, 0)].map(site.point),
    );
  }
  site.box(vermilion, focus, [15, 15, 14]);
  site.box({ lit: 0xffe8a3 }, [0, focus[1], focus[2] + 8], [10, 10, 3]);
  const head = new THREE.Group();
  batch.mount(head, "solar-tracking-dishes", textures);
  return head;
}

export function buildConcentrator(
  crest: Site,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
  tankTop: number,
) {
  const x = 6,
    z = 234;
  const base = crest.footing(x, z, 63, 62, umber);
  const pivot = base + dishRadius * 1.33;
  crest.drum(carbon, [x, base + 8, z], 30, 25, 16);
  crest.drum(vermilion, [x, base + 19, z], 25, 25, 7);
  const axis = crest.point([x, pivot, z]);
  const support = scenicBatch();
  const kit = siteFrame(support, axis, 2.24, environment);
  for (const side of [-1, 1]) {
    kit.beam(
      ceramic,
      [side * 18, base + 19 - pivot, 0],
      [side * 9, 0, 0],
      14,
      19,
    );
    kit.beam(alloy, [side * 12, -36, 0], [side * 27, 0, 0], 6);
  }
  kit.beam(carbon, [-29, 0, 0], [29, 0, 0], 18);
  const level = Math.max(tankTop + 14, base + 43);
  crest.beam(vermilion, [13, tankTop, 57], [13, level, 57], 7);
  crest.beam(ceramic, [13, level, 57], [x, level, z], 8);
  crest.beam(vermilion, [x, level, z], [x, base + 14, z], 8);
  for (const t of [0.33, 0.67]) {
    const a = 13 + t * (x - 13),
      b = 57 + t * (z - 57);
    const y = crest.footing(a, b, 18, 18, umber);
    crest.beam(carbon, [a, y, b], [a, level, b], 9);
    crest.box(vermilion, [a, level, b], [13, 12, 13]);
  }
  const station = crest.finish();
  support.mount(station, "solar-trunnion", textures);
  const head = trackingDish(textures, environment);
  head.rotation.order = "YXZ";
  head.rotation.y = 2.24;
  head.position.copy(axis);
  station.add(head);
  const receiver = environment.animateLandmark;
  environment.animateLandmark = (time) => {
    receiver?.(time);
    head.rotation.x = 0.22 * Math.sin(time * 0.52);
  };
  environment.animateLandmark(0);
}

type Site = ReturnType<typeof scenicSite>;

function furnace({ footing, drum, beam, box, finish }: Site) {
  const y = footing(0, 0, 100, 100, umber);
  drum(carbon, [0, y + 16, 0], 48, 39, 32, 12);
  drum(vermilion, [0, y + 30, 0], 40, 40, 7, 12);
  drum(alloy, [0, y + 128, 0], 25, 16, 194, 12);
  for (const s of [-1, 1]) {
    for (const d of [-1, 1]) {
      const knee: SitePoint = [s * 13, y + 147, d * 13];
      beam(ceramic, [s * 33, y + 5, d * 33], knee, 18, 19);
      beam(ceramic, knee, [s * 30, y + 207, d * 30], 18, 19);
      beam(vermilion, [s * 42, y + 8, d * 40], [s * 23, y + 145, d * 21], 6);
    }
    box(carbon, [0, y + 132, s * 18], [41, 12, 18]);
  }
  drum(umber, [0, y + 202, 0], 30, 57, 14, 16);
  drum(ceramic, [0, y + 212, 0], 58, 58, 7, 16);
  drum(carbon, [0, y + 222, 0], 49, 35, 14, 16);
  drum({ lit: 0xff9d38 }, [0, y + 246, 0], 36, 36, 36, 16);
  drum({ lit: 0xfff0ad }, [0, y + 246, 0], 37, 37, 24, 16);
  drum(carbon, [0, y + 266, 0], 42, 48, 7, 16);
  drum(ceramic, [0, y + 273, 0], 50, 42, 9, 16);
  drum(vermilion, [0, y + 280, 0], 24, 22, 7, 12);
  for (const x of [-21, 21]) beam(carbon, [x, y + 273, 0], [x, y + 307, 0], 3);
  finish();
}

function heliostats(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const batch = scenicBatch();
  const f = track.frame(0.617 * track.length);
  const site = siteFrame(
    batch,
    f.p,
    Math.atan2(f.tangent.x, f.tangent.z),
    environment,
  );
  const { footing, beam, box } = site;
  for (const [x, n, h] of [
    [126, 10, 27],
    [204, 8, 82],
  ]) {
    for (let i = 0; i < n; i++) {
      const z = (i - (n - 1) / 2) * 81;
      const base = footing(x, z, 27, 38, umber);
      beam(alloy, [x, base, z], [x, h, z], 13);
      const yaw = -z / 1100;
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      const point = (r: number, v: number): SitePoint => [
        x + r * 18 * c + v * 35 * s,
        h + r * 22,
        z + v * 35 * c - r * 18 * s,
      ];
      for (const d of [-1, 1]) {
        beam(ceramic, [x, h - 26, z], point(0, d * 0.72), 6);
        beam(ceramic, point(d, -1), point(d, 1), 3);
        beam(carbon, point(-1, d), point(1, d), 3);
      }
      box(carbon, [x, h - 2, z], [8, 7, 71], yaw);
      const stripe = [0xcc8370, 0xffd68d, 0x8292ae, 0x6985a2][i % 4];
      for (const [lit, a, b, c, d] of [
        [0x385578, -1, -0.88, -0.36, -1],
        [stripe, -0.88, -0.65, -0.13, -0.36],
        [0x1d344c, -0.65, 1, 1, -0.13],
      ]) {
        batch.polygon(
          { lit },
          [point(a, -1), point(b, -1), point(c, 1), point(d, 1)].map(
            site.point,
          ),
        );
      }
    }
  }
  const root = new THREE.Group();
  root.name = "solar-heliostats";
  batch.mount(root, root.name, textures);
  scene.add(root);
}

export function buildSolarFurnaces(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const metal = { ...textures, concrete: textures.paint };
  furnace(
    scenicSite(
      scene,
      "solar-salt-furnace",
      track,
      metal,
      environment,
      0.627,
      -164,
    ),
  );
  heliostats(scene, track, metal, environment);
}
