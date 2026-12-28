import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import {
  scenicBatch,
  scenicSite,
  siteFrame,
  type SitePoint,
} from "./scenic-site.ts";

type Site = ReturnType<typeof scenicSite>;
const orange = 0xff7436,
  navy = 0x15344f,
  ceramic = 0xebfaf7,
  steel = 0x557c95;

// Cross sections run from the blue fracture at the toe to the long, snowed-in
// lee of the ridge. Peaks are surveyed above track datum, not the valley floor.
function ice(site: Site, depth: number, crest: SitePoint[], rake: number) {
  const edge = crest.map(([x, h, z], i) => {
    const y = site.deckY + h;
    const foot = Math.min(site.ground(x, z), site.deckY);
    const rear = x + depth;
    const drift = Math.min(24, (y - foot) * 0.19);
    const fold = depth * (i % 3 === 1 ? 0.21 : 0.09);
    return [
      [x, Math.min(foot, y) - 56, z],
      [x + fold, y - (y - foot) * 0.57, z + rake * 0.25],
      [x + fold * 0.73, y - (y - foot) * 0.48, z + rake * 0.39],
      [x + fold * 0.65, y - (y - foot) * 0.46, z + rake * 0.41],
      [x + fold * 0.75, y - drift * 1.35, z + rake * 0.78],
      [x + fold, y - drift, z + rake],
      [x + depth * 0.36, y, z + rake],
      [rear, y - (y - foot) * 0.55, z],
      [rear, Math.min(site.ground(rear, z), y) - 62, z],
    ] as SitePoint[];
  });
  const facets = [
    0x478fb8,
    0x236e94,
    0x99f4ff,
    0x62d3f0,
    0xc9faff,
    ceramic,
    0xd7e9f4,
    0x84a8c0,
  ];
  const shadow = [
    0x21486d, 0x123a5e, 0x50c5e1, 0x308dbc, 0x78d6eb, 0xc0e5f1, 0x9bcbdb,
    0x456f8b,
  ];
  for (let i = 1; i < edge.length; i++) {
    const a = edge[i - 1],
      b = edge[i];
    for (let j = 0; j < facets.length; j++) {
      const color = j < 5 && b[1][1] < a[1][1] ? shadow[j] : facets[j];
      site.face(color, a[j], b[j], b[j + 1]);
      site.face(j === 3 ? shadow[j] : color, a[j], b[j + 1], a[j + 1]);
    }
  }
  for (const a of [edge[0], edge[edge.length - 1]])
    for (let j = 1; j < a.length - 1; j++)
      site.face(j < 3 ? 0x4c879e : 0xb7e5ef, a[0], a[j], a[j + 1]);
}

