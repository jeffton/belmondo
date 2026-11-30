import { createHash } from "node:crypto";
import { Vector3 } from "three";
import { digest, intersectsWork, touchesHome } from "./finish-fingerprints.js";

export function terrainFingerprint(track, terrain, heights, extent, step) {
  const queries = terrainQueries(track, terrain, extent);
  return {
    extent,
    step,
    vertices: heights.length,
    gridDigest: rawGridDigest(heights),
    ...queries,
  };
}

function rawGridDigest(heights) {
  return createHash("sha256")
    .update(Buffer.from(heights.buffer, heights.byteOffset, heights.byteLength))
    .digest("hex");
}

export function terrainQueries(track, terrain, extent, inScope = () => true) {
  const queriedHeights = [];
  const sweeps = [];
  const probe = (from, to, clearance, station) => {
    if (!inScope(from, to, station)) return;
    queriedHeights.push(
      terrain.heightAt(from.x, from.z),
      terrain.heightAt(to.x, to.z),
    );
    const hit = terrain.sweepSurface(from, to, clearance);
    sweeps.push(
      hit
        ? [hit.fraction, ...hit.point.toArray(), ...hit.normal.toArray()]
        : null,
    );
  };
  const [start, end] = track.config.split;
  for (let i = 0; i < 192; i++) {
    const u = (i + 0.375) / 192;
    const branches = u > start && u < end ? [-1, 1] : [0];
    for (const branch of branches) {
      const frame = track.frame(u * track.length, branch);
      for (const across of [-70, -15.25, 0, 14.5, 69]) {
        const center = frame.p.clone().addScaledVector(frame.right, across);
        const from = center.clone().add(new Vector3(-37, 110, 29));
        const to = center.clone().add(new Vector3(48, -70, -31));
        const station = u * track.length;
        probe(from, to, 1.1, station);
        probe(from, from.clone().add(new Vector3(0, 1, 0)), 0, station);
        probe(center, to, 0, station);
      }
    }
  }
  for (const x of [-extent - 1, -extent, 0, extent - 1, extent, extent + 1]) {
    probe(new Vector3(0, 500, 0), new Vector3(x, -40, -extent), 2.5);
    probe(new Vector3(x, 500, 0), new Vector3(x, -100, 0), 0);
  }
  return {
    heightDigest: digest(queriedHeights),
    sweepDigest: digest(sweeps),
    probeCount: sweeps.length,
    contactCount: sweeps.filter(Boolean).length,
  };
}

export function homeTerrainQuery(track, window, limits) {
  const [splitStart, splitEnd] = track.config.split.map(
    (u) => u * track.length,
  );
  return (from, to, station) =>
    (station !== undefined &&
      (station < splitStart || station > splitEnd) &&
      touchesHome(track, window, station)) ||
    intersectsWork(from, to, limits);
}
