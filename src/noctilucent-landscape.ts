import type * as THREE from "three";
import { nightGlazing } from "./night-glazing.ts";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { scenicSite, type SitePoint } from "./scenic-site.ts";
import { NIGHT_HARBOR_QUAY } from "./night-harbor.ts";

type Site = ReturnType<typeof scenicSite>;

const alloy = 0xb3cad5,
  porcelain = 0xf2eee6,
  girder = 0x465573,
  ink = 0x1e2d43;
const oxide = 0xe75a40,
  enamel = 0x42a3b4,
  plum = 0x9b4267;
const amber = { lit: 0xffbd70 },
  fogLamp = { lit: 0x92d8e6 },
  red = { lit: 0xf46d5c };
const quayLevel = (s: Site) => NIGHT_HARBOR_QUAY - s.point([0, 0, 0]).y;

function wheelhouse(
  s: Site,
  light: { lit: number },
  [x, y, z]: SitePoint,
  [width, h, depth]: SitePoint,
) {
  const w = width / 2,
    d = depth / 2;
  for (const sign of [-1, 1]) {
    const front = z + sign * d,
      side = x + sign * w;
    s.face(
      light,
      [x - w, y - h / 2, front],
      [x + w, y - h / 2, front],
      [x + w, y + h / 2, front],
      [x - w, y + h / 2, front],
    );
    s.face(
      light,
      [side, y - h / 2, z - d],
      [side, y - h / 2, z + d],
      [side, y + h / 2, z + d],
      [side, y + h / 2, z - d],
    );
  }
  s.box(alloy, [x, y - h / 2 - 0.8, z], [width + 4, 1.8, depth + 4]);
  for (const end of [-1, 1])
    for (const side of [-1, 1])
      s.box(ink, [x + side * w, y, z + end * d], [3, h + 2, 3]);
}

function radarStation(s: Site) {
  const y = s.deckY;
  const foot = s.footing(0, 0, 46, 71, girder);
  const ledge = Math.max(foot + 28, y + 38);
  s.box(alloy, [0, (foot + ledge) / 2, 0], [44, ledge - foot, 68]);
  s.box(ink, [0, ledge, 0], [56, 16, 85]);
  s.box(amber, [0, ledge + 7, 0], [57, 6, 86]);
  s.box(oxide, [0, ledge + 12, 0], [66, 5, 96]);
  for (const z of [-32, 21])
    s.beam(enamel, [0, ledge - 26, z], [25, ledge - 6, z], 6);
  s.drum(girder, [0, ledge + 24, 0], 19, 11, 22);
  s.drum(porcelain, [0, ledge + 43, 0], 12, 25, 17);
  s.drum(alloy, [0, ledge + 57, 0], 25, 24, 12);
  s.drum(porcelain, [0, ledge + 69, 0], 24, 15, 12);
  s.drum(alloy, [0, ledge + 77, 0], 15, 0, 4);
  s.box(plum, [-14, ledge + 41, 36], [6, 64, 6]);
  s.box(red, [-14, ledge + 75, 36], [5, 4, 5]);
}

function customs(s: Site) {
  const y = s.deckY;
  const a = s.footing(0, 0, 64, 136, girder);
  const top = Math.max(a + 56, y + 68);
  s.box(ink, [0, (a + top) / 2, 0], [61, top - a, 131]);
  for (const i of [-1, 1]) {
    s.box(alloy, [i * 26, (a + top) / 2, 0], [10, top - a, 136]);
    s.box(oxide, [0, top - 28, i * 59], [73, 69, 12]);
  }
  for (const z of [-32, 0, 32]) {
    s.box(enamel, [0, top - 28, z], [65, 38, 28]);
    s.box(fogLamp, [0, top - 13, z], [67, 4, 22]);
  }
  s.box(porcelain, [0, top, 0], [85, 9, 142]);
  s.box(girder, [0, top + 14, 21], [59, 21, 76]);
  wheelhouse(s, amber, [0, top + 22, 21], [61, 6, 78]);
  s.box(ink, [0, top + 27, 21], [72, 5, 88]);
  s.beam(oxide, [-35, top, -62], [-25, top + 38, -19], 6);
  s.beam(oxide, [-25, top + 38, -19], [-21, top, 18], 6);
  s.box(red, [-25, top + 40, -19], [6, 5, 6]);
}

