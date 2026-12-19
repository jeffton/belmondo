import { compact } from "./surface-atlases/compact.ts";
import { industrial } from "./surface-atlases/industrial.ts";

export const SURFACE_DIMENSIONS = {
  concrete: [256, 512],
  facade: [256, 512],
  paint: [256, 256],
  edge: [128, 128],
} as const;

export type ArchitecturalSurface = keyof typeof SURFACE_DIMENSIONS;

const courseSurfaces = { ...compact, ...industrial };

export function paintCourseSurface(
  ctx: CanvasRenderingContext2D,
  course: string,
  surface: ArchitecturalSurface,
  accent: string,
) {
  courseSurfaces[course][surface](ctx, accent);
}
