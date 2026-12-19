import * as THREE from "three";
import { applyArchitectureInstanceUV } from "./architecture-uv.ts";
import { terrainFooting } from "./terrain-footprint.ts";
import {
  placeStations,
  coastYardStations,
  coastSlipwayStation,
  createCoastQuayProfile,
} from "./coast-solar-landform.ts";
import { buildSolarCollectorHillside } from "./solar-collector-hillside.ts";
import { buildSolarThermalReceiver } from "./solar-thermal-receiver.ts";
import { buildCoastInstituteSlipway } from "./coast-institute-slipway.ts";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";

type InstituteBox = (
  x: number,
  y: number,
  z: number,
  width: number,
  height: number,
  depth: number,
  material: "base" | "wall" | "roof" | "panel" | "glass" | "accent",
) => void;

function buildInstituteFront(box: InstituteBox, bottom: number) {
  box(-10, bottom / 2, 0, 100, -bottom, 83, "base");
  box(-27, 9, 4, 68, 18, 70, "wall");
  box(9, 7.5, -6, 3, 15, 54, "panel");
  box(-9, 7.5, -32, 38, 14, 2, "panel");
  // Ceramic overhang shades a recessed entrance that turns the end wall.
  box(4, 17.5, -2, 59, 4, 77, "panel");
  box(4, 20, -2, 60, 2, 78, "wall");
  box(4, 21.4, -40, 60, 1.2, 2, "accent");
  for (const z of [-37, 29]) box(30, 8.5, z, 4, 17, 4, "wall");
  box(-17, 32, 10, 67, 22, 54, "wall");
  box(17, 32, 7, 1, 9, 46, "glass");
  box(-13, 32, -17.3, 58, 9, 0.7, "glass");
  box(-18, 44, 12, 72, 2, 62, "roof");
}

function buildInstituteAnnex(box: InstituteBox, bottom: number) {
  box(-20, bottom / 2, 0, 92, -bottom, 88, "base");
  box(-18, 11, 4, 84, 22, 70, "wall");
  box(-11, 10, -32, 66, 14, 1.5, "panel");
  box(24.5, 10, -11, 1, 14, 41, "panel");
  for (const x of [-41, -19, 3, 25]) box(x, 10.5, -38, 3, 21, 3.5, "wall");
  box(-9, 22, -18, 82, 4, 52, "panel");
  box(-9, 24.8, -18, 82, 1.6, 52, "accent");
  box(-30, 34, 12, 60, 19, 56, "wall");
  box(-25, 34, -16.4, 48, 8, 0.8, "glass");
  box(0.4, 34, 6, 0.8, 8, 45, "glass");
  box(-30, 44, 12, 62, 1.5, 58, "roof");
}

