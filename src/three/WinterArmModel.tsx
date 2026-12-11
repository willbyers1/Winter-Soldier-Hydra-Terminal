import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import {
  COMPONENT_METADATA,
  JOINT_CONFIGS,
  type ComponentId,
  type JointId,
} from './armConfig';
import {
  deformDigitChainPalmSpaceFK,
  loadDefaultGlbArmCached,
  parseGlbArmFromBuffer,
  type DigitKey,
  type GlbArmAssembly,
  type GlbDigitChain,
  type GlbPhalanxSegment,
} from './glbArmLoader';
import {
  createDigitPhalanxRobotics,
  createElbowRobotics,
  createForearmRobotics,
  createPalmRobotics,
  createShoulderRobotics,
  createUpperArmRobotics,
  createWristRobotics,
} from './internalRobotics';
import {
  createArmMaterials,
  getShellMaterialForMode,
  syncGlbMaterialSpecs,
  updateStarDecalUniforms,
} from './materials';
import { createTacticalGloveAndCuff } from './tacticalGloveBuilder';
import { simEngine, useWinterStore } from '../store/useWinterStore';

export interface ProjectedCallout {
  id: ComponentId;
  code: string;
  serial: string;
  x: number;
  y: number;
  worldX: number;
  worldY: number;
  worldZ: number;
  visible: boolean;
}

interface GlbMeshPartProps {
  componentId: ComponentId;
  matchIds?: ComponentId[];
  geometry: THREE.BufferGeometry;
  edgeGeometry: THREE.BufferGeometry;
  hasStarDecal?: boolean;
  isStar?: boolean;
  isTacticalGlove?: boolean;
  isWristStrap?: boolean;
  isShoulderBulkhead?: boolean;
  materials: ReturnType<typeof createArmMaterials>;
  onSelectHit?: (point: THREE.Vector3) => ComponentId;
}

const _projVec = new THREE.Vector3();
const _hitLocal = new THREE.Vector3();
const _fkQuat = new THREE.Quaternion();

function GlbMeshPart({
  componentId,
  matchIds,
  geometry,
  edgeGeometry,
  hasStarDecal = false,
  isStar = false,
  isTacticalGlove = false,
  isWristStrap = false,
  isShoulderBulkhead = false,
  materials,
  onSelectHit,
}: GlbMeshPartProps) {
  const renderMode = useWinterStore((s) => s.renderMode);
  const selectedComponent = useWinterStore((s) => s.selectedComponent);
  const isolated = useWinterStore((s) => s.isolated);
  const toolMode = useWinterStore((s) => s.toolMode);
  const selectComponent = useWinterStore((s) => s.selectComponent);
  const addMeasurePoint = useWinterStore((s) => s.addMeasurePoint);
  const compStatus = useWinterStore((s) => s.arm.components[componentId]?.status);

  const ids = matchIds ?? [componentId];
  const isSelected = selectedComponent !== null && ids.includes(selectedComponent);
  const isHiddenByIsolate = isolated && selectedComponent !== null && !isSelected;
  const isDimmed = selectedComponent !== null && !isSelected;
  const isFault = compStatus === 'CRITICAL' || compStatus === 'WARNING';

  const resolved = getShellMaterialForMode(materials, renderMode, {
    isSelected,
    isDimmed,
    isFault,
    isStar,
    hasStarDecal,
    isTacticalGlove,
    isWristStrap,
    isShoulderBulkhead,
  });

  if (isHiddenByIsolate) return null;

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (toolMode === 'measure') {
      addMeasurePoint([e.point.x, e.point.y, e.point.z]);
      return;
    }
    const targetId = onSelectHit
      ? onSelectHit(e.object.worldToLocal(_hitLocal.copy(e.point)))
      : componentId;
    selectComponent(selectedComponent === targetId ? null : targetId);
  };

  return (
    <group>
      {resolved.showMesh && (
        <mesh
          geometry={geometry}
          material={resolved.material}
          renderOrder={resolved.renderOrder}
          castShadow={renderMode === 'exterior' || renderMode === 'realistic'}
          receiveShadow={renderMode === 'exterior' || renderMode === 'realistic'}
          onClick={handleClick}
        />
      )}
      {resolved.showEdges && (
        <lineSegments
          geometry={edgeGeometry}
          material={resolved.edgeMat}
          renderOrder={resolved.renderOrder + 1}
          onClick={resolved.showMesh ? undefined : handleClick}
        />
      )}
    </group>
  );
}

