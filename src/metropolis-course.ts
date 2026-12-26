import { MathUtils, Path } from "three";
import type { TrackConfig } from "./track.ts";

export const VESPER_STREET_DATUM = 12;

// X, Z and bend radius. The concourse runs east–west between the two rooftops.
const skyline = [
  [1120, 0, 285],
  [1100, 540, 146],
  [830, 656, 101],
  [1405, 1230, 420],
  [1330, 1830, 305],
  [-275, 1830, 163],
  [-570, 1020, 155],
  [-1170, 1815, 145],
  [-1355, 755, 170],
  [-325, 0, 165],
  [-1715, -165, 170],
  [-975, -1320, 162],
  [-605, 0, 170],
];

// Independent distance/elevation pairs carry the slope through the turns.
const roofs = [
  [0, 90],
  [550, 90],
  [1450, 205],
  [1870, 205],
  [2490, 325],
  [3860, 77],
  [4950, 48],
  [6000, 210],
  [7160, 167],
  [8250, 45],
  [9380, 196],
  [10700, 90],
];

function skylineRoute() {
  const path = new Path();
  path.moveTo(0, 0);
  skyline.forEach(([x, z, radius], i) => {
    const before = skyline.at(i - 1)!;
    const after = skyline[(i + 1) % skyline.length];
    const entry = Math.atan2(z - before[1], x - before[0]);
    const exit = Math.atan2(after[1] - z, after[0] - x);
    const turn = Math.atan2(Math.sin(exit - entry), Math.cos(exit - entry));
    const trim = radius * Math.tan(Math.abs(turn) / 2);
    const start = entry - (Math.sign(turn) * Math.PI) / 2;
    path.lineTo(x - trim * Math.cos(entry), z - trim * Math.sin(entry));
    path.absarc(
      x - trim * Math.cos(entry) - radius * Math.cos(start),
      z - trim * Math.sin(entry) - radius * Math.sin(start),
      radius,
      start,
      start + turn,
      turn < 0,
    );
  });
  path.lineTo(0, 0);
  const length = path.getLength();
  const steps = Math.ceil(length / 24);
  let next = 1;
  return Array.from({ length: steps }, (_, i) => {
    const distance = (length * i) / steps;
    while (next < roofs.length - 1 && distance > roofs[next][0]) next++;
    const [a, low] = roofs[next - 1];
    const [b, high] = roofs[next];
    const altitude = MathUtils.lerp(
      low,
      high,
      MathUtils.smoothstep(distance, a, b),
    );
    const p = path.getPoint(i / steps);
    return [p.x, altitude, p.y];
  });
}

export const METROPOLIS_COURSE: TrackConfig = {
  name: "VESPER CIRCUIT",
  subtitle: "08 / Vertical neon metropolis",
  biome: "metropolis",
  layoutId: "vesper-1-finish-end",
  curveType: "centripetal",
  color: 0xbba3ff,
  sky: 0x12172f,
  fog: 0x34304d,
  sea: 0x121d32,
  night: false,
  lighting: "night",
  width: 20,
  branchWidths: [18, 18],
  points: skylineRoute(),
  returnRoute: {
    start: 0.425,
    end: 0.625,
    radii: [162, 163, 167],
    knots: [
      [-571, 64, 1019],
      [-1160, 163, 1640],
      [-1359, 178, 760],
    ],
  },
  split: [0.285, 0.355],
  fork: {
    offsets: [-55, 82],
    rise: [0, 48],
    riseProfile: [0.18, 0.4, 0.6, 0.82],
  },
  banks: [
    [0.055, 0.285, 0.025],
    [0.355, 0.935, 0.025],
  ],
  jump: null,
  gapLength: null,
  ramp: null,
  tunnel: null,
  homeStraight: {
    approach: 0.935,
    departure: 0.104,
    runIn: 190,
    heading: 25,
    venueLength: 252,
  },
  sections: {
    finishStraight: [0.975, 1.025],
    runway: null,
    rooftopClimb: [0.055, 0.21],
    rooftopDescent: [0.21, 0.36],
    elevatedFork: [0.285, 0.355],
    marketClimb: [0.425, 0.575],
    towerCanyon: [0.58, 0.78],
    lowerCity: [0.78, 0.94],
  },
};
