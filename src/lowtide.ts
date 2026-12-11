import * as THREE from "three";
import type { Track } from "./track.ts";

const ink = 0x122939;
const teal = 0x20515a;
const cream = 0xffe6af;
const red = 0xf44028;
const ivory = 0xfff3ce;
type Point = [number, number, number];

// The lock shuttle has a raked bow at both ends so it can return without turning.
export function buildLowtide(parent: THREE.Object3D, track: Track) {
  const vertices: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  function face(a: Point, b: Point, c: Point, d: Point, color: number) {
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
    tint.setHex(color);
    for (let i = 0; i < 6; i++) colors.push(tint.r, tint.g, tint.b);
  }
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const p = (x: number, y: number, z: number): Point => [
        side * x,
        y,
        end * z,
      ];
      function tier(from: Point, to: Point, color: number, bow: number) {
        const [x, y, z] = from,
          [u, v, w] = to;
        const a = p(x, y, z),
          b = p(u, v, w);
        face(p(x, y, 0), a, b, p(u, v, 0), color);
        face(a, p(x * 0.47, y, z + 6), p(u * 0.47, v, w + 6), b, bow);
        face(
          p(x * 0.47, y, z + 6),
          p(0, y, z + 6),
          p(0, v, w + 6),
          p(u * 0.47, v, w + 6),
          bow,
        );
      }
      tier([6, -2, 26], [8, 3, 29], ink, teal);
      tier([8, 3, 29], [9.4, 10, 29], teal, ink);
      tier([9.4, 10, 29], [10.5, 16, 33], red, 0xb6252f);
      tier([10.5, 16, 33], [10.6, 18, 36], 0xf85135, red);
      tier([10.6, 18, 36], [8.8, 18.1, 23], 0xba3526, 0xb52525);
      tier([8.8, 18.1, 23], [8.8, 20, 22], cream, ivory);
      tier([8.8, 20, 22], [7.4, 26, 19], ink, teal);
      for (const z of [4, 12, 20])
        face(
          p(8.95, 20, z),
          p(8.95, 20, z - 1.5),
          p(7.55, 26, z - 3.9),
          p(7.55, 26, z - 2.4),
          cream,
        );
      tier([7.4, 26, 19], [7.9, 27.5, 20], cream, ivory);
      const roof = p(7.9, 27.5, 20);
      face(p(0, 27.5, 0), p(7.9, 27.5, 0), roof, p(0, 27.5, 20), ivory);
      face(
        p(0, 27.5, 20),
        roof,
        p(7.9 * 0.47, 27.5, 26),
        p(0, 27.5, 26),
        ivory,
      );
      tier([2.4, 27.5, 1.8], [2, 31.5, 0.8], cream, 0xeab072);
      tier([2, 31.5, 0.8], [2, 33, 0.8], red, red);
      face(p(0, 33, 0), p(2, 33, 0), p(2, 33, 0.8), p(0, 33, 0.8), ink);
      face(p(0, 33, 0.8), p(2, 33, 0.8), p(0.94, 33, 6.8), p(0, 33, 6.8), ink);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const ferry = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
  ferry.name = "lowtide";
  parent.add(ferry);
  const channel = track.frame(0.398 * track.length);
  const center = channel.p
    .clone()
    .addScaledVector(channel.right, 76)
    .setY(channel.p.y - 7);
  const crossing = new THREE.Vector3(0.45, 0, 0.89).normalize();
  ferry.rotation.y = Math.atan2(crossing.x, crossing.z);
  return (time: number) => {
    const phase = time * 0.24;
    ferry.position.copy(center).addScaledVector(crossing, 13 * Math.sin(phase));
    ferry.position.y += 0.16 * Math.sin(time * 1.25);
  };
}
