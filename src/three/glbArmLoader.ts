import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export type DigitKey = 'thumb' | 'index' | 'middle' | 'ring' | 'little';

export interface GlbPartGeometry {
  name: string;
  geometry: THREE.BufferGeometry;
  edgeGeometry: THREE.BufferGeometry;
  boundingBox: THREE.Box3;
  center: THREE.Vector3;
  size: THREE.Vector3;
  vertexCount: number;
  triangleCount: number;
}

export interface GlbPhalanxSegment {
  name: string;
  geometry: THREE.BufferGeometry;
  edgeGeometry: THREE.BufferGeometry;
  gloveGeometry: THREE.BufferGeometry;
  gloveEdgeGeometry: THREE.BufferGeometry;
  boundingBox: THREE.Box3;
  pivot: THREE.Vector3;
  distalEnd: THREE.Vector3;
  length: number;
  radius: number;
  vertexCount: number;
  triangleCount: number;
}

export interface DeformableMeshBuffer {
  geometry: THREE.BufferGeometry;
  restPositions: Float32Array;
  restNormals: Float32Array;
  vertexT: Float32Array;
  edgeGeometry: THREE.BufferGeometry;
  edgeRestPositions: Float32Array;
  edgeVertexT: Float32Array;
}

export interface GlbDigitChain {
  digit: DigitKey;
  /** Intact continuous silver finger armor geometry deformed in local finger/palm space */
  continuousArmor: DeformableMeshBuffer;
  /** Intact continuous dark tactical glove sleeve contoured inside the silver finger mesh */
  continuousGlove: DeformableMeshBuffer;
  /** Root point (t = 0) at proximal knuckle base */
  rootPoint: THREE.Vector3;
  /** Tip point (t = 1) at distal fingertip */
  tipPoint: THREE.Vector3;
  /** Principal longitudinal axis (rayDir) of this digit from proximal base to tip */
  digitDistalAxis: THREE.Vector3;
  /** Per-finger hinge axis = normalize(cross(rayDir, palmNormal)) */
  hingeAxis: THREE.Vector3;
  /** Per-finger palmar inward normal = normalize(cross(hingeAxis, rayDir)) */
  palmarDir: THREE.Vector3;
  /** Thumb CMC adduction/opposition axis folding thumb down (-Y) & forward (+Z) over curled Index/Middle */
  thumbFoldAxis: THREE.Vector3;
  /** Thumb CMC upward abduction axis aligning thumb straight along +Y world direction in THUMBS UP */
  thumbAbductAxis: THREE.Vector3;
  /** Total longitudinal length L along digitDistalAxis */
  spanLength: number;
  /** 3 anatomical palmar joint pivots at MCP = 5%, PIP = 42%, DIP = 72% of finger length */
  jointStations: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
  /** Last applied FK angles for dirty checking */
  lastAngles: [number, number, number];
  /** Station metadata for internal robotics & callouts */
  proximal: GlbPhalanxSegment | null;
  middle: GlbPhalanxSegment | null;
  distal: GlbPhalanxSegment | null;
  allSegments: GlbPhalanxSegment[];
}

export interface PalmFkFrame {
  distalAxis: THREE.Vector3;
  palmarAxis: THREE.Vector3;
  hingeAxis: THREE.Vector3;
  thumbOppositionAxis: THREE.Vector3;
}

export interface GlbMaterialSpec {
  colorHex: number;
  metalness: number;
  roughness: number;
}

export interface GlbStarAnchor {
  center: THREE.Vector3;
  normal: THREE.Vector3;
  tangentU: THREE.Vector3;
  tangentV: THREE.Vector3;
  radius: number;
}

export interface GlbArmAssembly {
  upperArm: GlbPartGeometry;
  lowerArm: GlbPartGeometry;
  gloveDetail: GlbPartGeometry | null;
  starDecal: GlbPartGeometry;
  digits: Record<DigitKey, GlbDigitChain>;
  palmFkFrame: PalmFkFrame;
  shoulderPivot: THREE.Vector3;
  elbowPivot: THREE.Vector3;
  wristPivot: THREE.Vector3;
  handCenter: THREE.Vector3;
  unionBox: THREE.Box3;
  unionSize: THREE.Vector3;
  starAnchor: GlbStarAnchor;
  metalMaterialSpec: GlbMaterialSpec;
  gloveMaterialSpec: GlbMaterialSpec;
  totalTriangles: number;
  totalVertices: number;
  dispose: () => void;
}

export const GLB_MODEL_URL = '/models/winter-soldier-arm.glb';

/**
 * Computes a per-vertex geometric seam/cavity factor `aSeamCavity` in [0, 1] on an indexed
 * welded mesh by measuring discrete Laplacian concavity and neighbor normal dihedral steps.
 * Panel grooves and plate overlaps receive high values (~0.65 - 1.0) so the PBR shader
 * can darken seams into deep gunmetal (#12161d).
 */
function computeVertexSeamCavity(welded: THREE.BufferGeometry): void {
  const pos = welded.attributes.position as THREE.BufferAttribute;
  const norm = welded.attributes.normal as THREE.BufferAttribute;
  const index = welded.index;
  const vCount = pos.count;

  if (!index || vCount === 0) {
    welded.setAttribute('aSeamCavity', new THREE.BufferAttribute(new Float32Array(vCount), 1));
    return;
  }

  const sumDx = new Float32Array(vCount);
  const sumDy = new Float32Array(vCount);
  const sumDz = new Float32Array(vCount);
  const sumNormalDiff = new Float32Array(vCount);
  const deg = new Uint16Array(vCount);

  const idxArr = index.array;
  const triCount = Math.floor(idxArr.length / 3);

  const addPair = (a: number, b: number) => {
    const dx = pos.getX(b) - pos.getX(a);
    const dy = pos.getY(b) - pos.getY(a);
    const dz = pos.getZ(b) - pos.getZ(a);
    sumDx[a] += dx;
    sumDy[a] += dy;
    sumDz[a] += dz;
    sumDx[b] -= dx;
    sumDy[b] -= dy;
    sumDz[b] -= dz;

    const dotN =
      norm.getX(a) * norm.getX(b) +
      norm.getY(a) * norm.getY(b) +
      norm.getZ(a) * norm.getZ(b);
    const nDiff = Math.sqrt(Math.max(0, 1 - THREE.MathUtils.clamp(dotN, -1, 1)));
    sumNormalDiff[a] += nDiff;
    sumNormalDiff[b] += nDiff;

    if (deg[a] < 65535) deg[a]++;
    if (deg[b] < 65535) deg[b]++;
  };

  for (let t = 0; t < triCount; t++) {
    const i0 = idxArr[t * 3];
    const i1 = idxArr[t * 3 + 1];
    const i2 = idxArr[t * 3 + 2];
    addPair(i0, i1);
    addPair(i1, i2);
    addPair(i2, i0);
  }

  const rawCavity = new Float32Array(vCount);
  for (let i = 0; i < vCount; i++) {
    const d = deg[i];
    if (d === 0) continue;
    const invD = 1 / d;
    const lx = sumDx[i] * invD;
    const ly = sumDy[i] * invD;
    const lz = sumDz[i] * invD;
    // Positive dot(laplacian, normal) means neighbors sit above this vertex -> recessed valley/seam
    const valley = lx * norm.getX(i) + ly * norm.getY(i) + lz * norm.getZ(i);
    const valleyScore = THREE.MathUtils.clamp(valley * 950, 0, 1);
    const creaseScore = THREE.MathUtils.clamp((sumNormalDiff[i] * invD - 0.08) * 2.6, 0, 1);
    rawCavity[i] = Math.min(1, valleyScore * 0.72 + creaseScore * 0.58);
  }

  // 1-pass neighbor smoothing so seam shadow feathers naturally into plate bevels
  const smoothedCavity = new Float32Array(vCount);
  smoothedCavity.set(rawCavity);
  const accum = new Float32Array(vCount);
  for (let t = 0; t < triCount; t++) {
    const i0 = idxArr[t * 3];
    const i1 = idxArr[t * 3 + 1];
    const i2 = idxArr[t * 3 + 2];
    const c0 = rawCavity[i0];
    const c1 = rawCavity[i1];
    const c2 = rawCavity[i2];
    accum[i0] += c1 + c2;
    accum[i1] += c0 + c2;
    accum[i2] += c0 + c1;
  }
  for (let i = 0; i < vCount; i++) {
    const d = deg[i];
    if (d > 0) {
      smoothedCavity[i] = Math.max(rawCavity[i], rawCavity[i] * 0.55 + (accum[i] / d) * 0.45);
    }
  }

  welded.setAttribute('aSeamCavity', new THREE.BufferAttribute(smoothedCavity, 1));
}

/**
 * Welds split triangle vertices within tolerance (1e-4 m = 0.1 mm), computes seam cavity
 * attributes, and applies `toCreasedNormals(welded, degToRad(38))` so curved plate surfaces
 * remain smooth while overlapping armor plate edges stay crisp and mechanical.
 */
export function weldAndCreaseGeometry(
  rawGeo: THREE.BufferGeometry,
  tolerance = 1e-4,
  creaseAngleRad = THREE.MathUtils.degToRad(38),
): THREE.BufferGeometry {
  const working = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo.clone();
  working.deleteAttribute('normal');
  working.deleteAttribute('uv');
  working.deleteAttribute('tangent');

  const welded = mergeVertices(working, tolerance);
  working.dispose();
  welded.computeVertexNormals();
  welded.normalizeNormals();

  computeVertexSeamCavity(welded);

  const creased = toCreasedNormals(welded, creaseAngleRad);
  welded.dispose();
  creased.computeBoundingBox();
  creased.computeBoundingSphere();
  return creased;
}

