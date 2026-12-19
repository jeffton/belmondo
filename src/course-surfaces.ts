export type ArchitecturalSurface = "concrete" | "paint" | "facade" | "edge";

export type CourseSurfaceTheme =
  | "palm-deco"
  | "monsoon-hydro"
  | "whiteout-aero"
  | "solar-adobe"
  | "faultline-quarry"
  | "cinder-basalt"
  | "noctilucent-marine"
  | "vesper-metro";

export const COURSE_SURFACE_THEMES: Record<string, CourseSurfaceTheme> = {
  "PALM BREAKER": "palm-deco",
  "KAISEKI COAST": "palm-deco",
  MONSOON: "monsoon-hydro",
  WHITEOUT: "whiteout-aero",
  "SOLAR ARRAY": "solar-adobe",
  FAULTLINE: "faultline-quarry",
  CINDERLINE: "cinder-basalt",
  NOCTILUCENT: "noctilucent-marine",
  "VESPER CIRCUIT": "vesper-metro",
};

export const SURFACE_DIMENSIONS: Record<
  ArchitecturalSurface,
  readonly [number, number]
> = {
  concrete: [256, 512],
  facade: [256, 512],
  paint: [256, 256],
  edge: [128, 128],
};

export function resolveSurfaceTheme(
  courseName?: string,
  palmBreaker = false,
): CourseSurfaceTheme {
  if (courseName && courseName in COURSE_SURFACE_THEMES)
    return COURSE_SURFACE_THEMES[courseName];
  return palmBreaker ? "palm-deco" : "monsoon-hydro";
}

function wrapRect(
  ctx: CanvasRenderingContext2D,
  width: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const start = ((x % width) + width) % width;
  ctx.fillRect(start, y, w, h);
  if (start + w > width) ctx.fillRect(start - width, y, w, h);
}

function vGrad(
  ctx: CanvasRenderingContext2D,
  y: number,
  h: number,
  top: string,
  bottom: string,
  mid?: string,
) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, top);
  if (mid) g.addColorStop(0.45, mid);
  g.addColorStop(1, bottom);
  return g;
}

function hGrad(
  ctx: CanvasRenderingContext2D,
  x: number,
  w: number,
  left: string,
  right: string,
  mid?: string,
) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, left);
  if (mid) g.addColorStop(0.5, mid);
  g.addColorStop(1, right);
  return g;
}

function bevelBand(
  ctx: CanvasRenderingContext2D,
  w: number,
  y: number,
  h: number,
  top: string,
  bottom: string,
  groove = "#7d888b",
  lip = "#f4f1e4",
) {
  ctx.fillStyle = vGrad(ctx, y, h, top, bottom);
  ctx.fillRect(0, y, w, h);
  ctx.fillStyle = groove;
  ctx.fillRect(0, y, w, 3);
  ctx.fillStyle = lip;
  ctx.fillRect(0, y + 3, w, 3);
}

// ---------------------------------------------------------------------------
// 1. PALM BREAKER — 1980s coastal Art Deco travertine, marine louvers & ribbons
// ---------------------------------------------------------------------------
function palmConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  const courses = [
    [0, 108, "#f0ebdc", "#d6d4c7"],
    [108, 66, "#e8e6da", "#cfd2c9"],
    [174, 126, "#f2eee1", "#d9d6c8"],
    [300, 78, "#e6e4d8", "#cdd0c7"],
    [378, 134, "#eee9db", "#d5d3c6"],
  ] as const;
  for (const [y, h, top, bot] of courses)
    bevelBand(ctx, 256, y, h, top, bot, "#8d9693", "#fbf8ed");

  // Double horizontal Art Deco speedline coves.
  for (const y of [92, 160, 282, 364]) {
    ctx.fillStyle = "#6e7d7c";
    ctx.fillRect(0, y, 256, 5);
    ctx.fillStyle = "#fdfaf0";
    ctx.fillRect(0, y + 5, 256, 5);
    ctx.fillStyle = "#919f9c";
    ctx.fillRect(0, y + 10, 256, 3);
  }
  // Sculpted asymmetric fluted vertical pilaster piers.
  for (const px of [20, 172]) {
    ctx.fillStyle = "#bfc8c2";
    ctx.fillRect(px, 0, 36, 512);
    for (let f = 0; f < 3; f++) {
      const fx = px + 3 + f * 10;
      ctx.fillStyle = hGrad(ctx, fx, 10, "#75878a", "#fbf8ec", "#d5dcd5");
      ctx.fillRect(fx, 0, 9, 512);
    }
    ctx.fillStyle = "#64767b";
    ctx.fillRect(px - 3, 0, 3, 512);
    ctx.fillStyle = "#fcf9ee";
    ctx.fillRect(px + 36, 0, 3, 512);
  }
  // Restrained coral-turquoise Deco chevron medallion on one course.
  ctx.fillStyle = "#6e848b";
  ctx.fillRect(72, 212, 86, 12);
  ctx.fillStyle = accent;
  ctx.fillRect(76, 215, 78, 5);
  ctx.fillStyle = "#f7f3e6";
  ctx.fillRect(76, 224, 78, 2);
}

function palmPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Sweeping horizontal marine brise-soleil & aerodynamic hull cladding.
  ctx.fillStyle = vGrad(ctx, 0, 256, "#ecebe1", "#cfd5d2");
  ctx.fillRect(0, 0, 256, 256);

  // Broad upper & lower bullnose aluminum fascia beams.
  bevelBand(ctx, 256, 0, 58, "#f3f1e7", "#d8ddd9", "#78888d", "#faf8ef");
  bevelBand(ctx, 256, 172, 84, "#ebeae0", "#cfd6d3", "#74848a", "#f8f6ec");

  // Continuous horizontal louvered marine sun-screen band (y=58..172).
  ctx.fillStyle = "#8a999e";
  ctx.fillRect(0, 58, 256, 114);
  for (let y = 64; y < 166; y += 16) {
    ctx.fillStyle = vGrad(ctx, y, 12, "#f0efe5", "#bcc7c8");
    ctx.fillRect(0, y, 256, 11);
    ctx.fillStyle = "#64767e";
    ctx.fillRect(0, y + 11, 256, 4);
  }
  // Two wide sculptural awning brackets (asymmetric, not square grid).
  for (const x of [34, 184]) {
    ctx.fillStyle = "#6a7b82";
    ctx.fillRect(x - 2, 54, 16, 122);
    ctx.fillStyle = hGrad(ctx, x, 12, "#eef0e6", "#bcc5c6");
    ctx.fillRect(x, 54, 12, 122);
  }
  // Sleek aerodynamic accent pin-stripe along the lower bullnose.
  ctx.fillStyle = "#6a7d84";
  ctx.fillRect(0, 206, 256, 6);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 208, 256, 2);
}

