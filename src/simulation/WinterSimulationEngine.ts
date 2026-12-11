import {
  COMPONENT_IDS,
  COMPONENT_METADATA,
  JOINT_CONFIGS,
  JOINT_IDS,
  POSE_PRESETS,
  type ComponentId,
  type JointId,
  type PosePresetId,
} from '../three/armConfig';
import { FAILURE_DEFINITIONS, FAULT_IDS } from './faultDefinitions';
import { SeededPrng } from './prng';
import type {
  ArmState,
  ComponentState,
  ComponentStatus,
  DiagnosticCheckItem,
  DiagnosticResult,
  EventCategory,
  EventSeverity,
  FailureState,
  FaultId,
  JointState,
  MotionCommand,
  SystemEvent,
  TelemetryHistoryPoint,
  TelemetrySnapshot,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function formatClock(sec: number): string {
  const s = Math.floor(sec % 60);
  const m = Math.floor((sec / 60) % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class WinterSimulationEngine {
  private prng: SeededPrng;
  private state: ArmState;
  private eventCounter = 100;
  private commandCounter = 1;
  private diagCounter = 1;
  private historyAccumulator = 0;
  private ecgPhase = 0;

  constructor(seed = 0x57533031) {
    this.prng = new SeededPrng(seed);
    this.state = this.createInitialState();
    this.seedInitialEvents();
  }

  private createInitialState(): ArmState {
    const joints = {} as Record<JointId, JointState>;
    for (const id of JOINT_IDS) {
      const cfg = JOINT_CONFIGS[id];
      joints[id] = {
        id,
        angle: cfg.defaultAngle,
        target: cfg.defaultAngle,
        velocity: 0,
        motorLoad: 6,
        temperature: 33.4 + this.prng.next() * 1.4,
      };
    }

    const components = {} as Record<ComponentId, ComponentState>;
    for (const id of COMPONENT_IDS) {
      components[id] = {
        id,
        status: 'OPERATIONAL',
        temperature: 34.0 + this.prng.next() * 1.6,
        load: 8 + Math.round(this.prng.next() * 10),
        integrity: 99.4,
        activeFaults: [],
      };
    }

    const faults = {} as Record<FaultId, FailureState>;
    for (const id of FAULT_IDS) {
      faults[id] = {
        id,
        active: false,
        triggeredAt: null,
      };
    }

    const telemetry: TelemetrySnapshot = {
      timestamp: Date.now(),
      uptimeSec: 0,
      busVoltage: 28.1,
      busCurrent: 1.85,
      powerWatts: 52.0,
      batteryPct: 94.2,
      peakTempC: 35.8,
      avgLoadPct: 9.5,
      gripForceN: 18,
      heartRateBpm: 68,
      emgDeltoidMv: 0.14,
      emgPectoralMv: 0.11,
      emgTrapeziusMv: 0.12,
      ecgSample: 0,
      connectionIntegrityPct: 99.8,
    };

    const history: TelemetryHistoryPoint[] = [];
    for (let i = 12; i >= 1; i--) {
      history.push({
        timeLabel: `-${i * 2}s`,
        powerWatts: 48 + this.prng.next() * 8,
        peakTempC: 34.8 + this.prng.next() * 1.2,
        batteryPct: 94.2 + i * 0.01,
        avgLoadPct: 8 + this.prng.next() * 4,
        heartRateBpm: 67 + this.prng.next() * 2,
      });
    }

    return {
      overallStatus: 'OPERATIONAL',
      eStopActive: false,
      motionPaused: false,
      activePose: 'relax',
      speedMultiplier: 1.0,
      joints,
      components,
      faults,
      telemetry,
      history,
      diagnosticsHistory: [],
      events: [],
      commandHistory: [],
    };
  }

  private seedInitialEvents(): void {
    const initial: Array<{
      comp: ComponentId;
      uplink: SystemEvent['uplinkStatus'];
      sev: EventSeverity;
      cat: EventCategory;
      msg: string;
    }> = [
      {
        comp: 'WS001-SHOULDER-CAP',
        uplink: 'READY',
        sev: 'INFO',
        cat: 'SYSTEM',
        msg: 'Neural shoulder socket calibration verified. Checksum OK.',
      },
      {
        comp: 'WS001-UPPER-ARM',
        uplink: 'STANDBY',
        sev: 'INFO',
        cat: 'SYSTEM',
        msg: 'Primary humeral servo rail online in low-power hold.',
      },
      {
        comp: 'WS001-ELBOW-JOINT',
        uplink: 'STANDBY',
        sev: 'INFO',
        cat: 'SYSTEM',
        msg: 'Rotary elbow damper hydraulic pressure nominal (14.2 MPa).',
      },
      {
        comp: 'WS001-FOREARM',
        uplink: 'READY',
        sev: 'INFO',
        cat: 'TELEMETRY',
        msg: 'Radial drive shaft telemetry uplink established.',
      },
      {
        comp: 'WS001-WRIST-CUFF',
        uplink: 'STANDBY',
        sev: 'INFO',
        cat: 'SYSTEM',
        msg: '2-DOF gimbal zero-point encoder synchronized.',
      },
      {
        comp: 'WS001-HAND-PALM',
        uplink: 'STANDBY',
        sev: 'INFO',
        cat: 'SYSTEM',
        msg: 'Metacarpal bus & tactile array ready for command.',
      },
      {
        comp: 'WS001-HAND-INDEX',
        uplink: 'STANDBY',
        sev: 'INFO',
        cat: 'MOTION',
        msg: 'Index digit chain homed to relaxed baseline.',
      },
      {
        comp: 'WS001-HAND-THUMB',
        uplink: 'READY',
        sev: 'INFO',
        cat: 'OPERATOR',
        msg: 'OPERATOR ADMIN-T445-A authenticated on WINTER-01 terminal.',
      },
    ];

    for (const item of initial) {
      this.pushEvent(item.cat, item.sev, item.msg, item.comp, item.uplink);
    }
  }

  private pushEvent(
    category: EventCategory,
    severity: EventSeverity,
    message: string,
    componentId?: ComponentId,
    uplinkOverride?: SystemEvent['uplinkStatus'],
  ): void {
    const meta = componentId ? COMPONENT_METADATA[componentId] : COMPONENT_METADATA['WS001-SHOULDER-CAP'];
    const uplinkStatus: SystemEvent['uplinkStatus'] =
      uplinkOverride ??
      (severity === 'CRIT' ? 'FAULT' : severity === 'WARN' ? 'WARN' : 'READY');

    const event: SystemEvent = {
      id: `EVT-${++this.eventCounter}`,
      timestamp: Date.now(),
      unitNumber: meta.unitNumber,
      path: meta.path,
      code: meta.code,
      ipAddress: meta.ipAddress,
      uplinkStatus,
      category,
      severity,
      message,
      componentId,
    };

    this.state.events = [event, ...this.state.events].slice(0, 180);
  }

  private recordCommand(
    type: MotionCommand['type'],
    summary: string,
    accepted: boolean,
    reason?: string,
  ): void {
    const cmd: MotionCommand = {
      id: `CMD-${this.commandCounter++}`,
      timestamp: Date.now(),
      type,
      summary,
      accepted,
      reason,
    };
    this.state.commandHistory = [cmd, ...this.state.commandHistory].slice(0, 50);
  }

  public getState(): ArmState {
    return this.state;
  }

  public getJointAnglesRef(): Record<JointId, JointState> {
    return this.state.joints;
  }

  public setSpeedMultiplier(speed: number): void {
    this.state.speedMultiplier = clamp(speed, 0.25, 2.5);
  }

  public setMotionPaused(paused: boolean): void {
    this.state.motionPaused = paused;
    this.pushEvent(
      'MOTION',
      'INFO',
      paused ? 'Actuator motion stream paused by operator.' : 'Actuator motion stream resumed.',
    );
  }

  public setJointTarget(jointId: JointId, targetRad: number): boolean {
    const cfg = JOINT_CONFIGS[jointId];
    const clamped = clamp(targetRad, cfg.min, cfg.max);

    if (this.state.eStopActive) {
      this.recordCommand('JOINT', `${cfg.label} -> ${clamped.toFixed(2)} rad`, false, 'E-STOP ACTIVE');
      this.pushEvent('MOTION', 'WARN', `Command rejected (${cfg.label}): E-STOP interlock active.`, cfg.componentId);
      return false;
    }

    if (
      this.state.faults.WRIST_MOTOR_FAULT.active &&
      (jointId === 'wristFlex' || jointId === 'wristRotate')
    ) {
      this.recordCommand('JOINT', `${cfg.label}`, false, 'WRIST MOTOR FAULT');
      this.pushEvent('FAULT', 'CRIT', `Wrist actuation blocked: WRIST_MOTOR_FAULT active.`, 'WS001-WRIST-CUFF');
      return false;
    }

    if (
      this.state.faults.FINGER_JAM.active &&
      (jointId.startsWith('index') || jointId.startsWith('middle'))
    ) {
      this.recordCommand('JOINT', `${cfg.label}`, false, 'FINGER JOINT JAM');
      this.pushEvent('FAULT', 'WARN', `Digit locked by FINGER_JAM on ${cfg.label}.`, cfg.componentId);
      return false;
    }

    this.state.joints[jointId].target = clamped;
    this.state.activePose = 'custom';
    this.recordCommand('JOINT', `${cfg.label} -> ${clamped.toFixed(2)} rad`, true);
    return true;
  }

  public applyPosePreset(presetId: PosePresetId): boolean {
    const preset = POSE_PRESETS[presetId];
    if (this.state.eStopActive) {
      this.recordCommand('PRESET', `Pose ${preset.label}`, false, 'E-STOP ACTIVE');
      this.pushEvent('MOTION', 'WARN', `Pose "${preset.label}" rejected: E-STOP engaged.`);
      return false;
    }

    const base = POSE_PRESETS.relax.angles;
    for (const id of JOINT_IDS) {
      const target = preset.angles[id] ?? base[id] ?? JOINT_CONFIGS[id].defaultAngle;
      if (
        this.state.faults.WRIST_MOTOR_FAULT.active &&
        (id === 'wristFlex' || id === 'wristRotate')
      ) {
        continue;
      }
      if (this.state.faults.FINGER_JAM.active && (id.startsWith('index') || id.startsWith('middle'))) {
        continue;
      }
      const cfg = JOINT_CONFIGS[id];
      this.state.joints[id].target = clamp(target, cfg.min, cfg.max);
    }

    this.state.activePose = presetId;
    this.recordCommand('PRESET', `Pose ${preset.label}`, true);
    this.pushEvent('MOTION', 'INFO', `Executed motion preset: ${preset.label.toUpperCase()}.`, 'WS001-HAND-PALM');
    return true;
  }

  public triggerEStop(active: boolean): void {
    this.state.eStopActive = active;
    if (active) {
      for (const id of JOINT_IDS) {
        this.state.joints[id].velocity = 0;
        this.state.joints[id].target = this.state.joints[id].angle;
      }
      this.recordCommand('ESTOP', 'EMERGENCY STOP ENGAGED', true);
      this.pushEvent(
        'FAULT',
        'CRIT',
        'EMERGENCY STOP ENGAGED: All actuators halted & motion bus locked.',
        'WS001-SHOULDER-CAP',
      );
    } else {
      this.recordCommand('ESTOP', 'E-STOP RELEASED', true);
      this.pushEvent(
        'SYSTEM',
        'INFO',
        'E-STOP cleared by operator. Actuator command bus unlocked.',
        'WS001-SHOULDER-CAP',
      );
    }
    this.recomputeComponentStatuses();
  }

  public setFault(faultId: FaultId, active: boolean): void {
    const current = this.state.faults[faultId];
    if (current.active === active) return;

    current.active = active;
    current.triggeredAt = active ? Date.now() : null;
    const def = FAILURE_DEFINITIONS[faultId];

    if (active) {
      this.pushEvent(
        'FAULT',
        def.severity === 'CRITICAL' ? 'CRIT' : 'WARN',
        `FAULT INJECTED [${def.name}]: ${def.description}`,
        def.affectedComponents[0],
      );
      if (faultId === 'BATTERY_CRITICAL') {
        this.state.telemetry.batteryPct = Math.min(this.state.telemetry.batteryPct, 11.4);
      }
    } else {
      this.pushEvent(
        'SYSTEM',
        'INFO',
        `Fault cleared [${def.name}]. Subsystem recovering to nominal envelope.`,
        def.affectedComponents[0],
      );
      if (faultId === 'BATTERY_CRITICAL' && this.state.telemetry.batteryPct < 30) {
        this.state.telemetry.batteryPct = 78.5;
      }
    }

    this.recomputeComponentStatuses();
  }

  public clearAllFaults(): void {
    for (const id of FAULT_IDS) {
      this.state.faults[id].active = false;
      this.state.faults[id].triggeredAt = null;
    }
    if (this.state.telemetry.batteryPct < 30) {
      this.state.telemetry.batteryPct = 88.0;
    }
    this.recomputeComponentStatuses();
    this.pushEvent('SYSTEM', 'INFO', 'All simulated faults cleared by operator.');
  }

  public resetSimulation(): void {
    const prevCounter = this.eventCounter;
    this.prng = new SeededPrng(0x57533031);
    this.state = this.createInitialState();
    this.eventCounter = prevCounter;
    this.seedInitialEvents();
    this.recordCommand('RESET', 'Full simulation reset', true);
    this.pushEvent('SYSTEM', 'INFO', 'Simulation state reset to baseline calibration.');
  }

  public runDiagnostics(scope = 'FULL INTEGRITY'): DiagnosticResult {
    const checks: DiagnosticCheckItem[] = [];
    const faults = this.state.faults;
    const t = this.state.telemetry;

    // 1. Connection Integrity
    if (faults.COMM_FAILURE.active || faults.SENSOR_DISCONNECT.active) {
      checks.push({
        subsystem: 'CONNECTION INTEGRITY',
        status: faults.COMM_FAILURE.active ? 'CRIT' : 'WARN',
        detail: faults.COMM_FAILURE.active
          ? `Uplink packet loss >40% (${t.connectionIntegrityPct.toFixed(1)}% integrity)`
          : 'Tactile sensor bus degraded on hand array',
      });
    } else {
      checks.push({
        subsystem: 'CONNECTION INTEGRITY',
        status: 'OK',
        detail: `Uplink nominal (${t.connectionIntegrityPct.toFixed(1)}% integrity)`,
      });
    }

    // 2. Thermal Variance
    if (faults.MOTOR_OVERHEAT.active || t.peakTempC > 65) {
      checks.push({
        subsystem: 'TEMPERATURE VARIANCE',
        status: 'CRIT',
        detail: `Actuator peak ${t.peakTempC.toFixed(1)}°C exceeds thermal threshold`,
      });
    } else if (t.peakTempC > 48) {
      checks.push({
        subsystem: 'TEMPERATURE VARIANCE',
        status: 'WARN',
        detail: `Elevated actuator thermal load (${t.peakTempC.toFixed(1)}°C)`,
      });
    } else {
      checks.push({
        subsystem: 'TEMPERATURE VARIANCE',
        status: 'OK',
        detail: `Thermal envelope balanced (${t.peakTempC.toFixed(1)}°C peak)`,
      });
    }

    // 3. Actuator & Joint Kinematics
    if (this.state.eStopActive || faults.WRIST_MOTOR_FAULT.active) {
      checks.push({
        subsystem: 'ACTUATOR SERVO BUS',
        status: 'CRIT',
        detail: this.state.eStopActive
          ? 'E-STOP interlock engaged; actuator bridge disabled'
          : 'Wrist gimbal encoder fault detected',
      });
    } else if (faults.FINGER_JAM.active || faults.EXCESSIVE_GRIP.active) {
      checks.push({
        subsystem: 'ACTUATOR SERVO BUS',
        status: faults.EXCESSIVE_GRIP.active ? 'CRIT' : 'WARN',
        detail: faults.EXCESSIVE_GRIP.active
          ? `Grip torque overload (${t.gripForceN.toFixed(0)} N)`
          : 'Index/middle PIP tendon bind detected',
      });
    } else {
      checks.push({
        subsystem: 'ACTUATOR SERVO BUS',
        status: 'OK',
        detail: 'All 20 DOF joint encoders tracking within 0.01 rad tolerance',
      });
    }

    // 4. Power & Battery Cell
    if (faults.BATTERY_CRITICAL.active || t.batteryPct < 15) {
      checks.push({
        subsystem: 'POWER & CELL RESERVE',
        status: 'CRIT',
        detail: `Critical bus voltage sag (${t.busVoltage.toFixed(1)} V / ${t.batteryPct.toFixed(1)}%)`,
      });
    } else {
      checks.push({
        subsystem: 'POWER & CELL RESERVE',
        status: 'OK',
        detail: `Bus stable at ${t.busVoltage.toFixed(1)} V (${t.batteryPct.toFixed(1)}% reserve)`,
      });
    }

    // 5. Mechanical Integrity
    if (faults.MECH_INTEGRITY_WARN.active) {
      checks.push({
        subsystem: 'STRUCTURAL CHASSIS',
        status: 'WARN',
        detail: 'Harmonic fastener variance detected in deltoid/forearm shell',
      });
    } else {
      checks.push({
        subsystem: 'STRUCTURAL CHASSIS',
        status: 'OK',
        detail: 'Titanium-composite shell resonance within baseline',
      });
    }

    const hasCrit = checks.some((c) => c.status === 'CRIT');
    const hasWarn = checks.some((c) => c.status === 'WARN');
    const overallStatus: DiagnosticResult['overallStatus'] = hasCrit
      ? 'CRITICAL'
      : hasWarn
        ? 'WARNING'
        : 'OPERATIONAL';

    const result: DiagnosticResult = {
      id: `DIAG-${this.diagCounter++}`,
      timestamp: Date.now(),
      scope,
      overallStatus,
      checks,
    };

    this.state.diagnosticsHistory = [result, ...this.state.diagnosticsHistory].slice(0, 20);
    this.pushEvent(
      'DIAGNOSTIC',
      hasCrit ? 'CRIT' : hasWarn ? 'WARN' : 'INFO',
      `Diagnostic [${scope}] complete -> OVERALL RESULT: ${overallStatus}`,
    );
    return result;
  }

  /**
   * Fixed-step simulation update (typically dt = 0.02 s at 50 Hz).
   */
  public tick(dt: number): void {
    const safeDt = clamp(dt, 0.001, 0.1);
    const faults = this.state.faults;
    const t = this.state.telemetry;
    t.uptimeSec += safeDt;

    let totalVelocity = 0;
    let totalLoad = 0;
    let peakTemp = 30;
    let fingerFlexSum = 0;

    for (const id of JOINT_IDS) {
      const cfg = JOINT_CONFIGS[id];
      const j = this.state.joints[id];

      const jammed =
        this.state.eStopActive ||
        this.state.motionPaused ||
        (faults.WRIST_MOTOR_FAULT.active && (id === 'wristFlex' || id === 'wristRotate')) ||
        (faults.FINGER_JAM.active && (id.startsWith('index') || id.startsWith('middle')));

      if (jammed) {
        j.velocity = 0;
      } else {
        const diff = j.target - j.angle;
        const maxStep = cfg.maxSpeed * this.state.speedMultiplier * safeDt;
        const desiredVel = clamp(diff / safeDt, -cfg.maxSpeed * this.state.speedMultiplier, cfg.maxSpeed * this.state.speedMultiplier);
        j.velocity = desiredVel;
        if (Math.abs(diff) <= maxStep) {
          j.angle = j.target;
          j.velocity = 0;
        } else {
          j.angle = clamp(j.angle + Math.sign(diff) * maxStep, cfg.min, cfg.max);
        }
      }

      const speedNorm = Math.abs(j.velocity) / cfg.maxSpeed;
      const jamBoost =
        faults.FINGER_JAM.active && (id.startsWith('index') || id.startsWith('middle')) ? 54 : 0;
      const gripBoost = faults.EXCESSIVE_GRIP.active && cfg.componentId.startsWith('WS001-HAND') ? 45 : 0;
      const targetLoad = clamp(
        6 + speedNorm * 68 + Math.abs(j.angle) * 7 + jamBoost + gripBoost + this.prng.signed() * 1.2,
        2,
        100,
      );
      j.motorLoad += (targetLoad - j.motorLoad) * clamp(safeDt * 6, 0, 1);

      const overheatBoost =
        faults.MOTOR_OVERHEAT.active &&
        (cfg.componentId === 'WS001-ELBOW-JOINT' || cfg.componentId === 'WS001-UPPER-ARM')
          ? 48
          : 0;
      const ambient = 31.5;
      const eqTemp = ambient + j.motorLoad * 0.24 + overheatBoost;
      j.temperature += (eqTemp - j.temperature) * clamp(safeDt * 0.85, 0, 1);

      totalVelocity += speedNorm;
      totalLoad += j.motorLoad;
      if (j.temperature > peakTemp) peakTemp = j.temperature;

      if (cfg.componentId.startsWith('WS001-HAND') && id !== 'thumbCmc') {
        fingerFlexSum += Math.max(0, j.angle);
      }
    }

    const avgLoad = totalLoad / JOINT_IDS.length;
    const motionActivity = clamp(totalVelocity / 4, 0, 1.5);

    // Electrical model: P = V * I
    const baseCurrent = 1.6;
    const activeCurrent = (avgLoad / 100) * 14.5 + motionActivity * 5.2;
    const faultCurrent =
      (faults.MOTOR_OVERHEAT.active ? 4.4 : 0) + (faults.EXCESSIVE_GRIP.active ? 8.5 : 0);
    t.busCurrent = Number((baseCurrent + activeCurrent + faultCurrent + this.prng.signed() * 0.12).toFixed(2));

    const batteryPenalty = faults.BATTERY_CRITICAL.active ? 7.2 : 0;
    const sag = (t.busCurrent * 0.085) + batteryPenalty;
    t.busVoltage = Number(clamp(28.4 - sag + this.prng.signed() * 0.06, 16.5, 29.0).toFixed(2));
    t.powerWatts = Number((t.busVoltage * t.busCurrent).toFixed(1));

    const drainRate = (t.powerWatts / 2500) * (faults.BATTERY_CRITICAL.active ? 0.35 : 0.03);
    t.batteryPct = Number(clamp(t.batteryPct - drainRate * safeDt, 4.0, 100).toFixed(2));

    // Grip force (Newtons)
    const baseGrip = fingerFlexSum * 19.5;
    const gripFaultBoost = faults.EXCESSIVE_GRIP.active ? 540 : 0;
    t.gripForceN = Number(clamp(12 + baseGrip + gripFaultBoost + this.prng.signed() * 2.5, 0, 920).toFixed(1));

    // Biometrics: EMG & ECG coupled to effort and faults
    const effort = clamp(motionActivity * 0.85 + (avgLoad / 100) * 0.65, 0, 1.8);
    t.emgDeltoidMv = Number(clamp(0.12 + effort * 1.45 + this.prng.signed() * 0.06, 0.02, 2.8).toFixed(3));
    t.emgPectoralMv = Number(clamp(0.09 + effort * 1.1 + this.prng.signed() * 0.05, 0.02, 2.4).toFixed(3));
    t.emgTrapeziusMv = Number(clamp(0.1 + effort * 1.25 + this.prng.signed() * 0.05, 0.02, 2.5).toFixed(3));

    const hasCritFault = this.hasCriticalFault();
    const targetBpm =
      68 +
      effort * 28 +
      (hasCritFault ? 26 : 0) +
      (this.state.eStopActive ? 18 : 0);
    t.heartRateBpm = Number(
      (t.heartRateBpm + (targetBpm - t.heartRateBpm) * clamp(safeDt * 1.6, 0, 1)).toFixed(1),
    );

    // Synthetic P-QRS-T cardiac waveform phase
    const beatsPerSec = t.heartRateBpm / 60;
    this.ecgPhase = (this.ecgPhase + beatsPerSec * safeDt) % 1;
    t.ecgSample = this.computeEcgWave(this.ecgPhase) + this.prng.signed() * 0.02;

    t.peakTempC = Number(peakTemp.toFixed(1));
    t.avgLoadPct = Number(avgLoad.toFixed(1));
    t.connectionIntegrityPct = Number(
      clamp(
        99.8 -
          (faults.COMM_FAILURE.active ? 44.5 : 0) -
          (faults.SENSOR_DISCONNECT.active ? 14.2 : 0) +
          this.prng.signed() * 0.25,
        12,
        100,
      ).toFixed(1),
    );
    t.timestamp = Date.now();

    // Update component telemetry
    this.recomputeComponentStatuses();

    this.historyAccumulator += safeDt;
    if (this.historyAccumulator >= 1.5) {
      this.historyAccumulator = 0;
      this.state.history = [
        ...this.state.history.slice(-29),
        {
          timeLabel: formatClock(t.uptimeSec),
          powerWatts: t.powerWatts,
          peakTempC: t.peakTempC,
          batteryPct: t.batteryPct,
          avgLoadPct: t.avgLoadPct,
          heartRateBpm: t.heartRateBpm,
        },
      ];
    }
  }

  private computeEcgWave(p: number): number {
    // Clean P-QRS-T synthetic curve over phase [0, 1)
    if (p > 0.1 && p < 0.18) {
      return 0.16 * Math.sin(((p - 0.1) / 0.08) * Math.PI); // P wave
    }
    if (p >= 0.22 && p < 0.25) {
      return -0.18 * ((p - 0.22) / 0.03); // Q dip
    }
    if (p >= 0.25 && p < 0.29) {
      const x = (p - 0.25) / 0.04;
      return x < 0.5 ? 1.1 * (x * 2) : 1.1 * (1 - (x - 0.5) * 2); // R spike
    }
    if (p >= 0.29 && p < 0.33) {
      return -0.24 * Math.sin(((p - 0.29) / 0.04) * Math.PI); // S dip
    }
    if (p >= 0.42 && p < 0.56) {
      return 0.26 * Math.sin(((p - 0.42) / 0.14) * Math.PI); // T wave
    }
    return 0;
  }

  public hasCriticalFault(): boolean {
    return FAULT_IDS.some(
      (id) => this.state.faults[id].active && FAILURE_DEFINITIONS[id].severity === 'CRITICAL',
    );
  }

  private recomputeComponentStatuses(): void {
    const faults = this.state.faults;
    let anyWarn = false;
    let anyCrit = this.state.eStopActive || this.hasCriticalFault();

    for (const compId of COMPONENT_IDS) {
      const comp = this.state.components[compId];
      const activeFaults: FaultId[] = [];
      let compTemp = 33.8;
      let compLoad = 7;
      let matchingJoints = 0;

      for (const jId of JOINT_IDS) {
        if (JOINT_CONFIGS[jId].componentId === compId) {
          compTemp = Math.max(compTemp, this.state.joints[jId].temperature);
          compLoad += this.state.joints[jId].motorLoad;
          matchingJoints++;
        }
      }
      if (matchingJoints > 0) {
        compLoad = compLoad / matchingJoints;
      } else {
        compLoad = this.state.telemetry.avgLoadPct * 0.85;
        compTemp = this.state.telemetry.peakTempC * 0.92;
      }

      for (const fId of FAULT_IDS) {
        if (faults[fId].active && FAILURE_DEFINITIONS[fId].affectedComponents.includes(compId)) {
          activeFaults.push(fId);
        }
      }

      let status: ComponentStatus = 'OPERATIONAL';
      if (this.state.eStopActive) {
        status = 'OFFLINE';
      }
      if (activeFaults.some((f) => FAILURE_DEFINITIONS[f].severity === 'CRITICAL')) {
        status = 'CRITICAL';
        anyCrit = true;
      } else if (activeFaults.length > 0) {
        status = 'WARNING';
        anyWarn = true;
      }

      comp.activeFaults = activeFaults;
      comp.status = status;
      comp.temperature = Number(compTemp.toFixed(1));
      comp.load = Number(clamp(compLoad, 0, 100).toFixed(1));
      comp.integrity = faults.MECH_INTEGRITY_WARN.active && activeFaults.includes('MECH_INTEGRITY_WARN')
        ? 74.5
        : activeFaults.length > 0
          ? 86.2
          : 99.6;
    }

    // Invariant: while any critical fault or E-STOP is active, overall status NEVER shows OPERATIONAL
    if (anyCrit) {
      this.state.overallStatus = 'CRITICAL';
    } else if (anyWarn) {
      this.state.overallStatus = 'WARNING';
    } else {
      this.state.overallStatus = 'OPERATIONAL';
    }
  }
}
