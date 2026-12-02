// One world-space key per course; colours describe the local atmosphere.
import * as THREE from "three";

// Shared by main-thread lighting and CPU sky preparation in the worker.
export function celestialDirection(course: string) {
  return new THREE.Vector3(...COURSE_LIGHTING[course].direction).normalize();
}

export interface CourseLighting {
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
    direction: [-0.52, 0.48, 0.68],
    skyGlow: [[207, 224, 213], 0.06],
    hemisphere: [0xbcd8eb, 0x2f362b],
    hemisphereIntensity: 0.56,
    key: [0xfff0cc, 2.25],
    fill: [0x7aa8c4, 0.4],
    sun: ["#fff9e8", "#f0e5c4", "#cad7d4"],
    halo: [0xf2e8ca, 0.14],
    flare: false,
  },
  "VESPER CIRCUIT": {
    direction: [0.25, 0.24, -0.8],
    skyGlow: [[228, 140, 108], 0.13],
    hemisphere: [0x88a6ce, 0x523938],
    hemisphereIntensity: 0.58,
    key: [0xbed4f5, 1.78],
    fill: [0xe89b6e, 0.62],
    sun: null,
    halo: [0x9fc9e1, 0.13],
    flare: false,
  },
  "PALM BREAKER": {
    direction: [-0.73, 0.54, 0.33],
    skyGlow: [[184, 224, 245], 0.12],
    hemisphere: [0xdcf3ff, 0x3f7072],
    hemisphereIntensity: 0.58,
    key: [0xfff1cc, 2.5],
    fill: [0x8cd0dc, 0.42],
    sun: ["#fffaf0", "#f9eabf", "#e2cdb7"],
    halo: [0xffe4b8, 0.18],
    flare: false,
  },
  "SOLAR ARRAY": {
    direction: [0.75, 0.18, -0.6],
    skyGlow: [[250, 178, 102], 0.24],
    hemisphere: [0xa9bfe0, 0x382420],
    hemisphereIntensity: 0.46,
    key: [0xffc680, 2.85],
    fill: [0x6882c4, 0.36],
    sun: ["#fff1c5", "#ffdc8c", "#ed8549"],
    halo: [0xffba80, 0.34],
    flare: true,
  },
  NOCTILUCENT: {
    direction: [-0.4, 0.16, -0.7],
    skyGlow: [[197, 216, 239], 0.06],
    hemisphere: [0x88a8e0, 0x2a385c],
    hemisphereIntensity: 0.66,
    key: [0xb4d2ff, 1.85],
    fill: [0x9480e6, 0.62],
    sun: null,
    halo: [0xadcfff, 0.19],
    flare: false,
  },
  WHITEOUT: {
    direction: [-0.25, 0.4, 0.85],
    skyGlow: [[216, 235, 242], 0.08],
    // Crisp glacial sun against cooler ice-blue shadow bounce.
    hemisphere: [0xcce8f8, 0x6f91a6],
    hemisphereIntensity: 0.6,
    key: [0xf0f8ff, 1.85],
    fill: [0x88adc7, 0.46],
    sun: ["#f4fbff", "#d6e8ef", "#9fb8c7"],
    halo: [0xd1e4f2, 0.2],
    flare: false,
  },
  MONSOON: {
    direction: [0.5, 0.32, 0.6],
    skyGlow: [[183, 211, 230], 0.09],
    hemisphere: [0xb4d0e4, 0x283230],
    hemisphereIntensity: 0.52,
    key: [0xfff2d8, 2.35],
    fill: [0x7ea6be, 0.42],
    sun: ["#fff8e5", "#f1dfb7", "#d6b98e"],
    halo: [0xd8e5ed, 0.15],
    flare: true,
  },
  CINDERLINE: {
    direction: [-0.6, 0.24, -0.25],
    skyGlow: [[236, 168, 126], 0.18],
    // Heat and mineral dust lift the bridge soffits from below while the
    // directional key carves deep upper contrast.
    hemisphere: [0xa1a6be, 0xb86d3d],
    hemisphereIntensity: 0.48,
    key: [0xffbc82, 2.35],
    fill: [0x6d6988, 0.32],
    sun: ["#fff3d2", "#ffd198", "#d28d65"],
    halo: [0xffaa82, 0.26],
    flare: true,
  },
};
