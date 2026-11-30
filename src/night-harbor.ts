import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { industrialSite, industrialMeshes } from "./industrial-site.ts";
import { addNightDockHoist } from "./night-dock-hoist.ts";

export const NIGHT_HARBOR_SEA = -16;
export const NIGHT_HARBOR_QUAY = NIGHT_HARBOR_SEA + 6;

/** Shared basin geometry for the visible harbor and the terrain's base layer. */
export function createNightHarborBasin(track: Track) {
  const f = track.frame(0.723 * track.length);
  const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const reachFrame = track.frame(0.858 * track.length);
  const reachForward = new THREE.Vector3(
    reachFrame.tangent.x,
    0,
    reachFrame.tangent.z,
  ).normalize();
  const reachRight = new THREE.Vector3(reachForward.z, 0, -reachForward.x);
  const apronFrame = track.frame(0.905 * track.length);
  const apronForward = new THREE.Vector3(
    apronFrame.tangent.x,
    0,
    apronFrame.tangent.z,
  ).normalize();
  const apronRight = new THREE.Vector3(apronForward.z, 0, -apronForward.x);
  return {
    center: f.p.clone().addScaledVector(right, -160),
    right,
    forward,
    width: 1200,
    depth: 2600,
    reach: {
      center: reachFrame.p.clone().addScaledVector(reachRight, -320),
      right: reachRight,
      forward: reachForward,
      width: 340,
      depth: 1660,
    },
    apron: {
      center: apronFrame.p.clone().addScaledVector(apronRight, -150),
      right: apronRight,
      forward: apronForward,
      width: 330,
      depth: 560,
    },
  };
}

/** Apply to the harbor BASE, before its existing road grading and cell clearance. */
export function nightHarborBaseHeight(
  basin: ReturnType<typeof createNightHarborBasin>,
  x: number,
  z: number,
  base: number,
) {
  const dx = x - basin.center.x,
    dz = z - basin.center.z;
  const across = Math.abs(dx * basin.right.x + dz * basin.right.z);
  const along = Math.abs(dx * basin.forward.x + dz * basin.forward.z);
  const shore = Math.max(across - basin.width / 2, along - basin.depth / 2);
  const rdx = x - basin.reach.center.x,
    rdz = z - basin.reach.center.z;
  const reachEdge = Math.max(
    Math.abs(rdx * basin.reach.right.x + rdz * basin.reach.right.z) -
      basin.reach.width / 2,
    Math.abs(rdx * basin.reach.forward.x + rdz * basin.reach.forward.z) -
      basin.reach.depth / 2,
  );
  const adx = x - basin.apron.center.x,
    adz = z - basin.apron.center.z;
  const apronEdge = Math.max(
    Math.abs(adx * basin.apron.right.x + adz * basin.apron.right.z) -
      basin.apron.width / 2,
    Math.abs(adx * basin.apron.forward.x + adz * basin.apron.forward.z) -
      basin.apron.depth / 2,
  );
  const weight =
    1 -
    THREE.MathUtils.smoothstep(Math.min(shore, reachEdge, apronEdge), -80, 80);
  return THREE.MathUtils.lerp(
    base,
    Math.min(base, NIGHT_HARBOR_SEA - 9),
    weight,
  );
}

