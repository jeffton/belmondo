import * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { scenicBatch, siteFrame, type SitePoint } from "./scenic-site.ts";

export function region(
  scene: THREE.Object3D,
  name: string,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const batch = scenicBatch();
  const local = (x: number, z: number, yaw = 0) =>
    siteFrame(batch, new THREE.Vector3(x, 0, z), yaw, environment);
  function finish() {
    const group = new THREE.Group();
    group.name = name;
    batch.mount(group, name, textures);
    scene.add(group);
  }
  return { local, finish };
}

export type Survey = ReturnType<typeof siteFrame>;
export type Ridge = [x: number, z: number, elevation: number, width: number][];
type Section = [x: number, elevation: number][];

// Cross-sections are ordered left to right with the last point below grade
// on each side. All sections lie in parallel planes, even around a spur.
export function ridge(
  site: Survey,
  crest: Ridge,
  profile: (height: number, width: number, index: number) => Section,
  beds: (number | { lit: number })[],
) {
  const sections = crest.map(([x, z, y, w], i) =>
    profile(y, w, i).map(([dx, h]): SitePoint => [x + dx, h, z]),
  );
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    for (const [j, color] of beds.entries()) {
      site.face(color, a[j], b[j], b[j + 1], a[j + 1]);
    }
  }
  for (const end of [sections[0], sections.at(-1)!]) {
    for (let j = 1; j < end.length - 1; j++) {
      const [x, , z] = end[j],
        [xx, , zz] = end[j + 1];
      if (j === end.length - 2)
        site.face(beds[j], end[j], end[j + 1], [x, end[0][1], z]);
      else
        site.face(
          beds[j],
          end[j],
          end[j + 1],
          [xx, end[0][1], zz],
          [x, end[0][1], z],
        );
    }
    site.face(beds[0], end[0], end[1], [end[1][0], end[0][1], end[1][2]]);
  }
}
