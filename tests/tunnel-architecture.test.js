import { test } from "node:test";
import assert from "node:assert/strict";
import { makeTrack, TRACK_INDEX } from "../src/track.ts";
import { tunnelSegment } from "../src/tunnel-architecture.ts";
import { tunnelSegment as innerShell } from "../src/simulation-tunnel-architecture.ts";
import { roadFrame, roadSurfaceEdge } from "../src/road-cross-section.ts";
import { railPoint } from "../src/rail-geometry.ts";
import { RAIL_PROFILE } from "../src/rail-profile.ts";

for (const [index, branch] of [
  [TRACK_INDEX.MONSOON, -1],
  [TRACK_INDEX.SOLAR, 0],
  [TRACK_INDEX.NOCTILUCENT, -1],
  [TRACK_INDEX.FAULTLINE, -1],
]) {
  test(`tunnel architecture stays outside the racing clearance on course ${index}`, () => {
    const track = makeTrack(index);
    const [start, end] = track.config.tunnel;
    const clearance = index === TRACK_INDEX.FAULTLINE ? 40 : 16;
    let quads = 0;
    let litBays = 0;
    for (let s = start * track.length + 1; s < end * track.length - 5; s += 5) {
      const a = roadFrame(track, s, branch);
      const b = roadFrame(track, s + 5, branch);
      const panels = tunnelSegment(a, b, track);
      const glass = panels.filter((q) => q.kind === "glass");
      for (const face of innerShell(a, b, track)) {
        const height = face.p[0].clone().sub(a.p).dot(a.up);
        const sill = face.kind === "edge" && Math.abs(height - 4) < 1e-6;
        if (!sill && face.kind !== "tunnel") continue;
        const lining = sill ? panels : glass;
        assert.ok(
          lining.some(({ p }) => p.every((v, i) => v.equals(face.p[i]))),
          `missing physical ${sill ? "sill" : "vault"} at s=${s}`,
        );
        if (sill)
          assert.ok(
            glass.some(
              ({ p }) => p[0].equals(face.p[3]) && p[1].equals(face.p[2]),
            ),
            `side pane not seated on sill at s=${s}`,
          );
      }
      quads += panels.length;
      litBays += panels.filter((q) => q.kind === "light").length;
      for (const side of [-1, 1]) {
        const point = (frame) =>
          railPoint(
            frame,
            side < 0 ? frame.clipMin : frame.clipMax,
            side,
            RAIL_PROFILE.height,
          );
        const cap = panels.find(
          ({ p }) =>
            p[0].distanceTo(point(a)) < 1e-8 &&
            p[1].distanceTo(point(b)) < 1e-8,
        );
        assert.ok(
          cap,
          `tunnel lining must start at the old guard crest at s=${s}`,
        );
        assert(Math.abs(cap.p[2].clone().sub(b.p).dot(b.up) - 4) < 1e-8);
        assert(Math.abs(cap.p[3].clone().sub(a.p).dot(a.up) - 4) < 1e-8);
        assert(roadSurfaceEdge(a, side).distanceTo(point(a)) < 1e-8);
        assert(roadSurfaceEdge(b, side).distanceTo(point(b)) < 1e-8);
      }
      for (const q of panels) {
        assert.ok(
          ["concrete", "edge", "light", "tunnel", "glass"].includes(q.kind),
        );
        assert.equal(q.p.length, 4);
        for (const p of q.p) {
          assert.ok(p.toArray().every(Number.isFinite));
          // Nearest endpoint accounts for track curvature between 5m stations.
          const f = p.distanceToSquared(a.p) < p.distanceToSquared(b.p) ? a : b;
          const local = p.clone().sub(f.p);
          const height = local.dot(f.up);
          const lateral = Math.abs(local.dot(f.right));
          assert.ok(
            height >= clearance - 0.2 || lateral >= f.width - 0.2,
            `intrusion at s=${s}: height=${height}, lateral=${lateral}, width=${f.width}`,
          );
        }
      }
    }
    assert.ok(litBays > 0);
    // Keep the detail subordinate to the existing whole-course scene budget.
    assert.ok(quads * 2 < track.length * (end - start) * 10);
  });
}
