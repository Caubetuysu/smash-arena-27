'use strict';
import * as THREE from '../../vendor/three/three.module.js';
import { RoomEnvironment } from '../../vendor/three/addons/environments/RoomEnvironment.js';
import { HDRLoader } from '../../vendor/three/addons/loaders/HDRLoader.js';
import { EffectComposer } from '../../vendor/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../../vendor/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../../vendor/three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from '../../vendor/three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from '../../vendor/three/addons/postprocessing/ShaderPass.js';
import { VignetteShader } from '../../vendor/three/addons/shaders/VignetteShader.js';

/* ============================================================
   Pipeline Render PBR, IBL & Hậu kỳ (Smash Arena 27 · v43)
   - 4 preset đồ họa: Low / Medium / High / Ultra (tương thích 'smooth')
   - ACESFilmicToneMapping + sRGB + PCFSoftShadowMap
   - RoomEnvironment qua PMREMGenerator cho phản xạ PBR thực tế
   - Selective Bloom (UnrealBloomPass) + OutputPass + Vignette nhẹ
   ============================================================ */

export const QUALITY_PRESETS = {
  low: {
    id: 'low',
    label: 'Thấp (Tối ưu FPS)',
    dprCap: 1.0,
    shadows: false,
    shadowSize: 512,
    bloom: false,
    vignette: false,
    volumetric: false,
    crowdRatio: 0.45,
    envIntensity: 0.48,
    anisotropy: 4,
    ledScroll: false,
    flashes: false,
    msaaSamples: 0,
  },
  medium: {
    id: 'medium',
    label: 'Vừa (Bóng mềm 1024)',
    dprCap: 1.35,
    shadows: true,
    shadowSize: 1024,
    bloom: false,
    vignette: false,
    volumetric: true,
    crowdRatio: 0.72,
    envIntensity: 0.65,
    anisotropy: 8,
    ledScroll: true,
    flashes: true,
    msaaSamples: 0,
  },
  high: {
    id: 'high',
    label: 'Cao (Bloom + Bóng 2048)',
    dprCap: 1.75,
    shadows: true,
    shadowSize: 2048,
    bloom: true,
    bloomThreshold: 2.35,
    bloomStrength: 0.18,
    bloomRadius: 0.28,
    vignette: true,
    vignetteOffset: 0.56,
    vignetteDarkness: 1.0,
    volumetric: true,
    crowdRatio: 1.0,
    envIntensity: 0.66,
    anisotropy: 16,
    ledScroll: true,
    flashes: true,
    msaaSamples: 2,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra (PBR + MSAA + Bloom)',
    dprCap: 2.0,
    shadows: true,
    shadowSize: 2048,
    bloom: true,
    bloomThreshold: 2.20,
    bloomStrength: 0.22,
    bloomRadius: 0.32,
    vignette: true,
    vignetteOffset: 0.58,
    vignetteDarkness: 1.0,
    volumetric: true,
    crowdRatio: 1.0,
    envIntensity: 0.74,
    anisotropy: 16,
    ledScroll: true,
    flashes: true,
    msaaSamples: 4,
  },
};

export function normalizeQuality(mode) {
  if (mode === 'smooth') return 'medium';
  if (mode && Object.prototype.hasOwnProperty.call(QUALITY_PRESETS, mode)) return mode;
  return 'medium';
}

export function configureRenderer(renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
}

export function loadHdriEnvironment(renderer, scene, url, onReady) {
  if (!renderer || !scene || !url) return;
  try {
    const loader = new HDRLoader();
    loader.load(
      url,
      (hdrTex) => {
        try {
          hdrTex.mapping = THREE.EquirectangularReflectionMapping;
          const pmrem = new THREE.PMREMGenerator(renderer);
          pmrem.compileEquirectangularShader?.();
          const envRT = pmrem.fromEquirectangular(hdrTex);
          scene.environment = envRT.texture;
          hdrTex.dispose?.();
          pmrem.dispose();
          onReady?.(envRT);
        } catch (e) {
          hdrTex?.dispose?.();
        }
      },
      undefined,
      () => {}
    );
  } catch (e) {}
}

