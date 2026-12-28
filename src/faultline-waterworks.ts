import * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, type Survey } from "./relief.ts";
import { scenicBatch, siteFrame, type SitePoint } from "./scenic-site.ts";
import type { Track } from "./track.ts";

const iron = 0x364448,
  shadow = 0x232e32,
  paint = 0xff7832,
  teal = 0x318986,
  ivory = 0xffedc4,
  stone = 0xc98e60;

function unloadingHouse(s: Survey, x: number, y: number) {
  const base = s.footing(x, 0, 130, 110, iron);
  const level = y - 59;
  for (const z of [-29, 29]) {
    s.drum(stone, [x, (level + base) / 2, z], 24, 24, level - base, 8);
    s.drum(paint, [x, level - 14, z], 25, 25, 11, 8);
    for (const dx of [-47, 47]) {
      s.box(iron, [x + dx, (y + base) / 2, z], [10, y - base, 10]);
      s.beam(teal, [x + dx, level - 45, z], [x, level, z], 8);
    }
  }
  s.box(teal, [x, level + 9, 0], [118, 20, 96]);
  s.box(shadow, [x, y - 20, 0], [98, 42, 136]);
  s.box(paint, [x, y + 3, 0], [130, 13, 145]);
  s.box(teal, [x, y + 18, 0], [86, 20, 72]);
  s.box(shadow, [x, y + 20, 0], [89, 8, 77]);
  s.box(ivory, [x, y + 29, 0], [100, 5, 85]);
}

function trestle(s: Survey, x: number, y: number) {
  const foot = s.footing(x, 0, 82, 98, iron);
  const leg = (side: number, end: number, t: number): SitePoint => [
    x + side * (32 - 24 * t),
    foot + (y - foot) * t,
    end * (40 - 30 * t),
  ];
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      s.beam(paint, leg(side, end, 0), leg(side, end, 1), 10);
      for (let i = 0; i < 4; i++) {
        const a = leg(side, end, i / 4);
        const top = (i + 1) / 4;
        s.beam(iron, a, i % 2 ? leg(side, -end, top) : leg(-side, end, top), 5);
        if (i < 3) {
          const b = side === end ? leg(side, -end, top) : leg(-side, end, top);
          s.beam(teal, leg(side, end, top), b, 5);
        }
      }
    }
    s.beam(teal, leg(side, side, 0.75), [x, y + 1, side * 26], 7);
    s.box(shadow, [x, y + 3, side * 45], [44, 9, 9]);
    s.box(ivory, [x, y + 8, side * 45], [46, 4, 12]);
  }
  s.box(iron, [x, y + 3, 0], [24, 11, 98]);
  s.box(paint, [x, y + 10, 0], [21, 7, 42]);
}

const orewayYaw = 0.42;

