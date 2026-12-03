import * as THREE from "three";
import type { Track } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import { getTrackAdvertisingLayout } from "./advertising.ts";
import { roadFrame, roadSurfaceEdge } from "./road-cross-section.ts";
import { horizontalRoadRight, roadsideOffset } from "./roadside-placement.ts";
import {
  infrastructureAdClear,
  infrastructureCorridors,
  infrastructureRoadClear,
} from "./racing-infrastructure.ts";

const WIDTH = 16;
const HEIGHT = 7;
const DEPTH = 0.56;

function makeChevronTexture(accent: string) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0e1720";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = accent;
  for (let i = 0; i < 3; i++) {
    const x = 9 + i * 36;
    ctx.beginPath();
    ctx.moveTo(x, 6);
    ctx.lineTo(x + 19, 6);
    ctx.lineTo(x + 38, 32);
    ctx.lineTo(x + 19, 58);
    ctx.lineTo(x, 58);
    ctx.lineTo(x + 17, 32);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function box(
  center: THREE.Vector3,
  rotation: THREE.Quaternion,
  size: [number, number, number],
) {
  return {
    material: "stone" as const,
    shape: "box" as const,
    size,
    matrix: new THREE.Matrix4().compose(
      center,
      rotation,
      new THREE.Vector3(...size),
    ),
  };
}

function buildBoard(
  position: THREE.Vector3,
  rotation: THREE.Quaternion,
  terrain: EnvironmentSurface["terrain"],
) {
  const local = (x: number, y: number, z: number) =>
    new THREE.Vector3(x, y, z).applyQuaternion(rotation).add(position);
  const ceiling = position.y + HEIGHT / 2;
  for (const z of [-DEPTH / 2, 0, DEPTH / 2]) {
    for (let x = -WIDTH / 2; x <= WIDTH / 2; x += 2) {
      const probe = local(x, 0, z);
      const ground = terrain.cameraHeightAt(probe.x, probe.z, ceiling);
      position.y = Math.max(position.y, ground + HEIGHT / 2 + 0.9);
    }
  }
  const parts = [box(position, rotation, [WIDTH, HEIGHT, DEPTH])];
  for (const x of [-WIDTH / 3, WIDTH / 3]) {
    const foot = local(x, -HEIGHT / 2, -0.14);
    const bottom = terrain.cameraHeightAt(foot.x, foot.z, foot.y) - 0.5;
    const h = Math.max(2, foot.y - bottom);
    const center = foot.add(new THREE.Vector3(0, -h / 2, 0));
    parts.push(box(center, rotation, [0.56, h, 0.56]));
  }
  const w = WIDTH / 2 - 0.2;
  const h = HEIGHT / 2 - 0.2;
  const z = DEPTH / 2 + 0.02;
  return {
    parts,
    corners: [
      local(-w, -h, z),
      local(w, -h, z),
      local(w, h, z),
      local(-w, h, z),
    ],
  };
}

export function buildCourseGraphics(
  scene: THREE.Object3D,
  track: Track,
  environment: EnvironmentSurface,
) {
  const ads = getTrackAdvertisingLayout(track);
  const corridorClear = infrastructureCorridors(track);
  const matrices: THREE.Matrix4[] = [];
  const positions: number[] = [];
  const uvs: number[] = [];
  const finish = track.config.sections.finishStraight;
  const [splitStart, splitEnd] = track.config.split;

  const probeCount = 72;
  let lastPlacedU = -1;
  let placed = 0;
  for (let i = 0; i < probeCount && placed < 6; i++) {
    const u = (i + 0.5) / probeCount;
    if (u - lastPlacedU < 0.085) continue;
    if (u > splitStart - 0.025 && u < splitEnd + 0.025) continue;
    if (u > finish[0] - 0.04 || u < finish[1] - 1 + 0.04) continue;
    const s = u * track.length;
    if (track.gap(u) || track.isTunnel(s, 0)) continue;
    if (
      ads.some((ad) => {
        const ahead = (ad.u * track.length - s + track.length) % track.length;
        return ahead <= 55 || track.length - ahead <= 40;
      })
    )
      continue;

    const prev = roadFrame(track, s - 32, 0);
    const curr = roadFrame(track, s, 0);
    const next = roadFrame(track, s + 32, 0);
    const prevFwd = prev.tangent.clone().setY(0).normalize();
    const nextFwd = next.tangent.clone().setY(0).normalize();
    const turnSin = Math.abs(prevFwd.x * nextFwd.z - prevFwd.z * nextFwd.x);
    if (turnSin < 0.22) continue;

    const right = horizontalRoadRight(curr);
    const bend = nextFwd.dot(right) - prevFwd.dot(right);
    if (Math.abs(bend) < 0.12) continue;
    const outside = bend > 0 ? -1 : 1;
    const lateral =
      roadsideOffset(track, curr, outside, WIDTH) + WIDTH / 2 + 2.5;
    const position = curr.p.clone().addScaledVector(right, outside * lateral);
    position.y = roadSurfaceEdge(curr, outside).y + HEIGHT / 2 + 1.6;

    const approach = prev.p.clone().sub(position);
    const yaw = Math.atan2(approach.x, approach.z);
    const rotation = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw,
    );
    const { parts, corners } = buildBoard(
      position,
      rotation,
      environment.terrain,
    );
    if (!infrastructureRoadClear(parts, corridorClear)) continue;
    if (!infrastructureAdClear(parts, ads, track)) continue;

    matrices.push(...parts.map((part) => part.matrix));
    // The texture points toward +U; flip the UVs for the opposite bend.
    const flip = corners[1].clone().sub(corners[0]).dot(nextFwd) < 0;
    const uv = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ];
    for (const j of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[j].toArray());
      uvs.push(flip ? 1 - uv[j][0] : uv[j][0], uv[j][1]);
    }

    lastPlacedU = u;
    placed++;
  }

  if (!positions.length) return;
  const group = new THREE.Group();
  group.name = "course-graphics";
  scene.add(group);

  const support = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshLambertMaterial({ color: 0x26303a, flatShading: true }),
    matrices.length,
  );
  matrices.forEach((matrix, i) => support.setMatrixAt(i, matrix));
  support.name = "course-graphics-steel";
  group.add(support);

  const faces = new THREE.BufferGeometry();
  faces.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  faces.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  const accent = new THREE.Color(track.config.color).getStyle();
  const chevrons = new THREE.Mesh(
    faces,
    new THREE.MeshBasicMaterial({
      map: makeChevronTexture(accent),
      toneMapped: false,
    }),
  );
  chevrons.name = "course-graphics-chevrons";
  group.add(chevrons);
}