interface InternalPartProps {
  componentId: ComponentId;
  matchIds?: ComponentId[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  wireEdgeMaterial?: THREE.LineBasicMaterial;
  position?: [number, number, number];
  rotation?: [number, number, number];
}

function InternalPart({
  componentId,
  matchIds,
  geometry,
  material,
  wireEdgeMaterial,
  position,
  rotation,
}: InternalPartProps) {
  const renderMode = useWinterStore((s) => s.renderMode);
  const selectedComponent = useWinterStore((s) => s.selectedComponent);
  const isolated = useWinterStore((s) => s.isolated);

  const edgesGeo = useMemo(() => new THREE.EdgesGeometry(geometry, 26), [geometry]);
  useEffect(() => () => edgesGeo.dispose(), [edgesGeo]);

  if (renderMode === 'exterior' || renderMode === 'realistic') return null;

  const ids = matchIds ?? [componentId];
  const isSelected = selectedComponent !== null && ids.includes(selectedComponent);
  if (isolated && selectedComponent !== null && !isSelected) return null;

  const isWireframe = renderMode === 'wireframe';
  const showEdges = Boolean(wireEdgeMaterial) && (isWireframe || renderMode === 'xray');

  return (
    <group position={position} rotation={rotation}>
      {!isWireframe && (
        <mesh
          geometry={geometry}
          material={material}
          renderOrder={1}
          castShadow={renderMode === 'internal'}
          receiveShadow={renderMode === 'internal'}
        />
      )}
      {showEdges && wireEdgeMaterial && (
        <lineSegments
          geometry={edgesGeo}
          material={wireEdgeMaterial}
          renderOrder={isWireframe ? 3 : 2}
        />
      )}
    </group>
  );
}

interface PhalanxInternalProps {
  componentId: ComponentId;
  seg: GlbPhalanxSegment;
  isDistal: boolean;
  materials: ReturnType<typeof createArmMaterials>;
}

function PhalanxInternal({ componentId, seg, isDistal, materials }: PhalanxInternalProps) {
  const rob = useMemo(
    () => createDigitPhalanxRobotics(seg.length, seg.radius, isDistal),
    [seg.length, seg.radius, isDistal],
  );

  useEffect(() => {
    return () => {
      rob.linkage.dispose();
      rob.sensor.dispose();
    };
  }, [rob]);

  return (
    <group position={[seg.pivot.x, seg.pivot.y, seg.pivot.z]}>
      <InternalPart
        componentId={componentId}
        geometry={rob.linkage}
        material={isDistal ? materials.internalChrome : materials.internalMetal}
        wireEdgeMaterial={materials.edgeInternalSteel}
      />
      <InternalPart
        componentId={componentId}
        geometry={rob.sensor}
        material={materials.internalAccent}
        wireEdgeMaterial={materials.edgeInternalCyan}
      />
    </group>
  );
}

interface GlbDigitChainProps {
  componentId: ComponentId;
  chain: GlbDigitChain;
  parentPivot: THREE.Vector3;
  jointIds: [JointId, JointId, JointId];
  showGloveInMode: boolean;
  materials: ReturnType<typeof createArmMaterials>;
  registerJointRef: (id: JointId, obj: THREE.Group | null) => void;
  calloutAnchorRef?: (el: THREE.Object3D | null) => void;
}

function GlbDigitChainView({
  componentId,
  chain,
  parentPivot,
  jointIds,
  showGloveInMode,
  materials,
  registerJointRef,
  calloutAnchorRef,
}: GlbDigitChainProps) {
  const [j1, j2, j3] = jointIds;
  const { proximal, middle, distal } = chain;

  if (!proximal) return null;

  const wristNeg: [number, number, number] = [
    -parentPivot.x,
    -parentPivot.y,
    -parentPivot.z,
  ];

  const p1Rel: [number, number, number] = [
    proximal.pivot.x - parentPivot.x,
    proximal.pivot.y - parentPivot.y,
    proximal.pivot.z - parentPivot.z,
  ];
  const p1Neg: [number, number, number] = [
    -proximal.pivot.x,
    -proximal.pivot.y,
    -proximal.pivot.z,
  ];

  const p2Source = middle ?? distal;
  const p2Rel: [number, number, number] | null = p2Source
    ? [
        p2Source.pivot.x - proximal.pivot.x,
        p2Source.pivot.y - proximal.pivot.y,
        p2Source.pivot.z - proximal.pivot.z,
      ]
    : null;
  const p2Neg: [number, number, number] | null = p2Source
    ? [-p2Source.pivot.x, -p2Source.pivot.y, -p2Source.pivot.z]
    : null;

  const p3Rel: [number, number, number] | null =
    middle && distal
      ? [
          distal.pivot.x - middle.pivot.x,
          distal.pivot.y - middle.pivot.y,
          distal.pivot.z - middle.pivot.z,
        ]
      : null;
  const p3Neg: [number, number, number] | null =
    middle && distal ? [-distal.pivot.x, -distal.pivot.y, -distal.pivot.z] : null;

  return (
    <group name={`${componentId}-CONTINUOUS-FK-ROOT`}>
      {/* Intact single-mesh continuous finger armor & tactical glove sleeve deformed via Palm-Space Smooth FK */}
      <group position={wristNeg}>
        {showGloveInMode && (
          <GlbMeshPart
            componentId={componentId}
            geometry={chain.continuousGlove.geometry}
            edgeGeometry={chain.continuousGlove.edgeGeometry}
            isTacticalGlove
            materials={materials}
          />
        )}
        <GlbMeshPart
          componentId={componentId}
          geometry={chain.continuousArmor.geometry}
          edgeGeometry={chain.continuousArmor.edgeGeometry}
          materials={materials}
        />
      </group>

      {/* Internal endoskeleton linkages articulated at the matching MCP / PIP / DIP stations */}
      <group
        position={p1Rel}
        ref={(el) => {
          registerJointRef(j1, el);
          if (calloutAnchorRef) calloutAnchorRef(el);
        }}
        name={`${componentId}-${j1}`}
      >
        <group position={p1Neg}>
          <PhalanxInternal
            componentId={componentId}
            seg={proximal}
            isDistal={!middle && !distal}
            materials={materials}
          />
        </group>

        {p2Source && p2Rel && p2Neg && (
          <group
            position={p2Rel}
            ref={(el) => registerJointRef(j2, el)}
            name={`${componentId}-${j2}`}
          >
            <group position={p2Neg}>
              <PhalanxInternal
                componentId={componentId}
                seg={p2Source}
                isDistal={!distal}
                materials={materials}
              />
            </group>

            {distal && p3Rel && p3Neg && (
              <group
                position={p3Rel}
                ref={(el) => registerJointRef(j3, el)}
                name={`${componentId}-${j3}`}
              >
                <group position={p3Neg}>
                  <PhalanxInternal
                    componentId={componentId}
                    seg={distal}
                    isDistal
                    materials={materials}
                  />
                </group>
              </group>
            )}
          </group>
        )}
      </group>
    </group>
  );
}

function computeAlignedSpanTransform(
  from: THREE.Vector3,
  to: THREE.Vector3,
  nominalLen: number,
): {
  quaternion: [number, number, number, number];
  scale: number;
} {
  const delta = new THREE.Vector3().subVectors(to, from);
  const len = Math.max(0.03, delta.length());
  const dir = delta.clone().divideScalar(len);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(-1, 0, 0), dir);
  return {
    quaternion: [q.x, q.y, q.z, q.w],
    scale: len / nominalLen,
  };
}

