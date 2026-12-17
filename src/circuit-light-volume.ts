import * as THREE from "three";
import { circuitSources, skyCover, type LightStrip } from "./light-sources.ts";
import { roadStructure } from "./road-ground-profile.ts";
import type { Track } from "./track.ts";

const spacing = 7;
const cells = 8;
const samples = cells + 1;
const block = spacing * cells;

function captureRoofs(scene: THREE.Object3D, track: Track) {
  const u = Math.ceil(track.length / spacing);
  const [start, end] = track.config.split;
  for (let i = 0; i < u; i++) {
    const mid = (i + 0.5) / u;
    for (const branch of mid > start && mid < end ? [-1, 1] : [0]) {
      if (roadStructure(track, mid, branch) !== "enclosed") continue;
      const a = track.frame((i * track.length) / u, branch);
      const b = track.frame(((i + 1) * track.length) / u, branch);
      skyCover(scene, a.p, b.p, a.width + 12);
    }
  }
}

function texture(
  data: Uint8Array<ArrayBuffer>,
  x: number,
  y: number,
  z: number,
) {
  const volume = new THREE.Data3DTexture(data, x, y, z);
  volume.format = THREE.RGBAFormat;
  volume.magFilter = volume.minFilter = THREE.LinearFilter;
  volume.needsUpdate = true;
  return volume;
}

function illuminate(
  source: LightStrip,
  origin: THREE.Vector3,
  offset: number,
  width: number,
  pixels: Uint8Array,
  directions: Uint8Array,
) {
  const { start, end, radius, color, cover, ceiling } = source;
  const dx = end.x - start.x,
    dy = end.y - start.y,
    dz = end.z - start.z;
  const lengthSquared = dx * dx + dy * dy + dz * dz;
  const first = (v: number, a: number, b: number) =>
    Math.max(0, Math.ceil((Math.min(a, b) - radius - v) / spacing));
  const last = (v: number, a: number, b: number) =>
    Math.min(cells, Math.floor((Math.max(a, b) + radius - v) / spacing));
  const x0 = first(origin.x, start.x, end.x),
    x1 = last(origin.x, start.x, end.x);
  const y0 = first(origin.y, start.y, end.y),
    y1 = last(origin.y, start.y, end.y);
  const z0 = first(origin.z, start.z, end.z),
    z1 = last(origin.z, start.z, end.z);
  for (let z = z0; z <= z1; z++)
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const a = start.x - origin.x - x * spacing,
          b = start.y - origin.y - y * spacing,
          c = start.z - origin.z - z * spacing;
        const t = lengthSquared
          ? Math.max(
              0,
              Math.min(1, -(a * dx + b * dy + c * dz) / lengthSquared),
            )
          : 0;
        const vx = a + t * dx,
          vy = b + t * dy,
          vz = c + t * dz;
        const distanceSquared = vx * vx + vy * vy + vz * vz;
        const amount = 1 - distanceSquared / (radius * radius);
        if (amount <= 0) continue;
        const i = 4 * (offset + x + width * (y + width * z));
        if (cover) {
          const beyond =
            Math.abs(vx * dx + vy * dy + vz * dz) / Math.sqrt(lengthSquared);
          const shade =
            THREE.MathUtils.smoothstep(amount, 0, 0.65) *
            (1 - THREE.MathUtils.smoothstep(beyond, 0, spacing * 1.5));
          pixels[i + 3] = Math.max(pixels[i + 3], Math.round(255 * shade));
          continue;
        }
        // A tunnel fitting cannot light the open deck above its ceiling.
        const above = ceiling
          ? -(vx * ceiling.x + vy * ceiling.y + vz * ceiling.z)
          : 0;
        const intensity =
          255 *
          amount *
          amount *
          (1 - THREE.MathUtils.smoothstep(above, 0, spacing * 1.5));
        const r = Math.round(color.r * intensity),
          g = Math.round(color.g * intensity),
          bLight = Math.round(color.b * intensity);
        pixels[i] = Math.max(pixels[i], r);
        pixels[i + 1] = Math.max(pixels[i + 1], g);
        pixels[i + 2] = Math.max(pixels[i + 2], bLight);
        const strength = Math.max(r, g, bLight);
        if (strength <= directions[i + 3]) continue;
        const scale = 127 / Math.sqrt(distanceSquared + spacing * spacing);
        directions[i] = 128 + vx * scale;
        directions[i + 1] = 128 + vy * scale;
        directions[i + 2] = 128 + vz * scale;
        directions[i + 3] = strength;
      }
}

