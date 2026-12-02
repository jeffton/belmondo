import * as THREE from "three";
import type { Track } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import { getTrackAdvertisingLayout } from "./advertising.ts";
import { roadFrame } from "./road-cross-section.ts";
import { roadsideOffset } from "./roadside-placement.ts";
import {
  infrastructureAdClear,
  infrastructureCorridors,
} from "./racing-infrastructure.ts";

const PORTAL_STATIONS = [0.105, 0.43, 0.74];

function makeSectorAtlas(accentHex: string) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  for (let row = 0; row < 3; row++) {
    const y0 = row * 96;
    ctx.fillStyle = "#0e1722";
    ctx.fillRect(0, y0, 512, 96);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, y0, 512, 7);
    ctx.fillRect(0, y0 + 89, 512, 7);
    for (let i = 0; i < 3; i++) {
      const x = 18 + i * 24;
      ctx.beginPath();
      ctx.moveTo(x, y0 + 22);
      ctx.lineTo(x + 15, y0 + 22);
      ctx.lineTo(x + 28, y0 + 48);
      ctx.lineTo(x + 15, y0 + 74);
      ctx.lineTo(x, y0 + 74);
      ctx.lineTo(x + 13, y0 + 48);
      ctx.closePath();
      ctx.fill();

      const rx = 494 - i * 24;
      ctx.beginPath();
      ctx.moveTo(rx, y0 + 22);
      ctx.lineTo(rx - 15, y0 + 22);
      ctx.lineTo(rx - 28, y0 + 48);
      ctx.lineTo(rx - 15, y0 + 74);
      ctx.lineTo(rx, y0 + 74);
      ctx.lineTo(rx - 13, y0 + 48);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "#fff2d6";
    ctx.font = 'italic 900 44px "Belmondo Circuit", "Archivo", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`SECTOR 0${row + 1}`, 256, y0 + 51);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

function makeChevronTexture(accentHex: string) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#111a26";
  ctx.fillRect(0, 0, 128, 64);
  ctx.fillStyle = accentHex;
  for (let i = 0; i < 3; i++) {
    const x = 14 + i * 34;
    ctx.beginPath();
    ctx.moveTo(x, 8);
    ctx.lineTo(x + 18, 8);
    ctx.lineTo(x + 34, 32);
    ctx.lineTo(x + 18, 56);
    ctx.lineTo(x, 56);
    ctx.lineTo(x + 16, 32);
    ctx.closePath();
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

function appendQuad(
  positions: number[],
  uvs: number[],
  corners: THREE.Vector3[],
  uv: [number, number][],
) {
  for (const i of [0, 1, 2, 0, 2, 3]) {
    positions.push(corners[i].x, corners[i].y, corners[i].z);
    uvs.push(uv[i][0], uv[i][1]);
  }
}

/**
 * Overhead sector timing portals and outside-apex graphic chevron boards.
 * Batched into minimal draw calls strictly outside road banks and billboards.
 */
export function buildCourseGraphics(
  scene: THREE.Object3D,
  track: Track,
  environment: EnvironmentSurface,
) {
  const group = new THREE.Group();
  group.name = "course-graphics";
  scene.add(group);

  const ads = getTrackAdvertisingLayout(track);
  const corridorClear = infrastructureCorridors(track);
  const accentColor = new THREE.Color(track.config.color);
  const accentHex = "#" + accentColor.getHexString();

  const steelMatrices: THREE.Matrix4[] = [];
  const trimMatrices: THREE.Matrix4[] = [];
  const sectorPos: number[] = [];
  const sectorUV: number[] = [];
  const chevronPos: number[] = [];
  const chevronUV: number[] = [];

  const transform = new THREE.Object3D();
  const pushBox = (
    target: THREE.Matrix4[],
    origin: THREE.Vector3,
    quat: THREE.Quaternion,
    lx: number,
    ly: number,
    lz: number,
    sx: number,
    sy: number,
    sz: number,
  ) => {
    transform.position.set(lx, ly, lz).applyQuaternion(quat).add(origin);
    transform.quaternion.copy(quat);
    transform.scale.set(sx, sy, sz);
    transform.updateMatrix();
    target.push(transform.matrix.clone());
  };

  const finish = track.config.sections.finishStraight;
  const [splitStart, splitEnd] = track.config.split;
  const clearsBillboardsByStation = (s: number) =>
    ads.every((ad) => {
      const adS = ad.u * track.length;
      const forwardDist =
        (((adS - s) % track.length) + track.length) % track.length;
      const backwardDist = track.length - forwardDist;
      return forwardDist > 260 && backwardDist > 75;
    });

  // 1) Overhead sector portals on clear single-deck segments.
  let sectorIndex = 0;
  for (const baseU of PORTAL_STATIONS) {
    for (const delta of [0, 0.025, -0.025, 0.05, -0.05, 0.075, -0.075]) {
      const u = (((baseU + delta) % 1) + 1) % 1;
      if (u > splitStart - 0.03 && u < splitEnd + 0.03) continue;
      if (u > finish[0] - 0.04 || u < finish[1] - 1 + 0.04) continue;
      const s = u * track.length;
      if (track.gap(u) || track.isTunnel(s, 0)) continue;
      if (!clearsBillboardsByStation(s)) continue;
      const frame = roadFrame(track, s, 0);
      if (Math.abs(frame.bank) > 0.24 || Math.abs(frame.tangent.y) > 0.22)
        continue;
      const yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      const q = new THREE.Quaternion().setFromAxisAngle(
        new THREE.Vector3(0, 1, 0),
        yaw,
      );
      const leftX = -(roadsideOffset(track, frame, -1, 2.2) + 2.8);
      const rightX = roadsideOffset(track, frame, 1, 2.2) + 2.8;
      const span = rightX - leftX + 1.4;
      const center = frame.p.clone();

      const partCheck = [
        {
          material: "stone" as const,
          shape: "box" as const,
          size: [span, 15.5, 2.4] as [number, number, number],
          matrix: new THREE.Matrix4().compose(
            center
              .clone()
              .add(
                new THREE.Vector3((leftX + rightX) / 2, 7.8, 0).applyQuaternion(
                  q,
                ),
              ),
            q,
            new THREE.Vector3(span, 15.5, 2.4),
          ),
        },
      ];
      if (!infrastructureAdClear(partCheck, ads, track)) continue;
      const leftFoot = center
        .clone()
        .add(new THREE.Vector3(leftX, 2, 0).applyQuaternion(q));
      const rightFoot = center
        .clone()
        .add(new THREE.Vector3(rightX, 2, 0).applyQuaternion(q));
      if (!corridorClear(leftFoot) || !corridorClear(rightFoot)) continue;

      for (const x of [leftX, rightX]) {
        const worldFoot = new THREE.Vector3(x, 0, 0)
          .applyQuaternion(q)
          .add(center);
        const groundY =
          environment.terrain.cameraHeightAt(
            worldFoot.x,
            worldFoot.z,
            center.y + 13.6,
          ) -
          center.y -
          1.2;
        const h = Math.max(4, 14.2 - groundY);
        pushBox(steelMatrices, center, q, x, groundY + h / 2, 0, 1.15, h, 1.7);
        pushBox(
          trimMatrices,
          center,
          q,
          x,
          Math.max(groundY + 3, 7.2),
          -0.92,
          0.32,
          5.2,
          0.14,
        );
      }

      const midX = (leftX + rightX) / 2;
      pushBox(steelMatrices, center, q, midX, 13.6, 0, span, 1.1, 1.85);
      pushBox(steelMatrices, center, q, 0, 12.1, 0, 18.6, 3.8, 1.1);
      pushBox(trimMatrices, center, q, 0, 10.05, -0.55, 18.6, 0.24, 0.28);

      // Front-facing sector fascia facing approaching racers (-Z in local frame).
      const halfW = 8.75;
      const halfH = 1.65;
      const corners = [
        new THREE.Vector3(halfW, 12.1 - halfH, -0.58),
        new THREE.Vector3(-halfW, 12.1 - halfH, -0.58),
        new THREE.Vector3(-halfW, 12.1 + halfH, -0.58),
        new THREE.Vector3(halfW, 12.1 + halfH, -0.58),
      ].map((p) => p.applyQuaternion(q).add(center));
      const vTop = 1 - sectorIndex / 3;
      const vBot = 1 - (sectorIndex + 1) / 3;
      appendQuad(sectorPos, sectorUV, corners, [
        [0, vBot],
        [1, vBot],
        [1, vTop],
        [0, vTop],
      ]);
      sectorIndex++;
      break;
    }
  }

  // 2) Outside-bend apex chevron beacons on sharp open corners.
  const probeCount = 72;
  let lastPlacedU = -1;
  let placedChevrons = 0;
  for (let i = 0; i < probeCount && placedChevrons < 6; i++) {
    const u = (i + 0.5) / probeCount;
    if (u - lastPlacedU < 0.085) continue;
    if (u > splitStart - 0.025 && u < splitEnd + 0.025) continue;
    if (u > finish[0] - 0.04 || u < finish[1] - 1 + 0.04) continue;
    const s = u * track.length;
    if (track.gap(u) || track.isTunnel(s, 0)) continue;
    if (!clearsBillboardsByStation(s)) continue;

    const prev = roadFrame(track, s - 32, 0);
    const curr = roadFrame(track, s, 0);
    const next = roadFrame(track, s + 32, 0);
    const a = new THREE.Vector2(prev.tangent.x, prev.tangent.z).normalize();
    const b = new THREE.Vector2(next.tangent.x, next.tangent.z).normalize();
    const cross = a.x * b.y - a.y * b.x;
    if (Math.abs(cross) < 0.28) continue;

    const outside = cross > 0 ? -1 : 1;
    const lateral = roadsideOffset(track, curr, outside, 1.8) + 2.4;
    const pos = curr.p
      .clone()
      .addScaledVector(curr.right, outside * lateral)
      .addScaledVector(curr.up, 5.2);
    if (!corridorClear(pos)) continue;

    const approach = prev.p.clone().sub(pos).setY(0).normalize();
    const yaw = Math.atan2(approach.x, approach.z);
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw,
    );
    const check = [
      {
        material: "stone" as const,
        shape: "box" as const,
        size: [8.8, 4.4, 1.2] as [number, number, number],
        matrix: new THREE.Matrix4().compose(
          pos,
          q,
          new THREE.Vector3(8.8, 4.4, 1.2),
        ),
      },
    ];
    if (!infrastructureAdClear(check, ads, track)) continue;

    const groundY =
      environment.terrain.cameraHeightAt(pos.x, pos.z, pos.y) - pos.y - 1;
    const legH = Math.max(2, -groundY);
    for (const lx of [-2.8, 2.8]) {
      pushBox(
        steelMatrices,
        pos,
        q,
        lx,
        groundY + legH / 2,
        -0.35,
        0.45,
        legH,
        0.45,
      );
    }
    pushBox(steelMatrices, pos, q, 0, 0, 0, 8.6, 4.3, 0.5);

    const hw = 4.1;
    const hh = 1.95;
    const corners = [
      new THREE.Vector3(-hw, -hh, 0.28),
      new THREE.Vector3(hw, -hh, 0.28),
      new THREE.Vector3(hw, hh, 0.28),
      new THREE.Vector3(-hw, hh, 0.28),
    ].map((p) => p.applyQuaternion(q).add(pos));
    const u0 = outside < 0 ? 1 : 0;
    const u1 = outside < 0 ? 0 : 1;
    appendQuad(chevronPos, chevronUV, corners, [
      [u0, 0],
      [u1, 0],
      [u1, 1],
      [u0, 1],
    ]);

    lastPlacedU = u;
    placedChevrons++;
  }

  if (steelMatrices.length || trimMatrices.length) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    if (steelMatrices.length) {
      const steel = new THREE.MeshPhongMaterial({
        color: 0x1d2936,
        specular: 0x627c92,
        shininess: 28,
        flatShading: true,
      });
      const mesh = new THREE.InstancedMesh(box, steel, steelMatrices.length);
      steelMatrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.frustumCulled = false;
      mesh.name = "course-graphics-steel";
      group.add(mesh);
    }
    if (trimMatrices.length) {
      const trim = new THREE.MeshBasicMaterial({
        color: accentColor,
        toneMapped: false,
      });
      const mesh = new THREE.InstancedMesh(box, trim, trimMatrices.length);
      trimMatrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.frustumCulled = false;
      mesh.name = "course-graphics-trim";
      group.add(mesh);
    }
  }
  if (sectorPos.length) {
    const tex = makeSectorAtlas(accentHex);
    if (tex) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(sectorPos, 3),
      );
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(sectorUV, 2));
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
      );
      mesh.frustumCulled = false;
      mesh.name = "course-graphics-sectors";
      group.add(mesh);
    }
  }
  if (chevronPos.length) {
    const tex = makeChevronTexture(accentHex);
    if (tex) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(chevronPos, 3),
      );
      geo.setAttribute("uv", new THREE.Float32BufferAttribute(chevronUV, 2));
      const mesh = new THREE.Mesh(
        geo,
        new THREE.MeshBasicMaterial({
          map: tex,
          toneMapped: false,
          side: THREE.DoubleSide,
        }),
      );
      mesh.frustumCulled = false;
      mesh.name = "course-graphics-chevrons";
      group.add(mesh);
    }
  }
}
