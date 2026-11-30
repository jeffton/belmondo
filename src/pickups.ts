import type { Vector3, Vector3Like } from "three";
import { isCoastLayout, type Track } from "./track.ts";

// Deliberate racing-line choices, not random spawns. Lateral metres are relative
// to the authored route; each fork offers a different reward and approach line.
type PickupRecord = [number, number, number, "weapon" | "boost", string];
export interface PickupShape {
  s: number;
  branch: number;
  lateral: number;
  width: number;
  length: number;
  type: "weapon" | "boost";
}
export interface TrackPickup extends PickupShape {
  id: string;
  u: number;
  purpose: string;
  outline: Vector3[];
  center: Vector3;
  up: Vector3;
}
// Keep Coast pickup IDs stable across the display-name change.
const COAST_PICKUP_KEY = "KAISEKI COAST";

const layouts: Record<string, PickupRecord[]> = {
  "VESPER CIRCUIT": [
    [
      0.06,
      0,
      2,
      "weapon",
      "Accessible boulevard armament before the rooftop climb",
    ],
    [
      0.155,
      0,
      8,
      "weapon",
      "Outside setup through the linked upper city corners",
    ],
    [
      0.285,
      0,
      -7,
      "weapon",
      "Descent approach: choose armament or the tighter entry",
    ],
    [
      0.315,
      -1,
      -6,
      "weapon",
      "Short lower gallery trades raw speed for armament",
    ],
    [
      0.335,
      1,
      6,
      "boost",
      "Long roof route exit reward after the elevated crest",
    ],
    [
      0.45,
      0,
      7,
      "boost",
      "Release after the merge before the market braking zone",
    ],
    [0.59, 0, -8, "weapon", "Market exit outside line; not the chicane apex"],
    [
      0.77,
      0,
      7,
      "weapon",
      "Canyon setup armament before the lower-city reversal",
    ],
    [
      0.94,
      0,
      -2,
      "boost",
      "Boulevard acceleration after the final technical corner",
    ],
  ],
  [COAST_PICKUP_KEY]: [
    [
      0.065,
      0,
      -9,
      "boost",
      "Inside-edge acceleration through the opening left",
    ],
    [0.21, 0, 6, "weapon", "Safer outside line before the fork"],
    [
      0.35,
      -1,
      -7,
      "weapon",
      "Cliff-gallery armament; route choice is the driving line",
    ],
    [0.37, 1, 6, "weapon", "High-route outside armament line"],
    [0.52, 0, -2, "weapon", "Accessible armament on the reverse bend"],
    [0.58, 0, 9, "boost", "Outside entry: extra speed before the next left"],
    [0.79, 0, 5, "weapon", "Runway pickup with time to settle before launch"],
    [0.91, 0, -2, "boost", "Accessible landing-straight run toward the finish"],
  ],
  "SOLAR ARRAY": [
    [0.065, 0, -2, "weapon", "Accessible opening armament line"],
    [0.15, 0, -2, "boost", "Accessible desert corner acceleration"],
    [0.21, 0, 7, "weapon", "Safer outside setup before the fork"],
    [0.34, -1, -6, "weapon", "Low-route reverse-bend armament"],
    [
      0.37,
      1,
      8,
      "boost",
      "High-route outside entry before the tightening left",
    ],
    [
      0.52,
      0,
      10,
      "boost",
      "Outside right-hand kink acceleration on the natural AI racing line",
    ],
    [0.75, 0, -7, "weapon", "Post-landing inside recovery line"],
    [0.91, 0, 5, "weapon", "Outside armament before the final sector"],
    [
      0.968,
      0,
      6,
      "boost",
      "Final transmission-corner exit: hold the inside release onto the straight",
    ],
  ],
  WHITEOUT: [
    [
      0.065,
      0,
      -2,
      "weapon",
      "Accessible armament leaving the observatory plateau",
    ],
    [
      0.17,
      0,
      6,
      "boost",
      "Outer glacier approach with room to settle before the basin",
    ],
    [
      0.25,
      0,
      8,
      "weapon",
      "Outside preparation line before the descending spiral",
    ],
    [
      0.515,
      0,
      -2,
      "boost",
      "Accessible basin exit acceleration into the return valley",
    ],
    [0.63, 0, -8, "weapon", "Inside valley armament before the fork decision"],
    [
      0.84,
      -1,
      -2,
      "weapon",
      "Snow-bridge descent armament; both glacial routes carry the same reward",
    ],
    [0.805, 1, 7, "weapon", "Sheltered blue-ice cut armament line"],
    [0.905, 0, 2, "weapon", "Accessible armament after the uphill merge"],
    [
      0.935,
      0,
      -7,
      "boost",
      "Outer plateau run-in acceleration toward the finish",
    ],
  ],
  MONSOON: [
    [
      0.07,
      0,
      2,
      "weapon",
      "Accessible city approach armament before the long descent",
    ],
    [
      0.205,
      0,
      -6,
      "boost",
      "Spillway descent exit: inside release after the grade levels into the lock",
    ],
    [
      0.26,
      0,
      6,
      "weapon",
      "Outside descent line with time to prepare for the lock",
    ],
    [
      0.43,
      0,
      -2,
      "weapon",
      "Accessible armament inside the curving dry chamber",
    ],
    [
      0.585,
      0,
      -7,
      "boost",
      "Optional release-lane acceleration before the technical braking zone",
    ],
    [
      0.6,
      0,
      2,
      "weapon",
      "Outlet setup armament before the opposite banked bends",
    ],
    [0.825, -1, -7, "weapon", "Short climbing service-line armament"],
    [
      0.82,
      1,
      7,
      "boost",
      "Exposed reservoir ascent acceleration trades distance for speed",
    ],
    [0.95, 0, -2, "boost", "Clean merge exit acceleration toward the finish"],
  ],
  CINDERLINE: [
    [0.065, 0, 2, "weapon", "Accessible geothermal approach armament"],
    [0.145, 0, -8, "weapon", "Inside setup before the compound valley bends"],
    [
      0.4,
      0,
      2,
      "boost",
      "Compression-valley exit acceleration, not a blind crest pad",
    ],
    [
      0.465,
      0,
      -6,
      "boost",
      "Caldera exit: finish the banked arc before accelerating onto the runway",
    ],
    [
      0.49,
      0,
      8,
      "weapon",
      "Outer runway line with time to align for the ballistic gap",
    ],
    [
      0.7,
      0,
      -2,
      "weapon",
      "Accessible armament after the downhill landing and release",
    ],
    [0.79, -1, -7, "weapon", "Inner geothermal return-fork armament"],
    [
      0.83,
      1,
      7,
      "weapon",
      "Wide upper rim armament; both return routes carry the same reward",
    ],
    [
      0.965,
      0,
      -7,
      "boost",
      "Plateau acceleration after the vertical fork merges",
    ],
  ],
  FAULTLINE: [
    [0.075, 0, 0, "weapon", "Accessible upper-rim approach armament"],
    [0.16, 0, -8, "boost", "High-rim exit before the independent routes"],
    [0.28, -1, -6, "weapon", "Deep bore outside armament line"],
    [0.28, 1, 6, "weapon", "Open bench outside armament line"],
    [
      0.325,
      -1,
      -2,
      "weapon",
      "Bore climb armament before the shared launch setup",
    ],
    [
      0.325,
      1,
      2,
      "weapon",
      "Bench descent armament before the shared launch setup",
    ],
    [0.55, 0, 5, "weapon", "Outer setup line after the clear receiving apron"],
    [0.655, 0, -6, "weapon", "Lower extraction shelf after the flight runout"],
    [
      0.835,
      0,
      -5,
      "boost",
      "Reclaimed straight release after the final tight climbing corner",
    ],
    [0.81, 0, 8, "weapon", "Reclamation climb outside armament line"],
    [
      0.925,
      0,
      0,
      "boost",
      "Accessible final shelf release toward the home straight",
    ],
  ],
  NOCTILUCENT: [
    [0.065, 0, 7, "weapon", "Safer outside line through the opening left"],
    [0.15, 0, 2, "boost", "Accessible right-kink exit before the next left"],
    [0.21, 0, -8, "weapon", "Inside armament before the fork"],
    [0.34, -1, 6, "weapon", "Low-route outside cargo-lane reward"],
    [0.37, 1, -9, "boost", "High-route inside edge in the tightest bend"],
    [0.52, 0, 6, "weapon", "Right-kink armament after the merge"],
    [
      0.62,
      0,
      -9,
      "boost",
      "Landing-runout acceleration toward the upper bridge",
    ],
    [
      0.79,
      0,
      -6,
      "boost",
      "Upper-bridge exit: hold the left release before the descent setup",
    ],
    [
      0.91,
      0,
      -2,
      "weapon",
      "Accessible landing-straight armament before the finish",
    ],
  ],
};