function palmFacade(ctx: CanvasRenderingContext2D, accent: string) {
  // Continuous sweeping Art Deco coastal ribbon windows & sun-hood slabs.
  ctx.fillStyle = "#e6e6db";
  ctx.fillRect(0, 0, 256, 512);
  const floors = [
    [0, 128],
    [128, 128],
    [256, 128],
    [384, 128],
  ] as const;
  for (const [y, h] of floors) {
    // Pale overhanging concrete balcony spandrel slab with rounded shadow soffit.
    ctx.fillStyle = vGrad(ctx, y, 42, "#f6f3e8", "#d6dbd6");
    ctx.fillRect(0, y, 256, 42);
    ctx.fillStyle = "#83969c";
    ctx.fillRect(0, y + 36, 256, 6);
    ctx.fillStyle = "#5a727b";
    ctx.fillRect(0, y + 42, 256, 8);

    // Continuous panoramic coastal glass band.
    const glassY = y + 50;
    const glassH = h - 58;
    const g = ctx.createLinearGradient(0, glassY, 0, glassY + glassH);
    g.addColorStop(0, "#234353");
    g.addColorStop(0.32, "#3c697a");
    g.addColorStop(0.68, "#6a95a0");
    g.addColorStop(1, "#355868");
    ctx.fillStyle = g;
    ctx.fillRect(0, glassY, 256, glassH);

    // Soft diagonal coastal sky reflection slashes (seamless period 256).
    ctx.fillStyle = "rgba(225, 244, 245, 0.16)";
    for (const sx of [20, 148]) {
      ctx.beginPath();
      ctx.moveTo(sx, glassY);
      ctx.lineTo(sx + 48, glassY);
      ctx.lineTo(sx + 18, glassY + glassH);
      ctx.lineTo(sx - 18, glassY + glassH);
      ctx.closePath();
      ctx.fill();
    }

    // Sparse asymmetric vertical mullions & rounded Art Deco corner fin.
    const mullionX = y % 256 === 0 ? [16, 174] : [82, 236];
    for (const mx of mullionX) {
      ctx.fillStyle = "#dce3de";
      ctx.fillRect(mx, glassY, 6, glassH);
      ctx.fillStyle = "#6e848b";
      ctx.fillRect(mx + 6, glassY, 3, glassH);
    }
    // Pale lower window sill rail.
    ctx.fillStyle = "#f2efe3";
    ctx.fillRect(0, y + h - 8, 256, 5);
    ctx.fillStyle = "#8b9ea2";
    ctx.fillRect(0, y + h - 3, 256, 3);
  }
  // Subtle turquoise Deco spandrel trim on one floor.
  ctx.fillStyle = accent;
  ctx.fillRect(0, 142, 256, 4);
}

function palmEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#f0ede1", "#ced5d0");
  ctx.fillRect(0, 0, 128, 128);
  for (const y of [16, 32, 86]) {
    ctx.fillStyle = "#6c7f85";
    ctx.fillRect(0, y, 128, 5);
    ctx.fillStyle = "#faf7ec";
    ctx.fillRect(0, y + 5, 128, 3);
  }
  ctx.fillStyle = "#91a2a4";
  ctx.fillRect(0, 94, 128, 34);
  ctx.fillStyle = "#566a72";
  ctx.fillRect(0, 106, 128, 10);
}

// ---------------------------------------------------------------------------
// 2. MONSOON — Monumental board-formed hydraulic concrete & chevron sluices
// ---------------------------------------------------------------------------
function monsoonConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  const lifts = [
    [0, 108, "#dde0d8", "#c2c9c2"],
    [108, 72, "#d5dad2", "#bcc5be"],
    [180, 134, "#e0e2da", "#c5ccc4"],
    [314, 88, "#d7dcd4", "#bec7c0"],
    [402, 110, "#dce0d7", "#c0c8c0"],
  ] as const;
  for (const [y, h, top, bot] of lifts) {
    ctx.fillStyle = vGrad(ctx, y, h, top, bot);
    ctx.fillRect(0, y, 256, h);
    // Horizontal timber shuttering board impressions (subtle, low contrast).
    for (let py = y + 26; py < y + h - 10; py += 26) {
      ctx.fillStyle = "rgba(88, 102, 98, 0.08)";
      ctx.fillRect(0, py, 256, 2);
      ctx.fillStyle = "rgba(245, 247, 238, 0.11)";
      ctx.fillRect(0, py + 2, 256, 2);
    }
    // Deep recessed cold-joint groove between poured lifts.
    ctx.fillStyle = "#5c6c6b";
    ctx.fillRect(0, y, 256, 5);
    ctx.fillStyle = "#eef1e7";
    ctx.fillRect(0, y + 5, 256, 3);
  }
  // Vertical monsoon rain-weeping & damp runoff curtains from lift joints.
  for (const [x, y, w, h] of [
    [14, 5, 36, 86],
    [110, 113, 44, 60],
    [192, 185, 42, 112],
    [56, 319, 48, 76],
    [154, 407, 46, 94],
  ]) {
    const streak = ctx.createLinearGradient(0, y, 0, y + h);
    streak.addColorStop(0, "rgba(62, 82, 80, 0.46)");
    streak.addColorStop(0.55, "rgba(76, 96, 92, 0.2)");
    streak.addColorStop(1, "rgba(76, 96, 92, 0)");
    ctx.fillStyle = streak;
    ctx.fillRect(x, y, w, h);
  }
  // Sparse wide-spaced tie-cone pockets & one drainage scupper slot.
  for (const [x, y] of [
    [48, 54],
    [184, 54],
    [116, 246],
    [244, 246],
    [64, 456],
    [200, 456],
  ]) {
    ctx.fillStyle = "#697978";
    wrapRect(ctx, 256, x, y, 10, 5);
    ctx.fillStyle = "#e6eae0";
    wrapRect(ctx, 256, x, y + 5, 10, 2);
  }
  // High-water level marker rule.
  ctx.fillStyle = "#4d6161";
  ctx.fillRect(0, 388, 256, 5);
  ctx.fillStyle = accent;
  ctx.fillRect(24, 389, 92, 3);
}

function monsoonPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Heavy chevron-ribbed hydraulic sluice-gate steel plating.
  ctx.fillStyle = vGrad(ctx, 0, 256, "#e3e6de", "#c5cdc7");
  ctx.fillRect(0, 0, 256, 256);

  // Heavy top and bottom welded flange girders.
  bevelBand(ctx, 256, 0, 38, "#eceee6", "#cdd4ce", "#5d6f70", "#f4f6ee");
  bevelBand(ctx, 256, 218, 38, "#e6e9e1", "#c5cec8", "#586a6b", "#f0f2ea");

  // Bold diagonal chevron stiffener ribs spanning the central sluice leaf.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 38, 256, 180);
  ctx.clip();
  for (let offset = -256; offset <= 256; offset += 64) {
    ctx.strokeStyle = "#657778";
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(offset, 128);
    ctx.lineTo(offset + 90, 38);
    ctx.moveTo(offset, 128);
    ctx.lineTo(offset + 90, 218);
    ctx.stroke();

    ctx.strokeStyle = "#eef1e8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(offset + 3, 128);
    ctx.lineTo(offset + 93, 38);
    ctx.moveTo(offset + 3, 128);
    ctx.lineTo(offset + 93, 218);
    ctx.stroke();
  }
  ctx.restore();

  // Horizontal central stiffening spine & recessed intake louver band.
  ctx.fillStyle = "#5f7173";
  ctx.fillRect(0, 121, 256, 14);
  ctx.fillStyle = "#dce2dc";
  ctx.fillRect(0, 124, 256, 6);
  ctx.fillStyle = accent;
  ctx.fillRect(16, 126, 72, 3);
}

function monsoonFacade(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#cfd7d2";
  ctx.fillRect(0, 0, 256, 512);
  for (const y of [0, 170, 340]) {
    const bandH = y === 340 ? 172 : 170;
    // Deep overhanging monsoon rain-hood brow.
    ctx.fillStyle = vGrad(ctx, y, 32, "#e8ece4", "#adb9b4");
    ctx.fillRect(0, y, 256, 32);
    ctx.fillStyle = "#485d5e";
    ctx.fillRect(0, y + 32, 256, 14);

    // Wide recessed control-gallery glazing shaded under the brow.
    const gy = y + 46;
    const gh = bandH - 64;
    ctx.fillStyle = vGrad(ctx, gy, gh, "#1e3740", "#3a6069", "#284c56");
    ctx.fillRect(10, gy, 236, gh);
    // Vertical rain-baffle structural fins (3 wide bays, not square grid).
    for (const fx of [10, 96, 186, 240]) {
      ctx.fillStyle = "#cad3cd";
      ctx.fillRect(fx, gy, 8, gh);
      ctx.fillStyle = "#526869";
      ctx.fillRect(fx + 8, gy, 4, gh);
    }
    ctx.fillStyle = "#e6eae1";
    ctx.fillRect(0, y + bandH - 18, 256, 18);
    ctx.fillStyle = "#6c7f7e";
    ctx.fillRect(0, y + bandH - 4, 256, 4);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(14, 156, 76, 4);
}

function monsoonEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#dde1d9", "#b3beb9");
  ctx.fillRect(0, 0, 128, 128);
  for (const y of [14, 48, 86]) {
    ctx.fillStyle = "#556869";
    ctx.fillRect(0, y, 128, 6);
    ctx.fillStyle = "#eef1e8";
    ctx.fillRect(0, y + 6, 128, 3);
  }
  ctx.fillStyle = "#465b5c";
  ctx.fillRect(0, 104, 128, 24);
}

// ---------------------------------------------------------------------------
// 3. WHITEOUT — Precision beveled polar composite & aerospace lab skin
// ---------------------------------------------------------------------------
function whiteoutConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  // Clean monumental chamfered arctic composite bulkhead courses.
  const courses = [
    [0, 128, "#ebf1f3", "#d3dfe4"],
    [128, 96, "#e3ecef", "#cbd8de"],
    [224, 152, "#edf3f5", "#d4e0e5"],
    [376, 136, "#e5eef1", "#ccd9df"],
  ] as const;
  for (const [y, h, top, bot] of courses)
    bevelBand(ctx, 256, y, h, top, bot, "#8096a2", "#f8fbfc");

  // Diagonal ice-shedding chamfered shadow notches at wide offsets.
  for (const [x, y] of [
    [36, 128],
    [188, 224],
    [92, 376],
  ]) {
    ctx.fillStyle = "#627b8b";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 32, y);
    ctx.lineTo(x + 16, y + 22);
    ctx.lineTo(x - 16, y + 22);
    ctx.closePath();
    ctx.fill();
  }
  // Crisp vertical thermal-expansion seam (one per band, staggered).
  for (const [x, y, h] of [
    [142, 0, 128],
    [54, 128, 96],
    [206, 224, 152],
    [110, 376, 136],
  ]) {
    ctx.fillStyle = "#68808f";
    ctx.fillRect(x, y, 5, h);
    ctx.fillStyle = "#fafcfd";
    ctx.fillRect(x + 5, y, 3, h);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(20, 236, 68, 4);
}

function whiteoutPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Aerospace-grade insulated polar-station hull cladding (zero "01" boxes!).
  ctx.fillStyle = vGrad(ctx, 0, 256, "#eef3f5", "#d1dde3", "#e2ebef");
  ctx.fillRect(0, 0, 256, 256);

  // Broad sleek horizontal composite shell bands.
  for (const y of [0, 88, 176]) {
    ctx.fillStyle = "#7e93a0";
    ctx.fillRect(0, y, 256, 3);
    ctx.fillStyle = "#f9fcfd";
    ctx.fillRect(0, y + 3, 256, 3);
  }
  // Sweeping aerodynamic 45-degree chamfered bulkhead seam across the middle strip.
  ctx.strokeStyle = "#778e9c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(148, 88);
  ctx.lineTo(204, 176);
  ctx.stroke();
  ctx.strokeStyle = "#f8fbfc";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(152, 88);
  ctx.lineTo(208, 176);
  ctx.stroke();

  // Flush recessed thermal vent slot & crisp arctic hi-vis trim band.
  ctx.fillStyle = "#6c8492";
  ctx.fillRect(26, 122, 82, 14);
  ctx.fillStyle = "#b8cad3";
  for (let x = 32; x < 102; x += 14) ctx.fillRect(x, 125, 8, 8);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 212, 256, 5);
  ctx.fillStyle = "#7a909e";
  ctx.fillRect(0, 217, 256, 2);
}

function whiteoutFacade(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#dfe8ec";
  ctx.fillRect(0, 0, 256, 512);
  for (const y of [28, 198, 368]) {
    // Chamfered panoramic arctic thermal viewport with thick insulated bezel.
    const drawChamfer = (
      x: number,
      top: number,
      w: number,
      h: number,
      c: number,
    ) => {
      ctx.beginPath();
      ctx.moveTo(x + c, top);
      ctx.lineTo(x + w - c, top);
      ctx.lineTo(x + w, top + c);
      ctx.lineTo(x + w, top + h - c);
      ctx.lineTo(x + w - c, top + h);
      ctx.lineTo(x + c, top + h);
      ctx.lineTo(x, top + h - c);
      ctx.lineTo(x, top + c);
      ctx.closePath();
      ctx.fill();
    };
    ctx.fillStyle = "#6d8390";
    drawChamfer(16, y, 224, 108, 20);
    ctx.fillStyle = vGrad(ctx, y + 8, 92, "#1f3c50", "#4d788f", "#325b72");
    drawChamfer(24, y + 8, 208, 92, 16);
    ctx.fillStyle = "rgba(225, 246, 255, 0.25)";
    ctx.fillRect(38, y + 18, 180, 12);
    ctx.fillStyle = "#cedce2";
    ctx.fillRect(156, y + 8, 8, 92);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(24, 152, 86, 4);
}

function whiteoutEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#edf3f5", "#c6d6de");
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#6f8694";
  ctx.fillRect(0, 22, 128, 6);
  ctx.fillStyle = "#f9fcfd";
  ctx.fillRect(0, 28, 128, 4);
  ctx.fillStyle = "#7a919e";
  ctx.fillRect(0, 92, 128, 10);
}

// ---------------------------------------------------------------------------
// 4. SOLAR ARRAY — Layered desert rammed-earth & corrugated heat-shields
// ---------------------------------------------------------------------------
function solarConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  // Sun-baked layered rammed-earth & desert cast-terracotta strata.
  ctx.fillStyle = "#e0d6c2";
  ctx.fillRect(0, 0, 256, 512);
  const strata = [
    [-8, 64, 7, 0, "#efe6d4"],
    [52, 42, 6, 1.1, "#d2c1a6"],
    [90, 68, 8, 2.3, "#e9dec9"],
    [154, 34, 6, 0.7, "#bcab8f"],
    [184, 76, 7, 3.1, "#ece2cf"],
    [256, 48, 7, 1.9, "#cfbda2"],
    [300, 64, 8, 4.2, "#e8ddc8"],
    [360, 38, 6, 2.7, "#beac90"],
    [394, 72, 7, 0.4, "#eae0cc"],
    [462, 52, 6, 3.5, "#d1c0a4"],
    [504, 24, 7, 0, "#efe6d4"],
  ] as const;
  for (const [y, depth, amp, phase, color] of strata) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 8) {
      const wave = Math.sin((x / 256) * Math.PI * 2 + phase) * amp;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    for (let x = 256; x >= 0; x -= 8) {
      const wave = Math.sin((x / 256) * Math.PI * 2 + phase) * amp;
      ctx.lineTo(x, y + depth + wave);
    }
    ctx.closePath();
    ctx.fill();
  }
  // Bold horizontal cantilevered desert sun-ledge shadow bands.
  for (const y of [152, 356]) {
    ctx.fillStyle = "#8a7865";
    ctx.fillRect(0, y, 256, 7);
    ctx.fillStyle = "#f5eee0";
    ctx.fillRect(0, y - 5, 256, 5);
    ctx.fillStyle = "rgba(116, 94, 74, 0.25)";
    ctx.fillRect(0, y + 7, 256, 14);
  }
  // Sparse recessed vertical thermal expansion slits.
  for (const [x, y, h] of [
    [68, 0, 147],
    [194, 159, 192],
    [116, 363, 149],
  ]) {
    ctx.fillStyle = "#8c7a67";
    ctx.fillRect(x, y, 4, h);
    ctx.fillStyle = "#f3ecdd";
    ctx.fillRect(x + 4, y, 2, h);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 144, 256, 3);
}

function solarPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Long horizontal corrugated anodized heat-shield cladding strips.
  ctx.fillStyle = "#dfd7c7";
  ctx.fillRect(0, 0, 256, 256);

  // Corrugated standing-seam horizontal ribs (bold 20px pitch, zero moire).
  for (let y = 0; y < 256; y += 20) {
    if (y >= 96 && y < 160) continue;
    ctx.fillStyle = vGrad(ctx, y, 14, "#f2ebdc", "#c8bea9");
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = "#7d7163";
    ctx.fillRect(0, y + 14, 256, 4);
    ctx.fillStyle = "#ede6d6";
    ctx.fillRect(0, y + 18, 256, 2);
  }
  // Wide smooth structural heat-collector fascia band across center.
  bevelBand(ctx, 256, 96, 64, "#eae3d4", "#cfc5b0", "#73675a", "#f7f1e3");
  // Recessed diagonal radiator louver vents (wide, clean).
  ctx.fillStyle = "#6c6155";
  ctx.fillRect(28, 112, 136, 28);
  ctx.fillStyle = "#dfd7c6";
  for (let x = 36; x < 156; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, 140);
    ctx.lineTo(x + 8, 112);
    ctx.lineTo(x + 15, 112);
    ctx.lineTo(x + 7, 140);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = accent;
  ctx.fillRect(182, 122, 54, 6);
}

