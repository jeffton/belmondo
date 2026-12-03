import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { makeTrack, TRACKS } from "../src/track.ts";
import { getTrackPickups } from "../src/pickups.ts";
import { getJumpMarkingLayout } from "../src/jump-markings.ts";
import { createRoadFinish } from "../src/road-finish.ts";

function deckDistance(track, start, end) {
  const steps = Math.ceil(Math.abs(end - start) / 0.5);
  let distance = 0,
    previous = track.frame(start).p;
  for (let i = 1; i <= steps; i++) {
    const p = track.frame(start + ((end - start) * i) / steps).p;
    distance += p.distanceTo(previous);
    previous = p;
  }
  return distance;
}

for (const [index, config] of TRACKS.entries()) {
  test(`${config.name}: jump aprons fit only real sloping launch and receiving decks`, () => {
    const track = makeTrack(index),
      layout = getJumpMarkingLayout(track),
      pads = getTrackPickups(track);
    if (config.jump === null) {
      assert.deepEqual(layout, []);
      return;
    }
    assert.deepEqual(
      layout.map((p) => p.kind),
      ["approach", "landing"],
    );
    for (const patch of layout) {
      const approach = patch.kind === "approach";
      const edge =
        (config.jump + (approach ? 0 : config.gapLength)) * track.length;
      const paintedEdge = approach ? patch.end : patch.start;
      assert(
        Math.abs(paintedEdge - edge) < 0.00001,
        "mineral asphalt reaches the gap edge",
      );
      assert(approach ? paintedEdge < edge : paintedEdge > edge);
      assert(
        Math.abs(
          deckDistance(track, patch.start, patch.end) - (approach ? 80 : 44),
        ) < 0.04,
      );
      const u0 = patch.start / track.length,
        u1 = patch.end / track.length;
      assert(!track.gap(u0) && !track.gap(u1));
      assert(
        u0 >= config.sections.runway[0] && u1 <= config.sections.runway[1],
      );
      for (const pad of pads) {
        assert(
          pad.s + pad.length / 2 < patch.start ||
            pad.s - pad.length / 2 > patch.end,
          "the full-width aprons cannot overprint a real boost or weapon pad",
        );
      }
    }
  });

  test(`${config.name}: launch and receiving asphalt share the lit, opaque racing surface`, () => {
    const track = makeTrack(index),
      map = new THREE.Texture(),
      material = createRoadFinish(track, map, null);
    assert.equal(material.map, map);
    assert.equal(material.transparent, false);
    assert.equal(material.alphaTest, 0);
    assert.equal(material.polygonOffset, false);
    const shader = {
      ...THREE.ShaderLib[material.isMeshPhongMaterial ? "phong" : "lambert"],
      uniforms: {},
    };
    material.onBeforeCompile(shader, null);
    if (config.jump === null) {
      assert(!("jumpAprons" in shader.uniforms));
      assert(!shader.fragmentShader.includes("jumpAprons"));
    } else {
      assert.deepEqual(
        shader.uniforms.jumpAprons.value.toArray(),
        getJumpMarkingLayout(track).flatMap(({ start, end }) => [start, end]),
      );
      const paint = shader.fragmentShader.indexOf(
        "diffuseColor.rgb = mix(diffuseColor.rgb, limestone",
      );
      assert(paint > shader.fragmentShader.indexOf("#include <map_fragment>"));
      assert(
        paint <
          shader.fragmentShader.indexOf("#include <lights_fragment_begin>"),
      );
      assert(shader.fragmentShader.includes("fwidth(station)"));
      assert(!shader.fragmentShader.includes("discard;"));
    }
    material.dispose();
    map.dispose();
  });
}
