import { RAIL_PROFILE } from "./rail-profile.ts";

export type Finish = "edge" | "concrete" | "tunnel" | "light";
// One half-section from the rail crest to the centreline. Each fold carries
// the two baked colours of the surface that terminates there, not the next.
export type Fold = [
  x: number,
  y: number,
  from: number,
  to: number,
  finish?: Finish,
];
export type Section = (
  width: number,
  side: number,
  s: number,
  mid: number,
) => Fold[];
const toe = RAIL_PROFILE.topOutset;

function distance(s: number, centres: number[]) {
  let nearest = Infinity;
  for (const centre of centres)
    nearest = Math.min(nearest, Math.abs(s - centre));
  return nearest;
}

function falloff(d: number, radius: number) {
  return Math.max(0, 1 - d / radius);
}

function tint(a: number, b: number, t: number) {
  const channel = (x: number, y: number) =>
    Math.round((x & 255) * (1 - t) + (y & 255) * t);
  return (
    (channel(a >> 16, b >> 16) << 16) |
    (channel(a >> 8, b >> 8) << 8) |
    channel(a, b)
  );
}

const lockGates = [4, 82, 146, 268, 304, 425, 530, 585, 686];
const spillLights = [
  [42, 113, 207, 362, 478, 635],
  [42, 173, 238, 364, 393, 555, 635],
];

export const pressureConduit: Section = (w, side, s, mid) => {
  const lamps = spillLights[side < 0 ? 0 : 1];
  const gate = distance(s, lockGates);
  const stone = distance(mid, lockGates) < 6;
  const spring = Math.min(1, gate / 22);
  const vault = Math.min(1, gate / 39);
  const glow = falloff(distance(s, lamps), 29);
  const glass = distance(mid, lamps) < 9;
  const well = w + 1.65 + 4.2 * spring;
  const head = 9 + 3.8 * spring;
  const jade = tint(0x28746d, 0x9deacb, glow);
  const crown = tint(0x153b3e, 0x49736a, vault);
  const vent = distance(s, [154, 400]);
  const eye = Math.sqrt(Math.max(0, 1 - (vent / 38) ** 2));
  const louvre = distance(mid, [154, 400]);
  const shutter = louvre < 4 || (louvre > 18 && louvre < 24);
  const reflected = tint(tint(crown, 0x70b299, glow), 0x80e5c7, eye);
  const glassEdge = tint(0x244640, 0x64b89f, eye);
  return [
    [w + toe, 4, 0x142932, 0x4f706b, "edge"],
    [w + 1.5, 5, 0x988353, 0xf3cb72, "edge"],
    [well, 5.85, 0x857f5b, 0x162f35],
    [well, head - 1.65, stone ? 0x859284 : 0x142d35, stone ? 0xc3bb93 : jade],
    [
      well - 0.3,
      head,
      glass ? 0x66c9ac : 0x244d4e,
      glass ? 0xd8ffe0 : 0x0b222d,
      glass ? "light" : "edge",
    ],
    [w + 1.25, head + 1, 0x18272a, stone ? 0xc99642 : 0x668878, "edge"],
    [w + 0.6, 16, stone ? 0xe7d2a2 : 0x91a897, stone ? 0x9c895c : 0x3e645d],
    [
      w * 0.68,
      16.65 + 4.6 * vault,
      stone ? 0x78623b : reflected,
      stone ? 0xbd9660 : 0x132732,
      "light",
    ],
    [
      1.35 + 8.5 * eye,
      17.7 + 7.5 * vault + eye * 3,
      stone ? 0x9d7846 : 0x1d343a,
      stone ? 0x644331 : reflected,
      "light",
    ],
    [
      0.7 + 7.3 * eye,
      17 + 7.5 * vault + eye * 2.6,
      0x60492a,
      stone ? 0xc4994f : 0x835e32,
      "light",
    ],
    [
      0,
      17.35 + 7.5 * vault + eye * 5,
      shutter ? 0x203438 : glassEdge,
      shutter ? 0x4d736a : tint(0x476761, 0xd7fff0, eye),
      "light",
    ],
  ];
};

const insulators = [3, 104, 151, 277, 413, 495, 540, 662, 791, 842, 949];
const transformerRooms = [126, 437, 515, 818];
const collectorLamps = [46, 183, 223, 319, 377, 557, 615, 732, 869, 908];