function solarFacade(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#dfd5c3";
  ctx.fillRect(0, 0, 256, 512);
  for (const y of [0, 128, 256, 384]) {
    // Deep recessed amber-bronze solar glazing band.
    ctx.fillStyle = vGrad(ctx, y + 26, 80, "#2f3d4b", "#5c6670", "#435361");
    ctx.fillRect(0, y + 26, 256, 80);
    // Bold angled sun-breaker brise-soleil fins across the glazing.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, y + 26, 256, 80);
    ctx.clip();
    for (let x = -64; x < 320; x += 32) {
      ctx.fillStyle = "#e8dfce";
      ctx.beginPath();
      ctx.moveTo(x, y + 26);
      ctx.lineTo(x + 10, y + 26);
      ctx.lineTo(x - 14, y + 106);
      ctx.lineTo(x - 24, y + 106);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#7a6d5e";
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 26);
      ctx.lineTo(x + 14, y + 26);
      ctx.lineTo(x - 10, y + 106);
      ctx.lineTo(x - 14, y + 106);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    bevelBand(ctx, 256, y, 26, "#f1e8d7", "#d4c8b2", "#7a6d5e", "#faf3e6");
    ctx.fillStyle = "#8a7a68";
    ctx.fillRect(0, y + 106, 256, 22);
    ctx.fillStyle = "#e5dcc9";
    ctx.fillRect(0, y + 112, 256, 16);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 266, 256, 5);
}

function solarEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#ece3d2", "#c8bca6");
  ctx.fillRect(0, 0, 128, 128);
  for (const y of [16, 44, 72, 102]) {
    ctx.fillStyle = "#706050";
    ctx.fillRect(0, y, 128, 6);
    ctx.fillStyle = "#f7f0e2";
    ctx.fillRect(0, y + 6, 128, 3);
  }
}

// ---------------------------------------------------------------------------
// 5. FAULTLINE — Cyclopean quarry ashlar & diagonal-trussed extraction steel
// ---------------------------------------------------------------------------
function faultlineConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  // Cyclopean battered quarry ashlar & interlocking cast-mineral slabs.
  ctx.fillStyle = "#d9d4c4";
  ctx.fillRect(0, 0, 256, 512);
  const rows = [
    {
      y: 0,
      h: 112,
      blocks: [
        [0, 164, "#e3decb"],
        [164, 92, "#d3cec0"],
      ],
    },
    {
      y: 112,
      h: 78,
      blocks: [
        [0, 96, "#d4cfc0"],
        [96, 160, "#e5e0cf"],
      ],
    },
    {
      y: 190,
      h: 124,
      blocks: [
        [0, 138, "#dfd9c7"],
        [138, 118, "#d1ccbe"],
      ],
    },
    {
      y: 314,
      h: 86,
      blocks: [
        [0, 188, "#e4dfce"],
        [188, 68, "#d5d0c2"],
      ],
    },
    {
      y: 400,
      h: 112,
      blocks: [
        [0, 104, "#d2cdbf"],
        [104, 152, "#e1dcc9"],
      ],
    },
  ] as const;
  for (const row of rows) {
    for (const [bx, bw, tone] of row.blocks) {
      ctx.fillStyle = vGrad(ctx, row.y, row.h, tone, "#bcb8aa");
      ctx.fillRect(bx, row.y, bw, row.h);
      // Subtle angled mineral-bedding streak inside each megablock.
      ctx.fillStyle = "rgba(104, 102, 92, 0.14)";
      ctx.fillRect(bx + 6, row.y + row.h * 0.42, bw - 12, 8);
      // Bold chiseled top/left highlight & deep joint shadow.
      ctx.fillStyle = "#565a54";
      ctx.fillRect(bx, row.y, bw, 6);
      ctx.fillRect(bx, row.y, 6, row.h);
      ctx.fillStyle = "#f5f1e4";
      ctx.fillRect(bx + 6, row.y + 6, bw - 6, 4);
      ctx.fillRect(bx + 6, row.y + 6, 4, row.h - 6);
    }
  }
  // Deep horizontal quarry bench drainage ledge.
  ctx.fillStyle = "#5f6560";
  ctx.fillRect(0, 186, 256, 8);
  ctx.fillStyle = accent;
  ctx.fillRect(16, 188, 84, 3);
}

function faultlinePaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Heavy diagonal-trussed quarry extraction steel plating.
  ctx.fillStyle = vGrad(ctx, 0, 256, "#e3e5dd", "#c6cbc4");
  ctx.fillRect(0, 0, 256, 256);

  bevelBand(ctx, 256, 0, 44, "#eceee6", "#cdd2cb", "#5b6766", "#f5f7ef");
  bevelBand(ctx, 256, 212, 44, "#e6e8e0", "#c6cbc4", "#586463", "#f1f3eb");

  // Bold diagonal K-brace truss ribs spanning between the girders.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 44, 256, 168);
  ctx.clip();
  for (const [x1, y1, x2, y2] of [
    [0, 212, 128, 44],
    [128, 44, 256, 212],
    [0, 44, 128, 212],
    [128, 212, 256, 44],
  ]) {
    ctx.strokeStyle = "#5d6a69";
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    ctx.strokeStyle = "#dce0d8";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  ctx.restore();

  // Horizontal gusset bar & dust-extractor louver strip.
  ctx.fillStyle = "#5a6665";
  ctx.fillRect(0, 118, 256, 20);
  ctx.fillStyle = "#d9ddd5";
  ctx.fillRect(0, 122, 256, 10);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 224, 256, 4);
}

