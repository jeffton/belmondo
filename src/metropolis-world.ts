import { nightGlazing } from "./night-glazing.ts";
import type { Track, TrackFrame } from "./track.ts";
import type { CircuitTextures } from "./environment.ts";
import type { EnvironmentSurface } from "./environment.ts";
import * as THREE from "three";
import { boxLight, lightStrip } from "./light-sources.ts";
import { buildVesperLandscape } from "./vesper-landscape.ts";
import { buildYuzuSign } from "./vesper-yuzu.ts";
import { buildVesperInterchange } from "./vesper-interchange.ts";
import { buildVesperPodium } from "./vesper-podium.ts";
import { applyArchitectureInstanceUV } from "./architecture-uv.ts";
import {
  buildVesperDistricts,
  buildVesperTraffic,
} from "./vesper-districts.ts";

export const METROPOLIS_SIGN_ATLAS = "/art/vesper/municipal-plates.webp";

/** Every architecture test uses the same oriented volume as the visible mesh. */
export function clearsMetropolisRoad(
  volume: import("./vesper-districts.ts").VesperVolume,
  samples: TrackFrame[],
  margin = 9,
) {
  return samples.every((f) => {
    if (f.p.y + 26 < volume.bottom || f.p.y - 12 > volume.top) return true;
    const dx = f.p.x - volume.center.x;
    const dz = f.p.z - volume.center.z;
    const x = Math.max(
      0,
      Math.abs(dx * volume.right.x + dz * volume.right.z) - volume.width / 2,
    );
    const z = Math.max(
      0,
      Math.abs(dx * volume.forward.x + dz * volume.forward.z) -
        volume.depth / 2,
    );
    return Math.hypot(x, z) > f.width + margin;
  });
}