export const transmissionBore: Section = (w, side, s, mid) => {
  const bus = side > 0;
  const socket = distance(mid, insulators) < 6;
  const cast = Math.min(1, distance(s, insulators) / 11);
  const chamber = falloff(distance(s, transformerRooms), 55);
  const light = distance(mid, collectorLamps) < (bus ? 10 : 5);
  const wash = falloff(distance(s, collectorLamps), 30);
  const mantle = tint(0x91482d, 0xe1995c, wash);
  const stone = tint(0x713b33, 0xcca782, chamber);
  const wall = w + 1 + cast * 1.9;
  const foot = 6.4 + (bus ? 0.8 : 2.8) * cast;
  const cable = w + (bus ? 0.55 : 1.1) + 0.5 * cast;
  const ceramic = socket ? 0xffe6bd : bus ? 0xe16e2c : 0xaf8b6a;
  const heat = tint(0x754025, 0xf6c482, wash);
  const cover = 17.9 + cast * 2.15;
  const copper = tint(0x492329, 0xb35831, wash);
  const lining = tint(0x36323c, 0x955c47, chamber);
  const relay = distance(mid, transformerRooms);
  const grille = relay < 28 && (relay > 14 || relay < 6);
  const lamp = grille || (light && bus);
  const duct = bus ? 8.25 : 6.25;
  const under = 16.35 + 0.65 * cast;
  return [
    [w + toe, 4, 0x251d25, 0x6a5651, "edge"],
    [
      wall,
      foot,
      bus ? mantle : 0x3a2831,
      socket ? 0xa39b88 : bus ? 0x55282c : tint(0x735145, 0xc68142, wash),
      bus ? "concrete" : "light",
    ],
    [cable, foot + 0.6, 0x171b26, heat, "edge"],
    [
      cable - 0.16,
      foot + (bus ? 1.95 : 1.55),
      light ? 0xffbe5b : 0x492f29,
      light ? 0xffedb5 : 0x222334,
      light ? "light" : "edge",
    ],
    [
      wall,
      12.35,
      bus ? ceramic : copper,
      bus ? 0x572a22 : 0x221829,
      bus ? "edge" : "light",
    ],
    [
      w + 0.32,
      16,
      socket ? 0xceaa8a : mantle,
      socket ? 0x614843 : stone,
      bus ? "concrete" : "light",
    ],
    [duct + 3.3, cover, socket ? 0xbc8b68 : copper, 0x211c2c, "light"],
    [duct + 1.9, under + 0.35, 0x382630, socket ? 0xada08f : 0xad5424, "light"],
    [
      duct - 0.7,
      under,
      lamp ? 0xffb03b : 0x75452c,
      lamp ? 0xffe59b : 0xc27b42,
      "light",
    ],
    [duct - 1.8, cover, socket ? 0xb4815d : 0x743c26, 0x1d1922, "light"],
    [0, cover, 0x201c2b, socket ? 0x846e59 : lining, "light"],
  ];
};

const haulFrames = [4, 105, 154, 345, 525, 630];
const loadingDocks = [
  [118, 335, 507],
  [155, 238, 365, 530],
];

export const haulGallery: Section = (w, side, s, mid) => {
  const docks = loadingDocks[side < 0 ? 0 : 1];
  const brace = distance(mid, haulFrames) < 7;
  const support = falloff(distance(s, haulFrames), 16);
  const dock = distance(mid, docks) < 19;
  const lamp = distance(mid, docks) < 10;
  const pool = falloff(distance(s, docks), 38);
  const cut = side < 0 ? s : s + 87;
  const slip = falloff(distance(cut, [185, 517, 586]), 16);
  const band = falloff(distance(cut, [93, 164, 299, 317, 468, 603, 672]), 44);
  const lode = 14.5 + 6 * band + 5.2 * slip - 2 * pool;
  const fall = 1.1 + 4.3 * falloff(distance(cut, [76, 182, 373, 564, 659]), 62);
  const rock = w + 1.32 + 0.52 * (1 - support) - 0.22 * slip;
  const flood = tint(0x265150, 0xbff3d8, pool);
  const steel = brace ? 0xb4804b : 0x245352;
  const retaining = distance(mid, docks) < 17;
  const masonry = retaining ? "concrete" : "tunnel";

  // Work lights rake the face of the cut; little of that light reaches the crown.
  const wash = (stone: number, strength: number) =>
    tint(stone, 0x85a69a, pool * strength);
  const ore = wash(tint(0x6b4740, 0xb37c55, fall / 5.4), 0.38);
  const shelf = wash(tint(0x57494b, 0x8e6549, band), 0.62);
  const vein = wash(tint(0x4a5353, 0x63877a, Math.min(1, band + slip)), 0.52);
  const shoulder = wash(tint(0x6b5550, 0xa57a5a, band), 0.21);
  const crown = tint(0x48424a, 0x6e5c4d, support);
  return [
    [w + toe, 4, 0x152e33, 0x456360, "edge"],
    [rock - 0.7 * pool, 6, 0x283933, dock ? 0xe18b4d : 0x795635],
    [rock, 8.6, 0x131f26, flood],
    [
      rock - 0.65,
      9.5,
      lamp ? 0xb8fff5 : 0x0b2427,
      lamp ? 0x74e1d3 : steel,
      lamp ? "light" : "edge",
    ],
    [
      rock,
      lode,
      retaining ? 0x894026 : shelf,
      retaining ? 0xd1883f : ore,
      masonry,
    ],
    [
      rock - 0.7,
      lode + fall,
      retaining ? 0x1c4145 : shelf,
      lamp ? 0x83dbc7 : vein,
      retaining ? "light" : "tunnel",
    ],
    [
      rock - 0.4,
      lode + fall + 0.8 + band * 1.9,
      retaining ? steel : 0xcc9554,
      retaining ? 0x956236 : 0x6e4937,
      masonry,
    ],
    [rock + 0.1, 32 + 3 * slip - 2 * band, ore, shoulder, "tunnel"],
    [w + 0.45, 40, retaining ? 0xd98949 : shoulder, 0x48414a, masonry],
    [
      w * (0.36 + 0.32 * band),
      40.2 + (1 - support) * 2.8,
      brace ? 0x805638 : 0x4e4045,
      tint(0x635655, 0x7c624d, band),
      "tunnel",
    ],
    [
      0,
      40.1 + (1 - support) * 4.4,
      tint(0x52484a, 0x77614e, band),
      crown,
      "tunnel",
    ],
  ];
};

