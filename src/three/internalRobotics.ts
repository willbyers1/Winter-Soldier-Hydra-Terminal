import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = parts.map((g) => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    g.dispose();
    if (!out.attributes.normal) {
      out.computeVertexNormals();
    }
    return out;
  });
  const merged = mergeGeometries(nonIndexed, false);
  nonIndexed.forEach((g) => g.dispose());
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  return merged;
}

function makeCylinderBetween(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  radiusTop: number,
  radiusBottom: number,
  radialSegments = 12,
): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(p1, p0);
  const len = Math.max(1e-5, dir.length());
  const geo = new THREE.CylinderGeometry(radiusTop, radiusBottom, len, radialSegments);
  const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize(),
  );
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

// ============================================================================
// PART 1 INTERNAL: SHOULDER PLANETARY HARMONIC DRIVE
// ============================================================================

export function createShoulderRobotics(): {
  housing: THREE.BufferGeometry;
  gears: THREE.BufferGeometry;
  coils: THREE.BufferGeometry;
  sensors: THREE.BufferGeometry;
} {
  const housingParts: THREE.BufferGeometry[] = [];
  const mainBarrel = new THREE.CylinderGeometry(0.041, 0.039, 0.088, 28);
  mainBarrel.rotateZ(Math.PI / 2);
  mainBarrel.translate(-0.022, 0, 0);
  housingParts.push(mainBarrel);

  const bulkhead = new THREE.CylinderGeometry(0.047, 0.047, 0.014, 28);
  bulkhead.rotateZ(Math.PI / 2);
  bulkhead.translate(0.018, 0, 0);
  housingParts.push(bulkhead);

  const statorFlange = new THREE.CylinderGeometry(0.044, 0.044, 0.012, 24);
  statorFlange.rotateZ(Math.PI / 2);
  statorFlange.translate(-0.068, 0, 0);
  housingParts.push(statorFlange);

  const gearParts: THREE.BufferGeometry[] = [];
  const sunShaft = new THREE.CylinderGeometry(0.016, 0.016, 0.11, 20);
  sunShaft.rotateZ(Math.PI / 2);
  sunShaft.translate(-0.022, 0, 0);
  gearParts.push(sunShaft);

  const ringGear = new THREE.TorusGeometry(0.036, 0.005, 10, 28);
  ringGear.rotateY(Math.PI / 2);
  ringGear.translate(-0.004, 0, 0);
  gearParts.push(ringGear);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const planet = new THREE.CylinderGeometry(0.0085, 0.0085, 0.018, 14);
    planet.rotateZ(Math.PI / 2);
    planet.translate(-0.004, Math.sin(a) * 0.025, Math.cos(a) * 0.025);
    gearParts.push(planet);
  }

  const coilParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const coil = new THREE.CylinderGeometry(0.006, 0.006, 0.036, 12);
    coil.rotateZ(Math.PI / 2);
    coil.translate(-0.044, Math.sin(a) * 0.03, Math.cos(a) * 0.03);
    coilParts.push(coil);
  }

  const sensorParts: THREE.BufferGeometry[] = [];
  const opticalRing = new THREE.TorusGeometry(0.029, 0.0024, 8, 28);
  opticalRing.rotateY(Math.PI / 2);
  opticalRing.translate(0.027, 0, 0);
  sensorParts.push(opticalRing);

  const starBeacon = new THREE.CylinderGeometry(0.011, 0.011, 0.006, 16);
  starBeacon.rotateX(Math.PI / 2);
  starBeacon.translate(-0.018, 0, 0.045);
  sensorParts.push(starBeacon);

  return {
    housing: mergeParts(housingParts),
    gears: mergeParts(gearParts),
    coils: mergeParts(coilParts),
    sensors: mergeParts(sensorParts),
  };
}

// ============================================================================
// PART 1B INTERNAL: UPPER ARM CNC BULKHEAD TRUSS & HYDRAULIC ACTUATORS
// ============================================================================