function aperture(s: Site, r: number) {
  const bed = s.footing(0, 0, r * 1.6, r * 1.36, steel, s.deckY + 7);
  s.box(ceramic, [0, bed, 0], [r * 1.74, 3, r * 1.6]);
  const local = (x: number, y: number, z: number): SitePoint => [
    r * x,
    bed + r * (1.32 + y),
    r * z,
  ];
  s.drum(navy, local(0, -1.15, 0), r * 0.78, r * 0.67, r * 0.34, 12);
  s.drum(orange, local(0, -0.96, 0), r * 0.71, r * 0.71, r * 0.08, 12);
  s.drum(ceramic, local(0, -0.89, 0), r * 0.79, r * 0.79, r * 0.06, 12);
  for (const sign of [-1, 1]) {
    for (const side of [-1, 1])
      s.beam(
        steel,
        local(sign * 0.49, -0.87, side * 0.44),
        local(sign * 1.07, 0, 0),
        r * 0.165,
      );
    s.box(orange, local(sign * 1.02, 0, 0), [0.25 * r, 0.35 * r, 0.31 * r]);
    s.box(navy, local(sign * 1.07, 0, 0), [0.19 * r, 0.19 * r, 0.35 * r]);
  }
  // An open, inclined reflector with its secondary on a four-legged spider.
  const ring = (i: number, radius: number, depth: number) => {
    const a = (i * Math.PI) / 12;
    const h = radius * Math.sin(a);
    return local(
      radius * Math.cos(a),
      0.94 * h + 0.34 * depth,
      0.34 * h - 0.94 * depth,
    );
  };
  const lens = ring(0, 0, 0.61);
  for (let i = 0; i < 24; i++) {
    const edge = (a: number, b: number, c: number, d: number, tint: number) =>
      s.face(
        tint,
        ring(i, a, b),
        ring(i + 1, a, b),
        ring(i + 1, c, d),
        ring(i, c, d),
      );
    edge(0.69, -0.11, 0.69, 0.01, navy);
    edge(0.69, 0.01, 0.9, 0.13, i % 2 ? 0x7bc7e4 : 0xb9effd);
    edge(0.9, 0.13, 1, 0.13, i % 6 === 0 ? orange : ceramic);
    edge(1, 0.13, 1, -0.11, steel);
    edge(1, -0.11, 0.69, -0.11, navy);
    if (i % 6 === 3) {
      s.beam(steel, ring(i, 0.89, 0.1), lens, r * 0.045);
      s.beam(orange, ring(i - 1, 0.93, 0.12), ring(i, 0.93, 0.14), r * 0.09);
    }
  }
  s.box(navy, lens, [r * 0.23, r * 0.25, r * 0.16]);
  s.box(orange, ring(0, 0, 0.7), [r * 0.17, r * 0.19, r * 0.06]);
  s.box({ lit: 0xffe6ad }, ring(0, 0, 0.73), [r * 0.07, r * 0.11, r * 0.04]);
}

function transfer(s: Site, height: number, span: number) {
  const y = s.deckY + height;
  const length = span * 2;
  s.box(navy, [0, y, 0], [length, 14, 16]);
  s.box(orange, [0, y - 4, 0], [length, 4, 17]);
  s.box(ceramic, [0, y + 6, 0], [length, 3, 19]);
  for (const sign of [-1, 1]) {
    const x = sign * span;
    const foot = s.footing(x, 0, 34, 41, steel, y - 21);
    s.box(orange, [x, foot - 15, 0], [35, 4, 42]);
    for (const z of [-20, 20]) {
      s.box(navy, [x, foot - 15, z], [13, 30, 4]);
      s.box(orange, [x, foot - 4, z], [10, 6, 6]);
      s.beam(ceramic, [x, foot - 8, z], [x - sign * 15, foot + 9, z], 3);
    }
    s.box(ceramic, [x, y - 8, 0], [35, 27, 42]);
    s.box(navy, [x, y + 3, 0], [38, 11, 45]);
    s.box(orange, [x, y + 11, 0], [41, 6, 47]);
    s.box(0x86bdce, [x, y + 4, 0], [39, 3, 46]);
    s.beam(steel, [x, y - 21, 0], [x - sign * 34, y - 5, 0], 14, 6);
    for (const z of [-14, 14]) {
      const head: SitePoint = [x - sign * 6, y + 44, z];
      s.beam(ceramic, [x + sign * 7, y + 11, z], head, 5);
      s.beam(steel, head, [x - sign * 12, y + 11, z], 3);
      s.beam(navy, head, [x * 0.26, y + 1, z * 0.52], 2);
      s.beam(navy, head, [x * 0.56, y + 1, z * 0.52], 2);
      s.box(orange, head, [6, 8, 7]);
    }
    s.box(navy, [x - sign * 6, y + 42, 0], [6, 5, 26]);
  }
  for (let i = -3; i <= 3; i++)
    s.box(steel, [(i * span) / 4, y, 0], [3, 16, 20]);
}

