import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, Line, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CAMERA_PRESETS, COMPONENT_METADATA } from './armConfig';
import { WinterArmModel, type ProjectedCallout } from './WinterArmModel';
import { useWinterStore } from '../store/useWinterStore';

function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createHighContrastStudioEnvironment(): {
  scene: THREE.Scene;
  dispose: () => void;
} {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x05080f);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const addPanel = (
    w: number,
    h: number,
    pos: [number, number, number],
    rot: [number, number, number],
    color: THREE.Color,
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...pos);
    mesh.rotation.set(...rot);
    envScene.add(mesh);
    geometries.push(geo);
    materials.push(mat);
  };

  // Dark slate studio room enclosure so metallic reflections have deep dark gunmetal contrast
  const roomGeo = new THREE.BoxGeometry(16, 12, 16);
  const roomMat = new THREE.MeshStandardMaterial({
    color: 0x070b14,
    roughness: 0.9,
    metalness: 0.1,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));
  geometries.push(roomGeo);
  materials.push(roomMat);

  // Dark slate floor & negative-fill cards to carve crisp dark-to-silver horizon reflections
  addPanel(16, 16, [0, -5.9, 0], [-Math.PI / 2, 0, 0], new THREE.Color(0.02, 0.03, 0.05));
  addPanel(14, 3.2, [0, -0.8, 7.8], [0, Math.PI, 0], new THREE.Color(0.018, 0.025, 0.042));
  addPanel(14, 3.4, [0, -1.2, -7.8], [0, 0, 0], new THREE.Color(0.02, 0.028, 0.048));

  // Primary overhead cool-white softbox strip along the arm axis
  addPanel(
    11.5,
    2.1,
    [0, 5.85, 1.35],
    [Math.PI / 2 + 0.22, 0, 0],
    new THREE.Color(2.45, 2.6, 2.9),
  );

  // Secondary key cool-silver softbox strip (upper front-right)
  addPanel(
    9.8,
    1.45,
    [1.4, 3.4, 6.2],
    [0.48, -0.18, 0],
    new THREE.Color(2.05, 2.2, 2.45),
  );

  // Lateral shoulder accent softbox (highlights the deltoid dome & star curvature)
  addPanel(
    4.6,
    4.2,
    [6.8, 1.8, 2.2],
    [0, -Math.PI / 2 - 0.28, 0],
    new THREE.Color(1.75, 1.9, 2.15),
  );

  // Back-top cool steel-blue rim softbox strip
  addPanel(
    10.8,
    1.35,
    [-0.4, 4.1, -6.2],
    [-0.55, 0, 0],
    new THREE.Color(0.95, 1.55, 2.35),
  );

  // Subtle lower front slate-silver bounce strip so undersides aren't pitch black
  addPanel(
    9.2,
    1.1,
    [0, -4.3, 5.2],
    [-0.65, 0, 0],
    new THREE.Color(0.58, 0.68, 0.86),
  );

  const ambient = new THREE.AmbientLight(0x1a263b, 0.9);
  envScene.add(ambient);

  return {
    scene: envScene,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}

function StudioEnvironmentAndRig({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const { gl, scene } = useThree();
  const renderMode = useWinterStore((s) => s.renderMode);

  useEffect(() => {
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const studioEnv = createHighContrastStudioEnvironment();
    const envTarget = pmremGenerator.fromScene(studioEnv.scene, 0.028);
    scene.environment = envTarget.texture;
    studioEnv.dispose();
    pmremGenerator.dispose();

    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene]);

  const isPbr = renderMode === 'exterior' || renderMode === 'realistic' || renderMode === 'internal';
  const isLit = renderMode !== 'wireframe';

  return (
    <>
      <hemisphereLight args={[0xdbe6f5, 0x141b26, isLit ? 0.55 : 0.4]} />
      <directionalLight
        position={[1.5, 1.9, 2.1]}
        intensity={isPbr ? 0.92 : isLit ? 0.78 : 0.6}
        color={0xf8fafc}
        castShadow={!isSoftwareGl && isPbr}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-0.68}
        shadow-camera-right={0.68}
        shadow-camera-top={0.45}
        shadow-camera-bottom={-0.45}
        shadow-camera-near={0.4}
        shadow-camera-far={4.8}
        shadow-bias={-0.00025}
        shadow-normalBias={0.012}
      />
      <directionalLight position={[-1.7, 0.55, 1.4]} intensity={isPbr ? 0.46 : 0.38} color={0xd4e2f4} />
      <directionalLight position={[0.0, -1.8, 1.1]} intensity={isPbr ? 0.32 : 0.28} color={0x7a90b0} />
      <directionalLight position={[0.25, 1.45, -1.9]} intensity={isPbr ? 0.64 : 0.48} color={0x7cc8f8} />
    </>
  );
}

