import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, type Survey } from "./relief.ts";
import type { SitePoint } from "./scenic-site.ts";

const ceramic = 0xffe6bc,
  heatshield = 0xc76843,
  graphite = 0x282736,
  enamel = 0x63acac,
  collar = 0x744040;

function pressureHead(s: Survey, y: number) {
  const pad = s.footing(0, 0, 49, 51, graphite);
  s.drum(heatshield, [0, (pad + y) / 2, 0], 22, 16, y - pad, 8);
  s.drum(graphite, [0, y, 0], 18, 18, 27, 8);
  s.drum(ceramic, [0, y + 16, 0], 20, 20, 8, 8);
  s.drum(enamel, [0, y + 24, 0], 17, 12, 9, 8);
  s.drum(graphite, [0, y + 30, 0], 13, 13, 4, 8);
}

function yoke(s: Survey, y: number) {
  const pad = s.footing(0, 0, 64, 33, graphite);
  for (const d of [-1, 1]) {
    const foot: SitePoint = [d * 25, pad, 0];
    const elbow: SitePoint = [d * 16, y - 10, 0];
    const head: SitePoint = [d * 9, y + 83, 0];
    s.beam(ceramic, foot, elbow, 12, 19);
    s.beam(heatshield, elbow, head, 11, 14);
    s.beam(ceramic, [d * 17, y + 14, 0], head, 6, 9);
    s.beam(graphite, [d * 14, y - 19, 0], [0, pad + (y - pad) * 0.25, 0], 6);
    s.beam(graphite, elbow, [0, y - 30, 0], 6);
  }
  s.box(graphite, [0, y - 12, 0], [47, 11, 26]);
  s.box(collar, [0, y, 0], [24, 25, 14]);
  s.box(enamel, [0, y + 15, 0], [38, 6, 22]);
  s.box(graphite, [0, y + 79, 0], [37, 13, 21]);
  s.box({ lit: 0xffae5f }, [0, y + 83, 0], [38, 3, 22]);
  s.box(ceramic, [0, y + 88, 0], [33, 6, 18]);
}

function insulatedMain(
  s: Survey,
  y: number,
  length: number,
  slope: number,
  start: boolean,
  end: boolean,
) {
  const edge = (i: number, z: number): SitePoint => {
    const a = ((i + 0.5) * Math.PI) / 4;
    return [Math.sin(a) * 10, y + z * slope + Math.cos(a) * 10, z];
  };
  for (let i = 0; i < 8; i++) {
    s.face(
      i === 3 || i === 4 ? heatshield : ceramic,
      edge(i, 0),
      edge(i + 1, 0),
      edge(i + 1, length),
      edge(i, length),
    );
  }
  for (const d of [-1, 1]) {
    const z = d === 1 ? 0 : length;
    if (d === 1 ? start : end) continue;
    for (const fraction of [0.2, 0.42]) {
      const p = z + d * fraction * length;
      const anchor: SitePoint = [0, y + slope * p + 9, p];
      s.beam(graphite, [0, y + slope * z + 79, z], anchor, 2.8);
      s.box(collar, [0, y + slope * p, p], [22, 22, 7]);
    }
  }
}

export function buildCinderSiphons(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  function siphon(name: string, route: SitePoint[]) {
    const works = region(
      scene,
      "cinder-" + name,
      textures,
      environment,
      "self-lit",
    );
    for (const [i, [x, y, z]] of route.entries()) {
      const [ax, , az] = route[i - 1] ?? route[i];
      const [bx, by, bz] = route[i + 1] ?? route[i];
      const support = works.local(x, z, Math.atan2(bx - ax, bz - az));
      if (!i || i === route.length - 1) pressureHead(support, y);
      else yoke(support, y);
      if (i === route.length - 1) break;
      const span = works.local(x, z, Math.atan2(bx - x, bz - z));
      const length = Math.hypot(bx - x, bz - z);
      insulatedMain(
        span,
        y,
        length,
        (by - y) / length,
        i === 0,
        i === route.length - 2,
      );
    }
    works.finish();
  }
  siphon("ridge-supply", [
    [1587, 202, 265],
    [1572, 239, 471],
    [1505, 238, 877],
    [1315, 164, 978],
  ]);
  siphon("exchange-return", [
    [387, 180, 1286],
    [192, 203, 1086],
    [-82, 195, 1002],
    [-375, 179, 1005],
  ]);
  siphon("furnace-bypass", [
    [-1062, 240, 736],
    [-1167, 214, 409],
    [-1157, 186, 113],
    [-1198, 133, -126],
  ]);
  siphon("sulfur-field", [
    [-433, 117, -1616],
    [-198, 152, -1659],
    [61, 169, -1576],
    [203, 193, -1520],
  ]);
}
