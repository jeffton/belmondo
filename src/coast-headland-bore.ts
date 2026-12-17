import * as THREE from "three";
import type { Track, TrackFrame } from "./track.ts";
import type { CircuitTextures, TerrainSurface } from "./environment.ts";
import { PalmFacets } from "./palm-facets.ts";
import { lightStrip } from "./light-sources.ts";

type Point = THREE.Vector3;
type Section = { f: TrackFrame; rim: Point[]; wall: Point[][] };
const sides = [-1, 1];

// Under the headland, the doubled spring line contains a continuous light well.
// The first seven metres outside either shoulder stay free through the full bend.
function wallSection(f: TrackFrame, side: number, rib: number) {
  const x = f.width + 11.6 - rib * 1.65;
  const arch = 42 - rib * 1.4;
  return [
    [x - 1.1, -6],
    [x - 1.1, 5],
    [x, 6],
    [x, 12],
    [x - 1, 13],
    [x - 1, 15],
    [x + 1.8, 16],
    [x + 1.8, 19.5],
    [x - 0.6, 20],
    [x - 0.6, 24.5],
    [x - 2, arch - 12],
    [f.width + 3, arch - 5],
    [12, arch - 1],
    [5.5, arch],
    [5.5, arch + 1.5],
    [0, arch + 1.5],
  ].map(([distance, y]) => point(f, side * distance, y));
}

function point(f: TrackFrame, x: number, y: number, z = 0) {
  const p = f.p.clone().addScaledVector(f.right, x);
  p.y += y;
  if (z) p.addScaledVector(f.tangent, z);
  return p;
}

function vault(
  a: Section,
  b: Section,
  parent: THREE.Object3D,
  parallel: PalmFacets,
  ceramic: PalmFacets,
  distance: number,
  next: number,
  rib: boolean,
  gate: boolean,
) {
  const waist = distance > 196 && distance < 379;
  const plaster = waist ? 0x316571 : 0x799e9f;
  const light = waist ? 0xe9a64c : 0xffcd86;
  const soffit = waist ? 0x324855 : 0x737f80;
  const colors = [
    [0x193138, 0x356365],
    [0x839585, 0xd3c79c],
    [0x4c7474, 0x193641],
    [0x253a43, 0x2b474e],
    [0xb36545, light],
    [light, light],
    [light, 0xffe6a3],
    [0xb86941, 0x824536],
    [0xdda865, plaster],
    [plaster, waist ? 0x38727b : 0x899999],
    [waist ? 0x427781 : 0xabb7aa, soffit],
    [soffit, waist ? 0x233440 : 0x4b6166],
    [waist ? 0xf68b52 : 0x476267, waist ? 0x9b4435 : 0x344c55],
    [0x253942, 0x162f3d],
    [0x2a545d, 0x3c6971],
  ];
  for (const [j, start] of a.wall.entries()) {
    const end = b.wall[j];
    if (!rib)
      lightStrip(
        parent,
        waist ? start[5] : start[5].clone().lerp(start[6], 0.5),
        waist ? end[5] : end[5].clone().lerp(end[6], 0.5),
        light,
        waist ? 43 : 47,
        waist ? 0.41 : 0.57,
        a.f.up,
      );
    for (let k = 0; k < colors.length; k++) {
      const tiles = !rib && (k === 2 || k === 10);
      let [low, high] = colors[k];
      if (waist && !rib && k >= 3 && k <= 8) {
        const pane = k === 6;
        low = pane ? 0x336271 : 0x194350;
        high = pane ? 0x112732 : 0x43737a;
        if (k === 4) {
          low = 0xc85937;
          high = light;
        }
      }
      if (rib && k > 0) {
        low = gate ? 0x9d694f : 0x2b4952;
        high = gate ? 0xdf9460 : 0x446366;
      }
      (tiles ? ceramic : parallel).quad(
        start[k],
        end[k],
        end[k + 1],
        start[k + 1],
        low,
        high,
        distance / 44,
        next / 44,
      );
    }
  }
}

