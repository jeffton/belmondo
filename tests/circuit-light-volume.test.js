import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { bakeLights } from "../src/circuit-light-volume.ts";
import { circuitSources, lightStrip, skyCover } from "../src/light-sources.ts";

function texel(texture, { x, y, z }) {
  const { image } = texture;
  const i = 4 * (x + image.width * (y + image.height * z));
  return Array.from(image.data.subarray(i, i + 4));
}

const v = (x, y, z) => new THREE.Vector3(x, y, z);

function brickSample(bake, page, local) {
  const { circuitOrigin, circuitPages, circuitIrradiance, circuitDirection } =
    bake.uniforms;
  const index = page.clone().sub(circuitOrigin.value);
  const slot = texel(circuitPages.value, index);
  assert.equal(slot[3], 255);
  const p = v(...slot)
    .multiplyScalar(9)
    .add(local);
  return [texel(circuitIrradiance.value, p), texel(circuitDirection.value, p)];
}

test("sparse light bricks agree across negative-world seams; unrouted bricks stay empty", () => {
  const scene = new THREE.Group();
  const far = new THREE.Group();
  scene.add(far);
  lightStrip(scene, v(-63, 4, 0), v(-49, 4, 0), 0xff6030, 16, 0.8);
  lightStrip(far, v(112, 0, 0), v(119, 0, 0), 0x6eedff, 9, 0.7);
  const volume = bakeLights(circuitSources(scene));
  const left = brickSample(volume, v(-2, 0, 0), v(8, 0, 0));
  const right = brickSample(volume, v(-1, 0, 0), v(0, 0, 0));
  assert.deepEqual(left, right);
  assert(left[0][0] > left[0][2] && left[1][1] > 128);
  const { circuitOrigin, circuitPages } = volume.uniforms;
  assert.equal(
    texel(circuitPages.value, v(0, 0, 0).sub(circuitOrigin.value))[3],
    0,
  );
  far.removeFromParent();
  assert.equal(circuitSources(scene).length, 1);
});

test("roof cover is separate from local radiance and cuts off before the raised route", () => {
  const scene = new THREE.Group();
  skyCover(scene, v(0, 0, -12), v(0, 0, 12), 28);
  lightStrip(scene, v(0, 14, -12), v(0, 14, 12), 0xa2e7ff, 47, 0.8, v(0, 1, 0));
  const volume = bakeLights(circuitSources(scene));
  const [inside] = brickSample(volume, v(0, 0, 0), v(0, 0, 0));
  const [upper, emptyDirection] = brickSample(volume, v(0, 0, 0), v(0, 6, 0));
  assert(inside[2] > inside[0] && inside[3] > 200);
  assert.deepEqual(upper, [0, 0, 0, 0]);
  assert.deepEqual(emptyDirection, [128, 128, 128, 0]);
  const [court] = brickSample(volume, v(0, 0, 0), v(0, 0, 4));
  assert.equal(court[3], 0);
});
