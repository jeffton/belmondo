import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EnvironmentSurface } from "./environment.ts";

type Point = [number, number, number];
type Section = [halfSpan: number, height: number, depth: number];

function colored(geometry: THREE.BufferGeometry, color: number) {
  const mesh = geometry.index ? geometry.toNonIndexed() : geometry;
  if (mesh !== geometry) geometry.dispose();
  mesh.deleteAttribute("uv");
  const tint = new THREE.Color(color);
  const colors = new Float32Array(mesh.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
  mesh.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return mesh;
}

function combine(pieces: THREE.BufferGeometry[]) {
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  return geometry;
}

function strut(
  a: Point,
  b: Point,
  width: number,
  depth: number,
  color: number,
) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const upright = new THREE.Vector3(0, 1, 0);
  const delta = end.clone().sub(start);
  const attitude = new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      upright,
      delta.clone().normalize(),
    ),
  );
  const geometry = new THREE.BoxGeometry(width, delta.length(), depth)
    .applyMatrix4(attitude)
    .translate(...start.lerp(end, 0.5).toArray());
  return colored(geometry, color);
}

function cylinder(length: number, radius: number, color: number, x = 0, z = 0) {
  return colored(
    new THREE.CylinderGeometry(radius, radius, length, 12)
      .rotateZ(Math.PI / 2)
      .translate(x, 0, z),
    color,
  );
}

function scoop(inner: Section[], outer: Section[], upper: boolean) {
  const positions: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  const edge = ([span, y, z]: Section, side: number): Point => [
    span * side,
    y,
    z,
  ];
  function quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    color: number,
    flip = false,
  ) {
    const triangles = flip === upper ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    tint.setHex(color);
    for (const p of triangles) {
      positions.push(...p);
      colors.push(...tint.toArray());
    }
  }
  function skin(a: Section, b: Section, color: number, flip = false) {
    quad(edge(a, -1), edge(a, 1), edge(b, 1), edge(b, -1), color, flip);
  }
  for (let i = 1; i < inner.length; i++) {
    const a = inner[i - 1],
      b = inner[i],
      c = outer[i - 1],
      d = outer[i];
    skin(a, b, i === 1 ? 0x946344 : 0x6d574c);
    skin(c, d, i === 3 ? 0x465454 : 0x26353d, true);
    for (const side of [-1, 1])
      quad(
        edge(a, side),
        edge(b, side),
        edge(d, side),
        edge(c, side),
        0x303b40,
        side === 1,
      );
  }
  skin(inner[0], outer[0], 0x202c34, true);
  skin(inner.at(-1)!, outer.at(-1)!, 0x895c40);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function receiverHead() {
  return combine([
    scoop(
      [
        [24, 9, -23],
        [34, 15, -4],
        [37, 25, 13],
        [25, 28, 28],
      ],
      [
        [24, 15, -25],
        [34, 23, -6],
        [37, 34, 13],
        [25, 34, 28],
      ],
      true,
    ),
    scoop(
      [
        [26, -8, -27],
        [34, -15, -7],
        [36, -20, 13],
        [30, -18, 33],
      ],
      [
        [26, -16, -29],
        [34, -25, -8],
        [36, -30, 13],
        [30, -24, 35],
      ],
      false,
    ),
    cylinder(58, 5.5, 0xffdfa8, 0, 20),
    ...[-1, 1].flatMap((side) => {
      const x = side * 30;
      return [
        strut([x, -20, -8], [x, 22, 0], 9, 15, 0x343e42),
        strut([x, -3, -4], [x, 0, 20], 7, 8, 0x6c5346),
        cylinder(7, 7.5, 0x9e7051, x, 20),
      ];
    }),
  ]);
}

function receiverFork() {
  return combine([
    strut([-47, -55, -14], [-45, -20, -10], 17, 22, 0x938776),
    strut([-45, -28, -12], [-44, 3, 0], 13, 16, 0xc1ae8e),
    strut([43, -55, -24], [44, 13, -6], 12, 13, 0xcfb899),
    strut([44, 13, -6], [44, 1, 0], 12, 13, 0xcfb899),
    strut([49, -55, 15], [44, -14, -5], 7, 7, 0x776f63),
    ...[-1, 1].flatMap((side) => [
      cylinder(16, 4, 0x6a5447, side * 37),
      cylinder(13, 7, 0x4d4b45, side * 43),
      cylinder(15, 4.5, 0xab633e, side * 43),
    ]),
  ]);
}

export function buildSolarThermalReceiver(
  parent: THREE.Object3D,
  environment: EnvironmentSurface,
  landing: { center: THREE.Vector3; floor: number; yaw: number },
) {
  const up = new THREE.Vector3(0, 1, 0);
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  const root = new THREE.Group();
  root.name = "solar-thermal-receiver";
  root.position
    .copy(landing.center)
    .setY(landing.floor)
    .add(new THREE.Vector3(-3, 106, 12).applyAxisAngle(up, landing.yaw));
  root.rotation.y = landing.yaw + THREE.MathUtils.degToRad(145);
  parent.add(root);
  const fork = new THREE.Mesh(receiverFork(), material);
  fork.name = "solar-receiver-fork";
  const head = new THREE.Mesh(receiverHead(), material);
  head.name = "solar-receiver-head";
  root.add(fork, head);
  environment.animateLandmark = (t) => {
    head.rotation.x = -0.13 + 0.59 * Math.sin(t * 0.9 - 1.55);
  };
  environment.animateLandmark(0);
}