function faultlineFacade(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#d4d7cf";
  ctx.fillRect(0, 0, 256, 512);
  for (const y of [0, 170, 340]) {
    const h = y === 340 ? 172 : 170;
    bevelBand(ctx, 256, y, 52, "#e4e6de", "#c5cac2", "#5e6a69", "#f2f4ec");
    // Armored cantilevered sun-visor over narrow observation slit.
    ctx.fillStyle = "#4c595a";
    ctx.fillRect(0, y + 52, 256, 14);
    ctx.fillStyle = vGrad(ctx, y + 66, 56, "#1f343c", "#42636b");
    ctx.fillRect(0, y + 66, 256, 56);
    // Diagonal armored steel mullions.
    for (const mx of [58, 176]) {
      ctx.fillStyle = "#cfd5cd";
      ctx.beginPath();
      ctx.moveTo(mx, y + 66);
      ctx.lineTo(mx + 12, y + 66);
      ctx.lineTo(mx + 26, y + 122);
      ctx.lineTo(mx + 14, y + 122);
      ctx.closePath();
      ctx.fill();
    }
    bevelBand(
      ctx,
      256,
      y + 122,
      h - 122,
      "#dce0d7",
      "#bfc5bd",
      "#5b6766",
      "#eef0e8",
    );
  }
  ctx.fillStyle = accent;
  ctx.fillRect(20, 184, 90, 4);
}

function faultlineEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#dfe1d8", "#b9beb6");
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#525e5d";
  ctx.fillRect(0, 18, 128, 8);
  ctx.fillStyle = "#eff1e8";
  ctx.fillRect(0, 26, 128, 4);
  ctx.fillStyle = "#5c6867";
  ctx.fillRect(0, 82, 128, 16);
}

// ---------------------------------------------------------------------------
// 6. CINDERLINE — Faceted hexagonal basalt-concrete & finned geothermal slats
// ---------------------------------------------------------------------------
function cinderConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  // Angular faceted hexagonal-inspired volcanic basalt-concrete armor slabs.
  ctx.fillStyle = "#6b6668";
  ctx.fillRect(0, 0, 256, 512);
  const rowH = 128;
  const colW = 128;
  for (let row = -1; row <= 4; row++) {
    const offset = (((row % 2) + 2) % 2) * 64;
    for (let col = -1; col <= 2; col++) {
      const x = col * colW + offset;
      const cy = row * rowH;
      const pts: [number, number][] = [
        [x + 64, cy - 22],
        [x + 124, cy + 20],
        [x + 124, cy + 108],
        [x + 64, cy + 150],
        [x + 4, cy + 108],
        [x + 4, cy + 20],
      ];
      // Main faceted basalt plate face.
      ctx.fillStyle = vGrad(
        ctx,
        cy - 22,
        172,
        (((row + col) % 2) + 2) % 2 === 0 ? "#e4ded8" : "#d8d1ca",
        "#b9b2ac",
      );
      ctx.beginPath();
      pts.forEach(([px, py], i) =>
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py),
      );
      ctx.closePath();
      ctx.fill();
      // Upper sunlit bevel facet.
      ctx.fillStyle = "rgba(252, 246, 236, 0.56)";
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(x + 64, cy + 56);
      ctx.lineTo(pts[5][0], pts[5][1]);
      ctx.closePath();
      ctx.fill();
      // Lower shadowed bevel facet.
      ctx.fillStyle = "rgba(62, 54, 58, 0.38)";
      ctx.beginPath();
      ctx.moveTo(pts[2][0], pts[2][1]);
      ctx.lineTo(pts[3][0], pts[3][1]);
      ctx.lineTo(pts[4][0], pts[4][1]);
      ctx.lineTo(x + 64, cy + 84);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.fillStyle = "#565054";
  ctx.fillRect(0, 250, 256, 10);
  ctx.fillStyle = accent;
  ctx.fillRect(32, 253, 96, 4);
}

function cinderPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Heavy horizontal finned geothermal radiator & heat-sink armor slats.
  ctx.fillStyle = "#d7d0ca";
  ctx.fillRect(0, 0, 256, 256);

  bevelBand(ctx, 256, 0, 42, "#e8e1da", "#c8c0b9", "#5c5456", "#f2ece4");
  bevelBand(ctx, 256, 214, 42, "#e4ddd6", "#c3bbb4", "#585052", "#eee8e0");

  // Deep finned radiator cooling core (y=42..214).
  ctx.fillStyle = "#6a6265";
  ctx.fillRect(0, 42, 256, 172);
  for (let y = 48; y < 208; y += 16) {
    ctx.fillStyle = vGrad(ctx, y, 10, "#e5ded7", "#b8b0aa");
    ctx.fillRect(0, y, 256, 10);
    ctx.fillStyle = "#524a4d";
    ctx.fillRect(0, y + 10, 256, 6);
  }
  // Two vertical structural collector manifolds.
  for (const x of [16, 198]) {
    ctx.fillStyle = hGrad(ctx, x, 26, "#ebe4dc", "#b5ada7", "#d8d1ca");
    ctx.fillRect(x, 38, 26, 180);
    ctx.fillStyle = "#524a4d";
    ctx.fillRect(x - 3, 38, 3, 180);
    ctx.fillRect(x + 26, 38, 3, 180);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 18, 256, 4);
}

function cinderFacade(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#cfc8c3";
  ctx.fillRect(0, 0, 256, 512);
  for (const y of [0, 170, 340]) {
    bevelBand(ctx, 256, y, 56, "#e3dcd5", "#c0b8b2", "#564e51", "#efe9e1");
    ctx.fillStyle = vGrad(ctx, y + 56, 64, "#272734", "#4d4c5c");
    ctx.fillRect(0, y + 56, 256, 64);
    for (let ly = y + 68; ly < y + 116; ly += 14) {
      ctx.fillStyle = "#beb7b1";
      ctx.fillRect(0, ly, 256, 4);
    }
    bevelBand(
      ctx,
      256,
      y + 120,
      50,
      "#dcd5ce",
      "#bbb3ad",
      "#554d50",
      "#eae3dc",
    );
  }
  ctx.fillStyle = accent;
  ctx.fillRect(22, 186, 84, 4);
}

function cinderEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#e3dcd5", "#b7afa9");
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#524a4d";
  ctx.fillRect(0, 20, 128, 8);
  ctx.fillStyle = "#585053";
  ctx.fillRect(0, 88, 128, 14);
}

