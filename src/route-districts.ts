import * as THREE from "three";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { scenicBatch, siteFrame } from "./scenic-site.ts";
import { nightGlazing } from "./night-glazing.ts";
import { buildFrontage } from "./district-frontages.ts";
import { terrainFooting } from "./terrain-footprint.ts";

interface District {
  name: string;
  start: number;
  end: number;
  side: number;
  branch?: number;
  garden?: boolean;
}

export const ROUTE_DISTRICTS: District[][] = [
  [
    {
      name: "LIDO GARDENS",
      start: 0.112,
      end: 0.198,
      side: -1,
      garden: true,
    },
    {
      name: "PALM MARINA",
      start: 0.234,
      end: 0.278,
      side: 1,
    },
    {
      name: "BREAKWATER PROMENADE",
      start: 0.905,
      end: 0.942,
      side: 1,
      garden: true,
    },
  ],
  [
    {
      name: "MAINTENANCE SETTLEMENT",
      start: 0.476,
      end: 0.574,
      side: 1,
    },
  ],
  [
    { name: "FERRY WORKS", start: 0.055, end: 0.118, side: 1 },
    { name: "BONDED QUAY", start: 0.163, end: 0.213, side: -1 },
    {
      name: "SHIPWRIGHTS",
      start: 0.276,
      end: 0.324,
      side: -1,
      branch: -1,
    },
  ],
];

export function buildRouteDistricts(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const course = ["PALM BREAKER", "SOLAR ARRAY", "NOCTILUCENT"].indexOf(
    track.config.name,
  );
  const districts = ROUTE_DISTRICTS[course];
  const glazing =
    track.config.name === "NOCTILUCENT" ? nightGlazing(textures) : undefined;
  const root = new THREE.Group();
  root.name = "route-districts";
  parent.add(root);
  const cells = new Map<string, ReturnType<typeof scenicBatch>>();
  const road = environment.terrain.samples;
  const footprints = [];
  function clearFootprint(
    center: THREE.Vector3,
    right: THREE.Vector3,
    forward: THREE.Vector3,
    width: number,
    depth: number,
  ) {
    return road.every((f) => {
      const dx = f.p.x - center.x,
        dz = f.p.z - center.z;
      const x = Math.abs(dx * right.x + dz * right.z) - width / 2;
      const z = Math.abs(dx * forward.x + dz * forward.z) - depth / 2;
      return Math.hypot(Math.max(0, x), Math.max(0, z)) > f.width + 8;
    });
  }

  for (const district of districts) {
    const length = (district.end - district.start) * track.landReferenceLength;
    const bays = Math.ceil(length / 52);
    let accepted = 0;
    for (let i = 0; i < bays; i++) {
      // Service courts split long rows into groups of two or three buildings.
      if (i % 5 === 3 && i !== bays - 1) continue;
      const rhythm = (i + course + districts.indexOf(district)) % 4;
      const crestWorkshop = district.name === "FERRY WORKS" && i === bays - 1;
      const u = crestWorkshop
        ? 0.125
        : district.start + ((i + 0.5) / bays) * (district.end - district.start);
      const f = track.frame(u * track.length, district.branch || 0);
      const forward = new THREE.Vector3(
        f.tangent.x,
        0,
        f.tangent.z,
      ).normalize();
      const right = new THREE.Vector3(forward.z, 0, -forward.x);
      const yaw = Math.atan2(forward.x, forward.z);
      const upperFerry = district.name === "FERRY WORKS" && u >= 0.099;
      const width = upperFerry ? 16 : 34;
      const depth = Math.min(
        upperFerry ? (crestWorkshop ? 24 : 30) : [42, 30, 36, 26][rhythm],
        (length / bays) * 0.84,
        district.name === "LIDO GARDENS" && i < 3 ? 26 : Infinity,
        district.name === "BONDED QUAY" && i < 2 ? 21 : Infinity,
      );
      // Setbacks open and close around each district's central landmark.
      const middle = 1 - Math.abs(((i + 0.5) / bays) * 2 - 1);
      const setback = upperFerry
        ? crestWorkshop
          ? 14
          : 15 + [0, 4, 1, 3][rhythm]
        : (district.garden ? 17 : 12 + (1 - middle) * 14) +
          [0, 12, 5, 18][rhythm];
      const center = f.p
        .clone()
        .addScaledVector(
          right,
          district.side * (f.width + setback + width / 2),
        );
      if (!clearFootprint(center, right, forward, width + 10, depth + 6))
        continue;
      const heights = [-0.5, 0, 0.5].flatMap((x) =>
        [-0.5, 0, 0.5].map((z) =>
          environment.heightAt(
            center.x + right.x * x * width + forward.x * z * depth,
            center.z + right.z * x * width + forward.z * z * depth,
          ),
        ),
      );
      const { substrate, surface } = terrainFooting(
        environment.terrain,
        center,
        right,
        forward,
        width,
        depth,
      );
      const floor = Math.max(Math.max(...heights) + 0.5, surface + 0.1);
      const bottom = Math.min(...heights) - 1;

      const key = Math.floor(center.x / 256) + ":" + Math.floor(center.z / 256);
      if (!cells.has(key)) cells.set(key, scenicBatch("spill", glazing));
      const site = siteFrame(
        cells.get(key)!,
        center.clone().setY(floor),
        yaw,
        environment,
      );
      const concrete = [0xb59a78, 0x9f795b, 0x566c75][course];
      site.box(
        concrete,
        [0, (bottom - floor) / 2, 0],
        [width, floor - bottom, depth],
      );
      if (substrate < bottom) {
        const base = substrate - floor - 1;
        const lip = bottom - floor;
        const x = width / 2,
          z = depth / 2;
        for (const sign of [-1, 1]) {
          site.face(
            concrete,
            [sign * x, base, -z],
            [sign * x, base, z],
            [sign * x, lip, z],
            [sign * x, lip, -z],
          );
          site.face(
            concrete,
            [-x, base, sign * z],
            [x, base, sign * z],
            [x, lip, sign * z],
            [-x, lip, sign * z],
          );
        }
      }
      buildFrontage(site, district.name, u, width, depth, floor - bottom);
      footprints.push({
        district: district.name,
        center: center.toArray(),
        right: right.toArray(),
        forward: forward.toArray(),
        width: width + 10,
        depth: depth + 6,
        floor,
        groundMin: Math.min(...heights),
        groundMax: Math.max(...heights),
      });
      accepted++;
    }
    root.userData[district.name] = accepted;
  }

  root.userData.parts = 0;
  for (const [key, cell] of cells)
    root.userData.parts += cell.mount(root, "district-cell-" + key, textures);
  root.userData.footprints = footprints;
  return root;
}
