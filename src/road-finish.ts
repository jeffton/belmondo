import * as THREE from "three";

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

interface BankInlay {
  asphalt?: number;
  pigment: number;
  companion: number;
  pitch: number;
}

export const BANK_INLAYS: Record<string, BankInlay> = {
  "PALM BREAKER": {
    asphalt: 0xbfc3c4,
    pigment: 0xf4db9c,
    companion: 0x216572,
    pitch: 26,
  },
  "VESPER CIRCUIT": {
    asphalt: 0x51647a,
    pigment: 0xd5afde,
    companion: 0x776694,
    pitch: 30,
  },
  MONSOON: { pigment: 0xd3dfa7, companion: 0x2f6864, pitch: 29 },
  NOCTILUCENT: { pigment: 0xebac63, companion: 0x704534, pitch: 33 },
  "SOLAR ARRAY": { pigment: 0xe8ab62, companion: 0x9c6247, pitch: 38 },
  FAULTLINE: { pigment: 0x86c9b3, companion: 0x38675e, pitch: 30 },
  WHITEOUT: { pigment: 0x546f88, companion: 0xb1d4e1, pitch: 27 },
  CINDERLINE: { pigment: 0xe68d63, companion: 0x715057, pitch: 32 },
};

function bankInlays(
  material: THREE.Material,
  { pigment, companion, pitch }: BankInlay,
) {
  material.customProgramCacheKey = () => "road-bank-inlays";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.deckBankPigment = { value: new THREE.Color(pigment) };
    shader.uniforms.deckBankCompanion = { value: new THREE.Color(companion) };
    shader.uniforms.deckBankPitch = { value: pitch };
    shader.vertexShader = `
      attribute vec2 deckBank;
      varying vec3 vDeckBank;
      ${shader.vertexShader}`.replace(
      "#include <uv_vertex>",
      `
      #include <uv_vertex>
      vDeckBank = vec3(deckBank, uv.y * 32.0);
    `,
    );
    shader.fragmentShader = `
      varying vec3 vDeckBank;
      uniform vec3 deckBankPigment;
      uniform vec3 deckBankCompanion;
      uniform float deckBankPitch;
      float inlayCoverage(float x, float from, float to, float footprint) {
        return clamp((x - from) / footprint + 0.5, 0.0, 1.0)
             - clamp((x - to) / footprint + 0.5, 0.0, 1.0);
      }
      ${shader.fragmentShader}`.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      {
        float upslope = vDeckBank.x;
        float lead = vDeckBank.z - upslope * 6.5 + step(vDeckBank.y, 0.0) * deckBankPitch * 0.4;
        float phase = mod(lead + deckBankPitch * 0.5, deckBankPitch) - deckBankPitch * 0.5;
        float pixel = min(max(fwidth(lead), 0.02), deckBankPitch);
        float across = max(fwidth(upslope), 0.001);
        float strength = smoothstep(0.18, 0.56, abs(vDeckBank.y));
        float span = inlayCoverage(upslope, 0.08, 0.94, across) * strength;
        float primary = inlayCoverage(phase, -1.7, mix(1.9, 0.9, upslope), pixel) * span;
        float secondary = inlayCoverage(phase, 3.1, 4.7, pixel)
                        * inlayCoverage(upslope, 0.24, 0.94, across) * strength;
        diffuseColor.rgb = mix(diffuseColor.rgb, deckBankPigment, primary * 0.86);
        diffuseColor.rgb = mix(diffuseColor.rgb, deckBankCompanion, secondary * 0.83);
      }
    `,
    );
  };
}

export function createRoadFinish(course: string, map: THREE.Texture) {
  const finish = ROAD_FINISH[course as keyof typeof ROAD_FINISH];
  const options = { vertexColors: true, map, side: THREE.DoubleSide };
  const material =
    finish === null
      ? new THREE.MeshLambertMaterial(options)
      : new THREE.MeshPhongMaterial({ ...options, ...finish });
  bankInlays(material, BANK_INLAYS[course]);
  return material;
}