function oreway(
  s: Survey,
  root: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const towers: [number, number][] = [
    [-1380, 335],
    [-640, 369],
    [0, 362],
    [952, 258],
  ];
  unloadingHouse(s, ...towers[0]);
  unloadingHouse(s, ...towers[3]);
  const cable: THREE.Vector3[] = [];
  for (let i = 1; i < towers.length; i++) {
    const [a, p] = towers[i - 1],
      [b, q] = towers[i];
    if (i < towers.length - 1) trestle(s, b, q);
    for (let j = 0; j < 12; j++) {
      const t = j / 12;
      cable.push(
        new THREE.Vector3(
          a + t * (b - a),
          p + t * (q - p) - t * (1 - t) * (b - a) * 0.14,
          0,
        ),
      );
    }
  }
  cable.push(new THREE.Vector3(...towers[3], 0));
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let j = 1; j < cable.length; j++) {
    const a = cable[j - 1],
      b = cable[j];
    path.add(new THREE.LineCurve3(a, b));
    for (const z of [-45, 45])
      s.beam(shadow, [a.x, a.y, z], [b.x, b.y, z], 2.7);
  }
  const length = path.getLength();
  const transform = new THREE.Matrix4();
  const point = new THREE.Vector3();
  const lines = [-1, 1].map((side) => {
    const tub = scenicBatch();
    const kit = siteFrame(tub, new THREE.Vector3(), 0, environment);
    kit.box(iron, [0, 0, 0], [15, 5, 6]);
    for (const dx of [-11, 11]) kit.beam(iron, [0, 0, 0], [dx, -16, 0], 3);
    kit.drum(side < 0 ? teal : paint, [0, -26, 0], 9, 18, 16, 4);
    kit.drum(ivory, [0, -16, 0], 18, 20, 4, 4);
    if (side > 0) kit.drum(iron, [0, -12, 0], 17, 3, 6, 4);
    const template = new THREE.Group();
    tub.mount(template, "ore-tub", textures);
    const { geometry, material } = template.children[0] as THREE.Mesh;
    const carriers = new THREE.InstancedMesh(geometry, material, 9);
    carriers.name = "quarry-ore-carriers";
    carriers.position.copy(s.point([0, 0, side * 45]));
    carriers.rotation.y = orewayYaw;
    carriers.boundingSphere = new THREE.Sphere().setFromPoints(cable);
    carriers.boundingSphere.radius += 40;
    root.add(carriers);
    return (time: number) => {
      for (let j = 0; j < carriers.count; j++) {
        const phase = ((j + 0.25) / carriers.count + (time * 24) / length) % 1;
        path.getPoint(side > 0 ? phase : 1 - phase, point);
        carriers.setMatrixAt(j, transform.makeTranslation(point.x, point.y, 0));
      }
      carriers.instanceMatrix.needsUpdate = true;
    };
  });
  return (time: number) => {
    for (const move of lines) move(time);
  };
}

function aqueduct(s: Survey) {
  const level = 276;
  for (let i = -3; i <= 7; i++) {
    const x = i * 110;
    const spring = level - 45;
    const arc = (n: number, r: number, z: number): SitePoint => {
      const a = (n * Math.PI) / 12;
      return [
        x + r * Math.cos(a),
        spring + (((level - spring - 9) * r) / 46) * Math.sin(a),
        z,
      ];
    };
    for (let j = 0; j < 12; j++) {
      s.face(
        0x795b4b,
        arc(j, 46, -12),
        arc(j, 46, 12),
        arc(j + 1, 46, 12),
        arc(j + 1, 46, -12),
      );
      for (const z of [-12, 12]) {
        const a = arc(j, 55, z),
          b = arc(j + 1, 55, z);
        s.face(
          j % 3 === 1 ? ivory : 0xeec78d,
          arc(j, 46, z),
          arc(j + 1, 46, z),
          b,
          a,
        );
        s.face(stone, a, b, [b[0], level, z], [a[0], level, z]);
      }
    }
  }
  for (let x = -385; x <= 825; x += 110) {
    s.footing(x, 0, 21, 27, stone, level - 45);
    s.box(ivory, [x, level - 45, 0], [25, 6, 32]);
  }
  s.box(iron, [220, level + 2, 0], [1210, 6, 31]);
  s.box(teal, [220, level + 9, 0], [1210, 9, 25]);
  for (const z of [-13, 13]) s.box(ivory, [220, level + 14, z], [1210, 3, 5]);
  const base = s.footing(831, 0, 98, 86, iron);
  s.box(stone, [831, (base + level) / 2, 0], [84, level - base, 70]);
  s.box(teal, [831, level + 12, 0], [86, 26, 73]);
  s.box(shadow, [831, level + 18, 0], [88, 8, 76]);
  s.box(ivory, [831, level + 26, 0], [100, 4, 84]);
}