function caisson(s: Site, side: number) {
  const y = s.deckY;
  const deck = s.footing(0, 0, 112, 151, girder, quayLevel(s));
  const top = y + (side === 1 ? 150 : 107);
  s.box(alloy, [0, deck + 21, 0], [99, 42, 138]);
  for (const z of [-43, 43]) {
    s.beam(porcelain, [side * 30, deck + 32, z], [0, top, z], 41, 32);
    s.beam(girder, [-side * 32, deck + 32, z], [-side * 10, top, z], 23, 24);
  }
  s.box(ink, [0, top - 30, 0], [68, 47, 122]);
  s.box(oxide, [0, top - 7, 0], [82, 15, 144]);
  s.box(girder, [0, top + 13, 0], [66, 27, 120]);
  wheelhouse(s, amber, [0, top + 17, 0], [68, 9, 122]);
  s.box(alloy, [0, top + 29, 0], [84, 9, 140]);
  for (const z of [-51, -24, 24, 51])
    s.box(ink, [-side * 34, top + 13, z], [6, 26, 6]);
  const arm: SitePoint = [-side * 26, top + 86, 29];
  s.beam(oxide, [side * 18, top + 30, 29], arm, 18);
  s.box(red, arm, [16, 10, 19]);
  for (const z of [-195, 178]) {
    const end: SitePoint = [0, y - 18, z];
    const bed = s.footing(0, z, 45, 43, girder, quayLevel(s));
    s.box(alloy, [0, (y + bed) / 2 - 9, z], [32, y - 18 - bed, 32]);
    s.beam(ink, arm, end, 6);
    s.beam(oxide, end, [0, y - 18, 0], 12, 18);
    s.box(fogLamp, [0, y - 17, z], [38, 6, 35]);
  }
}

function shipHall(s: Site) {
  const ground = s.footing(0, 0, 238, 270, girder, quayLevel(s));
  const eaves = Math.max(ground + 70, s.deckY + 34);
  s.box(ink, [0, (ground + eaves) / 2, 0], [210, eaves - ground, 245]);
  for (const side of [-1, 1]) {
    const x = side * 98;
    s.box(enamel, [x, (ground + eaves) / 2, 0], [26, eaves - ground, 253]);
    s.box(amber, [x, eaves - 17, 0], [32, 9, 256]);
  }
  const span = (i: number, z: number): SitePoint => {
    const a = (i / 10) * Math.PI;
    return [115 * Math.cos(a), eaves + 76 * Math.sin(a), z];
  };
  for (let i = 0; i < 10; i++) {
    s.face(
      i < 3 || i > 6 ? alloy : porcelain,
      span(i, -133),
      span(i, 133),
      span(i + 1, 133),
      span(i + 1, -133),
    );
    for (const z of [-122, 122]) {
      s.face(ink, [0, eaves, z], span(i, z), span(i + 1, z));
      s.beam(oxide, span(i, z), span(i + 1, z), 9, 15);
    }
    if (i > 1 && i < 8) s.beam(fogLamp, span(i, -130), span(i + 1, -130), 4);
  }
  s.box(oxide, [0, eaves - 1, -126], [195, 9, 9]);
  s.box(girder, [0, eaves - 36, -123], [162, 58, 4]);
  for (const x of [-54, 0, 54]) {
    s.box(enamel, [x, eaves - 38, -126], [44, 56, 4]);
    s.box(fogLamp, [x, eaves - 14, -129], [31, 4, 3]);
  }
  for (const [x, w, h] of [
    [-60, 40, 25],
    [-15, 33, 40],
    [42, 55, 18],
  ]) {
    s.face(
      amber,
      [x - w / 2, eaves + 6, -124],
      [x + w / 2, eaves + 6, -124],
      [x + w / 2, eaves + 6 + h, -124],
      [x - w / 2, eaves + 6 + h, -124],
    );
    s.box(girder, [x, eaves + 6 + h / 2, -125], [4, h + 1, 2]);
  }
  for (const z of [-80, 24, 80]) {
    s.box(plum, [112, eaves - 47, z], [10, 63, 21]);
    s.box(oxide, [-112, eaves - 47, z], [10, 63, 21]);
  }
}

