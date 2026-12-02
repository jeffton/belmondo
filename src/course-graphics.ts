import * as THREE from "three";
import type { Track } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import { getTrackAdvertisingLayout } from "./advertising.ts";
import { roadFrame, roadSurfaceEdge } from "./road-cross-section.ts";
import { horizontalRoadRight, roadsideOffset } from "./roadside-placement.ts";
import {
  infrastructureAdClear,
  infrastructureCorridors,
} from "./racing-infrastructure.ts";

const PORTAL_STATIONS = [0.105, 0.43, 0.74];

interface CourseGraphicStyle {
  code: string;
  steel: number;
  specular: number;
  panelBg: string;
  textColor: string;
  portals: boolean;
}

const COURSE_GRAPHIC_STYLES: Record<string, CourseGraphicStyle> = {
  "PALM BREAKER": {
    code: "PALM",
    steel: 0x263842,
    specular: 0x8aa8b6,
    panelBg: "#12212b",
    textColor: "#fff3da",
    portals: true,
  },
  "VESPER CIRCUIT": {
    code: "VESPER",
    steel: 0x1a2433,
    specular: 0x6c8ca8,
    panelBg: "#0d1522",
    textColor: "#eaf6ff",
    portals: true,
  },
  MONSOON: {
    code: "MONSOON",
    steel: 0x203235,
    specular: 0x6f9696,
    panelBg: "#0f1e21",
    textColor: "#e8faf2",
    portals: true,
  },
  NOCTILUCENT: {
    code: "NOCTI",
    steel: 0x1c283d,
    specular: 0x7a9cc2,
    panelBg: "#0e1728",
    textColor: "#edf4ff",
    portals: true,
  },
  "SOLAR ARRAY": {
    code: "SOLAR",
    steel: 0x352c29,
    specular: 0x8f745c,
    panelBg: "#1c1614",
    textColor: "#fff0d4",
    portals: true,
  },
  FAULTLINE: {
    code: "FAULT",
    steel: 0x2a312d,
    specular: 0x6c7c71,
    panelBg: "#161d1a",
    textColor: "#f0f4e2",
    portals: true,
  },
  // Whiteout preserves its open glacial horizon without dark cross-track frames.
  WHITEOUT: {
    code: "GLACIER",
    steel: 0xbccfd9,
    specular: 0xe6f2f8,
    panelBg: "#172736",
    textColor: "#f0f8ff",
    portals: false,
  },
  CINDERLINE: {
    code: "CINDER",
    steel: 0x2e2425,
    specular: 0x88645a,
    panelBg: "#191214",
    textColor: "#ffead8",
    portals: true,
  },
};

function makeSectorAtlas(accentHex: string, style: CourseGraphicStyle) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 288;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  for (let row = 0; row < 3; row++) {
    const y0 = row * 96;
    ctx.fillStyle = style.panelBg;
    ctx.fillRect(0, y0, 512, 96);

    ctx.fillStyle = accentHex;
    ctx.fillRect(0, y0, 512, 6);
    ctx.fillRect(0, y0 + 90, 512, 6);
    ctx.fillRect(14, y0 + 18, 8, 60);
    ctx.fillRect(490, y0 + 18, 8, 60);

    ctx.fillStyle = style.textColor;
    ctx.font = 'italic 900 40px "Belmondo Circuit", "Archivo", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(`S0${row + 1} // ${style.code}`, 256, y0 + 50);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return texture;
}

// Chevrons point strictly in the +U direction (left -> right in canvas coordinates).
function makeChevronTexture(accentHex: string, style: CourseGraphicStyle) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = style.panelBg;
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

  const style =
    COURSE_GRAPHIC_STYLES[track.config.name] ??
    COURSE_GRAPHIC_STYLES["VESPER CIRCUIT"];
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
  const clearsBillboardsByStation = (s: number, ahead = 260, behind = 75) =>
    ads.every((ad) => {
      const adS = ad.u * track.length;
      const forwardDist =
        (((adS - s) % track.length) + track.length) % track.length;
      const backwardDist = track.length - forwardDist;
      return forwardDist > ahead && backwardDist > behind;
    });

  // 1) Overhead sector portals on clear single-deck segments (when styled for the course).
  let sectorIndex = 0;
  if (style.portals) {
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
                  new THREE.Vector3(
                    (leftX + rightX) / 2,
                    7.8,
                    0,
                  ).applyQuaternion(q),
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
          pushBox(
            steelMatrices,
            center,
            q,
            x,
            groundY + h / 2,
            0,
            1.15,
            h,
            1.7,
          );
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
    if (!clearsBillboardsByStation(s, 55, 40)) continue;

    const prev = roadFrame(track, s - 32, 0);
    const curr = roadFrame(track, s, 0);
    const next = roadFrame(track, s + 32, 0);
    const prevFwd = new THREE.Vector3(
      prev.tangent.x,
      0,
      prev.tangent.z,
    ).normalize();
    const nextFwd = new THREE.Vector3(
      next.tangent.x,
      0,
      next.tangent.z,
    ).normalize();
    const turnSin = Math.abs(prevFwd.x * nextFwd.z - prevFwd.z * nextFwd.x);
    if (turnSin < 0.22) continue;

    // Derive outside placement directly from horizontalRoadRight(curr):
    // bendAlongRight > 0 means the road curves toward +right (inside = +1, outside = -1).
    const currRightFlat = horizontalRoadRight(curr);
    const bendAlongRight =
      nextFwd.dot(currRightFlat) - prevFwd.dot(currRightFlat);
    if (Math.abs(bendAlongRight) < 0.12) continue;
    const outside = bendAlongRight > 0 ? -1 : 1;

    const lateral = roadsideOffset(track, curr, outside, 8.6) + 5.0;
    const crestY = roadSurfaceEdge(curr, outside).y;
    const pos = curr.p
      .clone()
      .addScaledVector(currRightFlat, outside * lateral);
    pos.y = crestY + 4.4;
    if (!corridorClear(pos)) continue;

    const approach = prev.p.clone().sub(pos).setY(0).normalize();
    const yaw = Math.atan2(approach.x, approach.z);
    const q = new THREE.Quaternion().setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      yaw,
    );
    const leftLegWorld = new THREE.Vector3(-2.8, 0, -0.35)
      .applyQuaternion(q)
      .add(pos);
    const rightLegWorld = new THREE.Vector3(2.8, 0, -0.35)
      .applyQuaternion(q)
      .add(pos);
    if (!corridorClear(leftLegWorld) || !corridorClear(rightLegWorld)) continue;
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

    // Align the +U chevron direction directly with the upcoming road direction.
    const quadAxis = corners[1].clone().sub(corners[0]).setY(0).normalize();
    const pointsAlongQuadAxis = quadAxis.dot(nextFwd) >= 0;
    const u0 = pointsAlongQuadAxis ? 0 : 1;
    const u1 = pointsAlongQuadAxis ? 1 : 0;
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
        color: style.steel,
        specular: style.specular,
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
    const tex = makeSectorAtlas(accentHex, style);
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
  if (chevronPos.length) {
    const tex = makeChevronTexture(accentHex, style);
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
