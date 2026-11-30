import type * as THREE from "three";
import { roadFrame, roadSurfaceEdge } from "./road-cross-section.ts";
import { railPoint } from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import type { Track } from "./track.ts";

type TunnelFrame = ReturnType<typeof roadFrame>;
interface TunnelQuad {
  p: THREE.Vector3[];
  color: THREE.ColorRepresentation;
  kind: "concrete" | "edge" | "light" | "tunnel";
  uv?: number[][];
}
// Relief sits behind the original wall or above the original 16m ceiling.
// Racing geometry, tunnel classification and the audio enclosure stay in Track.
const PALETTES: Record<
  string,
  {
    wall: number;
    base: number;
    roof: number;
    pier: number;
    light: number;
    inset: number;
    spacing: number;
    shoulder: number;
    chamfer: number;
  }
> = {
  FAULTLINE: {
    wall: 0xb07c54,
    base: 0x285d5e,
    roof: 0x8e9a73,
    pier: 0xda8b4e,
    light: 0x8de2d5,
    inset: 0x304b4c,
    spacing: 30,
    shoulder: 32,
    chamfer: 3,
  },
  "SOLAR ARRAY": {
    wall: 0xc5b39b,
    base: 0x696660,
    roof: 0x858b87,
    pier: 0xd1c6ac,
    light: 0xffd9a0,
    inset: 0x414e55,
    spacing: 36,
    shoulder: 11,
    chamfer: 4,
  },
  NOCTILUCENT: {
    wall: 0x687b94,
    base: 0x354559,
    roof: 0x52647b,
    pier: 0x9aa8b6,
    light: 0xb5e4ed,
    inset: 0x293344,
    spacing: 28,
    shoulder: 13,
    chamfer: 2,
  },
  MONSOON: {
    wall: 0x8faaa3,
    base: 0x476364,
    roof: 0x64837e,
    pier: 0xb1bfb0,
    light: 0xd9eec0,
    inset: 0x334e53,
    spacing: 24,
    shoulder: 10,
    chamfer: 6,
  },
};

const RECESS = 0.85;
const ceilingHeight = (track: Track) =>
  track.config.name === "FAULTLINE" ? 40 : 16;

export function tunnelReach(track: Track) {
  return Math.hypot(
    ceilingHeight(track) + RECESS,
    PALETTES[track.config.name].chamfer + RECESS,
  );
}

