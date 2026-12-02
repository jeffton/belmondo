// Broad architectural marks survive the LOWRES framebuffer and mip filtering.
// Each district has its own tower rhythm; no per-texel occupancy noise.
const HEIGHTS = [0.42, 0.69, 0.52, 1, 0.78, 0.36, 0.61, 0.89];
const WIDTHS = [1.2, 0.8, 1.5, 1, 1.3, 0.7, 1.1, 1.4];
const TOTAL_WIDTH = WIDTHS.reduce((sum, width) => sum + width, 0);

export function vesperTower(p: number, district: number) {
  let position = p * TOTAL_WIDTH;
  let tower = 0;
  while (position >= WIDTHS[tower] && tower < WIDTHS.length - 1) {
    position -= WIDTHS[tower++];
  }
  const local = position / WIDTHS[tower];
  const identity = tower + district * 3;
  const roof = HEIGHTS[identity % HEIGHTS.length];
  // Stepped setback crown, angled pinnacle or antenna spire breaks boxy horizons.
  let height = roof;
  if (local > 0.91) {
    height = 0.045;
  } else if (identity % 3 === 0 && local > 0.44 && local < 0.52) {
    height = Math.min(1.12, roof * 1.18);
  } else if (identity % 3 === 1 && local < 0.28) {
    height = roof * 0.78;
  } else if (local < 0.22) {
    height = roof * 0.84;
  }
  return { height, tower: identity, local };
}

export function vesperFacade(
  city: { height: number; local: number; tower: number },
  latitude: number,
  height: number,
) {
  const { local, tower } = city;
  const side = local < 0.22;
  const color = side
    ? [18, 17, 29]
    : tower % 3 === 0
      ? [38, 28, 42]
      : [27, 25, 40];
  const level = latitude / height;
  if (local > 0.88 || level < 0.16) return color;
  // Crisp aviation beacon / crown glow band at tower tops.
  if (level > 0.93 && local > 0.36 && local < 0.62) {
    return tower % 2 === 0 ? [92, 224, 238] : [235, 146, 88];
  }
  if (level > 0.88) return color;
  // Occupied office blocks, a service spine or an unlit residential tower.
  // Palette and layout belong to whole buildings, not individual source pixels.
  const warm = tower % 5 !== 2;
  const light = warm ? [216, 138, 82] : [88, 186, 206];
  if (tower % 4 === 0 && local > 0.27 && local < 0.35) return light;
  const bands = tower % 4 === 1 ? [0.32, 0.62] : tower % 4 === 2 ? [0.74] : [];
  if (
    !side &&
    local > 0.3 &&
    local < (warm ? 0.78 : 0.69) &&
    bands.some((band) => Math.abs(level - band) < 0.038)
  )
    return light;
  return color;
}