/** One working harbor seen from the ascending deck, crossing and bridge exit. */
export function buildNightHarbor(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const root = new THREE.Group();
  root.name = "night-harbor-basin";
  scene.add(root);
  const { box, finish } = industrialMeshes(root, textures, {
    quay: 0x617b92,
    pale: 0xbacbd1,
    dark: 0x233547,
    cargo: 0x9e446d,
    metal: 0x337f8d,
  });
  const sites = [
    industrialSite(
      track,
      environment,
      0.655,
      -1,
      360,
      190,
      560,
      0,
      NIGHT_HARBOR_QUAY,
    ),
    industrialSite(
      track,
      environment,
      0.8,
      -1,
      360,
      190,
      560,
      0,
      NIGHT_HARBOR_QUAY,
    ),
    industrialSite(
      track,
      environment,
      0.858,
      -1,
      320,
      180,
      1500,
      0,
      NIGHT_HARBOR_QUAY,
    ),
    industrialSite(
      track,
      environment,
      0.9,
      -1,
      360,
      320,
      500,
      0,
      NIGHT_HARBOR_QUAY,
    ),
    industrialSite(
      track,
      environment,
      0.905,
      -1,
      150,
      170,
      400,
      0,
      track.frame(0.905 * track.length).p.y - 1,
    ),
  ];
  for (const [i, site] of sites.entries()) {
    const { width: w, depth: d, deck, bottom } = site;
    if (i === 0) {
      // A wet repair berth: seawater occupies the open centre. Its long
      // retained shoulders intersect the seabed, rather than floating above it.
      // No upper chord or suspended piece crosses either crossing level.
      for (const x of [-1, 1]) {
        box(
          `dock-wall-${i}`,
          "pale",
          site,
          x * (w / 2 - 18),
          bottom,
          0,
          28,
          deck - bottom,
          d - 12,
        );
        box(
          `rail-${i}`,
          "metal",
          site,
          x * (w / 2 - 18),
          deck,
          0,
          3,
          1,
          d - 12,
        );
      }
      box(
        `dock-head-foundation-${i}`,
        "quay",
        site,
        0,
        bottom,
        d / 2 - 22,
        w - 18,
        deck - bottom,
        32,
      );
      box(`dock-head-${i}`, "pale", site, 0, deck, d / 2 - 22, w - 18, 30, 32);
      box(
        `dock-head-roof-${i}`,
        "dark",
        site,
        0,
        deck + 30,
        d / 2 - 22,
        w - 12,
        3,
        38,
      );
      // Functional stepped hull blocks make the long empty repair bed legible.
      box(
        `hull-keel-${i}`,
        "metal",
        site,
        0,
        NIGHT_HARBOR_SEA - 6,
        -18,
        44,
        7,
        d * 0.62,
      );
      box(
        `hull-body-${i}`,
        "quay",
        site,
        0,
        NIGHT_HARBOR_SEA + 1,
        -18,
        60,
        12,
        d * 0.53,
      );
      box(
        `hull-deck-${i}`,
        "pale",
        site,
        0,
        NIGHT_HARBOR_SEA + 13,
        -18,
        56,
        2,
        d * 0.49,
      );
      box(
        `hull-superstructure-${i}`,
        "dark",
        site,
        0,
        NIGHT_HARBOR_SEA + 15,
        d * 0.12,
        32,
        13,
        46,
      );
    } else if (i === 1) {
      box("freight-quay", "quay", site, 0, bottom, 0, w, deck - bottom, d);
      box("freight-apron", "dark", site, 0, deck, 0, w - 6, 0.8, d - 6);
      box("transfer-hall", "pale", site, 38, deck + 0.8, 0, 82, 28, d - 48);
      box(
        "transfer-hall-roof",
        "dark",
        site,
        38,
        deck + 28.8,
        0,
        88,
        3,
        d - 40,
      );
      box("loading-spine", "metal", site, -20, deck + 0.8, 0, 24, 8, d - 30);
      for (const z of [-190, -95, 0, 95, 190]) {
        box(
          "cargo-transfer-bay",
          "cargo",
          site,
          -60,
          deck + 0.8,
          z,
          42,
          15,
          66,
        );
        box("transfer-link", "pale", site, -28, deck + 0.8, z, 22, 5, 12);
      }
    } else if (i === 2) {
      box(
        "connected-transfer-quay",
        "quay",
        site,
        0,
        bottom,
        0,
        w,
        deck - bottom,
        d,
      );
      box(
        "connected-transfer-apron",
        "dark",
        site,
        0,
        deck,
        0,
        w - 6,
        0.8,
        d - 6,
      );
      box(
        "continuous-freight-header",
        "metal",
        site,
        0,
        deck + 0.8,
        0,
        22,
        6,
        d - 30,
      );
      for (const z of [-620, -310, 0, 310, 620]) {
        box(
          "quayside-freight-hall",
          "pale",
          site,
          45,
          deck + 0.8,
          z,
          68,
          28,
          210,
        );
        box(
          "quayside-freight-roof",
          "dark",
          site,
          45,
          deck + 28.8,
          z,
          72,
          3,
          216,
        );
        box(
          "cargo-loading-bay",
          "cargo",
          site,
          -44,
          deck + 0.8,
          z,
          64,
          18,
          170,
        );
      }
    } else if (i === 4) {
      // The descending camera sees the marshalling apron, quay edge and
      // terminal base together. Retained terraces bear on the actual sea bed;
      // this is occupied terminal ground, not a floating upper-deck wing.
      const low = NIGHT_HARBOR_QUAY;
      const middle = (low + deck) / 2;
      box("apron-seawall-low", "quay", site, 0, bottom, 0, w, low - bottom, d);
      box(
        "apron-seawall-middle",
        "pale",
        site,
        15,
        low,
        0,
        140,
        middle - low,
        d,
      );
      box(
        "apron-seawall-upper",
        "quay",
        site,
        30,
        middle,
        0,
        110,
        deck - middle,
        d,
      );
      box(
        "freight-marshalling-apron",
        "dark",
        site,
        30,
        deck,
        0,
        108,
        0.8,
        d - 4,
      );
      for (const z of [-140, -70, 0, 70, 140]) {
        box("marshalling-cargo", "cargo", site, 30, deck + 0.8, z, 32, 12, 54);
        box(
          "marshalling-service-header",
          "pale",
          site,
          65,
          deck + 0.8,
          z,
          14,
          5,
          54,
        );
      }
    } else {
      box("terminal-quay", "quay", site, 0, bottom, 0, w, deck - bottom, d);
      box("terminal-apron", "dark", site, 0, deck, 0, w - 8, 0.6, d - 8);
      // A terraced freight interchange terminates the high-deck sightline.
      // Its lifting spine rises FROM the quay; every setback bears on a wider
      // occupied mass. The bridge itself remains completely open.
      for (const x of [-65, 65]) {
        box("terminal-hall", "pale", site, x, deck, 0, 100, 90, 240);
        box("terminal-hall-roof", "dark", site, x, deck + 90, 0, 106, 4, 246);
        for (const z of [-84, 0, 84]) {
          box("loading-door", "dark", site, x, deck + 3, z, 101, 34, 34);
          box("door-lintel", "cargo", site, x, deck + 37, z, 102, 6, 36);
        }
      }
      box(
        "terminal-upper-transfer",
        "pale",
        site,
        0,
        deck + 90,
        30,
        140,
        125,
        160,
      );
      box("terminal-upper-roof", "dark", site, 0, deck + 215, 30, 146, 5, 166);
      for (const x of [-48, 48]) {
        box("cargo-lift-rib", "metal", site, x, deck + 90, -52, 14, 130, 24);
        box("transfer-intake", "dark", site, x, deck + 120, 30, 45, 22, 161);
      }
      box("terminal-cargo-lift", "metal", site, 0, deck, 80, 42, 350, 46);
      box("terminal-lift-track", "dark", site, 0, deck, 55, 12, 326, 3);
      box("terminal-control", "pale", site, 0, deck + 326, 80, 58, 24, 62);
      box(
        "terminal-control-window",
        "dark",
        site,
        0,
        deck + 333,
        80,
        59,
        10,
        63,
      );
      box("terminal-control-cap", "cargo", site, 0, deck + 350, 80, 64, 7, 68);
    }
  }
  root.userData.foundations = sites;
  finish();
  // Two rooted cargo-hoist portals belong to the continuous waterfront, not
  // the bridge. Quiet haze colours preserve their distant silhouettes without
  // turning the nearby terminal into a pasted-on unfogged tower.
  const hoists = new THREE.Group();
  hoists.name = "night-waterfront-hoists";
  root.add(hoists);
  const haze = new THREE.Color(track.config.fog);
  const colors = Object.fromEntries(
    Object.entries({
      pier: 0x476875,
      frame: 0x152538,
      workingSteel: 0x4d6f7d,
      cap: 0x925b55,
      glass: 0xdba76a,
    }).map(([name, color]) => [
      name,
      new THREE.Color(color).lerp(haze, 0.29).getHex(),
    ]),
  );
  const crane = industrialMeshes(hoists, textures, colors, false);
  const quay = sites[2];
  for (const [z, height] of [
    [-500, 490],
    [290, 580],
  ]) {
    const crown = quay.deck + height;
    const working = z === 290;
    const frame = working ? "workingSteel" : "frame";
    for (const x of [-58, 58]) {
      crane.box("hoist-leg", frame, quay, x, quay.deck, z, 23, height, 44);
      crane.box("hoist-foot", "pier", quay, x, quay.deck, z, 41, 46, 68);
    }
    crane.box("portal-head", frame, quay, -9, crown - 18, z + 15, 154, 41, 82);
    crane.box(
      "counterweight",
      "cap",
      quay,
      -19,
      crown + 30,
      z + 45,
      55,
      31,
      57,
    );
    if (working) {
      environment.animateLandmark = addNightDockHoist(
        hoists,
        crane,
        quay,
        z,
        crown,
        haze,
      );
    } else {
      crane.box(
        "loader-boom",
        "frame",
        quay,
        -19,
        crown + 7,
        z - 71,
        36,
        24,
        213,
      );
      crane.box(
        "lift-cable",
        "frame",
        quay,
        -19,
        crown - 100,
        z - 153,
        5,
        110,
        5,
      );
      crane.box(
        "cargo-spreader",
        "pier",
        quay,
        -19,
        crown - 111,
        z - 153,
        48,
        11,
        23,
      );
    }
    crane.box("operator-cab", "pier", quay, 44, crown - 64, z - 11, 49, 42, 68);
    crane.box("cab-glazing", "glass", quay, 44, crown - 52, z - 11, 50, 18, 69);
  }
  crane.box("quay-coping", "pier", quay, 86, quay.deck, 0, 8, 4, 1490);
  crane.finish();
  for (const child of hoists.children) {
    if (child.name.startsWith("glass:")) {
      const glazing = child as THREE.Mesh<
        THREE.BufferGeometry,
        THREE.MeshLambertMaterial
      >;
      glazing.material.emissive.setHex(0x684321);
    }
  }
  root.userData.bodies.push(...hoists.userData.bodies);
  return root;
}
