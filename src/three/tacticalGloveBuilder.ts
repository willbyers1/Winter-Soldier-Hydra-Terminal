import * as THREE from 'three';
import type { GlbArmAssembly } from './glbArmLoader';

export interface TacticalGloveFillGeometries {
  shoulderBulkhead: THREE.BufferGeometry;
  shoulderBulkheadEdges: THREE.BufferGeometry;
  wristCuff: THREE.BufferGeometry;
  wristCuffEdges: THREE.BufferGeometry;
  innerGlove: THREE.BufferGeometry;
  innerGloveEdges: THREE.BufferGeometry;
  dispose: () => void;
}

function mergeBufferGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }

  const posOut = new Float32Array(totalVerts * 3);
  const normOut = new Float32Array(totalVerts * 3);
  let offset = 0;

  for (const g of nonIndexed) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const pos = g.attributes.position as THREE.BufferAttribute;
    const norm = g.attributes.normal as THREE.BufferAttribute;
    posOut.set(pos.array as Float32Array, offset);
    normOut.set(norm.array as Float32Array, offset);
    offset += pos.count * 3;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posOut, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normOut, 3));
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

function createLoftedTube(
  rings: Array<{
    pos: THREE.Vector3;
    dir: THREE.Vector3;
    ry: number;
    rz: number;
    palmarFlat?: number;
  }>,
  radialSegments = 28,
  capEnds = true,
): THREE.BufferGeometry {
  const ringCount = rings.length;
  const vertsPerRing = radialSegments + 1;
  const positions: number[] = [];
  const indices: number[] = [];

  const upHint = new THREE.Vector3(0, 0, 1);

  for (let r = 0; r < ringCount; r++) {
    const ring = rings[r];
    const tangent = ring.dir.clone().normalize();
    const binormalY = new THREE.Vector3().crossVectors(upHint, tangent);
    if (binormalY.lengthSq() < 1e-6) binormalY.set(0, 1, 0);
    binormalY.normalize();
    const normalZ = new THREE.Vector3().crossVectors(tangent, binormalY).normalize();

    const flat = ring.palmarFlat ?? 0;

    for (let s = 0; s <= radialSegments; s++) {
      const theta = (s / radialSegments) * Math.PI * 2;
      const cy = Math.cos(theta);
      const sz = Math.sin(theta);

      let yLocal = cy * ring.ry;
      let zLocal = sz * ring.rz;

      if (flat > 0 && sz < 0) {
        const palmWeight = Math.pow(-sz, 1.5);
        zLocal *= 1 - flat * 0.28 * palmWeight;
        yLocal *= 1 + flat * 0.04 * (1 - palmWeight);
      }

      const px = ring.pos.x + binormalY.x * yLocal + normalZ.x * zLocal;
      const py = ring.pos.y + binormalY.y * yLocal + normalZ.y * zLocal;
      const pz = ring.pos.z + binormalY.z * yLocal + normalZ.z * zLocal;

      positions.push(px, py, pz);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    const rowA = r * vertsPerRing;
    const rowB = (r + 1) * vertsPerRing;
    for (let s = 0; s < radialSegments; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capEnds && ringCount >= 2) {
    const startCenterIdx = positions.length / 3;
    positions.push(rings[0].pos.x, rings[0].pos.y, rings[0].pos.z);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(startCenterIdx, s, s + 1);
    }

    const lastRingStart = (ringCount - 1) * vertsPerRing;
    const endCenterIdx = positions.length / 3;
    const lastPos = rings[ringCount - 1].pos;
    positions.push(lastPos.x, lastPos.y, lastPos.z);
    for (let s = 0; s < radialSegments; s++) {
      indices.push(endCenterIdx, lastRingStart + s + 1, lastRingStart + s);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Generates a recessed dark gunmetal cybernetic shoulder socket bulkhead cap
 * with concentric mechanical rings, radial structural ribs, and neural connector ports
 * that cleanly seals the open proximal cavity of UpperArm.
 */
function buildShoulderBulkheadCap(assembly: GlbArmAssembly): THREE.BufferGeometry {
  const upperBox = assembly.upperArm.boundingBox;
  const xSpan = upperBox.max.x - upperBox.min.x;

  // Center of the proximal deltoid/bicep cavity
  const coreY = -0.015;
  const coreZ = 0.004;
  const plugStartX = upperBox.min.x + xSpan * 0.52;
  const plugEndX = upperBox.min.x + xSpan * 0.78;

  const parts: THREE.BufferGeometry[] = [];

  // 1. Deep Internal Cylindrical Core Plug sealing the bicep tube interior
  const plugRings: Array<{
    pos: THREE.Vector3;
    dir: THREE.Vector3;
    ry: number;
    rz: number;
  }> = [];
  const plugSteps = 10;
  for (let i = 0; i <= plugSteps; i++) {
    const t = i / plugSteps;
    const x = THREE.MathUtils.lerp(plugStartX, plugEndX, t);
    // Keep radius strictly inside UpperArm inner wall (minR ~ 0.072m)
    const taper = t > 0.75 ? 1 - (t - 0.75) * 0.48 : 1.0;
    const ry = 0.068 * taper;
    const rz = 0.064 * taper;
    plugRings.push({
      pos: new THREE.Vector3(x, coreY, coreZ + t * 0.008),
      dir: new THREE.Vector3(1, 0, 0),
      ry,
      rz,
    });
  }
  parts.push(createLoftedTube(plugRings, 32, true));

  // 2. Angled Proximal Cybernetic Bulkhead Assembly facing the oblique shoulder socket opening
  const bulkheadCenter = new THREE.Vector3(
    upperBox.min.x + xSpan * 0.74,
    coreY,
    -0.006,
  );
  // Normal pointing out of the angled medial/proximal shoulder opening (+X and -Z)
  const socketNormal = new THREE.Vector3(0.78, 0.0, -0.625).normalize();
  const upAxis = new THREE.Vector3(0, 1, 0);
  const alignQuat = new THREE.Quaternion().setFromUnitVectors(upAxis, socketNormal);
  const torusQuat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    socketNormal,
  );

  const transformPart = (
    geo: THREE.BufferGeometry,
    localOffset: THREE.Vector3,
    quat: THREE.Quaternion,
  ) => {
    const m = new THREE.Matrix4().compose(
      bulkheadCenter.clone().add(localOffset),
      quat,
      new THREE.Vector3(1, 1, 1),
    );
    geo.applyMatrix4(m);
    parts.push(geo);
  };

  // Recessed main bulkhead disk
  const mainDisk = new THREE.CylinderGeometry(0.068, 0.071, 0.018, 36);
  transformPart(mainDisk, new THREE.Vector3(0, 0, 0), alignQuat);

  // Inner stepped recessed well plate
  const wellDisk = new THREE.CylinderGeometry(0.052, 0.055, 0.022, 32);
  transformPart(
    wellDisk,
    socketNormal.clone().multiplyScalar(0.003),
    alignQuat,
  );

  // 3 Concentric Mechanical Locking Rings
  const ringRadii = [
    { r: 0.063, tube: 0.0055, lift: 0.008 },
    { r: 0.046, tube: 0.0045, lift: 0.012 },
    { r: 0.028, tube: 0.004, lift: 0.015 },
  ];
  for (const spec of ringRadii) {
    const ringGeo = new THREE.TorusGeometry(spec.r, spec.tube, 16, 36);
    transformPart(
      ringGeo,
      socketNormal.clone().multiplyScalar(spec.lift),
      torusQuat,
    );
  }

  // Central Cybernetic Neural Socket Hub
  const centerHub = new THREE.CylinderGeometry(0.018, 0.021, 0.028, 24);
  transformPart(
    centerHub,
    socketNormal.clone().multiplyScalar(0.01),
    alignQuat,
  );

  // 6 Radial Structural Spokes & 6 Neural Connector Ports around the hub
  const tangentA = new THREE.Vector3(0, 1, 0);
  const tangentB = new THREE.Vector3().crossVectors(socketNormal, tangentA).normalize();

  for (let k = 0; k < 6; k++) {
    const angle = (k * Math.PI) / 3;
    const radialDir = tangentA
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(tangentB, Math.sin(angle))
      .normalize();

    // Neural connector port cylinder
    const portPos = radialDir
      .clone()
      .multiplyScalar(0.037)
      .addScaledVector(socketNormal, 0.014);
    const portGeo = new THREE.CylinderGeometry(0.0058, 0.0068, 0.016, 16);
    transformPart(portGeo, portPos, alignQuat);

    // Inner pin inside port
    const pinPos = radialDir
      .clone()
      .multiplyScalar(0.037)
      .addScaledVector(socketNormal, 0.019);
    const pinGeo = new THREE.CylinderGeometry(0.0026, 0.0026, 0.012, 12);
    transformPart(pinGeo, pinPos, alignQuat);

    // Radial structural rib
    const spokeAngle = angle + Math.PI / 6;
    const spokeDir = tangentA
      .clone()
      .multiplyScalar(Math.cos(spokeAngle))
      .addScaledVector(tangentB, Math.sin(spokeAngle))
      .normalize();
    const spokePos = spokeDir
      .clone()
      .multiplyScalar(0.042)
      .addScaledVector(socketNormal, 0.011);
    const spokeGeo = new THREE.BoxGeometry(0.032, 0.006, 0.006);
    const spokeQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(1, 0, 0),
      spokeDir,
    );
    transformPart(spokeGeo, spokePos, spokeQuat);
  }

  return mergeBufferGeometries(parts);
}

function measureLowerArmWristRing(assembly: GlbArmAssembly): {
  mouthX: number;
  centerY: number;
  centerZ: number;
  radiusY: number;
  radiusZ: number;
} {
  const geo = assembly.lowerArm.geometry;
  const pos = geo.attributes.position;
  const minX = assembly.lowerArm.boundingBox.min.x;
  const thresholdX = minX + 0.024;

  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let sumY = 0;
  let sumZ = 0;
  let count = 0;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    if (x <= thresholdX) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      sumY += y;
      sumZ += z;
      count++;
    }
  }

  if (count < 8) {
    return {
      mouthX: minX,
      centerY: assembly.wristPivot.y,
      centerZ: assembly.wristPivot.z,
      radiusY: 0.032,
      radiusZ: 0.024,
    };
  }

  return {
    mouthX: minX,
    centerY: sumY / count,
    centerZ: sumZ / count,
    radiusY: THREE.MathUtils.clamp((maxY - minY) * 0.46, 0.026, 0.044),
    radiusZ: THREE.MathUtils.clamp((maxZ - minZ) * 0.45, 0.019, 0.034),
  };
}

