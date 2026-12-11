import fs from 'node:fs';
import path from 'node:path';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import * as THREE from 'three';

const MODELS_DIR = path.resolve(process.cwd(), 'models');
const EXPECTED_FILES = [
  'upper-arm-7.stl',
  'lower-arm-7.stl',
  'glove-top-detail.stl',
  'fingers-fixed.stl',
];

function detectAsciiOrBinary(buffer) {
  if (buffer.byteLength < 84) return 'ASCII';
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const triCount = view.getUint32(80, true);
  if (84 + triCount * 50 === buffer.byteLength) {
    return 'BINARY';
  }
  const head = buffer.subarray(0, 80).toString('utf8').trimStart();
  return head.startsWith('solid') ? 'ASCII' : 'BINARY';
}

function analyzeGeometryTopology(geometry) {
  const pos = geometry.attributes.position;
  const vertCount = pos.count;
  const triCount = Math.floor(vertCount / 3);

  // Quantized vertex welding map to count connected shells & open boundary edges
  const precision = 10000; // 0.1 mm resolution
  const vertexMap = new Map();
  const triVerts = new Int32Array(vertCount);
  let uniqueCount = 0;

  for (let i = 0; i < vertCount; i++) {
    const key = `${Math.round(pos.getX(i) * precision)},${Math.round(pos.getY(i) * precision)},${Math.round(pos.getZ(i) * precision)}`;
    let idx = vertexMap.get(key);
    if (idx === undefined) {
      idx = uniqueCount++;
      vertexMap.set(key, idx);
    }
    triVerts[i] = idx;
  }

  // Disjoint set for connected shells
  const parent = new Int32Array(uniqueCount);
  for (let i = 0; i < uniqueCount; i++) parent[i] = i;
  const find = (x) => {
    while (parent[x] !== x) {
      parent[x] = parent[parent[x]];
      x = parent[x];
    }
    return x;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  // Undirected edge half-count for boundary edge detection
  const edgeCounts = new Map();
  const addEdge = (u, v) => {
    const lo = u < v ? u : v;
    const hi = u < v ? v : u;
    const key = `${lo}:${hi}`;
    edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
  };

  for (let t = 0; t < triCount; t++) {
    const a = triVerts[t * 3];
    const b = triVerts[t * 3 + 1];
    const c = triVerts[t * 3 + 2];
    union(a, b);
    union(b, c);
    addEdge(a, b);
    addEdge(b, c);
    addEdge(c, a);
  }

  const roots = new Set();
  for (let t = 0; t < triCount; t++) {
    roots.add(find(triVerts[t * 3]));
  }

  let openEdges = 0;
  let nonManifoldEdges = 0;
  for (const cnt of edgeCounts.values()) {
    if (cnt === 1) openEdges++;
    else if (cnt > 2) nonManifoldEdges++;
  }

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);

  const axes = [
    { axis: 'X', len: size.x },
    { axis: 'Y', len: size.y },
    { axis: 'Z', len: size.z },
  ].sort((a, b) => b.len - a.len);

  const maxDim = axes[0].len;
  const guessedUnit =
    maxDim > 35 ? 'mm (millimeters)' : maxDim > 3.5 ? 'cm (centimeters)' : 'm (meters)';

  return {
    triangleCount: triCount,
    uniqueVertices: uniqueCount,
    shells: roots.size,
    openBoundaryEdges: openEdges,
    nonManifoldEdges,
    watertight: openEdges === 0 && nonManifoldEdges === 0,
    bboxMin: box.min.toArray().map((n) => Number(n.toFixed(3))),
    bboxMax: box.max.toArray().map((n) => Number(n.toFixed(3))),
    size: size.toArray().map((n) => Number(n.toFixed(3))),
    dominantLongAxis: axes[0].axis,
    guessedUnit,
  };
}

function main() {
  console.log('=== WINTER-01 STL ASSET INSPECTOR ===');
  if (!fs.existsSync(MODELS_DIR)) {
    console.log(`Directory not found: ${MODELS_DIR}`);
    console.log('Waiting for user STL files in models/:', EXPECTED_FILES.join(', '));
    process.exit(0);
  }

  const loader = new STLLoader();
  const found = fs.readdirSync(MODELS_DIR).filter((f) => f.toLowerCase().endsWith('.stl'));

  if (found.length === 0) {
    console.log('No .stl files found in models/. Place the 4 STL files in models/ and re-run.');
    process.exit(0);
  }

  for (const file of found) {
    const fullPath = path.join(MODELS_DIR, file);
    const buf = fs.readFileSync(fullPath);
    const format = detectAsciiOrBinary(buf);
    const arrayBuffer = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const geometry = loader.parse(arrayBuffer);
    const report = analyzeGeometryTopology(geometry);
    console.log(`\nFile: models/${file}`);
    console.log(`  Format          : ${format}`);
    console.log(`  Triangles       : ${report.triangleCount}`);
    console.log(`  Disconnected    : ${report.shells} shell(s)`);
    console.log(`  Bounding Size   : [${report.size.join(', ')}]`);
    console.log(`  Long Axis       : ${report.dominantLongAxis}`);
    console.log(`  Guessed Unit    : ${report.guessedUnit}`);
    console.log(
      `  Watertight      : ${report.watertight ? 'YES' : `NO (open edges: ${report.openBoundaryEdges}, non-manifold: ${report.nonManifoldEdges})`}`,
    );
  }
}

main();