function CameraController({ isSoftwareGl }: { isSoftwareGl: boolean }) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const { camera } = useThree();
  const cameraPreset = useWinterStore((s) => s.cameraPreset);
  const cameraResetNonce = useWinterStore((s) => s.cameraResetNonce);
  const cameraLocked = useWinterStore((s) => s.cameraLocked);

  const transitioning = useRef(false);
  const desiredPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.default.position));
  const desiredTarget = useRef(new THREE.Vector3(...CAMERA_PRESETS.default.target));

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    desiredPos.current.set(...preset.position);
    desiredTarget.current.set(...preset.target);
    transitioning.current = true;
  }, [cameraPreset, cameraResetNonce]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;
    if (transitioning.current) {
      const dt = Math.min(delta, 0.05);
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.current.x, 7, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.current.y, 7, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.current.z, 7, dt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.current.x, 7, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.current.y, 7, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.current.z, 7, dt);

      if (
        camera.position.distanceTo(desiredPos.current) < 0.004 &&
        controls.target.distanceTo(desiredTarget.current) < 0.004
      ) {
        transitioning.current = false;
      }
    }
    controls.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={!cameraLocked}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.07}
      minDistance={0.22}
      maxDistance={2.2}
      onStart={() => {
        transitioning.current = false;
      }}
    />
  );
}

function MeasureOverlay3D() {
  const measurePoints = useWinterStore((s) => s.measurePoints);

  const markerGeo = useMemo(() => {
    const geo = new THREE.BufferGeometry();
    const flat = measurePoints.flatMap((p) => p);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(flat, 3));
    return geo;
  }, [measurePoints]);

  useEffect(() => () => markerGeo.dispose(), [markerGeo]);

  if (measurePoints.length === 0) return null;

  return (
    <group>
      <points geometry={markerGeo}>
        <pointsMaterial color="#C9BC4A" size={0.016} sizeAttenuation />
      </points>
      {measurePoints.length === 2 && (
        <Line
          points={measurePoints}
          color="#39C5F5"
          lineWidth={2}
          dashed
          dashSize={0.015}
          gapSize={0.008}
        />
      )}
    </group>
  );
}

