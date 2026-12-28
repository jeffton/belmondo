import type { Track, TrackFrame } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { vesperFrontage } from "./vesper-landscape.ts";
import { getTrackAdvertisingLayout } from "./advertising.ts";
import { vesperInterchangeReservations } from "./vesper-interchange.ts";

export interface VesperVolume {
  center: THREE.Vector3;
  right: THREE.Vector3;
  forward: THREE.Vector3;
  width: number;
  depth: number;
  bottom: number;
  top: number;
  kind?: string;
}
export type VesperBox = (
  material: string,
  center: THREE.Vector3,
  yaw: number,
  dimensions: [number, number, number],
  color: number,
  shape?: string,
  rise?: number,
) => void;
export type RoadClearance = (
  volume: VesperVolume,
  samples: TrackFrame[],
  margin?: number,
) => boolean;

export const VESPER_DISTRICTS = [
  { name: "skyport", start: 0.04, end: 0.18, wall: 0x1d3e52, light: 0x5ff0f8 },
  { name: "terraces", start: 0.18, end: 0.44, wall: 0x372c54, light: 0xffb873 },
  {
    name: "night-market",
    start: 0.44,
    end: 0.63,
    wall: 0x4c2844,
    light: 0xff9f59,
  },
  {
    name: "civic-canyon",
    start: 0.63,
    end: 0.8,
    wall: 0x1c3558,
    light: 0x5ce0ff,
  },
  {
    name: "freight-ward",
    start: 0.8,
    end: 0.96,
    wall: 0x31304f,
    light: 0xeb9b6c,
  },
];

/** Oriented footprints include all facade projections and the full vertical span. */
export function overlapsVesperVolume(
  a: VesperVolume,
  b: VesperVolume,
  margin = 0,
) {
  if (a.top + margin < b.bottom || b.top + margin < a.bottom) return false;
  const dx = b.center.x - a.center.x;
  const dz = b.center.z - a.center.z;
  return [a.right, a.forward, b.right, b.forward].every((axis) => {
    const radius = (volume: VesperVolume) =>
      (Math.abs(axis.dot(volume.right)) * volume.width +
        Math.abs(axis.dot(volume.forward)) * volume.depth) /
      2;
    return Math.abs(dx * axis.x + dz * axis.z) < radius(a) + radius(b) + margin;
  });
}

// Reserve the actual ad owner's placements, including the approach viewing cone.
// This follows their merged layout instead of baking a second placement list.
export function vesperAdvertisingReservations(
  track: Track,
  heightAt: EnvironmentSurface["heightAt"],
) {
  return getTrackAdvertisingLayout(track).flatMap((ad) => {
    const face = {
      center: ad.center,
      right: ad.horizontal,
      forward: new THREE.Vector3(Math.sin(ad.yaw), 0, Math.cos(ad.yaw)),
      width: ad.width + 3,
      depth: 3,
      bottom: heightAt(ad.center.x, ad.center.z) - 2,
      top: ad.center.y + ad.height / 2 + 2,
      kind: "advertising-face",
    };
    // Swept conservative prisms cover the full panel face (including all 15
    // visibility samples), following the real curved 160m racing approach.
    const views = [20, 40, 45, 60, 80, 100, 120, 140, 160].map((distance) => {
      const approach = track
        .frame(ad.u * track.length - distance, ad.branch)
        .p.clone();
      approach.y += 8;
      const forward = ad.center.clone().sub(approach).setY(0).normalize();
      return {
        center: ad.center.clone().add(approach).multiplyScalar(0.5),
        forward,
        right: new THREE.Vector3(forward.z, 0, -forward.x),
        width: ad.width + 4,
        depth: ad.center.clone().sub(approach).setY(0).length() + 4,
        bottom: Math.min(approach.y - 2, ad.center.y - ad.height / 2 - 2),
        top: Math.max(approach.y + 2, ad.center.y + ad.height / 2 + 2),
        kind: "advertising-view",
      };
    });
    return [face, ...views];
  });
}

