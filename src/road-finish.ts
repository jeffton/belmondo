import * as THREE from "three";
import { bankPaintWear } from "./bank-paint-wear.ts";

export const ROAD_FINISH = {
  "PALM BREAKER": { specular: 0x303238, shininess: 7 },
  "VESPER CIRCUIT": { specular: 0x405263, shininess: 9 },
  MONSOON: { specular: 0x354448, shininess: 8 },
  NOCTILUCENT: { specular: 0x304456, shininess: 10 },
  "SOLAR ARRAY": null,
  FAULTLINE: null,
  WHITEOUT: null,
  CINDERLINE: null,
} as const;

interface BankLivery {
  asphalt?: number;
  field: number;
  pigment: number;
  pitch: number;
}

export const BANK_INLAYS: Record<string, BankLivery> = {
  "PALM BREAKER": {
    asphalt: 0xbfc3c4,
    field: 0x315f66,
    pigment: 0xc1dcd5,
    pitch: 23,
  },
  "VESPER CIRCUIT": {
    asphalt: 0x51647a,
    field: 0x38344f,
    pigment: 0xc8accd,
    pitch: 25,
  },
  MONSOON: { field: 0x285c59, pigment: 0xb3d9cb, pitch: 22 },
  NOCTILUCENT: { field: 0x37485a, pigment: 0xc7ad92, pitch: 27 },
  "SOLAR ARRAY": { field: 0x735348, pigment: 0xe0ac7e, pitch: 29 },
  FAULTLINE: { field: 0x3a5854, pigment: 0xadbe9e, pitch: 24 },
  WHITEOUT: { field: 0x9ebbc9, pigment: 0x405f7f, pitch: 21 },
  CINDERLINE: { field: 0x62413e, pigment: 0xc99986, pitch: 26 },
};

const diagonalLivery = `
    float field = bankBand(upslope, 0.105, 0.939, across) * bank;
    float station = vBankLivery.z;
    float trackPhase = (station - upslope * 12.0) / bankLiveryPitch + step(vBankLivery.y, 0.0) * 0.44;
    float pixel = clamp(fwidth(trackPhase), 0.002, 1.0);
    float phase = fract(trackPhase);
    float ink = (repeatCoverage(phase + pixel * 0.5) - repeatCoverage(phase - pixel * 0.5)) / pixel;
    float retention = texture2D(bankWearMap, vec2(station / bankWearPeriod + vBankLivery.y * 0.27, upslope * 0.84 + 0.08)).r;
    float pigment = mix(0.08, 0.70, retention);
    vec3 coated = mix(diffuseColor.rgb, bankLiveryField, field * (0.27 + 0.27 * retention));
    diffuseColor.rgb = mix(coated, bankLiveryPigment, ink * field * pigment);
`;

export function bankLiveryPitch(style: BankLivery, trackLength: number) {
  return trackLength / Math.round(trackLength / style.pitch);
}

function bankLivery(
  material: THREE.Material,
  style: BankLivery,
  length: number,
) {
  material.customProgramCacheKey = () => "road-bank-weathered-diagonal";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bankLiveryField = { value: new THREE.Color(style.field) };
    shader.uniforms.bankLiveryPigment = {
      value: new THREE.Color(style.pigment),
    };
    shader.uniforms.bankLiveryPitch = { value: bankLiveryPitch(style, length) };
    shader.uniforms.bankWearMap = { value: bankPaintWear };
    shader.uniforms.bankWearPeriod = {
      value: length / Math.round(length / (4 * style.pitch)),
    };
    shader.vertexShader = `
      attribute vec2 deckBank;
      varying vec3 vBankLivery;
      ${shader.vertexShader}`.replace(
      "#include <uv_vertex>",
      `
      #include <uv_vertex>
      vBankLivery = vec3(deckBank, uv.y * 32.0);
    `,
    );
    shader.fragmentShader = `
      varying vec3 vBankLivery;
      uniform sampler2D bankWearMap;
      uniform float bankWearPeriod;
      uniform vec3 bankLiveryField;
      uniform vec3 bankLiveryPigment;
      uniform float bankLiveryPitch;
      float bankBand(float x, float from, float to, float footprint) {
        return clamp((x - from) / footprint + 0.5, 0.0, 1.0)
             - clamp((x - to) / footprint + 0.5, 0.0, 1.0);
      }
      float repeatCoverage(float p) {
        return floor(p) * 0.405 + min(fract(p), 0.405);
      }
      ${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      {
        float upslope = vBankLivery.x;
        float bank = abs(vBankLivery.y);
        float across = max(fwidth(upslope), 0.001);
        float toe = 1.0 - smoothstep(0.0, 0.105, upslope);
        diffuseColor.rgb *= 1.0 - toe * bank * 0.12;
        ${diagonalLivery}
      }
    `,
    );
  };
}

export function createRoadFinish(
  course: string,
  map: THREE.Texture,
  length: number,
) {
  const finish = ROAD_FINISH[course as keyof typeof ROAD_FINISH];
  const options = { vertexColors: true, map, side: THREE.DoubleSide };
  const material =
    finish === null
      ? new THREE.MeshLambertMaterial(options)
      : new THREE.MeshPhongMaterial({ ...options, ...finish });
  bankLivery(material, BANK_INLAYS[course], length);
  return material;
}
