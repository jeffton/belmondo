import { bevelBand, hGrad, vGrad } from "./paint.ts";
import type { ArchitecturalSurface } from "../course-surfaces.ts";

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

  // Lacquered rainscreen above the shutter band.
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

export const compact: Record<
  string,
  Record<
    ArchitecturalSurface,
    (ctx: CanvasRenderingContext2D, accent: string) => void
  >
> = {
  "PALM BREAKER": {
    concrete: palmConcrete,
    paint: palmPaint,
    facade: palmFacade,
    edge: palmEdge,
  },
  "KAISEKI COAST": {
    concrete: palmConcrete,
    paint: palmPaint,
    facade: palmFacade,
    edge: palmEdge,
  },
  WHITEOUT: {
    concrete: whiteoutConcrete,
    paint: whiteoutPaint,
    facade: whiteoutFacade,
    edge: whiteoutEdge,
  },
  "SOLAR ARRAY": {
    concrete: solarConcrete,
    paint: solarPaint,
    facade: solarFacade,
    edge: solarEdge,
  },
  "VESPER CIRCUIT": {
    concrete: vesperConcrete,
    paint: vesperPaint,
    facade: vesperFacade,
    edge: vesperEdge,
  },
};