export function createUpperArmRobotics(): {
  frame: THREE.BufferGeometry;
  pistons: THREE.BufferGeometry;
  coils: THREE.BufferGeometry;
  sensors: THREE.BufferGeometry;
} {
  const frameParts: THREE.BufferGeometry[] = [];
  const humerusSpar = new THREE.CylinderGeometry(0.016, 0.014, 0.23, 18);
  humerusSpar.rotateZ(Math.PI / 2);
  humerusSpar.translate(-0.205, 0, 0);
  frameParts.push(humerusSpar);

  for (const bx of [-0.115, -0.175, -0.235, -0.295]) {
    const ring = new THREE.CylinderGeometry(0.036, 0.035, 0.01, 22);
    ring.rotateZ(Math.PI / 2);
    ring.translate(bx, 0, 0);
    frameParts.push(ring);
  }

  const pistonParts: THREE.BufferGeometry[] = [];
  const actuatorOffsets: Array<[number, number]> = [
    [0.026, 0.012],
    [0.026, -0.012],
    [-0.026, 0.01],
    [-0.026, -0.01],
  ];
  for (const [oy, oz] of actuatorOffsets) {
    const barrel = makeCylinderBetween(
      new THREE.Vector3(-0.105, oy, oz),
      new THREE.Vector3(-0.215, oy * 0.92, oz * 0.92),
      0.0075,
      0.0075,
      14,
    );
    const rod = makeCylinderBetween(
      new THREE.Vector3(-0.21, oy * 0.92, oz * 0.92),
      new THREE.Vector3(-0.312, oy * 0.8, oz * 0.8),
      0.0045,
      0.0045,
      12,
    );
    pistonParts.push(barrel, rod);
  }

  const coilParts: THREE.BufferGeometry[] = [];
  for (const cx of [-0.145, -0.205, -0.265]) {
    const wrap = new THREE.TorusGeometry(0.022, 0.0038, 10, 24);
    wrap.rotateY(Math.PI / 2);
    wrap.translate(cx, 0, 0);
    coilParts.push(wrap);
  }

  const sensorParts: THREE.BufferGeometry[] = [];
  const neuralBus = new THREE.BoxGeometry(0.2, 0.005, 0.006);
  neuralBus.translate(-0.205, 0.004, 0.031);
  sensorParts.push(neuralBus);

  for (const sx of [-0.135, -0.205, -0.275]) {
    const node = new THREE.BoxGeometry(0.012, 0.009, 0.009);
    node.translate(sx, 0.004, 0.032);
    sensorParts.push(node);
  }

  return {
    frame: mergeParts(frameParts),
    pistons: mergeParts(pistonParts),
    coils: mergeParts(coilParts),
    sensors: mergeParts(sensorParts),
  };
}

// ============================================================================
// PART 2A INTERNAL: ROTARY ELBOW ACTUATOR
// ============================================================================

export function createElbowRobotics(): {
  housing: THREE.BufferGeometry;
  gears: THREE.BufferGeometry;
  coils: THREE.BufferGeometry;
  sensors: THREE.BufferGeometry;
} {
  const housingParts: THREE.BufferGeometry[] = [];
  const drum = new THREE.CylinderGeometry(0.03, 0.03, 0.058, 24);
  drum.rotateX(Math.PI / 2);
  housingParts.push(drum);

  const yokeLeft = new THREE.BoxGeometry(0.038, 0.024, 0.01);
  yokeLeft.translate(0, 0, 0.031);
  const yokeRight = new THREE.BoxGeometry(0.038, 0.024, 0.01);
  yokeRight.translate(0, 0, -0.031);
  housingParts.push(yokeLeft, yokeRight);

  const gearParts: THREE.BufferGeometry[] = [];
  const axle = new THREE.CylinderGeometry(0.013, 0.013, 0.072, 18);
  axle.rotateX(Math.PI / 2);
  gearParts.push(axle);

  const crown = new THREE.TorusGeometry(0.024, 0.004, 10, 26);
  gearParts.push(crown);

  const coilParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const stator = new THREE.TorusGeometry(0.02, 0.0042, 10, 22);
    stator.translate(0, 0, side * 0.018);
    coilParts.push(stator);
  }

  const sensorParts: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const encoder = new THREE.CylinderGeometry(0.015, 0.015, 0.004, 18);
    encoder.rotateX(Math.PI / 2);
    encoder.translate(0, 0, side * 0.037);
    sensorParts.push(encoder);
  }

  return {
    housing: mergeParts(housingParts),
    gears: mergeParts(gearParts),
    coils: mergeParts(coilParts),
    sensors: mergeParts(sensorParts),
  };
}

