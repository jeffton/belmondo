import * as THREE from "three";
import { offsetAlongDeck } from "./jump-markings.ts";
import {
  roadFrame,
  roadShoulderToe,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import type { Track } from "./track.ts";

export function forkCueLayout(track: Track, stations: readonly number[]) {
  const [start, end] = track.config.split;
  if (start < 0) return null;
  // Use the same interval as the first rendered inner rail, including the
  // last connected cross-section used by its tapered tip.
  const tip =
    stations.find(
      (u, i) =>
        u >= start &&
        u < end &&
        !roadFrame(track, stations[i + 1] * track.length, -1).connected,
    )! * track.length;
  return {
    approach: offsetAlongDeck(track, tip, -190),
    tip,
    runout: tip + 62,
    halfWidth: 4.9,
  };
}

/** Signed distance from the real join, or from each carriageway's inner edge. */
export function forkCueDistance(frame: RoadSurfaceFrame, point: THREE.Vector3) {
  const origin = frame.seam ?? frame.p;
  const lateral =
    (point.x - origin.x) * frame.right.x +
    (point.y - origin.y) * frame.right.y +
    (point.z - origin.z) * frame.right.z;
  if (frame.seam || !frame.branch) return lateral;
  return lateral - roadShoulderToe(frame, frame.innerSide);
}
