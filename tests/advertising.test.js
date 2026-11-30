import { test } from "node:test";
import assert from "node:assert/strict";
import { makeTrack, TRACKS } from "../src/track.ts";
import { getTrackAdvertisingLayout } from "../src/advertising.ts";
import { createTerrain } from "../src/terrain.ts";
import { terrainFooting } from "../src/terrain-footprint.ts";
import { getRoadSurface } from "../src/road-surface.ts";

for (const [index, config] of TRACKS.entries()) {
  test(`${config.name}: large close campaigns remain distinct and clear every real road level`, () => {
    const track = makeTrack(index),
      terrain = createTerrain(track),
      road = getRoadSurface(track),
      layout = getTrackAdvertisingLayout(track);
    assert.equal(layout.length, 4, "four authored roadside landmarks per lap");
    assert.equal(layout.filter((spec) => spec.brand < 0).length, 1);
    const campaigns = layout.filter((spec) => spec.brand >= 0);
    assert.equal(
      new Set(campaigns.map((spec) => spec.brand)).size,
      campaigns.length,
      "large roadside campaigns cannot repeat the same face within a course",
    );
    const roads = [];
    for (let s = 0; s < track.length; s += 5) {
      const u = s / track.length;
      for (const branch of u > config.split[0] && u < config.split[1]
        ? [-1, 1]
        : [0])
        roads.push(track.frame(s, branch));
    }
    for (const spec of layout) {
      assert(
        !track.isTunnel(spec.u * track.length),
        "campaigns are not installed inside a mountain wall",
      );
      const [finishStart, finishEnd] = config.sections.finishStraight;
      assert(
        !(spec.u >= finishStart || spec.u <= finishEnd - 1),
        "large panels cannot intersect full-straight crowd stands",
      );
      const normal = spec.horizontal.clone().cross({ x: 0, y: 1, z: 0 });
      const { surface } = terrainFooting(
        terrain,
        spec.center,
        spec.horizontal,
        normal,
        spec.width + 3,
        4.2,
      );
      assert(
        spec.center.y - spec.height / 2 - 2.6 > surface,
        `campaign at ${spec.u} clears every emitted terrain triangle under its face and trim`,
      );
      // Sample the whole face, not just corners: an angled billboard can cross
      // a neighbouring road or cut into a ridge through its middle.
      const face = [];
      for (let x = -1; x <= 1; x += 0.0625) {
        for (const z of [-2.1, 0, 2.1]) {
          const point = spec.center
            .clone()
            .addScaledVector(spec.horizontal, x * (spec.width / 2 + 1.5))
            .addScaledVector(normal, z);
          assert(
            spec.center.y - spec.height / 2 - 2.6 >
              terrain.cameraHeightAt(point.x, point.z, Infinity),
            `campaign at ${spec.u} also clears any real paving above the underlying terrain`,
          );
          point.y += spec.height / 2 + 1.6;
          assert(
            !road.beneath(point.clone().setY(point.y + 0.5), spec.height + 8.7),
            `campaign at ${spec.u} clears the actual road and drivable banks`,
          );
          if (z !== 0) continue;
          for (let y = -1; y <= 1; y += 0.5)
            face.push(
              point.clone().setY(spec.center.y + y * (spec.height / 2 + 1.6)),
            );
        }
      }
      for (const point of face) {
        assert(
          point.y > terrain.heightAt(point.x, point.z) + 1,
          "campaign face must remain above real land",
        );
        for (const f of roads) {
          if (point.y < f.p.y - 0.5 || point.y > f.p.y + 5) continue;
          assert(
            Math.hypot(point.x - f.p.x, point.z - f.p.z) > f.width + 2,
            "panel corners cannot cut the running hull corridor on either crossing level",
          );
        }
      }
      assert(spec.width >= 36 && spec.width < 48, "large but not oversized");
      assert(
        spec.width / spec.height < 2.5,
        "Pierre uses the same broad, full billboard format",
      );
      for (const meters of [90, 150]) {
        const s = spec.u * track.length - meters;
        const u = s / track.length;
        const branch =
          u > config.split[0] && u < config.split[1] ? spec.side : 0;
        const toPilot = track.frame(s, branch).p.clone().sub(spec.center);
        assert(
          normal.dot(toPilot.setY(0).normalize()) > 0.92,
          "face holds at least 92% of its horizontal width across the approach",
        );
      }
      for (const side of [-1, 1]) {
        const p = spec.center
          .clone()
          .addScaledVector(spec.horizontal, side * spec.width * 0.32);
        const top = spec.center.y - spec.height / 2 + 1;
        const bottom = terrain.cameraHeightAt(p.x, p.z, top) - 2;
        assert(top > bottom, "support feet must ground below the actual panel");
        assert(
          !road.beneath(p.clone().setY(top), top - bottom + 3.3),
          `campaign at ${spec.u} supports clear the actual road and drivable banks`,
        );
        for (const f of roads) {
          if (f.p.y + 3.3 < bottom || f.p.y > top) continue;
          assert(
            Math.hypot(p.x - f.p.x, p.z - f.p.z) > f.width + 3,
            "advertising columns cannot pierce a lower or neighbouring road",
          );
        }
      }
    }
    terrain.geometries.forEach((g) => g.dispose());
  });
}
