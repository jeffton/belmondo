import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EnvironmentSurface } from "./environment.ts";

type Point = [number, number, number];
type XY = [number, number];

const shellProfile: XY[] = [
  [-27, -8],
  [26, -8],
  [37, 1],
  [37, 19],
  [24, 33],
  [-24, 29],
  [-37, 17],
  [-37, 0],
];

function receiverShell() {
  const positions: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  const ring = (scale: number, depth: number): Point[] =>
    shellProfile.map(([x, y]) => [scale * x, 10 + scale * (y - 10), depth]);
  function triangle(a: Point, b: Point, c: Point, color: number) {
    positions.push(...a, ...b, ...c);
    tint.setHex(color);
    for (let i = 0; i < 3; i++) colors.push(...tint.toArray());
  }
  function face(points: Point[], color: number, back = false) {
    for (let i = 1; i < points.length - 1; i++) {
      const a = points[i],
        b = points[i + 1];
      triangle(points[0], back ? b : a, back ? a : b, color);
    }
  }
  function jacket(from: Point[], to: Point[], palette: number[]) {
    for (let i = 0; i < from.length; i++) {
      const j = (i + 1) % from.length;
      const color = palette[i % palette.length];
      triangle(from[i], from[j], to[j], color);
      triangle(from[i], to[j], to[i], color);
    }
  }
  const rear = ring(0.7, -13);
  const shoulder = ring(1, -3);
  const lip = ring(0.89, 12);
  const liner = ring(0.75, 12);
  const core = ring(0.62, 9.5);
  jacket(rear, shoulder, [0x1d2930, 0x3d4747, 0x31393c, 0x4e5652]);
  jacket(shoulder, lip, [0x252a2a, 0x414541, 0x2d3334, 0x575c55]);
  jacket(lip, liner, [0x242627]);
  jacket(liner, core, [0x826048, 0xd4a575]);
  face(rear, 0x202a30, true);
  face(core, 0xffe4b0);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function receiverFork() {
  const pieces: THREE.BufferGeometry[] = [];
  const tint = new THREE.Color();
  function add(geometry: THREE.BufferGeometry, color: number) {
    const mesh = geometry.toNonIndexed();
    geometry.dispose();
    const colors = new Float32Array(mesh.attributes.position.count * 3);
    tint.setHex(color);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    mesh.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    pieces.push(mesh);
  }
  function leg(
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
    add(geometry, color);
  }
  leg([-47, -55, -14], [-45, -20, -10], 17, 22, 0x938776);
  leg([-45, -28, -12], [-44, 3, 0], 13, 16, 0xc1ae8e);
  leg([43, -55, -24], [44, 13, -6], 12, 13, 0xcfb899);
  leg([44, 13, -6], [44, 1, 0], 12, 13, 0xcfb899);
  leg([49, -55, 15], [44, -14, -5], 7, 7, 0x776f63);
  add(
    new THREE.CylinderGeometry(3.5, 3.5, 82, 12).rotateZ(Math.PI / 2),
    0x6a5447,
  );
  for (const x of [-43, 43]) {
    add(
      new THREE.CylinderGeometry(7, 7, 13, 12)
        .rotateZ(Math.PI / 2)
        .translate(x, 0, 0),
      0x4d4b45,
    );
    add(
      new THREE.CylinderGeometry(4.5, 4.5, 15, 12)
        .rotateZ(Math.PI / 2)
        .translate(x, 0, 0),
      0xab633e,
    );
  }
  const geometry = mergeGeometries(pieces)!;
  pieces.forEach((piece) => piece.dispose());
  return geometry;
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
  const head = new THREE.Mesh(receiverShell(), material);
  head.name = "solar-receiver-head";
  root.add(fork, head);
  environment.animateLandmark = (t) => {
    head.rotation.x = -0.29 + 0.54 * Math.sin(t * 0.76 - 0.9);
  };
  environment.animateLandmark(0);
}