function gasTerminal(s: Site) {
  const dock = s.footing(0, 0, 217, 331, girder, quayLevel(s));
  const level = Math.max(s.deckY + 64, dock + 120);
  for (const [x, z, r, h] of [
    [-42, -79, 55, 0],
    [51, -30, 43, 42],
    [-21, 76, 71, -32],
  ]) {
    const y = level + h;
    s.drum(alloy, [x, (dock + y) / 2, z], r, r, y - dock, 12);
    s.drum(plum, [x, y - 26, z], r + 1, r + 1, 23, 12);
    s.drum(ink, [x, y, z], r + 3, r + 3, 10, 12);
    s.drum(porcelain, [x, y + r * 0.25, z], r, r * 0.63, r * 0.5, 12);
    s.drum(alloy, [x, y + r * 0.56, z], r * 0.63, 0, r * 0.12, 12);
    s.box(girder, [x, y + 0.6 * r, z], [18, 10, 18]);
    s.box(amber, [x, y + 0.6 * r + 7, z], [14, 6, 14]);
  }
  const top = level + 146;
  s.box(oxide, [82, (dock + top) / 2, 108], [17, top - dock, 28]);
  s.box(alloy, [82, top - 60, 108], [18, 36, 29]);
  s.box(ink, [82, top - 27, 108], [27, 27, 32]);
  s.box(red, [82, top, 108], [20, 10, 30]);
  s.beam(enamel, [82, level + 30, 108], [51, level + 30, -30], 14);
  s.beam(alloy, [82, level - 44, 108], [-21, level - 44, 76], 20);
}

function gantry(s: Site) {
  const foot = s.footing(0, 0, 141, 278, girder, quayLevel(s));
  const head = s.deckY + 48;
  const mast: SitePoint = [16, head + 134, 21];
  for (const x of [-47, 47]) {
    s.box(porcelain, [x, foot + 14, 0], [41, 28, 239]);
    for (const z of [-83, 83])
      s.beam(
        enamel,
        [x, foot + 20, z],
        [x * 0.56, head - 12, z * 0.52],
        22,
        19,
      );
    s.beam(oxide, [x * 0.56, head - 12, 31], mast, 19);
    s.beam(ink, [x, foot + 22, -79], [x * 0.56, head - 12, 43], 8);
  }
  s.box(ink, [0, head - 16, 0], [97, 38, 115]);
  s.box(alloy, [0, head + 3, 0], [109, 9, 137]);
  s.box(girder, [0, head - 35, -40], [86, 42, 55]);
  wheelhouse(s, amber, [0, head - 33, -40], [88, 13, 57]);
  const jib: SitePoint = [-46, head + 49, -241];
  const counter: SitePoint = [30, head + 12, 144];
  s.beam(oxide, jib, [0, head, 0], 20, 24);
  s.beam(girder, [0, head, 0], counter, 24, 22);
  s.box(plum, counter, [54, 38, 41]);
  for (const x of [-9, 9]) {
    s.beam(alloy, [mast[0] + x, mast[1], mast[2]], counter, 4);
    s.beam(alloy, [mast[0] + x, mast[1], mast[2]], jib, 4);
    s.beam(
      ink,
      [jib[0] + x, jib[1], jib[2]],
      [jib[0] + x, head - 51, jib[2]],
      3,
    );
  }
  s.box(oxide, [jib[0], head - 52, jib[2]], [53, 12, 24]);
  s.box(red, mast, [14, 10, 15]);
  s.box(fogLamp, jib, [22, 15, 30]);
}

