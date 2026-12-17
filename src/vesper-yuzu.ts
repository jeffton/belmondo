import * as THREE from "three";
import { lightStrip } from "./light-sources.ts";
import type { VesperBox, VesperVolume } from "./vesper-districts.ts";

export function buildYuzuSign(
  parent: THREE.Object3D,
  tower: VesperVolume,
  box: VesperBox,
) {
  const vertices: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  const polar = (angle: number, r: number, z: number) => [
    r * Math.cos(angle),
    r * Math.sin(angle),
    z,
  ];
  function face(a: number[], b: number[], c: number[], ink: number) {
    vertices.push(...a, ...b, ...c);
    tint.setHex(ink);
    for (let i = 0; i < 3; i++) colors.push(tint.r, tint.g, tint.b);
  }
  function strip(
    a: number,
    b: number,
    r: number,
    z: number,
    s: number,
    w: number,
    ink: number,
  ) {
    const from = polar(a, r, z),
      to = polar(b, r, z),
      inner = polar(a, s, w),
      other = polar(b, s, w);
    face(from, to, inner, ink);
    face(to, other, inner, ink);
  }
  const pitch = Math.PI / 5;
  for (let i = 0; i < 10; i++) {
    const start = i * pitch + 0.08;
    for (let part = 0; part < 4; part++) {
      const lo = start + (part * pitch) / 4,
        hi = lo + pitch / 4;
      strip(lo, hi, 16, 2, 16, -2, 0xa12658);
      strip(lo, hi, 16, -2, 14.4, -2, 0xff3296);
      strip(lo, hi, 14.4, -2, 12.7, -2, 0xffec94);
      face([0, 0, -2], polar(lo, 12.7, -2), polar(hi, 12.7, -2), 0x381542);
      face([0, 0, 2], polar(lo, 16, 2), polar(hi, 16, 2), 0x412848);
      face(
        polar(start + pitch / 2, 1.9, -2.35),
        polar(lo + (part === 0 ? 0.04 : 0), 12.1, -2.35),
        polar(hi - (part === 3 ? 0.04 : 0), 12.1, -2.35),
        i % 3 === 0 ? 0xffbe47 : 0xffe969,
      );
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const sign = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
  sign.name = "yuzu-citrus-fizz";
  sign.position
    .copy(tower.center)
    .addScaledVector(tower.forward, -18.5)
    .addScaledVector(tower.right, -6)
    .setY(tower.top - 20);
  sign.rotation.y = Math.atan2(tower.forward.x, tower.forward.z) + 0.28;
  const yaw = Math.atan2(tower.forward.x, tower.forward.z);
  for (const height of [-7, 6]) {
    const center = tower.center
      .clone()
      .addScaledVector(tower.forward, -15.5)
      .addScaledVector(tower.right, -3)
      .setY(sign.position.y + height);
    box("facade", center, yaw, [7, 2.4, 6], 0x592448);
  }
  lightStrip(parent, sign.position, sign.position, 0xffac52, 39, 0.85);
  parent.add(sign);
}
