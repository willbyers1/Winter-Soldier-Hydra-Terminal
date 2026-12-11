import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  deformDigitChainPalmSpaceFK,
  parseGlbArmFromBuffer,
} from '../three/glbArmLoader';
import {
  createDigitPhalanxRobotics,
  createElbowRobotics,
  createForearmRobotics,
  createPalmRobotics,
  createShoulderRobotics,
  createUpperArmRobotics,
  createWristRobotics,
} from '../three/internalRobotics';
import {
  createArmMaterials,
  getShellMaterialForMode,
  syncGlbMaterialSpecs,
  updateStarDecalUniforms,
} from '../three/materials';
import { createTacticalGloveAndCuff } from '../three/tacticalGloveBuilder';

function assertValidGeometry(geo: {
  attributes: {
    position?: { array: ArrayLike<number>; count: number };
    normal?: { array: ArrayLike<number>; count: number };
  };
  computeBoundingBox: () => void;
  boundingBox: { isEmpty: () => boolean } | null;
  dispose?: () => void;
}) {
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  expect(pos).toBeDefined();
  expect(norm).toBeDefined();
  expect(pos!.count).toBeGreaterThan(0);
  let nonFinitePos = 0;
  for (let i = 0; i < pos!.array.length; i++) {
    if (!Number.isFinite(pos!.array[i])) nonFinitePos++;
  }
  expect(nonFinitePos).toBe(0);

  let nonFiniteNorm = 0;
  for (let i = 0; i < norm!.array.length; i++) {
    if (!Number.isFinite(norm!.array[i])) nonFiniteNorm++;
  }
  expect(nonFiniteNorm).toBe(0);

  geo.computeBoundingBox();
  expect(geo.boundingBox).not.toBeNull();
  expect(geo.boundingBox!.isEmpty()).toBe(false);
}

