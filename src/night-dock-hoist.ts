import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { industrialMeshes, industrialSite } from "./industrial-site.ts";

const trolleyX = -19;
const dockStop = -153;
const berthStop = -50;
const cableTop = -21;
const lift = -120;
const cassetteEye = 70;
const poses = [
  [-1, dockStop, lift],
  [5, berthStop, lift],
  [6.5, berthStop, lift],
  [12.5, dockStop, lift],
  [19, dockStop, null],
  [21, dockStop, null],
  [27, dockStop, lift],
  [28, dockStop, lift],
] as const;

type Part = [
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  color: number,
];

function assembly(
  name: string,
  parts: Part[],
  material: THREE.MeshLambertMaterial,
  haze: THREE.Color,
) {
  const pieces = parts.map(([x, y, z, w, h, d, tint]) => {
    const geometry = new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const color = new THREE.Color(tint).lerp(haze, 0.23);
    const count = geometry.getAttribute("position").count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) color.toArray(colors, i * 3);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return geometry;
  });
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
  const saddle = quay.deck + 15;
  crane.box(
    "cassette-transfer-dock",
    "frame",
    quay,
    trolleyX,
    quay.deck + 0.8,
    z + dockStop,
    53,
    9.2,
    57,
  );
  for (const dx of [-10, 10]) {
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
      "cassette-landing-saddle",
      "pier",
      quay,
      trolleyX + dx,
      saddle - 5,
      z + dockStop,
      6,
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
  const steel = 0x96aaa7;
  const enamel = 0xd88947;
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
      [0, 34, 0, 52, 60, 44, enamel],
      [0, 4, 0, 55, 8, 46, frame],
      [0, 62, 0, 55, 8, 46, frame],
      [0, 68, 0, 27, 4, 29, steel],
      ...[-22, -11, 0, 11, 22].map(
        (x) => [x, 33, 0, 3.3, 50, 46, steel] as Part,
      ),
      [0, 40, 23.1, 19, 8, 1.2, frame],
      [0, 40, -23.1, 19, 8, 1.2, frame],
    ],
    material,
    haze,
  );
  portal.add(trolley, cables, cargo);
  hoists.add(portal);

  const landed = saddle - crown;
  const startTime = poses[0][0];
  const period = poses[poses.length - 1][0] - startTime;
  function animate(time: number) {
    const phase = THREE.MathUtils.euclideanModulo(time + 2, period) + startTime;
    for (let i = 1; i < poses.length; i++) {
      const [end, toZ, toY] = poses[i];
      if (phase > end) continue;
      const [start, fromZ, fromY] = poses[i - 1];
      const eased = THREE.MathUtils.smootherstep(phase, start, end);
      const z = THREE.MathUtils.lerp(fromZ, toZ, eased);
      const y = THREE.MathUtils.lerp(fromY ?? landed, toY ?? landed, eased);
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