function pilotStation(s: Site) {
  const bed = s.footing(0, 0, 96, 124, girder, quayLevel(s));
  const crane = Math.max(s.deckY + 69, bed + 74);
  const a: SitePoint = [-8, crane + 57, -20],
    b: SitePoint = [23, crane + 16, 24];
  const cabinY = crane - 18;
  const cabinHeight = 27;
  const shaftTop = cabinY - cabinHeight / 2;
  s.box(enamel, [0, (bed + shaftTop) / 2, 14], [52, shaftTop - bed, 71]);
  s.box(porcelain, [10, crane - 42, 14], [55, 84, 86]);
  for (const z of [-38, 37]) {
    s.beam(oxide, [-28, bed + 3, z], [0, crane - 25, z], 19, 21);
    s.beam(girder, [0, crane - 72, z], [46, crane - 25, z], 13);
  }
  s.box(ink, [17, cabinY, 0], [86, cabinHeight, 105]);
  wheelhouse(s, amber, [17, crane - 13, 0], [89, 10, 109]);
  s.box(alloy, [17, crane - 4, 0], [98, 9, 119]);
  s.beam(porcelain, [-8, crane, -20], a, 11);
  s.beam(oxide, a, b, 8);
  s.box(ink, [23, crane + 10, 24], [25, 23, 27]);
  s.box(red, a, [12, 10, 12]);
  for (const x of [-15, 4, 23, 42])
    s.box(girder, [x, crane - 15, -55], [5, 26, 4]);
}

function reeferLift(s: Site) {
  const base = s.footing(0, 0, 113, 179, girder, quayLevel(s));
  const upper = s.deckY + 26;
  for (const z of [-67, 67]) {
    for (const x of [-34, 34]) {
      s.beam(alloy, [x, base, z], [x * 0.66, upper, z], 16, 22);
      s.beam(enamel, [x, base, z], [-x * 0.66, upper, z], 9, 12);
    }
    s.box(oxide, [0, upper, z], [77, 27, 42]);
    s.box(ink, [0, upper + 21, z], [55, 17, 36]);
    wheelhouse(s, fogLamp, [0, upper + 25, z], [57, 8, 38]);
    s.box(alloy, [0, upper + 33, z], [65, 8, 44]);
  }
  s.box(ink, [0, upper - 6, 0], [64, 17, 150]);
  s.box(oxide, [0, upper + 8, 0], [14, 14, 144]);
  s.box(girder, [12, upper - 32, -6], [53, 48, 55]);
  wheelhouse(s, amber, [12, upper - 37, -6], [55, 9, 57]);
  s.box(porcelain, [12, upper - 56, -6], [67, 7, 67]);
}

function signalYard(s: Site) {
  const dock = s.footing(0, 0, 119, 145, girder, quayLevel(s));
  const top = s.deckY + 101;
  s.box(enamel, [0, (dock + top) / 2, 0], [50, top - dock, 68]);
  for (const z of [-43, 43]) {
    s.beam(porcelain, [-36, dock, z], [-18, top + 40, z], 18, 19);
    s.beam(oxide, [31, dock, z], [-18, top + 20, z], 16, 15);
    s.box(red, [-18, top + 41, z], [12, 7, 16]);
  }
  s.box(ink, [0, top - 44, 0], [85, 39, 119]);
  wheelhouse(s, fogLamp, [0, top - 38, 0], [87, 9, 122]);
  s.box(alloy, [0, top - 28, 0], [93, 9, 129]);
  s.box(plum, [-12, top - 5, 0], [59, 42, 88]);
  s.box(ink, [-12, top + 19, 0], [62, 21, 109]);
  wheelhouse(s, amber, [-12, top + 23, 0], [64, 7, 112]);
  s.box(porcelain, [-12, top + 32, 0], [76, 6, 118]);
}

function terminalMole(s: Site) {
  const foundation = s.footing(0, 0, 193, 268, girder, quayLevel(s));
  const y = Math.max(s.deckY + 30, foundation + 70);
  s.box(alloy, [0, (foundation + y) / 2, 0], [181, y - foundation, 252]);
  s.box(ink, [0, y, 0], [187, 24, 258]);
  for (const [x, z, width, depth, extra] of [
    [54, -62, 61, 97, 51],
    [-31, -29, 83, 151, 87],
    [26, 68, 106, 82, 33],
  ]) {
    const t = y + extra;
    s.box(enamel, [x, y + extra / 2, z], [width, extra, depth]);
    s.box(girder, [x, t - 7, z], [width + 4, 18, depth + 4]);
    wheelhouse(
      s,
      z < 0 ? amber : fogLamp,
      [x, t - 5, z],
      [width + 6, 7, depth + 6],
    );
    s.box(porcelain, [x, t + 3, z], [width + 11, 7, depth + 10]);
  }
  for (const z of [-74, -33, 17, 82]) {
    s.box(oxide, [89, y - 9, z], [11, 47, 19]);
    s.box(fogLamp, [95, y + 10, z], [7, 4, 18]);
  }
}