function nextPowerOfTwo(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

function buildSpatialVertexHash(
  posAttr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  quantScale: number,
): { vertIds: Int32Array; uniqueCount: number } {
  const count = posAttr.count;
  const vertIds = new Int32Array(count);
  const tableSize = nextPowerOfTwo(Math.min(1 << 20, Math.max(1024, count)));
  const mask = tableSize - 1;
  const head = new Int32Array(tableSize);
  head.fill(-1);

  const uqx = new Int32Array(count);
  const uqy = new Int32Array(count);
  const uqz = new Int32Array(count);
  let uniqueCount = 0;

  for (let i = 0; i < count; i++) {
    const qx = Math.round(posAttr.getX(i) * quantScale);
    const qy = Math.round(posAttr.getY(i) * quantScale);
    const qz = Math.round(posAttr.getZ(i) * quantScale);

    let slot = ((qx * 73856093) ^ (qy * 19349663) ^ (qz * 83492791)) & mask;
    let found = -1;

    while (true) {
      const uid = head[slot];
      if (uid === -1) break;
      if (uqx[uid] === qx && uqy[uid] === qy && uqz[uid] === qz) {
        found = uid;
        break;
      }
      slot = (slot + 1) & mask;
    }

    if (found === -1) {
      found = uniqueCount++;
      uqx[found] = qx;
      uqy[found] = qy;
      uqz[found] = qz;
      head[slot] = found;
    }

    vertIds[i] = found;
  }

  return { vertIds, uniqueCount };
}

/**
 * Fast indexed/non-indexed crease edge extractor for CAD wireframe & X-Ray overlays.
 */
export function extractGlbCreaseEdges(
  geo: THREE.BufferGeometry,
  thresholdDeg = 24,
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  if (!pos || pos.count < 3) return new THREE.BufferGeometry();

  const index = geo.index;
  const triCount = index ? Math.floor(index.count / 3) : Math.floor(pos.count / 3);
  if (triCount === 0) return new THREE.BufferGeometry();

  const cosThreshold = Math.cos(THREE.MathUtils.degToRad(thresholdDeg));
  geo.computeBoundingBox();
  const boxSize = new THREE.Vector3();
  geo.boundingBox?.getSize(boxSize);
  const maxDim = Math.max(boxSize.x, boxSize.y, boxSize.z, 0.01);
  const quantScale = maxDim < 2.5 ? 10000 : 10;

  const { vertIds } = buildSpatialVertexHash(pos, quantScale);
  const faceNormals = new Float32Array(triCount * 3);

  const getIdx = (t: number, corner: number) =>
    index ? index.getX(t * 3 + corner) : t * 3 + corner;

  for (let t = 0; t < triCount; t++) {
    const i0 = getIdx(t, 0);
    const i1 = getIdx(t, 1);
    const i2 = getIdx(t, 2);

    const ax = pos.getX(i0);
    const ay = pos.getY(i0);
    const az = pos.getZ(i0);

    const e1x = pos.getX(i1) - ax;
    const e1y = pos.getY(i1) - ay;
    const e1z = pos.getZ(i1) - az;

    const e2x = pos.getX(i2) - ax;
    const e2y = pos.getY(i2) - ay;
    const e2z = pos.getZ(i2) - az;

    const fx = e1y * e2z - e1z * e2y;
    const fy = e1z * e2x - e1x * e2z;
    const fz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(fx, fy, fz);
    if (len > 1e-12) {
      faceNormals[t * 3] = fx / len;
      faceNormals[t * 3 + 1] = fy / len;
      faceNormals[t * 3 + 2] = fz / len;
    }
  }

  const tableSize = nextPowerOfTwo(Math.min(1 << 21, Math.max(1024, triCount * 4)));
  const mask = tableSize - 1;
  const edgeLo = new Int32Array(tableSize);
  const edgeHi = new Int32Array(tableSize);
  const edgeTri = new Int32Array(tableSize);
  const edgePosA = new Int32Array(tableSize);
  const edgePosB = new Int32Array(tableSize);
  edgeLo.fill(-1);
  edgeTri.fill(-1);

  const outPositions: number[] = [];

  for (let t = 0; t < triCount; t++) {
    const pIdx = [getIdx(t, 0), getIdx(t, 1), getIdx(t, 2)];
    const v = [vertIds[pIdx[0]], vertIds[pIdx[1]], vertIds[pIdx[2]]];

    for (let e = 0; e < 3; e++) {
      const ua = v[e];
      const ub = v[(e + 1) % 3];
      if (ua === ub) continue;

      const lo = ua < ub ? ua : ub;
      const hi = ua < ub ? ub : ua;
      let slot = ((lo * 73856093) ^ (hi * 19349663)) & mask;

      while (true) {
        const storedLo = edgeLo[slot];
        if (storedLo === -1) {
          edgeLo[slot] = lo;
          edgeHi[slot] = hi;
          edgeTri[slot] = t;
          edgePosA[slot] = pIdx[e];
          edgePosB[slot] = pIdx[(e + 1) % 3];
          break;
        }
        if (storedLo === lo && edgeHi[slot] === hi) {
          const prevTri = edgeTri[slot];
          if (prevTri >= 0) {
            const dot =
              faceNormals[prevTri * 3] * faceNormals[t * 3] +
              faceNormals[prevTri * 3 + 1] * faceNormals[t * 3 + 1] +
              faceNormals[prevTri * 3 + 2] * faceNormals[t * 3 + 2];

            if (dot < cosThreshold) {
              const ia = pIdx[e];
              const ib = pIdx[(e + 1) % 3];
              outPositions.push(
                pos.getX(ia),
                pos.getY(ia),
                pos.getZ(ia),
                pos.getX(ib),
                pos.getY(ib),
                pos.getZ(ib),
              );
            }
            edgeTri[slot] = -2;
          }
          break;
        }
        slot = (slot + 1) & mask;
      }
    }
  }

  for (let s = 0; s < tableSize; s++) {
    if (edgeTri[s] >= 0) {
      const ia = edgePosA[s];
      const ib = edgePosB[s];
      outPositions.push(
        pos.getX(ia),
        pos.getY(ia),
        pos.getZ(ia),
        pos.getX(ib),
        pos.getY(ib),
        pos.getZ(ib),
      );
    }
  }

  const outGeo = new THREE.BufferGeometry();
  outGeo.setAttribute('position', new THREE.Float32BufferAttribute(outPositions, 3));
  return outGeo;
}

function computeMeanVertices(
  geo: THREE.BufferGeometry,
  predicate: (x: number, y: number, z: number) => boolean,
  fallback: THREE.Vector3,
): THREE.Vector3 {
  const pos = geo.attributes.position;
  if (!pos) return fallback.clone();
  let sx = 0;
  let sy = 0;
  let sz = 0;
  let count = 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (predicate(x, y, z)) {
      sx += x;
      sy += y;
      sz += z;
      count++;
    }
  }
  return count > 0 ? new THREE.Vector3(sx / count, sy / count, sz / count) : fallback.clone();
}

function sampleOuterDeltoidSurfaceZ(
  upperGeo: THREE.BufferGeometry,
  xTarget: number,
  yTarget: number,
  fallbackZ: number,
): { z: number; nx: number; ny: number; nz: number } {
  const pos = upperGeo.attributes.position;
  const norm = upperGeo.attributes.normal;
  const radius = 0.016;
  const r2 = radius * radius;

  let localMaxZ = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z <= 0.02) continue;
    const dx = pos.getX(i) - xTarget;
    const dy = pos.getY(i) - yTarget;
    if (dx * dx + dy * dy <= r2 && z > localMaxZ) {
      localMaxZ = z;
    }
  }

  if (!Number.isFinite(localMaxZ)) {
    return { z: fallbackZ, nx: 0, ny: 0, nz: 1 };
  }

  let wSum = 0;
  let zSum = 0;
  let nxSum = 0;
  let nySum = 0;
  let nzSum = 0;

  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    if (z < localMaxZ - 0.008) continue;
    const dx = pos.getX(i) - xTarget;
    const dy = pos.getY(i) - yTarget;
    const d2 = dx * dx + dy * dy;
    if (d2 <= r2) {
      const w = Math.exp(-d2 / (2 * 0.0065 * 0.0065));
      wSum += w;
      zSum += z * w;
      if (norm) {
        nxSum += norm.getX(i) * w;
        nySum += norm.getY(i) * w;
        nzSum += Math.max(0.35, norm.getZ(i)) * w;
      } else {
        nzSum += w;
      }
    }
  }

  if (wSum <= 1e-8) {
    return { z: localMaxZ, nx: 0, ny: 0, nz: 1 };
  }

  const nLen = Math.hypot(nxSum, nySum, nzSum) || 1;
  return {
    z: zSum / wSum,
    nx: nxSum / nLen,
    ny: nySum / nLen,
    nz: nzSum / nLen,
  };
}

