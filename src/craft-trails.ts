import * as THREE from "three";
import type { Race } from "./race.ts";
import type { Craft } from "./craft.ts";

// Fixed world-space sampling resolution covering up to ~45 m under boost
// independent of frame rate (20 Hz -> 240 Hz).
const ANCHOR_STEP = 1.6;
const MAX_SEGMENTS = 28;
const MAX_NODES = MAX_SEGMENTS + 1;
const TELEPORT_DISTANCE_SQ = 35 * 35;
const ENGINES = 2;
const NOZZLE_OFFSETS = [
  new THREE.Vector3(-2.55, -0.08, -3.32),
  new THREE.Vector3(2.55, -0.08, -3.32),
];

const TRAIL_PALETTES = [
  {
    core: new THREE.Color(0xffd5b6),
    mid: new THREE.Color(0xeb8e65),
    tail: new THREE.Color(0xb54833),
  },
  {
    core: new THREE.Color(0xcfe8ee),
    mid: new THREE.Color(0x73b6c8),
    tail: new THREE.Color(0x385d87),
  },
  {
    core: new THREE.Color(0xdce9c7),
    mid: new THREE.Color(0x8fc29e),
    tail: new THREE.Color(0x477f68),
  },
];

interface RibbonBuffer {
  points: THREE.Vector3[];
  rights: THREE.Vector3[];
  ups: THREE.Vector3[];
  count: number;
}