export function WinterArmModel({
  onCalloutsUpdate,
}: {
  onCalloutsUpdate?: (callouts: ProjectedCallout[]) => void;
}) {
  const { camera, size } = useThree();
  const explodeTarget = useWinterStore((s) => s.explodeFactor);
  const uploadedMeshes = useWinterStore((s) => s.uploadedMeshes);
  const tacticalGloveVisible = useWinterStore((s) => s.tacticalGloveVisible);
  const renderMode = useWinterStore((s) => s.renderMode);
  const stlRetryNonce = useWinterStore((s) => s.stlRetryNonce);
  const setStlLoadState = useWinterStore((s) => s.setStlLoadState);

  const materials = useMemo(() => createArmMaterials(), []);
  useEffect(() => () => materials.dispose(), [materials]);

  const [assembly, setAssembly] = useState<GlbArmAssembly | null>(null);

  useEffect(() => {
    let cancelled = false;
    let activeAssembly: GlbArmAssembly | null = null;

    const load = async () => {
      try {
        const customGlb = uploadedMeshes['full-glb'];
        setStlLoadState({
          status: 'loading',
          fraction: 0.35,
          loadedBytes: customGlb ? customGlb.buffer.byteLength : 800_000,
          totalBytes: customGlb ? customGlb.buffer.byteLength : 2_400_288,
          currentPart: customGlb ? customGlb.fileName : 'winter-soldier-arm.glb',
          errorMessage: null,
        });

        const parsed = customGlb
          ? await parseGlbArmFromBuffer(customGlb.buffer)
          : await loadDefaultGlbArmCached();

        if (cancelled) {
          parsed.dispose();
          return;
        }

        activeAssembly = parsed;
        syncGlbMaterialSpecs(materials, parsed.metalMaterialSpec, parsed.gloveMaterialSpec);
        updateStarDecalUniforms(materials, parsed.starAnchor);
        setAssembly(parsed);

        const toMm = (v: THREE.Vector3): [number, number, number] => [
          Math.round(v.x * 10000) / 10,
          Math.round(v.y * 10000) / 10,
          Math.round(v.z * 10000) / 10,
        ];
        const allFingers = Object.values(parsed.digits).flatMap((d) => d.allSegments);
        const fingerBox = new THREE.Box3();
        allFingers.forEach((s) => fingerBox.union(s.boundingBox));
        const fingerSize = fingerBox.isEmpty()
          ? new THREE.Vector3()
          : fingerBox.getSize(new THREE.Vector3());

        setStlLoadState(
          {
            status: 'ready',
            fraction: 1,
            loadedBytes: 2_400_288,
            totalBytes: 2_400_288,
            currentPart: 'winter-soldier-arm.glb',
            errorMessage: null,
          },
          {
            'upper-arm': {
              partKey: 'upper-arm',
              triangleCount: parsed.upperArm.triangleCount,
              vertexCount: parsed.upperArm.vertexCount,
              sizeMm: toMm(parsed.upperArm.size),
            },
            'lower-arm': {
              partKey: 'lower-arm',
              triangleCount: parsed.lowerArm.triangleCount,
              vertexCount: parsed.lowerArm.vertexCount,
              sizeMm: toMm(parsed.lowerArm.size),
            },
            'glove-top': {
              partKey: 'glove-top',
              triangleCount: parsed.gloveDetail?.triangleCount ?? 0,
              vertexCount: parsed.gloveDetail?.vertexCount ?? 0,
              sizeMm: toMm(parsed.gloveDetail?.size ?? new THREE.Vector3()),
            },
            fingers: {
              partKey: 'fingers',
              triangleCount: allFingers.reduce((acc, s) => acc + s.triangleCount, 0),
              vertexCount: allFingers.reduce((acc, s) => acc + s.vertexCount, 0),
              sizeMm: toMm(fingerSize),
            },
          },
        );
      } catch (err) {
        if (cancelled) return;
        setStlLoadState({
          status: 'error',
          fraction: 0,
          loadedBytes: 0,
          totalBytes: 2_400_288,
          currentPart: 'winter-soldier-arm.glb',
          errorMessage: err instanceof Error ? err.message : 'Failed to load GLB model.',
        });
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (activeAssembly) {
        activeAssembly.dispose();
        activeAssembly = null;
      }
    };
  }, [uploadedMeshes, stlRetryNonce, materials, setStlLoadState]);

  const internalRob = useMemo(() => {
    const shoulderRob = createShoulderRobotics();
    const upperRob = createUpperArmRobotics();
    const elbowRob = createElbowRobotics();
    const forearmRob = createForearmRobotics();
    const wristRob = createWristRobotics();
    const palmRob = createPalmRobotics();
    return {
      shoulderRob,
      upperRob,
      elbowRob,
      forearmRob,
      wristRob,
      palmRob,
    };
  }, []);

  useEffect(() => {
    return () => {
      Object.values(internalRob.shoulderRob).forEach((g) => g.dispose());
      Object.values(internalRob.upperRob).forEach((g) => g.dispose());
      Object.values(internalRob.elbowRob).forEach((g) => g.dispose());
      Object.values(internalRob.forearmRob).forEach((g) => g.dispose());
      Object.values(internalRob.wristRob).forEach((g) => g.dispose());
      Object.values(internalRob.palmRob).forEach((g) => g.dispose());
    };
  }, [internalRob]);

  const jointRefs = useRef<Partial<Record<JointId, THREE.Group | null>>>({});
  const explodeGroups = useRef<{
    upper: THREE.Group | null;
    forearm: THREE.Group | null;
    hand: THREE.Group | null;
  }>({
    upper: null,
    forearm: null,
    hand: null,
  });
  const currentExplode = useRef(0);
  const calloutAnchors = useRef<Partial<Record<ComponentId, THREE.Object3D | null>>>({});

  const registerJointRef = (id: JointId, obj: THREE.Group | null) => {
    jointRefs.current[id] = obj;
  };

  useFrame((_, delta) => {
    if (!assembly) return;
    const dt = Math.min(delta, 0.05);
    const joints = simEngine.getJointAnglesRef();

    // Arm & wrist joints articulate relative to their horizontal GLB rest pose
    const armRel = (id: JointId) => joints[id].angle - JOINT_CONFIGS[id].defaultAngle;

    const sp = jointRefs.current.shoulderPitch;
    if (sp) sp.rotation.z = armRel('shoulderPitch');
    const sr = jointRefs.current.shoulderRoll;
    if (sr) sr.rotation.x = armRel('shoulderRoll');
    const ef = jointRefs.current.elbowFlex;
    if (ef) ef.rotation.z = armRel('elbowFlex');
    const wr = jointRefs.current.wristRotate;
    if (wr) wr.rotation.x = armRel('wristRotate');
    const wf = jointRefs.current.wristFlex;
    if (wf) wf.rotation.y = armRel('wristFlex');

    // Local Finger & Palmar Hinge FK Deformation:
    // - RELAX (defaultAngle = 0): 0° delta (native sculpted STL rest pose).
    // - OPEN: gentle negative uncurl (-12° / -16° / -10°) straightening fingers along their longitudinal plane.
    // - FIST: 75° / 82° / 55° palmar curl on all 4 fingers + Thumb adducted across dorsal/front of Index & Middle.
    // - POINT: Index extended straight (-10° / -15° / -10°), Middle/Ring/Pinky curled (75° / 82° / 55°), Thumb folded over Middle.
    // - THUMBS UP: 4 fingers curled into fist + Thumb abducted straight upward (+Y) with -18° distal uncurl.
    const digitJointMap: Array<{
      digit: DigitKey;
      jIds: [JointId, JointId, JointId];
    }> = [
      {
        digit: 'thumb',
        jIds: ['thumbCmc', 'thumbMcp', 'thumbIp'],
      },
      {
        digit: 'index',
        jIds: ['indexMcp', 'indexPip', 'indexDip'],
      },
      {
        digit: 'middle',
        jIds: ['middleMcp', 'middlePip', 'middleDip'],
      },
      {
        digit: 'ring',
        jIds: ['ringMcp', 'ringPip', 'ringDip'],
      },
      {
        digit: 'little',
        jIds: ['littleMcp', 'littlePip', 'littleDip'],
      },
    ];

    for (const item of digitJointMap) {
      const [j1, j2, j3] = item.jIds;
      const mcpRad = armRel(j1);
      const pipRad = armRel(j2);
      const dipRad = armRel(j3);
      const chain = assembly.digits[item.digit];

      deformDigitChainPalmSpaceFK(
        chain,
        assembly.palmFkFrame,
        mcpRad,
        pipRad,
        dipRad,
      );

      // Keep internal robotics linkages aligned with the digit's local hinge axis
      const primaryAxis =
        item.digit === 'thumb'
          ? mcpRad > 0.05
            ? chain.thumbFoldAxis
            : mcpRad < -0.35
              ? chain.thumbAbductAxis
              : chain.hingeAxis
          : chain.hingeAxis;
      const g1 = jointRefs.current[j1];
      if (g1) g1.quaternion.copy(_fkQuat.setFromAxisAngle(primaryAxis, mcpRad));
      const g2 = jointRefs.current[j2];
      if (g2) g2.quaternion.copy(_fkQuat.setFromAxisAngle(chain.hingeAxis, pipRad));
      const g3 = jointRefs.current[j3];
      if (g3) g3.quaternion.copy(_fkQuat.setFromAxisAngle(chain.hingeAxis, dipRad));
    }

    currentExplode.current = THREE.MathUtils.damp(currentExplode.current, explodeTarget, 7, dt);
    const ex = currentExplode.current;
    if (explodeGroups.current.upper) explodeGroups.current.upper.position.x = ex * 0.065;
    if (explodeGroups.current.forearm) explodeGroups.current.forearm.position.x = -ex * 0.03;
    if (explodeGroups.current.hand) explodeGroups.current.hand.position.x = -ex * 0.095;

    if (onCalloutsUpdate) {
      const targetIds: ComponentId[] = [
        'WS001-SHOULDER-CAP',
        'WS001-HAND-PALM',
        'WS001-HAND-INDEX',
        'WS001-HAND-MIDDLE',
      ];
      const projected: ProjectedCallout[] = [];
      for (const id of targetIds) {
        const anchor = calloutAnchors.current[id];
        if (!anchor) continue;
        anchor.getWorldPosition(_projVec);
        const worldX = _projVec.x;
        const worldY = _projVec.y;
        const worldZ = _projVec.z;
        _projVec.project(camera);
        const sx = (_projVec.x * 0.5 + 0.5) * size.width;
        const sy = (-_projVec.y * 0.5 + 0.5) * size.height;
        projected.push({
          id,
          code: COMPONENT_METADATA[id].code,
          serial: COMPONENT_METADATA[id].serial,
          x: sx,
          y: sy,
          worldX,
          worldY,
          worldZ,
          visible:
            _projVec.z < 1 &&
            sx > 20 &&
            sx < size.width - 20 &&
            sy > 20 &&
            sy < size.height - 20,
        });
      }
      onCalloutsUpdate(projected);
    }
  });

  const rigTransforms = useMemo(() => {
    if (!assembly) return null;
    const sh = assembly.shoulderPivot;
    const el = assembly.elbowPivot;
    const wr = assembly.wristPivot;
    const hc = assembly.handCenter;

    const upperFit = computeAlignedSpanTransform(sh, el, 0.34);
    const foreFit = computeAlignedSpanTransform(el, wr, 0.278);
    const handFit = computeAlignedSpanTransform(wr, hc, 0.055);

    return {
      shoulderPos: [sh.x, sh.y, sh.z] as [number, number, number],
      shoulderNeg: [-sh.x, -sh.y, -sh.z] as [number, number, number],
      elbowRel: [el.x - sh.x, el.y - sh.y, el.z - sh.z] as [number, number, number],
      elbowNeg: [-el.x, -el.y, -el.z] as [number, number, number],
      wristRel: [wr.x - el.x, wr.y - el.y, wr.z - el.z] as [number, number, number],
      wristNeg: [-wr.x, -wr.y, -wr.z] as [number, number, number],
      upperFit,
      foreFit,
      handFit,
    };
  }, [assembly]);

  const tacticalFill = useMemo(
    () => (assembly ? createTacticalGloveAndCuff(assembly) : null),
    [assembly],
  );
  useEffect(() => () => tacticalFill?.dispose(), [tacticalFill]);

  if (!assembly || !rigTransforms) return null;

  const digitBindings: Array<{
    digit: DigitKey;
    componentId: ComponentId;
    joints: [JointId, JointId, JointId];
    callout?: ComponentId;
  }> = [
    { digit: 'thumb', componentId: 'WS001-HAND-THUMB', joints: ['thumbCmc', 'thumbMcp', 'thumbIp'] },
    {
      digit: 'index',
      componentId: 'WS001-HAND-INDEX',
      joints: ['indexMcp', 'indexPip', 'indexDip'],
      callout: 'WS001-HAND-INDEX',
    },
    {
      digit: 'middle',
      componentId: 'WS001-HAND-MIDDLE',
      joints: ['middleMcp', 'middlePip', 'middleDip'],
      callout: 'WS001-HAND-MIDDLE',
    },
    { digit: 'ring', componentId: 'WS001-HAND-RING', joints: ['ringMcp', 'ringPip', 'ringDip'] },
    { digit: 'little', componentId: 'WS001-HAND-LITTLE', joints: ['littleMcp', 'littlePip', 'littleDip'] },
  ];

  const showGloveInMode =
    tacticalGloveVisible || (renderMode !== 'exterior' && renderMode !== 'realistic');

  return (
    <group name="WS001-GLB-LEFT-ARM-ROOT">
      {/* ====================================================================
          PART 1: UPPER-ARM GLB MESH + SHOULDER BULKHEAD CAP + HYDRA STAR DECAL
         ==================================================================== */}
      <group
        position={rigTransforms.shoulderPos}
        ref={(el) => registerJointRef('shoulderPitch', el)}
        name="WS001-SHOULDER-PITCH-PIVOT"
      >
        <group
          ref={(el) => registerJointRef('shoulderRoll', el)}
          name="WS001-SHOULDER-ROLL-PIVOT"
        >
          <group
            ref={(el) => {
              explodeGroups.current.upper = el;
              calloutAnchors.current['WS001-SHOULDER-CAP'] = el;
            }}
            name="WS001-UPPER-ARM-GROUP"
          >
            <group position={rigTransforms.shoulderNeg}>
              <GlbMeshPart
                componentId="WS001-UPPER-ARM"
                matchIds={['WS001-SHOULDER-CAP', 'WS001-UPPER-ARM']}
                geometry={assembly.upperArm.geometry}
                edgeGeometry={assembly.upperArm.edgeGeometry}
                hasStarDecal
                materials={materials}
                onSelectHit={(pt) => {
                  if (pt.distanceTo(assembly.starAnchor.center) < assembly.starAnchor.radius * 1.15) {
                    return 'WS001-SHOULDER-STAR';
                  }
                  const ratio =
                    (pt.x - assembly.elbowPivot.x) /
                    Math.max(0.01, assembly.shoulderPivot.x - assembly.elbowPivot.x);
                  return ratio > 0.65 ? 'WS001-SHOULDER-CAP' : 'WS001-UPPER-ARM';
                }}
              />

              {/* Conformal Deep Crimson HYDRA Star Emblem on Outer Deltoid Surface */}
              <GlbMeshPart
                componentId="WS001-SHOULDER-STAR"
                geometry={assembly.starDecal.geometry}
                edgeGeometry={assembly.starDecal.edgeGeometry}
                isStar
                materials={materials}
              />

              {/* Recessed Dark Gunmetal Cybernetic Shoulder Socket Bulkhead Cap */}
              {tacticalFill && (
                <GlbMeshPart
                  componentId="WS001-SHOULDER-CAP"
                  geometry={tacticalFill.shoulderBulkhead}
                  edgeGeometry={tacticalFill.shoulderBulkheadEdges}
                  isShoulderBulkhead
                  materials={materials}
                />
              )}
            </group>

            {/* Internal Shoulder & Upper-Arm Robotics fitted inside UpperArm Box3 bounds */}
            <group
              quaternion={rigTransforms.upperFit.quaternion}
              scale={rigTransforms.upperFit.scale}
            >
              <InternalPart
                componentId="WS001-SHOULDER-CAP"
                matchIds={['WS001-SHOULDER-CAP', 'WS001-SHOULDER-STAR']}
                geometry={internalRob.shoulderRob.housing}
                material={materials.internalDarkFrame}
                wireEdgeMaterial={materials.edgeInternalSteel}
              />
              <InternalPart
                componentId="WS001-SHOULDER-CAP"
                matchIds={['WS001-SHOULDER-CAP', 'WS001-SHOULDER-STAR']}
                geometry={internalRob.shoulderRob.gears}
                material={materials.internalChrome}
                wireEdgeMaterial={materials.edgeInternalCyan}
              />
              <InternalPart
                componentId="WS001-SHOULDER-CAP"
                matchIds={['WS001-SHOULDER-CAP', 'WS001-SHOULDER-STAR']}
                geometry={internalRob.shoulderRob.coils}
                material={materials.internalCopper}
                wireEdgeMaterial={materials.edgeInternalCopper}
              />
              <InternalPart
                componentId="WS001-SHOULDER-CAP"
                matchIds={['WS001-SHOULDER-CAP', 'WS001-SHOULDER-STAR']}
                geometry={internalRob.shoulderRob.sensors}
                material={materials.internalAccent}
                wireEdgeMaterial={materials.edgeInternalCyan}
              />

              <InternalPart
                componentId="WS001-UPPER-ARM"
                geometry={internalRob.upperRob.frame}
                material={materials.internalDarkFrame}
                wireEdgeMaterial={materials.edgeInternalSteel}
              />
              <InternalPart
                componentId="WS001-UPPER-ARM"
                geometry={internalRob.upperRob.pistons}
                material={materials.internalChrome}
                wireEdgeMaterial={materials.edgeInternalCyan}
              />
              <InternalPart
                componentId="WS001-UPPER-ARM"
                geometry={internalRob.upperRob.coils}
                material={materials.internalCopper}
                wireEdgeMaterial={materials.edgeInternalCopper}
              />
              <InternalPart
                componentId="WS001-UPPER-ARM"
                geometry={internalRob.upperRob.sensors}
                material={materials.internalAccent}
                wireEdgeMaterial={materials.edgeInternalCyan}
              />
            </group>
          </group>

          {/* ==================================================================
              PART 2: LOWER-ARM GLB MESH & ELBOW PIVOT
             ================================================================== */}
          <group
            position={rigTransforms.elbowRel}
            ref={(el) => registerJointRef('elbowFlex', el)}
            name="WS001-ELBOW-PIVOT"
          >
            <group
              ref={(el) => {
                explodeGroups.current.forearm = el;
              }}
              name="WS001-FOREARM-GROUP"
            >
              <group position={rigTransforms.elbowNeg}>
                <GlbMeshPart
                  componentId="WS001-FOREARM"
                  matchIds={['WS001-ELBOW-JOINT', 'WS001-FOREARM', 'WS001-WRIST-CUFF']}
                  geometry={assembly.lowerArm.geometry}
                  edgeGeometry={assembly.lowerArm.edgeGeometry}
                  materials={materials}
                  onSelectHit={(pt) => {
                    if (pt.distanceTo(assembly.elbowPivot) < 0.052) return 'WS001-ELBOW-JOINT';
                    if (pt.distanceTo(assembly.wristPivot) < 0.042) return 'WS001-WRIST-CUFF';
                    return 'WS001-FOREARM';
                  }}
                />
              </group>

              {/* Internal Elbow & Forearm Robotics fitted inside LowerArm Box3 bounds */}
              <InternalPart
                componentId="WS001-ELBOW-JOINT"
                geometry={internalRob.elbowRob.housing}
                material={materials.internalDarkFrame}
                wireEdgeMaterial={materials.edgeInternalSteel}
              />
              <InternalPart
                componentId="WS001-ELBOW-JOINT"
                geometry={internalRob.elbowRob.gears}
                material={materials.internalChrome}
                wireEdgeMaterial={materials.edgeInternalCyan}
              />
              <InternalPart
                componentId="WS001-ELBOW-JOINT"
                geometry={internalRob.elbowRob.coils}
                material={materials.internalCopper}
                wireEdgeMaterial={materials.edgeInternalCopper}
              />
              <InternalPart
                componentId="WS001-ELBOW-JOINT"
                geometry={internalRob.elbowRob.sensors}
                material={materials.internalAccent}
                wireEdgeMaterial={materials.edgeInternalCyan}
              />

              <group
                quaternion={rigTransforms.foreFit.quaternion}
                scale={rigTransforms.foreFit.scale}
              >
                <InternalPart
                  componentId="WS001-FOREARM"
                  geometry={internalRob.forearmRob.frame}
                  material={materials.internalMetal}
                  wireEdgeMaterial={materials.edgeInternalSteel}
                />
                <InternalPart
                  componentId="WS001-FOREARM"
                  geometry={internalRob.forearmRob.pistons}
                  material={materials.internalChrome}
                  wireEdgeMaterial={materials.edgeInternalCyan}
                />
                <InternalPart
                  componentId="WS001-FOREARM"
                  geometry={internalRob.forearmRob.coils}
                  material={materials.internalCopper}
                  wireEdgeMaterial={materials.edgeInternalCopper}
                />
                <InternalPart
                  componentId="WS001-FOREARM"
                  geometry={internalRob.forearmRob.sensors}
                  material={materials.internalAccent}
                  wireEdgeMaterial={materials.edgeInternalCyan}
                />
              </group>
            </group>

            {/* ================================================================
                PART 3 & 4: WRIST GIMBAL, GLOVE DETAIL & 3-PHALANX SLICED DIGITS
               ================================================================ */}
            <group
              position={rigTransforms.wristRel}
              ref={(el) => registerJointRef('wristRotate', el)}
              name="WS001-WRIST-ROTATE-PIVOT"
            >
              <group
                ref={(el) => registerJointRef('wristFlex', el)}
                name="WS001-WRIST-FLEX-PIVOT"
              >
                <group
                  ref={(el) => {
                    explodeGroups.current.hand = el;
                    calloutAnchors.current['WS001-HAND-PALM'] = el;
                  }}
                  name="WS001-HAND-PALM-GROUP"
                >
                  <group position={rigTransforms.wristNeg}>
                    {tacticalFill && (
                      <>
                        <GlbMeshPart
                          componentId="WS001-WRIST-CUFF"
                          geometry={tacticalFill.wristCuff}
                          edgeGeometry={tacticalFill.wristCuffEdges}
                          isWristStrap
                          materials={materials}
                        />
                        <GlbMeshPart
                          componentId="WS001-HAND-PALM"
                          geometry={tacticalFill.innerGlove}
                          edgeGeometry={tacticalFill.innerGloveEdges}
                          isTacticalGlove
                          materials={materials}
                        />
                      </>
                    )}
                    {assembly.gloveDetail && showGloveInMode && (
                      <GlbMeshPart
                        componentId="WS001-HAND-PALM"
                        geometry={assembly.gloveDetail.geometry}
                        edgeGeometry={assembly.gloveDetail.edgeGeometry}
                        isTacticalGlove
                        materials={materials}
                      />
                    )}
                  </group>

                  {/* Internal Wrist Gimbal & Metacarpal Endoskeleton */}
                  <InternalPart
                    componentId="WS001-WRIST-CUFF"
                    geometry={internalRob.wristRob.housing}
                    material={materials.internalMetal}
                    wireEdgeMaterial={materials.edgeInternalSteel}
                  />
                  <InternalPart
                    componentId="WS001-WRIST-CUFF"
                    geometry={internalRob.wristRob.coils}
                    material={materials.internalCopper}
                    wireEdgeMaterial={materials.edgeInternalCopper}
                  />
                  <InternalPart
                    componentId="WS001-WRIST-CUFF"
                    geometry={internalRob.wristRob.sensors}
                    material={materials.internalAccent}
                    wireEdgeMaterial={materials.edgeInternalCyan}
                  />

                  <group
                    quaternion={rigTransforms.handFit.quaternion}
                    scale={rigTransforms.handFit.scale}
                  >
                    <InternalPart
                      componentId="WS001-HAND-PALM"
                      geometry={internalRob.palmRob.frame}
                      material={materials.internalDarkFrame}
                      wireEdgeMaterial={materials.edgeInternalSteel}
                    />
                    <InternalPart
                      componentId="WS001-HAND-PALM"
                      geometry={internalRob.palmRob.pistons}
                      material={materials.internalChrome}
                      wireEdgeMaterial={materials.edgeInternalCyan}
                    />
                    <InternalPart
                      componentId="WS001-HAND-PALM"
                      geometry={internalRob.palmRob.coils}
                      material={materials.internalCopper}
                      wireEdgeMaterial={materials.edgeInternalCopper}
                    />
                    <InternalPart
                      componentId="WS001-HAND-PALM"
                      geometry={internalRob.palmRob.sensors}
                      material={materials.internalAccent}
                      wireEdgeMaterial={materials.edgeInternalCyan}
                    />
                  </group>

                  {digitBindings.map(({ digit, componentId, joints, callout }) => (
                    <GlbDigitChainView
                      key={digit}
                      componentId={componentId}
                      chain={assembly.digits[digit]}
                      parentPivot={assembly.wristPivot}
                      jointIds={joints}
                      showGloveInMode={showGloveInMode}
                      materials={materials}
                      registerJointRef={registerJointRef}
                      calloutAnchorRef={
                        callout
                          ? (el) => {
                              calloutAnchors.current[callout] = el;
                            }
                          : undefined
                      }
                    />
                  ))}
                </group>
              </group>
            </group>
          </group>
        </group>
      </group>
    </group>
  );
}
