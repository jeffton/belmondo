import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import type { EnvironmentSurface } from "./environment.ts";

type Point = [number, number, number];
type Section = [halfSpan: number, height: number, depth: number];

const hingeY = 10;
const hingeZ = -12;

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

function receiverJaw() {
  return combine([
    scoop(
      [
        [27, 10, -12],
        [35, 13, 4],
        [38, 18, 23],
        [28, 14, 42],
      ],
      [
        [27, 19, -12],
        [35, 23, 3],
        [38, 29, 23],
        [28, 22, 44],
      ],
      true,
    ),
    ...[-1, 1].flatMap((side) => {
      const x = side * 32;
      return [
        strut([x, hingeY, hingeZ], [x, 18, 11], 10, 10, 0x445255),
        cylinder(11, 7, 0xa96b49, x, hingeZ).translate(0, hingeY, 0),
      ];
    }),
  ]).translate(0, -hingeY, -hingeZ);
}

function receiverFrame() {
  return combine([
    strut([-47, -55, -14], [-45, -20, -10], 17, 22, 0x938776),
    strut([-45, -28, -12], [-44, 3, 0], 13, 16, 0xc1ae8e),
    strut([43, -55, -24], [44, 13, -6], 12, 13, 0xcfb899),
    strut([44, 13, -6], [44, 1, 0], 12, 13, 0xcfb899),
    strut([49, -55, 15], [44, -14, -5], 7, 7, 0x776f63),
    strut([-45, -8, -5], [45, -8, -5], 7, 9, 0x536062),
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
    ...[-1, 1].flatMap((side) => {
      const x = side * 30;
      const saddle = side * 43;
      return [
        strut([x, -22, -8], [x, -5, -3], 9, 15, 0x343e42),
        strut([x, -8, -4], [x, 0, 22], 8, 9, 0x6c5346),
        cylinder(9, 8.5, 0x9e7051, x, 22),
        strut([saddle, -8, -5], [saddle, hingeY, hingeZ], 10, 12, 0x6d7773),
        cylinder(19, 4, 0x6a5447, side * 37, hingeZ).translate(0, hingeY, 0),
        cylinder(13, 8, 0x4d4b45, saddle, hingeZ).translate(0, hingeY, 0),
        cylinder(14, 5, 0xab633e, saddle, hingeZ).translate(0, hingeY, 0),
      ];
    }),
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
  const support = receiverFrame();
  const tube = cylinder(62, 6.5, 0xffffff, 0, 22);
  const assembly = mergeGeometries([support, tube], true)!;
  support.dispose();
  tube.dispose();
  const absorber = new THREE.MeshBasicMaterial();
  const cold = new THREE.Color(0xff631e);
  const hot = new THREE.Color(0xfff2ae);
  const frame = new THREE.Mesh(assembly, [material, absorber]);
  frame.name = "solar-receiver-frame";
  const jaw = new THREE.Mesh(receiverJaw(), material);
  jaw.name = "solar-receiver-jaw";
  jaw.position.set(0, hingeY, hingeZ);
  root.add(frame, jaw);
  environment.animateLandmark = (t) => {
    const cycle = 0.5 - 0.5 * Math.cos((t - 0.45) * 1.85);
    jaw.rotation.x = 0.21 - 1.14 * cycle;
    absorber.color.lerpColors(cold, hot, cycle);
  };
  environment.animateLandmark(0);
}