function ribbonTexture() {
  const width = 4;
  const height = 32;
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    const dist = Math.abs(v - 0.5) * 2;
    const core = Math.max(0, 1 - dist * 1.15);
    const halo = Math.pow(Math.max(0, 1 - dist), 2.2);
    const value = Math.round(
      THREE.MathUtils.clamp(core * 0.72 + halo * 0.55, 0, 1) * 255,
    );
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = value;
      data[idx + 1] = value;
      data[idx + 2] = value;
      data[idx + 3] = value;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

function makeBuffer(): RibbonBuffer {
  return {
    points: Array.from({ length: MAX_NODES }, () => new THREE.Vector3()),
    rights: Array.from({ length: MAX_NODES }, () => new THREE.Vector3(1, 0, 0)),
    ups: Array.from({ length: MAX_NODES }, () => new THREE.Vector3(0, 1, 0)),
    count: 0,
  };
}

/**
 * Single-draw-call world-space twin plasma trails for all racers.
 * Resamples by world arc length so ribbon length is invariant across frame rates.
 */
export class CraftTrails {
  private readonly maxRacers = 8;
  readonly wake = {
    start: Array.from({ length: this.maxRacers }, () => new THREE.Vector3()),
    path: Array.from({ length: this.maxRacers }, () => new THREE.Vector4()),
    offset: Array.from({ length: this.maxRacers }, () => new THREE.Vector3()),
    color: Array.from({ length: this.maxRacers }, () => new THREE.Color()),
    count: { value: 0 },
    box: new THREE.Box3(),
  };
  private readonly buffers: RibbonBuffer[][];
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly geometry: THREE.BufferGeometry;
  private readonly mesh: THREE.Mesh<
    THREE.BufferGeometry,
    THREE.MeshBasicMaterial
  >;
  private readonly nozzleWorld = new THREE.Vector3();
  private readonly rightWorld = new THREE.Vector3();
  private readonly upWorld = new THREE.Vector3();
  private readonly stepDelta = new THREE.Vector3();
  private readonly tailPoint = new THREE.Vector3();
  private readonly tailRight = new THREE.Vector3();
  private readonly tailUp = new THREE.Vector3();
  private readonly colorA = new THREE.Color();
  private readonly colorB = new THREE.Color();

  constructor(scene: THREE.Object3D) {
    this.buffers = Array.from({ length: this.maxRacers }, () =>
      Array.from({ length: ENGINES }, makeBuffer),
    );
    // 2 crossed planes * MAX_SEGMENTS quads * 6 vertices per quad
    const quadsPerEngine = MAX_SEGMENTS * 2;
    const totalVertices = this.maxRacers * ENGINES * quadsPerEngine * 6;
    this.positions = new Float32Array(totalVertices * 3);
    this.colors = new Float32Array(totalVertices * 3);
    const uvs = new Float32Array(totalVertices * 2);

    let uvOffset = 0;
    for (let r = 0; r < this.maxRacers * ENGINES * 2; r++) {
      for (let s = 0; s < MAX_SEGMENTS; s++) {
        const u0 = s / MAX_SEGMENTS;
        const u1 = (s + 1) / MAX_SEGMENTS;
        uvs[uvOffset++] = u0;
        uvs[uvOffset++] = 0;
        uvs[uvOffset++] = u0;
        uvs[uvOffset++] = 1;
        uvs[uvOffset++] = u1;
        uvs[uvOffset++] = 1;
        uvs[uvOffset++] = u0;
        uvs[uvOffset++] = 0;
        uvs[uvOffset++] = u1;
        uvs[uvOffset++] = 1;
        uvs[uvOffset++] = u1;
        uvs[uvOffset++] = 0;
      }
    }

    this.geometry = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.positions, 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute("position", posAttr);
    this.geometry.setAttribute("color", colAttr);
    this.geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));

    const material = new THREE.MeshBasicMaterial({
      map: ribbonTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      forceSinglePass: true,
    });
    this.mesh = new THREE.Mesh(this.geometry, material);
    this.mesh.name = "craft-plasma-trails";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.raycast = () => {};
    scene.add(this.mesh);
  }

  reset() {
    this.wake.count.value = 0;
    for (const pair of this.buffers) {
      for (const buffer of pair) buffer.count = 0;
    }
    this.positions.fill(0);
    this.colors.fill(0);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }

  private pushSample(buf: RibbonBuffer) {
    if (
      buf.count === 0 ||
      this.nozzleWorld.distanceToSquared(buf.points[0]) > TELEPORT_DISTANCE_SQ
    ) {
      for (let i = 0; i < MAX_NODES; i++) {
        buf.points[i].copy(this.nozzleWorld);
        buf.rights[i].copy(this.rightWorld);
        buf.ups[i].copy(this.upWorld);
      }
      buf.count = 1;
      return;
    }

    if (buf.count === 1) {
      if (this.nozzleWorld.distanceToSquared(buf.points[0]) < 1e-6) return;
      buf.points[1].copy(buf.points[0]);
      buf.rights[1].copy(buf.rights[0]);
      buf.ups[1].copy(buf.ups[0]);
      buf.count = 2;
    }

    // Subdivide coarse frame jumps and accumulate fine frame steps to fixed ANCHOR_STEP spacing.
    let guard = 0;
    while (guard < MAX_SEGMENTS) {
      this.stepDelta.subVectors(this.nozzleWorld, buf.points[1]);
      const dist = this.stepDelta.length();
      if (dist < ANCHOR_STEP) break;
      const frac = ANCHOR_STEP / dist;
      for (let i = MAX_NODES - 1; i > 1; i--) {
        buf.points[i].copy(buf.points[i - 1]);
        buf.rights[i].copy(buf.rights[i - 1]);
        buf.ups[i].copy(buf.ups[i - 1]);
      }
      buf.points[1].copy(buf.points[2]).addScaledVector(this.stepDelta, frac);
      buf.rights[1].copy(buf.rights[2]).lerp(this.rightWorld, frac).normalize();
      buf.ups[1].copy(buf.ups[2]).lerp(this.upWorld, frac).normalize();
      buf.count = Math.min(MAX_NODES, buf.count + 1);
      guard++;
    }

    buf.points[0].copy(this.nozzleWorld);
    buf.rights[0].copy(this.rightWorld);
    buf.ups[0].copy(this.upWorld);
  }

  update(race: Race, ships: Craft[], demo: boolean, night: boolean) {
    this.wake.count.value = 0;
    const wakeBounds = this.wake.box.makeEmpty();
    let cursor = 0;
    const writeZero = (quads: number) => {
      const floats = quads * 6 * 3;
      this.positions.fill(0, cursor, cursor + floats);
      this.colors.fill(0, cursor, cursor + floats);
      cursor += floats;
    };

    const quadsPerEngine = MAX_SEGMENTS * 2;
    for (let id = 0; id < this.maxRacers; id++) {
      const racer = race.racers[id];
      const ship = ships[id];
      const pair = this.buffers[id];
      if (!racer || !ship || !ship.visible || (!demo && racer.eliminated)) {
        for (const buffer of pair) buffer.count = 0;
        writeZero(ENGINES * quadsPerEngine);
        continue;
      }

      const speedFactor = THREE.MathUtils.clamp((racer.speed - 14) / 145, 0, 1);
      const boost = racer.boost;
      const isPlayer = !demo && racer === race.player;
      const palette = TRAIL_PALETTES[racer.craft % TRAIL_PALETTES.length];
      // Exact world-space trail length: ~30 m at cruise, ~42 m under boost (tighter on player).
      const targetLength =
        (14 + speedFactor * 16 + boost * 12) * (isPlayer ? 0.82 : 1.0);
      const baseHalfWidth =
        (0.17 + speedFactor * 0.17 + boost * 0.21) * (isPlayer ? 0.68 : 0.94);
      const intensity =
        speedFactor *
        (night ? 0.84 : 0.7) *
        (isPlayer ? 0.5 : 0.88) *
        (1 + boost * 0.42);

      this.rightWorld.set(1, 0, 0).applyQuaternion(ship.quaternion);
      this.upWorld.set(0, 1, 0).applyQuaternion(ship.quaternion);

      for (let e = 0; e < ENGINES; e++) {
        const buf = pair[e];
        this.nozzleWorld
          .copy(NOZZLE_OFFSETS[e])
          .applyQuaternion(ship.quaternion)
          .add(ship.position);
        this.pushSample(buf);

        if (speedFactor <= 0.01 || buf.count < 2) {
          writeZero(quadsPerEngine);
          continue;
        }

        const availableSegs = buf.count - 1;
        for (let plane = 0; plane < 2; plane++) {
          const axisScale = plane === 0 ? 1 : 0.68;
          let cumDist = 0;
          let done = false;
          for (let s = 0; s < MAX_SEGMENTS; s++) {
            if (done || s >= availableSegs) {
              writeZero(1);
              continue;
            }
            const p0 = buf.points[s];
            const rawP1 = buf.points[s + 1];
            const segLen = p0.distanceTo(rawP1);
            if (segLen < 1e-5) {
              writeZero(1);
              continue;
            }

            let p1 = rawP1;
            let d1 = plane === 0 ? buf.rights[s + 1] : buf.ups[s + 1];
            let nextDist = cumDist + segLen;
            if (nextDist >= targetLength) {
              const frac = (targetLength - cumDist) / segLen;
              this.tailPoint.copy(p0).lerp(rawP1, frac);
              this.tailRight
                .copy(buf.rights[s])
                .lerp(buf.rights[s + 1], frac)
                .normalize();
              this.tailUp
                .copy(buf.ups[s])
                .lerp(buf.ups[s + 1], frac)
                .normalize();
              p1 = this.tailPoint;
              d1 = plane === 0 ? this.tailRight : this.tailUp;
              nextDist = targetLength;
              done = true;
            }

            const t0 = cumDist / targetLength;
            const t1 = nextDist / targetLength;
            cumDist = nextDist;

            const w0 = baseHalfWidth * axisScale * (1 - t0 * 0.92);
            const w1 = baseHalfWidth * axisScale * (1 - t1 * 0.92);
            const a0 = Math.pow(1 - t0, 2.15) * intensity;
            const a1 = Math.pow(1 - t1, 2.15) * intensity;

            this.colorA
              .copy(t0 < 0.12 ? palette.core : palette.mid)
              .lerp(
                t0 < 0.12 ? palette.mid : palette.tail,
                t0 < 0.12 ? t0 / 0.12 : (t0 - 0.12) / 0.88,
              )
              .multiplyScalar(a0);
            this.colorB
              .copy(t1 < 0.12 ? palette.core : palette.mid)
              .lerp(
                t1 < 0.12 ? palette.mid : palette.tail,
                t1 < 0.12 ? t1 / 0.12 : (t1 - 0.12) / 0.88,
              )
              .multiplyScalar(a1);

            const d0 = plane === 0 ? buf.rights[s] : buf.ups[s];

            const ax = p0.x - d0.x * w0;
            const ay = p0.y - d0.y * w0;
            const az = p0.z - d0.z * w0;
            const bx = p0.x + d0.x * w0;
            const by = p0.y + d0.y * w0;
            const bz = p0.z + d0.z * w0;
            const cx = p1.x + d1.x * w1;
            const cy = p1.y + d1.y * w1;
            const cz = p1.z + d1.z * w1;
            const dx = p1.x - d1.x * w1;
            const dy = p1.y - d1.y * w1;
            const dz = p1.z - d1.z * w1;

            // Triangle 1: a, b, c
            this.positions[cursor] = ax;
            this.positions[cursor + 1] = ay;
            this.positions[cursor + 2] = az;
            this.colors[cursor] = this.colorA.r;
            this.colors[cursor + 1] = this.colorA.g;
            this.colors[cursor + 2] = this.colorA.b;

            this.positions[cursor + 3] = bx;
            this.positions[cursor + 4] = by;
            this.positions[cursor + 5] = bz;
            this.colors[cursor + 3] = this.colorA.r;
            this.colors[cursor + 4] = this.colorA.g;
            this.colors[cursor + 5] = this.colorA.b;

            this.positions[cursor + 6] = cx;
            this.positions[cursor + 7] = cy;
            this.positions[cursor + 8] = cz;
            this.colors[cursor + 6] = this.colorB.r;
            this.colors[cursor + 7] = this.colorB.g;
            this.colors[cursor + 8] = this.colorB.b;

            // Triangle 2: a, c, d
            this.positions[cursor + 9] = ax;
            this.positions[cursor + 10] = ay;
            this.positions[cursor + 11] = az;
            this.colors[cursor + 9] = this.colorA.r;
            this.colors[cursor + 10] = this.colorA.g;
            this.colors[cursor + 11] = this.colorA.b;

            this.positions[cursor + 12] = cx;
            this.positions[cursor + 13] = cy;
            this.positions[cursor + 14] = cz;
            this.colors[cursor + 12] = this.colorB.r;
            this.colors[cursor + 13] = this.colorB.g;
            this.colors[cursor + 14] = this.colorB.b;

            this.positions[cursor + 15] = dx;
            this.positions[cursor + 16] = dy;
            this.positions[cursor + 17] = dz;
            this.colors[cursor + 15] = this.colorB.r;
            this.colors[cursor + 16] = this.colorB.g;
            this.colors[cursor + 17] = this.colorB.b;

            cursor += 18;
          }
        }
      }
      const [left, right] = pair;
      const sample = Math.min(
        left.count - 1,
        right.count - 1,
        Math.round((targetLength * 0.42) / ANCHOR_STEP),
      );
      if (sample > 0 && speedFactor > 0.01) {
        const index = this.wake.count.value++;
        const start = this.wake.start[index].lerpVectors(
          left.points[0],
          right.points[0],
          0.5,
        );
        this.wake.offset[index].subVectors(right.points[0], start);
        const delta = this.stepDelta
          .lerpVectors(left.points[sample], right.points[sample], 0.5)
          .sub(start);
        this.wake.path[index].set(
          delta.x,
          delta.y,
          delta.z,
          1 / Math.max(0.001, delta.lengthSq()),
        );
        wakeBounds.expandByPoint(left.points[0]).expandByPoint(right.points[0]);
        const end = delta.add(start);
        this.nozzleWorld.copy(end).add(this.wake.offset[index]);
        wakeBounds.expandByPoint(this.nozzleWorld);
        this.nozzleWorld.copy(end).sub(this.wake.offset[index]);
        wakeBounds.expandByPoint(this.nozzleWorld);
        this.wake.color[index]
          .copy(palette.mid)
          .multiplyScalar(
            speedFactor * (night ? 0.95 : 0.69) * (1 + boost * 0.7),
          );
      }
    }

    wakeBounds.expandByScalar(Math.sqrt(24));
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
  }
}