/** Buildings are grounded in the existing landform. Nothing here changes a race surface. */
export function buildCoastSolarPlaces(
  parent: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const coast = track.config.name === "PALM BREAKER";
  if (!coast && track.config.name !== "SOLAR ARRAY") return;
  const quayHeight = coast ? createCoastQuayProfile(track) : null;
  const root = new THREE.Group();
  root.name = coast ? "headland-and-shipyard" : "collector-landscape";
  parent.add(root);
  const colors = coast
    ? {
        wall: 0xffe4bd,
        base: 0x7e8a78,
        roof: 0x76b5a8,
        glass: 0x378d98,
        accent: 0xdf7965,
        panel: 0x345b62,
      }
    : {
        wall: 0xd0bc9a,
        base: 0x92775e,
        roof: 0x43515a,
        glass: 0x526e77,
        accent: 0xab5334,
        panel: 0x253e51,
      };
  type Material = keyof typeof colors;
  const materials = {
    concrete: new THREE.MeshLambertMaterial({
      map: textures.concrete,
      flatShading: true,
    }),
    paint: new THREE.MeshLambertMaterial({
      map: textures.paint,
      flatShading: true,
    }),
    facade: new THREE.MeshLambertMaterial({
      map: textures.facade,
      flatShading: true,
    }),
  };
  const batches = new Map<
    string,
    {
      material: keyof typeof materials;
      matrices: THREE.Matrix4[];
      colors: THREE.Color[];
      geometry: THREE.BufferGeometry;
    }
  >();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const drum = new THREE.CylinderGeometry(0.5, 0.5, 1, 14);
  const transform = new THREE.Object3D();
  const sites: {
    name: string;
    u: number;
    center: number[];
    right: number[];
    forward: number[];
    width: number;
    depth: number;
    floor: number;
    bottom: number;
  }[] = [];
  const rejected: string[] = [];

  function site(
    name: string,
    u: number,
    side: number,
    setback: number,
    width: number,
    depth: number,
    branch = 0,
    marine = false,
    openCourt = false,
  ) {
    const f = track.frame(u * track.length, branch);
    const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    const center = f.p
      .clone()
      .addScaledVector(right, side * (f.width + setback + width / 2));
    // Full oriented rectangle against every route, including the other fork.
    if (
      !environment.terrain.samples.every((r) => {
        const delta = r.p.clone().sub(center);
        const x = Math.max(0, Math.abs(delta.dot(right)) - width / 2);
        const z = Math.max(0, Math.abs(delta.dot(forward)) - depth / 2);
        return Math.hypot(x, z) > r.width + 8;
      })
    ) {
      rejected.push(name);
      return;
    }
    const { substrate, surface } = terrainFooting(
      environment.terrain,
      center,
      right,
      forward,
      width,
      depth,
    );
    // A harbour quay follows the shore-to-receiving grade, never the race
    // launch hump. Its thick adjoining segments therefore meet continuously.
    const floor = marine ? quayHeight!(u) : surface + 0.5;
    const bottom = substrate - 2;
    sites.push({
      name,
      u,
      center: center.toArray(),
      right: right.toArray(),
      forward: forward.toArray(),
      width,
      depth,
      floor,
      bottom,
    });
    const yaw = Math.atan2(forward.x, forward.z);
    const box = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      material: Material,
      geometry: THREE.BufferGeometry = cube,
    ) => {
      transform.position
        .copy(center)
        .addScaledVector(right, x)
        .addScaledVector(forward, z)
        .setY(floor + y);
      transform.rotation.set(0, yaw, 0);
      transform.scale.set(w, h, d);
      transform.updateMatrix();
      const family: keyof typeof materials =
        material === "base" || material === "wall"
          ? "concrete"
          : material === "glass"
            ? "facade"
            : "paint";
      const anchor = coast ? transform.position : center;
      const key = `${geometry.id}:${family}:${Math.floor(anchor.x / 256)}:${Math.floor(anchor.z / 256)}`;
      if (!batches.has(key))
        batches.set(key, {
          material: family,
          matrices: [],
          colors: [],
          geometry,
        });
      batches.get(key)!.matrices.push(transform.matrix.clone());
      batches.get(key)!.colors.push(new THREE.Color(colors[material]));
    };
    if (marine) {
      // The two receiving moles stand on actual seabed-bearing caissons.
      for (const x of [-width * 0.32, width * 0.32])
        for (const z of [-depth * 0.35, depth * 0.35])
          box(x, (bottom - floor) / 2, z, 7, floor - bottom, 9, "base");
      box(0, -2, 0, width, 4, depth, "wall");
    } else if (!openCourt) {
      // Filled retaining volume, not a plate floating above a slope.
      box(0, (bottom - floor) / 2, 0, width, floor - bottom, depth, "base");
    }
    return { box, center, yaw, floor, bottom, near: -side, width, depth };
  }

  if (coast) {
    // Three connected-length terraces make a hillside town, with an inhabited
    // lower gallery and receding quiet masses rather than a parade of roofs.
    for (const [i, u] of placeStations(0.477, 0.685, 0.008).entries()) {
      const precinct = u > 0.545 && u < 0.642;
      const s = site(
        `HEADLAND ${i}`,
        u,
        -1,
        precinct ? 20 : i >= 23 ? 30 : 15,
        precinct ? 142 : 84,
        102,
        0,
        false,
        precinct,
      );
      if (!s) continue;
      const { box } = s;
      if (precinct) {
        if (i === 10) {
          buildInstituteFront(box, s.bottom - s.floor);
        }
        if (i === 13) {
          buildInstituteAnnex(box, s.bottom - s.floor);
        } else if (u > 0.57 && u < 0.61) {
          box(
            -43,
            (s.bottom - s.floor) / 2,
            0,
            50,
            s.floor - s.bottom,
            82,
            "base",
          );
          box(-43, 18, 0, 50, 36, 82, "wall");
          // A terraced hotel with a rounded dining prow and ribbon brows.
          box(-24, 16, 0, 24, 24, 73, "wall", drum);
          for (const y of [9, 19, 29]) {
            box(-23.8, y, 0, 26, 4.2, 76, "glass", drum);
            box(-23.2, y + 3, 0, 31, 1.45, 81, "accent", drum);
            box(-23, y + 4, 0, 31.5, 0.65, 81.5, "wall", drum);
          }
          box(-43, 37, 0, 54, 2, 86, "roof");
          if (i % 2 === 0) {
            box(-53, 48, 0, 31, 22, 30, "wall");
            box(-54, 61, 0, 21, 6, 21, "wall");
            for (const z of [-7, 0, 7]) box(-37, 47, z, 1, 17, 2.5, "glass");
          }
          box(-9, 9, 0, 18, 2, 86, "accent");
          for (const z of [-33, 0, 33]) box(-1, 4, z, 3, 8, 4, "wall");
        }
        if (i === 19) {
          box(
            45,
            (s.bottom - s.floor) / 2,
            0,
            52,
            s.floor - s.bottom,
            48,
            "base",
          );
          // One lift core and a sea-facing cantilevered balcony, not a roofed gate.
          box(28, 20, 0, 18, 40, 26, "wall");
          box(62, 20, 0, 4, 40, 12, "wall");
          box(45, 42, 0, 52, 4, 48, "accent");
          box(29, 50, 0, 26, 12, 32, "glass");
          box(29, 57, 0, 32, 2, 38, "roof");
          box(69, 46, 0, 2, 2, 48, "wall");
          for (const z of [-23, 23]) box(45, 46, z, 52, 2, 1, "glass");
        }
        continue;
      }
      box(0, 2, 0, 84, 4, s.depth, "wall");
      box(21, 6, 0, 39, 8, s.depth - 5, "roof");
      box(39, 6, 0, 1.2, 4, s.depth - 9, "glass");
      box(-20, 15, 0, 39, 26, s.depth - 16, "wall");
      box(-20, 29, 0, 44, 2, s.depth - 10, "roof");
      box(-1, 18, 0, 1.2, 6, s.depth - 23, "glass");
      // Deep loggia with roof slab and real piers.
      box(20, 11, 0, 42, 2, s.depth - 5, "wall");
      for (const z of [-s.depth * 0.39, 0, s.depth * 0.39])
        box(37, 5, z, 3, 10, 3, "wall");
    }
    // A working slipway at the cliff edge leads to a grounded sea wall. The
    // race jump stays entirely open; dock ribs flank, never overlay, its deck.
    const yardStations = coastYardStations();
    const slipU = coastSlipwayStation();
    for (const [i, u] of yardStations.entries()) {
      const mouth = Math.abs(u - slipU) < 0.008;
      const hall = !mouth && (u < 0.711 || (u > 0.751 && u < 0.769));
      const marine = u >= 0.785;
      const s = site(
        `SHIPYARD ${i}`,
        u,
        1,
        17 + 15 * THREE.MathUtils.smoothstep(u, 0.765, 0.785),
        mouth && u !== slipU ? 26 : hall ? 68 : 36,
        78,
        0,
        marine,
      );
      if (!s) continue;
      const { box, near } = s;
      if (marine) {
        // Keep the launch lane open all the way to the terminal. The fins sit
        // below deck level, clear of the departing liner's wing tips.
        box(0, 1, 0, s.width, 2, 78, "panel");
        box(8, 2.2, 0, 7, 0.4, 78, "roof");
        box(-17, 2.35, 0, 2, 0.7, 78, "accent");
        for (const z of [-18, 12]) box(-16, -5, z, 5, 11, 6, "panel");
        continue;
      }
      box(0, 1, 0, s.width, 2, 78, "roof");
      if (hall) {
        box(-near * 14, 15, 0, 33, 28, 66, "wall");
        box(-near * 14, 30, 0, 39, 3, 72, "roof");
        box(near * 4, 12, 0, 1, 20, 46, "glass");
      } else {
        if (u < 0.711 || u > 0.751) {
          box(-near * 12, 6, 0, 6, 10, 78, "wall");
          box(-near * 12, 12, 0, 8, 2, 78, "accent");
        }
        for (const z of [-29, 0, 29]) box(near * 11, 5, z, 5, 8, 9, "wall");
      }
    }
    const slipSite = sites.find(
      (site) => site.name.startsWith("SHIPYARD") && site.u === slipU,
    )!;
    buildCoastInstituteSlipway(root, track, textures, environment, {
      u: slipSite.u,
      height: slipSite.floor + 2,
    });
  } else {
    buildSolarCollectorHillside(root, track, textures, environment);
    const landing = site("RECEIVING STATION", 0.698, -1, 30, 145, 135);
    if (landing) {
      const { box } = landing;
      box(0, 3, 0, 145, 6, 135, "roof");
      box(-15, 28, 12, 112, 44, 106, "wall");
      box(-15, 52, 12, 116, 5, 112, "roof");
      box(3, 23, -42, 90, 29, 4, "panel");
      box(25, 38, -48, 78, 5, 19, "accent");
      box(25, 41, -48, 78, 1, 19, "wall");
      box(42, 19, -46, 4, 31, 5, "wall");
      box(42, 32, 16, 2, 11, 101, "panel");
      box(46, 40, 16, 8, 4, 106, "accent");
      for (const z of [-29, 0, 29, 58]) {
        box(44, 25, z, 6, 37, 3, "wall");
      }
      buildSolarThermalReceiver(root, environment, landing);
    }
    const receivingYard = site("ARRAY FEEDERS", 0.715, -1, 30, 104, 115);
    if (receivingYard) {
      const { box } = receivingYard;
      box(0, 2, 0, 104, 4, 115, "roof");
      box(-22, 12, 0, 44, 16, 111, "wall");
      for (const z of [-38, 0, 38]) {
        box(18, 13, z, 32, 18, 23, "panel");
        box(18, 24, z, 34, 4, 25, "accent");
      }
    }
    // Readable connected process volumes: low exchanger plinth, tall pressure
    // house, transfer gallery and grounded transmission shoulders.
    const processStations = [
      0.177,
      0.367,
      ...placeStations(0.749, 0.928, 0.006),
    ];
    const transmissionU = processStations.reduce((a, b) =>
      Math.abs(a - 0.9) < Math.abs(b - 0.9) ? a : b,
    );
    for (const [i, u] of processStations.entries()) {
      const process = u < 0.81;
      const pressureHouse =
        u < 0.4 || (u > 0.76 && u < 0.766) || (u > 0.797 && u < 0.803);
      const s = site(
        `PROCESS ${i}`,
        u,
        -1,
        u > 0.89 && u < 0.91 ? 34 : 18,
        process ? 80 : 36,
        80,
        i === 1 ? -1 : 0,
      );
      if (!s) continue;
      const { box, near } = s;
      if (u >= 0.749 && !pressureHouse && process) {
        box(0, 2, 0, 80, 4, s.depth, "base");
        if (u < 0.76) {
          box(-11, 12, 0, 49, 16, 62, "panel");
          box(-11, 25, -5, 50, 10, 52, "glass");
          box(-4, 31, -5, 70, 5, 62, "wall");
          box(22, 28, -35, 16, 2, 6, "accent");
          for (const z of [-29, 19]) box(21, 16, z, 4, 26, 4, "wall");
        } else if (u < 0.78) {
          const h = u < 0.77 ? 28 : 41;
          box(-9, h / 2 + 4, 0, 52, h, 52, "wall", drum);
          box(-9, h + 4, 0, 55, 5, 55, "accent", drum);
          box(-9, h + 8, 0, 47, 3, 47, "roof", drum);
        } else {
          for (const z of [-22, 22]) {
            box(-16, 13, z, 32, 18, 18, "roof");
            box(-16, 23, z, 34, 3, 19, "wall");
          }
        }
        for (const z of [-27, 27]) box(30, 8, z, 8, 8, 9, "roof");
        box(30, 13, 0, 6, 5, s.depth, "accent");
      } else if (process) {
        box(0, 8, 0, 80, 16, s.depth, "wall");
        box(near * 27, 20, 0, 21, 8, s.depth - 4, "roof");
        box(near * 38, 20, 0, 1, 4, s.depth - 10, "glass");
        if (pressureHouse) {
          box(-near * 17, 33, 0, 41, 50, s.depth, "wall");
          box(-near * 17, 59, 0, 45, 3, s.depth, "roof");
          for (const z of [-s.depth * 0.32, s.depth * 0.32]) {
            box(near * 10, 36, z, 8, 40, 9, "accent");
            box(0, 55, z, 64, 4, 9, "roof");
          }
        }
      } else {
        // The same transfer spine survives the rock passage at low level, then
        // emerges beside one transmission station. It does not become a hall.
        box(0, 3, 0, 36, 6, 80, "wall");
        box(-near * 9, 8, 0, 8, 4, 80, "accent");
        box(near * 9, 7, 0, 6, 2, 80, "roof");
        if (u > 0.81 && u < 0.828) {
          const vent = u > 0.82;
          box(-4, 17, 0, 27, 24, 58, "panel");
          box(-4, 30, 0, 28, 4, 61, "roof");
          if (vent) {
            box(-4, 42, -7, 24, 21, 33, "wall");
            box(-4, 47, -8, 25, 7, 34, "glass");
            box(-4, 55, -8, 31, 5, 41, "accent");
          } else {
            for (const z of [-17, 17]) box(11, 18, z, 4, 24, 7, "wall");
          }
        }
        if (u > 0.874 && u < 0.894) {
          box(-10, 26, 0, 9, 38, 53, "roof");
          box(-1, 43, 0, 31, 8, 66, "wall");
          box(2, 38, 0, 26, 4, 63, "accent");
          for (const z of [-21, 21]) box(10, 24, z, 4, 30, 4, "panel");
        }
        if (u === transmissionU) {
          box(0, 37, 0, 12, 68, 12, "wall");
          box(0, 72, 0, 34, 5, 10, "accent");
          box(0, 69, 0, 30, 1, 8, "panel");
        }
      }
    }
  }
  const attachedMaterials = new Set<THREE.Material>();
  for (const { material, matrices, colors, geometry } of batches.values()) {
    const mesh = new THREE.InstancedMesh(
      geometry,
      materials[material],
      matrices.length,
    );
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, colors[i]);
    });
    if (geometry === cube) applyArchitectureInstanceUV(mesh, material);
    attachedMaterials.add(mesh.material);
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  cube.dispose();
  if (![...batches.values()].some((batch) => batch.geometry === drum))
    drum.dispose();
  for (const material of Object.values(materials))
    if (!attachedMaterials.has(material)) material.dispose();
  root.userData.sites = sites;
  root.userData.rejectedSites = rejected;
  return root;
}
