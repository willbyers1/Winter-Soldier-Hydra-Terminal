import * as THREE from 'three';
import type { RenderMode } from '../simulation/types';
import type { GlbMaterialSpec, GlbStarAnchor } from './glbArmLoader';

export interface StarUniformBlock {
  uStarCenter: { value: THREE.Vector3 };
  uStarNormal: { value: THREE.Vector3 };
  uStarTangentU: { value: THREE.Vector3 };
  uStarTangentV: { value: THREE.Vector3 };
  uStarRadius: { value: number };
}

export interface ArmMaterialSet {
  xrayCore: THREE.ShaderMaterial;
  xrayUpperArmStar: THREE.ShaderMaterial;
  xraySelected: THREE.ShaderMaterial;
  xrayDimmed: THREE.ShaderMaterial;
  xrayFault: THREE.ShaderMaterial;
  xrayStar: THREE.ShaderMaterial;
  xraySubChassis: THREE.ShaderMaterial;
  brushedSilver: THREE.MeshPhysicalMaterial;
  brushedSilverAlt: THREE.MeshPhysicalMaterial;
  upperArmStarExterior: THREE.MeshPhysicalMaterial;
  realisticTitanium: THREE.MeshPhysicalMaterial;
  realisticTitaniumAlt: THREE.MeshPhysicalMaterial;
  upperArmStarRealistic: THREE.MeshPhysicalMaterial;
  selectedTitanium: THREE.MeshPhysicalMaterial;
  selectedUpperArmStar: THREE.MeshPhysicalMaterial;
  selectedGlove: THREE.MeshStandardMaterial;
  selectedStar: THREE.MeshStandardMaterial;
  shoulderBulkhead: THREE.MeshStandardMaterial;
  gunmetalDark: THREE.MeshStandardMaterial;
  recessedPanelSeam: THREE.MeshStandardMaterial;
  fastenerSteel: THREE.MeshStandardMaterial;
  redStar: THREE.MeshStandardMaterial;
  tacticalGloveLeather: THREE.MeshStandardMaterial;
  tacticalWristStrap: THREE.MeshStandardMaterial;
  tacticalGloveTrim: THREE.MeshStandardMaterial;
  internalMetal: THREE.MeshStandardMaterial;
  internalDarkFrame: THREE.MeshStandardMaterial;
  internalChrome: THREE.MeshStandardMaterial;
  internalAccent: THREE.MeshStandardMaterial;
  internalCopper: THREE.MeshStandardMaterial;
  internalGhostShell: THREE.MeshStandardMaterial;
  selectedPbr: THREE.MeshPhysicalMaterial;
  faultPbr: THREE.MeshPhysicalMaterial;
  edgeCyan: THREE.LineBasicMaterial;
  edgeCyanSubtle: THREE.LineBasicMaterial;
  edgeSelected: THREE.LineBasicMaterial;
  edgeFault: THREE.LineBasicMaterial;
  edgeDimmed: THREE.LineBasicMaterial;
  edgeWireframe: THREE.LineBasicMaterial;
  edgeWireframeOuter: THREE.LineBasicMaterial;
  edgeInternalCyan: THREE.LineBasicMaterial;
  edgeInternalCopper: THREE.LineBasicMaterial;
  edgeInternalSteel: THREE.LineBasicMaterial;
  starUniforms: StarUniformBlock;
  dispose: () => void;
}

const STAR_SDF_GLSL = /* glsl */ `
  uniform vec3 uStarCenter;
  uniform vec3 uStarNormal;
  uniform vec3 uStarTangentU;
  uniform vec3 uStarTangentV;
  uniform float uStarRadius;

  float sdStar5(vec2 p, float r, float rf) {
    const vec2 k1 = vec2(0.809016994375, -0.587785252292);
    const vec2 k2 = vec2(-k1.x, k1.y);
    p.x = abs(p.x);
    p -= 2.0 * max(dot(k1, p), 0.0) * k1;
    p -= 2.0 * max(dot(k2, p), 0.0) * k2;
    p.x = abs(p.x);
    p.y -= r;
    vec2 ba = rf * vec2(-k1.y, k1.x) - vec2(0.0, 1.0);
    float h = clamp(dot(p, ba) / dot(ba, ba), 0.0, r);
    return length(p - ba * h) * sign(p.y * ba.x - p.x * ba.y);
  }
`;

