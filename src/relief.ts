import * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import {
  scenicBatch,
  siteFrame,
  type SiteLighting,
  type LampSurface,
  type SitePoint,
} from "./scenic-site.ts";

export function region(
  scene: THREE.Object3D,
  name: string,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
  lighting?: SiteLighting,
  surface?: LampSurface,
) {
  const batch = scenicBatch(lighting, surface);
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
    const contour = end.map(([x, y]) => new THREE.Vector2(x, y));
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, []))
      site.face(beds[0], end[a], end[b], end[c]);
  }
}