/** Street foundations, inhabited canyon walls and a load-bearing rooftop ribbon. */
export function buildMetropolis(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
  signMap: THREE.Texture | null = null,
) {
  const root = new THREE.Group();
  root.name = "metropolis-districts";
  scene.add(root);
  const facade = new THREE.MeshPhongMaterial({
    color: 0xffffff,
    map: textures.concrete,
    specular: 0x455c78,
    shininess: 22,
    flatShading: true,
  });
  const claddingMaterials: Record<string, THREE.MeshPhongMaterial> = {
    facade,
    tower: facade.clone(),
    market: facade.clone(),
  };
  claddingMaterials.tower.map = textures.facade;
  claddingMaterials.market.map = textures.paint;
  const neon = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    toneMapped: false,
  });
  const windows = new THREE.MeshBasicMaterial({
    map: nightGlazing(textures).map,
    toneMapped: false,
  });
  // Box UVs span whole rooms. Thin trim uses a single bright cove, not a row of offices.
  windows.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <begin_vertex>",
      `
      #include <begin_vertex>
      vec2 rooms = max(vec2(1.0), floor(architectureSize / 6.5 + 0.5));
      float first = floor(dot(instanceMatrix[3].xz, vec2(0.5, 0.125)));
      vMapUv = vec2((mod(first, 8.0) + uv.x * rooms.x) / 8.0, uv.y * rooms.y);
      if (min(architectureSize.x, architectureSize.y) < 3.0)
        vMapUv = vec2(0.06, 0.38 + 0.48 * uv.y);
    `,
    );
  };
  const batches = new Map<
    string,
    {
      material: string;
      shape: string;
      parts: { matrix: THREE.Matrix4; color: number }[];
    }
  >();
  const transform = new THREE.Object3D();
  const tint = new THREE.Color();
  function box(
    material: string,
    center: THREE.Vector3,
    yaw: number,
    dims: [number, number, number],
    color: number,
    shape = "box",
    rise = 0,
  ) {
    const key = `${material}:${shape}:${Math.floor(center.x / 512)}:${Math.floor(center.z / 512)}`;
    if (!batches.has(key)) batches.set(key, { material, shape, parts: [] });
    transform.position.copy(center);
    transform.rotation.set(0, yaw, 0);
    // A raked panel still occupies the declared box; its two ends share
    // the available height between the rise and the panel thickness.
    transform.scale.set(dims[0], dims[1] - Math.abs(rise), dims[2]);
    transform.updateMatrix();
    transform.matrix.elements[1] = rise;
    if (material === "neon") boxLight(root, transform.matrix, color, 32, 0.64);
    batches.get(key)!.parts.push({ matrix: transform.matrix.clone(), color });
  }
  const samples = environment.terrain.samples;
  const architecture = buildVesperDistricts(
    track,
    environment,
    box,
    clearsMetropolisRoad,
  );
  const { volumes } = architecture;
  const tower = volumes.find(
    (v) =>
      v.kind === "freight-ward" && v.side === 1 && v.u > 0.83 && v.width >= 48,
  )!;
  buildYuzuSign(root, tower, box);
  const traffic = buildVesperTraffic(root, architecture, box);

  const { arcadeParts, program } = buildVesperInterchange(
    root,
    track,
    textures,
    environment,
  );

  buildVesperPodium(root, track, textures.concrete);
  buildVesperLandscape(root, track, textures, environment);
  const gleams = [],
    gleamColors = [];
  const stations = Math.ceil(track.length / 18);
  for (let i = 0; i < stations; i++) {
    const u = i / stations;
    const next = (i + 1) / stations;
    // No slab across a split transition or a genuinely missing racing deck.
    if (track.gap(u) || track.gap(next)) continue;
    const split = track.config.split;
    if ((u < split[0] && next > split[0]) || (u < split[1] && next > split[1]))
      continue;
    for (const branch of u >= split[0] && next <= split[1] ? [-1, 1] : [0]) {
      const a = track.frame(u * track.length, branch);
      const ba = track.bounds(u * track.length, branch);
      const endS = (u + (next - u) * 0.4) * track.length;
      const gleamEnd = track.frame(endS, branch);
      const gleamBounds = track.bounds(endS, branch);
      // Broken reflected-light strokes on the wet-looking deck, not bloom,
      // realtime reflection passes or a new racing-line/boost symbol.
      for (const side of [-1, 1]) {
        const edgeA = side < 0 ? ba.clipMin : ba.clipMax;
        const edgeB = side < 0 ? gleamBounds.clipMin : gleamBounds.clipMax;
        const inset = side * -3;
        const streak = [
          a.p
            .clone()
            .addScaledVector(a.right, edgeA + inset)
            .addScaledVector(a.up, 0.035),
          a.p
            .clone()
            .addScaledVector(a.right, edgeA + inset + 0.7)
            .addScaledVector(a.up, 0.035),
          gleamEnd.p
            .clone()
            .addScaledVector(gleamEnd.right, edgeB + inset + 0.7)
            .addScaledVector(gleamEnd.up, 0.035),
          gleamEnd.p
            .clone()
            .addScaledVector(gleamEnd.right, edgeB + inset)
            .addScaledVector(gleamEnd.up, 0.035),
        ];
        const color = new THREE.Color(
          (i + side) % 4 === 0
            ? 0xff9a52
            : (i + side) % 3 === 0
              ? 0xe8648a
              : 0x4de2f2,
        );
        for (const n of [0, 2, 1, 0, 3, 2]) {
          gleams.push(...streak[n].toArray());
          gleamColors.push(color.r, color.g, color.b);
        }
      }
    }
  }

  const gleamGeometry = new THREE.BufferGeometry();
  gleamGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(gleams, 3),
  );
  gleamGeometry.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(gleamColors, 3),
  );
  gleamGeometry.computeBoundingSphere();
  const wetLight = new THREE.Mesh(
    gleamGeometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }),
  );
  wetLight.name = "broken-neon-deck-reflections";
  root.add(wetLight);

  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  const shapes: Record<string, THREE.BufferGeometry> = {
    box: boxGeometry,
    drum: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
    crown: new THREE.CylinderGeometry(0.3, 0.5, 1, 7),
  };
  const attachedMaterials = new Set<THREE.Material>();
  for (const { material, shape, parts } of batches.values()) {
    const base =
      material === "neon"
        ? shape === "box"
          ? windows
          : neon
        : claddingMaterials[material];
    const mesh = new THREE.InstancedMesh(shapes[shape], base, parts.length);
    parts.forEach((p, i) => {
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, tint.setHex(p.color));
    });
    if (shape === "box")
      applyArchitectureInstanceUV(
        mesh,
        material === "tower" || material === "neon"
          ? "facade"
          : material === "market"
            ? "paint"
            : "concrete",
      );
    attachedMaterials.add(mesh.material);
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  for (const [name, material] of Object.entries(claddingMaterials))
    if (name !== "facade" && !attachedMaterials.has(material))
      material.dispose();

  if (signMap) {
    const signMaterial = new THREE.MeshBasicMaterial({
      map: signMap,
      side: THREE.DoubleSide,
    });
    // Stage the local plates in gaps between buildings rather than behind them.
    for (const [index, u] of [0.085, 0.229, 0.565, 0.864].entries()) {
      const s = u * track.length;
      const f = track.frame(s);
      const center = f.p.clone().addScaledVector(f.right, f.width + 18);
      center.y = f.p.y + 16;
      const forward = center
        .clone()
        .sub(track.frame(s - 120).p)
        .setY(0)
        .normalize();
      const right = new THREE.Vector3(forward.z, 0, -forward.x);
      const ground = environment.heightAt(center.x, center.z) - 1;
      const signVolume = {
        center,
        forward,
        right,
        width: 18,
        depth: 3,
        bottom: ground,
        top: center.y + 9,
      };
      if (!clearsMetropolisRoad(signVolume, samples)) continue;
      const pole = new THREE.Mesh(boxGeometry, facade);
      pole.scale.set(1.5, center.y + 9 - ground, 1.5);
      pole.position.copy(center).setY((ground + center.y + 9) / 2);
      root.add(pole);
      const shape = new THREE.PlaneGeometry(18, 18);
      const uv = shape.attributes.uv;
      const col = index % 2,
        row = Math.floor(index / 2);
      for (let i = 0; i < uv.count; i++)
        uv.setXY(
          i,
          col * 0.5 + uv.getX(i) * 0.5,
          (1 - row) * 0.5 + uv.getY(i) * 0.5,
        );
      const sign = new THREE.Mesh(shape, signMaterial);
      // The plate sits ahead of its support rather than slicing through it.
      sign.position.copy(center).addScaledVector(forward, -1.1);
      sign.rotation.y = Math.atan2(-forward.x, -forward.z);
      sign.name = "vesper-municipal-sign";
      sign.userData.station = u;
      lightStrip(
        root,
        sign.position.clone().addScaledVector(right, -8),
        sign.position.clone().addScaledVector(right, 8),
        0xffdca1,
        38,
        0.58,
      );
      root.add(sign);
    }
  }
  root.userData.volumes = volumes;
  root.userData.districtCounts = architecture.districtCounts;
  root.userData.advertisingReservations = architecture.reservations;
  root.userData.trafficLanes = traffic.lanes;
  root.userData.arcadeParts = arcadeParts;
  root.userData.interchangeProgram = program;
  root.userData.sceneryInstances = [...batches.values()].reduce(
    (n, b) => n + b.parts.length,
    0,
  );
  return { update: traffic.update };
}