/** Five different city functions, not a neon outline repeated around the lap. */
export function buildVesperDistricts(
  track: Track,
  environment: EnvironmentSurface,
  box: VesperBox,
  clearsRoad: RoadClearance,
) {
  const volumes: (VesperVolume & {
    u: number;
    side: number;
    branch: number;
  })[] = [];
  const solids: VesperVolume[] = [];
  const inhabitants = [];
  const reservations = [
    ...vesperAdvertisingReservations(track, environment.heightAt),
    ...vesperInterchangeReservations(track, environment.heightAt),
  ];
  const activity = planVesperTraffic(
    track,
    environment,
    reservations,
    clearsRoad,
  );
  const districtCounts = Object.fromEntries(
    VESPER_DISTRICTS.map((d) => [d.name, 0]),
  );
  const samples = environment.terrain.samples;
  const count = Math.ceil(track.length / 90);
  const finish = track.config.sections.finishStraight;
  for (let i = 0; i < count; i++) {
    const u = (i + 0.37) / count;
    if (u < finish[1] - 1 + 0.02 || u > finish[0] - 0.02) continue;
    const district = VESPER_DISTRICTS.find((d) => u >= d.start && u < d.end);
    if (!district) continue;
    const branches =
      u > track.config.split[0] && u < track.config.split[1] ? [-1, 1] : [0];
    for (const branch of branches) {
      const f = track.frame(u * track.length, branch);
      const forward = new THREE.Vector3(
        f.tangent.x,
        0,
        f.tangent.z,
      ).normalize();
      const right = new THREE.Vector3(forward.z, 0, -forward.x);
      const yaw = Math.atan2(forward.x, forward.z);
      for (const side of [-1, 1]) {
        // Staggered cross-street openings break the paired marching blocks.
        // Keep the civic canyon dense; its continuous walls are its identity.
        if (
          district.name !== "civic-canyon" &&
          (i + (side > 0 ? 3 : 0)) % 7 === 4
        )
          continue;
        const variant = (i * 7 + (side + 1) * 3) % 11;
        // Irregular massing and setbacks reveal cross streets and occasional plazas.
        const width = [48, 66, 38, 58, 76][variant % 5];
        const depth = [62, 78, 54, 88][variant % 4];
        const setback = [19, 34, 23, 48][(variant + 1) % 4];
        const center = f.p
          .clone()
          .addScaledVector(right, side * (f.width + width / 2 + setback));
        const feet = [-1, 1].flatMap((x) =>
          [-1, 1].map((z) =>
            center
              .clone()
              .addScaledVector(right, (x * width) / 2)
              .addScaledVector(forward, (z * depth) / 2),
          ),
        );
        const ground = Math.max(
          ...feet.map((p) => environment.heightAt(p.x, p.z)),
        );
        const bottom =
          Math.min(...feet.map((p) => environment.heightAt(p.x, p.z))) - 2;
        const transferTower =
          district.name === "freight-ward" &&
          (i + (side > 0 ? 3 : 0)) % 7 === 1;
        const roofHeight =
          district.name === "civic-canyon"
            ? 80 + variant * 9
            : district.name === "terraces"
              ? (variant % 3 === 0 ? 76 : 8) + variant * 4
              : district.name === "night-market"
                ? 26 + variant * 4
                : district.name === "freight-ward"
                  ? (transferTower ? 48 : 18) + variant * 3
                  : 24 + variant * 5;
        const top = Math.max(ground + 44, f.p.y + roofHeight);
        const volume = {
          center,
          right,
          forward,
          width,
          depth,
          bottom,
          top,
          u,
          branch,
          side,
          kind: district.name,
        };
        if (
          !clearsRoad(volume, samples) ||
          [
            ...reservations,
            ...activity.flatMap((lane) => [lane, ...lane.piers]),
          ].some((r) => overlapsVesperVolume(volume, r, 3))
        )
          continue;
        // Intersecting city blocks read as broken meshes, not density. The first
        // accepted building owns its complete footprint, including the other fork.
        if (volumes.some((v) => overlapsVesperVolume(volume, v, 2))) continue;
        volumes.push(volume);
        districtCounts[district.name]++;
        const point = (x: number, y: number, z: number) =>
          center
            .clone()
            .addScaledVector(right, x)
            .addScaledVector(forward, z)
            .setY(y);
        const cladding =
          district.name === "skyport" || district.name === "civic-canyon"
            ? "tower"
            : district.name === "terraces" || district.name === "night-market"
              ? "market"
              : "facade";
        const part = (
          x: number,
          y: number,
          z: number,
          w: number,
          h: number,
          d: number,
          color = district.wall,
          material = "facade",
          shape = "box",
          rise = 0,
        ) =>
          box(
            material === "facade" ? cladding : material,
            point(x, y, z),
            yaw,
            [w, h, d],
            color,
            shape,
            rise,
          );
        const mass = (
          x: number,
          low: number,
          high: number,
          z: number,
          w: number,
          d: number,
          color = district.wall,
        ) => {
          const span = Math.min(w, width - 3);
          const length = Math.min(d, depth - 3);
          solids.push({
            center: point(x, (low + high) / 2, z),
            right,
            forward,
            width: span,
            depth: length,
            bottom: low,
            top: high,
          });
          part(x, (low + high) / 2, z, span, high - low, length, color);
          return x - side * (span / 2);
        };
        const face = -side * (width / 2 - 1.2);
        const light = district.light;
        const occupied = (y: number, span: number, warm = false) => {
          // Recessed window banks with dark mullions, not bright floor wireframes.
          part(
            face,
            y,
            0,
            0.8,
            5.5,
            span,
            warm ? 0xe2a66c : variant % 4 === 0 ? 0x668a96 : 0xba875e,
            "neon",
          );
          for (const z of [-0.28, 0, 0.28])
            part(face - side * 0.5, y, z * span, 0.9, 5.7, 1.8, 0x273344);
        };

        const frontage = vesperFrontage(volume, part);
        if (district.name === "skyport") {
          const roof = top - 20;
          mass(0, bottom, roof, 0, width, depth);
          occupied(Math.min(roof - 9, f.p.y + 5), depth * 0.65);
          frontage.skyport(roof);
        } else if (district.name === "terraces") {
          const low = bottom + (top - bottom) * 0.48;
          const middle = bottom + (top - bottom) * 0.76;
          mass(0, bottom, low, 0, width, depth);
          frontage.residences(low, middle);
          const terraceFace = mass(
            side * width * 0.09,
            low,
            middle,
            0,
            width * 0.72,
            depth * 0.84,
            0x3f3c58,
          );
          mass(
            side * width * 0.16,
            middle,
            top - 8,
            depth * 0.12,
            width * 0.46,
            depth * 0.52,
            0x2a314a,
          );
          // Asymmetric skyline crown fin + penthouse beacon inside volume.
          part(
            side * width * 0.22,
            top - 4,
            depth * 0.16,
            width * 0.28,
            8,
            depth * 0.14,
            0x4b4f6e,
          );
          part(
            side * width * 0.22,
            top - 0.6,
            depth * 0.16,
            width * 0.3,
            1.1,
            depth * 0.16,
            light,
            "neon",
          );
          // Inhabited planted terraces: heavy planters, faceted vegetation and
          // warm apartment blocks, rather than another glowing edge cage.
          for (const z of [-0.3, 0.22]) {
            part(
              -side * width * 0.31,
              low + 1,
              z * depth,
              width * 0.16,
              2,
              depth * 0.2,
              0x584c5c,
            );
            part(
              -side * width * 0.31,
              low + 3.8,
              z * depth,
              width * 0.13,
              4.5,
              depth * 0.17,
              0x36595a,
              "facade",
              "crown",
            );
          }
          occupied(Math.min(low - 6, f.p.y - 5), depth * 0.7, true);
          part(
            terraceFace,
            middle - 2.2,
            0,
            0.9,
            1.8,
            depth * 0.58,
            light,
            "neon",
          );
          part(
            side * width * 0.16,
            top - 11,
            -depth * 0.14,
            width * 0.34,
            3.2,
            0.9,
            0xb4b8dc,
            "neon",
          );
        } else if (district.name === "night-market") {
          const roof = top - 6;
          mass(
            side * 6,
            bottom,
            roof,
            0,
            width - 15,
            depth,
            variant % 2 ? 0x59464c : 0x48535c,
          );
          frontage.market(roof);
          // Stacked cantilevered shop balconies and canvas canopies establish a
          // warmer human scale under the enormous elevated racing structure.
          for (const offset of [-12, 6, 23]) {
            const level = f.p.y + offset;
            if (level + 7 > roof) continue;
            const canopy = level + 6.5;
            const lacquer =
              u < 0.49 ? 0xcd4755 : u < 0.56 ? 0x50898e : 0xd77949;
            part(
              -side * (width / 2 - 8),
              level,
              0,
              16,
              2.4,
              depth * 0.82,
              0x847077,
            );
            part(
              -side * (width / 2 - 7),
              canopy,
              0,
              14,
              1.6,
              depth * 0.8,
              offset === 6 ? lacquer : 0x765672,
            );
            if (offset === 6) {
              for (const z of [-0.3, 0.3])
                part(
                  face + side,
                  canopy + 2.7,
                  z * depth,
                  2.2,
                  4.4,
                  3.8,
                  0xff9a62,
                  "neon",
                );
            }
            for (let stall = 0; stall < 3; stall++) {
              const z = (stall - 1) * depth * 0.25;
              part(
                -side * (width / 2 - 13.3),
                level + 3.5,
                z,
                0.7,
                3.8,
                depth * 0.17,
                stall === 1 ? 0xffcf84 : side > 0 ? 0xdf6864 : light,
                "neon",
              );
              // Open-air balconies sit in front of the recessed shop wall.
              // Their occupants must not be buried in the opaque building mass.
              inhabitants.push({
                center: point(face + side * 5, level + 2.4, z + 2),
                right,
                forward,
                width: 0.85,
                depth: 0.75,
                bottom: level + 1.2,
                top: level + 3.6,
              });
              part(
                face + side * 5,
                level + 2.4,
                z + 2,
                0.85,
                2.4,
                0.75,
                stall % 2 ? 0x34364a : 0x9c737a,
              );
              part(
                face + side * 5,
                level + 3.9,
                z + 2,
                0.65,
                0.7,
                0.65,
                0xa58b7c,
              );
            }
          }
        } else if (district.name === "civic-canyon") {
          const podium = Math.min(top - 48, f.p.y + 15);
          mass(0, bottom, podium, 0, width, depth, 0x2e374d);
          occupied(podium - 7, depth * 0.6);
          frontage.civic(podium);
        } else {
          const roof = top - (transferTower ? 37 : 17);
          mass(0, bottom, roof, 0, width, depth, 0x575c6c);
          const cladding = transferTower ? 0xd49a64 : 0x8096a2;
          const fascia = (y: number, h: number, color: number) => {
            part(face, y, 0, 0.8, h, depth * 0.92, color);
            for (const z of [-0.5, 0.5])
              part(0, y, z * (depth - 2.5), width * 0.92, h, 0.75, color);
          };
          fascia(roof - 4, 6, cladding);
          for (const z of [-0.34, 0, 0.34])
            part(
              face + side * 0.25,
              roof - 12,
              z * depth,
              0.8,
              10,
              depth * 0.27,
              0x313b4b,
            );
          occupied(roof - 11, depth * 0.52, true);
          frontage.freight(roof, transferTower);
          if (transferTower) {
            const shaft = side * width * 0.09;
            const cab = mass(
              shaft,
              roof,
              top - 5,
              0,
              width * 0.58,
              depth * 0.52,
              0x677889,
            );
            part(shaft, top - 3, 0, width * 0.69, 6, depth * 0.62, cladding);
            part(cab, top - 10, 0, 0.8, 5, depth * 0.4, 0x92b8b5, "neon");
            for (const z of [-0.26, 0.26]) {
              part(shaft, top - 10, z * depth, width * 0.48, 5, 0.8, 0x9dabae);
              part(
                cab + side * 0.5,
                roof + 10,
                z * depth * 0.8,
                2.2,
                20,
                3.2,
                cladding,
              );
            }
          }
        }
      }
    }
  }
  return {
    volumes,
    reservations,
    districtCounts,
    activity,
    solids,
    inhabitants,
  };
}

