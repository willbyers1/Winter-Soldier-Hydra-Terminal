import type { FailureDefinition, FaultId } from './types';

export const FAILURE_DEFINITIONS: Record<FaultId, FailureDefinition> = {
  MOTOR_OVERHEAT: {
    id: 'MOTOR_OVERHEAT',
    name: 'Motor Overheating',
    severity: 'CRITICAL',
    affectedComponents: ['WS001-ELBOW-JOINT', 'WS001-UPPER-ARM'],
    description: 'Primary elbow/bicep actuator exceeds 78°C thermal ceiling.',
    effectSummary: 'Elevates actuator temperature, increases current draw, and triggers thermal derating.',
  },
  BATTERY_CRITICAL: {
    id: 'BATTERY_CRITICAL',
    name: 'Battery Critical',
    severity: 'CRITICAL',
    affectedComponents: ['WS001-UPPER-ARM', 'WS001-FOREARM'],
    description: 'Internal solid-state cell pack voltage sag below 21.5 V threshold.',
    effectSummary: 'Drops reserve charge below 12%, induces bus voltage sag and elevated heart rate.',
  },
  FINGER_JAM: {
    id: 'FINGER_JAM',
    name: 'Finger Joint Jam',
    severity: 'WARNING',
    affectedComponents: ['WS001-HAND-INDEX', 'WS001-HAND-MIDDLE'],
    description: 'Mechanical binding detected in index/middle PIP tendon linkage.',
    effectSummary: 'Locks index & middle phalanges and spikes finger servo load.',
  },
  SENSOR_DISCONNECT: {
    id: 'SENSOR_DISCONNECT',
    name: 'Sensor Disconnection',
    severity: 'WARNING',
    affectedComponents: ['WS001-HAND-PALM', 'WS001-HAND-THUMB'],
    description: 'Tactile pressure array & hall-effect feedback dropout on hand bus.',
    effectSummary: 'Degrades connection integrity and introduces telemetry sensor warning.',
  },
  COMM_FAILURE: {
    id: 'COMM_FAILURE',
    name: 'Communication Failure',
    severity: 'CRITICAL',
    affectedComponents: ['WS001-SHOULDER-CAP', 'WS001-WRIST-CUFF'],
    description: 'Neural-bridge uplink packet loss exceeds 40% across shoulder bus.',
    effectSummary: 'Drops PARAM status offline/critical and spikes subject cardiac response.',
  },
  EXCESSIVE_GRIP: {
    id: 'EXCESSIVE_GRIP',
    name: 'Excessive Grip Force',
    severity: 'CRITICAL',
    affectedComponents: ['WS001-HAND-PALM', 'WS001-HAND-INDEX', 'WS001-HAND-MIDDLE', 'WS001-HAND-RING'],
    description: 'Clamping force exceeds 680 N structural safety envelope.',
    effectSummary: 'Surges hand motor current, elevates grip readout, and flags palm/digit warning.',
  },
  WRIST_MOTOR_FAULT: {
    id: 'WRIST_MOTOR_FAULT',
    name: 'Wrist Motor Fault',
    severity: 'CRITICAL',
    affectedComponents: ['WS001-WRIST-CUFF'],
    description: '2-DOF gimbal encoder desynchronization on pronation drive ring.',
    effectSummary: 'Inhibits wrist actuation and marks wrist gimbal assembly CRITICAL.',
  },
  MECH_INTEGRITY_WARN: {
    id: 'MECH_INTEGRITY_WARN',
    name: 'Mechanical Integrity Warning',
    severity: 'WARNING',
    affectedComponents: ['WS001-SHOULDER-CAP', 'WS001-FOREARM'],
    description: 'Micro-fracture resonance detected in shoulder/forearm armor fasteners.',
    effectSummary: 'Reduces component structural integrity percentage and logs inspection warning.',
  },
};

export const FAULT_IDS = Object.keys(FAILURE_DEFINITIONS) as FaultId[];