function cliffGallery(s: Site, bays: number) {
  const length = bays * 30;
  const y = s.footing(3, 0, 12, length, steel, s.deckY + 23);
  s.box(navy, [0, y + 6, 0], [32, 14, length]);
  s.box(0x5ca7bf, [6, y + 10, 0], [23, 6, length + 1]);
  s.box(ceramic, [3, y + 15, 0], [44, 5, length + 9]);
  s.box(orange, [18, y, 0], [9, 4, length + 3]);
  for (let i = 0; i <= bays; i++) {
    const z = i * 30 - length / 2;
    const foot = s.footing(7, z, 16, 6, navy);
    s.beam(steel, [9, foot, z], [21, y, z], 5);
    s.beam(ceramic, [23, y - 2, z], [17, y + 14, z], 5);
    s.beam(orange, [-10, y + 12, z], [-10, y + 29, z], 4);
    s.beam(steel, [-10, y + 28, z], [24, y + 15, z], 3);
    if (i < bays) s.box({ lit: 0xffcd87 }, [17, y + 9, z + 15], [2, 2, 17]);
  }
}

function receiver(
  base: Site,
  r: number,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
  z = 0,
) {
  const y = base.footing(0, z, r, r, steel);
  base.drum(navy, [0, y + r * 0.23, z], r * 0.53, r * 0.37, r * 0.46);
  base.drum(orange, [0, y + r * 0.48, z], r * 0.4, r * 0.4, 0.12 * r);
  const mount = base.finish();
  const batch = scenicBatch();
  const site = siteFrame(batch, new THREE.Vector3(), 0, environment);
  const local = (u: number, v: number, w: number): SitePoint => [
    u * r,
    v * r,
    w * r,
  ];
  for (const side of [-1, 1]) {
    site.beam(steel, local(0, -0.94, side * 0.17), local(0, 0, 0), 0.23 * r);
    site.beam(
      ceramic,
      local(side * 0.24, -1.02, 0),
      local(side * 0.3, 0.09, 0),
      0.12 * r,
    );
  }
  // The axis points back towards the arriving drivers and above the valley.
  const bowl = (radius: number, i: number, lift = 0) => {
    const theta = (i * Math.PI) / 8,
      h = radius * Math.sin(theta);
    const d = radius * radius * 0.34 + lift;
    return local(
      radius * Math.cos(theta),
      h * 0.8 + d * 0.6,
      h * 0.6 - d * 0.8,
    );
  };
  const focus = bowl(0, 0, 0.88);
  for (let i = 0; i < 16; i++) {
    site.face(steel, bowl(0, 0), bowl(0.35, i), bowl(0.35, i + 1));
    site.face(
      ceramic,
      bowl(0.35, i),
      bowl(1, i),
      bowl(1, i + 1),
      bowl(0.35, i + 1),
    );
    site.face(
      orange,
      bowl(1, i),
      bowl(1, i, -0.08),
      bowl(1, i + 1, -0.08),
      bowl(1, i + 1),
    );
    if (i % 4 === 0) site.beam(navy, bowl(1, i), focus, 0.045 * r);
  }
  site.box(orange, focus, [0.21 * r, 0.19 * r, 0.21 * r]);
  const dish = new THREE.Group();
  batch.mount(dish, "whiteout-dish", textures);
  mount.add(dish);
  dish.position.copy(base.point([0, y + 1.46 * r, z]));
  const axis = base.point([1, 0, z]).sub(base.point([0, 0, z]));
  const bearing = Math.atan2(-axis.z, axis.x);
  return (angle: number) => {
    dish.rotation.y = bearing + angle;
  };
}