// The waist houses two salt-air extraction fans. Each cowl faces slightly
// upstream, nestled between the main ribs and behind the shoulder clearance.
function extractor(f: TrackFrame, side: number, panels: PalmFacets) {
  const rim = (radius: number, depth: number) =>
    Array.from({ length: 16 }, (_, i) => {
      const angle = (Math.PI * i) / 8;
      const z = radius * Math.cos(angle);
      return point(
        f,
        side * (f.width + depth - z * 0.065),
        16.6 + Math.sin(angle) * radius,
        z,
      );
    });
  const shell = rim(9.4, 11.8);
  const lip = rim(8.7, 9.3);
  const throat = rim(7.5, 9.2);
  const well = rim(7, 10);
  const hub = rim(2, 9);
  const center = point(f, side * (f.width + 8.8), 16.6);
  for (let i = 0; i < 16; i++) {
    const j = (i + 1) % 16;
    panels.quad(shell[i], shell[j], lip[j], lip[i], 0x293f47, 0x984336);
    panels.quad(lip[i], lip[j], throat[j], throat[i], 0xf07843, 0xf5bd6b);
    panels.quad(throat[i], throat[j], well[j], well[i], 0x73352e, 0x243539);
    panels.quad(
      well[i],
      well[j],
      hub[(j + 2) % 16],
      hub[(i + 2) % 16],
      i % 2 ? 0x4e7777 : 0x142932,
      0x192c33,
    );
    panels.triangle(hub[i], hub[j], center, 0xcd6b42, 0xffc47b);
  }
}

function seaGate(
  f: TrackFrame,
  direction: number,
  panels: PalmFacets,
  terrain: TerrainSurface,
) {
  // Concentric cast returns project from the cut, with the innermost face
  // darkened by the depth of the cornice rather than a black portal decal.
  const contour = [
    [28, -7, 1, 0],
    [28, 23, 1, 0],
    [26, 30, 0.9, 0.42],
    [20, 36, 0.61, 0.8],
    [11, 40, 0.35, 0.93],
    [0, 41, 0, 1],
  ];
  const rings = [
    [2, -2, 0x354e53],
    [0, 6, 0x97795d],
    [0, 10, 0xffdc99],
    [2, 10, 0xf6c783],
    [2, 7, 0x354f55],
    [4, 7, 0x3d7478],
    [5, 12, 0xf4e4bc],
    [10, 12, 0xffe6bf],
    [11, 3, 0xba9275],
    [11, -1, 0x90674d],
  ];
  for (const side of sides) {
    const layers = rings.map(([radius, z]) =>
      contour.map(([x, y, nx, ny]) =>
        point(f, side * (x + radius * nx), y + radius * ny, z * direction),
      ),
    );
    for (let i = 1; i < layers.length; i++) {
      const a = layers[i - 1],
        b = layers[i];
      for (let j = 1; j < a.length; j++)
        panels.quad(
          a[j - 1],
          b[j - 1],
          b[j],
          a[j],
          rings[i - 1][2],
          rings[i][2],
        );
    }
    const p = (x: number, y: number, z: number) =>
      point(f, x * side, y, z * direction);
    const buttress = (
      x: number,
      z: number,
      height: number,
      width: number,
      depth: number,
    ) => {
      const plan = [
        [x, z],
        [x + width, z],
        [x + width, z - depth],
        [x, z - depth],
      ];
      const tier = (y: number, inset: number) =>
        plan.map(([xx, zz], i) =>
          p(
            xx + (i === 0 || i === 3 ? inset : -inset),
            y,
            zz + (i < 2 ? -inset : inset),
          ),
        );
      let lower = tier(0, 0);
      for (const foot of lower)
        foot.y = Math.min(f.p.y - 8, terrain.heightAt(foot.x, foot.z) - 2);
      for (const [y, inset, color, highlight] of [
        [height - 15, 2, 0x556b65, 0xe5cc9e],
        [height - 11, 2, 0x224b56, 0x538588],
        [height - 8, 1, 0x823f35, 0xf67752],
        [height, 1, 0xe2c197, 0xffebbe],
      ]) {
        const upper = tier(y, inset);
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          panels.quad(lower[i], lower[j], upper[j], upper[i], color, highlight);
        }
        lower = upper;
      }
      panels.quad(lower[0], lower[1], lower[2], lower[3], 0xc3ac85);
    };
    buttress(34, 21, side > 0 ? 53 : 43, 16, 31);
    buttress(49, 12, side > 0 ? 39 : 33, 22, 18);
  }
}

