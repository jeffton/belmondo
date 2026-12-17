import type * as THREE from "three";
import type { RoadSurfaceFrame } from "./road-cross-section.ts";
import { railPoint } from "./rail-geometry.ts";
import { RAIL_PROFILE } from "./rail-profile.ts";
import type { Track } from "./track.ts";
import { tunnelSegment as innerShell } from "./simulation-tunnel-architecture.ts";
import {
  freightUnderpass,
  haulGallery,
  pressureConduit,
  transmissionBore,
  type Finish,
  type Fold,
  type Section,
} from "./tunnel-profiles.ts";

type TunnelFrame = RoadSurfaceFrame;
export type TunnelLight = [
  a: THREE.Vector3,
  b: THREE.Vector3,
  color: number,
  radius: number,
  strength: number,
];

interface TunnelQuad {
  p: THREE.Vector3[];
  color: number;
  tunnelTints: number[];
  kind: Finish | "glass";
  uv: number[][];
  light?: TunnelLight;
}

interface Bore {
  section: Section;
  jamb: number;
  cap: number;
  reveal: number;
  trim: number;
}

const bores: Record<string, Bore> = {
  MONSOON: {
    section: pressureConduit,
    jamb: 8.6,
    cap: 23,
    reveal: 0x174342,
    trim: 0xc4994f,
  },
  "SOLAR ARRAY": {
    section: transmissionBore,
    jamb: 4.2,
    cap: 22.8,
    reveal: 0x482832,
    trim: 0xe59a51,
  },
  FAULTLINE: {
    section: haulGallery,
    jamb: 5.2,
    cap: 44,
    reveal: 0x174b4f,
    trim: 0xe5823e,
  },
  NOCTILUCENT: {
    section: freightUnderpass,
    jamb: 4,
    cap: 22.4,
    reveal: 0x203452,
    trim: 0xa6405b,
  },
};

const stratumDip = (s: number) => s / 460 + 0.14 * Math.sin(s / 52);

function point(f: TunnelFrame, x: number, y: number) {
  return f.p.clone().addScaledVector(f.right, x).addScaledVector(f.up, y);
}

function trace(f: TunnelFrame, side: number, section: Fold[]) {
  const p = [
    railPoint(f, side < 0 ? f.clipMin : f.clipMax, side, RAIL_PROFILE.height),
  ];
  for (const [x, y] of section) p.push(point(f, side * x, y));
  return p;
}

function face(
  p: THREE.Vector3[],
  kind: TunnelQuad["kind"],
  tints: number[],
  start: number,
  end: number,
  v: number,
  top: number,
): TunnelQuad {
  return {
    p,
    kind,
    color: tints[0],
    tunnelTints: tints,
    uv: [
      [start, v],
      [end, v],
      [end, top],
      [start, top],
    ],
  };
}

// Turn the exposed cut edge out to the rock opening or external headframe.
// Meet it with two distinct faces: a shadowed reveal and the casting's lip.
function portal(
  quads: TunnelQuad[],
  f: TunnelFrame,
  side: number,
  bore: Bore,
  section: Fold[],
  inner: THREE.Vector3[],
  direction: number,
) {
  const jamb = f.width + bore.jamb;
  const outer = [point(f, side * jamb, RAIL_PROFILE.height)];
  const spring = section.findIndex(
    ([, y]) => y >= (bore.section === haulGallery ? 40 : 16),
  );
  for (const [i, [offset, y]] of section.entries()) {
    const rise = i > spring ? 1 - offset / section[spring][0] : 0;
    const x = jamb * (1 - rise);
    const height =
      i < spring
        ? y
        : bore.cap - (bore.section === pressureConduit ? 3 * (1 - rise) : 0);
    outer.push(point(f, side * x, height));
  }
  const lip = inner.map((p, i) =>
    p
      .clone()
      .lerp(outer[i], 0.28)
      .addScaledVector(f.tangent, direction * 1.4),
  );
  for (let i = 0; i < section.length; i++) {
    const j = i + 1;
    const accent = i === spring || i === section.length - 1;
    const front = accent ? 0xf1d18d : bore.trim;
    quads.push(
      face(
        [inner[i], inner[j], lip[j], lip[i]],
        "edge",
        [0x171f26, 0x171f26, bore.reveal, bore.reveal],
        0,
        0.5,
        0,
        0.5,
      ),
      face(
        [lip[i], lip[j], outer[j], outer[i]],
        accent ? "light" : "concrete",
        [bore.trim, front, front, bore.trim],
        0,
        0.5,
        0,
        0.25,
      ),
    );
  }
}

// Metal fittings wrap the actual folds: both cheeks land on vertices of the
// lining and the exposed soffit follows the bank between those two stations.
function fitting(section: Section, side: number, s: number, t: number) {
  const crosses = (sites: number[]) => sites.some((m) => s <= m && m < t);
  if (section === pressureConduit && crosses([79, 266, 306, 582])) {
    return {
      floor: 4,
      ceiling: Infinity,
      returnColor: 0x927341,
      web: 0x405e56,
      head: 0xb69b58,
      depth: 0.38,
    };
  }
  if (
    section === transmissionBore &&
    crosses([72, 81, 192, 318, 375, 438, 451, 523, 685, 753, 812, 826, 916])
  ) {
    return {
      floor: 16.1,
      ceiling: Infinity,
      returnColor: 0xb77540,
      web: 0x373245,
      head: 0xd79c65,
      depth: 0.16,
    };
  }
  if (
    section === haulGallery &&
    crosses(side < 0 ? [109, 129, 347] : [157, 356, 521, 542])
  ) {
    return {
      floor: 4,
      ceiling: 40,
      returnColor: 0xb56636,
      web: 0x603824,
      head: 0x45736a,
      depth: 0.18,
    };
  }
}

