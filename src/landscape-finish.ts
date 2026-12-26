import * as THREE from "three";

const size = 128;

function joints() {
  let seed = 59;
  function random() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const sites = Array.from({ length: 64 }, () => [
    random(),
    random(),
    random(),
  ]);
  return (u: number, v: number) => {
    const x = Math.floor(u),
      y = Math.floor(v);
    let first = Infinity,
      second = Infinity,
      face = 0;
    for (let j = y - 1; j <= y + 1; j++) {
      for (let i = x - 1; i <= x + 1; i++) {
        const [dx, dy, value] = sites[(j & 7) * 8 + (i & 7)];
        const d = (u - i - dx) ** 2 + (v - j - dy) ** 2;
        if (d < first) {
          second = first;
          first = d;
          face = value;
        } else second = Math.min(second, d);
      }
    }
    const edge = second - first;
    return 0.2 * face + 0.8 * THREE.MathUtils.smoothstep(edge, 0, 0.15);
  };
}

// A single mipmapped relief plate across the whole site. Beds are folded
// horizontally; the two joint scales describe shear planes and broken edges.
export function weatheringPlate(course: string) {
  const ice = course === "WHITEOUT";
  const basalt = course === "CINDERLINE";
  const beds =
    course === "SOLAR ARRAY" ? 1.4 : course === "FAULTLINE" ? 0.45 : 1;
  const cracks = basalt ? 1 : ice ? 0.7 : 0.38;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const fracture = joints();
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size,
        v = y / size;
      const a = u * tau,
        b = v * tau;
      const fold =
        Math.sin(a + 0.65 * Math.cos(b)) +
        0.44 * Math.sin(3 * a - b) +
        0.12 * Math.cos(8 * a + 3 * b);
      const chip = fracture(u * 24, v * 24 + fold);
      const joint = fracture(
        u * (ice ? 16 : 8) + 0.32 * fold + 0.13 * chip,
        v * (basalt ? 8 : 16) + 0.54 * fold,
      );
      const seam = b + 0.19 * fold + 0.04 * chip;
      const bed =
        Math.sin(seam * 4) +
        0.56 * Math.sin(seam * 7) +
        0.23 * Math.cos(seam * 18);
      const offset = (y * size + x) * 4;
      pixels[offset] = 128 + bed * 74 * beds;
      pixels[offset + 1] = 255 * (0.81 + (joint - 0.81) * cracks);
      pixels[offset + 2] = 255 * chip;
      pixels[offset + 3] = 255;
    }
  }
  const plate = new THREE.DataTexture(
    new Uint8Array(pixels.buffer),
    size,
    size,
  );
  plate.wrapS = plate.wrapT = THREE.RepeatWrapping;
  plate.minFilter = THREE.LinearMipmapLinearFilter;
  plate.magFilter = THREE.LinearFilter;
  plate.generateMipmaps = true;
  plate.needsUpdate = true;
  return plate;
}

export type Finish = "stone" | "glass" | "water";

export const finishShader: Record<Finish, string> = {
  stone: `
    vec2 beddingCoord = vec2(dot(p.xz,vec2(.81,-.58)),p.y+dot(p.xz,vec2(.13,.19)))/94.;
    vec3 plate = texture2D(landscapeMap,beddingCoord).rgb;
    float exposure = 1. - smoothstep(.44,.98,abs(n.y));
    float bed = plate.r - .5;
    float facets = plate.g - .81 + .55 * (plate.b - .81);
    vec3 ore = vec3(.28,.2,.17)*bed + vec3(.27,.29,.26)*facets;
    vec3 relief = 1.06 + (.36+.84*exposure)*ore;
    reflectedLight.indirectDiffuse *= relief;
    reflectedLight.directDiffuse *= relief;
  `,
  glass: `
    vec3 view = normalize(p - cameraPosition);
    vec3 ray = reflect(view, n);
    float grazing = 1. - abs(dot(n,view));
    vec3 sky = texture2D(landscapeMap,equirectUv(ray),2.).rgb;
    float glazing = 1.0 - smoothstep(.15,.64,sampledDiffuseColor.g);
    totalEmissiveRadiance += sky * (.045+.17*grazing*grazing) * glazing * smoothstep(-.4,.15,ray.y);
  `,
  water: `
    vec3 view = normalize(p - cameraPosition);
    vec3 ray = reflect(view,n);
    float grazing = 1. - abs(dot(n,view));
    ray.y += (sampledDiffuseColor.g - .35) * .46;
    vec3 sky = texture2D(landscapeMap,equirectUv(normalize(ray)),2.).rgb;
    totalEmissiveRadiance += sky * (.04+.23*grazing*grazing) * max(0.,n.y);
  `,
};
