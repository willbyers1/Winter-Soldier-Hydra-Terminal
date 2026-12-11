import { describe, expect, it } from 'vitest';
import {
  ARM_DIMENSIONS_M,
  COMPONENT_IDS,
  COMPONENT_METADATA,
  JOINT_CONFIGS,
  JOINT_IDS,
} from '../three/armConfig';
import { FAULT_IDS } from '../simulation/faultDefinitions';
import { WinterSimulationEngine } from '../simulation/WinterSimulationEngine';

describe('WS-001 Arm Config & Hierarchy Invariants', () => {
  it('defines all 12 expected WS001 component nodes and 20 articulated joints', () => {
    expect(COMPONENT_IDS).toHaveLength(12);
    expect(JOINT_IDS).toHaveLength(20);
    for (const id of COMPONENT_IDS) {
      expect(id.startsWith('WS001-')).toBe(true);
      expect(COMPONENT_METADATA[id].serial).toContain('WS001');
    }
    expect(ARM_DIMENSIONS_M.shoulderToElbow).toBeCloseTo(0.3488, 3);
    expect(ARM_DIMENSIONS_M.elbowToWrist).toBeCloseTo(0.239, 3);
  });

  it('clamps joint targets strictly within anatomical limits', () => {
    const engine = new WinterSimulationEngine(42);
    const cfg = JOINT_CONFIGS.elbowFlex;
    engine.setJointTarget('elbowFlex', -99);
    expect(engine.getState().joints.elbowFlex.target).toBe(cfg.min);

    engine.setJointTarget('elbowFlex', 99);
    expect(engine.getState().joints.elbowFlex.target).toBe(cfg.max);
  });
});

describe('WinterSimulationEngine State, Faults & E-STOP', () => {
  it('applies pose presets and drives joint angles smoothly on tick', () => {
    const engine = new WinterSimulationEngine(101);
    const accepted = engine.applyPosePreset('fist');
    expect(accepted).toBe(true);
    expect(engine.getState().activePose).toBe('fist');

    for (let i = 0; i < 60; i++) {
      engine.tick(0.02);
    }

    expect(engine.getState().joints.indexMcp.angle).toBeGreaterThan(1.1);
    expect(engine.getState().telemetry.gripForceN).toBeGreaterThan(100);
  });

  it('rejects new motion commands while E-STOP is active and freezes actuators', () => {
    const engine = new WinterSimulationEngine(101);
    engine.triggerEStop(true);
    expect(engine.getState().eStopActive).toBe(true);
    expect(engine.getState().overallStatus).toBe('CRITICAL');
    expect(engine.getState().overallStatus).not.toBe('OPERATIONAL');

    const okPreset = engine.applyPosePreset('open');
    const okJoint = engine.setJointTarget('wristFlex', 0.5);
    expect(okPreset).toBe(false);
    expect(okJoint).toBe(false);
  });

  it('never reports OPERATIONAL while any critical fault is active and recovers on clear', () => {
    const engine = new WinterSimulationEngine(77);
    for (const faultId of FAULT_IDS) {
      engine.setFault(faultId, true);
      engine.tick(0.02);
      if (engine.hasCriticalFault()) {
        expect(engine.getState().overallStatus).toBe('CRITICAL');
        expect(engine.getState().overallStatus).not.toBe('OPERATIONAL');
      }
      engine.setFault(faultId, false);
    }
    engine.clearAllFaults();
    engine.tick(0.02);
    expect(engine.getState().overallStatus).toBe('OPERATIONAL');
  });

  it('computes P = V * I consistently and flags faults in diagnostics', () => {
    const engine = new WinterSimulationEngine(99);
    engine.setFault('MOTOR_OVERHEAT', true);
    for (let i = 0; i < 40; i++) engine.tick(0.02);

    const t = engine.getState().telemetry;
    expect(t.powerWatts).toBeCloseTo(t.busVoltage * t.busCurrent, 0);

    const diag = engine.runDiagnostics('FULL INTEGRITY');
    expect(diag.overallStatus).toBe('CRITICAL');
    expect(diag.checks.some((c) => c.status === 'CRIT')).toBe(true);
  });
});