function fieldLab(
  site: Site,
  x: number,
  z: number,
  length: number,
  color: number,
) {
  const y = Math.max(
    ...[-1, 1].map((s) =>
      site.footing(x, z + s * (length / 2 - 6), 18, 9, steel),
    ),
  );
  for (const s of [-1, 1]) {
    const end = z + s * (length / 2 - 6);
    site.beam(navy, [x, site.ground(x, end) - 2, end], [x, y + 9, end], 14, 6);
    site.beam(steel, [x, y + 2, end], [x, y + 11, end - s * 10], 12, 4);
  }
  const corner = (dx: number, dy: number, s: number): SitePoint => [
    x + dx,
    y + dy,
    z + (s * length) / 2,
  ];
  const section = [
    [-11, 8, navy],
    [11, 8, steel],
    [15, 13, color],
    [15, 23, ceramic],
    [11, 27, ceramic],
    [-11, 27, ceramic],
    [-15, 23, color],
    [-15, 13, steel],
  ];
  for (let i = 0; i < section.length; i++) {
    const [a, b, tint] = section[i],
      [c, d] = section[(i + 1) % section.length];
    site.face(
      tint,
      corner(a, b, -1),
      corner(c, d, -1),
      corner(c, d, 1),
      corner(a, b, 1),
    );
    for (const s of [-1, 1])
      site.face(color, corner(0, 17, s), corner(a, b, s), corner(c, d, s));
  }
  site.box(navy, [x, y + 19, z], [30.4, 5, length + 0.4]);
  site.box(ceramic, [x, y + 22, z], [31, 1.3, length + 2]);
  for (const end of [-1, 1]) {
    const door = z + end * (length / 2 - 6);
    site.box(steel, [x, y + 17, door], [31, 15, 7]);
    site.box(color, [x, y + 17, door], [31.5, 13, 5]);
  }
}

function beacon(site: Site, x: number, z: number, h: number) {
  const y = site.footing(x, z, 11, 11, steel);
  site.drum(orange, [x, y + h * 0.45, z], 4, 1.8, h * 0.9, 6);
  site.drum(ceramic, [x, y + h * 0.65, z], 2.65, 2.1, h * 0.2, 6);
  site.box(navy, [x, y + h * 0.9, z], [15, 3, 7]);
  site.beam(steel, [x, y + h * 0.9, z], [x, y + h, z], 2);
  site.box({ lit: 0xffae51 }, [x, y + h, z], [3, 4, 3]);
}