function wrapFitting(
  quads: TunnelQuad[],
  a: TunnelFrame,
  b: TunnelFrame,
  side: number,
  from: Fold[],
  to: Fold[],
  fit: NonNullable<ReturnType<typeof fitting>>,
  left: THREE.Vector3[],
  right: THREE.Vector3[],
) {
  const { floor, ceiling, web, head, returnColor, depth } = fit;
  const first = from.findIndex(([, y]) => y >= floor);
  let last = from.length - 1;
  while (from[last][1] > ceiling) last--;
  const inset = (f: TunnelFrame, [x, y]: Fold) => {
    if (ceiling === 40) {
      const knee = y > 9.5 && y < 32 ? 0.25 : 0;
      return point(f, side * (f.width + 1 + depth + knee), y);
    }
    if (y <= 16) {
      const haunch = Math.max(0, y - 10);
      return point(f, side * (f.width + 1 + depth + haunch), y);
    }
    return point(f, side * x, 17 + (y - 17) * depth);
  };
  const trim = (
    p: THREE.Vector3[],
    color: number,
    edge: number,
    kind: Finish,
  ) => quads.push(face(p, kind, [color, color, edge, edge], 0, 0.5, 0, 0.25));
  let p = inset(a, from[first]);
  let q = inset(b, to[first]);
  trim([left[first + 1], right[first + 1], q, p], returnColor, web, "edge");
  for (let i = first + 1; i <= last; i++) {
    const nextP = inset(a, from[i]);
    const nextQ = inset(b, to[i]);
    const front = i === last || from[i][1] === 9.5 ? head : returnColor;
    trim([left[i], left[i + 1], nextP, p], front, web, "light");
    trim([right[i], right[i + 1], nextQ, q], web, front, "edge");
    trim(
      [p, q, nextQ, nextP],
      web,
      front,
      from[i][1] > 16 && ceiling === Infinity ? "light" : "concrete",
    );
    p = nextP;
    q = nextQ;
  }
  if (last < from.length - 1)
    trim([p, q, right[last + 1], left[last + 1]], head, returnColor, "edge");
}

function glazedLiner(a: TunnelFrame, b: TunnelFrame, track: Track, bore: Bore) {
  const shell = innerShell(a, b, track);
  const quads: TunnelQuad[] = [];
  const s = (a.u * track.length) / 43;
  const t = (b.u * track.length) / 43;
  const rim = bore.trim;
  const pane = (p: THREE.Vector3[]) =>
    quads.push(face(p, "glass", [rim, rim, 0xe9ffff, 0xe9ffff], s, t, 0, 1));
  // Use the physical vault for the glazing and its closed returns; the
  // coloured galleries sit behind it, not in place of its inner surface.
  for (const panel of shell) {
    if (!panel.uv) {
      quads.push(
        face(panel.p, "edge", [bore.reveal, bore.reveal, rim, rim], 0, 1, 0, 1),
      );
    } else if (panel.kind === "tunnel") pane(panel.p);
  }
  const cheeks = shell.filter((panel) => panel.kind === "tunnel");
  const sills = shell.filter(
    ({ kind, p }) =>
      kind === "edge" && Math.abs(p[0].clone().sub(a.p).dot(a.up) - 4) < 1e-6,
  );
  for (const [i, sill] of sills.entries()) {
    const [topA, topB] = cheeks[i].p;
    const [, , baseB, baseA] = sill.p;
    pane([baseA, baseB, topB, topA]);
    quads.push(
      face(sill.p, "edge", [bore.reveal, bore.reveal, rim, rim], s, t, 0, 1),
    );
  }
  return quads;
}

export function tunnelSegment(a: TunnelFrame, b: TunnelFrame, track: Track) {
  const bore = bores[track.config.name];
  const [start, end] = track.config.tunnel!;
  const s = (a.u - start) * track.length;
  const t = (b.u - start) * track.length;
  const mid = (s + t) / 2;
  const quads = glazedLiner(a, b, track, bore);
  for (const side of [-1, 1]) {
    const from = bore.section(a.width, side, s, mid);
    const to = bore.section(b.width, side, t, mid);
    const left = trace(a, side, from);
    const right = trace(b, side, to);
    let v = 0,
      nextV = 0;
    for (let i = 0; i < from.length; i++) {
      const j = i + 1;
      const [, , low, high, finish = "concrete", spill] = from[i];
      const top = v + left[i].distanceTo(left[j]) / 26;
      const nextTop = nextV + right[i].distanceTo(right[j]) / 26;
      const rock = finish === "tunnel" && bore.section === haulGallery;
      const repeat = rock ? 68 : 35;
      const dip = rock ? stratumDip(s) : 0;
      const nextDip = rock ? stratumDip(t) : 0;
      const panel = face(
        [left[i], right[i], right[j], left[j]],
        finish,
        [low, to[i][2], to[i][3], high],
        s / repeat,
        t / repeat,
        v + dip,
        top + dip,
      );
      panel.uv[1][1] = nextV + nextDip;
      panel.uv[2][1] = nextTop + nextDip;
      if (spill)
        panel.light = [
          left[i].clone().lerp(left[j], 0.5),
          right[i].clone().lerp(right[j], 0.5),
          high,
          ...spill,
        ];
      quads.push(panel);
      v = top;
      nextV = nextTop;
    }
    const fit = fitting(bore.section, side, s, t);
    if (fit) wrapFitting(quads, a, b, side, from, to, fit, left, right);
    if (Math.abs(a.u - start) < 1e-10)
      portal(quads, a, side, bore, from, left, -1);
    if (Math.abs(b.u - end) < 1e-10) portal(quads, b, side, bore, to, right, 1);
  }
  return quads;
}
