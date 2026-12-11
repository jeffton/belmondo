import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import {
  architecturalFooting,
  courseArchitecture,
} from "./course-architecture.ts";

function parallaxObjective() {
  const vertices: number[] = [];
  const colors: number[] = [];
  const tint = new THREE.Color();
  function point(angle: number, radius: number, depth: number, offset = 0) {
    return [
      offset + radius * Math.cos(angle),
      radius * Math.sin(angle),
      -depth,
    ];
  }
  function ring(
    a: number,
    z: number,
    b: number,
    w: number,
    color: number,
    dx = 0,
  ) {
    tint.setHex(color);
    for (let i = 0; i < 32; i++) {
      const lo = (i * Math.PI) / 16,
        hi = ((i + 1) * Math.PI) / 16;
      const p = point(lo, a, z, dx),
        q = point(hi, a, z, dx),
        r = point(lo, b, w, dx),
        s = point(hi, b, w, dx);
      vertices.push(...p, ...q, ...r, ...q, ...s, ...r);
      for (let j = 0; j < 6; j++) colors.push(tint.r, tint.g, tint.b);
    }
  }
  ring(20, -8, 20, 5, 0x142535);
  ring(20, 5, 18, 8, 0xa2bdc7);
  ring(18, 8, 18, 13, 0x4b6578);
  ring(18, 13, 18, 16, 0xe57536);
  ring(18, 16, 18, 19, 0x374555);
  ring(18, 19, 16, 19, 0x617c94);
  ring(16, 19, 15, 12, 0x07121e);
  ring(15, 12, 12, 11, 0x275374);
  ring(12, 11, 9, 10, 0x23659c);
  ring(9, 10, 0, 10, 0x0f2239);
  ring(3.2, 13, 0, 13, 0xb7ecf8, -8);
  ring(1.7, 13, 0, 13, 0x629bd6, 6);
  const lens = new THREE.BufferGeometry();
  lens.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  lens.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const mesh = new THREE.Mesh(
    lens,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
  mesh.name = "whiteout-optical-wing-parallax";
  return mesh;
}

/** One high instrument house cantilevers from the basin caisson over a bend. */
export function buildWhiteoutOpticalWing(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const site = courseArchitecture(parent, "whiteout-optical-wing", textures, {
    shell: { color: 0xe0f4f4, map: "paint" },
    structure: { color: 0x416378, map: "paint" },
    glazing: { color: 0x153852, map: null },
    seal: { color: 0xf58e43, map: "paint" },
  });
  const f = track.frame(0.336 * track.length);
  const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const yaw = Math.atan2(forward.x, forward.z);
  const center = f.p.clone().addScaledVector(right, 22);
  let highestRoad = -Infinity;
  for (let u = 0.312; u <= 0.36; u += 0.0003) {
    const frame = track.frame(u * track.length);
    for (const side of [-1, 1])
      highestRoad = Math.max(
        highestRoad,
        frame.p.y + side * frame.right.y * frame.width,
      );
  }
  const floor = highestRoad + 46;
  const local = (x: number, y: number, z: number) =>
    center
      .clone()
      .addScaledVector(right, x)
      .addScaledVector(forward, z)
      .setY(y);
  const box = (
    kind: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => site.box(kind, local(x, y, z), [w, h, d], yaw);
  // The caisson intersects the existing inner-rim gallery, never the road.
  // Its full grounded footprint visibly carries both the house and its trusses.
  const caisson = local(38, 0, 0);
  const footing = architecturalFooting(environment, caisson, 44, 128, yaw);
  site.box(
    "structure",
    caisson.clone().setY((footing.bottom + floor) / 2),
    [44, floor - footing.bottom, 128],
    yaw,
  );
  for (const z of [-56, -18, 20, 58]) {
    box("structure", -7, floor - 2, z, 118, 4, 8);
    box("shell", -33, floor - 5, z, 50, 2, 7);
    box("seal", -55.2, floor - 5.8, z, 6.6, 0.8, 7.5);
  }
  box("structure", -43, floor - 1, 0, 12, 4, 149);
  box("seal", -50.5, floor + 3.6, 0, 4, 3, 151);
  for (const z of [-56, -18, 20, 58]) {
    const edge = local(-51, floor + 9, z);
    const flange = new THREE.CylinderGeometry(3, 7, 12, 4, 1);
    site.add(
      "shell",
      flange,
      new THREE.Matrix4().makeRotationY(yaw + Math.PI / 4).setPosition(edge),
    );
  }
  box("shell", 0, floor + 1, 0, 104, 2, 160);
  box("shell", 0, floor + 15, 0, 104, 2, 160);
  for (const x of [-50, 50]) box("shell", x, floor + 8, 0, 4, 12, 160);
  box("shell", 0, floor + 8, 78, 96, 12, 4);
  // The approaching pilot sees a broad recessed instrument window before
  // entering the high undercroft; this is a building facade, not a road portal.
  box("glazing", 0, floor + 8, -77.5, 94, 9, 0.6);
  for (const x of [-48, -16, 16, 48]) box("shell", x, floor + 8, -79, 3, 12, 3);
  box("seal", 0, floor + 3.4, -79.8, 97, 3, 2);
  for (const z of [-72, 72]) {
    box("seal", 0, floor + 15, z, 105.2, 3, 5);
    box("structure", -51.5, floor + 9.5, z, 3, 9, 4.4);
  }
  const vertices: number[] = [];
  const triangle = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) =>
    vertices.push(...a.toArray(), ...b.toArray(), ...c.toArray());
  const profile = (z: number) =>
    Array.from({ length: 17 }, (_, i) =>
      local(
        Math.cos((i * Math.PI) / 16) * 52,
        floor + 16 + Math.sin((i * Math.PI) / 16) * 22,
        z,
      ),
    );
  const a = profile(-80),
    b = profile(80);
  for (let i = 0; i < 16; i++) {
    triangle(a[i], b[i + 1], b[i]);
    triangle(a[i], a[i + 1], b[i + 1]);
    triangle(local(0, floor + 16, -80), a[i + 1], a[i]);
    triangle(local(0, floor + 16, 80), b[i], b[i + 1]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  const uv: number[] = [];
  for (let i = 0; i < vertices.length; i += 3)
    uv.push(vertices[i] / 24, vertices[i + 2] / 24);
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(Array.from({ length: vertices.length / 3 }, (_, i) => i));
  geometry.computeVertexNormals();
  site.add("shell", geometry, new THREE.Matrix4());
  const lens = parallaxObjective();
  for (const x of [-32, 8]) {
    box("structure", x, floor + 21, -84, 6, 16, 15);
    box("seal", x, floor + 21, -92, 5, 12, 2);
  }
  lens.position.copy(local(-12, floor + 21, -80));
  lens.rotation.y = yaw;
  site.root.add(lens);
  site.root.userData.footing = footing;
  site.root.userData.floor = floor;
  site.root.userData.range = [0.312, 0.36];
  return site.finish();
}
