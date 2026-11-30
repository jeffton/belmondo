export class DriveWallBudgetError extends Error {
  constructor(phase, elapsedMs) {
    super(
      `Drive wall budget exhausted during ${phase} after ${Math.round(elapsedMs)} ms`,
    );
    this.name = "DriveWallBudgetError";
  }
}

export function driveViewport(mobile, override) {
  if (override === undefined)
    return mobile ? { width: 844, height: 390 } : { width: 480, height: 300 };
  if (!/^\d+x\d+$/.test(override))
    throw new Error("INTEGRATED_DRIVE_VIEWPORT must be WIDTHxHEIGHT");
  const [width, height] = override.split("x").map(Number);
  return { width, height };
}

export function driveWallBudget(configuredMs) {
  const limitMs = configuredMs === undefined ? null : Number(configuredMs);
  if (
    limitMs !== null &&
    (!Number.isInteger(limitMs) || limitMs <= 0 || limitMs > 2147483647)
  )
    throw new Error(
      "INTEGRATED_DRIVE_WALL_MS must be positive milliseconds supported by setTimeout",
    );
  const started = performance.now();
  const wallByPhaseMs = {};
  const elapsed = () => performance.now() - started;

  async function run(phase, action) {
    const begin = performance.now();
    let timer;
    try {
      if (limitMs === null) return await action();
      const remaining = limitMs - elapsed();
      if (remaining <= 0) throw new DriveWallBudgetError(phase, elapsed());
      const expiry = new Promise((_, reject) => {
        timer = setTimeout(
          () => reject(new DriveWallBudgetError(phase, elapsed())),
          remaining,
        );
      });
      return await Promise.race([action(), expiry]);
    } finally {
      clearTimeout(timer);
      wallByPhaseMs[phase] =
        (wallByPhaseMs[phase] ?? 0) + performance.now() - begin;
    }
  }

  return { limitMs, elapsed, wallByPhaseMs, run };
}

export function driveProfile(
  canvas,
  budget,
  state,
  observedFrames,
  jsHeapBytes,
) {
  return {
    ...canvas,
    jsHeapBytes,
    wallMs: budget.elapsed(),
    wallBudgetMs: budget.limitMs,
    phasesMs: budget.wallByPhaseMs,
    render: state.render,
    drawCalls: state.drawCalls,
    triangles: state.triangles,
    simSeconds: state.time,
    observedFrames,
  };
}

export function inspectDriveCanvas() {
  const canvas = document.querySelector("#game");
  const gl = canvas.getContext("webgl2");
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return {
    viewport: [innerWidth, innerHeight],
    drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    renderer: gl.getParameter(
      info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER,
    ),
    jsHeapBytes: performance.memory?.usedJSHeapSize,
  };
}
