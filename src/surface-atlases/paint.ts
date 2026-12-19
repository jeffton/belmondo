export function vGrad(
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

export function hGrad(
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

export function bevelBand(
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
