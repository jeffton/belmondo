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
  const warm = tower % 5 !== 2;
  const lamp = warm ? [231, 154, 95] : [99, 197, 212];
  const bay = Math.floor((local - 0.28) / 0.14);
  const floor = Math.floor(latitude * 148);
  const row = (floor + 2 * tower) % (5 + (tower % 3));
  const shaft = tower % 4 === 0 && bay === 0 && level < 0.84;
  const crown = tower % 3 !== 0 && level > 0.94 && local > 0.37 && local < 0.63;
  if (bay < 0 || bay > 3 || (!shaft && !crown && (level > 0.83 || row > 2)))
    return color;
  const dark = (bay * 3 + tower + Math.floor(floor / 4)) % 7 < 2;
  const light = crown
    ? 0.78
    : shaft
      ? 0.52
      : dark
        ? 0.1
        : row === 0
          ? 0.64
          : 0.3;
  return color.map((v, i) => v + light * (lamp[i] - v));
}