// ============================================================================
// PART 2B INTERNAL: FOREARM RADIUS/ULNA SPARS & TENDON CONDUITS
// ============================================================================

export function createForearmRobotics(): {
  frame: THREE.BufferGeometry;
  pistons: THREE.BufferGeometry;
  coils: THREE.BufferGeometry;
  sensors: THREE.BufferGeometry;
} {
  const frameParts: THREE.BufferGeometry[] = [];
  const radiusSpar = makeCylinderBetween(
    new THREE.Vector3(-0.025, 0.014, 0.006),
    new THREE.Vector3(-0.258, 0.011, 0.004),
    0.0085,
    0.0068,
    14,
  );
  const ulnaSpar = makeCylinderBetween(
    new THREE.Vector3(-0.025, -0.015, -0.006),
    new THREE.Vector3(-0.258, -0.011, -0.004),
    0.009,
    0.0065,
    14,
  );
  frameParts.push(radiusSpar, ulnaSpar);

  for (const [bx, r] of [
    [-0.048, 0.032],
    [-0.105, 0.03],
    [-0.165, 0.026],
    [-0.225, 0.022],
  ] as const) {
    const rib = new THREE.CylinderGeometry(r, r, 0.008, 20);
    rib.rotateZ(Math.PI / 2);
    rib.scale(1, 1.05, 0.78);
    rib.translate(bx, 0, 0);
    frameParts.push(rib);
  }

  const pistonParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const yOff = (i - 2) * 0.0095;
    const zOff = (i % 2 === 0 ? 1 : -1) * 0.014;
    const conduit = makeCylinderBetween(
      new THREE.Vector3(-0.032, yOff * 1.15, zOff * 1.1),
      new THREE.Vector3(-0.262, yOff * 0.78, zOff * 0.72),
      0.0034,
      0.0026,
      10,
    );
    pistonParts.push(conduit);
  }

  const coilParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const cx = -0.075 - i * 0.055;
    const coil = new THREE.CylinderGeometry(0.012, 0.011, 0.024, 14);
    coil.rotateZ(Math.PI / 2);
    coil.translate(cx, 0, 0);
    coilParts.push(coil);
  }

  const sensorParts: THREE.BufferGeometry[] = [];
  const bus = new THREE.BoxGeometry(0.21, 0.004, 0.005);
  bus.translate(-0.145, 0.002, 0.021);
  sensorParts.push(bus);

  return {
    frame: mergeParts(frameParts),
    pistons: mergeParts(pistonParts),
    coils: mergeParts(coilParts),
    sensors: mergeParts(sensorParts),
  };
}

// ============================================================================
// PART 2C INTERNAL: WRIST 2-DOF GIMBAL
// ============================================================================

export function createWristRobotics(): {
  housing: THREE.BufferGeometry;
  coils: THREE.BufferGeometry;
  sensors: THREE.BufferGeometry;
} {
  const housingParts: THREE.BufferGeometry[] = [];
  const race = new THREE.CylinderGeometry(0.024, 0.025, 0.02, 22);
  race.rotateZ(Math.PI / 2);
  race.scale(1, 1.08, 0.76);
  housingParts.push(race);

  const crossPin = new THREE.CylinderGeometry(0.006, 0.006, 0.044, 14);
  housingParts.push(crossPin);

  const coilParts: THREE.BufferGeometry[] = [];
  const slipRing = new THREE.TorusGeometry(0.021, 0.0032, 10, 24);
  slipRing.rotateY(Math.PI / 2);
  slipRing.scale(1, 1.06, 0.76);
  coilParts.push(slipRing);

  const sensorParts: THREE.BufferGeometry[] = [];
  const torqueRing = new THREE.TorusGeometry(0.023, 0.0018, 8, 24);
  torqueRing.rotateY(Math.PI / 2);
  torqueRing.scale(1, 1.06, 0.76);
  torqueRing.translate(-0.007, 0, 0);
  sensorParts.push(torqueRing);

  return {
    housing: mergeParts(housingParts),
    coils: mergeParts(coilParts),
    sensors: mergeParts(sensorParts),
  };
}