// Triplanar brushed-titanium micro-grain along the arm's longitudinal axis +
// geometric crease/cavity darkening (fwidth(vNormal) curvature + recessed seam aSeamCavity)
// into deep gunmetal (#12161d)
const ARMOR_GRAIN_AND_SEAM_GLSL = /* glsl */ `
  float computeTriplanarBrushedGrain(vec3 pos, vec3 nrm, float intensity) {
    vec3 w = abs(normalize(nrm));
    w = pow(w, vec3(2.2));
    w /= max(w.x + w.y + w.z, 1e-4);

    // Fine circumferential & longitudinal brushed metal streaks along the arm X axis
    float grainXY = sin(pos.y * 620.0 + sin(pos.x * 95.0) * 1.35) * 0.65
                  + sin(pos.y * 1480.0 - pos.x * 160.0) * 0.35;
    float grainXZ = sin(pos.z * 620.0 + sin(pos.x * 95.0) * 1.35) * 0.65
                  + sin(pos.z * 1480.0 + pos.x * 160.0) * 0.35;
    float grainYZ = sin((pos.y + pos.z) * 540.0 + sin(pos.x * 110.0) * 1.1) * 0.7
                  + cos((pos.y - pos.z) * 1180.0) * 0.3;

    return (grainYZ * w.x + grainXZ * w.y + grainXY * w.z) * intensity;
  }

  float computeArmorSeamFactor(float vCavity, vec3 localNormal, vec3 viewNormal) {
    vec3 nLocal = normalize(localNormal);
    vec3 nView = normalize(viewNormal);
    float curvLocal = length(fwidth(nLocal));
    float curvView = length(fwidth(nView));
    float edgeCurvature = smoothstep(0.11, 0.52, max(curvLocal * 1.35, curvView * 1.15));
    float grooveCavity = smoothstep(0.06, 0.56, vCavity);
    return clamp(max(grooveCavity, edgeCurvature * (0.58 + 0.42 * grooveCavity)), 0.0, 1.0);
  }
`;

