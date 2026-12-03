import * as THREE from "three";

function periodicGrain(size: number, random: () => number) {
  const values = Float32Array.from({ length: size * size }, random);
  const at = (x: number, y: number) => values[(y % size) * size + (x % size)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = Math.floor(u * size);
    const y = Math.floor(v * size);
    const sx = smooth(u * size - x);
    const sy = smooth(v * size - y);
    const low = THREE.MathUtils.lerp(at(x, y), at(x + 1, y), sx);
    const high = THREE.MathUtils.lerp(at(x, y + 1), at(x + 1, y + 1), sx);
    return THREE.MathUtils.lerp(low, high, sy) - 0.5;
  };
}

export function asphaltTexture() {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 3181;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const paving = periodicGrain(3, random);
  const aggregate = periodicGrain(17, random);
  const grit = periodicGrain(59, random);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const tone =
        163 +
        8 * paving(u, v) +
        16 * aggregate(u, v) +
        34 * grit(u, v) +
        28 * (random() - 0.5);
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = Math.round(tone);
      pixels[i + 3] = 255;
    }

  const texture = new THREE.DataTexture(pixels, size, size);
  texture.name = "deck-asphalt";
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
