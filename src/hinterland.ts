import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import type { Track } from "./track.ts";
import { buildCinderCaldera } from "./cinder-caldera.ts";
import { buildWhiteoutSound } from "./whiteout-sound.ts";

const regions = new Map([
  ["WHITEOUT", buildWhiteoutSound],
  ["CINDERLINE", buildCinderCaldera],
]);

export function buildHinterland(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  regions.get(track.config.name)?.(scene, textures, environment);
}
