# Simulation Engine Specification

- **Step Rate**: Fixed 50 Hz (`dt = 0.02 s`).
- **Kinematics**: 20-DOF joints (`shoulderPitch/Roll`, `elbowFlex`, `wristFlex/Rotate`, `thumbCmc/Mcp/Ip`, `index/middle/ring/little Mcp/Pip/Dip`) clamped strictly to `JOINT_CONFIGS` min/max radians.
- **Electrical & Thermal**:
  - `busCurrent` scales with motor velocity + average joint load + fault current.
  - `busVoltage` sags proportionally to current draw and `BATTERY_CRITICAL` fault state.
  - `powerWatts = busVoltage * busCurrent`.
  - First-order thermal model heats toward `ambient + load * 0.24 + overheatBoost`.
- **Biometrics**:
  - 3-channel EMG (`deltoid`, `pectoral`, `trapezius`) scales with commanded motion effort + seeded PRNG micro-noise.
  - Heart rate (`BPM`) tracks effort and spikes on critical faults or E-STOP.
- **Safety Invariants**:
  - While `eStopActive` or any `CRITICAL` fault is active, `overallStatus` never reports `OPERATIONAL`.
  - `E-STOP` rejects all new pose and joint commands until explicitly released.
