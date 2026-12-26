// Original authored panoramas: open ocean, inhabited terrain and signature
// landforms occupy different bearings rather than repeating around the sphere.
interface Weather {
  shade: number;
  rim: number;
  depth: number;
  stretch: number;
  opacity: number;
  underlit?: boolean;
  relief?: number;
}

export interface SkyStory {
  weather: Weather;
  dusk: number;
  cloud: number;
  ridge: number;
  foreground: number;
  skyline: number;
  far: [number, number][];
  near: [number, number][];
  clouds: [number, number, number, number][];
  cities: [number, number, number, string][];
  ridgeStyle?: string;
  snow?: number;
  plume?: {
    color: number;
    base: number;
    top: number;
    bearing: number;
    drift: number;
    width: number;
  };
}
export const EXPANSION_SKIES: Record<string, SkyStory> = {
  FAULTLINE: {
    weather: {
      relief: 0.18,
      shade: 0x74949e,
      rim: 0xfff7db,
      depth: 4.3,
      stretch: 1.75,
      opacity: 0.96,
    },
    dusk: 0xc4d7d2,
    cloud: 0xf0f0e5,
    ridge: 0x688f89,
    foreground: 0x4d735e,
    skyline: 0x667d6c,
    ridgeStyle: "angular",
    far: [
      [0, 0.11],
      [0.065, 0.16],
      [0.13, 0.12],
      [0.2, 0.23],
      [0.26, 0.18],
      [0.33, 0.08],
      [0.41, 0.045],
      [0.48, 0.09],
      [0.55, 0.18],
      [0.62, 0.24],
      [0.68, 0.16],
      [0.76, 0.09],
      [0.83, 0.15],
      [0.89, 0.21],
      [0.95, 0.13],
      [1, 0.11],
    ],
    near: [
      [0, 0.045],
      [0.08, 0.08],
      [0.15, 0.065],
      [0.22, 0.13],
      [0.28, 0.095],
      [0.35, 0.03],
      [0.43, 0.02],
      [0.51, 0.045],
      [0.58, 0.11],
      [0.65, 0.14],
      [0.72, 0.08],
      [0.79, 0.035],
      [0.87, 0.085],
      [0.94, 0.07],
      [1, 0.045],
    ],
    clouds: [
      [0.03, 0.126, 0.54, 0.018],
      [0.14, 0.24, 0.34, 0.026],
      [0.42, 0.32, 0.22, 0.018],
      [0.73, 0.2, 0.42, 0.035],
    ],
    cities: [],
  },
  "VESPER CIRCUIT": {
    weather: {
      shade: 0x2d2448,
      rim: 0xff986a,
      depth: 2.1,
      stretch: 3.1,
      opacity: 0.85,
      underlit: true,
    },
    dusk: 0x5e485c,
    cloud: 0x93716f,
    ridge: 0x504858,
    foreground: 0x34293b,
    skyline: 0x5a3f55,
    far: [
      [0, 0.012],
      [0.25, 0.018],
      [0.5, 0.012],
      [0.75, 0.02],
      [1, 0.012],
    ],
    near: [
      [0, 0.005],
      [0.3, 0.008],
      [0.7, 0.006],
      [1, 0.005],
    ],
    clouds: [
      [0.18, 0.24, 0.42, 0.04],
      [0.63, 0.3, 0.36, 0.06],
      [0.88, 0.17, 0.24, 0.035],
    ],
    cities: [
      [0.025, 0.13, 0.25, "metropolis"],
      [0.13, 0.27, 0.37, "metropolis"],
      [0.27, 0.4, 0.21, "metropolis"],
      [0.4, 0.55, 0.32, "metropolis"],
      [0.55, 0.7, 0.24, "metropolis"],
      [0.7, 0.86, 0.42, "metropolis"],
      [0.86, 0.975, 0.28, "metropolis"],
    ],
  },
  WHITEOUT: {
    weather: {
      relief: 0.15,
      shade: 0x84a8c9,
      rim: 0xfffcf6,
      depth: 2.8,
      stretch: 2.8,
      opacity: 0.87,
    },
    dusk: 0xc2dce4,
    cloud: 0xe7f0ee,
    ridge: 0x77a0b5,
    foreground: 0x587f98,
    skyline: 0x416f89,
    ridgeStyle: "angular",
    snow: 0xf2fcff,
    far: [
      [0, 0.09],
      [0.055, 0.15],
      [0.105, 0.29],
      [0.135, 0.18],
      [0.175, 0.25],
      [0.22, 0.13],
      [0.265, 0.21],
      [0.31, 0.08],
      [0.37, 0.055],
      [0.44, 0.025],
      [0.55, 0.012],
      [0.63, 0.018],
      [0.68, 0.06],
      [0.735, 0.155],
      [0.79, 0.105],
      [0.84, 0.215],
      [0.89, 0.14],
      [0.945, 0.12],
      [1, 0.09],
    ],
    near: [
      [0, 0.035],
      [0.08, 0.08],
      [0.15, 0.035],
      [0.22, 0.06],
      [0.3, 0.02],
      [0.44, 0],
      [0.61, 0],
      [0.72, 0.035],
      [0.79, 0.02],
      [0.87, 0.08],
      [0.94, 0.03],
      [1, 0.035],
    ],
    clouds: [
      [0.97, 0.165, 0.56, 0.02],
      [0.12, 0.17, 0.39, 0.045],
      [0.43, 0.19, 0.26, 0.038],
      [0.77, 0.17, 0.43, 0.035],
    ],
    cities: [
      [0.33, 0.39, 0.042, "observatory"],
      [0.74, 0.78, 0.055, "observatory"],
    ],
  },
  MONSOON: {
    weather: {
      relief: 0.16,
      shade: 0x506485,
      rim: 0xfff5dc,
      depth: 3.25,
      stretch: 1.24,
      opacity: 0.97,
    },
    dusk: 0x9fc9e1,
    cloud: 0xd4e1e8,
    ridge: 0x568b8b,
    foreground: 0x28655c,
    skyline: 0x2e8060,
    far: [
      [0, 0.08],
      [0.06, 0.115],
      [0.13, 0.18],
      [0.19, 0.125],
      [0.235, 0.205],
      [0.29, 0.13],
      [0.35, 0.075],
      [0.43, 0.115],
      [0.5, 0.075],
      [0.58, 0.025],
      [0.67, 0.014],
      [0.74, 0.03],
      [0.81, 0.065],
      [0.89, 0.12],
      [0.95, 0.07],
      [1, 0.08],
    ],
    near: [
      [0, 0.035],
      [0.07, 0.06],
      [0.14, 0.09],
      [0.22, 0.055],
      [0.29, 0.07],
      [0.35, 0.035],
      [0.43, 0.065],
      [0.5, 0.025],
      [0.56, 0],
      [0.77, 0],
      [0.85, 0.035],
      [0.93, 0.02],
      [1, 0.035],
    ],
    clouds: [
      [0.09, 0.22, 0.32, 0.07],
      [0.37, 0.28, 0.47, 0.073],
      [0.41, 0.166, 0.18, 0.021],
      [0.76, 0.2, 0.28, 0.065],
    ],
    cities: [
      [0.02, 0.075, 0.055, "terraces"],
      [0.28, 0.33, 0.08, "terraces"],
      [0.455, 0.5, 0.06, "terraces"],
      [0.85, 0.9, 0.055, "terraces"],
    ],
  },
  CINDERLINE: {
    weather: {
      shade: 0x503f5a,
      rim: 0xff995d,
      depth: 6.7,
      stretch: 2.1,
      opacity: 0.92,
      underlit: true,
    },
    dusk: 0xc89189,
    cloud: 0xa57983,
    ridge: 0x71536d,
    foreground: 0x503a57,
    skyline: 0x65728b,
    ridgeStyle: "angular",
    far: [
      [0, 0.045],
      [0.07, 0.095],
      [0.12, 0.075],
      [0.17, 0.135],
      [0.23, 0.07],
      [0.31, 0.035],
      [0.38, 0.08],
      [0.44, 0.065],
      [0.51, 0.12],
      [0.56, 0.18],
      [0.605, 0.265],
      [0.64, 0.195],
      [0.67, 0.22],
      [0.72, 0.12],
      [0.79, 0.06],
      [0.87, 0.105],
      [0.93, 0.065],
      [1, 0.045],
    ],
    near: [
      [0, 0.02],
      [0.08, 0.055],
      [0.16, 0.035],
      [0.23, 0.075],
      [0.3, 0.025],
      [0.4, 0.02],
      [0.5, 0.07],
      [0.57, 0.09],
      [0.65, 0.075],
      [0.73, 0.04],
      [0.82, 0.025],
      [0.9, 0.045],
      [1, 0.02],
    ],
    clouds: [
      [0.098, 0.23, 0.53, 0.025],
      [0.18, 0.18, 0.31, 0.022],
      [0.465, 0.219, 0.39, 0.014],
      [0.84, 0.2, 0.39, 0.026],
    ],
    cities: [
      [0.25, 0.3, 0.047, "works"],
      [0.83, 0.865, 0.055, "works"],
    ],
    plume: {
      bearing: 0.605,
      width: 0.025,
      base: 0.245,
      top: 0.67,
      drift: 0.055,
      color: 0x716a73,
    },
  },
};
