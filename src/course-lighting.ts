// One world-space key per course; colours describe the local atmosphere.
import * as THREE from "three";

// Shared by main-thread lighting and CPU sky preparation in the worker.
export function celestialDirection(course: string) {
  return new THREE.Vector3(...COURSE_LIGHTING[course].direction).normalize();
}

export interface CourseLighting {
  haze: [near: number, far: number];
  direction: [number, number, number];
  skyGlow: [[number, number, number], number];
  hemisphere: [number, number];
  hemisphereIntensity: number;
  key: [number, number];
  fill: [number, number];
  sun: [string, string, string] | null;
  halo: [number, number];
  flare: boolean;
}
export const COURSE_LIGHTING: Record<string, CourseLighting> = {
  FAULTLINE: {
    haze: [900, 3600],
    direction: [-0.52, 0.48, 0.68],
    skyGlow: [[207, 224, 213], 0.06],
    hemisphere: [0xbcd8eb, 0x53523d],
    hemisphereIntensity: 0.69,
    key: [0xffedc2, 2.55],
    fill: [0x88afc8, 0.54],
    sun: ["#fff9e8", "#f0e5c4", "#cad7d4"],
    halo: [0xf2e8ca, 0.14],
    flare: false,
  },
  "VESPER CIRCUIT": {
    haze: [230, 1320],
    direction: [0.25, 0.24, -0.8],
    skyGlow: [[228, 140, 108], 0.13],
    hemisphere: [0x9ca3e1, 0x97474c],
    hemisphereIntensity: 0.58,
    key: [0xc2dcff, 1.97],
    fill: [0xff9559, 0.75],
    sun: null,
    halo: [0x9fc9e1, 0.13],
    flare: false,
  },
  "PALM BREAKER": {
    haze: [330, 1690],
    direction: [-0.73, 0.54, 0.33],
    skyGlow: [[184, 224, 245], 0.12],
    hemisphere: [0xdcf3ff, 0x609293],
    hemisphereIntensity: 0.68,
    key: [0xffefca, 2.72],
    fill: [0x97d8e1, 0.53],
    sun: ["#fffaf0", "#f9eabf", "#e2cdb7"],
    halo: [0xffe4b8, 0.18],
    flare: false,
  },
  "SOLAR ARRAY": {
    haze: [240, 1620],
    direction: [0.75, 0.18, -0.6],
    skyGlow: [[255, 190, 96], 0.39],
    hemisphere: [0xaac7ea, 0x84472d],
    hemisphereIntensity: 0.58,
    key: [0xffbd70, 3.2],
    fill: [0x7787c7, 0.49],
    sun: ["#fff1c5", "#ffdc8c", "#ed8549"],
    halo: [0xffba80, 0.34],
    flare: true,
  },
  NOCTILUCENT: {
    haze: [220, 1640],
    direction: [-0.4, 0.16, -0.7],
    skyGlow: [[197, 216, 239], 0.06],
    hemisphere: [0x81b3ee, 0x353156],
    hemisphereIntensity: 0.66,
    key: [0xa1d8ff, 2.12],
    fill: [0xa07dda, 0.73],
    sun: null,
    halo: [0xadcfff, 0.19],
    flare: false,
  },
  WHITEOUT: {
    haze: [200, 1360],
    direction: [-0.25, 0.4, 0.85],
    skyGlow: [[216, 235, 242], 0.08],
    // Crisp glacial sun against cooler ice-blue shadow bounce.
    hemisphere: [0xd8f2ff, 0x88bfdf],
    hemisphereIntensity: 1.05,
    key: [0xfff6eb, 2.42],
    fill: [0x93bad8, 0.71],
    sun: ["#f4fbff", "#d6e8ef", "#9fb8c7"],
    halo: [0xd1e4f2, 0.2],
    flare: false,
  },
  MONSOON: {
    haze: [200, 1420],
    direction: [0.5, 0.32, 0.6],
    skyGlow: [[183, 211, 230], 0.09],
    hemisphere: [0xb4ddea, 0x47604c],
    hemisphereIntensity: 0.7,
    key: [0xfff2ce, 2.63],
    fill: [0x8cbace, 0.55],
    sun: ["#fff8e5", "#f1dfb7", "#d6b98e"],
    halo: [0xd8e5ed, 0.15],
    flare: true,
  },
  CINDERLINE: {
    haze: [240, 1620],
    direction: [-0.6, 0.24, -0.25],
    skyGlow: [[255, 157, 89], 0.38],
    // Heat and mineral dust lift the bridge soffits from below while the
    // directional key carves deep upper contrast.
    hemisphere: [0xa2aada, 0xeb7437],
    hemisphereIntensity: 0.59,
    key: [0xffaf68, 2.85],
    fill: [0x78799f, 0.47],
    sun: ["#fff3d2", "#ffd198", "#d28d65"],
    halo: [0xffaa82, 0.26],
    flare: true,
  },
};