function planVesperTraffic(
  track: Track,
  environment: EnvironmentSurface,
  reservations: VesperVolume[],
  clearsRoad: RoadClearance,
) {
  const lanes = [];
  for (const [u, side, length, height, kind] of [
    [0.174, 1, 180, 44, "skyport-delivery"],
    [0.235, 1, 155, 39, "terrace-commute"],
    [0.515, -1, 145, 38, "market-delivery"],
    [0.75, 1, 205, 46, "civic-skytram"],
    [0.889, -1, 170, 38, "freight-shuttle"],
  ] satisfies [number, number, number, number, string][]) {
    const f = track.frame(u * track.length);
    const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
    const right = new THREE.Vector3(forward.z, 0, -forward.x);
    const turnRadius = kind === "civic-skytram" ? 0 : 24;
    const center = f.p
      .clone()
      .addScaledVector(right, side * (f.width + 48 + turnRadius));
    center.y += height;
    const volume = {
      center,
      right,
      forward,
      width: turnRadius ? 2 * turnRadius + 16 : 10,
      depth: length + 24,
      bottom: center.y - 8,
      top: center.y + 5,
      kind,
      u,
    };
    const piers =
      kind === "civic-skytram"
        ? [-0.42, -0.14, 0.14, 0.42].map((z) => {
            const center = volume.center
              .clone()
              .addScaledVector(forward, length * z);
            return {
              center,
              right,
              forward,
              width: 3,
              depth: 5,
              bottom: environment.heightAt(center.x, center.z) - 1,
              top: volume.center.y - 4,
              kind: "tram-pier",
            };
          })
        : [];
    if (
      ![volume, ...piers].every(
        (part) =>
          clearsRoad(part, environment.terrain.samples) &&
          reservations.every((r) => !overlapsVesperVolume(part, r, 4)),
      )
    )
      continue;
    lanes.push({
      ...volume,
      piers,
      yaw: Math.atan2(forward.x, forward.z),
      direction: side,
      turnRadius,
      speed: kind === "civic-skytram" ? 24 : 18 + lanes.length * 3,
      length,
    });
  }
  return lanes;
}

function commuterGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  const add = (
    geometry: THREE.BufferGeometry,
    color: THREE.ColorRepresentation,
    x: number,
    y: number,
    z: number,
  ) => {
    const g = geometry.toNonIndexed();
    geometry.dispose();
    g.translate(x, y, z);
    g.deleteAttribute("uv");
    const tint = new THREE.Color(color);
    const colors: number[] = [];
    for (let i = 0; i < g.attributes.position.count; i++)
      colors.push(tint.r, tint.g, tint.b);
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    parts.push(g);
  };
  const hull = (
    width: number,
    height: number,
    length: number,
    deck: boolean,
  ) => {
    const geometry = new THREE.BoxGeometry(width, height, length);
    const p = geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const nose = p.getZ(i) > 0;
      const top = p.getY(i) > 0;
      p.setX(i, p.getX(i) * (nose ? 0.7 : 1) * (top === deck ? 0.76 : 1));
      if (deck && top && nose) p.setZ(i, p.getZ(i) - 2.4);
      if (!deck && !top) p.setY(i, p.getY(i) + (nose ? 0.65 : 0));
    }
    geometry.computeVertexNormals();
    return geometry;
  };
  add(hull(6.6, 2.5, 14, false), 0x8097a4, 0, 0, 0);
  add(hull(5.4, 2, 8, true), 0x416578, 0, 1.6, -0.9);
  add(new THREE.BoxGeometry(4.2, 0.6, 0.6), 0xb0c8ce, 0, 0.3, 6.7);
  add(new THREE.BoxGeometry(4.8, 0.55, 0.7), 0xe7a877, 0, -0.55, -7);
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geometry;
}