export function setupArenaEnvironment(renderer, scene, opts = {}) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader?.();
  const envScene = new RoomEnvironment();
  const envRT = pmrem.fromScene(envScene, 0.04);
  scene.environment = envRT.texture;
  if ('environmentIntensity' in scene) {
    scene.environmentIntensity = 0.72;
  }
  envScene.dispose?.();
  pmrem.dispose();

  const hdriUrl = opts.hdriUrl || 'assets/env/empty_warehouse_01_1k.hdr';
  loadHdriEnvironment(renderer, scene, hdriUrl, (hdrRT) => {
    try { envRT?.dispose?.(); } catch (e) {}
    opts.onEnvSwap?.(hdrRT);
  });

  return envRT;
}

function makeRenderTarget(renderer, w, h, samples) {
  const isWebGL2 = !!renderer.capabilities?.isWebGL2;
  const maxSamples = isWebGL2 ? (renderer.capabilities.maxSamples || 0) : 0;
  const safeSamples = Math.min(Math.max(0, samples || 0), maxSamples);
  const type = isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;
  try {
    return new THREE.WebGLRenderTarget(w, h, {
      type,
      samples: safeSamples,
    });
  } catch (e) {
    try {
      return new THREE.WebGLRenderTarget(w, h, {
        type: THREE.UnsignedByteType,
        samples: 0,
      });
    } catch (e2) {
      return null;
    }
  }
}

export function createPostProcessing(renderer, scene, camera, width, height) {
  let w = Math.max(1, Math.round(width || window.innerWidth || 1));
  let h = Math.max(1, Math.round(height || window.innerHeight || 1));
  let dpr = renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
  let enabled = false;
  let currentSamples = -1;
  let composer = null;
  let renderPass = null;
  let bloomPass = null;
  let outputPass = null;
  let vignettePass = null;

  function buildComposer(samples) {
    const rtW = Math.max(1, Math.round(w * dpr));
    const rtH = Math.max(1, Math.round(h * dpr));
    const rt = makeRenderTarget(renderer, rtW, rtH, samples);
    if (!rt) return false;

    if (composer) {
      try {
        composer.renderTarget1?.dispose?.();
        composer.renderTarget2?.dispose?.();
        composer.dispose?.();
      } catch (e) {}
    }

    composer = new EffectComposer(renderer, rt);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);

    renderPass = new RenderPass(scene, camera);
    bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.18, 0.28, 2.35);
    outputPass = new OutputPass();
    vignettePass = new ShaderPass(VignetteShader);
    vignettePass.uniforms.offset.value = 0.56;
    vignettePass.uniforms.darkness.value = 1.0;

    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    composer.addPass(vignettePass);
    currentSamples = samples;
    return true;
  }

  return {
    applyPreset(preset) {
      const p = preset || QUALITY_PRESETS.medium;
      const wantPost = !!(p.bloom || p.vignette);
      if (!wantPost) {
        enabled = false;
        return;
      }
      const isWebGL2 = !!renderer.capabilities?.isWebGL2;
      const maxSamples = isWebGL2 ? (renderer.capabilities.maxSamples || 0) : 0;
      const targetSamples = Math.min(Math.max(0, p.msaaSamples || 0), maxSamples);

      if (!composer || currentSamples !== targetSamples) {
        const ok = buildComposer(targetSamples);
        if (!ok) {
          enabled = false;
          return;
        }
      }

      if (bloomPass) {
        bloomPass.enabled = !!p.bloom;
        if (p.bloom) {
          bloomPass.threshold = p.bloomThreshold ?? 2.35;
          bloomPass.strength = p.bloomStrength ?? 0.18;
          bloomPass.radius = p.bloomRadius ?? 0.28;
        }
      }
      if (vignettePass) {
        vignettePass.enabled = !!p.vignette;
        if (p.vignette) {
          vignettePass.uniforms.offset.value = p.vignetteOffset ?? 0.56;
          vignettePass.uniforms.darkness.value = p.vignetteDarkness ?? 1.0;
        }
      }
      enabled = true;
    },

    setSize(newW, newH, newDpr) {
      w = Math.max(1, Math.round(newW || 1));
      h = Math.max(1, Math.round(newH || 1));
      if (Number.isFinite(newDpr) && newDpr > 0) dpr = newDpr;
      if (composer) {
        composer.setPixelRatio(dpr);
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.setSize(w, h);
      }
    },

    render() {
      if (enabled && composer) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    },

    isEnabled() {
      return enabled && !!composer;
    },
  };
}