const freightBeams = [0, 54, 80, 175, 219, 324, 395, 438, 490, 563];
const dispatch = [
  [116, 281, 466],
  [36, 193, 367, 523],
];
const dockLamps = [
  [13, 69, 197, 312, 345, 404, 540],
  [103, 134, 241, 289, 419, 479],
];

export const freightUnderpass: Section = (w, side, s, mid) => {
  const index = side < 0 ? 0 : 1;
  const beam = distance(mid, freightBeams) < 5;
  const room = distance(mid, dispatch[index]) < 22;
  const lamp = distance(mid, dockLamps[index]) < 12;
  const window = distance(mid, dispatch[index]);
  const glass = room && window < 18 && (window < 6 || window > 11);
  const cold = falloff(distance(s, dockLamps[index]), 34);
  const warm = falloff(distance(s, dispatch[index]), 33);
  const duct = side < 0 ? 3.2 : 7.6;
  const pocket = Math.min(1, distance(s, freightBeams) / 8);
  const web = w + 1.2 + 1.8 * pocket;
  const soffit = 16.2 + 3.5 * pocket;
  const cornice = tint(0x56628e, 0x94d8ea, cold);
  const shutter = tint(0x4c6388, 0xc76c49, warm);
  const bridge = Math.max(0, Math.min(1, (warm - 0.26) * 4));
  const recess = web - (web - w - 0.65) * bridge;
  const cobalt = tint(0x1c2a48, 0x6799ba, cold);
  return [
    [w + toe, 4, 0x0f1729, 0x543653, "edge"],
    [recess, 5.5, room ? 0x743347 : 0x536386, 0x162139, "edge"],
    [
      recess,
      8.6,
      0x102039,
      beam ? 0xb15b70 : shutter,
      room ? "light" : "concrete",
    ],
    [
      recess + 0.7 * bridge,
      10.65,
      glass ? 0xf79b42 : cobalt,
      glass ? 0xffedbe : 0x223653,
      glass ? "light" : "edge",
    ],
    [w + 0.35, 12, 0x192139, beam ? 0xb04459 : cornice, "edge"],
    [w + 0.5, 16, beam ? 0xb46572 : cornice, beam ? 0x663141 : 0x2c324d],
    [
      duct + 2.5 - pocket,
      soffit,
      beam ? 0x732f48 : 0x1d273b,
      beam ? 0x421f36 : cobalt,
      "light",
    ],
    [duct + 1.15, 16, 0x131a29, 0x657991, "edge"],
    [
      duct - 0.25,
      16,
      lamp ? 0xa3d7fa : 0x751f3b,
      lamp ? 0xd8faff : 0x90344e,
      lamp ? "light" : "edge",
    ],
    [duct - 1.65 + pocket, soffit, beam ? 0x834354 : cornice, 0x19253a, "edge"],
    [0, soffit, beam ? 0x9e425d : cobalt, beam ? 0x56263b : 0x1e2338, "light"],
  ];
};