/** Sparse trilinear light volume. Adjacent bricks share their boundary samples. */
export function bakeLights(sources: LightStrip[]) {
  const bounds = new THREE.Box3();
  const region = new THREE.Box3();
  const pages = new Map<
    string,
    { corner: THREE.Vector3; layers: LightStrip[] }
  >();
  for (const source of sources) {
    region
      .makeEmpty()
      .expandByPoint(source.start)
      .expandByPoint(source.end)
      .expandByScalar(source.radius);
    region.min.divideScalar(block).floor();
    region.max.divideScalar(block).floor();
    bounds.union(region);
    for (let z = region.min.z; z <= region.max.z; z++)
      for (let y = region.min.y; y <= region.max.y; y++)
        for (let x = region.min.x; x <= region.max.x; x++) {
          const id = x + ":" + y + ":" + z;
          let page = pages.get(id);
          if (!page)
            pages.set(
              id,
              (page = { corner: new THREE.Vector3(x, y, z), layers: [] }),
            );
          page.layers.push(source);
        }
  }
  const size = bounds.getSize(new THREE.Vector3()).addScalar(1);
  const { x, y, z } = size;
  const index = new Uint8Array(x * y * z * 4);
  const across = Math.ceil(Math.cbrt(pages.size));
  const width = across * samples;
  const depth = Math.ceil(pages.size / (across * across)) * samples;
  const colors = new Uint8Array(width * width * depth * 4);
  const directions = new Uint8Array(colors.length);
  for (let i = 0; i < directions.length; i += 4)
    directions[i] = directions[i + 1] = directions[i + 2] = 128;
  const cube = new THREE.Vector3();
  let n = 0;
  for (const { corner, layers } of pages.values()) {
    const slot = cube.copy(corner).sub(bounds.min);
    const i = 4 * (slot.x + x * (slot.y + y * slot.z));
    const a = n % across,
      b = Math.floor(n / across) % across,
      c = Math.floor(n / (across * across));
    index[i] = a;
    index[i + 1] = b;
    index[i + 2] = c;
    index[i + 3] = 255;
    const offset = samples * (a + width * (b + width * c));
    const origin = corner.multiplyScalar(block);
    for (const source of layers)
      illuminate(source, origin, offset, width, colors, directions);
    n++;
  }
  const table = texture(index, x, y, z);
  table.magFilter = table.minFilter = THREE.NearestFilter;
  const irradiance = texture(colors, width, width, depth);
  const direction = texture(directions, width, width, depth);
  return {
    uniforms: {
      circuitOrigin: { value: bounds.min },
      circuitPages: { value: table },
      circuitIrradiance: { value: irradiance },
      circuitDirection: { value: direction },
    },
    dispose() {
      table.dispose();
      irradiance.dispose();
      direction.dispose();
    },
  };
}

export function circuitVolume(scene: THREE.Object3D, track: Track) {
  captureRoofs(scene, track);
  return bakeLights(circuitSources(scene));
}

export const volumeShader = `
uniform highp sampler3D circuitPages;
uniform highp sampler3D circuitIrradiance;
uniform highp sampler3D circuitDirection;
uniform vec3 circuitOrigin;
vec4 circuitLight(vec3 p, vec3 n, out vec3 aim) {
  aim=vec3(0.0);
  vec3 cell = p * (1.0 / ${block}.0);
  vec3 page = floor(cell) - circuitOrigin;
  if (any(lessThan(page, vec3(0.0))) || any(greaterThanEqual(page, vec3(textureSize(circuitPages, 0))))) return vec4(0.0);
  vec4 slot = texelFetch(circuitPages, ivec3(page), 0);
  if (slot.a == 0.0) return vec4(0.0);
  vec3 uvw = (round(slot.xyz * 255.0) * ${samples}.0 + fract(cell) * ${cells}.0 + 0.5) / vec3(textureSize(circuitIrradiance, 0));
  vec4 light = texture(circuitIrradiance, uvw);
  if (max(max(light.r,light.g),light.b)>0.0) aim = (texture(circuitDirection, uvw).xyz * 255.0 - 128.0) / 127.0;
  return vec4(light.rgb * (0.32 + 0.68 * max(0.0, dot(n, aim))), light.a);
}
`;
