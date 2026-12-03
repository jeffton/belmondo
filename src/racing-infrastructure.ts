import type { Track, TrackFrame } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import type { circuitTextures } from "./materials.ts";
import * as THREE from "three";
import { getTrackAdvertisingLayout } from "./advertising.ts";
import {
  roadFrame,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import { horizontalRoadRight, roadsideOffset } from "./roadside-placement.ts";

// Only these approach landmarks receive relief. The running barrier is untouched.
const SERVICE_SITES: Record<string, [number, number][]> = {
  FAULTLINE: [
    [0.31, -1],
    [0.84, 1],
  ],
  "PALM BREAKER": [
    [0.16, -1],
    [0.57, 1],
  ],
  "SOLAR ARRAY": [[0.49, -1]],
  NOCTILUCENT: [[0.68, 1]],
  WHITEOUT: [[0.63, -1]],
  MONSOON: [[0.49, 1]],
  CINDERLINE: [[0.58, -1]],
  "VESPER CIRCUIT": [
    [0.475, -1],
    [0.555, 1],
    [0.745, 1],
  ],
};

function basis(frame: TrackFrame) {
  const forward = new THREE.Vector3(
    frame.tangent.x,
    0,
    frame.tangent.z,
  ).normalize();
  return { forward, right: new THREE.Vector3(forward.z, 0, -forward.x) };
}

/** Dense branch-complete spatial index; includes the upper route over Night's tunnel. */
export function infrastructureCorridors(track: Track) {
  const cells = new Map<
    string,
    {
      frame: RoadSurfaceFrame;
      right: THREE.Vector3;
      left: number;
      rightEdge: number;
    }[]
  >();
  const cellSize = 64;
  const count = Math.ceil(track.length / 3);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const split = u > track.config.split[0] && u < track.config.split[1];
    for (const branch of split ? [-1, 1] : [0]) {
      const frame = roadFrame(track, u * track.length, branch);
      const right = horizontalRoadRight(frame);
      const key = `${Math.floor(frame.p.x / cellSize)}:${Math.floor(frame.p.z / cellSize)}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push({
        frame,
        right,
        left: Math.min(
          -frame.width - 6,
          roadSurfaceEdge(frame, -1).sub(frame.p).dot(right) - 1,
        ),
        rightEdge: Math.max(
          frame.width + 6,
          roadSurfaceEdge(frame, 1).sub(frame.p).dot(right) + 1,
        ),
      });
    }
  }
  return (p: THREE.Vector3) => {
    const x = Math.floor(p.x / cellSize),
      z = Math.floor(p.z / cellSize);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++)
        for (const { frame, right, left, rightEdge } of cells.get(
          `${x + dx}:${z + dz}`,
        ) || []) {
          const px = p.x - frame.p.x;
          const pz = p.z - frame.p.z;
          const lateral = px * right.x + pz * right.z;
          if (
            lateral > left &&
            lateral < rightEdge &&
            Math.abs(pz * right.x - px * right.z) < 2 &&
            p.y > frame.p.y - 9 &&
            p.y < frame.p.y + 17
          )
            return false;
        }
    return true;
  };
}

function chamferGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.5, -0.5);
  shape.lineTo(0.5, -0.5);
  shape.lineTo(0.5, 0.24);
  shape.lineTo(0.24, 0.5);
  shape.lineTo(-0.24, 0.5);
  shape.lineTo(-0.5, 0.24);
  shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: 1,
    bevelEnabled: false,
    steps: 1,
  });
  geometry.translate(0, 0, -0.5);
  return geometry;
}

interface InfrastructurePart {
  material: "stone" | "recess" | "accent";
  shape: "box" | "chamfer";
  size: [number, number, number];
  matrix: THREE.Matrix4;
}
function surfaceSamples(part: InfrastructurePart, spacing = 2) {
  const samples = [];
  const n = part.size.map((v: number) => Math.ceil(v / spacing));
  for (let axis = 0; axis < 3; axis++) {
    const a = (axis + 1) % 3,
      b = (axis + 2) % 3;
    for (const sign of [-1, 1])
      for (let i = 0; i <= n[a]; i++)
        for (let j = 0; j <= n[b]; j++) {
          const p = [0, 0, 0];
          p[axis] = sign * 0.5;
          p[a] = i / n[a] - 0.5;
          p[b] = j / n[b] - 0.5;
          samples.push(new THREE.Vector3(...p).applyMatrix4(part.matrix));
        }
  }
  return samples;
}

export function infrastructureRoadClear(
  parts: InfrastructurePart[],
  clear: ReturnType<typeof infrastructureCorridors>,
) {
  return parts.every((part) => surfaceSamples(part).every(clear));
}

/** Reserve board envelopes, close approaches and the curated 160/45 m face grid. */
export function infrastructureAdClear(
  parts: InfrastructurePart[],
  ads: ReturnType<typeof getTrackAdvertisingLayout>,
  track: Track,
) {
  const inverse = new THREE.Matrix4();
  const bounds = new THREE.Box3(
    new THREE.Vector3(-0.5, -0.5, -0.5),
    new THREE.Vector3(0.5, 0.5, 0.5),
  );
  for (const ad of ads) {
    const views = [120, 60, 30].map((distance) => {
      const eye = track
        .frame(ad.u * track.length - distance, ad.branch)
        .p.clone();
      eye.y += 5;
      return { eye, targets: [ad.center, ...ad.corners] };
    });
    // Match the curated billboard acceptance's full-face sampling and eye height.
    for (const distance of [160, 45]) {
      const s = ad.u * track.length - distance;
      const u = s / track.length;
      const branch =
        u > track.config.split[0] && u < track.config.split[1] ? ad.side : 0;
      const eye = track.frame(s, branch).p.clone();
      eye.y += 8;
      const normal = new THREE.Vector3(Math.sin(ad.yaw), 0, Math.cos(ad.yaw));
      const targets = [-0.45, -0.225, 0, 0.225, 0.45].flatMap((x) =>
        [-0.4, 0, 0.4].map((y) => {
          const target = ad.center
            .clone()
            .addScaledVector(ad.horizontal, x * ad.width)
            .addScaledVector(normal, 0.86);
          target.y += y * ad.height;
          return target;
        }),
      );
      views.push({ eye, targets });
    }
    for (const part of parts) {
      inverse.copy(part.matrix).invert();
      // Expanded envelope protects the physical board as well as sightlines.
      if (
        ad.corners.some((p) =>
          bounds
            .clone()
            .expandByScalar(0.2)
            .containsPoint(p.clone().applyMatrix4(inverse)),
        )
      )
        return false;
      for (const { eye, targets } of views)
        for (const target of targets) {
          const a = eye.clone().applyMatrix4(inverse);
          const b = target.clone().applyMatrix4(inverse);
          const direction = b.clone().sub(a);
          const length = direction.length();
          const hit = new THREE.Ray(a, direction.normalize()).intersectBox(
            bounds,
            new THREE.Vector3(),
          );
          if (hit && hit.distanceTo(a) < length) return false;
        }
    }
  }
  return true;
}

export function buildRacingInfrastructure(
  scene: THREE.Object3D,
  track: Track,
  textures: ReturnType<typeof circuitTextures>,
  environment: EnvironmentSurface,
) {
  const root = new THREE.Group();
  root.name = "racing-infrastructure";
  const clear = infrastructureCorridors(track);
  const ads = getTrackAdvertisingLayout(track);
  const assemblies: {
    kind: string;
    u: number;
    side: number;
    parts: InfrastructurePart[];
  }[] = [];
  const transform = new THREE.Object3D();

  function assembly(
    kind: string,
    frame: TrackFrame,
    side: number,
    make: (
      part: (
        material: InfrastructurePart["material"],
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        d: number,
        shape?: InfrastructurePart["shape"],
      ) => void,
    ) => void,
  ) {
    const { right, forward } = basis(frame);
    const parts: InfrastructurePart[] = [];
    function part(
      material: InfrastructurePart["material"],
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      shape: InfrastructurePart["shape"] = "box",
    ) {
      transform.position
        .copy(frame.p)
        .addScaledVector(right, x)
        .addScaledVector(forward, z);
      transform.position.y += y;
      transform.rotation.set(0, Math.atan2(forward.x, forward.z), 0);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      parts.push({
        material,
        shape,
        size: [w, h, d],
        matrix: transform.matrix.clone(),
      });
    }
    make(part);
    // Fail visibly if a route edit invalidates an authored structure; do not
    // silently remove a member or move a landmark into another district.
    if (
      !infrastructureRoadClear(parts, clear) ||
      !infrastructureAdClear(parts, ads, track)
    ) {
      throw new Error(
        `Infrastructure intersects a reserved corridor: ${track.config.name} / ${kind} / ${frame.u}`,
      );
    }
    assemblies.push({ kind, u: frame.u, side, parts });
  }

  const tunnel = track.config.sections.mountainTunnel;
  // Night's adjacent over-route leaves no room for a full collar: retain its
  // existing rock threshold and articulate the freight service wall instead.
  if (tunnel && !track.config.night) {
    const branch = 0;
    for (const [index, u] of tunnel.entries()) {
      const frame = track.frame(u * track.length + (index ? 6 : -6), branch);
      assembly("paired-tunnel-threshold", frame, 0, (part) => {
        for (const side of [-1, 1]) {
          const x = side * (frame.width + 15);
          part("stone", x, 0, 0, 10, 8, 12, "chamfer");
          part("stone", x, 15, 1, 7, 26, 8);
          // Dark inset between proud cheeks reads as a cut, not painted detail.
          part("recess", x, 10, -3.2, 4.3, 10, 0.8);
          for (const edge of [-1, 1])
            part("stone", x + edge * 2.9, 10, -4, 1.2, 14, 3);
          part("accent", x, 25.5, -4.5, 6.8, 1.2, 2);
        }
        // Two substantial ribs, above (not lowering) the existing 16 m ceiling.
        for (const z of [-3.5, 3.5])
          part("stone", 0, 29, z, 2 * frame.width + 37, 4, 2.5);
      });
    }
  }

  for (const [u, side] of SERVICE_SITES[track.config.name]) {
    const frame = roadFrame(track, u * track.length);
    assembly("recessed-service-abutment", frame, side, (part) => {
      const edge = roadsideOffset(track, frame, side, 27);
      const x = side * Math.max(frame.width + 14, edge + 8.5);
      const p = frame.p.clone().addScaledVector(basis(frame).right, x);
      const ground = environment.heightAt(p.x, p.z) - frame.p.y;
      const bottom = Math.min(-7, ground - 1);
      const top = Math.max(12, ground + 7);
      part("stone", x, bottom + 2, 0, 13, 4, 26, "chamfer");
      // The back wall faces the driver; empty recess is real 3D negative space.
      part(
        "recess",
        x + side * 4,
        (bottom + top) / 2,
        0,
        1.5,
        top - bottom,
        21,
      );
      for (const z of [-11, 11]) {
        part("stone", x, (bottom + top) / 2, z, 10, top - bottom, 3);
        part("stone", x - side * 2, bottom + 5, z, 10, 8, 4, "chamfer");
      }
      part("stone", x, top, 0, 12, 3, 27);
      part("accent", x - side * 5.8, top - 2, 0, 0.7, 1, 22);
      // One inner shelf makes the bay legible without a bank of repeated grilles.
      part("stone", x + side * 1.5, bottom + 4.5, 0, 5, 1.3, 19);
    });
  }

  const materials = {
    stone: new THREE.MeshLambertMaterial({
      color: track.config.night ? 0x88939d : 0xbfc5bd,
      map: textures.concrete,
      flatShading: true,
    }),
    recess: new THREE.MeshLambertMaterial({
      color: 0x283542,
      map: textures.facade,
      flatShading: true,
    }),
    accent: new THREE.MeshLambertMaterial({
      color: track.config.color,
      map: textures.paint,
      flatShading: true,
    }),
  };
  const geometries = {
    box: new THREE.BoxGeometry(1, 1, 1),
    chamfer: chamferGeometry(),
  };
  const batches = new Map<
    string,
    {
      material: InfrastructurePart["material"];
      shape: InfrastructurePart["shape"];
      parts: InfrastructurePart[];
    }
  >();
  for (const item of assemblies)
    for (const part of item.parts) {
      const p = new THREE.Vector3().setFromMatrixPosition(part.matrix);
      const key = `${part.material}:${part.shape}:${Math.floor(p.x / 256)}:${Math.floor(p.z / 256)}`;
      if (!batches.has(key))
        batches.set(key, {
          material: part.material,
          shape: part.shape,
          parts: [],
        });
      batches.get(key)!.parts.push(part);
    }
  for (const batch of batches.values()) {
    const mesh = new THREE.InstancedMesh(
      geometries[batch.shape],
      materials[batch.material],
      batch.parts.length,
    );
    batch.parts.forEach((part, i: number) => mesh.setMatrixAt(i, part.matrix));
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  // Dispose unused resources too: World owns resources reachable from the scene.
  for (const [key, geometry] of Object.entries(geometries))
    if (![...batches.values()].some((b) => b.shape === key)) geometry.dispose();
  for (const [key, material] of Object.entries(materials))
    if (![...batches.values()].some((b) => b.material === key))
      material.dispose();
  scene.add(root);
  return { group: root, assemblies };
}