export function getTrackPickups(track: Track): TrackPickup[] {
  const key = isCoastLayout(track.config.layoutId)
    ? COAST_PICKUP_KEY
    : track.config.name;
  return Object.entries(layouts)
    .filter(([name]) => name === key)
    .flatMap(([name, records]) =>
      records.map(([u, branch, lateral, type, purpose], index) => {
        const pad = {
          id: `${name}:${index}`,
          u,
          s: u * track.length,
          branch,
          lateral,
          type,
          width: 8,
          length: type === "boost" ? 22 : 8,
          purpose,
        } as TrackPickup;
        pad.outline = pickupOutline(pad).map(([x, z]) =>
          pickupPoint(track, pad, x, z),
        );
        pad.center = pickupPoint(track, pad, 0, 0);
        pad.up = track.frame(pad.s, pad.branch).up;
        return pad;
      }),
    );
}

export function pickupPoint(
  track: Track,
  pad: Pick<PickupShape, "s" | "branch" | "lateral">,
  x: number,
  z: number,
  height = 0,
) {
  const frame = track.frame(pad.s + z, pad.branch);
  return frame.p
    .clone()
    .addScaledVector(frame.right, pad.lateral + x)
    .addScaledVector(frame.up, height);
}

// Both the visible silhouette and pickup contact use this exact chamfered polygon.
export function pickupOutline(
  pad: Pick<PickupShape, "width" | "length" | "type">,
): [number, number][] {
  const x = pad.width / 2,
    z = pad.length / 2;
  const cut = pad.type === "boost" ? 0.65 : 2;
  return [
    [-x + cut, -z],
    [x - cut, -z],
    [x, -z + cut],
    [x, z - cut],
    [x - cut, z],
    [-x + cut, z],
    [-x, z - cut],
    [-x, -z + cut],
  ];
}

