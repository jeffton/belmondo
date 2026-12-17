import type { Track, TrackFrame } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { skyCover, lightStrip } from "./light-sources.ts";

export const whiteoutSnowbridge = [0.795, 0.815] as const;

/** One exposed snow bridge above a separate, roofed blue-ice cutting. */
export function buildWhiteoutFork(
  parent: THREE.Object3D,
  track: Track,
  environment: EnvironmentSurface,
) {
  const root = new THREE.Group();
  root.name = "whiteout-snowbridge-icecut";
  parent.add(root);
  const batches = new Map<keyof typeof palette, number[]>();
  const colors = new Map<keyof typeof palette, number[]>();
  const palette = {
    "snowbridge-steel": 0x416378,
    "snowbridge-snow": 0xe0f4f4,
    "icecut-gallery": 0x63abc1,
  };
  const point = (f: TrackFrame, x: number, y: number) =>
    f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, y);
  function triangle(
    kind: keyof typeof palette,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    tint: number | [number, number, number] = palette[kind],
    brightness = 1,
  ) {
    if (!batches.has(kind)) {
      batches.set(kind, []);
      colors.set(kind, []);
    }
    const color = new THREE.Color();
    for (const [i, p] of [a, b, c].entries()) {
      color
        .setHex(typeof tint === "number" ? tint : tint[i])
        .multiplyScalar(brightness);
      batches.get(kind)!.push(...p.toArray());
      colors.get(kind)!.push(color.r, color.g, color.b);
    }
  }
  function quad(
    kind: keyof typeof palette,
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    tint?: number,
    brightness = 1,
  ) {
    triangle(kind, a, b, c, tint, brightness);
    triangle(kind, a, c, d, tint, brightness);
  }
  function prism(
    kind: keyof typeof palette,
    a: TrackFrame,
    b: TrackFrame,
    leftA: number,
    rightA: number,
    leftB: number,
    rightB: number,
    low: number,
    high: number,
  ) {
    const vertices = [
      point(a, leftA, low),
      point(a, rightA, low),
      point(b, rightB, low),
      point(b, leftB, low),
      point(a, leftA, high),
      point(a, rightA, high),
      point(b, rightB, high),
      point(b, leftB, high),
    ];
    box(kind, vertices);
  }
  function box(kind: keyof typeof palette, p: THREE.Vector3[]) {
    for (const [a, b, c, d] of [
      [0, 3, 2, 1],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
    ])
      quad(kind, p[a], p[b], p[c], p[d]);
  }
  function beam(
    kind: keyof typeof palette,
    a: THREE.Vector3,
    b: THREE.Vector3,
    radius: number,
  ) {
    const direction = b.clone().sub(a).normalize();
    const right = new THREE.Vector3(direction.z, 0, -direction.x).normalize();
    const up = new THREE.Vector3().crossVectors(direction, right).normalize();
    const corner = (p: THREE.Vector3, x: number, y: number) =>
      p
        .clone()
        .addScaledVector(right, x * radius)
        .addScaledVector(up, y * radius);
    box(kind, [
      corner(a, -1, -1),
      corner(a, 1, -1),
      corner(b, 1, -1),
      corner(b, -1, -1),
      corner(a, -1, 1),
      corner(a, 1, 1),
      corner(b, 1, 1),
      corner(b, -1, 1),
    ]);
  }
  function frames(start: number, end: number, branch: number, step: number) {
    const count = Math.ceil(((end - start) * track.length) / step);
    return Array.from({ length: count + 1 }, (_, i) =>
      track.frame((start + ((end - start) * i) / count) * track.length, branch),
    );
  }
  // The full span is carried by edge trusses, not columns through the cutting.
  // Everything on the upper deck is below its racing plane; the sky stays open.
  const bridge = frames(...whiteoutSnowbridge, -1, 15);
  for (let i = 0; i < bridge.length - 1; i++) {
    const a = bridge[i],
      b = bridge[i + 1];
    prism(
      "snowbridge-steel",
      a,
      b,
      -a.width,
      a.width,
      -b.width,
      b.width,
      -6,
      -2.25,
    );
    for (const side of [-1, 1]) {
      const edgeA = side * (a.width + 2),
        edgeB = side * (b.width + 2);
      for (const y of [-5, -12])
        beam("snowbridge-steel", point(a, edgeA, y), point(b, edgeB, y), 0.8);
      beam("snowbridge-steel", point(a, edgeA, -12), point(b, edgeB, -5), 0.6);
      beam("snowbridge-steel", point(a, edgeA, -5), point(b, edgeB, -12), 0.6);
      prism(
        "snowbridge-snow",
        a,
        b,
        side < 0 ? -a.width - 4 : a.width + 0.5,
        side < 0 ? -a.width - 0.5 : a.width + 4,
        side < 0 ? -b.width - 4 : b.width + 0.5,
        side < 0 ? -b.width - 0.5 : b.width + 4,
        -4,
        -2.5,
      );
    }
  }
  const foundations = [];
  const gallery = frames(0.792, 0.822, 1, 12);
  // A diagonal crevasse winds across the ceiling. The two thinner pressure
  // seams on the walls converge with it at different points in the cut.
  const last = gallery.length - 1;
  function fault(i: number) {
    return 11 * Math.sin(i * 0.39 - 1.2) + 3 * Math.cos(i * 1.2);
  }
  function soffit(f: TrackFrame, i: number) {
    const x = fault(i);
    const slit = 0.12 + 3.2 * (0.5 + 0.5 * Math.cos(i * 1.35)) ** 2;
    const depth = i === 0 || i === last ? 0 : 1;
    return [
      point(f, -f.width - 16, 30),
      point(f, x - 7, 30 + depth),
      point(f, x - slit, 30 + depth * 2.8),
      point(f, x + slit, 30 + depth * 1.6),
      point(f, x + 7, 30 + depth * 0.4),
      point(f, f.width + 16, 30),
    ];
  }
  function shear(f: TrackFrame, i: number, side: number, foot: THREE.Vector3) {
    const end = i === 0 || i === last;
    const edge = (y: number, offset: number) =>
      end
        ? foot
            .clone()
            .lerp(point(f, side * (f.width + 10.5), 31), (y - 10) / 21)
        : point(f, side * (f.width + offset), y);
    const y = 19 + fault(i + 4 * side) * 0.36;
    return [
      foot,
      edge(y, 10.5 + 2.9 * Math.sin(i * 0.82 + side)),
      edge(y + 0.15 + 1.8 * (1 + Math.cos(i * 0.97 + side)), 12.5),
      edge(27.5, 9.2 + 1.5 * Math.cos(i * 0.76 + side)),
      point(f, side * (f.width + 10.5), 31),
    ];
  }
  function cap(profile: THREE.Vector3[], dark: number, light: number) {
    for (let j = 1; j < profile.length - 1; j++)
      triangle(
        "icecut-gallery",
        profile[0],
        profile[j],
        profile[j + 1],
        j % 2 ? dark : light,
      );
  }

  for (let i = 0; i < last; i++) {
    const a = gallery[i],
      b = gallery[i + 1];
    const cutA = soffit(a, i),
      cutB = soffit(b, i + 1);
    skyCover(root, a.p, b.p, a.width + 10);
    const lightShaft = Math.max(0, Math.sin(i * 1.35 + 1.3));
    lightStrip(
      root,
      cutA[2],
      cutB[2],
      0x8beaff,
      43,
      0.12 + 0.29 * lightShaft,
      a.up,
    );
    const blue = [0x367aa0, 0x5cd2f2, 0xb9fffb, 0x278aba, 0x24537e];
    for (let j = 0; j < blue.length; j++)
      quad(
        "icecut-gallery",
        cutA[j],
        cutB[j],
        cutB[j + 1],
        cutA[j + 1],
        blue[j],
        [2, 3 + lightShaft * 4, 5 + lightShaft * 9, 4, 3][j],
      );
    const roofProfile = (f: TrackFrame, station: number) => {
      const drift = [0, 0.7, -0.3, 1.1, 0.2, -0.6][station % 6];
      return [
        point(f, -f.width - 16, 30),
        point(f, f.width + 16, 30),
        point(f, f.width + 16, 32),
        point(f, f.width * 0.3, 35.5 + drift),
        point(f, -f.width * 0.45, 36.5 + drift),
        point(f, -f.width - 16, 32),
      ];
    };
    const roofA = roofProfile(a, i),
      roofB = roofProfile(b, i + 1);
    const snow = [0xebf5f4, 0xe1eef0, 0xe6f1f2];
    for (let edge = 1; edge < roofA.length; edge++) {
      const next = (edge + 1) % roofA.length;
      const tint = edge >= 2 && edge <= 4 ? snow[edge - 2] : 0x99cad4;
      quad(
        "icecut-gallery",
        roofA[edge],
        roofB[edge],
        roofB[next],
        roofA[next],
        tint,
      );
    }
    if (i === 0) cap(roofA, 0x63abc1, 0x8bc8d8);
    if (i === last - 1) cap(roofB, 0x63abc1, 0x8bc8d8);
    for (const side of [-1, 1]) {
      const coordinates: [TrackFrame, number][] = [
        [a, side * (a.width + 10.5)],
        [a, side * (a.width + 15.5)],
        [b, side * (b.width + 15.5)],
        [b, side * (b.width + 10.5)],
      ];
      const top = coordinates.map(([f, x]) => point(f, x, 31));
      const bottom = top.map((p) =>
        p.clone().setY(environment.heightAt(p.x, p.z) - 1),
      );
      const faceA = shear(a, i, side, bottom[0]);
      const faceB = shear(b, i + 1, side, bottom[3]);
      const light = side > 0 ? 1 : 2;
      const snowline = 0xc2e7ef,
        deep = 0x2674a5;
      triangle(
        "icecut-gallery",
        faceA[0],
        faceB[0],
        faceB[1],
        [snowline, snowline, deep],
        light,
      );
      triangle(
        "icecut-gallery",
        faceA[0],
        faceB[1],
        faceA[1],
        [snowline, deep, deep],
        light,
      );
      for (const [j, tint, value] of [
        [1, 0x9fffee, 1.3 + 1.4 * lightShaft],
        [2, 0x65cde8, 1.4],
        [3, 0x245885, 1.1],
      ]) {
        triangle(
          "icecut-gallery",
          faceA[j],
          faceB[j],
          faceB[j + 1],
          tint,
          light * value,
        );
        triangle(
          "icecut-gallery",
          faceA[j],
          faceB[j + 1],
          faceA[j + 1],
          tint,
          light * value * 0.78,
        );
      }
      const arris = (f: TrackFrame, station: number) =>
        point(
          f,
          side * (f.width + 18 + [0, 1.8, -0.5, 0.8][station % 4]),
          16 + [0, 3, -1, 2][station % 4],
        );
      const outerA = arris(a, i),
        outerB = arris(b, i + 1);
      quad(
        "icecut-gallery",
        bottom[1],
        bottom[2],
        outerB,
        outerA,
        i % 2 ? 0x559bb8 : 0x63abc1,
      );
      quad(
        "icecut-gallery",
        outerA,
        outerB,
        top[2],
        top[1],
        i % 3 ? 0x8bc8d8 : 0x71b4cc,
      );
      quad("icecut-gallery", top[0], top[1], top[2], top[3], 0xcbe5ed);
      quad("icecut-gallery", bottom[0], bottom[1], bottom[2], bottom[3]);
      if (i === 0)
        cap([bottom[0], bottom[1], outerA, top[1], top[0]], 0x71b4cc, 0x8bc8d8);
      if (i === last - 1)
        cap([bottom[3], bottom[2], outerB, top[2], top[3]], 0x71b4cc, 0x8bc8d8);
      foundations.push(bottom.map((p) => p.clone()));
    }
  }
  for (const [kind, positions] of batches) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    if (kind === "icecut-gallery")
      geometry.setAttribute(
        "color",
        new THREE.Float32BufferAttribute(colors.get(kind)!, 3),
      );
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshLambertMaterial({
        color: kind === "icecut-gallery" ? 0xffffff : palette[kind],
        vertexColors: kind === "icecut-gallery",
        side: THREE.DoubleSide,
        flatShading: true,
      }),
    );
    mesh.name = `whiteout-${kind}`;
    root.add(mesh);
  }
  root.userData.foundations = foundations;
  return root;
}
