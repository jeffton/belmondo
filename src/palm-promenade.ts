import * as THREE from "three";
import { region, type Survey } from "./relief.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { scenicBatch, siteFrame, type SitePoint } from "./scenic-site.ts";

const shell = 0xffe6bc,
  jade = 0x53b8aa,
  coral = 0xff6142,
  stone = 0xa48168,
  shadow = 0x22535f;

function cabinShape(
  environment: EnvironmentSurface,
  textures: CircuitTextures,
) {
  const batch = scenicBatch();
  const s = siteFrame(batch, new THREE.Vector3(), 0, environment);
  s.box(shadow, [0, -3.5, 0], [2.5, 8, 2.5]);
  s.box(shell, [0, -8, 0], [20, 2, 17]);
  const rim = (i: number, y: number, w: number): SitePoint => {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    return [w * Math.cos(a), y, 0.82 * w * Math.sin(a)];
  };
  for (let i = 0; i < 8; i++) {
    const band = (y: number, r: number, h: number, t: number, paint: number) =>
      s.face(
        paint,
        rim(i, y, r),
        rim(i + 1, y, r),
        rim(i + 1, h, t),
        rim(i, h, t),
      );
    band(-9, 9.8, -16, 10, i % 2 ? 0x377c97 : 0x274860);
    band(-16, 10, -18, 10.6, shell);
    band(-18, 10.6, -23, 8.5, 0xff9637);
    band(-23, 8.5, -25, 6.6, 0xc53621);
    s.face(shadow, rim(i, -25, 6.6), rim(i + 1, -25, 6.6), [0, -25, 0]);
  }
  const template = new THREE.Group();
  batch.mount(template, "cabin", textures);
  return template.children[0] as THREE.Mesh;
}

function gondolas(
  name: string,
  count: number,
  bounds: THREE.Sphere,
  cabin: THREE.Mesh,
) {
  const cars = new THREE.InstancedMesh(cabin.geometry, cabin.material, count);
  cars.name = name;
  cars.boundingSphere = bounds;
  cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const matrix = new THREE.Matrix4();
  const pin = new THREE.Vector3();
  for (let i = 0; i < count; i++)
    cars.setColorAt(i, new THREE.Color(i % 2 ? 0xffffff : 0xff9f94));
  function update(position: (index: number, target: THREE.Vector3) => void) {
    for (let i = 0; i < count; i++) {
      position(i, pin);
      cars.setMatrixAt(i, matrix.makeTranslation(pin.x, pin.y, pin.z));
    }
    cars.instanceMatrix.needsUpdate = true;
  }
  return { cars, update };
}

function wheelStand(s: Survey) {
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
  return hub;
}

function wheelRim(s: Survey) {
  const rim = (i: number, radius: number, z: number): SitePoint => {
    const angle = (i * Math.PI) / 16;
    return [radius * Math.cos(angle), radius * Math.sin(angle), z];
  };
  for (let i = 0; i < 32; i++) {
    for (const z of [-11, 11]) {
      s.face(
        i % 8 < 2 ? coral : shell,
        rim(i, 103, z),
        rim(i, 112, z),
        rim(i + 1, 112, z),
        rim(i + 1, 103, z),
      );
      if (i % 2 === 0) s.beam(jade, [0, 0, z], rim(i, 107, z), 3);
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

function ridgeLift(s: Survey) {
  const stations: SitePoint[] = [
    [-2310, 410, 214],
    [-2615, 537, -232],
    [-2610, 495, -602],
  ];
  stations.forEach((station) => cableStation(s, station));
  const lane: THREE.Vector3[] = [];
  for (let i = 1; i < stations.length; i++) {
    const [x, y, z] = stations[i - 1];
    const [a, b, c] = stations[i];
    for (let j = i === 1 ? 0 : 1; j <= 8; j++) {
      const t = j / 8;
      lane.push(
        new THREE.Vector3(
          x + t * (a - x),
          y + t * (b - y) - 74 * t * (1 - t),
          z + t * (c - z),
        ),
      );
    }
  }
  const cable = new THREE.CurvePath<THREE.Vector3>();
  const points = [1, -1].flatMap((side) =>
    (side === 1 ? lane : lane.slice().reverse()).map(
      (p) => new THREE.Vector3(p.x + side * 16, p.y, p.z),
    ),
  );
  for (let i = 0; i < points.length; i++) {
    const a = points[i],
      b = points[(i + 1) % points.length];
    s.beam(shadow, a.toArray(), b.toArray(), 1.65);
    cable.add(new THREE.LineCurve3(a, b));
  }
  const bounds = new THREE.Sphere().setFromPoints(points);
  bounds.radius += 30;
  return { cable, bounds };
}

export function buildPromenade(
  scene: THREE.Object3D,
  promenade: ReturnType<typeof region>,
  enamel: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const axle = new THREE.Group();
  axle.rotation.y = -1.02;
  const site = promenade.local(-353, 1675, axle.rotation.y);
  axle.position.copy(site.point([0, wheelStand(site), 0]));
  const rotor = new THREE.Group();
  const wheel = region(rotor, "palm-rim", enamel, environment);
  wheelRim(wheel.local(0, 0));
  wheel.finish();
  const cabin = cabinShape(environment, enamel);
  const seats = gondolas(
    "palm-lido-gondolas",
    16,
    new THREE.Sphere(new THREE.Vector3(), 138),
    cabin,
  );
  axle.add(rotor, seats.cars);
  const lift = region(scene, "palm-ridge-lift", enamel, environment);
  const { cable, bounds } = ridgeLift(lift.local(0, 0));
  lift.finish();
  const tram = gondolas("palm-cable-cars", 8, bounds, cabin);
  const rate = 23 / cable.getLength();
  scene.add(axle, tram.cars);
  function update(time: number) {
    const angle = time * 0.16;
    rotor.rotation.z = angle;
    seats.update((i, p) => {
      const theta = angle + (i * Math.PI) / 8;
      p.set(108 * Math.cos(theta), 108 * Math.sin(theta), 0);
    });
    tram.update((i, p) => cable.getPoint((time * rate + (i + 0.5) / 8) % 1, p));
  }
  update(0);
  return update;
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
