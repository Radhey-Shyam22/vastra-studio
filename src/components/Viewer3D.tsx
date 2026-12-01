import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Download, RotateCw, RotateCcw } from 'lucide-react';
import type { TranslationCopy } from '../data/translations';
import { buildTryOnDownloadFilename } from '../utils/tryonLogic';

type CameraPreset = 'front' | 'side' | 'back';

interface Viewer3DProps {
  glbDataUrl: string;
  garmentLabel: string;
  copy: TranslationCopy;
}

const PRESET_ANGLES: Record<CameraPreset, { azimuth: number; polar: number }> = {
  front: { azimuth: 0, polar: Math.PI * 0.44 },
  side: { azimuth: Math.PI * 0.5, polar: Math.PI * 0.44 },
  back: { azimuth: Math.PI, polar: Math.PI * 0.44 },
};

const _targetOffset = new THREE.Vector3();
const _spherical = new THREE.Spherical();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      size * 0.05,
      size / 2,
      size / 2,
      size * 0.48,
    );
    grad.addColorStop(0, 'rgba(17, 19, 21, 0.36)');
    grad.addColorStop(0.55, 'rgba(17, 19, 21, 0.12)');
    grad.addColorStop(1, 'rgba(17, 19, 21, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const Viewer3D: React.FC<Viewer3DProps> = ({ glbDataUrl, garmentLabel, copy }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPreset>('front');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [modelReady, setModelReady] = useState(false);

  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const autoRotateRef = useRef(false);
  const isSoftwareGlRef = useRef(false);
  const transitionTargetRef = useRef<{ azimuth: number; polar: number; radius: number } | null>(null);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current && !isSoftwareGlRef.current) {
      controlsRef.current.autoRotate = autoRotate;
      requestRenderRef.current();
    }
  }, [autoRotate]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || !glbDataUrl) return;

    let disposed = false;
    let rafId = 0;
    let timeoutId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let loadedModelGroup: THREE.Object3D | null = null;

    setLoadError(null);
    setModelReady(false);

    const isSoftwareGl = detectSoftwareGl();
    isSoftwareGlRef.current = isSoftwareGl;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 440);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf2f4f7);
    scene.fog = new THREE.Fog(0xf2f4f7, 7, 18);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 40);
    camera.position.set(0, 1.28, 3.55);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // 3-Point Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xf5f8ff, 0xd8d5ce, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    keyLight.position.set(2.4, 3.8, 2.8);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -2.2;
      keyLight.shadow.camera.right = 2.2;
      keyLight.shadow.camera.top = 2.6;
      keyLight.shadow.camera.bottom = -1.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdce8ff, 0.9);
    rimLight.position.set(-2.5, 2.4, -2.5);
    scene.add(rimLight);

    // Studio Turntable Pedestal (multi-part grounded assembly)
    const pedestalGroup = new THREE.Group();
    const baseGeo = new THREE.CylinderGeometry(0.86, 0.92, 0.06, 48);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0xe6e9ee,
      roughness: 0.45,
      metalness: 0.08,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = 0.03;
    baseMesh.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(baseMesh);

    const ringGeo = new THREE.TorusGeometry(0.86, 0.012, 12, 64);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xbac2ce,
      roughness: 0.3,
      metalness: 0.75,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2;
    ringMesh.position.y = 0.061;
    pedestalGroup.add(ringMesh);

    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.063;
    pedestalGroup.add(shadowPlane);

    scene.add(pedestalGroup);

    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.target.set(0, 0.98, 0);
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.enableRotate = true;
    controls.minDistance = 1.4;
    controls.maxDistance = 5.5;
    controls.minPolarAngle = Math.PI * 0.14;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.autoRotate = !isSoftwareGl && autoRotateRef.current;
    controls.autoRotateSpeed = 1.8;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext();
      gl.flush();
      window.clearTimeout(timeoutId);
      timeoutId = window.setTimeout(cb, 65);
    };

    let lastTime = performance.now();
    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame((now) => {
        if (disposed) return;
        const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        renderDirty = false;

        let keepAnimating = false;
        const transition = transitionTargetRef.current;
        if (transition) {
          _targetOffset.copy(camera.position).sub(controls.target);
          _spherical.setFromVector3(_targetOffset);

          const azimuthDiff =
            Math.atan2(
              Math.sin(transition.azimuth - _spherical.theta),
              Math.cos(transition.azimuth - _spherical.theta),
            );
          if (isSoftwareGl) {
            _spherical.theta = transition.azimuth;
            _spherical.phi = transition.polar;
            _spherical.radius = transition.radius;
            transitionTargetRef.current = null;
          } else {
            _spherical.theta += azimuthDiff * (1 - Math.exp(-8 * delta));
            _spherical.phi = THREE.MathUtils.damp(_spherical.phi, transition.polar, 8, delta);
            _spherical.radius = THREE.MathUtils.damp(_spherical.radius, transition.radius, 8, delta);
            if (
              Math.abs(azimuthDiff) < 0.01 &&
              Math.abs(_spherical.phi - transition.polar) < 0.01 &&
              Math.abs(_spherical.radius - transition.radius) < 0.01
            ) {
              transitionTargetRef.current = null;
            } else {
              keepAnimating = true;
            }
          }
          _targetOffset.setFromSpherical(_spherical);
          camera.position.copy(controls.target).add(_targetOffset);
        }

        controls.update();
        if (!isSoftwareGl && controls.autoRotate) {
          keepAnimating = true;
        }
        renderer.render(scene, camera);
        if (loadedModelGroup && !disposed) {
          setModelReady(true);
        }

        const done = () => {
          renderBusy = false;
          if (!disposed && (renderDirty || keepAnimating)) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('start', () => {
      transitionTargetRef.current = null;
    });
    controls.addEventListener('change', () => {
      requestRender();
    });

    const loader = new GLTFLoader();
    loader.load(
      glbDataUrl,
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        loadedModelGroup = model;

        model.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = !isSoftwareGl;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              if (!mat) continue;
              const stdMat = mat as THREE.MeshStandardMaterial;
              if (stdMat.map) {
                stdMat.map.colorSpace = THREE.SRGBColorSpace;
                stdMat.map.needsUpdate = true;
              }
              stdMat.needsUpdate = true;
            }
          }
        });

        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        box.getSize(size);

        const maxHoriz = Math.max(size.x, size.z, 0.001);
        const safeHeight = Math.max(size.y, 0.001);
        const scaleFactor = Math.min(1.82 / safeHeight, 1.35 / maxHoriz);
        model.scale.setScalar(scaleFactor);

        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        const scaledSize = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        scaledBox.getSize(scaledSize);

        model.position.x -= scaledCenter.x;
        model.position.z -= scaledCenter.z;
        model.position.y += 0.064 - scaledBox.min.y;

        controls.target.set(0, 0.064 + scaledSize.y * 0.44, 0);
        controls.update();

        scene.add(model);
        if (!isSoftwareGl) {
          renderer.compile(scene, camera);
        }
        requestRender();
      },
      undefined,
      () => {
        if (!disposed) {
          setLoadError('Could not render 3D mesh in browser.');
        }
      },
    );

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry || disposed) return;
      const w = Math.max(entry.contentRect.width, 280);
      const h = Math.max(entry.contentRect.height, 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);
    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(timeoutId);
      resizeObserver.disconnect();
      controls.dispose();
      baseGeo.dispose();
      baseMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      envTex.dispose();

      if (loadedModelGroup) {
        loadedModelGroup.traverse((child) => {
          const mesh = child as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const m of mats) {
              if (!m) continue;
              const std = m as THREE.MeshStandardMaterial;
              std.map?.dispose();
              std.normalMap?.dispose();
              std.roughnessMap?.dispose();
              m.dispose();
            }
          }
        });
      }
      renderer.dispose();
      controlsRef.current = null;
    };
  }, [glbDataUrl]);

  const jumpToPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    const angle = PRESET_ANGLES[preset];
    transitionTargetRef.current = {
      azimuth: angle.azimuth,
      polar: angle.polar,
      radius: 3.55,
    };
    requestRenderRef.current();
  };

  const handleDownloadGlb = () => {
    if (!glbDataUrl) return;
    const filename = buildTryOnDownloadFilename(garmentLabel, Date.now(), 'glb');
    const a = document.createElement('a');
    a.href = glbDataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div
      data-testid="viewer-3d-stage"
      data-ready={modelReady ? 'true' : 'false'}
      className="relative w-full h-[520px] sm:h-[560px] rounded-xl overflow-hidden border border-[#E2E5E9] bg-[#F2F4F7]"
    >
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top minimal hint */}
      <div className="pointer-events-none absolute top-3 left-3 px-2.5 py-1 rounded-md bg-white/90 border border-[#E2E5E9] text-[11px] font-medium text-[#525866]">
        {copy.drag3dHint}
      </div>

      {loadError && (
        <div
          role="alert"
          className="absolute inset-x-4 top-12 p-3 rounded-lg bg-[#FDF3F2] border border-[#F2C6C2] text-xs font-medium text-[#7D2118]"
        >
          {loadError}
        </div>
      )}

      {/* Unified Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 max-w-[95%] bg-white/95 border border-[#E2E5E9] rounded-xl px-2.5 py-1.5 shadow-sm flex items-center gap-1.5 overflow-x-auto">
        {(['front', 'side', 'back'] as const).map((preset) => {
          const label =
            preset === 'front'
              ? copy.frontViewBtn
              : preset === 'side'
                ? copy.sideViewBtn
                : copy.backViewBtn;
          return (
            <button
              key={preset}
              type="button"
              data-testid={`preset-${preset}`}
              onClick={() => jumpToPreset(preset)}
              aria-pressed={activePreset === preset}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activePreset === preset
                  ? 'bg-[#111315] text-white'
                  : 'text-[#525866] hover:text-[#111315] hover:bg-[#F1F3F5]'
              }`}
            >
              {label}
            </button>
          );
        })}

        <span className="w-px h-4 bg-[#E2E5E9] mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={() => setAutoRotate((prev) => !prev)}
          aria-pressed={autoRotate}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            autoRotate
              ? 'bg-[#2B4C7E] text-white'
              : 'text-[#525866] hover:text-[#111315] hover:bg-[#F1F3F5]'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          {copy.autoRotateBtn}
        </button>

        <button
          type="button"
          onClick={() => {
            setAutoRotate(false);
            jumpToPreset('front');
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#525866] hover:text-[#111315] hover:bg-[#F1F3F5] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          {copy.resetViewBtn}
        </button>

        <span className="w-px h-4 bg-[#E2E5E9] mx-0.5 shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={handleDownloadGlb}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#111315] hover:bg-[#272A2E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {copy.downloadGlbBtn}
        </button>
      </div>
    </div>
  );
};