function flume(s: Survey, deck: number, raised: boolean) {
  const h = deck + (raised ? 48 : 34);
  for (const side of [-1, 1]) {
    const x = side * 35;
    s.box(iron, [x, (h + deck) / 2 - 7, 0], [9, h - deck + 14, 14]);
    s.box(teal, [x, h - 9, 0], [13, 9, 16]);
    s.beam(stone, [x, h - 14, 0], [side * 22, h - 2, 0], 10, 5);
    s.box(iron, [0, h + 12, 9 * side], [150, 3, 3]);
    const post = (j: number): SitePoint => [
      j * 18,
      h + (j % 2 ? 12 : 0),
      9 * side,
    ];
    for (let i = -4; i < 4; i++) {
      const [a, p, z] = post(i),
        [b, q] = post(i + 1);
      s.face(
        paint,
        [a, p - 1.4, z],
        [b, q - 1.4, z],
        [b, q + 1.4, z],
        [a, p + 1.4, z],
      );
    }
    s.box(raised ? ivory : teal, [0, h + 5, side * 3.8], [150, 7, 7]);
    for (const dx of [-26, 0, 26])
      s.box(iron, [dx, h + 5, side * 3.8], [2, 8, 8]);
  }
  s.box(shadow, [0, h - 1, 0], [150, 4, 20]);
  s.box(paint, [0, h + 1, 0], [150, 2, 21]);
}

function conservatory(s: Survey, bays: number) {
  for (let i = 0; i < bays; i++) {
    const x = 56 * i;
    const y = s.footing(x, 0, 56, 95, stone);
    s.box(ivory, [x, y + 6, 0], [55, 12, 94]);
    const roof = (n: number, z: number): SitePoint => [
      x + 27 * Math.cos((n * Math.PI) / 6),
      y + 12 + 36 * Math.sin((n * Math.PI) / 6),
      z,
    ];
    for (let j = 0; j < 6; j++) {
      s.face(
        [0x4e8d8a, 0x7cb1ab, 0xc4e4cc, 0xb9cdb5, 0x85b2a1, 0x427876][j],
        roof(j, -46),
        roof(j + 1, -46),
        roof(j + 1, 46),
        roof(j, 46),
      );
      for (const z of [-46, 46]) {
        s.face(teal, roof(j, z), roof(j + 1, z), [x, y + 12, z]);
        s.beam(ivory, roof(j, z), roof(j + 1, z), 3);
        if (j > 0) {
          const front = z + Math.sign(z) * 0.3;
          s.face(iron, roof(j - 0.07, front), roof(j + 0.07, front), [
            x,
            y + 12,
            front,
          ]);
        }
      }
    }
    s.box(iron, [x, y + 47, 0], [10, 5, 93]);
    s.box(ivory, [x, y + 50, 0], [15, 3, 96]);
  }
}

export function buildFaultlineWaterworks(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const enamel = { ...textures, concrete: textures.paint };
  const district = (name: string) =>
    region(scene, "quarry-" + name, enamel, environment);
  for (const [name, stations] of [
    ["east-rim", [0.05, 0.057]],
    ["mine-outfall", [0.322]],
    ["sluices", [0.67, 0.695]],
    ["return-main", [0.964, 0.971]],
  ] as const) {
    const crossing = district(name);
    for (const [i, u] of stations.entries()) {
      const f = track.frame(u * track.length, -1);
      const s = crossing.local(
        f.p.x,
        f.p.z,
        Math.atan2(f.tangent.x, f.tangent.z),
      );
      flume(s, f.p.y, i % 2 === 1);
    }
    crossing.finish();
  }
  const pit = district("oreway");
  const moveOre = oreway(
    pit.local(240, 290, orewayYaw),
    scene,
    enamel,
    environment,
  );
  pit.finish();
  const valley = region(scene, "quarry-aqueduct", textures, environment);
  aqueduct(valley.local(-120, -2354, 1.32));
  valley.finish();
  const ridge = district("ridge-glasshouses");
  conservatory(ridge.local(721, 1531, 0.15), 6);
  conservatory(ridge.local(1031, 1564, 0.15), 3);
  ridge.finish();
  const west = district("orchard-glasshouses");
  conservatory(west.local(-1142, 1455, 0.32), 5);
  west.finish();
  return moveOre;
}