// ---------------------------------------------------------------------------
// 7. NOCTILUCENT — Vertical marine sheet-piling, corrugated freight & maritime glass
// ---------------------------------------------------------------------------
function noctilucentConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  // Broad marine caisson bulkhead bays & deep vertical piling flutes (64px pitch — shimmer-free at LOWRES).
  ctx.fillStyle = "#cfd8de";
  ctx.fillRect(0, 0, 256, 512);
  for (let x = 0; x < 256; x += 64) {
    // Deep recessed sheet-pile trough.
    ctx.fillStyle = hGrad(ctx, x, 20, "#637484", "#8698a8", "#748696");
    ctx.fillRect(x, 0, 20, 512);
    // Broad trapezoidal marine piling face.
    ctx.fillStyle = hGrad(ctx, x + 20, 44, "#edf3f6", "#bccad4", "#dae3ea");
    ctx.fillRect(x + 20, 0, 44, 512);
    ctx.fillStyle = "#566778";
    ctx.fillRect(x + 18, 0, 3, 512);
    ctx.fillStyle = "#f6f9fb";
    ctx.fillRect(x + 21, 0, 3, 512);
  }
  // Two heavy horizontal marine bumper walings breaking the vertical rhythm.
  for (const y of [118, 374]) {
    ctx.fillStyle = "#4d5e6e";
    ctx.fillRect(0, y - 4, 256, 4);
    ctx.fillStyle = vGrad(ctx, y, 30, "#eef3f6", "#b5c3ce");
    ctx.fillRect(0, y, 256, 30);
    ctx.fillStyle = "#4a5b6c";
    ctx.fillRect(0, y + 30, 256, 8);
    ctx.fillStyle = "rgba(48, 62, 78, 0.28)";
    ctx.fillRect(0, y + 38, 256, 18);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 130, 256, 5);
}

function noctilucentPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Bold marine freight-cassette & naval bulkhead ribs (32px pitch — crisp at LOWRES, no moire).
  ctx.fillStyle = "#d4dce2";
  ctx.fillRect(0, 0, 256, 256);

  // Heavy top/bottom horizontal rub-rails.
  bevelBand(ctx, 256, 0, 34, "#eaf0f3", "#c5d0d8", "#506170", "#f4f8fa");
  bevelBand(ctx, 256, 222, 34, "#e5ecf0", "#c0ccd5", "#4c5d6c", "#f0f5f8");

  // Bold 32px vertical marine container ribs.
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = "#627383";
    ctx.fillRect(x, 34, 11, 188);
    ctx.fillStyle = hGrad(ctx, x + 11, 21, "#eef3f6", "#c0ccd6");
    ctx.fillRect(x + 11, 34, 21, 188);
  }
  // Asymmetric horizontal structural stiffening bar & corner gusset.
  ctx.fillStyle = "#526474";
  ctx.fillRect(0, 120, 256, 16);
  ctx.fillStyle = "#dce4ea";
  ctx.fillRect(0, 124, 256, 7);
  ctx.fillStyle = accent;
  ctx.fillRect(16, 126, 72, 3);
}

function noctilucentFacade(ctx: CanvasRenderingContext2D, accent: string) {
  // Tall asymmetric maritime control-tower glazing & catwalk transoms.
  ctx.fillStyle = "#cfd9e0";
  ctx.fillRect(0, 0, 256, 512);
  // Tall vertical glazed slits (full-height continuity interrupted by 2 catwalks).
  for (const [x, w] of [
    [14, 96],
    [136, 106],
  ]) {
    ctx.fillStyle = hGrad(ctx, x, w, "#21384c", "#42637c", "#2d4c64");
    ctx.fillRect(x, 0, w, 512);
    ctx.fillStyle = "rgba(180, 225, 240, 0.16)";
    ctx.fillRect(x + 12, 0, 18, 512);
    ctx.fillStyle = "#798c9c";
    ctx.fillRect(x + w, 0, 4, 512);
  }
  // Two cantilevered exterior steel catwalk transoms.
  for (const y of [154, 386]) {
    bevelBand(ctx, 256, y, 26, "#e6edf2", "#bac6d0", "#4d5e6e", "#f3f7fa");
    ctx.fillStyle = "#485968";
    ctx.fillRect(0, y + 26, 256, 10);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(18, 165, 88, 4);
}

function noctilucentEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#dfe7ec", "#b4c1cc");
  ctx.fillRect(0, 0, 128, 128);
  for (const y of [18, 52, 92]) {
    ctx.fillStyle = "#4b5c6c";
    ctx.fillRect(0, y, 128, 7);
    ctx.fillStyle = "#eef4f8";
    ctx.fillRect(0, y + 7, 128, 3);
  }
}

// ---------------------------------------------------------------------------
// 8. VESPER CIRCUIT — Three distinct metropolitan architectural finishes:
//    concrete = brutalist ribbed piers/podiums/freight
//    paint    = slatted night-market & terrace rainscreens
//    facade   = luminous vertical fluted metallic-glass curtain walls (towers)
// ---------------------------------------------------------------------------
function vesperConcrete(ctx: CanvasRenderingContext2D, accent: string) {
  // Monumental brutalist stepped & diagonal-chamfered metropolitan concrete.
  const bands = [
    [0, 132, "#e0e5ea", "#c3ccd4"],
    [132, 84, "#d6dde4", "#bac4ce"],
    [216, 156, "#e3e8ed", "#c6cfd7"],
    [372, 140, "#d9e0e6", "#bdc7d0"],
  ] as const;
  for (const [y, h, top, bot] of bands)
    bevelBand(ctx, 256, y, h, top, bot, "#62707e", "#f0f4f8");

  // Asymmetric chamfered vertical shadow flutes on the taller piers.
  for (const [x, y, h] of [
    [36, 0, 132],
    [48, 0, 132],
    [186, 216, 156],
    [198, 216, 156],
    [104, 372, 140],
  ]) {
    ctx.fillStyle = "#6e7c8a";
    ctx.fillRect(x, y, 6, h);
    ctx.fillStyle = "#edf2f6";
    ctx.fillRect(x + 6, y, 3, h);
  }
  // Sweeping diagonal chamfer reveal across the mid band (y=132..216).
  ctx.fillStyle = "#6c7a88";
  ctx.beginPath();
  ctx.moveTo(96, 132);
  ctx.lineTo(148, 132);
  ctx.lineTo(116, 216);
  ctx.lineTo(64, 216);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#cdd6de";
  ctx.beginPath();
  ctx.moveTo(104, 132);
  ctx.lineTo(146, 132);
  ctx.lineTo(114, 216);
  ctx.lineTo(72, 216);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accent;
  ctx.fillRect(0, 212, 256, 3);
}

