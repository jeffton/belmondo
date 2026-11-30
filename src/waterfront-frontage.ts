import { roadFrame, roadSurfaceEdge } from "./road-cross-section.ts";
import type { Track } from "./track.ts";

export function frontageAnchor(
  track: Track,
  station: number,
  branch: number,
  side: number,
) {
  const frame = roadFrame(track, station, branch);
  return roadSurfaceEdge(frame, side).addScaledVector(
    frame.right,
    -side * frame.width,
  );
}
