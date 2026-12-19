import { bevelBand, hGrad, vGrad } from "./paint.ts";
import type { ArchitecturalSurface } from "../course-surfaces.ts";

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
    ctx.fillRect(x, y, 10, 5);
    ctx.fillStyle = "#e6eae0";
    ctx.fillRect(x, y + 5, 10, 2);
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

function noctilucentConcrete(ctx: CanvasRenderingContext2D) {
  // Deep, uninterrupted sheet piling. The two troughs have different profiles.
  const profile = ctx.createLinearGradient(0, 0, 256, 0);
  for (const [x, color] of [
    [0, "#9aabb7"],
    [24, "#e1e9ed"],
    [63, "#c8d6dd"],
    [72, "#637787"],
    [94, "#778c9c"],
    [115, "#e9eff1"],
    [158, "#bdcbd5"],
    [177, "#9badb9"],
    [184, "#607484"],
    [204, "#8397a7"],
    [229, "#dce6eb"],
    [256, "#9aabb7"],
  ] as const)
    profile.addColorStop(x / 256, color);
  ctx.fillStyle = profile;
  ctx.fillRect(0, 0, 256, 512);

  const patina = vGrad(ctx, 0, 512, "#22394c00", "#22394c00", "#22394c30");
  ctx.fillStyle = patina;
  ctx.fillRect(0, 0, 256, 512);
}

function noctilucentPaint(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#bfcbd4";
  ctx.fillRect(0, 0, 256, 256);
  for (const [x, w] of [
    [0, 34],
    [34, 48],
    [82, 34],
    [116, 34],
    [150, 34],
    [184, 38],
    [222, 34],
  ]) {
    ctx.fillStyle = hGrad(ctx, x, w, "#8397a5", "#bbc8d1", "#e4ecef");
    ctx.fillRect(x, 0, w, 256);
  }
  ctx.fillStyle = vGrad(ctx, 0, 256, "#28425b00", "#28425b00", "#28425b40");
  ctx.fillRect(0, 0, 256, 256);

  // Local inspection hatch; it doesn't run through the neighbouring ribs.
  ctx.fillStyle = "#526674";
  ctx.beginPath();
  ctx.roundRect(47, 150, 23, 58, 8);
  ctx.fill();
  ctx.fillStyle = "#adc3cb";
  ctx.beginPath();
  ctx.roundRect(51, 154, 15, 50, 5);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(54, 166, 9, 6);
}

function noctilucentFacade(ctx: CanvasRenderingContext2D, accent: string) {
  ctx.fillStyle = "#adbfc8";
  ctx.fillRect(0, 0, 256, 512);
  for (const [x, w] of [
    [14, 108],
    [145, 94],
  ]) {
    ctx.fillStyle = hGrad(ctx, x, w, "#2a465d", "#7895a6", "#4d7186");
    ctx.fillRect(x, 0, w, 512);
    ctx.fillStyle = "rgba(180, 225, 240, 0.18)";
    ctx.fillRect(x + 12, 0, 18, 512);
  }
  ctx.fillStyle = accent;
  ctx.fillRect(129, 188, 5, 76);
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

export const industrial: Record<
  string,
  Record<
    ArchitecturalSurface,
    (ctx: CanvasRenderingContext2D, accent: string) => void
  >
> = {
  MONSOON: {
    concrete: monsoonConcrete,
    paint: monsoonPaint,
    facade: monsoonFacade,
    edge: monsoonEdge,
  },
  FAULTLINE: {
    concrete: faultlineConcrete,
    paint: faultlinePaint,
    facade: faultlineFacade,
    edge: faultlineEdge,
  },
  CINDERLINE: {
    concrete: cinderConcrete,
    paint: cinderPaint,
    facade: cinderFacade,
    edge: cinderEdge,
  },
  NOCTILUCENT: {
    concrete: noctilucentConcrete,
    paint: noctilucentPaint,
    facade: noctilucentFacade,
    edge: noctilucentEdge,
  },
};
