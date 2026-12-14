import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, type Survey } from "./relief.ts";

const basalt = 0x433d43,
  copper = 0xd35e33,
  ivory = 0xffdb9c,
  iron = 0x334a54;
const conductor = 0x352c36;

function contacts(s: Survey, radius: number, height: number) {
  return [-radius, radius].map((x) => s.point([x, height, 0]));
}

function feeder(site: Survey, height: number) {
  const y = site.footing(0, 0, 24, 18, basalt);
  const crown = y + height;
  for (const side of [-1, 1]) {
    site.beam(iron, [side * 9, y, 0], [side * 3, crown - 35, 0], 4, 6);
    site.beam(
      copper,
      [side * 3, crown - 36, 0],
      [side * 16, crown - 3, 0],
      5,
      6,
    );
    site.beam(
      iron,
      [side * 3, crown - 27, 0],
      [side * 29, crown - 4, 0],
      2.7,
      3,
    );
    site.box(ivory, [side * 26, crown - 7, 0], [3, 12, 3]);
  }
  site.box(basalt, [0, crown - 35, 0], [13, 10, 10]);
  site.box(ivory, [0, crown - 2, 0], [62, 4, 8]);
  site.box(copper, [0, crown + 1, 0], [35, 2, 7]);
  return contacts(site, 26, crown - 12);
}

function switchyard(s: Survey) {
  const y = s.footing(0, 0, 66, 56, basalt);
  s.box(iron, [0, y + 11, 0], [61, 22, 44]);
  s.box(copper, [0, y + 23, 0], [63, 3, 46]);
  for (const sign of [-1, 1]) {
    const x = sign * 18;
    s.box(ivory, [x, y + 31, 0], [22, 14, 30]);
    for (const d of [-1, 0, 1])
      s.box(iron, [x + d * 6, y + 31, 0], [3, 12, 34]);
    s.drum(iron, [x, y + 47, 0], 6, 4, 19, 8);
    s.drum(ivory, [x, y + 56, 0], 5, 5, 7, 8);
    s.drum(copper, [x, y + 62, 0], 3, 3, 6, 8);
  }
  return { y, lugs: contacts(s, 18, y + 64) };
}

function inlet(s: Survey) {
  const { y, lugs } = switchyard(s);
  // The feeder duct enters the retaining wall beneath the outermost cells.
  s.beam(iron, [-46, 494, 18], [-32, y + 6, 18], 5, 4);
  s.beam(iron, [-32, y + 6, 18], [-23, y + 6, 18], 5, 4);
  s.box(ivory, [-29, y + 7, 18], [7, 10, 8]);
  return lugs;
}

function separationWorks(s: Survey) {
  const { y, lugs } = switchyard(s);
  const slab = s.footing(103, 21, 125, 108, basalt);
  s.box(ivory, [103, slab + 22, 21], [118, 45, 103]);
  s.box(iron, [103, slab + 43, 21], [119, 10, 104]);
  s.box(copper, [103, slab + 49, 21], [124, 4, 107]);
  s.beam(iron, [28, y + 15, 0], [53, slab + 19, 0], 12, 14);
  for (const [x, z, height] of [
    [74, 28, 97],
    [110, 28, 128],
    [143, 28, 84],
  ]) {
    s.drum(iron, [x, slab + height / 2, z], 14, 14, height, 10);
    s.drum(ivory, [x, slab + height - 16, z], 14.5, 14.5, 29, 10);
    s.drum(copper, [x, slab + height, z], 16, 16, 6, 10);
    s.drum(iron, [x, slab + height + 6, z], 12, 8, 6, 10);
  }
  const store = s.footing(205, 51, 70, 116, basalt);
  for (const z of [25, 79]) {
    s.drum(ivory, [205, store + 28, z], 26, 25, 57, 12);
    s.drum(copper, [205, store + 49, z], 26, 26, 6, 12);
    s.drum(iron, [205, store + 60, z], 25, 9, 9, 12);
    s.beam(iron, [205, store + 63, z], [205, store + 76, z], 6);
  }
  s.beam(iron, [205, store + 76, 25], [205, store + 76, 79], 6);
  s.beam(iron, [205, store + 76, 25], [143, slab + 74, 25], 6);
  return lugs;
}

function span(site: Survey, a: THREE.Vector3, b: THREE.Vector3) {
  const length = Math.hypot(a.x - b.x, a.z - b.z);
  const sag = length / 19;
  let previous = a;
  for (let i = 1; i <= 6; i++) {
    const t = i / 6;
    const end = a.clone().lerp(b, t);
    end.y -= 4 * sag * t * (1 - t);
    site.beam(conductor, previous.toArray(), end.toArray(), 1.65);
    previous = end;
  }
}

// Surveyed in plan, from the separation works past the stands to the
// service shelf on the high side of the three complete terraces.
const route = [
  [310, -254, 0],
  [265, -73, 87],
  [255, 150, 122],
  [222, 350, 112],
  [181, 540, 121],
  [184, 651, 145],
  [133, 788, 127],
  [55, 894, 135],
  [-133, 1013, 134],
  [-336, 1123, 113],
  [-522, 1223, 118],
  [-662, 1333, 105],
  [-780, 1432, 98],
  [-974, 1529, 109],
  [-1091, 1564, 94],
  [-1288.5, 1577.2, 0],
];

export function buildSolarGrid(
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const yard = region(scene, "solar-switchgear", textures, environment);
  const line = region(scene, "solar-grid", textures, environment);
  const wires = region(scene, "solar-conductors", textures, environment);
  const world = wires.local(0, 0);
  const nodes = route.map(([x, z, height], i) => {
    if (!i) return separationWorks(yard.local(x, z, -0.23));
    if (i === route.length - 1) return inlet(yard.local(x, z, -1.73));
    const [ax, az] = route[i - 1],
      [bx, bz] = route[i + 1];
    const incoming = Math.atan2(x - ax, z - az);
    const outgoing = Math.atan2(bx - x, bz - z);
    return feeder(line.local(x, z, (incoming + outgoing) / 2), height);
  });
  for (let i = 1; i < nodes.length; i++) {
    for (let j = 0; j < 2; j++) span(world, nodes[i - 1][j], nodes[i][j]);
  }
  yard.finish();
  line.finish();
  wires.finish();
}
