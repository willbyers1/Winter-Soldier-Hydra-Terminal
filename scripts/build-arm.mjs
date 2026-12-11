import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { Document, NodeIO } from '@gltf-transform/core';
import { dedup, quantize, weld } from '@gltf-transform/functions';

const MODELS_DIR = path.resolve(process.cwd(), 'models');
const OUT_DIR = path.resolve(process.cwd(), 'public/models');
const OUT_GLB = path.join(OUT_DIR, 'winter-soldier-arm.glb');

function normalizeStlBuffer(buf, targetLengthMeters) {
  const loader = new STLLoader();
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  let geo = loader.parse(ab);
  geo.deleteAttribute('normal');
  geo = mergeVertices(geo, 1e-4);
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(35));

  geo.computeBoundingBox();
  const box = geo.boundingBox;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  box.getCenter(center);
  box.getSize(size);
  geo.translate(-center.x, -center.y, -center.z);

  const dims = [
    { axis: 'x', len: size.x },
    { axis: 'y', len: size.y },
    { axis: 'z', len: size.z },
  ].sort((a, b) => b.len - a.len);

  if (dims[0].axis === 'y') geo.rotateZ(-Math.PI / 2);
  else if (dims[0].axis === 'z') geo.rotateY(Math.PI / 2);

  geo.computeBoundingBox();
  const alignedSize = new THREE.Vector3();
  geo.boundingBox.getSize(alignedSize);
  const scale = alignedSize.x > 0.0001 ? targetLengthMeters / alignedSize.x : 1;
  geo.scale(scale, scale, scale);
  return geo;
}

function addGeometryToGltf(doc, scene, nodeName, threeGeo) {
  const buffer = doc.getRoot().listBuffers()[0] ?? doc.createBuffer();
  const posAttr = threeGeo.attributes.position;
  const normAttr = threeGeo.attributes.normal;
  const indexAttr = threeGeo.index;

  const posAcc = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array(posAttr.array))
    .setBuffer(buffer);
  const normAcc = doc
    .createAccessor()
    .setType('VEC3')
    .setArray(new Float32Array(normAttr.array))
    .setBuffer(buffer);

  const prim = doc.createPrimitive().setAttribute('POSITION', posAcc).setAttribute('NORMAL', normAcc);
  if (indexAttr) {
    const idxArray =
      indexAttr.array instanceof Uint32Array
        ? indexAttr.array
        : new Uint32Array(indexAttr.array);
    const idxAcc = doc.createAccessor().setType('SCALAR').setArray(idxArray).setBuffer(buffer);
    prim.setIndices(idxAcc);
  }

  const mesh = doc.createMesh(nodeName).addPrimitive(prim);
  const node = doc.createNode(nodeName).setMesh(mesh);
  scene.addChild(node);
  return node;
}

async function main() {
  console.log('=== WINTER-01 STL -> GLB PIPELINE ===');
  const partTargets = [
    { file: 'upper-arm-7.stl', node: 'WS001-UPPER-ARM', len: 0.3, xOffset: 0.19 },
    { file: 'lower-arm-7.stl', node: 'WS001-FOREARM', len: 0.26, xOffset: -0.06 },
    { file: 'glove-top-detail.stl', node: 'WS001-HAND-PALM', len: 0.105, xOffset: -0.24 },
    { file: 'fingers-fixed.stl', node: 'WS001-HAND-DIGITS', len: 0.095, xOffset: -0.34 },
  ];

  const available = partTargets.filter((p) => fs.existsSync(path.join(MODELS_DIR, p.file)));
  if (available.length === 0) {
    console.log('No STL files present in models/ yet. Skipping GLB write until user places STLs in models/.');
    process.exit(0);
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const doc = new Document();
  const scene = doc.createScene('WS001-LEFT-ARM');

  for (const part of available) {
    const buf = fs.readFileSync(path.join(MODELS_DIR, part.file));
    const geo = normalizeStlBuffer(buf, part.len);
    geo.translate(part.xOffset, 0, 0);
    addGeometryToGltf(doc, scene, part.node, geo);
    console.log(`Processed ${part.file} -> ${part.node} (target ${part.len} m)`);
  }

  await doc.transform(weld({ tolerance: 0.0001 }), dedup(), quantize());
  const io = new NodeIO();
  await io.write(OUT_GLB, doc);
  console.log(`Wrote optimized GLB: ${OUT_GLB}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