function applyCurvedStarDecalShader(
  mat: THREE.MeshPhysicalMaterial,
  starUniforms: StarUniformBlock,
  withRealisticGrain: boolean,
  cacheKeySuffix = 'std',
): void {
  mat.customProgramCacheKey = () =>
    `ws001-upperarm-star-phys-${withRealisticGrain ? 'real' : 'ext'}-${cacheKeySuffix}-v6`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uStarCenter = starUniforms.uStarCenter;
    shader.uniforms.uStarNormal = starUniforms.uStarNormal;
    shader.uniforms.uStarTangentU = starUniforms.uStarTangentU;
    shader.uniforms.uStarTangentV = starUniforms.uStarTangentV;
    shader.uniforms.uStarRadius = starUniforms.uStarRadius;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSeamCavity;
        varying float vSeamCavity;
        varying vec3 vStarLocalPos;
        varying vec3 vStarLocalNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSeamCavity = aSeamCavity;
        vStarLocalPos = position;
        vStarLocalNormal = normal;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vSeamCavity;
        varying vec3 vStarLocalPos;
        varying vec3 vStarLocalNormal;
        ${STAR_SDF_GLSL}
        ${ARMOR_GRAIN_AND_SEAM_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        vec3 starDelta = vStarLocalPos - uStarCenter;
        vec2 starUv = vec2(dot(starDelta, uStarTangentU), dot(starDelta, uStarTangentV));
        float starFront = smoothstep(0.015, 0.035, vStarLocalPos.z);
        float dStar = sdStar5(starUv, uStarRadius, 0.381966);
        float starMask = smoothstep(0.0006, -0.0004, dStar) * starFront;
        float starRim = smoothstep(0.0018, 0.0005, abs(dStar)) * starFront * (1.0 - starMask);

        float brushGrain = computeTriplanarBrushedGrain(
          vStarLocalPos,
          vStarLocalNormal,
          ${withRealisticGrain ? '0.036' : '0.026'}
        );
        float seamFactor = computeArmorSeamFactor(vSeamCavity, vStarLocalNormal, vNormal);
        // Deep gunmetal (#12161d) panel seam & plate overlap darkening
        vec3 deepGunmetalSeam = vec3(0.0706, 0.0863, 0.1137);
        diffuseColor.rgb *= mix(1.0 + brushGrain, 1.0, starMask);
        diffuseColor.rgb = mix(diffuseColor.rgb, deepGunmetalSeam, seamFactor * 0.88 * (1.0 - starMask * 0.5));
        diffuseColor.rgb = mix(diffuseColor.rgb, deepGunmetalSeam, starRim * 0.72);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.067, 0.094), starMask);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float seamRough = computeArmorSeamFactor(vSeamCavity, vStarLocalNormal, vNormal);
        float brushRough = computeTriplanarBrushedGrain(vStarLocalPos, vStarLocalNormal, 0.032);
        roughnessFactor = clamp(roughnessFactor + brushRough, 0.14, 0.85);
        roughnessFactor = mix(roughnessFactor, 0.68, seamRough * 0.82);
        roughnessFactor = mix(roughnessFactor, 0.48, starMask);
        roughnessFactor = mix(roughnessFactor, 0.58, starRim * 0.65);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float seamMetal = computeArmorSeamFactor(vSeamCavity, vStarLocalNormal, vNormal);
        metalnessFactor = mix(metalnessFactor, 0.52, seamMetal * 0.75);
        metalnessFactor = mix(metalnessFactor, 0.25, starMask);`,
      );
  };
}

function applyArmorBrushedAndSeamShader(
  mat: THREE.MeshPhysicalMaterial,
  withRealisticGrain: boolean,
  cacheKeySuffix = 'std',
): void {
  mat.customProgramCacheKey = () =>
    `ws001-glb-titanium-seam-${withRealisticGrain ? 'real' : 'ext'}-${cacheKeySuffix}-v6`;

  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aSeamCavity;
        varying float vSeamCavity;
        varying vec3 vTriLocalPos;
        varying vec3 vTriLocalNormal;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vSeamCavity = aSeamCavity;
        vTriLocalPos = position;
        vTriLocalNormal = normal;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vSeamCavity;
        varying vec3 vTriLocalPos;
        varying vec3 vTriLocalNormal;
        ${ARMOR_GRAIN_AND_SEAM_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float microBrush = computeTriplanarBrushedGrain(
          vTriLocalPos,
          vTriLocalNormal,
          ${withRealisticGrain ? '0.036' : '0.026'}
        );
        float seamFactor = computeArmorSeamFactor(vSeamCavity, vTriLocalNormal, vNormal);
        // Deep gunmetal (#12161d) panel groove & plate overlap darkening
        vec3 deepGunmetalSeam = vec3(0.0706, 0.0863, 0.1137);
        diffuseColor.rgb *= (1.0 + microBrush);
        diffuseColor.rgb = mix(diffuseColor.rgb, deepGunmetalSeam, seamFactor * 0.88);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float seamRough = computeArmorSeamFactor(vSeamCavity, vTriLocalNormal, vNormal);
        float brushRough = computeTriplanarBrushedGrain(vTriLocalPos, vTriLocalNormal, 0.032);
        roughnessFactor = clamp(roughnessFactor + brushRough, 0.14, 0.85);
        roughnessFactor = mix(roughnessFactor, 0.68, seamRough * 0.82);`,
      )
      .replace(
        '#include <metalnessmap_fragment>',
        `#include <metalnessmap_fragment>
        float seamMetal = computeArmorSeamFactor(vSeamCavity, vTriLocalNormal, vNormal);
        metalnessFactor = mix(metalnessFactor, 0.52, seamMetal * 0.75);`,
      );
  };
}