describe('WS-001 GLB Asset Loader, Creased Normals, Palm-Space Smooth FK & Brushed Titanium PBR', () => {
  it('loads public/models/winter-soldier-arm.glb, computes 38° creased normals + seam cavity, and deforms continuous fingers via Palm-Space Smooth FK', async () => {
    const glbPath = path.resolve(process.cwd(), 'public/models/winter-soldier-arm.glb');
    const fileBuf = fs.readFileSync(glbPath);
    const bytes = new Uint8Array(fileBuf.length);
    bytes.set(fileBuf);
    const arrayBuffer = bytes.buffer;

    const assembly = await parseGlbArmFromBuffer(arrayBuffer);

    expect(assembly.upperArm.name).toBe('UpperArm');
    expect(assembly.lowerArm.name).toBe('LowerArm');
    expect(assembly.gloveDetail?.name).toBe('GloveDetail');
    expect(assembly.starDecal.name).toBe('HydraStarDecal');

    assertValidGeometry(assembly.upperArm.geometry);
    assertValidGeometry(assembly.lowerArm.geometry);
    assertValidGeometry(assembly.gloveDetail!.geometry);
    assertValidGeometry(assembly.starDecal.geometry);

    // Verify per-vertex aSeamCavity attribute is preserved after toCreasedNormals(38°)
    expect(assembly.upperArm.geometry.getAttribute('aSeamCavity')).toBeDefined();
    expect(assembly.lowerArm.geometry.getAttribute('aSeamCavity')).toBeDefined();

    // Normalized to meters (~0.65 - 0.95m horizontal arm span)
    expect(assembly.unionSize.x).toBeGreaterThan(0.5);
    expect(assembly.unionSize.x).toBeLessThan(1.2);
    expect(assembly.shoulderPivot.x).toBeGreaterThan(assembly.elbowPivot.x);
    expect(assembly.elbowPivot.x).toBeGreaterThan(assembly.wristPivot.x);
    expect(assembly.wristPivot.x).toBeGreaterThan(assembly.handCenter.x);

    // Verify orthogonal Palm-Space & per-finger local hinge axes
    expect(assembly.palmFkFrame.distalAxis.length()).toBeCloseTo(1, 3);
    expect(assembly.palmFkFrame.palmarAxis.length()).toBeCloseTo(1, 3);
    expect(assembly.palmFkFrame.hingeAxis.length()).toBeCloseTo(1, 3);
    expect(
      Math.abs(assembly.palmFkFrame.distalAxis.dot(assembly.palmFkFrame.hingeAxis)),
    ).toBeLessThan(1e-3);

    // Verify spatial ordering from radial (+Y) to ulnar (-Y): Thumb > Index > Middle > Ring > Little
    expect(assembly.digits.thumb.rootPoint.y).toBeGreaterThan(assembly.digits.index.rootPoint.y);
    expect(assembly.digits.index.rootPoint.y).toBeGreaterThan(assembly.digits.middle.rootPoint.y);
    expect(assembly.digits.middle.rootPoint.y).toBeGreaterThan(assembly.digits.ring.rootPoint.y);
    expect(assembly.digits.ring.rootPoint.y).toBeGreaterThan(assembly.digits.little.rootPoint.y);

    // Verify all 5 digits have contoured inner-glove sleeves tucked inside silver armor bounds
    // and deform cleanly across all 5 poses (RELAX, OPEN, FIST, POINT, THUMBS UP)
    const mcpFist = THREE.MathUtils.degToRad(75);
    const pipFist = THREE.MathUtils.degToRad(82);
    const dipFist = THREE.MathUtils.degToRad(55);

    for (const key of ['thumb', 'index', 'middle', 'ring', 'little'] as const) {
      const chain = assembly.digits[key];
      expect(chain.allSegments.length).toBe(3);
      expect(chain.digitDistalAxis.length()).toBeCloseTo(1, 3);
      expect(chain.hingeAxis.length()).toBeCloseTo(1, 3);
      expect(Math.abs(chain.digitDistalAxis.dot(chain.hingeAxis))).toBeLessThan(1e-3);

      assertValidGeometry(chain.continuousArmor.geometry);
      assertValidGeometry(chain.continuousGlove.geometry);
      expect(chain.continuousArmor.geometry.getAttribute('aSeamCavity')).toBeDefined();

      // Verify inner glove sleeve does not protrude past the proximal base or dorsal top of the silver armor
      const armorBox = chain.continuousArmor.geometry.boundingBox!;
      const gloveBox = chain.continuousGlove.geometry.boundingBox!;
      expect(gloveBox.max.x).toBeLessThanOrEqual(armorBox.max.x + 0.001);
      expect(gloveBox.max.z).toBeLessThanOrEqual(armorBox.max.z);

      // 1. FIST pose (75° / 82° / 55° for fingers, folded opposition for thumb)
      deformDigitChainPalmSpaceFK(
        chain,
        assembly.palmFkFrame,
        key === 'thumb' ? THREE.MathUtils.degToRad(62) : mcpFist,
        key === 'thumb' ? THREE.MathUtils.degToRad(48) : pipFist,
        key === 'thumb' ? THREE.MathUtils.degToRad(52) : dipFist,
      );
      assertValidGeometry(chain.continuousArmor.geometry);
      assertValidGeometry(chain.continuousGlove.geometry);

      // 2. OPEN pose (-12° / -16° / -10° gentle uncurl)
      deformDigitChainPalmSpaceFK(
        chain,
        assembly.palmFkFrame,
        THREE.MathUtils.degToRad(-12),
        THREE.MathUtils.degToRad(-16),
        THREE.MathUtils.degToRad(-10),
      );
      assertValidGeometry(chain.continuousArmor.geometry);

      // 3. THUMBS UP pose on thumb (-66° CMC abduction along +Y, -18° distal uncurl)
      if (key === 'thumb') {
        deformDigitChainPalmSpaceFK(
          chain,
          assembly.palmFkFrame,
          THREE.MathUtils.degToRad(-66),
          THREE.MathUtils.degToRad(-12),
          THREE.MathUtils.degToRad(-18),
        );
        chain.continuousArmor.geometry.computeBoundingBox();
        // Thumb tip in THUMBS UP should stand high along +Y above rest pose
        expect(chain.continuousArmor.geometry.boundingBox!.max.y).toBeGreaterThan(0.135);
      }

      // 4. Return to RELAX native rest pose (0°, 0°, 0°)
      deformDigitChainPalmSpaceFK(chain, assembly.palmFkFrame, 0, 0, 0);
      assertValidGeometry(chain.continuousArmor.geometry);
    }

    // Outer deltoid Red Star decal anchor faces +Z camera side
    expect(assembly.starAnchor.normal.z).toBeGreaterThan(0.8);
    expect(assembly.starAnchor.center.x).toBeGreaterThan(assembly.elbowPivot.x);
    expect(assembly.starAnchor.radius).toBeGreaterThanOrEqual(0.044);

    // Shoulder bulkhead cap, wrist cuff, and contoured palm + muscular thenar pad
    const tacticalFill = createTacticalGloveAndCuff(assembly);
    assertValidGeometry(tacticalFill.shoulderBulkhead);
    assertValidGeometry(tacticalFill.wristCuff);
    assertValidGeometry(tacticalFill.innerGlove);
    expect(tacticalFill.wristCuff.boundingBox!.max.x).toBeGreaterThan(
      assembly.lowerArm.boundingBox.min.x,
    );

    const mats = createArmMaterials();
    syncGlbMaterialSpecs(mats, assembly.metalMaterialSpec, assembly.gloveMaterialSpec);

    // 1. High-contrast Brushed Titanium MeshPhysicalMaterial calibration:
    // color: 0xc4ccd4, metalness: 0.90, roughness: 0.22, clearcoat: 0.30, clearcoatRoughness: 0.25, envMapIntensity: 1.4
    expect(mats.brushedSilver).toBeInstanceOf(THREE.MeshPhysicalMaterial);
    expect(mats.brushedSilver.color.getHex()).toBe(0xc4ccd4);
    expect(mats.brushedSilver.metalness).toBeCloseTo(0.9, 2);
    expect(mats.brushedSilver.roughness).toBeCloseTo(0.22, 2);
    expect(mats.brushedSilver.clearcoat).toBeCloseTo(0.3, 2);
    expect(mats.brushedSilver.clearcoatRoughness).toBeCloseTo(0.25, 2);
    expect(mats.brushedSilver.envMapIntensity).toBeCloseTo(1.4, 2);
    expect(mats.brushedSilver.side).toBe(THREE.DoubleSide);

    // Tactical glove & thenar pad material (0x14171c, roughness: 0.85)
    expect(mats.tacticalGloveLeather.color.getHex()).toBe(0x14171c);
    expect(mats.tacticalGloveLeather.roughness).toBeCloseTo(0.85, 2);

    // Subtle low-intensity 0x0a2536 selection emissive without white washout
    expect(mats.selectedTitanium.color.getHex()).toBe(0xc4ccd4);
    expect(mats.selectedTitanium.emissive.getHex()).toBe(0x0a2536);

    // 3. Recessed dark gunmetal shoulder socket bulkhead material
    expect(mats.shoulderBulkhead.color.getHex()).toBe(0x1e2229);
    expect(mats.shoulderBulkhead.metalness).toBeCloseTo(0.5, 2);
    expect(mats.shoulderBulkhead.roughness).toBeCloseTo(0.55, 2);

    // 4. Deep crimson HYDRA star material with polygonOffset
    expect(mats.redStar.color.getHex()).toBe(0x9e1118);
    expect(mats.redStar.metalness).toBeCloseTo(0.25, 2);
    expect(mats.redStar.roughness).toBeCloseTo(0.48, 2);
    expect(mats.redStar.polygonOffset).toBe(true);

    updateStarDecalUniforms(mats, assembly.starAnchor);
    for (const mode of ['exterior', 'realistic', 'xray', 'internal', 'wireframe'] as const) {
      const upperResolved = getShellMaterialForMode(mats, mode, {
        isSelected: false,
        isDimmed: false,
        isFault: false,
        hasStarDecal: true,
      });
      const starResolved = getShellMaterialForMode(mats, mode, {
        isSelected: false,
        isDimmed: false,
        isFault: false,
        isStar: true,
      });
      const bulkheadResolved = getShellMaterialForMode(mats, mode, {
        isSelected: false,
        isDimmed: false,
        isFault: false,
        isShoulderBulkhead: true,
      });
      expect(upperResolved.material).toBeDefined();
      expect(starResolved.material).toBeDefined();
      expect(bulkheadResolved.material).toBeDefined();
      if (mode === 'wireframe') {
        expect(upperResolved.showMesh).toBe(false);
        expect(upperResolved.showEdges).toBe(true);
      } else {
        expect(upperResolved.showMesh).toBe(true);
      }
    }

    tacticalFill.dispose();
    mats.dispose();
    assembly.dispose();
  }, 25000);

  it('builds fitted internal robotic endoskeleton assemblies with finite vertices and normals', () => {
    const groups = [
      createShoulderRobotics(),
      createUpperArmRobotics(),
      createElbowRobotics(),
      createForearmRobotics(),
      createWristRobotics(),
      createPalmRobotics(),
      createDigitPhalanxRobotics(0.048, 0.0098, false),
      createDigitPhalanxRobotics(0.024, 0.0072, true),
    ];
    for (const grp of groups) {
      for (const geo of Object.values(grp)) {
        assertValidGeometry(geo);
        geo.dispose();
      }
    }
  });
});
