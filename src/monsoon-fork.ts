import type { Track, TrackFrame } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { terrainFooting } from "./terrain-footprint.ts";
import { applyArchitectureInstanceUV } from "./architecture-uv.ts";

/** Fork-side hydraulic infrastructure; the world owns the actual tunnel shell. */
export function buildMonsoonFork(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const root = new THREE.Group();
  root.name = "monsoon-hydraulic-fork";
  parent.add(root);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const batches = new Map<keyof typeof palette, THREE.Matrix4[]>();
  const transform = new THREE.Object3D();
  const palette = {
    concrete: 0xbcb9ad,
    machinery: 0x42494d,
    warning: 0xe3ad43,
  };
  const basis = (u: number, branch: number) => {
    const frame = track.frame(u * track.length, branch);
    const forward = frame.tangent.clone().setY(0).normalize();
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    return { ...frame, forward, horizontalRight: right };
  };
  const at = (f: ReturnType<typeof basis>, x: number, z = 0) =>
    f.p
      .clone()
      .addScaledVector(f.horizontalRight, x)
      .addScaledVector(f.forward, z);
  function block(
    kind: keyof typeof palette,
    f: ReturnType<typeof basis>,
    x: number,
    z: number,
    width: number,
    depth: number,
    bottom: number,
    top: number,
    grounded = false,
  ) {
    const center = at(f, x, z);
    transform.position.copy(center).setY((bottom + top) / 2);
    transform.rotation.set(0, Math.atan2(f.forward.x, f.forward.z), 0);
    transform.scale.set(width, top - bottom, depth);
    transform.updateMatrix();
    if (!batches.has(kind)) batches.set(kind, []);
    batches.get(kind)!.push(transform.matrix.clone());
    if (grounded)
      root.userData.foundations.push({
        center,
        right: f.horizontalRight,
        forward: f.forward,
        width,
        depth,
        bottom,
        top,
      });
  }
  const floor = (
    f: ReturnType<typeof basis>,
    x: number,
    z: number,
    width: number,
    depth: number,
  ) =>
    terrainFooting(
      environment.terrain,
      at(f, x, z),
      f.horizontalRight,
      f.forward,
      width,
      depth,
    ).substrate - 1;
  root.userData.foundations = [];
  // External buttresses and pump cabinets frame the two real tunnel portals.
  // Nothing bridges the road: its 16 m roof belongs exclusively to world.js.
  const [lowStart, lowEnd] = track.config.sections.pressureConduit!;
  for (const u of [lowStart, lowEnd]) {
    const f = basis(u, -1);
    for (const side of [-1, 1]) {
      const x = side * (f.width + 12);
      block(
        "concrete",
        f,
        x,
        0,
        7,
        12,
        floor(f, x, 0, 7, 12),
        f.p.y + 19,
        true,
      );
      block("warning", f, x, -6.2, 7, 0.7, f.p.y + 11, f.p.y + 14);
    }
  }
  for (let i = 0; i < 7; i++) {
    const u = lowStart + (lowEnd - lowStart) * ((i + 0.5) / 7);
    const f = basis(u, -1),
      x = -f.width - 13;
    block("concrete", f, x, 0, 9, 14, floor(f, x, 0, 9, 14), f.p.y + 5, true);
    block("machinery", f, x, 0, 7, 11, f.p.y + 5, f.p.y + 11);
    block("warning", f, x + 3.6, 0, 0.6, 9, f.p.y + 7, f.p.y + 8);
  }
  const [highStart, highEnd] = track.config.sections.reservoirWalkway!;
  // Outboard piers and maintenance plinths leave the high carriageway exposed.
  for (let i = 0; i < 9; i++) {
    const f = basis(highStart + (highEnd - highStart) * (i / 8), 1);
    const x = f.width + 12;
    const plinth =
      Math.max(
        f.p.y - 2,
        terrainFooting(
          environment.terrain,
          at(f, x),
          f.horizontalRight,
          f.forward,
          9,
          12,
        ).surface,
      ) + 1;
    block("concrete", f, x, 0, 9, 12, floor(f, x, 0, 9, 12), plinth, true);
    block("machinery", f, x, 0, 9, 12, plinth, plinth + 3);
  }
  // A level, finite, four-sided balance reservoir alongside the upper route.
  // Its floor is above the actual highest land triangle, not buried fake water.
  const f = basis((highStart + highEnd) / 2, 1);
  const x = f.width + 42,
    width = 36,
    depth = 66;
  const footing = terrainFooting(
    environment.terrain,
    at(f, x),
    f.horizontalRight,
    f.forward,
    width + 8,
    depth + 8,
  );
  const bottom = footing.substrate - 1;
  const bed = Math.max(footing.surface, f.p.y - 13) + 1;
  const level = bed + 5;
  block("concrete", f, x, 0, width + 8, depth + 8, bottom, bed, true);
  for (const side of [-1, 1]) {
    block(
      "concrete",
      f,
      x + side * (width / 2 + 2),
      0,
      4,
      depth + 8,
      bed,
      level + 2,
    );
    block("concrete", f, x, side * (depth / 2 + 2), width, 4, bed, level + 2);
  }
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ color: 0x408c83, side: THREE.DoubleSide }),
  );
  water.name = "fork-retained-reservoir";
  water.rotation.set(-Math.PI / 2, 0, 0);
  // Plane coordinates are rotated into the horizontal frame by its parent.
  const basin = new THREE.Group();
  basin.position.copy(at(f, x)).setY(level);
  basin.rotation.y = Math.atan2(f.forward.x, f.forward.z);
  basin.add(water);
  root.add(basin);
  root.userData.reservoir = { level, bed, width, depth };
  for (const [kind, matrices] of batches) {
    const atlas = kind === "concrete" ? "concrete" : "paint";
    const material = new THREE.MeshLambertMaterial({
      color: palette[kind],
      map: textures[atlas],
      flatShading: true,
    });
    const mesh = new THREE.InstancedMesh(box, material, matrices.length);
    mesh.name = `fork-${kind}`;
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    applyArchitectureInstanceUV(mesh, atlas);
    material.dispose();
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  box.dispose();
  return root;
}
