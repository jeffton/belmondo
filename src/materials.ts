import * as THREE from "three";
import { makePadInlay } from "./pad-inlays.ts";
import {
  paintCourseSurface,
  resolveSurfaceTheme,
  SURFACE_DIMENSIONS,
  type ArchitecturalSurface,
} from "./course-surfaces.ts";

// Small raster surfaces: painted infrastructure, aggregate, joints and wear.
// Shared across the circuit; no per-frame texture generation or network requests.
function raster(
  width: number,
  height: number,
  draw: (
    ctx: CanvasRenderingContext2D,
    random: () => number,
    noise: (base: number, range: number) => void,
    chips: (count: number, color: string) => void,
  ) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  let seed = 3181;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const noise = (base: number, range: number) => {
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const v = Math.round(base + (random() - 0.5) * range);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 1, 1);
      }
  };
  const chips = (count: number, color: string) => {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++)
      ctx.fillRect(
        random() * width,
        random() * height,
        1 + random() * 4,
        1 + random() * 2,
      );
  };
  draw(ctx, random, noise, chips);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}
function inductionDeck(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#a1a5a3";
  ctx.fillRect(0, 0, 256, 256);

  for (const [x, y, w, h, face, edge] of [
    [7, 14, 131, 83, "#98a2a6", "#a6afad"],
    [153, 3, 88, 61, "#a9a8a1", "#b0afa6"],
    [25, 116, 78, 113, "#a8a69e", "#b0ada2"],
    [119, 91, 99, 78, "#9ba5a8", "#a6aeb0"],
    [137, 181, 108, 64, "#a2a6a5", "#aaaead"],
  ] as const) {
    const round = 7;
    const panel = new Path2D();
    panel.moveTo(x + round, y);
    panel.lineTo(x + w - round, y);
    panel.lineTo(x + w, y + round);
    panel.lineTo(x + w, y + h - round);
    panel.lineTo(x + w - round, y + h);
    panel.lineTo(x + round, y + h);
    panel.lineTo(x, y + h - round);
    panel.lineTo(x, y + round);
    panel.closePath();

    ctx.fillStyle = face;
    ctx.fill(panel);
    ctx.fillStyle = "#929fa1";
    ctx.fillRect(x + round, y, w * 0.52, 3);
    ctx.fillStyle = edge;
    ctx.fillRect(x + round + 5, y + 3, w * 0.48, 3);
    ctx.fillStyle = "#939f9f";
    ctx.fillRect(x + 10, y + h - 13, 7, 4);
    ctx.fillRect(x + 22, y + h - 13, 7, 4);
  }
  ctx.fillStyle = "#98a2a2";
  ctx.fillRect(175, 207, 49, 28);
  ctx.fillStyle = "#afb2ac";
  ctx.fillRect(175, 207, 49, 3);
}

export function circuitTextures(
  accent: string,
  palmBreaker = false,
  courseName?: string,
) {
  const theme = resolveSurfaceTheme(courseName, palmBreaker);
  const architectural = (surface: ArchitecturalSurface) => {
    const [w, h] = SURFACE_DIMENSIONS[surface];
    const map = raster(w, h, (ctx) =>
      paintCourseSurface(ctx, theme, surface, accent),
    );
    map.name = `${theme}:${surface}`;
    return map;
  };
  const concrete = architectural("concrete");
  const rock = raster(128, 256, (ctx) => {
    // Mineral beds for legacy rock instances: no manufactured seams or sockets.
    ctx.fillStyle = "#d1d1c8";
    ctx.fillRect(0, 0, 128, 256);
    const ridge = (y: number, depth: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (let x = 0; x <= 128; x += 4) {
        const fold = Math.sin((x / 128) * Math.PI * 2) * 7;
        if (x === 0) ctx.moveTo(x, y + fold);
        else ctx.lineTo(x, y + fold);
      }
      for (let x = 128; x >= 0; x -= 4) {
        const fold = Math.sin((x / 128) * Math.PI * 2) * 7;
        ctx.lineTo(x, y + fold + depth);
      }
      ctx.closePath();
      ctx.fill();
    };
    ridge(24, 42, "#c2c4bd");
    ridge(66, 10, "#adafa9");
    ridge(109, 38, "#e0dfd3");
    ridge(147, 7, "#b8bab1");
    ridge(187, 32, "#c4c6bd");
  });
  const road = raster(256, 256, (ctx) => {
    if (palmBreaker) {
      inductionDeck(ctx);
      return;
    }
    // Satin induction alloy: broad, non-directional finish, not painted lanes.
    // Periodic fields meet at the world-UV tile boundaries without a hard seam.
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 256; x++) {
        const u = (x / 256) * Math.PI * 2;
        const v = (y / 256) * Math.PI * 2;
        const sheen =
          Math.sin(u + Math.sin(v)) * Math.cos(v) * 4 +
          Math.cos(u * 2 - v * 2) * 2;
        const value = Math.round(162 + sheen);
        ctx.fillStyle = `rgb(${value - 3},${value},${value + 4})`;
        ctx.fillRect(x, y, 1, 1);
      }
    // Staggered induction tiles: broad tonal relief and short recessed corners
    // read at racing resolution without outlining lanes along the circuit.
    for (const [x, y, width, height, tone] of [
      [12, 16, 88, 92, 153],
      [142, 38, 98, 64, 169],
      [28, 146, 76, 78, 168],
      [148, 162, 82, 70, 154],
    ]) {
      ctx.fillStyle = `rgba(${tone - 3},${tone},${tone + 4},0.58)`;
      ctx.fillRect(x, y, width, height);
      ctx.fillStyle = "#8e999f";
      ctx.fillRect(x, y, 22, 2);
      ctx.fillRect(x, y + 2, 2, 10);
      ctx.fillStyle = "#b4bab9";
      ctx.fillRect(x + width - 24, y + height - 2, 24, 2);
      // Paired flush fasteners give each cassette a useful, manufactured scale.
      ctx.fillStyle = "#929da2";
      ctx.fillRect(x + 6, y + height - 9, 3, 3);
      ctx.fillRect(x + 13, y + height - 9, 3, 3);
    }
    // Shallow expansion joints cross the travel direction. Staggered half-bays
    // supply scale without long service lips, grooves or repeated lane stripes.
    for (const [x, y] of [
      [0, 48],
      [128, 176],
    ]) {
      ctx.fillStyle = "#98a1a6";
      ctx.fillRect(x, y, 128, 1);
      ctx.fillStyle = "#a9b0b2";
      ctx.fillRect(x, y + 1, 128, 1);
    }
  });
  const edge = architectural("edge");
  const facade = architectural("facade");
  const paint = architectural("paint");
  const water = raster(128, 128, (ctx, random) => {
    for (let y = 0; y < 128; y++)
      for (let x = 0; x < 128; x++) {
        const n = Math.round(
          155 +
            Math.sin(x * 0.2 + y * 0.3) * 13 +
            Math.sin(y * 0.6) * 15 +
            Math.sin(x * 0.1 - y * 0.15) * 4,
        );
        ctx.fillStyle = `rgb(${n},${n + 5},${n + 7})`;
        ctx.fillRect(x, y, 1, 1);
      }
    for (let i = 0; i < 18; i++) {
      ctx.fillStyle = "#c0d0ca55";
      ctx.fillRect(random() * 128, random() * 128, 3 + random() * 10, 1);
    }
  });
  return {
    concrete,
    rock,
    road,
    edge,
    facade,
    paint,
    water,
    boost: makePadInlay(true),
    arms: makePadInlay(false),
  };
}
