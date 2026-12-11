# WINTER-01 System Architecture

## Core Separation of Concerns
1. **Pure TypeScript Simulation (`src/simulation/`)**: Zero React imports. `WinterSimulationEngine` steps at 50 Hz (`tick(0.02)`) using a seeded Mulberry32 PRNG.
2. **Imperative 3D Read Loop (`src/three/WinterArmModel.tsx`)**: `@react-three/fiber` `useFrame` reads mutable `simEngine.getJointAnglesRef()` directly at 60 fps and damps explode/camera transitions—zero React re-renders during motion.
3. **Throttled UI Store (`src/store/useWinterStore.ts`)**: Zustand publishes snapshots at `config.telemetryRateHz` (`10 / 20 / 30 Hz`) for tabular readouts, registries, and Recharts trend views.
4. **Canvas 2D Waveform Loop (`src/components/SubjectAnalysisDock.tsx`)**: Draws ECG, 3-channel EMG, bus V/A, and power traces in `requestAnimationFrame` (~30 fps) directly from `simEngine.getState().telemetry`.