function computeOuterDeltoidAnchor(
  upperGeo: THREE.BufferGeometry,
  upperBox: THREE.Box3,
): GlbStarAnchor {
  const xSpan = upperBox.max.x - upperBox.min.x;
  const centerX = upperBox.min.x + xSpan * 0.745;
  const centerY = -0.008;
  const sampled = sampleOuterDeltoidSurfaceZ(upperGeo, centerX, centerY, upperBox.max.z - 0.004);

  const center = new THREE.Vector3(centerX, centerY, sampled.z);
  const normal = new THREE.Vector3(0.03, 0.0, 1.0).normalize();
  const tangentU = new THREE.Vector3(1, 0, 0);
  const tangentV = new THREE.Vector3(0, 1, 0);

  return {
    center,
    normal,
    tangentU,
    tangentV,
    radius: 0.045,
  };
}

function createConformalStarDecal(
  upperGeo: THREE.BufferGeometry,
  anchor: GlbStarAnchor,
): GlbPartGeometry {
  const outerR = anchor.radius;
  const innerR = outerR * 0.381966;
  const cx = anchor.center.x;
  const cy = anchor.center.y;
  const baseZ = anchor.center.z;

  // Pre-filter upperGeo vertices within the deltoid star patch once (~600 vertices instead of 105,000)
  const posAttr = upperGeo.attributes.position;
  const normAttr = upperGeo.attributes.normal;
  const patchRadius = outerR * 1.45;
  const pvx: number[] = [];
  const pvy: number[] = [];
  const pvz: number[] = [];
  const pvnx: number[] = [];
  const pvny: number[] = [];
  const pvnz: number[] = [];

  for (let i = 0; i < posAttr.count; i++) {
    const z = posAttr.getZ(i);
    if (z <= 0.02) continue;
    const x = posAttr.getX(i);
    const y = posAttr.getY(i);
    if (Math.abs(x - cx) <= patchRadius && Math.abs(y - cy) <= patchRadius) {
      pvx.push(x);
      pvy.push(y);
      pvz.push(z);
      pvnx.push(normAttr ? normAttr.getX(i) : 0);
      pvny.push(normAttr ? normAttr.getY(i) : 0);
      pvnz.push(normAttr ? Math.max(0.35, normAttr.getZ(i)) : 1);
    }
  }
  const patchCount = pvx.length;

  const samplePatchZ = (xTarget: number, yTarget: number) => {
    const radius = 0.016;
    const r2 = radius * radius;
    let localMaxZ = -Infinity;
    for (let i = 0; i < patchCount; i++) {
      const dx = pvx[i] - xTarget;
      const dy = pvy[i] - yTarget;
      if (dx * dx + dy * dy <= r2 && pvz[i] > localMaxZ) {
        localMaxZ = pvz[i];
      }
    }
    if (!Number.isFinite(localMaxZ)) {
      return { z: baseZ, nx: 0, ny: 0, nz: 1 };
    }
    let wSum = 0;
    let zSum = 0;
    let nxSum = 0;
    let nySum = 0;
    let nzSum = 0;
    for (let i = 0; i < patchCount; i++) {
      const z = pvz[i];
      if (z < localMaxZ - 0.008) continue;
      const dx = pvx[i] - xTarget;
      const dy = pvy[i] - yTarget;
      const d2 = dx * dx + dy * dy;
      if (d2 <= r2) {
        const w = Math.exp(-d2 / (2 * 0.0065 * 0.0065));
        wSum += w;
        zSum += z * w;
        nxSum += pvnx[i] * w;
        nySum += pvny[i] * w;
        nzSum += pvnz[i] * w;
      }
    }
    if (wSum <= 1e-8) return { z: localMaxZ, nx: 0, ny: 0, nz: 1 };
    const nLen = Math.hypot(nxSum, nySum, nzSum) || 1;
    return {
      z: zSum / wSum,
      nx: nxSum / nLen,
      ny: nySum / nLen,
      nz: nzSum / nLen,
    };
  };

  const ringPts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < 10; i++) {
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    ringPts.push({
      x: cx + Math.cos(angle) * r,
      y: cy + Math.sin(angle) * r,
    });
  }

  const radialSteps = 6;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  const addConformalVertex = (x: number, y: number, lift: number, bevelNx = 0, bevelNy = 0) => {
    const s = samplePatchZ(x, y);
    positions.push(x, y, s.z + lift);
    const nx = s.nx * 0.4 + bevelNx * 0.6;
    const ny = s.ny * 0.4 + bevelNy * 0.6;
    const nz = Math.max(0.65, s.nz);
    const len = Math.hypot(nx, ny, nz) || 1;
    normals.push(nx / len, ny / len, nz / len);
  };

  addConformalVertex(cx, cy, 0.0014, 0, 0);

  const sectorSubdivs = 3;
  const totalPerimeter = 10 * sectorSubdivs;

  const perimDirs: Array<{ dx: number; dy: number }> = [];
  for (let i = 0; i < 10; i++) {
    const a = ringPts[i];
    const b = ringPts[(i + 1) % 10];
    for (let s = 0; s < sectorSubdivs; s++) {
      const t = s / sectorSubdivs;
      const px = THREE.MathUtils.lerp(a.x, b.x, t);
      const py = THREE.MathUtils.lerp(a.y, b.y, t);
      perimDirs.push({ dx: px - cx, dy: py - cy });
    }
  }

  for (let rStep = 1; rStep <= radialSteps + 1; rStep++) {
    const isSkirt = rStep === radialSteps + 1;
    const frac = isSkirt ? 1.035 : rStep / radialSteps;
    const lift = isSkirt ? 0.0002 : THREE.MathUtils.lerp(0.0014, 0.0009, frac);

    for (let p = 0; p < totalPerimeter; p++) {
      const dir = perimDirs[p];
      const x = cx + dir.dx * frac;
      const y = cy + dir.dy * frac;
      const dLen = Math.hypot(dir.dx, dir.dy) || 1;
      const bNx = isSkirt ? (dir.dx / dLen) * 0.45 : (dir.dx / dLen) * 0.08;
      const bNy = isSkirt ? (dir.dy / dLen) * 0.45 : (dir.dy / dLen) * 0.08;
      addConformalVertex(x, y, lift, bNx, bNy);
    }
  }

  for (let p = 0; p < totalPerimeter; p++) {
    const next = (p + 1) % totalPerimeter;
    indices.push(0, 1 + p, 1 + next);
  }

  for (let rStep = 1; rStep <= radialSteps; rStep++) {
    const ringA = 1 + (rStep - 1) * totalPerimeter;
    const ringB = 1 + rStep * totalPerimeter;
    for (let p = 0; p < totalPerimeter; p++) {
      const next = (p + 1) % totalPerimeter;
      const a = ringA + p;
      const b = ringA + next;
      const c = ringB + p;
      const d = ringB + next;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  return createGlbPart('HydraStarDecal', geo);
}

function getTriangleAndVertexCount(geo: THREE.BufferGeometry): {
  vertexCount: number;
  triangleCount: number;
} {
  const vertexCount = geo.attributes.position?.count ?? 0;
  const triangleCount = geo.index ? Math.round(geo.index.count / 3) : Math.round(vertexCount / 3);
  return { vertexCount, triangleCount };
}

function createGlbPart(name: string, geo: THREE.BufferGeometry): GlbPartGeometry {
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const boundingBox = geo.boundingBox ? geo.boundingBox.clone() : new THREE.Box3();
  const center = boundingBox.getCenter(new THREE.Vector3());
  const size = boundingBox.getSize(new THREE.Vector3());
  const { vertexCount, triangleCount } = getTriangleAndVertexCount(geo);
  const edgeGeometry = extractGlbCreaseEdges(geo, 24);
  return {
    name,
    geometry: geo,
    edgeGeometry,
    boundingBox,
    center,
    size,
    vertexCount,
    triangleCount,
  };
}

function mergeMultipleGeometries(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (geos.length === 0) return new THREE.BufferGeometry();
  if (geos.length === 1) return geos[0].clone();

  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalCount = 0;
  for (const g of nonIndexed) {
    totalCount += g.attributes.position?.count ?? 0;
  }

  const posOut = new Float32Array(totalCount * 3);
  const normOut = new Float32Array(totalCount * 3);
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

/**
 * Computes the unbiased geometric bounding-box midpoint of vertices within an X slice [xMin, xMax].
 * Unlike vertex-mean averaging, this is immune to dense dorsal knuckle cap tessellation.
 */
function computeSliceBoxCenter(
  geo: THREE.BufferGeometry,
  xMin: number,
  xMax: number,
  fallback: THREE.Vector3,
): THREE.Vector3 {
  const pos = geo.attributes.position;
  if (!pos) return fallback.clone();

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let count = 0;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    if (x >= xMin && x <= xMax) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
      count++;
    }
  }

  if (count < 4) return fallback.clone();
  return new THREE.Vector3((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
}

/**
 * Builds a tightly contoured matte dark tactical glove finger sleeve & inner joint liner
 * by sampling the exact interior cross-section of the silver finger mesh along its own
 * longitudinal axis (rayDir) from tStart to tEnd.
 * - Inset inside the silver armor plates so it never pokes through the dorsal surface or
 *   protrudes behind the knuckle like a long black stick.
 * - Deformed by the exact same local hingeAxis and palmar joint pivots (5%, 42%, 72%) as
 *   the silver finger armor.
 */
function buildContinuousDigitGloveGeometry(
  silverGeo: THREE.BufferGeometry,
  rootPoint: THREE.Vector3,
  rayDir: THREE.Vector3,
  hingeAxis: THREE.Vector3,
  palmarDir: THREE.Vector3,
  spanLen: number,
  isThumb: boolean,
): THREE.BufferGeometry {
  const pos = silverGeo.attributes.position;
  const vCount = pos.count;

  const radialSegs = 22;
  const lengthSegs = 22;
  const vertsPerRing = radialSegs + 1;
  const positions: number[] = [];
  const indices: number[] = [];

  // Keep sleeve strictly within the interior of the finger armor (no stick protruding past t=0)
  const tStart = isThumb ? 0.08 : 0.03;
  const tEnd = isThumb ? 0.66 : 0.74;
  const sliceHalfWindow = spanLen * 0.085;

  for (let r = 0; r <= lengthSegs; r++) {
    const u = r / lengthSegs;
    const t = THREE.MathUtils.lerp(tStart, tEnd, u);
    const sTarget = t * spanLen;

    let minLat = Infinity;
    let maxLat = -Infinity;
    let minPalm = Infinity; // Dorsal side (< 0)
    let maxPalm = -Infinity; // Palmar side (> 0)
    let sampleCount = 0;

    for (let i = 0; i < vCount; i++) {
      const dx = pos.getX(i) - rootPoint.x;
      const dy = pos.getY(i) - rootPoint.y;
      const dz = pos.getZ(i) - rootPoint.z;
      const s = dx * rayDir.x + dy * rayDir.y + dz * rayDir.z;
      if (Math.abs(s - sTarget) <= sliceHalfWindow) {
        const lat = dx * hingeAxis.x + dy * hingeAxis.y + dz * hingeAxis.z;
        const palm = dx * palmarDir.x + dy * palmarDir.y + dz * palmarDir.z;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
        if (palm < minPalm) minPalm = palm;
        if (palm > maxPalm) maxPalm = palm;
        sampleCount++;
      }
    }

    if (sampleCount < 6) {
      minLat = -0.0068;
      maxLat = 0.0068;
      minPalm = -0.0065;
      maxPalm = 0.0065;
    }

    // End taper at proximal & distal tips of the liner
    const endTaper =
      u < 0.1
        ? 0.84 + (u / 0.1) * 0.16
        : u > 0.85
          ? 0.68 + ((1 - u) / 0.15) * 0.32
          : 1.0;

    // Smoothly slim down distal to PIP joint so middle/distal armor plates dominate visually
    const distalSlim = t > 0.36 ? THREE.MathUtils.lerp(1.0, 0.82, (t - 0.36) / 0.4) : 1.0;
    const scale = endTaper * distalSlim;

    const latMid = (minLat + maxLat) * 0.5;
    const halfLat = Math.max(0.0036, ((maxLat - minLat) * 0.5 - 0.0015) * scale);

    // Tuck dorsal side well below the outer dorsal silver surface (minPalm + 2.4mm)
    const dorsalInset = Math.min(maxPalm - 0.003, minPalm + 0.0024);
    const palmarInset = Math.max(dorsalInset + 0.0042, maxPalm - 0.0009);
    const palmMid = (dorsalInset + palmarInset) * 0.5;
    const halfPalm = Math.max(0.0024, (palmarInset - dorsalInset) * 0.5 * scale);

    const sliceOrigin = rootPoint.clone().addScaledVector(rayDir, sTarget);

    for (let s = 0; s <= radialSegs; s++) {
      const theta = (s / radialSegs) * Math.PI * 2;
      const latCoord = latMid + Math.cos(theta) * halfLat;
      const palmCoord = palmMid + Math.sin(theta) * halfPalm;

      positions.push(
        sliceOrigin.x + hingeAxis.x * latCoord + palmarDir.x * palmCoord,
        sliceOrigin.y + hingeAxis.y * latCoord + palmarDir.y * palmCoord,
        sliceOrigin.z + hingeAxis.z * latCoord + palmarDir.z * palmCoord,
      );
    }
  }

  for (let r = 0; r < lengthSegs; r++) {
    const rowA = r * vertsPerRing;
    const rowB = (r + 1) * vertsPerRing;
    for (let s = 0; s < radialSegs; s++) {
      const a = rowA + s;
      const b = rowA + s + 1;
      const c = rowB + s;
      const d = rowB + s + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // Cap start ring
  const startCapIdx = positions.length / 3;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (let s = 0; s < radialSegs; s++) {
    sx += positions[s * 3];
    sy += positions[s * 3 + 1];
    sz += positions[s * 3 + 2];
  }
  positions.push(sx / radialSegs, sy / radialSegs, sz / radialSegs);
  for (let s = 0; s < radialSegs; s++) {
    indices.push(startCapIdx, s, s + 1);
  }

  // Cap end ring
  const lastRingStart = lengthSegs * vertsPerRing;
  const endCapIdx = positions.length / 3;
  let ex = 0;
  let ey = 0;
  let ez = 0;
  for (let s = 0; s < radialSegs; s++) {
    const idx = (lastRingStart + s) * 3;
    ex += positions[idx];
    ey += positions[idx + 1];
    ez += positions[idx + 2];
  }
  positions.push(ex / radialSegs, ey / radialSegs, ez / radialSegs);
  for (let s = 0; s < radialSegs; s++) {
    indices.push(endCapIdx, lastRingStart + s + 1, lastRingStart + s);
  }

  const rawGeo = new THREE.BufferGeometry();
  rawGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  rawGeo.setIndex(indices);

  const nonIndexed = rawGeo.toNonIndexed();
  rawGeo.dispose();
  nonIndexed.computeVertexNormals();
  nonIndexed.computeBoundingBox();
  nonIndexed.computeBoundingSphere();
  return nonIndexed;
}

function createDeformableBuffer(
  geo: THREE.BufferGeometry,
  edgeGeo: THREE.BufferGeometry,
  rootPoint: THREE.Vector3,
  projAxis: THREE.Vector3,
  spanLength: number,
): DeformableMeshBuffer {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  const restPositions = new Float32Array(posAttr.array as Float32Array);
  const restNormals = new Float32Array(normAttr.array as Float32Array);

  const vCount = posAttr.count;
  const vertexT = new Float32Array(vCount);
  const invSpan = 1 / Math.max(0.02, spanLength);

  for (let i = 0; i < vCount; i++) {
    const dx = restPositions[i * 3] - rootPoint.x;
    const dy = restPositions[i * 3 + 1] - rootPoint.y;
    const dz = restPositions[i * 3 + 2] - rootPoint.z;
    const proj = (dx * projAxis.x + dy * projAxis.y + dz * projAxis.z) * invSpan;
    vertexT[i] = THREE.MathUtils.clamp(proj, 0, 1);
  }

  const edgePosAttr = edgeGeo.attributes.position as THREE.BufferAttribute | undefined;
  const edgeRestPositions = edgePosAttr
    ? new Float32Array(edgePosAttr.array as Float32Array)
    : new Float32Array(0);
  const eCount = edgePosAttr ? edgePosAttr.count : 0;
  const edgeVertexT = new Float32Array(eCount);

  for (let i = 0; i < eCount; i++) {
    const dx = edgeRestPositions[i * 3] - rootPoint.x;
    const dy = edgeRestPositions[i * 3 + 1] - rootPoint.y;
    const dz = edgeRestPositions[i * 3 + 2] - rootPoint.z;
    const proj = (dx * projAxis.x + dy * projAxis.y + dz * projAxis.z) * invSpan;
    edgeVertexT[i] = THREE.MathUtils.clamp(proj, 0, 1);
  }

  return {
    geometry: geo,
    restPositions,
    restNormals,
    vertexT,
    edgeGeometry: edgeGeo,
    edgeRestPositions,
    edgeVertexT,
  };
}

function hermiteSmoothstep(edge0: number, edge1: number, x: number): number {
  const u = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return u * u * (3 - 2 * u);
}

function rotatePointAroundAxisPivot(
  px: number,
  py: number,
  pz: number,
  ox: number,
  oy: number,
  oz: number,
  ax: number,
  ay: number,
  az: number,
  sinA: number,
  cosA: number,
): [number, number, number] {
  const rx = px - ox;
  const ry = py - oy;
  const rz = pz - oz;
  const dot = ax * rx + ay * ry + az * rz;
  const cx = ay * rz - az * ry;
  const cy = az * rx - ax * rz;
  const cz = ax * ry - ay * rx;
  const oneMinusCos = 1 - cosA;
  return [
    ox + rx * cosA + cx * sinA + ax * dot * oneMinusCos,
    oy + ry * cosA + cy * sinA + ay * dot * oneMinusCos,
    oz + rz * cosA + cz * sinA + az * dot * oneMinusCos,
  ];
}

function rotateVecAroundAxis(
  vx: number,
  vy: number,
  vz: number,
  ax: number,
  ay: number,
  az: number,
  sinA: number,
  cosA: number,
): [number, number, number] {
  const dot = ax * vx + ay * vy + az * vz;
  const cx = ay * vz - az * vy;
  const cy = az * vx - ax * vz;
  const cz = ax * vy - ay * vx;
  const omc = 1 - cosA;
  return [
    vx * cosA + cx * sinA + ax * dot * omc,
    vy * cosA + cy * sinA + ay * dot * omc,
    vz * cosA + cz * sinA + az * dot * omc,
  ];
}

/**
 * Deforms a digit buffer around its 3 palmar joint stations (MCP at 5%, PIP at 42%, DIP at 72%)
 * using `axis1` at j1 (MCP/CMC) and `axis23` at j2 (PIP/MCP) & j3 (DIP/IP).
 */
function deformBufferLocalFK(
  buf: DeformableMeshBuffer,
  j1: THREE.Vector3,
  j2: THREE.Vector3,
  j3: THREE.Vector3,
  axis1: THREE.Vector3,
  axis23: THREE.Vector3,
  a1Target: number,
  a2Target: number,
  a3Target: number,
): void {
  const a1x = axis1.x;
  const a1y = axis1.y;
  const a1z = axis1.z;

  const a23x = axis23.x;
  const a23y = axis23.y;
  const a23z = axis23.z;

  const posAttr = buf.geometry.attributes.position as THREE.BufferAttribute;
  const normAttr = buf.geometry.attributes.normal as THREE.BufferAttribute;
  const posArr = posAttr.array as Float32Array;
  const normArr = normAttr.array as Float32Array;
  const restPos = buf.restPositions;
  const restNorm = buf.restNormals;
  const vertT = buf.vertexT;
  const vCount = posAttr.count;

  // Palmar joint stations at 5%, 42%, 72% of finger length
  const tMcp = 0.05;
  const tPip = 0.42;
  const tDip = 0.72;
  const halfBandMcp = 0.05;
  const halfBand = 0.065;

  for (let i = 0; i < vCount; i++) {
    const i3 = i * 3;
    const t = vertT[i];

    const w1 = hermiteSmoothstep(tMcp - halfBandMcp, tMcp + halfBandMcp, t);
    const w2 = hermiteSmoothstep(tPip - halfBand, tPip + halfBand, t);
    const w3 = hermiteSmoothstep(tDip - halfBand, tDip + halfBand, t);

    const a1 = w1 * a1Target;
    const a2 = w2 * a2Target;
    const a3 = w3 * a3Target;

    let x = restPos[i3];
    let y = restPos[i3 + 1];
    let z = restPos[i3 + 2];

    let nx = restNorm[i3];
    let ny = restNorm[i3 + 1];
    let nz = restNorm[i3 + 2];

    if (Math.abs(a3) > 1e-6) {
      const s3 = Math.sin(a3);
      const c3 = Math.cos(a3);
      [x, y, z] = rotatePointAroundAxisPivot(x, y, z, j3.x, j3.y, j3.z, a23x, a23y, a23z, s3, c3);
      [nx, ny, nz] = rotateVecAroundAxis(nx, ny, nz, a23x, a23y, a23z, s3, c3);
    }
    if (Math.abs(a2) > 1e-6) {
      const s2 = Math.sin(a2);
      const c2 = Math.cos(a2);
      [x, y, z] = rotatePointAroundAxisPivot(x, y, z, j2.x, j2.y, j2.z, a23x, a23y, a23z, s2, c2);
      [nx, ny, nz] = rotateVecAroundAxis(nx, ny, nz, a23x, a23y, a23z, s2, c2);
    }
    if (Math.abs(a1) > 1e-6) {
      const s1 = Math.sin(a1);
      const c1 = Math.cos(a1);
      [x, y, z] = rotatePointAroundAxisPivot(x, y, z, j1.x, j1.y, j1.z, a1x, a1y, a1z, s1, c1);
      [nx, ny, nz] = rotateVecAroundAxis(nx, ny, nz, a1x, a1y, a1z, s1, c1);
    }

    posArr[i3] = x;
    posArr[i3 + 1] = y;
    posArr[i3 + 2] = z;

    const nLen = Math.hypot(nx, ny, nz) || 1;
    normArr[i3] = nx / nLen;
    normArr[i3 + 1] = ny / nLen;
    normArr[i3 + 2] = nz / nLen;
  }

  posAttr.needsUpdate = true;
  normAttr.needsUpdate = true;

  // Also deform wireframe / X-Ray crease edge lines with the exact same FK
  const edgePosAttr = buf.edgeGeometry.attributes.position as THREE.BufferAttribute | undefined;
  if (edgePosAttr && buf.edgeRestPositions.length > 0) {
    const eArr = edgePosAttr.array as Float32Array;
    const eRest = buf.edgeRestPositions;
    const eT = buf.edgeVertexT;
    const eCount = edgePosAttr.count;

    for (let i = 0; i < eCount; i++) {
      const i3 = i * 3;
      const t = eT[i];
      const a1 = hermiteSmoothstep(tMcp - halfBandMcp, tMcp + halfBandMcp, t) * a1Target;
      const a2 = hermiteSmoothstep(tPip - halfBand, tPip + halfBand, t) * a2Target;
      const a3 = hermiteSmoothstep(tDip - halfBand, tDip + halfBand, t) * a3Target;

      let x = eRest[i3];
      let y = eRest[i3 + 1];
      let z = eRest[i3 + 2];

      if (Math.abs(a3) > 1e-6) {
        [x, y, z] = rotatePointAroundAxisPivot(
          x,
          y,
          z,
          j3.x,
          j3.y,
          j3.z,
          a23x,
          a23y,
          a23z,
          Math.sin(a3),
          Math.cos(a3),
        );
      }
      if (Math.abs(a2) > 1e-6) {
        [x, y, z] = rotatePointAroundAxisPivot(
          x,
          y,
          z,
          j2.x,
          j2.y,
          j2.z,
          a23x,
          a23y,
          a23z,
          Math.sin(a2),
          Math.cos(a2),
        );
      }
      if (Math.abs(a1) > 1e-6) {
        [x, y, z] = rotatePointAroundAxisPivot(
          x,
          y,
          z,
          j1.x,
          j1.y,
          j1.z,
          a1x,
          a1y,
          a1z,
          Math.sin(a1),
          Math.cos(a1),
        );
      }

      eArr[i3] = x;
      eArr[i3 + 1] = y;
      eArr[i3 + 2] = z;
    }

    edgePosAttr.needsUpdate = true;
  }
}

/**
 * Deforms both the intact silver finger armor geometry and its synchronized dark tactical
 * glove sleeve around each finger's own `hingeAxis = normalize(cross(rayDir, palmNormal))`
 * and palmar joint pivots (`MCP` at 5%, `PIP` at 42%, `DIP` at 72% of finger length).
 *
 * Respects the native STL rest curvature:
 * - RELAX (0°, 0°, 0°): 0° deformation delta (native sculpted STL rest pose).
 * - OPEN (-12°, -16°, -10°) & POINT Index (-10°, -15°, -10°): calibrates negative uncurl
 *   weights across the already nearly-straight middle/distal phalanges so the 3 silver
 *   segments form a dead-straight collinear line with zero mid-joint kink or banana curve.
 * - FIST / POINT / THUMBS UP curled fingers (75°, 82°, 55°): curls tightly around the palmar
 *   hinges so fingertips tuck snugly against the palm pad.
 * - Thumb:
 *   * When cmcRad > 0 (FIST & POINT): folds downward (-Y) and forward (+Z) across the dorsal/front
 *     face of the curled Index and Middle fingers (never sticking up!).
 *   * When cmcRad < -0.35 (THUMBS UP): abducts straight upward (+Y world direction) while applying
 *     -18° distal uncurl so the thumb stands straight and upright instead of hooking like a claw.
 */
export function deformDigitChainPalmSpaceFK(
  chain: GlbDigitChain,
  _palmFrame: PalmFkFrame,
  mcpRad: number,
  pipRad: number,
  dipRad: number,
): void {
  const [prevMcp, prevPip, prevDip] = chain.lastAngles;
  if (
    Math.abs(mcpRad - prevMcp) < 1e-5 &&
    Math.abs(pipRad - prevPip) < 1e-5 &&
    Math.abs(dipRad - prevDip) < 1e-5
  ) {
    return;
  }
  chain.lastAngles = [mcpRad, pipRad, dipRad];

  const [j1, j2, j3] = chain.jointStations;

  if (chain.digit === 'thumb') {
    let axis1: THREE.Vector3;
    let axis23: THREE.Vector3;
    let a1: number;
    let a2: number;
    let a3: number;

    if (mcpRad > 0.05) {
      // FIST & POINT: fold thumb downward (-Y) & forward (+Z) over curled Index and Middle fingers
      axis1 = chain.thumbFoldAxis;
      axis23 = chain.hingeAxis;
      a1 = mcpRad * 1.05;
      a2 = pipRad * 0.45;
      a3 = dipRad * 0.35;
    } else if (mcpRad < -0.35) {
      // THUMBS UP: abduct thumb straight upward along +Y world direction & uncurl distal joint by -18°
      axis1 = chain.thumbAbductAxis;
      axis23 = chain.hingeAxis;
      a1 = Math.abs(mcpRad) * 1.12;
      a2 = pipRad * 0.85;
      a3 = dipRad * 1.0;
    } else {
      // RELAX (0,0,0) or OPEN (gentle negative uncurl)
      axis1 = chain.hingeAxis;
      axis23 = chain.hingeAxis;
      a1 = mcpRad * 0.65;
      a2 = pipRad * 0.75;
      a3 = dipRad * 0.9;
    }

    deformBufferLocalFK(chain.continuousArmor, j1, j2, j3, axis1, axis23, a1, a2, a3);
    deformBufferLocalFK(chain.continuousGlove, j1, j2, j3, axis1, axis23, a1, a2, a3);
    return;
  }

  // Index, Middle, Ring, Pinky:
  // In the native STL rest pose, the 4 fingers slope ~6.5° downward from the knuckle while
  // their 3 phalanges have only ~2.5° intrinsic curvature at PIP/DIP.
  // For negative (uncurl) deltas (OPEN: -12°/-16°/-10°, POINT Index: -10°/-15°/-10°),
  // apply smooth collinear straightening so the 3 segments form a dead-straight horizontal line.
  const effMcp = mcpRad < 0 ? mcpRad * 0.56 : mcpRad;
  const effPip = pipRad < 0 ? pipRad * 0.16 : pipRad;
  const effDip = dipRad < 0 ? dipRad * 0.16 : dipRad;

  deformBufferLocalFK(
    chain.continuousArmor,
    j1,
    j2,
    j3,
    chain.hingeAxis,
    chain.hingeAxis,
    effMcp,
    effPip,
    effDip,
  );
  deformBufferLocalFK(
    chain.continuousGlove,
    j1,
    j2,
    j3,
    chain.hingeAxis,
    chain.hingeAxis,
    effMcp,
    effPip,
    effDip,
  );
}

/**
 * Identifies the 5 digits strictly by their spatial position relative to `GloveDetail`,
 * computes each finger's own principal longitudinal axis (`rayDir`) and local `hingeAxis`,
 * places the 3 joint pivots (`MCP` at 5%, `PIP` at 42%, `DIP` at 72%) on the palmar side
 * of each finger mesh, and builds contoured inner-glove sleeves.
 */
function buildContinuousPalmSpaceDigits(
  fingerParts: GlbPartGeometry[],
  gloveDetail: GlbPartGeometry | null,
): { digits: Record<DigitKey, GlbDigitChain>; palmFkFrame: PalmFkFrame } {
  const defaultFrame: PalmFkFrame = {
    distalAxis: new THREE.Vector3(-1, 0, 0),
    palmarAxis: new THREE.Vector3(0, 0, -1),
    hingeAxis: new THREE.Vector3(0, -1, 0),
    thumbOppositionAxis: new THREE.Vector3(-0.34, -0.62, -0.71).normalize(),
  };

  const emptyBuffer = (): DeformableMeshBuffer => ({
    geometry: new THREE.BufferGeometry(),
    restPositions: new Float32Array(0),
    restNormals: new Float32Array(0),
    vertexT: new Float32Array(0),
    edgeGeometry: new THREE.BufferGeometry(),
    edgeRestPositions: new Float32Array(0),
    edgeVertexT: new Float32Array(0),
  });

  const makeEmptyChain = (digit: DigitKey): GlbDigitChain => ({
    digit,
    continuousArmor: emptyBuffer(),
    continuousGlove: emptyBuffer(),
    rootPoint: new THREE.Vector3(),
    tipPoint: new THREE.Vector3(-0.05, 0, 0),
    digitDistalAxis: new THREE.Vector3(-1, 0, 0),
    hingeAxis: new THREE.Vector3(0, -1, 0),
    palmarDir: new THREE.Vector3(0, 0, -1),
    thumbFoldAxis: new THREE.Vector3(-0.34, -0.62, -0.71).normalize(),
    thumbAbductAxis: new THREE.Vector3(0, 0, -1),
    spanLength: 0.08,
    jointStations: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
    lastAngles: [NaN, NaN, NaN],
    proximal: null,
    middle: null,
    distal: null,
    allSegments: [],
  });

  const digits: Record<DigitKey, GlbDigitChain> = {
    thumb: makeEmptyChain('thumb'),
    index: makeEmptyChain('index'),
    middle: makeEmptyChain('middle'),
    ring: makeEmptyChain('ring'),
    little: makeEmptyChain('little'),
  };

  if (fingerParts.length === 0) {
    return { digits, palmFkFrame: defaultFrame };
  }

  // Group raw finger sub-meshes by their Y coordinate into 5 spatial clusters
  const byYDesc = [...fingerParts].sort((a, b) => b.center.y - a.center.y);
  let clusters: GlbPartGeometry[][] = [];
  if (byYDesc.length <= 5) {
    clusters = byYDesc.map((p) => [p]);
  } else {
    let current: GlbPartGeometry[] = [byYDesc[0]];
    for (let i = 1; i < byYDesc.length; i++) {
      const prev = byYDesc[i - 1];
      const curr = byYDesc[i];
      if (Math.abs(prev.center.y - curr.center.y) > 0.017 && clusters.length < 4) {
        clusters.push(current);
        current = [curr];
      } else {
        current.push(curr);
      }
    }
    clusters.push(current);
  }

  // Measure each cluster's union bounding box so we can identify Thumb vs Index..Pinky
  // strictly by spatial position relative to GloveDetail
  const gloveBox = gloveDetail?.boundingBox ?? new THREE.Box3(
    new THREE.Vector3(-0.33, -0.05, 0.05),
    new THREE.Vector3(-0.27, 0.06, 0.09),
  );

  const clusterInfos = clusters.slice(0, 5).map((cluster, idx) => {
    const cBox = new THREE.Box3();
    for (const p of cluster) cBox.union(p.boundingBox);
    const cCenter = cBox.getCenter(new THREE.Vector3());
    const cSize = cBox.getSize(new THREE.Vector3());
    // Thumb is the shortest & most proximal-radial cluster relative to GloveDetail
    const radialOffset = cCenter.y - gloveBox.max.y;
    const proximalOffset = cBox.max.x - gloveBox.min.x;
    const thumbScore = radialOffset * 2.5 + proximalOffset * 1.8 - cSize.x * 1.2;
    return { cluster, cBox, cCenter, cSize, thumbScore, idx };
  });

  // Identify Thumb strictly as the highest thumbScore (most proximal-radial & shortest)
  let thumbClusterInfo = clusterInfos[0];
  for (const info of clusterInfos) {
    if (info.thumbScore > thumbClusterInfo.thumbScore) {
      thumbClusterInfo = info;
    }
  }

  // Sort the remaining 4 clusters across the knuckle arch from radial (+Y, thumb side) to ulnar (-Y, outer edge)
  const fourFingerClusters = clusterInfos
    .filter((info) => info !== thumbClusterInfo)
    .sort((a, b) => b.cCenter.y - a.cCenter.y);

  const orderedClusterAssignments: Array<{ digit: DigitKey; cluster: GlbPartGeometry[] }> = [
    { digit: 'thumb', cluster: thumbClusterInfo.cluster },
  ];
  const fourFingerKeys: DigitKey[] = ['index', 'middle', 'ring', 'little'];
  for (let i = 0; i < fourFingerClusters.length && i < 4; i++) {
    orderedClusterAssignments.push({
      digit: fourFingerKeys[i],
      cluster: fourFingerClusters[i].cluster,
    });
  }

  // First pass: merge each digit's sub-meshes into a single continuous creased geometry
  // and measure its unbiased proximal rootPoint and distal tipPoint
  const preparedDigits: Array<{
    digit: DigitKey;
    creasedGeo: THREE.BufferGeometry;
    edgeGeo: THREE.BufferGeometry;
    box: THREE.Box3;
    rootPoint: THREE.Vector3;
    tipPoint: THREE.Vector3;
    rayDir: THREE.Vector3;
    spanLength: number;
  }> = [];

  for (const { digit, cluster } of orderedClusterAssignments) {
    const unifiedRaw = mergeMultipleGeometries(cluster.map((p) => p.geometry));
    const creasedGeo = weldAndCreaseGeometry(unifiedRaw, 1e-4, THREE.MathUtils.degToRad(38));
    unifiedRaw.dispose();
    for (const p of cluster) {
      p.geometry.dispose();
      p.edgeGeometry.dispose();
    }

    creasedGeo.computeBoundingBox();
    const box = creasedGeo.boundingBox ? creasedGeo.boundingBox.clone() : new THREE.Box3();
    const spanX = Math.max(0.03, box.max.x - box.min.x);

    // Use unbiased bounding-box slice midpoints so dense dorsal caps never skew rootPoint
    const rootPoint = computeSliceBoxCenter(
      creasedGeo,
      box.max.x - spanX * 0.16,
      box.max.x,
      new THREE.Vector3(box.max.x, (box.min.y + box.max.y) * 0.5, (box.min.z + box.max.z) * 0.5),
    );
    rootPoint.x = box.max.x;

    const tipPoint = computeSliceBoxCenter(
      creasedGeo,
      box.min.x,
      box.min.x + spanX * 0.15,
      new THREE.Vector3(box.min.x, (box.min.y + box.max.y) * 0.5, (box.min.z + box.max.z) * 0.5),
    );
    tipPoint.x = box.min.x;

    const rayVec = tipPoint.clone().sub(rootPoint);
    const spanLength = Math.max(0.035, rayVec.length());
    const rayDir = rayVec.clone().divideScalar(spanLength);

    const edgeGeo = extractGlbCreaseEdges(creasedGeo, 24);
    preparedDigits.push({
      digit,
      creasedGeo,
      edgeGeo,
      box,
      rootPoint,
      tipPoint,
      rayDir,
      spanLength,
    });
  }

  // Compute palmNormal pointing inward toward the palm (-Z side of GloveDetail)
  const midEntry = preparedDigits.find((d) => d.digit === 'middle') ?? preparedDigits[0];
  const idxEntry = preparedDigits.find((d) => d.digit === 'index') ?? midEntry;
  const ltlEntry =
    preparedDigits.find((d) => d.digit === 'little') ??
    preparedDigits[preparedDigits.length - 1];
  const thmEntry = preparedDigits.find((d) => d.digit === 'thumb') ?? preparedDigits[0];

  const distalAxis = midEntry.rayDir.clone().normalize();
  const knuckleArchVec = idxEntry.rootPoint.clone().sub(ltlEntry.rootPoint).normalize();
  if (knuckleArchVec.lengthSq() < 1e-6) knuckleArchVec.set(0, 1, 0);

  const palmNormal = new THREE.Vector3().crossVectors(distalAxis, knuckleArchVec).normalize();
  if (palmNormal.z > 0) palmNormal.negate();

  const sharedHingeAxis = new THREE.Vector3().crossVectors(distalAxis, palmNormal).normalize();
  const palmarAxis = new THREE.Vector3().crossVectors(sharedHingeAxis, distalAxis).normalize();

  // Compute Thumb CMC Fold Axis (swings thumb downward in -Y and forward in +Z across curled Index/Middle)
  // and Thumb CMC Abduct Axis (swings thumb proximal segment straight upward along +Y world direction)
  const thumbRestDir = thmEntry.rayDir.clone().normalize();
  const thumbAcrossCurledTarget = new THREE.Vector3(-0.54, -0.68, 0.49).normalize();
  const thumbFoldAxis = new THREE.Vector3()
    .crossVectors(thumbRestDir, thumbAcrossCurledTarget)
    .normalize();
  if (thumbFoldAxis.lengthSq() < 1e-6) thumbFoldAxis.set(-0.25, -0.55, -0.79).normalize();

  // Measure the proximal thumb segment direction (t in [0, 0.45]) so THUMBS UP aligns it straight along +Y
  const thumbProxEnd = computeSliceBoxCenter(
    thmEntry.creasedGeo,
    thmEntry.box.max.x - (thmEntry.box.max.x - thmEntry.box.min.x) * 0.52,
    thmEntry.box.max.x - (thmEntry.box.max.x - thmEntry.box.min.x) * 0.36,
    thmEntry.rootPoint.clone().addScaledVector(thumbRestDir, thmEntry.spanLength * 0.44),
  );
  const thumbProxDir = thumbProxEnd.clone().sub(thmEntry.rootPoint).normalize();
  const worldUpY = new THREE.Vector3(0, 1, 0);
  const thumbAbductAxis = new THREE.Vector3().crossVectors(thumbProxDir, worldUpY).normalize();
  if (thumbAbductAxis.lengthSq() < 1e-6) thumbAbductAxis.set(0, 0, -1);

  const palmFkFrame: PalmFkFrame = {
    distalAxis,
    palmarAxis,
    hingeAxis: sharedHingeAxis,
    thumbOppositionAxis: thumbFoldAxis.clone(),
  };

  // Second pass: for each individual finger, compute its own local hingeAxis = normalize(cross(rayDir, palmNormal)),
  // place its 3 joint pivots (MCP at 5%, PIP at 42%, DIP at 72%) on the palmar (inner/bottom) side of the finger mesh,
  // and build its contoured inner-glove sleeve.
  for (const item of preparedDigits) {
    const { digit, creasedGeo, edgeGeo, box, rootPoint, tipPoint, rayDir, spanLength } = item;
    const isThumb = digit === 'thumb';

    const localHingeAxis = new THREE.Vector3().crossVectors(rayDir, palmNormal).normalize();
    if (localHingeAxis.lengthSq() < 1e-6) localHingeAxis.copy(sharedHingeAxis);
    const localPalmarDir = new THREE.Vector3().crossVectors(localHingeAxis, rayDir).normalize();

    // Helper to place a joint pivot at longitudinal fraction `tFrac` on the palmar (inner/bottom) side of the finger mesh
    const posAttr = creasedGeo.attributes.position;
    const placePalmarPivot = (tFrac: number): THREE.Vector3 => {
      const sTarget = tFrac * spanLength;
      const win = spanLength * 0.08;
      let maxPalmProj = -Infinity;
      let minPalmProj = Infinity;
      for (let i = 0; i < posAttr.count; i++) {
        const dx = posAttr.getX(i) - rootPoint.x;
        const dy = posAttr.getY(i) - rootPoint.y;
        const dz = posAttr.getZ(i) - rootPoint.z;
        const s = dx * rayDir.x + dy * rayDir.y + dz * rayDir.z;
        if (Math.abs(s - sTarget) <= win) {
          const p = dx * localPalmarDir.x + dy * localPalmarDir.y + dz * localPalmarDir.z;
          if (p > maxPalmProj) maxPalmProj = p;
          if (p < minPalmProj) minPalmProj = p;
        }
      }
      const palmarOffset = Number.isFinite(maxPalmProj)
        ? THREE.MathUtils.lerp((minPalmProj + maxPalmProj) * 0.5, maxPalmProj, 0.78)
        : 0.0045;
      return rootPoint
        .clone()
        .addScaledVector(rayDir, sTarget)
        .addScaledVector(localPalmarDir, palmarOffset);
    };

    // Place MCP at 5%, PIP at 42%, DIP at 72% of finger length on the palmar side
    const j1 = placePalmarPivot(0.05);
    const j2 = placePalmarPivot(0.42);
    const j3 = placePalmarPivot(0.72);

    const continuousArmor = createDeformableBuffer(
      creasedGeo,
      edgeGeo,
      rootPoint,
      rayDir,
      spanLength,
    );

    const gloveGeo = buildContinuousDigitGloveGeometry(
      creasedGeo,
      rootPoint,
      rayDir,
      localHingeAxis,
      localPalmarDir,
      spanLength,
      isThumb,
    );
    const gloveEdgeGeo = new THREE.EdgesGeometry(gloveGeo, 28);
    const continuousGlove = createDeformableBuffer(
      gloveGeo,
      gloveEdgeGeo,
      rootPoint,
      rayDir,
      spanLength,
    );

    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(0.0058, Math.min(size.y, size.z) * 0.42);
    const { vertexCount, triangleCount } = getTriangleAndVertexCount(creasedGeo);

    const makeStationSegment = (
      label: string,
      stationPivot: THREE.Vector3,
      stationEnd: THREE.Vector3,
      segFraction: number,
      includeCounts: boolean,
    ): GlbPhalanxSegment => ({
      name: label,
      geometry: creasedGeo,
      edgeGeometry: edgeGeo,
      gloveGeometry: gloveGeo,
      gloveEdgeGeometry: gloveEdgeGeo,
      boundingBox: box,
      pivot: stationPivot,
      distalEnd: stationEnd,
      length: Math.max(0.016, spanLength * segFraction),
      radius,
      vertexCount: includeCounts ? vertexCount : 0,
      triangleCount: includeCounts ? triangleCount : 0,
    });

    const proximalSeg = makeStationSegment(`${digit}_proximal`, j1, j2, 0.37, true);
    const middleSeg = makeStationSegment(`${digit}_middle`, j2, j3, 0.3, false);
    const distalSeg = makeStationSegment(`${digit}_distal`, j3, tipPoint, 0.28, false);

    digits[digit] = {
      digit,
      continuousArmor,
      continuousGlove,
      rootPoint,
      tipPoint,
      digitDistalAxis: rayDir.clone(),
      hingeAxis: localHingeAxis,
      palmarDir: localPalmarDir,
      thumbFoldAxis: thumbFoldAxis.clone(),
      thumbAbductAxis: thumbAbductAxis.clone(),
      spanLength,
      jointStations: [j1, j2, j3],
      lastAngles: [NaN, NaN, NaN],
      proximal: proximalSeg,
      middle: middleSeg,
      distal: distalSeg,
      allSegments: [proximalSeg, middleSeg, distalSeg],
    };
  }

  return { digits, palmFkFrame };
}

/**
 * Processes a parsed GLTF scene into a normalized meter-scale horizontal left-arm assembly
 * with 38° creased normals, seam cavity attributes, unified palm-space FK fingers,
 * Box3-derived kinematic pivots, and conformal Red Star deltoid mesh.
 */
export function buildGlbArmAssembly(gltfScene: THREE.Group): GlbArmAssembly {
  gltfScene.updateMatrixWorld(true);

  const rawMeshes: Array<{ name: string; mesh: THREE.Mesh; worldMatrix: THREE.Matrix4 }> = [];
  let metalMaterialSpec: GlbMaterialSpec = { colorHex: 0xc4ccd4, metalness: 0.9, roughness: 0.22 };
  let gloveMaterialSpec: GlbMaterialSpec = { colorHex: 0x16181d, metalness: 0.08, roughness: 0.85 };

  gltfScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const nodeName = mesh.parent?.name && mesh.parent !== gltfScene ? mesh.parent.name : mesh.name;
      rawMeshes.push({
        name: nodeName || mesh.name,
        mesh,
        worldMatrix: mesh.matrixWorld.clone(),
      });

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const std = m as THREE.MeshStandardMaterial;
          if (/glove/i.test(std.name) || /glove/i.test(nodeName)) {
            gloveMaterialSpec = {
              colorHex: std.color.getHex(),
              metalness: std.metalness,
              roughness: std.roughness,
            };
          } else if (/titanium|metal/i.test(std.name) || /upper|lower|finger/i.test(nodeName)) {
            metalMaterialSpec = {
              colorHex: std.color.getHex(),
              metalness: std.metalness,
              roughness: std.roughness,
            };
          }
        }
      }
    }
  });

  const upperEntry = rawMeshes.find((e) => /upper/i.test(e.name)) ?? rawMeshes[0];
  const lowerEntry = rawMeshes.find((e) => /lower/i.test(e.name)) ?? rawMeshes[1] ?? upperEntry;
  const gloveEntry = rawMeshes.find((e) => /glove/i.test(e.name)) ?? null;
  const fingerEntries = rawMeshes.filter((e) => /finger/i.test(e.name));

  const rawUpperGeo = upperEntry.mesh.geometry.clone();
  rawUpperGeo.applyMatrix4(upperEntry.worldMatrix);
  rawUpperGeo.computeBoundingBox();
  const rawUpperBox = rawUpperGeo.boundingBox ?? new THREE.Box3();

  const rawUnionSize = rawUpperBox.getSize(new THREE.Vector3());
  const isMillimeters = Math.max(rawUnionSize.x, rawUnionSize.y, rawUnionSize.z) > 10;
  const unitScale = isMillimeters ? 0.001 : 1.0;

  let handTargetRaw = new THREE.Vector3();
  if (gloveEntry) {
    const rawGloveGeo = gloveEntry.mesh.geometry.clone();
    rawGloveGeo.applyMatrix4(gloveEntry.worldMatrix);
    rawGloveGeo.computeBoundingBox();
    rawGloveGeo.boundingBox?.getCenter(handTargetRaw);
    rawGloveGeo.dispose();
  } else {
    const rawLowerGeo = lowerEntry.mesh.geometry.clone();
    rawLowerGeo.applyMatrix4(lowerEntry.worldMatrix);
    rawLowerGeo.computeBoundingBox();
    rawLowerGeo.boundingBox?.getCenter(handTargetRaw);
    rawLowerGeo.dispose();
  }

  const shZThreshold = rawUpperBox.min.z + (rawUpperBox.max.z - rawUpperBox.min.z) * 0.72;
  const shCenterRaw = computeMeanVertices(
    rawUpperGeo,
    (_x, _y, z) => z > shZThreshold,
    rawUpperBox.getCenter(new THREE.Vector3()),
  );
  rawUpperGeo.dispose();

  const ex = shCenterRaw.clone().sub(handTargetRaw);
  if (ex.lengthSq() < 1e-8) ex.set(1, 0, 0);
  ex.normalize();

  const refDown = new THREE.Vector3(0, -1, 0);
  const ez = new THREE.Vector3().crossVectors(ex, refDown);
  if (ez.lengthSq() < 1e-8) ez.set(0, 0, 1);
  ez.normalize();
  const ey = new THREE.Vector3().crossVectors(ez, ex).normalize();

  const rotMat = new THREE.Matrix4().makeBasis(ex, ey, ez).transpose();
  const scaleMat = new THREE.Matrix4().makeScale(unitScale, unitScale, unitScale);
  const alignMat = new THREE.Matrix4().multiplyMatrices(rotMat, scaleMat);

  const transformedMap = new Map<string, THREE.BufferGeometry>();
  const unionBox = new THREE.Box3();

  for (const entry of rawMeshes) {
    const rawClone = entry.mesh.geometry.clone();
    const combinedMat = new THREE.Matrix4().multiplyMatrices(alignMat, entry.worldMatrix);
    rawClone.applyMatrix4(combinedMat);
    const isFingerPart = /finger/i.test(entry.name);
    // Finger parts are welded & 38° creased after clustering into unified digits
    const processed = isFingerPart
      ? rawClone
      : weldAndCreaseGeometry(rawClone, 1e-4, THREE.MathUtils.degToRad(38));
    if (!isFingerPart) rawClone.dispose();
    processed.computeBoundingBox();
    if (processed.boundingBox) unionBox.union(processed.boundingBox);
    transformedMap.set(entry.name, processed);
  }

  const unionCenter = unionBox.getCenter(new THREE.Vector3());
  const centeredUnion = new THREE.Box3();

  for (const geo of transformedMap.values()) {
    geo.translate(-unionCenter.x, -unionCenter.y, -unionCenter.z);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();
    if (geo.boundingBox) centeredUnion.union(geo.boundingBox);
  }

  const upperArm = createGlbPart(upperEntry.name, transformedMap.get(upperEntry.name)!);
  const lowerArm = createGlbPart(lowerEntry.name, transformedMap.get(lowerEntry.name)!);
  const gloveDetail = gloveEntry
    ? createGlbPart(gloveEntry.name, transformedMap.get(gloveEntry.name)!)
    : null;

  const fingerParts = fingerEntries.map((e) => {
    const g = transformedMap.get(e.name)!;
    g.computeBoundingBox();
    const boundingBox = g.boundingBox ? g.boundingBox.clone() : new THREE.Box3();
    return {
      name: e.name,
      geometry: g,
      edgeGeometry: new THREE.BufferGeometry(),
      boundingBox,
      center: boundingBox.getCenter(new THREE.Vector3()),
      size: boundingBox.getSize(new THREE.Vector3()),
      vertexCount: g.attributes.position?.count ?? 0,
      triangleCount: 0,
    };
  });
  const { digits, palmFkFrame } = buildContinuousPalmSpaceDigits(fingerParts, gloveDetail);

  const shoulderPivot = computeMeanVertices(
    upperArm.geometry,
    (x) => x > upperArm.boundingBox.max.x - 0.085,
    new THREE.Vector3(upperArm.boundingBox.max.x - 0.045, upperArm.center.y, upperArm.center.z),
  );

  const elbowIntersection = upperArm.boundingBox.clone().intersect(lowerArm.boundingBox);
  const elbowPivot = !elbowIntersection.isEmpty()
    ? elbowIntersection.getCenter(new THREE.Vector3())
    : new THREE.Vector3(
        lowerArm.boundingBox.max.x - 0.028,
        (upperArm.center.y + lowerArm.center.y) * 0.5,
        (upperArm.center.z + lowerArm.center.z) * 0.5,
      );

  const wristPivot = computeMeanVertices(
    lowerArm.geometry,
    (x) => x < lowerArm.boundingBox.min.x + 0.025,
    new THREE.Vector3(lowerArm.boundingBox.min.x + 0.012, lowerArm.center.y, lowerArm.center.z),
  );

  const handCenter = gloveDetail
    ? gloveDetail.center.clone()
    : wristPivot.clone().add(new THREE.Vector3(-0.045, 0, 0));

  const starAnchor = computeOuterDeltoidAnchor(upperArm.geometry, upperArm.boundingBox);
  const starDecal = createConformalStarDecal(upperArm.geometry, starAnchor);

  const allParts: GlbPartGeometry[] = [upperArm, lowerArm, starDecal];
  if (gloveDetail) allParts.push(gloveDetail);
  const allDigitChains = Object.values(digits);

  let totalTriangles = 0;
  let totalVertices = 0;
  for (const p of allParts) {
    totalTriangles += p.triangleCount;
    totalVertices += p.vertexCount;
  }
  for (const chain of allDigitChains) {
    if (chain.proximal) {
      totalTriangles += chain.proximal.triangleCount;
      totalVertices += chain.proximal.vertexCount;
    }
  }

  return {
    upperArm,
    lowerArm,
    gloveDetail,
    starDecal,
    digits,
    palmFkFrame,
    shoulderPivot,
    elbowPivot,
    wristPivot,
    handCenter,
    unionBox: centeredUnion,
    unionSize: centeredUnion.getSize(new THREE.Vector3()),
    starAnchor,
    metalMaterialSpec,
    gloveMaterialSpec,
    totalTriangles,
    totalVertices,
    dispose: () => {
      for (const p of allParts) {
        p.geometry.dispose();
        p.edgeGeometry.dispose();
      }
      for (const chain of allDigitChains) {
        chain.continuousArmor.geometry.dispose();
        chain.continuousArmor.edgeGeometry.dispose();
        chain.continuousGlove.geometry.dispose();
        chain.continuousGlove.edgeGeometry.dispose();
      }
    },
  };
}