// ============================================================================
// PART 3 INTERNAL: METACARPAL ENDOSKELETON & MICRO-ACTUATORS
// ============================================================================

export function createPalmRobotics(): {
  frame: THREE.BufferGeometry;
  pistons: THREE.BufferGeometry;
  coils: THREE.BufferGeometry;
  sensors: THREE.BufferGeometry;
} {
  const frameParts: THREE.BufferGeometry[] = [];
  const carpalHub = new THREE.BoxGeometry(0.024, 0.048, 0.012);
  carpalHub.translate(-0.022, 0.0, 0.0);
  frameParts.push(carpalHub);

  const fingerY = [0.029, 0.01, -0.01, -0.028];
  const fingerX = [-0.088, -0.092, -0.088, -0.08];
  for (let i = 0; i < 4; i++) {
    const ray = makeCylinderBetween(
      new THREE.Vector3(-0.026, fingerY[i] * 0.7, 0.0),
      new THREE.Vector3(fingerX[i], fingerY[i], 0.0),
      0.0042,
      0.0038,
      10,
    );
    frameParts.push(ray);
  }

  const thumbRay = makeCylinderBetween(
    new THREE.Vector3(-0.016, 0.014, -0.002),
    new THREE.Vector3(-0.032, 0.031, -0.009),
    0.0048,
    0.0042,
    10,
  );
  frameParts.push(thumbRay);

  const pistonParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const micro = makeCylinderBetween(
      new THREE.Vector3(-0.03, fingerY[i] * 0.75, 0.0045),
      new THREE.Vector3(fingerX[i] + 0.008, fingerY[i], 0.0035),
      0.0024,
      0.002,
      8,
    );
    pistonParts.push(micro);
  }

  const coilParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const coil = new THREE.CylinderGeometry(0.0048, 0.0048, 0.014, 10);
    coil.rotateZ(Math.PI / 2);
    coil.translate(-0.044, fingerY[i] * 0.85, -0.002);
    coilParts.push(coil);
  }

  const sensorParts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const pad = new THREE.BoxGeometry(0.008, 0.008, 0.004);
    pad.translate(fingerX[i] + 0.006, fingerY[i], 0.006);
    sensorParts.push(pad);
  }

  return {
    frame: mergeParts(frameParts),
    pistons: mergeParts(pistonParts),
    coils: mergeParts(coilParts),
    sensors: mergeParts(sensorParts),
  };
}

// ============================================================================
// PART 4 INTERNAL: ARTICULATED DIGIT PHALANX LINKAGE & TACTILE SENSORS
// ============================================================================

export function createDigitPhalanxRobotics(
  length: number,
  radius: number,
  isDistal: boolean,
): {
  linkage: THREE.BufferGeometry;
  sensor: THREE.BufferGeometry;
} {
  const linkParts: THREE.BufferGeometry[] = [];
  const coreR = Math.max(0.0014, radius * 0.42);
  const strut = makeCylinderBetween(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(-length * 0.92, 0, 0),
    coreR,
    coreR * 0.86,
    10,
  );
  linkParts.push(strut);

  const pin = new THREE.CylinderGeometry(coreR * 1.15, coreR * 1.15, radius * 1.05, 10);
  pin.rotateX(Math.PI / 2);
  linkParts.push(pin);

  const sensorParts: THREE.BufferGeometry[] = [];
  const tendon = makeCylinderBetween(
    new THREE.Vector3(-length * 0.08, 0, -radius * 0.42),
    new THREE.Vector3(-length * 0.86, 0, -radius * 0.36),
    Math.max(0.0008, radius * 0.16),
    Math.max(0.0008, radius * 0.14),
    8,
  );
  sensorParts.push(tendon);

  if (isDistal) {
    const tipPad = new THREE.SphereGeometry(Math.max(0.0016, radius * 0.46), 10, 8);
    tipPad.translate(-length * 0.88, 0, -radius * 0.12);
    sensorParts.push(tipPad);
  }

  return {
    linkage: mergeParts(linkParts),
    sensor: mergeParts(sensorParts),
  };
}