/**
 * Generates:
 * 1. The cybernetic shoulder socket bulkhead cap sealing UpperArm's open proximal cavity.
 * 2. The matte dark tactical wrist cuff and metacarpal palm body that bridges LowerArm's
 *    wrist mouth under GloveDetail and terminates cleanly at each finger's MCP knuckle pivot
 *    (so zero static glove geometry ever sticks out when the fingers curl into a fist).
 */
export function createTacticalGloveAndCuff(
  assembly: GlbArmAssembly,
): TacticalGloveFillGeometries {
  const shoulderBulkhead = buildShoulderBulkheadCap(assembly);
  const shoulderBulkheadEdges = new THREE.EdgesGeometry(shoulderBulkhead, 28);

  const wristRing = measureLowerArmWristRing(assembly);
  const gloveBox = assembly.gloveDetail?.boundingBox;

  const indexProx = assembly.digits.index.proximal;
  const middleProx = assembly.digits.middle.proximal;
  const ringProx = assembly.digits.ring.proximal;
  const littleProx = assembly.digits.little.proximal;
  const thumbProx = assembly.digits.thumb.proximal;

  const palmCenterY = gloveBox
    ? (gloveBox.min.y + gloveBox.max.y) * 0.5
    : wristRing.centerY;
  const palmCenterZ = gloveBox
    ? gloveBox.min.z + (gloveBox.max.z - gloveBox.min.z) * 0.42
    : wristRing.centerZ;

  // Terminate the main palm body slightly proximal (+X) to the MCP knuckle pivots so it never
  // pokes past the hinge when fingers curl into a closed fist
  const fourFingerPivotXs = [indexProx, middleProx, ringProx, littleProx]
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .map((p) => p.pivot.x);

  const mcpArchX =
    fourFingerPivotXs.length > 0
      ? Math.max(...fourFingerPivotXs) + 0.008
      : gloveBox
        ? gloveBox.min.x - 0.022
        : wristRing.mouthX - 0.135;

  const palmMaxY = Math.max(
    gloveBox ? gloveBox.max.y : palmCenterY + 0.042,
    indexProx ? indexProx.boundingBox.max.y : palmCenterY + 0.042,
  );
  const palmMinY = Math.min(
    gloveBox ? gloveBox.min.y : palmCenterY - 0.042,
    littleProx ? littleProx.boundingBox.min.y : palmCenterY - 0.042,
  );
  const knuckleHalfY = THREE.MathUtils.clamp((palmMaxY - palmMinY) * 0.5, 0.036, 0.054);
  const knuckleMidY = (palmMaxY + palmMinY) * 0.5;

  const knuckleHalfZ = gloveBox
    ? THREE.MathUtils.clamp((gloveBox.max.z - gloveBox.min.z) * 0.42, 0.014, 0.023)
    : 0.0175;

  // ---------------------------------------------------------------------------
  // 1. Tactical Wrist Cuff (tucked 16mm inside LowerArm mouth -> carpal palm base)
  // ---------------------------------------------------------------------------
  const cuffStartX = wristRing.mouthX + 0.016;
  const cuffEndX = wristRing.mouthX - 0.036;
  const cuffRings: Array<{
    pos: THREE.Vector3;
    dir: THREE.Vector3;
    ry: number;
    rz: number;
    palmarFlat?: number;
  }> = [];

  const cuffSteps = 14;
  for (let i = 0; i <= cuffSteps; i++) {
    const t = i / cuffSteps;
    const x = THREE.MathUtils.lerp(cuffStartX, cuffEndX, t);
    const y = THREE.MathUtils.lerp(wristRing.centerY, palmCenterY, t * 0.45);
    const z = THREE.MathUtils.lerp(wristRing.centerZ, palmCenterZ, t * 0.45);

    const ribA = Math.exp(-Math.pow((t - 0.36) / 0.085, 2)) * 0.0024;
    const ribB = Math.exp(-Math.pow((t - 0.68) / 0.085, 2)) * 0.0024;
    const endTaper =
      t < 0.08 ? 0.92 + (t / 0.08) * 0.08 : t > 0.92 ? 0.94 + ((1 - t) / 0.08) * 0.06 : 1;

    const ry =
      (THREE.MathUtils.lerp(wristRing.radiusY * 0.96, wristRing.radiusY * 1.03, t) +
        ribA +
        ribB) *
      endTaper;
    const rz =
      (THREE.MathUtils.lerp(wristRing.radiusZ * 0.96, wristRing.radiusZ * 0.98, t) +
        ribA +
        ribB) *
      endTaper;

    cuffRings.push({
      pos: new THREE.Vector3(x, y, z),
      dir: new THREE.Vector3(-1, 0, 0),
      ry,
      rz,
      palmarFlat: 0.18,
    });
  }

  const wristCuff = createLoftedTube(cuffRings, 32, true);
  const wristCuffEdges = new THREE.EdgesGeometry(wristCuff, 28);

  // ---------------------------------------------------------------------------
  // 2. Anatomical Metacarpal Palm Body with Oblique MCP Knuckle Arch
  // ---------------------------------------------------------------------------
  const partsToMerge: THREE.BufferGeometry[] = [];

  const palmStartX = cuffEndX + 0.012;
  const fourFingerBases = [indexProx, middleProx, ringProx, littleProx].filter(
    (p): p is NonNullable<typeof p> => Boolean(p),
  );

  // Measure radial (Index) and ulnar (Pinky) MCP base X positions so the distal palm
  // follows the natural oblique knuckle arch without protruding past the palmar hinges
  const radialKnuckleX = indexProx
    ? indexProx.boundingBox.max.x + 0.002
    : mcpArchX - 0.006;
  const ulnarKnuckleX = littleProx
    ? littleProx.boundingBox.max.x + 0.003
    : mcpArchX + 0.012;
  const midKnuckleX = (radialKnuckleX + ulnarKnuckleX) * 0.5;

  const fourFingerZs = fourFingerBases.map((p) => p.pivot.z);
  const knuckleMidZ =
    fourFingerZs.length > 0
      ? fourFingerZs.reduce((a, b) => a + b, 0) / fourFingerZs.length + 0.003
      : palmCenterZ;

  // Build contoured metacarpal palm body with oblique distal arch and palmar hollow
  const palmRingCount = 18;
  const palmSegs = 36;
  const palmVertsPerRing = palmSegs + 1;
  const palmPositions: number[] = [];
  const palmIndices: number[] = [];

  for (let r = 0; r <= palmRingCount; r++) {
    const t = r / palmRingCount;
    const smoothT = t * t * (3 - 2 * t);

    const baseMidX = THREE.MathUtils.lerp(palmStartX, midKnuckleX, t);
    const cy = THREE.MathUtils.lerp(wristRing.centerY, knuckleMidY, smoothT);
    const cz = THREE.MathUtils.lerp(wristRing.centerZ, knuckleMidZ, smoothT);

    const tipBevel =
      t > 0.88 ? Math.sqrt(Math.max(0.28, 1 - Math.pow((t - 0.88) / 0.13, 2))) : 1;
    const startTuck = t < 0.06 ? 0.88 + (t / 0.06) * 0.12 : 1;

    const ry =
      THREE.MathUtils.lerp(wristRing.radiusY * 0.94, knuckleHalfY * 0.96, smoothT) *
      tipBevel *
      startTuck;
    const rz =
      THREE.MathUtils.lerp(wristRing.radiusZ * 0.9, knuckleHalfZ * 0.94, smoothT) *
      tipBevel *
      startTuck;

    // Oblique X shear across Y so radial (+Y, Index) reaches further distally than ulnar (-Y, Pinky)
    const obliqueSlope = ((radialKnuckleX - ulnarKnuckleX) * 0.5) * smoothT;

    for (let s = 0; s <= palmSegs; s++) {
      const theta = (s / palmSegs) * Math.PI * 2;
      const cosT = Math.cos(theta); // +1 = radial (+Y), -1 = ulnar (-Y)
      const sinT = Math.sin(theta); // +1 = dorsal (+Z), -1 = palmar (-Z)

      let yLocal = cosT * ry;
      let zLocal = sinT * rz;

      // Sculpt natural palmar hollow on the inner (-Z) side and arch under GloveDetail on (+Z)
      if (sinT < 0) {
        const palmWeight = Math.pow(-sinT, 1.4);
        const hollow = (1 - Math.abs(cosT) * 0.65) * smoothT;
        zLocal *= 1 - 0.22 * palmWeight * (0.5 + 0.5 * hollow);
      } else {
        // Transverse knuckle arch curvature on dorsal side tucked cleanly under GloveDetail
        zLocal -= Math.pow(cosT, 2) * 0.0035 * smoothT;
      }

      const xSkew = cosT * obliqueSlope - (1 - Math.pow(cosT, 2)) * 0.005 * smoothT;
      palmPositions.push(baseMidX + xSkew, cy + yLocal, cz + zLocal);
    }
  }

  for (let r = 0; r < palmRingCount; r++) {
    const rowA = r * palmVertsPerRing;
    const rowB = (r + 1) * palmVertsPerRing;
    for (let s = 0; s < palmSegs; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      palmIndices.push(a, c, b);
      palmIndices.push(b, c, d);
    }
  }

  const palmStartCapIdx = palmPositions.length / 3;
  palmPositions.push(palmStartX, wristRing.centerY, wristRing.centerZ);
  for (let s = 0; s < palmSegs; s++) {
    palmIndices.push(palmStartCapIdx, s, s + 1);
  }

  const palmEndRingStart = palmRingCount * palmVertsPerRing;
  const palmEndCapIdx = palmPositions.length / 3;
  palmPositions.push(midKnuckleX, knuckleMidY, knuckleMidZ);
  for (let s = 0; s < palmSegs; s++) {
    palmIndices.push(palmEndCapIdx, palmEndRingStart + s + 1, palmEndRingStart + s);
  }

  const palmGeo = new THREE.BufferGeometry();
  palmGeo.setAttribute('position', new THREE.Float32BufferAttribute(palmPositions, 3));
  palmGeo.setIndex(palmIndices);
  palmGeo.computeVertexNormals();
  partsToMerge.push(palmGeo);

  // ---------------------------------------------------------------------------
  // 3. Wide, Sculpted Muscular Thenar Palm Pad (Replaces Cylindrical Thumb Stalk)
  // ---------------------------------------------------------------------------
  if (thumbProx) {
    const thumbChain = assembly.digits.thumb;
    const thumbBase = thumbChain.rootPoint;
    // Anchor the wide muscular thenar eminence across the radial-palmar metacarpal body
    // and taper smoothly into the proximal base of the Thumb armor plates (Finger_0)
    const thenarOrigin = new THREE.Vector3(
      THREE.MathUtils.lerp(palmStartX, midKnuckleX, 0.34),
      palmCenterY + knuckleHalfY * 0.36,
      palmCenterZ - 0.004,
    );
    const thenarMid = new THREE.Vector3(
      THREE.MathUtils.lerp(thenarOrigin.x, thumbBase.x, 0.55) - 0.006,
      THREE.MathUtils.lerp(thenarOrigin.y, thumbBase.y, 0.56),
      THREE.MathUtils.lerp(thenarOrigin.z, thumbBase.z, 0.52) - 0.003,
    );
    // Terminate right inside the proximal base of Finger_0 so zero black rod protrudes
    const thenarTarget = new THREE.Vector3(
      thumbBase.x - 0.004,
      thumbBase.y - 0.003,
      thumbBase.z - 0.001,
    );

    const thenarCurve = new THREE.QuadraticBezierCurve3(
      thenarOrigin,
      thenarMid,
      thenarTarget,
    );

    const thenarRings = [];
    const thenarSteps = 14;
    for (let s = 0; s <= thenarSteps; s++) {
      const st = s / thenarSteps;
      const pos = thenarCurve.getPoint(st);
      const tan = thenarCurve.getTangent(st).normalize();

      // Wide muscular belly in the palm (st = 0..0.55) that contours down to fit inside Finger_0 base
      const muscleSwell = Math.sin(st * Math.PI) * 0.0055;
      const endDome = st > 0.84 ? Math.cos(((st - 0.84) / 0.16) * (Math.PI * 0.42)) : 1.0;

      // Broad longitudinal width (ry) across the palm so it looks like a muscular thenar pad, not a stick
      const ry =
        (THREE.MathUtils.lerp(0.028, 0.0095, Math.pow(st, 0.85)) + muscleSwell) * endDome;
      const rz =
        (THREE.MathUtils.lerp(0.017, 0.0085, Math.pow(st, 0.85)) + muscleSwell * 0.65) *
        endDome;

      thenarRings.push({
        pos,
        dir: tan,
        ry,
        rz,
        palmarFlat: THREE.MathUtils.lerp(0.12, 0.25, st),
      });
    }
    partsToMerge.push(createLoftedTube(thenarRings, 28, true));
  }

  const innerGlove = mergeBufferGeometries(partsToMerge);
  partsToMerge.forEach((g) => g.dispose());
  const innerGloveEdges = new THREE.EdgesGeometry(innerGlove, 26);

  return {
    shoulderBulkhead,
    shoulderBulkheadEdges,
    wristCuff,
    wristCuffEdges,
    innerGlove,
    innerGloveEdges,
    dispose: () => {
      shoulderBulkhead.dispose();
      shoulderBulkheadEdges.dispose();
      wristCuff.dispose();
      wristCuffEdges.dispose();
      innerGlove.dispose();
      innerGloveEdges.dispose();
    },
  };
}
