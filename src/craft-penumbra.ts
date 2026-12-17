import type * as THREE from "three";
import type { CraftShadow } from "./craft-shadow.ts";
import { volumeShader } from "./circuit-light-volume.ts";

const penumbraVertex = `
varying vec3 vShadowFoot;
`;
const penumbraFragment = `
varying vec3 vShadowFoot;
uniform vec3 shadowContact;
uniform vec3 shadowAttitude;
uniform vec3 shadowKey;
uniform vec4 shadowBounds;
uniform float nocturnal;
uniform float shadowReach;

vec2 maskUV(vec2 p) {
  vec2 s = shadowAttitude.xy;
  return (vec2(p.x*s.x-p.y*s.y, p.x*s.y+p.y*s.x) - shadowBounds.xy) / shadowBounds.zw;
}

float craftShade() {
  vec2 delta = vShadowFoot.xz - shadowContact.xz;
  float height = shadowAttitude.z;
  vec3 aim;
  vec4 spill = circuitLight(vShadowFoot,vec3(0.0,1.0,0.0),aim);
  float lamps = max(max(spill.r,spill.g),spill.b);
  vec2 sun = shadowKey.xz / (0.32 + shadowKey.y);
  vec2 direction = mix(sun, aim.xz, min(1.0, spill.a + nocturnal) * smoothstep(0.015,0.19,lamps));
  vec2 local = (maskUV(delta)-maskUV(vec2(0.0)))*shadowBounds.zw;
  float ambient = 1.0 - smoothstep(0.0,1.16,length(local / vec2(3.3,4.0)));
  vec2 shift = direction * (height * 0.6);
  shift *= min(1.0, shadowReach / max(length(shift), 0.001));
  vec2 behind = delta + shift;
  vec2 uv = maskUV(behind);
  float span = 1.0-smoothstep(0.62,1.0,max(abs(uv.x*2.0-1.0),abs(uv.y*2.0-1.0)));
  float mask = textureLod(map,clamp(uv,vec2(0.0),vec2(1.0)), mix(4.15,5.65,nocturnal) + min(1.5,height*0.085)).a * span;
  float key = mix(0.77,0.43,nocturnal) * (1.0-spill.a*0.81);
  float localKey = smoothstep(0.04,0.24,lamps)*spill.a*0.27;
  vec3 wake = wakeLight(vShadowFoot,vec3(0.0,1.0,0.0));
  float lift = clamp(lamps*1.35 + length(wake)*2.65,0.0,0.85);
  return (ambient*mix(0.26,0.43,nocturnal) + mask*(key+localKey)) * (1.0-lift);
}
`;

export function lightCraftShadow(
  projection: CraftShadow,
  direction: THREE.Vector3,
  night: boolean,
  uniforms: Record<string, THREE.IUniform>,
  wakeShader: string,
) {
  const material = projection.mesh.material;
  const [minX, maxX, minZ, maxZ] = projection.bounds;
  material.fog = false;
  material.customProgramCacheKey = () => "craft-penumbra";
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, {
      shadowContact: { value: projection.contact },
      shadowAttitude: { value: projection.attitude },
      shadowKey: { value: direction },
      shadowBounds: { value: [minX, minZ, maxX - minX, maxZ - minZ] },
      nocturnal: { value: Number(night) },
      shadowReach: { value: projection.margin },
    });
    shader.vertexShader =
      penumbraVertex +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvShadowFoot = position;",
      );
    shader.fragmentShader =
      volumeShader +
      wakeShader +
      shader.fragmentShader
        .replace(
          "#include <map_pars_fragment>",
          "#include <map_pars_fragment>\n" + penumbraFragment,
        )
        .replace("#include <map_fragment>", "diffuseColor.a *= craftShade();");
  };
}
