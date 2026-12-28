import * as THREE from "three";
import type { CircuitTextures } from "./environment.ts";
import type { LampSurface } from "./scenic-site.ts";

const surfaces = new WeakMap<CircuitTextures, LampSurface>();

// One row of rooms. Mipmaps integrate the ceiling coves, blinds and worktops
// into the colour of the glass as the whole storey recedes below a pixel.
function roomStrip() {
  const pixels = new Uint8Array(256 * 32 * 4);
  const levels = [1, 0.86, 0.58, 1, 0.94, 0.36, 0.74, 0.96];
  for (let x = 0; x < 256; x++) {
    const bay = x >> 5,
      u = x % 32;
    for (let y = 0; y < 32; y++) {
      let value = 98 + 5.4 * y;
      if (y >= 22) value = 205;
      if (y >= 22 && y < 27 && u > 4 && u < 27) value = 255;
      if (bay === 2 || bay === 6) {
        if (y >= 15 && y % 4 < 2) value *= 0.42;
      }
      if (y < 7 || (bay % 3 === 1 && y < 12 && u < 16)) value *= 0.33;
      if (u < 2 || u >= 31 || y < 2 || y > 29) value = 24;
      const light = value * levels[bay];
      const index = 4 * (y * 256 + x);
      pixels[index] = light;
      pixels[index + 1] = light;
      pixels[index + 2] = Math.min(255, 0.86 * light + 35);
      pixels[index + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, 256, 32);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

function glassUV(vertices: THREE.Vector3[], uv: number[]) {
  const [a, b, , d] = vertices;
  const vertical = Math.abs(b.y - a.y) > 0.5;
  const high = vertical ? b : d;
  const height = d ? Math.abs(high.y - a.y) : 0;
  const width = d ? a.distanceTo(vertical ? d : b) : 0;
  if (height === 0 || width < 2) {
    const sill = !d || width > 5 || height > 5;
    for (let i = 0; i < vertices.length; i++) uv.push(0.06, sill ? 0.14 : 0.73);
    return;
  }
  if (height < 3 || width < 4) {
    for (const point of vertices)
      uv.push(0.06, point.y > Math.min(a.y, high.y) ? 0.83 : 0.37);
    return;
  }
  const rows = Math.max(1, Math.round(height / 13));
  const bays = Math.max(
    1,
    Math.round(width / Math.max(7, (height * 1.24) / rows)),
  );
  const u = (Math.abs(Math.round(a.x + a.z)) % 8) / 8;
  const v = high.y > a.y ? 0 : rows;
  const end = u + bays / 8;
  if (vertical) uv.push(u, v, u, rows - v, end, rows - v, end, v);
  else uv.push(u, v, end, v, end, rows - v, u, rows - v);
}

export function nightGlazing(textures: CircuitTextures) {
  let surface = surfaces.get(textures);
  if (!surface) {
    surface = { map: roomStrip(), uv: glassUV };
    surfaces.set(textures, surface);
  }
  return surface;
}
