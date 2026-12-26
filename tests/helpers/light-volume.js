import assert from "node:assert/strict";
import { Vector3 } from "three";

export function texel(texture, { x, y, z }) {
  const { image } = texture;
  const i = 4 * (x + image.width * (y + image.height * z));
  return Array.from(image.data.subarray(i, i + 4));
}

export function brickSample(bake, page, local) {
  const { circuitOrigin, circuitPages, circuitIrradiance, circuitDirection } =
    bake.uniforms;
  const index = page.clone().sub(circuitOrigin.value);
  const slot = texel(circuitPages.value, index);
  assert.equal(slot[3], 255);
  const p = new Vector3(...slot).multiplyScalar(9).add(local);
  return [texel(circuitIrradiance.value, p), texel(circuitDirection.value, p)];
}

export function nearestLight(volume, point) {
  const page = point.clone().divideScalar(56).floor();
  const local = point.clone().divideScalar(7).addScaledVector(page, -8).round();
  return brickSample(volume, page, local);
}