function trafficControl(s: Site) {
  const y = s.deckY;
  const foot = s.footing(0, 0, 103, 112, girder, quayLevel(s));
  const top = Math.max(y + 106, foot + 145);
  s.drum(alloy, [0, (top + foot) / 2, 0], 51, 27, top - foot, 8);
  s.drum(enamel, [0, top - 15, 0], 29, 53, 30, 8);
  s.drum(ink, [0, top + 11, 0], 54, 63, 22, 8);
  s.drum(amber, [0, top + 14, 0], 59, 63, 9, 8);
  s.drum(porcelain, [0, top + 25, 0], 72, 71, 10, 8);
  s.drum(oxide, [0, top + 37, 0], 32, 20, 16, 8);
  for (const [x, z, h] of [
    [0, 0, 84],
    [18, 9, 57],
    [-19, 6, 33],
  ]) {
    s.box(porcelain, [x, top + 42 + h / 2, z], [5, h, 5]);
    s.box(red, [x, top + 42 + h, z], [6, 6, 6]);
  }
}

function coldStore(s: Site) {
  const dock = s.footing(0, 0, 163, 219, girder, quayLevel(s));
  const ledge = Math.max(dock + 87, s.deckY + 23);
  s.box(alloy, [0, (dock + ledge) / 2, 0], [149, ledge - dock, 202]);
  for (const x of [-51, 0, 51]) {
    const top = ledge + (x === -51 ? 19 : 57);
    s.box(enamel, [x, (top + ledge) / 2, 0], [44, top - ledge, 196]);
    s.box(ink, [x, top - 14, 0], [46, 13, 201]);
    s.box(x === 0 ? amber : fogLamp, [x, top - 14, 0], [40, 6, 204]);
    s.box(porcelain, [x, top, 0], [51, 4, 203]);
  }
  for (const x of [-53, 0, 53]) {
    s.box(girder, [x, ledge - 37, -102], [43, 65, 6]);
    s.box(oxide, [x, ledge - 16, -105], [47, 11, 8]);
    s.box(fogLamp, [x, ledge - 26, -106], [29, 5, 4]);
    s.beam(enamel, [x - 18, ledge - 69, -108], [x + 17, ledge - 39, -108], 7);
  }
  for (const z of [-70, 0, 62]) {
    s.box(plum, [-74, ledge - 11, z], [18, 53, 31]);
    s.box(ink, [-76, ledge + 7, z], [16, 8, 31]);
    s.box(amber, [-79, ledge + 8, z], [14, 5, 30]);
  }
}

export function buildNoctilucentLandscape(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const site = (
    name: string,
    u: number,
    x: number,
    draw: (s: Site) => void,
    branch = 0,
    yaw = 0,
  ) => {
    const s = scenicSite(
      scene,
      "night-" + name,
      track,
      textures,
      environment,
      u,
      x,
      branch,
      yaw,
      nightGlazing(textures),
    );
    draw(s);
    s.finish();
  };
  site("cliff-radar", 0.104, -97, radarStation);
  site("export-customs", 0.137, -117, customs);
  site("beacon", 0.168, 155, pilotStation);
  site("launch-terminal", 0.433, 156, coldStore, 1);
  site("outbound-lift", 0.481, 168, (s) => caisson(s, 1));
  site("inbound-lift", 0.507, -176, (s) => caisson(s, -1));
  site("ship-hall", 0.554, -310, shipHall, 0, -0.23);
  site("gas-terminal", 0.599, 252, gasTerminal);
  site("channel-watch", 0.64, -169, trafficControl);
  site("sheerlegs", 0.684, 238, gantry);
  site("reefer-lift", 0.771, -172, reeferLift);
  site("north-mole", 0.794, 249, signalYard);
  site("high-signal", 0.845, 231, radarStation);
  site("coastal-depot", 0.918, 226, terminalMole, 0, 0.12);
  site("customs-jetty", 0.975, -171, customs);
}
