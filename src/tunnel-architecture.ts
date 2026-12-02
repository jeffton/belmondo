import type * as THREE from "three";
import type { RoadSurfaceFrame } from "./road-cross-section.ts";
import { railPoint } from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import type { Track } from "./track.ts";

type TunnelFrame = RoadSurfaceFrame;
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
    wall: 0x7e5a3e,
    base: 0x1c4042,
    roof: 0x5c664e,
    pier: 0xc27c44,
    light: 0xa4fff2,
    inset: 0x203436,
    spacing: 30,
    shoulder: 32,
    chamfer: 3,
  },
  "SOLAR ARRAY": {
    wall: 0x8f7e6a,
    base: 0x45423d,
    roof: 0x595e5b,
    pier: 0xb8aa8e,
    light: 0xffe4ad,
    inset: 0x29333a,
    spacing: 36,
    shoulder: 11,
    chamfer: 4,
  },
  NOCTILUCENT: {
    wall: 0x425169,
    base: 0x212c3c,
    roof: 0x313f52,
    pier: 0x7a8999,
    light: 0xc6f6ff,
    inset: 0x19202e,
    spacing: 28,
    shoulder: 13,
    chamfer: 2,
  },
  MONSOON: {
    wall: 0x5d7671,
    base: 0x2d4244,
    roof: 0x3e5652,
    pier: 0x8fa394,
    light: 0xe6ffd2,
    inset: 0x21353a,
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
    quads.push({
      p: [
        crest(a),
        crest(b),
        point(b, xAt(b, layout), 4),
        point(a, xAt(a, layout), 4),
      ],
      color: palette.base,
      kind: "edge",
    });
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