export function buildWhiteoutLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const mountain = { ...textures, concrete: environment.naturalMap! };
  const structure = { ...textures, concrete: textures.paint };
  const place = (name: string, u: number, x: number, b = 0, yaw = 0) =>
    scenicSite(
      scene,
      "whiteout-" + name,
      track,
      structure,
      environment,
      u,
      x,
      b,
      yaw,
    );
  const glacier = (name: string, u: number, x: number, b = 0) =>
    scenicSite(
      scene,
      "whiteout-" + name,
      track,
      mountain,
      environment,
      u,
      x,
      b,
    );

  const margin = place("basin-annex", 0.455, -58);
  cliffGallery(margin, 5);
  margin.finish();
  const cut = place("cut-annex", 0.537, -56);
  cliffGallery(cut, 4);
  cut.finish();
  const camp = place("ridge-annex", 0.709, -71);
  cliffGallery(camp, 6);
  camp.finish();

  const crossing = place("uplink", 0.14, 0, 0, 0.56);
  transfer(crossing, 46, 87);
  crossing.finish();
  const link = place("core-link", 0.668, 0, 0, -0.54);
  transfer(link, 56, 128);
  link.finish();

  const meridian = place("meridian", 0.233, -156, 0, -0.31);
  aperture(meridian, 64);
  meridian.finish();
  const summit = place("zenith", 0.842, 184, -1, 0.26);
  aperture(summit, 83);
  summit.finish();
  const reference = place("reference", 0.974, 127, 0, 0.3);
  aperture(reference, 62);
  reference.finish();

  const stores = place("field-base", 0.087, 64);
  fieldLab(stores, 0, -10, 88, orange);
  beacon(stores, -6, 51, 65);
  stores.finish();

  const shelf = glacier("fast-ice", 0.072, 157);
  ice(
    shelf,
    89,
    [
      [22, 8, -180],
      [-38, 26, -100],
      [-19, 53, -54],
      [8, 58, -5],
      [-10, 29, 28],
      [-37, 45, 95],
      [6, 42, 106],
      [-15, 18, 129],
    ],
    -26,
  );
  shelf.finish();
  const head = glacier("windward", 0.094, -126);
  ice(
    head,
    -168,
    [
      [35, 8, -205],
      [51, 26, -129],
      [7, 49, -73],
      [19, 61, -18],
      [-13, 108, 38],
      [10, 91, 94],
      [2, 34, 136],
      [28, 19, 162],
    ],
    -23,
  );
  head.finish();

  const teeth = glacier("split-tongue", 0.167, 97);
  ice(
    teeth,
    126,
    [
      [1, 12, -126],
      [-34, 54, -58],
      [-23, 72, -37],
      [-20, 33, -11],
      [-28, 61, 14],
      [10, 123, 33],
      [6, 112, 72],
      [11, 67, 84],
      [18, 26, 125],
    ],
    -12,
  );
  ice(
    teeth,
    48,
    [
      [-54, 9, -65],
      [-49, 29, -25],
      [-41, 38, 10],
      [-33, 23, 22],
      [-47, 7, 84],
    ],
    -10,
  );
  teeth.finish();

  const west = glacier("pressure-ridge", 0.18, -69);
  ice(
    west,
    -29,
    [
      [-6, 21, -143],
      [-13, 57, -71],
      [0, 49, -46],
      [21, 31, -21],
      [17, 34, 1],
      [0, 43, 38],
      [10, 32, 75],
      [22, 10, 110],
    ],
    20,
  );
  west.finish();

  const chin = glacier("broken-spur", 0.242, -69);
  ice(
    chin,
    -74,
    [
      [9, 22, -89],
      [3, 57, -56],
      [12, 76, -14],
      [17, 59, 11],
      [6, 35, 41],
      [14, 14, 57],
    ],
    -9,
  );
  chin.finish();
  const basin = place("basin-aerial", 0.258, -72);
  const scanBasin = receiver(basin, 32, structure, environment);
  const lip = glacier("basin-shelf", 0.372, -74);
  ice(
    lip,
    -105,
    [
      [2, 23, -134],
      [0, 66, -67],
      [28, 35, -12],
      [-4, 78, 27],
      [-7, 123, 68],
      [17, 90, 81],
      [22, 45, 103],
    ],
    -26,
  );
  lip.finish();
  const apron = place("optical-relay", 0.41, -92, 0, 0.5);
  const scanApron = receiver(apron, 44, structure, environment);

  const run = glacier("wind-carve", 0.555, 83);
  ice(
    run,
    152,
    [
      [14, 7, -158],
      [-19, 55, -99],
      [-14, 45, -78],
      [-23, 82, -23],
      [-16, 58, 28],
      [7, 69, 67],
      [2, 42, 76],
      [19, 18, 119],
    ],
    30,
  );
  run.finish();
  const drift = glacier("lateral-moraine", 0.585, 114);
  ice(
    drift,
    82,
    [
      [12, 8, -136],
      [-25, 27, -92],
      [2, 13, -59],
      [-18, 38, 5],
      [-31, 54, 23],
      [-22, 39, 41],
      [-25, 19, 61],
      [-7, 12, 80],
    ],
    -12,
  );
  drift.finish();
  const core = place("core-extraction", 0.646, 58);
  fieldLab(core, 0, -19, 76, orange);
  fieldLab(core, 1, 53, 48, ceramic);
  beacon(core, -5, 98, 53);
  core.finish();

  const north = glacier("calving-front", 0.697, 91);
  ice(
    north,
    149,
    [
      [28, 3, -162],
      [-23, 35, -111],
      [-8, 95, -49],
      [-26, 83, -12],
      [4, 47, 38],
      [-7, 61, 49],
      [11, 17, 96],
    ],
    -21,
  );
  ice(
    north,
    76,
    [
      [-31, 18, 8],
      [-44, 34, 66],
      [-39, 25, 79],
      [-24, 45, 108],
      [-5, 14, 147],
      [13, 5, 188],
    ],
    18,
  );
  north.finish();

  const floe = glacier("sound", 0.735, 174);
  ice(
    floe,
    202,
    [
      [4, 9, -126],
      [-37, 46, -82],
      [25, 71, -37],
      [-13, 71, 3],
      [12, 132, 34],
      [28, 173, 92],
      [-15, 106, 131],
      [-17, 129, 161],
      [7, 50, 203],
    ],
    21,
  );
  floe.finish();
  const snow = glacier("spindrift", 0.769, -84, -1);
  ice(
    snow,
    -121,
    [
      [32, 4, -154],
      [23, 21, -91],
      [27, 38, -31],
      [2, 62, 18],
      [18, 19, 75],
      [-33, 70, 102],
      [-38, 39, 138],
      [-27, 18, 170],
    ],
    25,
  );
  snow.finish();
  const serac = glacier("serac", 0.831, 86, -1);
  ice(
    serac,
    128,
    [
      [-6, 21, -104],
      [9, 80, -72],
      [-23, 74, -41],
      [-33, 70, 0],
      [-13, 49, 51],
      [-5, 13, 100],
    ],
    -15,
  );
  serac.finish();
  const pass = place("ridge-relay", 0.848, -136, 1);
  const scanPass = receiver(pass, 45, structure, environment, -26);
  const animate = environment.animateLandmark;
  environment.animateLandmark = (time) => {
    animate?.(time);
    scanBasin(0.74 * Math.sin(time * 0.61));
    scanApron(0.68 * Math.sin(time * 0.52 + 1.7));
    scanPass(0.77 * Math.sin(time * 0.57 + 1.1));
  };
  environment.animateLandmark(0);
  const wall = glacier("frozen-cape", 0.862, -144, 1);
  ice(
    wall,
    -125,
    [
      [49, 8, -82],
      [11, 35, -25],
      [-15, 41, 1],
      [2, 48, 37],
      [-20, 37, 75],
      [0, 23, 127],
      [12, 14, 152],
      [36, 9, 180],
    ],
    -18,
  );
  ice(
    wall,
    -62,
    [
      [54, 7, 17],
      [61, 18, 55],
      [38, 20, 91],
      [31, 11, 138],
      [60, 8, 183],
    ],
    -11,
  );
  wall.finish();
  const fjord = glacier("fjord", 0.892, 113);
  ice(
    fjord,
    186,
    [
      [12, 14, -140],
      [-23, 18, -99],
      [-32, 44, -45],
      [-49, 26, -6],
      [-29, 79, 31],
      [-16, 68, 67],
      [0, 116, 95],
      [23, 103, 127],
      [12, 21, 164],
    ],
    27,
  );
  fjord.finish();
  const terminal = place("sounder", 0.933, 59);
  fieldLab(terminal, 0, 0, 53, ceramic);
  beacon(terminal, -2, -46, 72);
  terminal.finish();
  const shelfEnd = glacier("sastrugi", 0.916, -159);
  ice(
    shelfEnd,
    -104,
    [
      [37, 8, -93],
      [24, 31, -42],
      [0, 30, 3],
      [32, 24, 39],
      [3, 19, 76],
      [15, 6, 135],
    ],
    20,
  );
  shelfEnd.finish();
  const end = glacier("icefall", 0.94, -112);
  ice(
    end,
    -97,
    [
      [0, 14, -154],
      [30, 71, -102],
      [13, 90, -20],
      [46, 38, 24],
      [56, 25, 65],
      [9, 19, 125],
      [5, 4, 162],
    ],
    -41,
  );
  end.finish();
}
