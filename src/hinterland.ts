import type * as THREE from "three";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import type { Track } from "./track.ts";
import { buildFaultlineCountry } from "./faultline-country.ts";
import { buildCinderCaldera } from "./cinder-caldera.ts";
import { buildWhiteoutSound } from "./whiteout-sound.ts";
import { buildSolarBasin } from "./solar-basin.ts";
import { buildPalmArchipelago } from "./palm-archipelago.ts";
import { buildMonsoonWatershed } from "./monsoon-watershed.ts";
import { buildNightEstuary } from "./night-estuary.ts";
import { buildVesperNeighborhoods } from "./vesper-neighborhoods.ts";

type Landscape = (
  scene: THREE.Object3D,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) => void | ((time: number) => void);

const regions = new Map<string, Landscape>([
  ["PALM BREAKER", buildPalmArchipelago],
  ["MONSOON", buildMonsoonWatershed],
  ["WHITEOUT", buildWhiteoutSound],
  ["SOLAR ARRAY", buildSolarBasin],
  ["FAULTLINE", buildFaultlineCountry],
  ["CINDERLINE", buildCinderCaldera],
  ["NOCTILUCENT", buildNightEstuary],
  ["VESPER CIRCUIT", buildVesperNeighborhoods],
]);

export function buildHinterland(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const animate = regions.get(track.config.name)?.(
    scene,
    textures,
    environment,
  );
  if (!animate) return;
  const previous = environment.animateLandmark;
  environment.animateLandmark = (time) => {
    previous?.(time);
    animate(time);
  };
}