export function WinterArmViewport() {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);
  const showGrid = useWinterStore((s) => s.showGrid);
  const renderMode = useWinterStore((s) => s.renderMode);
  const cameraPreset = useWinterStore((s) => s.cameraPreset);
  const selectedComponent = useWinterStore((s) => s.selectedComponent);
  const toolMode = useWinterStore((s) => s.toolMode);
  const measurePoints = useWinterStore((s) => s.measurePoints);
  const clearMeasurePoints = useWinterStore((s) => s.clearMeasurePoints);
  const selectComponent = useWinterStore((s) => s.selectComponent);
  const stlLoadState = useWinterStore((s) => s.stlLoadState);
  const retryStlLoad = useWinterStore((s) => s.retryStlLoad);

  const [contextLost, setContextLost] = useState(false);
  const calloutsLayerRef = useRef<HTMLDivElement | null>(null);

  // Direct DOM update for projected callouts so 60fps camera orbits never trigger React re-renders
  const handleCalloutsUpdate = (callouts: ProjectedCallout[]) => {
    const layer = calloutsLayerRef.current;
    if (!layer) return;
    for (const c of callouts) {
      const el = layer.querySelector<HTMLElement>(`[data-callout-id="${c.id}"]`);
      if (!el) continue;
      if (!c.visible) {
        el.style.opacity = '0';
        continue;
      }
      el.style.opacity = '1';
      el.style.transform = `translate3d(${Math.round(c.x)}px, ${Math.round(c.y)}px, 0)`;
      const coordEl = el.querySelector<HTMLElement>('[data-coord]');
      if (coordEl) {
        coordEl.textContent = `${(c.worldX * 1000).toFixed(1)} / ${(c.worldY * 1000).toFixed(1)} / ${(c.worldZ * 1000).toFixed(1)}`;
      }
    }
  };

  const measuredMm = useMemo(() => {
    if (measurePoints.length !== 2) return null;
    const [a, b] = measurePoints;
    const dx = a[0] - b[0];
    const dy = a[1] - b[1];
    const dz = a[2] - b[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz) * 1000;
  }, [measurePoints]);

  return (
    <div className="relative flex-1 h-full min-w-0 overflow-hidden ws-viewport-bg select-none">
      {/* Fine minor + brighter major background blueprint grid */}
      {showGrid && <div className="absolute inset-0 ws-viewport-grid pointer-events-none" />}

      {/* Subtle scanline texture <= 4% opacity */}
      <div className="absolute inset-0 ws-scanlines pointer-events-none" />

      {/* Top-Left Viewport Identity Label */}
      <div className="absolute top-2.5 left-3 z-10 pointer-events-none flex items-center gap-3 text-[11px] font-mono-tabular tracking-widest text-[#6F8BC4]">
        <span>WS-001 // {renderMode.toUpperCase()}</span>
        {cameraPreset !== 'default' && <span>CAM: {cameraPreset.toUpperCase()}</span>}
        {selectedComponent && (
          <span className="text-[#C9BC4A]">
            SEL: {COMPONENT_METADATA[selectedComponent].serial}
          </span>
        )}
      </div>

      {/* Measure Tool Readout */}
      {toolMode === 'measure' && (
        <div className="absolute top-2.5 right-4 z-10 flex items-center gap-2 bg-[#06122E]/95 border border-[#39C5F5]/60 px-2.5 py-1 text-[11px] font-mono-tabular text-[#CFE0FF]">
          <span>
            {measuredMm !== null
              ? `SPAN: ${measuredMm.toFixed(1)} mm`
              : `MEASURE: CLICK ${2 - measurePoints.length} POINT(S) ON ARM`}
          </span>
          {measurePoints.length > 0 && (
            <button
              type="button"
              onClick={clearMeasurePoints}
              className="text-[#C9BC4A] hover:text-white cursor-pointer"
            >
              CLEAR
            </button>
          )}
        </div>
      )}

      {/* Projected 3D Callout Tag (shown only for active selected component) */}
      <div
        ref={calloutsLayerRef}
        className="absolute inset-0 z-10 pointer-events-none overflow-hidden"
      >
        {(
          [
            { id: 'WS001-SHOULDER-CAP', ox: -54, oy: -78 },
            { id: 'WS001-HAND-PALM', ox: -48, oy: -82 },
            { id: 'WS001-HAND-INDEX', ox: -72, oy: 44 },
            { id: 'WS001-HAND-MIDDLE', ox: -40, oy: 74 },
          ] as const
        )
          .filter((item) => selectedComponent === item.id)
          .map((item) => {
            const meta = COMPONENT_METADATA[item.id];
            return (
              <div
                key={item.id}
                data-callout-id={item.id}
                className="absolute top-0 left-0 transition-opacity duration-150"
                style={{ opacity: 0 }}
              >
                <div
                  style={{ transform: `translate(${item.ox}px, ${item.oy}px)` }}
                  className="border border-[#C9BC4A] bg-[#5E5A1C]/80 text-[#EEF4FF] px-1.5 py-0.5 text-[10px] font-mono-tabular leading-tight"
                >
                  <div className="flex items-center gap-1.5">
                    <span className="bg-[#C9BC4A] text-[#020712] font-bold px-1 text-[9px]">
                      {meta.code}
                    </span>
                    <span className="whitespace-nowrap">{meta.serial}</span>
                  </div>
                  <div data-coord className="text-[9px] text-[#E9DF85] mt-0.5 whitespace-nowrap">
                    0.0 / 0.0 / 0.0
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {/* GLB Loading Progress / Retry HUD */}
      {stlLoadState.status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-20">
          <div className="w-[340px] border border-[#1F56E6] bg-[#040C1E]/95 px-4 py-3 font-mono-tabular shadow-lg">
            <div className="flex items-center justify-between text-[10px] tracking-wider text-[#39C5F5]">
              <span>LOADING GLB ARM ASSEMBLY</span>
              <span>{Math.round(stlLoadState.fraction * 100)}%</span>
            </div>
            <div className="mt-2 h-1.5 w-full bg-[#0A1B45] overflow-hidden">
              <div
                className="h-full bg-[#39C5F5] transition-all duration-150"
                style={{ width: `${Math.round(stlLoadState.fraction * 100)}%` }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[9.5px] text-[#6F8BC4]">
              <span>ASSET: {stlLoadState.currentPart.toUpperCase()}</span>
              <span>
                {(stlLoadState.loadedBytes / (1024 * 1024)).toFixed(1)} /{' '}
                {(stlLoadState.totalBytes / (1024 * 1024)).toFixed(1)} MB
              </span>
            </div>
          </div>
        </div>
      )}

      {stlLoadState.status === 'error' && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#020712]/80 z-20">
          <div className="w-[360px] border border-[#E45B5B] bg-[#06122E] px-5 py-4 text-center font-mono-tabular">
            <div className="text-xs font-semibold text-[#E45B5B]">GLB MESH LOAD FAILED</div>
            <div className="text-[11px] text-[#CFE0FF] mt-1">
              {stlLoadState.errorMessage || 'Unable to load /models/winter-soldier-arm.glb.'}
            </div>
            <button
              type="button"
              onClick={retryStlLoad}
              className="mt-3 px-3 py-1 bg-[#1F56E6] hover:bg-[#2868E8] text-white text-[10px] tracking-wider uppercase cursor-pointer"
            >
              RETRY GLB LOAD
            </button>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Graceful Fallback */}
      {contextLost ? (
        <div className="absolute inset-0 flex items-center justify-center bg-[#020712]/95 z-20">
          <div className="border border-[#E45B5B] bg-[#06122E] px-6 py-4 text-center font-mono-tabular">
            <div className="text-sm font-semibold text-[#E45B5B]">WEBGL CONTEXT INTERRUPTED</div>
            <div className="text-xs text-[#6F8BC4] mt-1">
              Hardware viewport suspended. Reload or reset context to resume 3D inspection.
            </div>
          </div>
        </div>
      ) : (
        <Canvas
          shadows={!isSoftwareGl}
          dpr={isSoftwareGl ? 1 : [1, 2]}
          camera={{ position: CAMERA_PRESETS.default.position, fov: 36, near: 0.02, far: 30 }}
          gl={{
            antialias: !isSoftwareGl,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 0.85,
          }}
          onPointerMissed={() => {
            if (toolMode === 'select') selectComponent(null);
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 0.85;
            gl.domElement.addEventListener('webglcontextlost', (e) => {
              e.preventDefault();
              setContextLost(true);
            });
            gl.domElement.addEventListener('webglcontextrestored', () => {
              setContextLost(false);
            });
          }}
        >
          <StudioEnvironmentAndRig isSoftwareGl={isSoftwareGl} />
          <CameraController isSoftwareGl={isSoftwareGl} />
          <WinterArmModel onCalloutsUpdate={handleCalloutsUpdate} />
          <MeasureOverlay3D />

          {showGrid && (
            <gridHelper
              args={[2.4, 24, 0x1f56e6, 0x0b2259]}
              position={[0, -0.22, 0]}
            />
          )}

          {/* Soft contact grounding plane under the horizontal arm */}
          <mesh position={[0, -0.219, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[1.4, 0.7]} />
            <shadowMaterial transparent opacity={0.32} />
          </mesh>

          <GizmoHelper alignment="bottom-right" margin={[54, 48]}>
            <GizmoViewport
              axisColors={['#E45B5B', '#37C98A', '#39C5F5']}
              labelColor="#CFE0FF"
            />
          </GizmoHelper>
        </Canvas>
      )}
    </div>
  );
}
