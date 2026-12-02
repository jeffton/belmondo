import * as THREE from "three";
import { bankPaintWear } from "./bank-paint-wear.ts";
import type { forkCueLayout } from "./fork-cues.ts";
import { getJumpMarkingLayout } from "./jump-markings.ts";
import type { Track } from "./track.ts";

export const ROAD_FINISH = {
  "PALM BREAKER": { specular: 0x5c6f7c, shininess: 18 },
  "VESPER CIRCUIT": { specular: 0x6f8fa8, shininess: 28 },
  MONSOON: { specular: 0x5d7a82, shininess: 22 },
  NOCTILUCENT: { specular: 0x7ca2c8, shininess: 26 },
  "SOLAR ARRAY": { specular: 0x735b49, shininess: 16 },
  FAULTLINE: { specular: 0x505a57, shininess: 14 },
  WHITEOUT: { specular: 0x708b9e, shininess: 24 },
  CINDERLINE: { specular: 0x70584c, shininess: 17 },
} as const;

interface RoadPaintStyle {
  asphalt: number;
  pitch: number;
  field: number;
  pigment: number;
  trim: number;
  reflector: number;
  reflectorGlow: number;
  duty: number;
  slant: number;
}

const bankGraphite = new THREE.Color(0x404449);
const bankChalk = new THREE.Color(0xdddedb);
const dividerAggregate = bankChalk.clone().lerp(bankGraphite, 0.19);
const apronAggregate = bankChalk.clone().lerp(new THREE.Color(0xffffff), 0.47);

export const BANK_INLAYS: Record<string, RoadPaintStyle> = {
  "PALM BREAKER": {
    asphalt: 0x838d94,
    pitch: 23,
    field: 0x2a363f,
    pigment: 0xf4ecdb,
    trim: 0xf05a42,
    reflector: 0xffb347,
    reflectorGlow: 0.65,
    duty: 0.42,
    slant: 12.0,
  },
  "VESPER CIRCUIT": {
    asphalt: 0x556b82,
    pitch: 25,
    field: 0x243248,
    pigment: 0xc2d8ec,
    trim: 0x4be6f2,
    reflector: 0xffac52,
    reflectorGlow: 1.15,
    duty: 0.38,
    slant: 14.0,
  },
  MONSOON: {
    asphalt: 0x6b7b7f,
    pitch: 22,
    field: 0x223338,
    pigment: 0xdde8e2,
    trim: 0x7ef0c8,
    reflector: 0x76f2d8,
    reflectorGlow: 0.72,
    duty: 0.44,
    slant: 11.0,
  },
  NOCTILUCENT: {
    asphalt: 0x6882a2,
    pitch: 27,
    field: 0x283a5c,
    pigment: 0xc8dcf2,
    trim: 0xff61a2,
    reflector: 0x6ce8ff,
    reflectorGlow: 1.15,
    duty: 0.37,
    slant: 15.0,
  },
  "SOLAR ARRAY": {
    asphalt: 0x78706e,
    pitch: 29,
    field: 0x342c2b,
    pigment: 0xf2dfc2,
    trim: 0xff7b38,
    reflector: 0xffb852,
    reflectorGlow: 0.75,
    duty: 0.41,
    slant: 13.0,
  },
  FAULTLINE: {
    asphalt: 0x747b78,
    pitch: 24,
    field: 0x2f3733,
    pigment: 0xe6e5d5,
    trim: 0xc0eb63,
    reflector: 0xf2c85b,
    reflectorGlow: 0.62,
    duty: 0.43,
    slant: 11.5,
  },
  WHITEOUT: {
    asphalt: 0x6b7985,
    pitch: 21,
    field: 0x213244,
    pigment: 0xf0f6fa,
    trim: 0xff5b36,
    reflector: 0x7ce6ff,
    reflectorGlow: 0.78,
    duty: 0.4,
    slant: 12.5,
  },
  CINDERLINE: {
    asphalt: 0x625d60,
    pitch: 26,
    field: 0x2a2428,
    pigment: 0xe8d9cb,
    trim: 0xff6b3d,
    reflector: 0xff9745,
    reflectorGlow: 0.92,
    duty: 0.39,
    slant: 13.5,
  },
};