export const pickupPaintHeight = { insert: 0.14, guide: 0.075 };

export function boostGuidePolygons(width: number): [number, number][][] {
  return [-1, 1].flatMap((side) => {
    const x = side * (width / 2 + 0.8);
    return [
      [
        [x - 0.18, -32],
        [x + 0.18, -32],
        [x + 0.18, -14],
        [x - 0.18, -14],
      ],
      [
        [x - 0.35, -15],
        [x + 0.35, -15],
        [x + 0.35, -12],
        [x - 0.35, -12],
      ],
    ];
  });
}

// Continuous centre-path contact: a fast ship cannot tunnel through a short
// socket, and merely crossing the same longitudinal station awards nothing.
export function crossesPickup(
  track: Track,
  pad: TrackPickup,
  previous: Vector3Like,
  current: Vector3Like,
  branch: number,
) {
  if (branch !== pad.branch) return false;
  const polygon = pad.outline;
  const dx = current.x - previous.x,
    dz = current.z - previous.z;
  let enter = 0,
    leave = 1;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length];
    const ex = b.x - a.x,
      ez = b.z - a.z;
    const distance = ex * (previous.z - a.z) - ez * (previous.x - a.x);
    const rate = ex * dz - ez * dx;
    if (rate === 0) {
      if (distance < 0) return false;
    } else if (rate > 0) enter = Math.max(enter, -distance / rate);
    else leave = Math.min(leave, -distance / rate);
    if (enter > leave) return false;
  }
  const height =
    (previous.x + dx * enter - pad.center.x) * pad.up.x +
    (previous.y + (current.y - previous.y) * enter - pad.center.y) * pad.up.y +
    (previous.z + dz * enter - pad.center.z) * pad.up.z -
    2.2;
  // Same vertical road-contact window used by Race, not a column through bridges.
  return height > -3 && height < 1.2;
}