function placeCommuter(
  transform: THREE.Object3D,
  lane: ReturnType<typeof planVesperTraffic>[number],
  time: number,
  car: number,
) {
  const radius = lane.turnRadius;
  const straight = lane.length - 2 * radius;
  const leg = straight + Math.PI * radius;
  const distance = (time * lane.speed + (car * 2 * leg) / 3) % (2 * leg);
  const returning = distance >= leg;
  const phase = returning ? distance - leg : distance;
  const direction = returning ? -lane.direction : lane.direction;
  const angle = Math.max(0, (phase - straight) / radius);
  const lateral = -radius * Math.cos(angle);
  const along =
    Math.min(phase, straight) - straight / 2 + radius * Math.sin(angle);
  transform.position
    .copy(lane.center)
    .addScaledVector(lane.right, lateral * direction)
    .addScaledVector(lane.forward, along * direction);
  transform.rotation.set(
    0,
    lane.yaw + angle + (direction < 0 ? Math.PI : 0),
    0.26 * Math.sin(angle),
    "YXZ",
  );
  transform.scale.setScalar(1);
}

/** Small continuous city traffic in measured, road-clear air/street lanes. */
export function buildVesperTraffic(
  root: THREE.Object3D,
  architecture: ReturnType<typeof buildVesperDistricts>,
  box: VesperBox,
) {
  const lanes = architecture.activity;
  for (const lane of lanes) {
    if (lane.kind !== "civic-skytram") continue;
    box(
      "facade",
      lane.center.clone().add(new THREE.Vector3(0, -3, 0)),
      lane.yaw,
      [8, 1.6, lane.length + 24],
      0x697585,
    );
    for (const pier of lane.piers) {
      box(
        "facade",
        pier.center.clone().setY((pier.bottom + pier.top) / 2),
        lane.yaw,
        [pier.width, pier.top - pier.bottom, pier.depth],
        0x46566b,
      );
    }
  }
  const geometry = commuterGeometry();
  const material = new THREE.MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
  });
  const count = lanes.length * 3;
  const traffic = new THREE.InstancedMesh(geometry, material, count);
  traffic.name = "vesper-city-traffic";
  const bounds = new THREE.Box3();
  for (const lane of lanes) {
    for (const side of [-1, 1])
      for (const end of [-1, 1]) {
        const corner = lane.center
          .clone()
          .addScaledVector(lane.right, (side * lane.width) / 2)
          .addScaledVector(lane.forward, (end * lane.depth) / 2);
        bounds.expandByPoint(corner.clone().setY(lane.bottom));
        bounds.expandByPoint(corner.setY(lane.top));
      }
  }
  traffic.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
  root.add(traffic);
  const transform = new THREE.Object3D();
  const update = (time: number) => {
    for (const [index, lane] of lanes.entries()) {
      for (let car = 0; car < 3; car++) {
        if (lane.turnRadius) {
          placeCommuter(transform, lane, time, car);
        } else {
          const cycle = lane.length + 65;
          const along =
            ((time * lane.speed + 120 - car * 16) % cycle) - cycle / 2;
          const reveal = THREE.MathUtils.clamp(
            (lane.length / 2 - Math.abs(along)) / 12,
            0,
            1,
          );
          transform.position
            .copy(lane.center)
            .addScaledVector(lane.forward, along * lane.direction);
          transform.rotation.set(0, lane.yaw, 0);
          transform.scale.setScalar(reveal);
        }
        transform.updateMatrix();
        traffic.setMatrixAt(index * 3 + car, transform.matrix);
      }
    }
    traffic.instanceMatrix.needsUpdate = true;
  };
  update(0);
  return { lanes, update };
}
