import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { industrialMeshes, industrialSite } from "./industrial-site.ts";

const trolleyX = -19;
const dockStop = -65;
const berthStop = -118;
const cableTop = -21;
const lift = -99;
const landed = -195;
const cassetteEye = 70;
const poses = [
  [0, dockStop, landed],
  [0.08, dockStop, landed],
  [2.2, dockStop, lift],
  [3.16, berthStop, lift],
  [4.12, dockStop, lift],
  [6.25, dockStop, landed],
  [6.4, dockStop, landed],
] as const;

function transferProgress(progress: number) {
  const ramp = 0.15;
  const cruise = 1 - ramp;
  if (progress < ramp) return progress ** 2 / (2 * ramp * cruise);
  if (progress > cruise) return 1 - (1 - progress) ** 2 / (2 * ramp * cruise);
  return (progress - ramp / 2) / cruise;
}

type Part = [
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  color: number,
];

function freightHull() {
  const profile = new THREE.Shape();
  profile.moveTo(-32, 9);
  for (const [x, y] of [
    [32, 9],
    [36, 19],
    [36, 48],
    [24, 60],
    [-24, 60],
    [-36, 48],
    [-36, 19],
  ])
    profile.lineTo(x, y);
  profile.closePath();
  return new THREE.ExtrudeGeometry(profile, {
    depth: 48,
    bevelEnabled: false,
  }).translate(0, 0, -24);
}

function assembly(
  name: string,
  parts: Part[],
  material: THREE.MeshLambertMaterial,
  haze: THREE.Color,
  hull?: THREE.BufferGeometry,
) {
  const pieces = parts.map(([x, y, z, w, h, d, tint]) => {
    const box = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const geometry = hull ? box.toNonIndexed() : box;
    if (geometry !== box) box.dispose();
    return paint(geometry, tint);
  });
  if (hull) pieces.push(paint(hull, 0xf3a152));

  function paint(geometry: THREE.BufferGeometry, tint: number) {
    const color = new THREE.Color(tint).lerp(haze, 0.23);
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geometry;
  }
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
  mesh.name = name;
  for (const piece of pieces) piece.dispose();
  return mesh;
}

export function addNightDockHoist(
  hoists: THREE.Group,
  crane: ReturnType<typeof industrialMeshes>,
  quay: ReturnType<typeof industrialSite>,
  z: number,
  crown: number,
  haze: THREE.Color,
) {
  const saddle = crown + landed;
  crane.box(
    "cassette-transfer-crosshead",
    "workingSteel",
    quay,
    0,
    saddle - 24,
    z - 23,
    136,
    12,
    24,
  );
  crane.box(
    "cassette-transfer-dock",
    "frame",
    quay,
    trolleyX,
    saddle - 11,
    z + dockStop,
    74,
    6,
    62,
  );
  for (const dx of [-10, 10]) {
    crane.box(
      "hoist-lower-chord",
      "workingSteel",
      quay,
      trolleyX + dx,
      crown + 2,
      z - 74,
      9,
      11,
      223,
    );
    crane.box(
      "hoist-upper-chord",
      "workingSteel",
      quay,
      trolleyX + dx,
      crown + 35,
      z - 74,
      9,
      9,
      223,
    );
    for (const section of [-172, -140, -108, -76, -44, -12, 20, 30])
      crane.box(
        "hoist-girder-web",
        "workingSteel",
        quay,
        trolleyX + dx,
        crown + 12,
        z + section,
        9,
        24,
        8,
      );
    crane.box(
      "trolley-guide",
      "pier",
      quay,
      trolleyX + dx,
      crown - 8,
      z - 96,
      6,
      16,
      178,
    );
    crane.box(
      "cassette-transfer-outreach",
      "workingSteel",
      quay,
      trolleyX + dx * 2.3,
      saddle - 24,
      z - 51,
      9,
      14,
      88,
    );
    crane.box(
      "cassette-landing-saddle",
      "pier",
      quay,
      trolleyX + dx * 2.3,
      saddle - 5,
      z + dockStop,
      9,
      5,
      46,
    );
  }

  const portal = new THREE.Group();
  portal.name = "night-dock-hoist";
  portal.position.copy(quay.point(trolleyX, crown, z));
  portal.rotation.y = Math.atan2(quay.forward.x, quay.forward.z);
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    fog: false,
  });
  const frame = 0x31495a;
  const steel = 0xaebdb5;
  const yellow = 0xf8cf8d;
  const cargoMaterial = material.clone();
  cargoMaterial.emissive.setHex(0x45291b);
  const trolley = assembly(
    "dock-hoist-trolley",
    [
      [0, -16, 0, 29, 11, 26, frame],
      [-10, -9, 0, 8, 7, 32, steel],
      [10, -9, 0, 8, 7, 32, steel],
    ],
    material,
    haze,
  );
  const cables = assembly(
    "dock-hoist-reeving",
    [-11, 11].flatMap((x) =>
      [-12, 12].map((z) => [x, -0.5, z, 1.5, 1, 1.5, steel] as Part),
    ),
    material,
    haze,
  );
  const cargo = assembly(
    "dock-hoist-cassette",
    [
      [0, 8.5, 0, 70, 7, 51, frame],
      [-23, 2.5, 0, 12, 5, 47, frame],
      [23, 2.5, 0, 12, 5, 47, frame],
      [0, 61, 0, 47, 6, 49, frame],
      [0, 67, 0, 31, 6, 36, steel],
      ...[-28, -15, 15, 28].map((x) => [x, 30, 0, 3.7, 36, 51, yellow] as Part),
      [0, 39, 24.5, 19, 10, 1.6, frame],
      [0, 39, -24.5, 19, 10, 1.6, frame],
    ],
    cargoMaterial,
    haze,
    freightHull(),
  );
  portal.add(trolley, cables, cargo);
  hoists.add(portal);

  const period = poses[poses.length - 1][0];
  function animate(time: number) {
    const phase = THREE.MathUtils.euclideanModulo(time, period);
    for (let i = 1; i < poses.length; i++) {
      const [end, toZ, toY] = poses[i];
      if (phase > end) continue;
      const [start, fromZ, fromY] = poses[i - 1];
      const eased = transferProgress((phase - start) / (end - start));
      const z = THREE.MathUtils.lerp(fromZ, toZ, eased);
      const y = THREE.MathUtils.lerp(fromY, toY, eased);
      trolley.position.z = z;
      cargo.position.set(0, y, z);
      cables.position.set(0, cableTop, z);
      cables.scale.y = cableTop - (y + cassetteEye);
      return;
    }
  }
  animate(0);
  return animate;
}