const diagonalLivery = `
    float field = bankBand(upslope, 0.105, 0.939, across) * bank;
    float trackPhase = (station - upslope * bankLiverySlant) / bankLiveryPitch + step(vBankLivery.y, 0.0) * 0.44;
    float pixel = clamp(fwidth(trackPhase), 0.002, 1.0);
    float phase = fract(trackPhase);
    float ink = (repeatCoverage(phase + pixel * 0.5, bankLiveryDuty) - repeatCoverage(phase - pixel * 0.5, bankLiveryDuty)) / pixel;
    float pigment = mix(0.14, 0.78, retention);
    vec3 coated = mix(diffuseColor.rgb, bankLiveryField, field * (0.34 + 0.30 * retention));
    diffuseColor.rgb = mix(coated, bankLiveryPigment, ink * field * pigment);
    float trimBand = bankBand(upslope, 0.865, 0.935, across) * bank;
    diffuseColor.rgb = mix(diffuseColor.rgb, bankTrimColor, trimBand * mix(0.45, 0.88, retention));
    float reflectorBand = bankBand(upslope, 0.032, 0.095, across) * bank;
    float refPhase = station / bankLiveryPitch + step(vBankLivery.y, 0.0) * 0.44;
    float refPixel = clamp(fwidth(refPhase), 0.002, 1.0);
    float refDash = (repeatCoverage(fract(refPhase) + refPixel * 0.5, 0.16) - repeatCoverage(fract(refPhase) - refPixel * 0.5, 0.16)) / refPixel;
    curbReflector = reflectorBand * refDash;
    diffuseColor.rgb = mix(diffuseColor.rgb, bankReflectorColor, curbReflector * 0.72);
`;

function bankLiveryPitch(style: RoadPaintStyle, trackLength: number) {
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
  style: RoadPaintStyle,
  track: Track,
  fork: Fork,
) {
  const { length } = track;
  const [approach, landing] = getJumpMarkingLayout(track);
  material.customProgramCacheKey = () =>
    `worn-road-paint-v2:${Boolean(approach)}:${Boolean(fork)}`;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.bankLiveryField = { value: new THREE.Color(style.field) };
    shader.uniforms.bankLiveryPigment = {
      value: new THREE.Color(style.pigment),
    };
    shader.uniforms.bankTrimColor = { value: new THREE.Color(style.trim) };
    shader.uniforms.bankReflectorColor = {
      value: new THREE.Color(style.reflector),
    };
    shader.uniforms.bankReflectorGlow = { value: style.reflectorGlow };
    shader.uniforms.bankLiveryDuty = { value: style.duty };
    shader.uniforms.bankLiverySlant = { value: style.slant };
    shader.uniforms.bankLiveryPitch = { value: bankLiveryPitch(style, length) };
    shader.uniforms.bankWearMap = { value: bankPaintWear };
    shader.uniforms.cueAggregate = { value: dividerAggregate };
    if (approach) {
      shader.uniforms.jumpAggregate = { value: apronAggregate };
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
      uniform vec3 bankTrimColor;
      uniform vec3 bankReflectorColor;
      uniform float bankReflectorGlow;
      uniform float bankLiveryDuty;
      uniform float bankLiverySlant;
      uniform float bankLiveryPitch;
      float bankBand(float x, float from, float to, float footprint) {
        return clamp((x - from) / footprint + 0.5, 0.0, 1.0)
             - clamp((x - to) / footprint + 0.5, 0.0, 1.0);
      }
      float repeatCoverage(float p, float duty) {
        return floor(p) * duty + min(fract(p), duty);
      }
      ${shader.fragmentShader}`
      .replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      float curbReflector = 0.0;
      {
        float upslope = vBankLivery.x;
        float station = vBankLivery.w;
        float bank = abs(vBankLivery.y);
        float across = max(fwidth(upslope), 0.001);
        float toe = 1.0 - smoothstep(0.0, 0.105, upslope);
        diffuseColor.rgb *= 1.0 - toe * bank * 0.22;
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
      )
      .replace(
        "#include <emissivemap_fragment>",
        `
      #include <emissivemap_fragment>
      totalEmissiveRadiance += bankReflectorColor * (curbReflector * bankReflectorGlow);
    `,
      );
  };
}

export function createRoadFinish(track: Track, map: THREE.Texture, fork: Fork) {
  const course = track.config.name;
  const finish = ROAD_FINISH[course as keyof typeof ROAD_FINISH];
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true,
    map,
    side: THREE.DoubleSide,
    ...finish,
  });
  applySurfacePaint(material, BANK_INLAYS[course], track, fork);
  return material;
}