let cachedDefaultGlbBufferPromise: Promise<ArrayBuffer> | null = null;

export async function loadGlbArmFromUrl(url: string = GLB_MODEL_URL): Promise<GlbArmAssembly> {
  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.load(url, resolve, undefined, reject);
  });
  return buildGlbArmAssembly(gltf.scene);
}

export async function loadDefaultGlbArmCached(): Promise<GlbArmAssembly> {
  if (!cachedDefaultGlbBufferPromise) {
    cachedDefaultGlbBufferPromise = fetch(GLB_MODEL_URL)
      .then((res) => {
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} loading ${GLB_MODEL_URL}`);
        }
        return res.arrayBuffer();
      })
      .catch((err) => {
        cachedDefaultGlbBufferPromise = null;
        throw err;
      });
  }
  const buffer = await cachedDefaultGlbBufferPromise;
  return parseGlbArmFromBuffer(buffer);
}

export async function parseGlbArmFromBuffer(buffer: ArrayBuffer): Promise<GlbArmAssembly> {
  const normalizedBuffer =
    buffer instanceof ArrayBuffer ? buffer : Uint8Array.from(new Uint8Array(buffer)).buffer;
  const loader = new GLTFLoader();
  const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
    loader.parse(normalizedBuffer, '', resolve, reject);
  });
  return buildGlbArmAssembly(gltf.scene);
}
