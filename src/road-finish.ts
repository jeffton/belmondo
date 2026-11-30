import * as THREE from "three";
import { bankPaintWear } from "./bank-paint-wear.ts";
import type { forkCueLayout } from "./fork-cues.ts";
import { getJumpMarkingLayout } from "./jump-markings.ts";
import type { Track } from "./track.ts";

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
    float trackPhase = (station - upslope * 12.0) / bankLiveryPitch + step(vBankLivery.y, 0.0) * 0.44;
    float pixel = clamp(fwidth(trackPhase), 0.002, 1.0);
    float phase = fract(trackPhase);
    float ink = (repeatCoverage(phase + pixel * 0.5) - repeatCoverage(phase - pixel * 0.5)) / pixel;
    float pigment = mix(0.08, 0.70, retention);
    vec3 coated = mix(diffuseColor.rgb, bankLiveryField, field * (0.27 + 0.27 * retention));
    diffuseColor.rgb = mix(coated, bankLiveryPigment, ink * field * pigment);
`;

export function bankLiveryPitch(style: BankLivery, trackLength: number) {
  return trackLength / Math.round(trackLength / style.pitch);
}

type Fork = ReturnType<typeof forkCueLayout>;

const forkMask = `
  float width = min((station - forkCueWindow.x) * forkCueWindow.w / (forkCueWindow.y - forkCueWindow.x),
                    (forkCueWindow.z - station) * forkCueWindow.w / (forkCueWindow.z - forkCueWindow.y));
  float footprint = max(fwidth(vForkDistance) + fwidth(width), 0.00001);
  cue = max(cue, forkCueOpacity * bankBand(vForkDistance, -max(width,0.0), max(width,0.0), footprint));
`;

const jumpMask = `
  float footprintS = max(fwidth(station), 0.00001);
  float apron = bankBand(station, jumpAprons.x, jumpAprons.y, footprintS)
              + bankBand(station, jumpAprons.z, jumpAprons.w, footprintS);
  vec3 limestone = jumpAggregate * mix(vec3(1.0), sqrt(vColor.rgb), 0.32);
  diffuseColor.rgb = mix(diffuseColor.rgb, limestone, apron * (1.0 - bank) * mix(0.53, 0.85, retention));
`;

function applySurfacePaint(
  material: THREE.Material,
  style: BankLivery,
  track: Track,
  fork: Fork,
) {
  const { length } = track;
  const [approach, landing] = getJumpMarkingLayout(track);
  material.customProgramCacheKey = () =>
    `worn-road-paint:${Boolean(approach)}:${Boolean(fork)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bankLiveryField = { value: new THREE.Color(style.field) };
    shader.uniforms.bankLiveryPigment = {
      value: new THREE.Color(style.pigment),
    };
    shader.uniforms.bankLiveryPitch = { value: bankLiveryPitch(style, length) };
    shader.uniforms.bankWearMap = { value: bankPaintWear };
    shader.uniforms.cueAggregate = {
      value: new THREE.Color(0xd0c9b3).lerp(
        new THREE.Color(style.pigment),
        0.26,
      ),
    };
    if (approach) {
      shader.uniforms.jumpAggregate = {
        value: new THREE.Color(0xf2e7ca).lerp(
          new THREE.Color(style.pigment),
          0.12,
        ),
      };
      shader.uniforms.jumpAprons = {
        value: new THREE.Vector4(
          approach.start,
          approach.end,
          landing.start,
          landing.end,
        ),
      };
    }
    if (fork) {
      shader.uniforms.forkCueWindow = {
        value: new THREE.Vector4(
          fork.approach,
          fork.tip,
          fork.runout,
          fork.halfWidth,
        ),
      };
      shader.uniforms.forkCueOpacity = { value: 1 };
    }
    shader.uniforms.bankWearPeriod = {
      value: length / Math.round(length / (4 * style.pitch)),
    };
    shader.vertexShader = `
      attribute vec2 deckBank;
      varying vec4 vBankLivery;
      ${fork ? "attribute float forkCueDistance; varying float vForkDistance;" : ""}
      ${shader.vertexShader}`.replace(
      "#include <uv_vertex>",
      `
      #include <uv_vertex>
      vBankLivery = vec4(deckBank, uv * 32.0);
      ${fork ? "vForkDistance = forkCueDistance;" : ""}
    `,
    );
    shader.fragmentShader = `
      varying vec4 vBankLivery;
      uniform vec3 cueAggregate;
      ${approach ? "uniform vec4 jumpAprons; uniform vec3 jumpAggregate;" : ""}
      ${fork ? "varying float vForkDistance; uniform vec4 forkCueWindow; uniform float forkCueOpacity;" : ""}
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
        float station = vBankLivery.w;
        float bank = abs(vBankLivery.y);
        float across = max(fwidth(upslope), 0.001);
        float toe = 1.0 - smoothstep(0.0, 0.105, upslope);
        diffuseColor.rgb *= 1.0 - toe * bank * 0.12;
        float acrossWear = mix(vBankLivery.z / 15.0, upslope * 0.84 + 0.08, bank);
        float retention = texture2D(bankWearMap, vec2(station / bankWearPeriod + vBankLivery.y * 0.27, acrossWear)).r;
        float cue = 0.0;
        ${approach ? jumpMask : ""}
        ${fork ? forkMask : ""}
        diffuseColor.rgb = mix(diffuseColor.rgb, cueAggregate * sqrt(vColor.rgb),
                               cue * (1.0 - bank) * mix(0.18, 0.65, retention));
        ${diagonalLivery}
      }
    `,
    );
  };
}

export function createRoadFinish(track: Track, map: THREE.Texture, fork: Fork) {
  const course = track.config.name;
  const finish = ROAD_FINISH[course as keyof typeof ROAD_FINISH];
  const options = { vertexColors: true, map, side: THREE.DoubleSide };
  const material =
    finish === null
      ? new THREE.MeshLambertMaterial(options)
      : new THREE.MeshPhongMaterial({ ...options, ...finish });
  applySurfacePaint(material, BANK_INLAYS[course], track, fork);
  return material;
}