function vesperPaint(ctx: CanvasRenderingContext2D, accent: string) {
  // Neo-Tokyo slatted cedar/lacquer rainscreen louvers for Terraces & Night Market.
  ctx.fillStyle = "#dadfe4";
  ctx.fillRect(0, 0, 256, 256);

  // Cantilevered horizontal cornice / balcony slabs separating two slatted tiers.
  bevelBand(ctx, 256, 0, 34, "#eceff2", "#c8d0d8", "#5f6c7a", "#f5f8fa");
  bevelBand(ctx, 256, 128, 28, "#e8ecef", "#c4ccd4", "#5c6977", "#f2f5f8");

  // Upper tier: bold vertical timber/lacquer rainscreen slats (32px pitch, shimmer-free at LOWRES).
  for (let x = 0; x < 256; x += 32) {
    ctx.fillStyle = "#606d7c";
    ctx.fillRect(x, 34, 10, 94);
    ctx.fillStyle = hGrad(ctx, x + 10, 22, "#edf1f5", "#c4cdd6");
    ctx.fillRect(x + 10, 34, 22, 94);
  }
  // Lower tier: broad asymmetric horizontal sliding-shutter louver bands.
  for (let y = 156; y < 256; y += 20) {
    ctx.fillStyle = vGrad(ctx, y, 14, "#e6eaef", "#c2cad3");
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = "#657280";
    ctx.fillRect(0, y + 14, 256, 6);
  }
  // One vertical post breaking the lower shutters asymmetrically.
  ctx.fillStyle = "#5c6876";
  ctx.fillRect(166, 156, 14, 100);
  ctx.fillStyle = "#dfe5eb";
  ctx.fillRect(169, 156, 8, 100);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 140, 256, 3);
}

function vesperFacade(ctx: CanvasRenderingContext2D, accent: string) {
  // Luminous vertical fluted metallic-glass curtain wall for Skyport & Civic towers.
  // Calibrated bright so dark indigo/slate tower tints stay richly legible!
  ctx.fillStyle = "#bccad5";
  ctx.fillRect(0, 0, 256, 512);

  // Tall vertical fluted structural piers & broad satin glass channels (no high-freq grid).
  const pattern = [
    [0, 16, "rib"],
    [16, 48, "glass"],
    [64, 12, "rib"],
    [76, 52, "glass"],
    [128, 18, "rib"],
    [146, 46, "glass"],
    [192, 12, "rib"],
    [204, 52, "glass"],
  ] as const;
  for (const [x, w, kind] of pattern) {
    if (kind === "rib") {
      ctx.fillStyle = hGrad(ctx, x, w, "#eef4f8", "#a8b8c6", "#dce5ed");
      ctx.fillRect(x, 0, w, 512);
      ctx.fillStyle = "#6e8192";
      ctx.fillRect(x + w - 2, 0, 2, 512);
    } else {
      ctx.fillStyle = hGrad(ctx, x, w, "#8299ab", "#a8becd", "#93abbc");
      ctx.fillRect(x, 0, w, 512);
      ctx.fillStyle = "rgba(232, 245, 255, 0.22)";
      ctx.fillRect(x + 4, 0, Math.max(4, w * 0.25), 512);
    }
  }
  // Wide asymmetric horizontal mechanical transfer spandrels (NOT a tight grid).
  for (const [y, h] of [
    [0, 30],
    [176, 36],
    [358, 28],
  ]) {
    bevelBand(ctx, 256, y, h, "#e8eff5", "#bdcbd6", "#647688", "#f5f9fc");
  }
  ctx.fillStyle = accent;
  ctx.fillRect(0, 192, 256, 4);
}

function vesperEdge(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = vGrad(ctx, 0, 128, "#e2e9ef", "#b6c2cd");
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#586878";
  ctx.fillRect(0, 22, 128, 7);
  ctx.fillStyle = "#f2f7fb";
  ctx.fillRect(0, 29, 128, 3);
  ctx.fillStyle = "#526272";
  ctx.fillRect(0, 88, 128, 12);
}

const PAINTERS: Record<
  CourseSurfaceTheme,
  Record<
    ArchitecturalSurface,
    (ctx: CanvasRenderingContext2D, accent: string) => void
  >
> = {
  "palm-deco": {
    concrete: palmConcrete,
    paint: palmPaint,
    facade: palmFacade,
    edge: palmEdge,
  },
  "monsoon-hydro": {
    concrete: monsoonConcrete,
    paint: monsoonPaint,
    facade: monsoonFacade,
    edge: monsoonEdge,
  },
  "whiteout-aero": {
    concrete: whiteoutConcrete,
    paint: whiteoutPaint,
    facade: whiteoutFacade,
    edge: whiteoutEdge,
  },
  "solar-adobe": {
    concrete: solarConcrete,
    paint: solarPaint,
    facade: solarFacade,
    edge: solarEdge,
  },
  "faultline-quarry": {
    concrete: faultlineConcrete,
    paint: faultlinePaint,
    facade: faultlineFacade,
    edge: faultlineEdge,
  },
  "cinder-basalt": {
    concrete: cinderConcrete,
    paint: cinderPaint,
    facade: cinderFacade,
    edge: cinderEdge,
  },
  "noctilucent-marine": {
    concrete: noctilucentConcrete,
    paint: noctilucentPaint,
    facade: noctilucentFacade,
    edge: noctilucentEdge,
  },
  "vesper-metro": {
    concrete: vesperConcrete,
    paint: vesperPaint,
    facade: vesperFacade,
    edge: vesperEdge,
  },
};

export function paintCourseSurface(
  ctx: CanvasRenderingContext2D,
  theme: CourseSurfaceTheme,
  surface: ArchitecturalSurface,
  accent: string,
) {
  PAINTERS[theme][surface](ctx, accent);
}
