import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { roadStructure } from "./road-ground-profile.ts";
import { nightViaductSpan } from "./night-viaduct.ts";
import {
  buildElevatedStructure,
  elevatedDesign,
} from "./elevated-structures.ts";
import { whiteoutSnowbridge } from "./whiteout-fork.ts";
import { applyArchitectureInstanceUV } from "./architecture-uv.ts";

const UP = new THREE.Vector3(0, 1, 0);
const mat = (
  color: THREE.ColorRepresentation,
  extra: THREE.MeshLambertMaterialParameters = {},
) => new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra });
export const supportGeometry = new THREE.BoxGeometry(1, 1, 1);

export function buildRoadSupports(
  scene: THREE.Scene,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const cfg = track.config;
  const obj = new THREE.Object3D();
  const elevated = elevatedDesign(track);
  const customSupports = [
    { range: nightViaductSpan(track), branch: 0 },
    { range: cfg.sections.hillOverpass, branch: 1 },
    {
      range: cfg.name === "WHITEOUT" ? whiteoutSnowbridge : undefined,
      branch: -1,
    },
    ...(elevated ? [elevated] : []),
  ];
  const structure = buildElevatedStructure(track, environment);
  if (structure) scene.add(structure);
  const supportFrames = Array.from(
    { length: Math.ceil(track.length / 38) },
    (_, i) => {
      const u = i / Math.ceil(track.length / 38);
      return (u >= cfg.split[0] && u < cfg.split[1] ? [-1, 1] : [0])
        .filter(
          (branch) =>
            roadStructure(track, u, branch) === "bridge" &&
            !customSupports.some(
              ({ range, branch: route }) =>
                range && branch === route && u >= range[0] && u <= range[1],
            ) &&
            environment.supportClearAt(u, branch),
        )
        .map((branch) => track.frame(u * track.length, branch));
    },
  ).flat();
  if (!supportFrames.length) return;
  const supportMaterial = mat(0xf4eee1, { map: textures.concrete });
  const supports = new THREE.InstancedMesh(
    supportGeometry,
    supportMaterial,
    supportFrames.length * 3,
  );
  const trusses = new THREE.InstancedMesh(
    supportGeometry,
    mat(0xed4d49),
    supportFrames.length * 2,
  );
  const beam = (
    mesh: THREE.InstancedMesh,
    index: number,
    start: THREE.Vector3,
    end: THREE.Vector3,
    width: number,
    depth: number,
  ) => {
    const direction = end.clone().sub(start);
    obj.position.copy(start).lerp(end, 0.5);
    obj.quaternion.setFromUnitVectors(UP, direction.clone().normalize());
    obj.scale.set(width, direction.length(), depth);
    obj.updateMatrix();
    mesh.setMatrixAt(index, obj.matrix);
  };
  supportFrames.forEach((f, i) => {
    const bottom = environment.heightAt(f.p.x, f.p.z) - 3;
    const foot = new THREE.Vector3(f.p.x, bottom, f.p.z),
      fork = f.p
        .clone()
        .addScaledVector(UP, -Math.min(13, (f.p.y - bottom) * 0.35));
    beam(supports, i * 3, foot, fork, 4.6, 4.6);
    for (const [j, side] of [-1, 1].entries()) {
      const edge = f.p
        .clone()
        .addScaledVector(f.right, side * f.width * 0.72)
        .addScaledVector(f.up, -2.2);
      beam(supports, i * 3 + j + 1, fork, edge, 3, 4.2);
      beam(
        trusses,
        i * 2 + j,
        fork.clone().addScaledVector(UP, 3),
        edge,
        1.1,
        1.5,
      );
    }
  });
  applyArchitectureInstanceUV(supports, "concrete");
  supportMaterial.dispose();
  supports.name = "road-piers";
  trusses.name = "road-pier-braces";
  scene.add(supports, trusses);
}