function createXrayShaderMaterial(
  coreHex: number,
  rimHex: number,
  coreAlpha: number,
  rimAlpha: number,
  power = 2.0,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uCoreAlpha: { value: coreAlpha },
      uRimAlpha: { value: rimAlpha },
      uPower: { value: power },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform float uCoreAlpha;
      uniform float uRimAlpha;
      uniform float uPower;

      varying vec3 vNormalView;
      varying vec3 vViewDir;

      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), uPower);
        vec3 col = mix(uCoreColor, uRimColor, fresnel);
        float alpha = mix(uCoreAlpha, uRimAlpha, fresnel);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createXrayStarDecalMaterial(starUniforms: StarUniformBlock): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color(0x0d36a6) },
      uRimColor: { value: new THREE.Color(0x6ce0ff) },
      uCoreAlpha: { value: 0.06 },
      uRimAlpha: { value: 0.68 },
      uPower: { value: 2.35 },
      uStarCenter: starUniforms.uStarCenter,
      uStarNormal: starUniforms.uStarNormal,
      uStarTangentU: starUniforms.uStarTangentU,
      uStarTangentV: starUniforms.uStarTangentV,
      uStarRadius: starUniforms.uStarRadius,
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vStarLocalPos;
      varying vec3 vStarLocalNormal;

      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        vStarLocalPos = position;
        vStarLocalNormal = normal;
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform float uCoreAlpha;
      uniform float uRimAlpha;
      uniform float uPower;
      ${STAR_SDF_GLSL}

      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vStarLocalPos;
      varying vec3 vStarLocalNormal;

      void main() {
        float ndotv = abs(dot(normalize(vNormalView), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), uPower);
        vec3 col = mix(uCoreColor, uRimColor, fresnel);
        float alpha = mix(uCoreAlpha, uRimAlpha, fresnel);

        vec3 starDelta = vStarLocalPos - uStarCenter;
        vec2 starUv = vec2(dot(starDelta, uStarTangentU), dot(starDelta, uStarTangentV));
        float starFront = smoothstep(0.015, 0.035, vStarLocalPos.z);
        float dStar = sdStar5(starUv, uStarRadius, 0.381966);
        float starMask = smoothstep(0.0006, -0.0004, dStar) * starFront;

        col = mix(col, vec3(0.85, 0.14, 0.18), starMask);
        alpha = mix(alpha, 0.88, starMask);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function updateStarDecalUniforms(mats: ArmMaterialSet, anchor: GlbStarAnchor): void {
  mats.starUniforms.uStarCenter.value.copy(anchor.center);
  mats.starUniforms.uStarNormal.value.copy(anchor.normal);
  mats.starUniforms.uStarTangentU.value.copy(anchor.tangentU);
  mats.starUniforms.uStarTangentV.value.copy(anchor.tangentV);
  mats.starUniforms.uStarRadius.value = anchor.radius;
}

export function syncGlbMaterialSpecs(
  mats: ArmMaterialSet,
  _metalSpec: GlbMaterialSpec,
  gloveSpec: GlbMaterialSpec,
): void {
  // High-contrast brushed titanium MeshPhysicalMaterial calibration:
  // color: 0xc4ccd4, metalness: 0.90, roughness: 0.22, clearcoat: 0.30, clearcoatRoughness: 0.25, envMapIntensity: 1.4
  const armorMaterials = [
    mats.brushedSilver,
    mats.upperArmStarExterior,
    mats.realisticTitanium,
    mats.upperArmStarRealistic,
    mats.selectedTitanium,
    mats.selectedUpperArmStar,
  ];
  for (const m of armorMaterials) {
    m.color.setHex(0xc4ccd4);
    m.metalness = 0.9;
    m.roughness = 0.22;
    m.clearcoat = 0.3;
    m.clearcoatRoughness = 0.25;
    m.envMapIntensity = 1.4;
    m.side = THREE.DoubleSide;
  }

  mats.tacticalGloveLeather.color.setHex(0x14171c);
  mats.tacticalGloveLeather.metalness = Math.min(0.08, gloveSpec.metalness);
  mats.tacticalGloveLeather.roughness = 0.85;
}

export function createArmMaterials(): ArmMaterialSet {
  const starUniforms: StarUniformBlock = {
    uStarCenter: { value: new THREE.Vector3(0.36, -0.008, 0.088) },
    uStarNormal: { value: new THREE.Vector3(0.03, 0, 1).normalize() },
    uStarTangentU: { value: new THREE.Vector3(1, 0, 0) },
    uStarTangentV: { value: new THREE.Vector3(0, 1, 0) },
    uStarRadius: { value: 0.045 },
  };

  const xrayCore = createXrayShaderMaterial(0x0d36a6, 0x6ce0ff, 0.055, 0.68, 2.35);
  const xrayUpperArmStar = createXrayStarDecalMaterial(starUniforms);
  const xraySelected = createXrayShaderMaterial(0x0a3d5c, 0x45d2ff, 0.12, 0.82, 2.0);
  const xrayDimmed = createXrayShaderMaterial(0x071b52, 0x2c65a6, 0.02, 0.16, 2.6);
  const xrayFault = createXrayShaderMaterial(0x8a1414, 0xff6b6b, 0.18, 0.88, 1.85);
  const xrayStar = createXrayShaderMaterial(0x9e1118, 0xff474f, 0.36, 0.94, 1.6);
  const xraySubChassis = createXrayShaderMaterial(0x061746, 0x2569b8, 0.025, 0.18, 2.6);

  // High-contrast Brushed Titanium MeshPhysicalMaterial (no UV-dependent anisotropy)
  const brushedSilver = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyArmorBrushedAndSeamShader(brushedSilver, false, 'ext');

  const brushedSilverAlt = new THREE.MeshPhysicalMaterial({
    color: 0xb8c1cb,
    metalness: 0.9,
    roughness: 0.24,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyArmorBrushedAndSeamShader(brushedSilverAlt, false, 'ext-alt');

  const upperArmStarExterior = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyCurvedStarDecalShader(upperArmStarExterior, starUniforms, false, 'ext');

  const realisticTitanium = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyArmorBrushedAndSeamShader(realisticTitanium, true, 'real');

  const realisticTitaniumAlt = new THREE.MeshPhysicalMaterial({
    color: 0xb8c1cb,
    metalness: 0.9,
    roughness: 0.24,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyArmorBrushedAndSeamShader(realisticTitaniumAlt, true, 'real-alt');

  const upperArmStarRealistic = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyCurvedStarDecalShader(upperArmStarRealistic, starUniforms, true, 'real');

  // Subtle low-intensity cyan/teal emissive selection materials so brushed metal & dark seams stay crisp
  const selectedTitanium = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    emissive: 0x0a2536,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  applyArmorBrushedAndSeamShader(selectedTitanium, true, 'sel');

  const selectedUpperArmStar = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    emissive: 0x0a2536,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });
  applyCurvedStarDecalShader(selectedUpperArmStar, starUniforms, true, 'sel');

  const selectedGlove = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    metalness: 0.08,
    roughness: 0.85,
    envMapIntensity: 0.35,
    emissive: 0x0a2536,
    emissiveIntensity: 0.55,
    side: THREE.DoubleSide,
  });

  const selectedStar = new THREE.MeshStandardMaterial({
    color: 0x9e1118,
    metalness: 0.25,
    roughness: 0.48,
    envMapIntensity: 0.45,
    emissive: 0x2a080c,
    emissiveIntensity: 0.4,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  // Recessed dark gunmetal cybernetic shoulder socket bulkhead cap
  const shoulderBulkhead = new THREE.MeshStandardMaterial({
    color: 0x1e2229,
    metalness: 0.5,
    roughness: 0.55,
    envMapIntensity: 0.5,
    side: THREE.DoubleSide,
  });

  const gunmetalDark = new THREE.MeshStandardMaterial({
    color: 0x12161d,
    metalness: 0.55,
    roughness: 0.52,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
  });

  const recessedPanelSeam = new THREE.MeshStandardMaterial({
    color: 0x12161d,
    metalness: 0.58,
    roughness: 0.5,
    envMapIntensity: 0.55,
    side: THREE.DoubleSide,
  });

  const fastenerSteel = new THREE.MeshStandardMaterial({
    color: 0x5c6674,
    metalness: 0.72,
    roughness: 0.34,
    envMapIntensity: 0.85,
    side: THREE.DoubleSide,
  });

  // Rich, saturated deep crimson HYDRA star emblem (never washes out to pink/salmon)
  const redStar = new THREE.MeshStandardMaterial({
    color: 0x9e1118,
    metalness: 0.25,
    roughness: 0.48,
    emissive: 0x180204,
    emissiveIntensity: 0.12,
    envMapIntensity: 0.45,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.DoubleSide,
  });

  // Matte dark anthracite / black tactical inner glove, thenar palm pad & wrist cuff
  const tacticalGloveLeather = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    metalness: 0.08,
    roughness: 0.85,
    envMapIntensity: 0.35,
    side: THREE.DoubleSide,
  });

  const tacticalWristStrap = new THREE.MeshStandardMaterial({
    color: 0x14171c,
    metalness: 0.08,
    roughness: 0.85,
    envMapIntensity: 0.32,
    side: THREE.DoubleSide,
  });

  const tacticalGloveTrim = new THREE.MeshStandardMaterial({
    color: 0x1e2229,
    metalness: 0.2,
    roughness: 0.72,
    envMapIntensity: 0.38,
    side: THREE.DoubleSide,
  });

  const internalMetal = new THREE.MeshStandardMaterial({
    color: 0x8a98ab,
    metalness: 0.68,
    roughness: 0.38,
    envMapIntensity: 0.72,
    side: THREE.DoubleSide,
  });

  const internalDarkFrame = new THREE.MeshStandardMaterial({
    color: 0x232d3d,
    metalness: 0.62,
    roughness: 0.48,
    envMapIntensity: 0.62,
    side: THREE.DoubleSide,
  });

  const internalChrome = new THREE.MeshStandardMaterial({
    color: 0xb8c4d4,
    metalness: 0.72,
    roughness: 0.3,
    envMapIntensity: 0.8,
    side: THREE.DoubleSide,
  });

  const internalAccent = new THREE.MeshStandardMaterial({
    color: 0x42d3ff,
    emissive: 0x1152c4,
    emissiveIntensity: 0.85,
    metalness: 0.45,
    roughness: 0.3,
    side: THREE.DoubleSide,
  });

  const internalCopper = new THREE.MeshStandardMaterial({
    color: 0xc87f3c,
    metalness: 0.7,
    roughness: 0.36,
    envMapIntensity: 0.75,
    side: THREE.DoubleSide,
  });

  const internalGhostShell = new THREE.MeshStandardMaterial({
    color: 0x2c68d8,
    metalness: 0.15,
    roughness: 0.45,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const selectedPbr = selectedTitanium;

  const faultPbr = new THREE.MeshPhysicalMaterial({
    color: 0xc4ccd4,
    emissive: 0x5c0c0c,
    emissiveIntensity: 0.45,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.3,
    clearcoatRoughness: 0.25,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
  });
  applyArmorBrushedAndSeamShader(faultPbr, false, 'fault');

  const edgeCyan = new THREE.LineBasicMaterial({
    color: 0x45d2ff,
    transparent: true,
    opacity: 0.56,
  });

  const edgeCyanSubtle = new THREE.LineBasicMaterial({
    color: 0x2467ab,
    transparent: true,
    opacity: 0.22,
  });

  const edgeSelected = new THREE.LineBasicMaterial({
    color: 0x39c5f5,
    transparent: true,
    opacity: 0.52,
  });

  const edgeFault = new THREE.LineBasicMaterial({
    color: 0xff6b6b,
    transparent: true,
    opacity: 0.88,
  });

  const edgeDimmed = new THREE.LineBasicMaterial({
    color: 0x204785,
    transparent: true,
    opacity: 0.14,
  });

  const edgeWireframe = new THREE.LineBasicMaterial({
    color: 0x5be0ff,
    transparent: true,
    opacity: 0.88,
  });

  const edgeWireframeOuter = new THREE.LineBasicMaterial({
    color: 0x2a80d8,
    transparent: true,
    opacity: 0.48,
  });

  const edgeInternalCyan = new THREE.LineBasicMaterial({
    color: 0x62e5ff,
    transparent: true,
    opacity: 0.92,
  });

  const edgeInternalCopper = new THREE.LineBasicMaterial({
    color: 0xffb366,
    transparent: true,
    opacity: 0.85,
  });

  const edgeInternalSteel = new THREE.LineBasicMaterial({
    color: 0x8cc2ff,
    transparent: true,
    opacity: 0.62,
  });

  return {
    xrayCore,
    xrayUpperArmStar,
    xraySelected,
    xrayDimmed,
    xrayFault,
    xrayStar,
    xraySubChassis,
    brushedSilver,
    brushedSilverAlt,
    upperArmStarExterior,
    realisticTitanium,
    realisticTitaniumAlt,
    upperArmStarRealistic,
    selectedTitanium,
    selectedUpperArmStar,
    selectedGlove,
    selectedStar,
    shoulderBulkhead,
    gunmetalDark,
    recessedPanelSeam,
    fastenerSteel,
    redStar,
    tacticalGloveLeather,
    tacticalWristStrap,
    tacticalGloveTrim,
    internalMetal,
    internalDarkFrame,
    internalChrome,
    internalAccent,
    internalCopper,
    internalGhostShell,
    selectedPbr,
    faultPbr,
    edgeCyan,
    edgeCyanSubtle,
    edgeSelected,
    edgeFault,
    edgeDimmed,
    edgeWireframe,
    edgeWireframeOuter,
    edgeInternalCyan,
    edgeInternalCopper,
    edgeInternalSteel,
    starUniforms,
    dispose: () => {
      xrayCore.dispose();
      xrayUpperArmStar.dispose();
      xraySelected.dispose();
      xrayDimmed.dispose();
      xrayFault.dispose();
      xrayStar.dispose();
      xraySubChassis.dispose();
      brushedSilver.dispose();
      brushedSilverAlt.dispose();
      upperArmStarExterior.dispose();
      realisticTitanium.dispose();
      realisticTitaniumAlt.dispose();
      upperArmStarRealistic.dispose();
      selectedTitanium.dispose();
      selectedUpperArmStar.dispose();
      selectedGlove.dispose();
      selectedStar.dispose();
      shoulderBulkhead.dispose();
      gunmetalDark.dispose();
      recessedPanelSeam.dispose();
      fastenerSteel.dispose();
      redStar.dispose();
      tacticalGloveLeather.dispose();
      tacticalWristStrap.dispose();
      tacticalGloveTrim.dispose();
      internalMetal.dispose();
      internalDarkFrame.dispose();
      internalChrome.dispose();
      internalAccent.dispose();
      internalCopper.dispose();
      internalGhostShell.dispose();
      faultPbr.dispose();
      edgeCyan.dispose();
      edgeCyanSubtle.dispose();
      edgeSelected.dispose();
      edgeFault.dispose();
      edgeDimmed.dispose();
      edgeWireframe.dispose();
      edgeWireframeOuter.dispose();
      edgeInternalCyan.dispose();
      edgeInternalCopper.dispose();
      edgeInternalSteel.dispose();
    },
  };
}

export function getShellMaterialForMode(
  mats: ArmMaterialSet,
  mode: RenderMode,
  options: {
    isSelected: boolean;
    isDimmed: boolean;
    isFault: boolean;
    isStar?: boolean;
    hasStarDecal?: boolean;
    isAccentPlate?: boolean;
    isJointGap?: boolean;
    isPanelSeam?: boolean;
    isFastener?: boolean;
    isTacticalGlove?: boolean;
    isWristStrap?: boolean;
    isGloveTrim?: boolean;
    isShoulderBulkhead?: boolean;
  },
): {
  material: THREE.Material;
  showMesh: boolean;
  showEdges: boolean;
  edgeMat: THREE.LineBasicMaterial;
  renderOrder: number;
} {
  const {
    isSelected,
    isDimmed,
    isFault,
    isStar,
    hasStarDecal,
    isAccentPlate,
    isJointGap,
    isPanelSeam,
    isFastener,
    isTacticalGlove,
    isWristStrap,
    isGloveTrim,
    isShoulderBulkhead,
  } = options;
  const isGlovePart = Boolean(isTacticalGlove || isWristStrap || isGloveTrim);
  const isSubLayer = Boolean(isJointGap || isPanelSeam);

  const edgeMat = isSelected
    ? mats.edgeSelected
    : isFault
      ? mats.edgeFault
      : isDimmed
        ? mats.edgeDimmed
        : mode === 'wireframe'
          ? isSubLayer
            ? mats.edgeDimmed
            : mats.edgeWireframeOuter
          : isSubLayer
            ? mats.edgeCyanSubtle
            : mats.edgeCyan;

  if (mode === 'wireframe') {
    return {
      material: mats.xrayCore,
      showMesh: false,
      showEdges: !isSubLayer,
      edgeMat,
      renderOrder: 2,
    };
  }

  if (mode === 'internal') {
    return {
      material: isSelected ? mats.xraySelected : mats.internalGhostShell,
      showMesh: !isSubLayer,
      showEdges: !isSubLayer || isSelected,
      edgeMat: isSelected ? mats.edgeSelected : mats.edgeDimmed,
      renderOrder: 2,
    };
  }

  if (mode === 'xray') {
    const material = isSelected
      ? mats.xraySelected
      : isFault
        ? mats.xrayFault
        : isDimmed
          ? mats.xrayDimmed
          : isStar
            ? mats.xrayStar
            : hasStarDecal
              ? mats.xrayUpperArmStar
              : isJointGap || isShoulderBulkhead
                ? mats.xraySubChassis
                : mats.xrayCore;
    return {
      material,
      showMesh: true,
      showEdges: !isJointGap || isSelected,
      edgeMat,
      renderOrder: isStar ? 4 : isJointGap ? 2 : 3,
    };
  }

  let material: THREE.Material;
  if (isStar) {
    material = isSelected ? mats.selectedStar : mats.redStar;
  } else if (isFault) {
    material = mats.faultPbr;
  } else if (isShoulderBulkhead) {
    material = isSelected ? mats.selectedGlove : mats.shoulderBulkhead;
  } else if (isWristStrap) {
    material = isSelected ? mats.selectedGlove : mats.tacticalWristStrap;
  } else if (isGloveTrim) {
    material = isSelected ? mats.selectedGlove : mats.tacticalGloveTrim;
  } else if (isTacticalGlove || isGlovePart) {
    material = isSelected ? mats.selectedGlove : mats.tacticalGloveLeather;
  } else if (hasStarDecal) {
    material = isSelected
      ? mats.selectedUpperArmStar
      : mode === 'realistic'
        ? mats.upperArmStarRealistic
        : mats.upperArmStarExterior;
  } else if (isPanelSeam) {
    material = mats.recessedPanelSeam;
  } else if (isJointGap) {
    material = mats.gunmetalDark;
  } else if (isFastener) {
    material = mats.fastenerSteel;
  } else if (isSelected) {
    material = mats.selectedTitanium;
  } else if (mode === 'realistic') {
    material = isAccentPlate ? mats.realisticTitaniumAlt : mats.realisticTitanium;
  } else {
    material = isAccentPlate ? mats.brushedSilverAlt : mats.brushedSilver;
  }

  return {
    material,
    showMesh: true,
    showEdges: isFault,
    edgeMat,
    renderOrder: isStar ? 1 : 0,
  };
}
