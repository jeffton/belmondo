import type { SkyStory } from "./expansion-skies.ts";

const lattice = new Float32Array(256 * 256);
let seed = 193;
for (let i = 0; i < lattice.length; i++) {
  seed = (seed * 16807) % 2147483647;
  lattice[i] = seed / 1073741824 - 1;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const ramp = (t: number) => ease(Math.min(1, Math.max(0, t)));
const rgb = (hex: number) => [hex >> 16, (hex >> 8) & 255, hex & 255];

// The panorama repeats along longitude. Interpolate each noise column once,
// and sample its latitude only within the envelope of a weather front.
function column(u: number, frequency: number, angular = false) {
  const x = u * frequency;
  const left = Math.floor(x);
  const a = left % frequency;
  const b = (left + 1) % frequency;
  const t = angular ? x - left : ease(x - left);
  const row = (y: number) => {
    const i = (y & 255) << 8;
    return (1 - t) * lattice[i + (a & 255)] + t * lattice[i + (b & 255)];
  };
  return (v: number) => {
    const j = Math.floor(v);
    const f = ease(v - j);
    return row(j) * (1 - f) + row(j + 1) * f;
  };
}

export function ridgeLight(story: SkyStory, u: number, sunAngle: number) {
  const scale = story.weather.relief;
  if (!scale) return { height: 1, near: 1, sun: 0, snowline: 0 };
  const theta = u * 2 * Math.PI;
  const shelf = column(u, 37, true)(18);
  const ledge = column(u, 83, true)(61);
  const rake = Math.sin(theta * 37 + ledge);
  const scree = column(u, 207, true)(5);
  const peak = shelf + 0.49 * ledge + 0.23 * scree;
  const sun = ramp(
    0.5 + 0.8 * rake * Math.sin(sunAngle - theta) + 0.35 * shelf,
  );
  return {
    height: 1 + peak * scale,
    near: 1 + (0.6 * rake - shelf) * scale * 0.62,
    sun,
    snowline: 0.147 - 0.033 * sun + 0.016 * ledge + 0.008 * scree,
  };
}

export function cloudFront(
  course: string,
  story: SkyStory,
  u: number,
  sunAngle: number,
) {
  const air = story.weather;
  const shade = rgb(air.shade),
    body = rgb(story.cloud),
    rim = rgb(air.rim);
  if (course === "PALM BREAKER") {
    const coral = ramp((u - 0.29) * 11) * ramp((0.79 - u) * 14);
    for (const [tint, warm] of [
      [shade, rgb(0xc67692)],
      [body, rgb(0xff9f7d)],
      [rim, rgb(0xffebad)],
    ])
      for (let i = 0; i < 3; i++) tint[i] += (warm[i] - tint[i]) * coral;
  }
  const angle = (u - 0.5) * 2 * Math.PI;
  const direction = Math.sin(sunAngle - angle);
  const broad = column(u, 31),
    fold = column(u, 77),
    curl = column(u, 173),
    wisp = column(u, 409);
  const base = broad(103),
    gust = fold(109);
  const banks: { cover: number; middle: number; half: number }[] = [];
  for (const [center, width, altitude, depth] of story.clouds) {
    const delta = Math.abs(u - center);
    const distance = Math.min(delta, 1 - delta) / width;
    if (distance >= 1) continue;
    const cover = 1 - distance * distance;
    const half = air.depth * depth * (0.32 + 0.68 * cover);
    const middle =
      altitude +
      0.032 * Math.sin(angle * 4 + center * 9) +
      half * (base * 0.24 + gust * 0.12);
    banks.push({ cover, middle, half });
  }
  return (pixel: number[], latitude: number, exposure: number) => {
    const sky = pixel;
    for (const { cover, middle, half } of banks) {
      const h = (latitude - middle) / half;
      if (Math.abs(h) > 1.6) continue;
      const v = (latitude * air.stretch + 0.056 * base + 0.009 * gust) * 6;
      const roll = broad(v + 31),
        ripple = fold(v * 2 + 19);
      const detail = 0.22 * curl(v * 4.7) + 0.095 * wisp(v * 10);
      const profile =
        course === "MONSOON" || course === "PALM BREAKER"
          ? h * h * (h < 0 ? 1.65 : 0.86)
          : h * h;
      const density =
        cover - 0.36 - profile + 0.73 * roll + 0.42 * ripple + detail;
      if (density < -0.07) continue;
      const alpha =
        ramp((density + 0.07) * 5.2) *
        air.opacity *
        ramp(cover * 2.3) *
        exposure;
      const light =
        (air.underlit ? -h : h) +
        0.27 * ripple +
        detail +
        direction * gust * 0.36;
      const silver = ramp((light - 0.25 - density * 0.56) * 2.6);
      const sunlit = ramp((light + 0.44) * 1.28);
      if (pixel === sky) pixel = pixel.slice();
      for (let channel = 0; channel < 3; channel++) {
        const mass = shade[channel] + (body[channel] - shade[channel]) * sunlit;
        const tint = mass + (rim[channel] - mass) * silver;
        pixel[channel] += (tint - pixel[channel]) * alpha;
      }
    }
    return pixel;
  };
}
