import type { Track, TrackFrame } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { roadFrame } from "./road-cross-section.ts";
import { horizontalRoadRight, roadsideOffset } from "./roadside-placement.ts";
import { applyArchitectureInstanceUV } from "./architecture-uv.ts";

/** Visible water beside the racing plunge, not an invisible reservoir above it. */
export function buildDamRaceway(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const root = new THREE.Group();
  root.name = "monsoon-dam-raceway";
  parent.add(root);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const batches = new Map<keyof typeof palette, THREE.Matrix4[]>();
  const transform = new THREE.Object3D();
  const palette = { concrete: 0xccc7b9, dark: 0x42494d, warning: 0xf3bb39 };
  function block(
    kind: keyof typeof palette,
    frame: TrackFrame,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
    followSlope = false,
  ) {
    const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    transform.position
      .copy(frame.p)
      .addScaledVector(right, x)
      .addScaledVector(forward, z);
    transform.position.y = y;
    transform.rotation.set(
      followSlope ? -Math.asin(frame.tangent.y) : 0,
      yaw,
      0,
      "YXZ",
    );
    transform.scale.set(width, height, depth);
    transform.updateMatrix();
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind)!.push(transform.matrix.clone());
  }
  // Successive sluice machinery frames give speed, depth and scale cues while
  // leaving the entire physical carriageway and its aerial clearance open.
  for (const [u, height] of [
    [0.105, 27],
    [0.275, 23],
    [0.405, 24],
    [0.535, 22],
  ]) {
    const f = roadFrame(track, u * track.length);
    const offsets = [-1, 1].map(
      (side) =>
        side * Math.max(f.width + 10, roadsideOffset(track, f, side, 11) + 4.5),
    );
    for (const offset of offsets) {
      const p = f.p.clone().addScaledVector(horizontalRoadRight(f), offset);
      const floor = environment.heightAt(p.x, p.z) - 2;
      const top = f.p.y + height;
      block("concrete", f, offset, (floor + top) / 2, 0, 7, top - floor, 11);
      block("warning", f, offset, f.p.y + 9, -6, 7.4, 3, 1);
      block("dark", f, offset, top + 3, 0, 12, 6, 16);
    }
    block(
      "concrete",
      f,
      (offsets[0] + offsets[1]) / 2,
      f.p.y + height,
      0,
      offsets[1] - offsets[0] + 7,
      4,
      10,
    );
    block(
      "warning",
      f,
      0,
      f.p.y + height - 2.5,
      -5.2,
      f.width * 2 + 10,
      1,
      0.8,
    );
  }
  const [start, end] = track.config.sections.spillwayDive!;
  const points: number[] = [],
    colors: number[] = [];
  const triangle = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    color: THREE.ColorRepresentation,
  ) => {
    const tint = new THREE.Color(color);
    for (const p of [a, b, c]) {
      points.push(...p.toArray());
      colors.push(tint.r, tint.g, tint.b);
    }
  };
  const quad = (
    a: THREE.Vector3,
    b: THREE.Vector3,
    c: THREE.Vector3,
    d: THREE.Vector3,
    color: THREE.ColorRepresentation,
  ) => {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  };
  let previous;
  const count = Math.ceil(((end - start) * track.length) / 12);
  for (let i = 0; i <= count; i++) {
    const u = start + ((end - start) * i) / count;
    const f = track.frame(u * track.length);
    const right = new THREE.Vector3(f.tangent.z, 0, -f.tangent.x).normalize();
    const at = (offset: number, y: number) =>
      f.p.clone().addScaledVector(right, offset).setY(y);
    const inner = at(f.width + 10, f.p.y + 1.5);
    const outer = at(f.width + 55, f.p.y + 1.5);
    if (previous) {
      quad(
        previous.inner,
        inner,
        outer,
        previous.outer,
        i % 5 === 0 ? 0xa1ded4 : 0x3eaba4,
      );
      for (const offset of [f.width + 8, f.width + 58]) {
        const p = at(offset, 0);
        const floor = Math.min(environment.heightAt(p.x, p.z) - 6, f.p.y - 12);
        const top = f.p.y + (offset < f.width + 20 ? 2.2 : 4);
        block(
          "concrete",
          f,
          offset,
          (floor + top) / 2,
          0,
          5,
          top - floor,
          16,
          true,
        );
      }
    }
    previous = { inner, outer };
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(points, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const water = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
  water.name = "visible-gravity-spillway";
  water.userData.range = [start, end];
  root.add(water);
  for (const [kind, matrices] of batches) {
    const atlas = kind === "concrete" ? "concrete" : "paint";
    const material = new THREE.MeshLambertMaterial({
      color: palette[kind],
      map: textures[atlas],
      flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(box, material, matrices.length);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    applyArchitectureInstanceUV(mesh, atlas);
    material.dispose();
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  box.dispose();
  return root;
}