/** Solid plinths, recessed wall bays and a load-bearing chamfered vault. */
export function tunnelSegment(a: TunnelFrame, b: TunnelFrame, track: Track) {
  const palette = PALETTES[track.config.name];
  const quads: TunnelQuad[] = [];
  const s = a.u * track.length;
  const { spacing, shoulder, chamfer } = palette;
  const ceiling = ceilingHeight(track);
  const rib =
    Math.floor(s / spacing) !== Math.floor((b.u * track.length) / spacing);
  const recess = rib ? 0 : RECESS;
  const point = (f: TunnelFrame, x: number, y: number) =>
    f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, y);
  const xAt = (f: TunnelFrame, x: number) =>
    Math.sign(x) * (f.width + Math.abs(x));
  const panel = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: THREE.ColorRepresentation,
    kind: TunnelQuad["kind"] = "concrete",
  ) => {
    quads.push({
      p: [
        point(a, xAt(a, x0), y0),
        point(b, xAt(b, x0), y0),
        point(b, xAt(b, x1), y1),
        point(a, xAt(a, x1), y1),
      ],
      color,
      kind,
      uv: [
        [s / 24, y0 / 8],
        [(b.u * track.length) / 24, y0 / 8],
        [(b.u * track.length) / 24, y1 / 8],
        [s / 24, y1 / 8],
      ],
    });
  };
  for (const side of [-1, 1]) {
    const layout = side * RAIL_PROFILE.topOutset;
    const wall = layout + side * (recess + 0.001);
    const crest = (f: TunnelFrame) =>
      railPoint(f, side < 0 ? f.clipMin : f.clipMax, side, RAIL_PROFILE.height);
    const bottomA = roadSurfaceEdge(a, side),
      bottomB = roadSurfaceEdge(b, side);
    const capA = crest(a),
      capB = crest(b);
    quads.push(
      {
        p: [bottomA, bottomB, capB, capA],
        color: palette.base,
        kind: "edge",
        uv: [
          [s / 24, 0],
          [(b.u * track.length) / 24, 0],
          [(b.u * track.length) / 24, 0.3],
          [s / 24, 0.3],
        ],
      },
      {
        p: [
          capA,
          capB,
          point(b, xAt(b, layout), 4),
          point(a, xAt(a, layout), 4),
        ],
        color: palette.base,
        kind: "edge",
      },
    );
    panel(layout, 4, wall, 4.35, palette.pier, "edge");
    if (rib) {
      panel(wall, 4.35, wall, 6.3, palette.pier);
      panel(wall, 6.3, wall, 6.8, palette.inset, "edge");
      panel(wall, 6.8, wall, 7.6, palette.light, "light");
      panel(wall, 7.6, wall, 8, palette.inset, "edge");
      panel(wall, 8, wall, shoulder, palette.pier);
    } else {
      panel(wall, 4.35, wall, 8.6, palette.wall);
      panel(wall, 8.6, wall, 9.5, palette.inset, "edge");
      if (track.config.name === "FAULTLINE") {
        // Broad exposed mineral seams remain legible through the bore's curves.
        panel(wall, 9.5, wall, 17, palette.wall);
        panel(wall, 17, wall, 21, 0x4d8a83);
        panel(wall, 21, wall, 24, 0xc7b77c);
        panel(wall, 24, wall, shoulder, palette.wall);
      } else panel(wall, 9.5, wall, shoulder, palette.wall);
    }
    panel(
      wall,
      shoulder,
      side * (chamfer + recess),
      ceiling + recess,
      palette.roof,
      "tunnel",
    );
    if (rib) {
      // Close the returns to the adjacent recessed lining at both bay ends.
      for (const f of [a, b]) {
        const profile = [
          [RAIL_PROFILE.topOutset + 0.001, 4.35],
          [RAIL_PROFILE.topOutset + 0.001, shoulder],
          [chamfer, ceiling],
        ];
        for (let j = 0; j < profile.length - 1; j++) {
          const [x, y] = profile[j],
            [nx, ny] = profile[j + 1];
          quads.push({
            p: [
              point(f, side * (f.width + x), y),
              point(f, side * (f.width + nx), ny),
              point(
                f,
                side * (f.width + nx + 0.85),
                ny + (ny === ceiling ? 0.85 : 0),
              ),
              point(f, side * (f.width + x + 0.85), y),
            ],
            color: palette.base,
            kind: "edge",
          });
        }
      }
    }
  }
  quads.push({
    p: [
      point(a, -a.width - chamfer - recess, ceiling + recess),
      point(b, -b.width - chamfer - recess, ceiling + recess),
      point(b, b.width + chamfer + recess, ceiling + recess),
      point(a, a.width + chamfer + recess, ceiling + recess),
    ],
    color: palette.roof,
    kind: "tunnel",
    uv: [
      [0, s / 24],
      [0, (b.u * track.length) / 24],
      [2, (b.u * track.length) / 24],
      [2, s / 24],
    ],
  });
  if (rib)
    for (const f of [a, b])
      quads.push({
        p: [
          point(f, -f.width - chamfer, ceiling),
          point(f, f.width + chamfer, ceiling),
          point(f, f.width + chamfer + 0.85, ceiling + 0.85),
          point(f, -f.width - chamfer - 0.85, ceiling + 0.85),
        ],
        color: palette.base,
        kind: "edge",
      });
  return quads;
}
