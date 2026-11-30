import * as THREE from "three";

function pigmentWear() {
  const width = 512,
    height = 128;
  const values = new Uint8Array(width * height).fill(255);
  let seed = 87343221;
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const rub = (x: number, y: number, rx: number, ry: number, loss: number) => {
    const skew = (random() - 0.5) * 0.7;
    for (let j = -Math.floor(ry); j <= Math.floor(ry); j++) {
      const span = rx * Math.sqrt(Math.max(0, 1 - (j / ry) ** 2));
      for (let i = -Math.floor(span); i <= Math.floor(span); i++) {
        const d = (i / rx) ** 2 + (j / ry) ** 2;
        const ix = (x + i + Math.round(j * skew)) & (width - 1);
        const at = ((y + j) & (height - 1)) * width + ix;
        values[at] = Math.round(values[at] * (1 - loss * (1 - d)));
      }
    }
  };
  for (let i = 0; i < 90; i++) {
    const x = Math.floor(random() * width),
      y = Math.floor(random() * height);
    rub(x, y, 5 + random() * 22, 3 + random() * 10, 0.23 + random() * 0.3);
    for (let j = 0; j < 9; j++) {
      rub(
        x + Math.round((random() - 0.5) * 26),
        y + Math.round((random() - 0.5) * 11),
        1 + random() * 4,
        1 + random() * 2,
        0.48 + random() * 0.5,
      );
    }
  }
  const map = new THREE.DataTexture(values, width, height, THREE.RedFormat);
  map.name = "bank-pigment-retention";
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export const bankPaintWear = pigmentWear();
