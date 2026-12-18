// Palette shader materials. Every visible surface goes through `quantize()`, which maps the
// computed colour to the nearest Atari NTSC palette entry via a 3D lookup table.
//
// Colour management: palette values are sRGB bytes. Textures and the LUT are uploaded with
// NoColorSpace and the shaders write the values unchanged (no colorspace_fragment include),
// so the canvas and the WebXR RGBA8 layer receive exact palette bytes.
//
// Soft shadows and the vignette use ordered (Bayer) dithering instead of alpha blending,
// because blending would produce colours that are not in the palette.

import * as THREE from 'three';
import { CONFIG, runtimeSettings } from './config';
import { buildPaletteLut, hexToRgb } from './palette';

let lutTexture: THREE.Data3DTexture | null = null;

function getLut(): THREE.Data3DTexture {
  if (lutTexture) return lutTexture;
  const size = CONFIG.visual.paletteLutSize;
  const tex = new THREE.Data3DTexture(buildPaletteLut(size), size, size, size);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.unpackAlignment = 1;
  tex.colorSpace = THREE.NoColorSpace;
  tex.needsUpdate = true;
  lutTexture = tex;
  return tex;
}

/** Shared uniforms; the scanline flag is updated once per frame by `updateSharedUniforms`. */
const shared = {
  uLut: { value: null as THREE.Data3DTexture | null },
  uLutSize: { value: CONFIG.visual.paletteLutSize },
  uScanlines: { value: false },
};

export function updateSharedUniforms(): void {
  shared.uScanlines.value = runtimeSettings.scanlines;
}

const QUANTIZE_GLSL = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D uLut;
  uniform float uLutSize;
  uniform bool uScanlines;

  vec3 quantize(vec3 c) {
    // Optional scanlines darken every other row BEFORE quantisation, so output stays in the palette.
    if (uScanlines && mod(floor(gl_FragCoord.y), 2.0) > 0.5) c *= 0.7;
    // Same cell formula as lutCell() in palette.ts: floor(byte / 256 * size).
    ivec3 cell = ivec3(min(floor(clamp(c, 0.0, 1.0) * (255.0 / 256.0) * uLutSize), vec3(uLutSize - 1.0)));
    return texelFetch(uLut, cell, 0).rgb;
  }

  float bayer4(vec2 p) {
    ivec2 i = ivec2(mod(p, 4.0));
    int idx = i.y * 4 + i.x;
    int m[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
    return (float(m[idx]) + 0.5) / 16.0;
  }
`;

const VERT_UV = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

function colorVec(hex: number): THREE.Vector3 {
  const [r, g, b] = hexToRgb(hex);
  return new THREE.Vector3(r / 255, g / 255, b / 255);
}

function baseUniforms(): Record<string, THREE.IUniform> {
  shared.uLut.value = getLut();
  return { uLut: shared.uLut, uLutSize: shared.uLutSize, uScanlines: shared.uScanlines };
}

/** Flat single-colour surface. */
export function flatMaterial(hex: number, side: THREE.Side = THREE.FrontSide): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...baseUniforms(), uColor: { value: colorVec(hex) } },
    vertexShader: VERT_UV,
    fragmentShader: /* glsl */ `
      ${QUANTIZE_GLSL}
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() { gl_FragColor = vec4(quantize(uColor), 1.0); }
    `,
    side,
  });
}

/** Textured surface (pixel sprite or tiled ground). Texels with alpha < 0.5 are cut out. */
export function textureMaterial(map: THREE.Texture, side: THREE.Side = THREE.DoubleSide): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...baseUniforms(), uMap: { value: map } },
    vertexShader: VERT_UV,
    fragmentShader: /* glsl */ `
      ${QUANTIZE_GLSL}
      uniform sampler2D uMap;
      varying vec2 vUv;
      void main() {
        vec4 t = texture2D(uMap, vUv);
        if (t.a < 0.5) discard;
        gl_FragColor = vec4(quantize(t.rgb), 1.0);
      }
    `,
    side,
  });
}

/**
 * Round, soft-edged ground shadow drawn with ordered dithering.
 * `uOpacity` (0..1) thins out the dither pattern, e.g. while the player is high in the air.
 */
export function shadowMaterial(hex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...baseUniforms(), uColor: { value: colorVec(hex) }, uOpacity: { value: 1 } },
    vertexShader: VERT_UV,
    fragmentShader: /* glsl */ `
      ${QUANTIZE_GLSL}
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float r = length(vUv - 0.5) * 2.0;
        // Solid core, dithered soft edge.
        float coverage = (1.0 - smoothstep(0.45, 1.0, r)) * uOpacity;
        if (coverage < bayer4(gl_FragCoord.xy)) discard;
        gl_FragColor = vec4(quantize(uColor), 1.0);
      }
    `,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    depthWrite: false,
  });
}

/**
 * Head-locked comfort vignette: a plane in front of the eyes whose outer area is filled
 * with dithered black. `uStrength` 0 = invisible, 1 = strongest.
 */
export function vignetteMaterial(distance: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...baseUniforms(), uStrength: { value: 0 }, uDistance: { value: distance }, uColor: { value: colorVec(0x000000) } },
    vertexShader: /* glsl */ `
      varying vec2 vPos;
      void main() {
        vPos = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      ${QUANTIZE_GLSL}
      uniform float uStrength;
      uniform float uDistance;
      uniform vec3 uColor;
      varying vec2 vPos;
      void main() {
        // Angle from the view axis in degrees.
        float angle = degrees(atan(length(vPos) / uDistance));
        float inner = mix(60.0, 28.0, uStrength);
        float coverage = smoothstep(inner, inner + 14.0, angle) * step(0.01, uStrength);
        if (coverage < bayer4(gl_FragCoord.xy)) discard;
        gl_FragColor = vec4(quantize(uColor), 1.0);
      }
    `,
    depthTest: false,
    depthWrite: false,
  });
}