export function buildCoastHeadlandBore(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  terrain: TerrainSurface,
) {
  const [start, end] = track.config.sections.headlandBore!;
  const root = new THREE.Group();
  root.name = "coastal-fork-geography";
  parent.add(root);
  const rock = new PalmFacets("coast-bore-rock", textures.rock);
  const ceramic = new PalmFacets("coast-bore-lining", textures.concrete);
  const panels = new PalmFacets("coast-bore-shell");
  const groundingContacts: Point[] = [];
  function section(distance: number, rib: number): Section {
    const f = track.frame(start * track.length + distance, -1);
    const ridge =
      63 + 4 * Math.sin(distance / 26) + 2 * Math.sin(distance / 11);
    const foot = (side: number) => {
      const p = point(f, side * (f.width + 70), 0);
      p.y = terrain.heightAt(p.x, p.z) - 2;
      groundingContacts.push(p);
      return p;
    };
    const shoulder = (side: number) => {
      const p = point(f, side * (f.width + 40), 52);
      p.y = Math.max(p.y, terrain.heightAt(p.x, p.z) + 8);
      return p;
    };
    const wall = sides.map((side) => wallSection(f, side, rib));
    const rim = [
      wall[0][0],
      foot(-1),
      shoulder(-1),
      point(f, -12, ridge + 3),
      point(f, 31, ridge - 4),
      shoulder(1),
      foot(1),
      wall[1][0],
    ];
    return { f, rim, wall };
  }
  function cap({ f, rim, wall }: Section, direction: number) {
    const points = [
      ...rim,
      ...wall[1].slice(1),
      ...wall[0].slice(1, -1).reverse(),
    ];
    const contour = points.map((p) => {
      const d = p.clone().sub(f.p);
      return new THREE.Vector2(d.dot(f.right), d.y);
    });
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, []))
      rock.triangle(points[a], points[b], points[c], 0xb0a785);
    seaGate(f, direction, panels, terrain);
  }
  const length = (end - start) * track.length;
  const stations = [0, 36, 99, 172, 196, 254, 327, 379, 404, 492, 550, length];
  let prev = section(0, 0);
  cap(prev, -1);
  let s = 0;
  function extend(to: number, relief: number, rib = false, gate = false) {
    const next = section(to, relief);
    const a = prev.rim,
      b = next.rim;
    for (let j = 1; j < a.length; j++) {
      rock.quad(
        a[j - 1],
        b[j - 1],
        b[j],
        a[j],
        0xc6bc99,
        0xb7b894,
        s / 35,
        to / 35,
      );
    }
    vault(prev, next, root, panels, ceramic, s, to, rib, gate);
    s = to;
    prev = next;
  }
  for (const end of stations.slice(1)) {
    const gate = end === 196 || end === 379;
    const run = end === length ? end : end - 4;
    const from = s;
    const n = Math.ceil((run - from) / 7.25);
    for (let i = 1; i <= n; i++) extend(from + ((run - from) * i) / n, 0);
    if (end === length) break;
    extend(end - 1.6, 1, true);
    extend(end + 1.6, 1, true, gate);
    extend(end + 4, 0, true);
  }
  cap(prev, 1);
  extractor(track.frame(start * track.length + 234, -1), -1, panels);
  extractor(track.frame(start * track.length + 304, -1), 1, panels);
  for (const skin of [rock, ceramic, panels]) skin.finish(root);
  root.userData.range = [start, end];
  root.userData.branch = -1;
  root.userData.groundingContacts = groundingContacts;
  return root;
}
