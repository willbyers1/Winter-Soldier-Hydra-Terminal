import { useState } from 'react';
import {
  Eye,
  Focus,
  Grid,
  Keyboard,
  Layers,
  Lock,
  MousePointer,
  RotateCcw,
  Ruler,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import {
  CAMERA_PRESETS,
  JOINT_CONFIGS,
  POSE_PRESETS,
  type CameraPresetId,
  type PosePresetId,
} from '../three/armConfig';
import { useWinterStore } from '../store/useWinterStore';

export function LeftToolRail() {
  const toolMode = useWinterStore((s) => s.toolMode);
  const isolated = useWinterStore((s) => s.isolated);
  const explodeFactor = useWinterStore((s) => s.explodeFactor);
  const cameraLocked = useWinterStore((s) => s.cameraLocked);
  const showGrid = useWinterStore((s) => s.showGrid);
  const viewMenuOpen = useWinterStore((s) => s.viewMenuOpen);
  const inputConsoleOpen = useWinterStore((s) => s.inputConsoleOpen);
  const cameraPreset = useWinterStore((s) => s.cameraPreset);
  const arm = useWinterStore((s) => s.arm);

  const setToolMode = useWinterStore((s) => s.setToolMode);
  const toggleIsolate = useWinterStore((s) => s.toggleIsolate);
  const toggleExplode = useWinterStore((s) => s.toggleExplode);
  const toggleViewMenu = useWinterStore((s) => s.toggleViewMenu);
  const setCameraPreset = useWinterStore((s) => s.setCameraPreset);
  const resetCamera = useWinterStore((s) => s.resetCamera);
  const toggleCameraLock = useWinterStore((s) => s.toggleCameraLock);
  const toggleGrid = useWinterStore((s) => s.toggleGrid);
  const toggleInputConsole = useWinterStore((s) => s.toggleInputConsole);
  const toggleEStop = useWinterStore((s) => s.toggleEStop);
  const applyPose = useWinterStore((s) => s.applyPose);
  const setJointTarget = useWinterStore((s) => s.setJointTarget);

  const [cmdInput, setCmdInput] = useState('');
  const [cmdFeedback, setCmdFeedback] = useState<string | null>(null);

  const handleConsoleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = cmdInput.trim().toLowerCase();
    if (!raw) return;

    const poseAliases: Record<string, PosePresetId> = {
      open: 'open',
      close: 'close',
      fist: 'fist',
      point: 'point',
      thumbsup: 'thumbsUp',
      'thumbs up': 'thumbsUp',
      relax: 'relax',
      reset: 'reset',
    };

    if (raw === 'estop' || raw === 'halt') {
      toggleEStop(true);
      setCmdFeedback('E-STOP ENGAGED');
      setCmdInput('');
      return;
    }
    if (raw === 'clear' || raw === 'resume') {
      toggleEStop(false);
      setCmdFeedback('E-STOP CLEARED');
      setCmdInput('');
      return;
    }

    if (poseAliases[raw]) {
      const ok = applyPose(poseAliases[raw]);
      setCmdFeedback(ok ? `POSE -> ${raw.toUpperCase()}` : 'REJECTED: E-STOP ACTIVE');
      setCmdInput('');
      return;
    }

    const parts = raw.split(/\s+/);
    if (parts.length === 2) {
      const jointMatch = Object.keys(JOINT_CONFIGS).find(
        (k) => k.toLowerCase() === parts[0],
      ) as keyof typeof JOINT_CONFIGS | undefined;
      const val = Number(parts[1]);
      if (jointMatch && Number.isFinite(val)) {
        const ok = setJointTarget(jointMatch, val);
        setCmdFeedback(ok ? `${jointMatch} -> ${val.toFixed(2)} rad` : 'BLOCKED BY INTERLOCK');
        setCmdInput('');
        return;
      }
    }

    setCmdFeedback('Try: open | fist | point | relax | elbowFlex -0.6 | estop');
  };

  const tileBase =
    'w-[54px] h-[44px] border flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer select-none px-1';

  return (
    <aside className="relative z-20 w-[66px] shrink-0 hidden md:flex flex-col items-center justify-between py-2 bg-[#030A18]/85 border-r border-[#15316B] select-none">
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={() => setToolMode('select')}
          title="Select Component Mode"
          className={`${tileBase} ${
            toolMode === 'select'
              ? 'bg-[#5E5A1C]/90 border-[#C9BC4A] text-[#F2EA9A]'
              : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
          }`}
        >
          <MousePointer className="w-3.5 h-3.5" />
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            SELECT
          </span>
        </button>

        <button
          type="button"
          onClick={toggleIsolate}
          title="Isolate Selected Component"
          className={`${tileBase} ${
            isolated
              ? 'bg-[#2868E8] border-[#72DFFF] text-white'
              : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
          }`}
        >
          <Focus className="w-3.5 h-3.5" />
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            ISOLATE
          </span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => toggleViewMenu()}
            title="Camera Angle Presets"
            className={`${tileBase} ${
              viewMenuOpen
                ? 'bg-[#1F56E6] border-[#72DFFF] text-white'
                : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
              VIEW
            </span>
          </button>

          {viewMenuOpen && (
            <div className="absolute left-[60px] top-0 w-[160px] bg-[#06122E] border border-[#39C5F5] shadow-xl z-40">
              <div className="px-2 py-1 bg-[#0A1B45] border-b border-[#15316B] text-[9px] font-mono-tabular text-[#6F8BC4]">
                CAMERA PRESETS
              </div>
              {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((pid) => (
                <button
                  key={pid}
                  type="button"
                  onClick={() => setCameraPreset(pid)}
                  className={`w-full text-left px-2.5 py-1.5 text-[11px] font-mono-tabular transition-colors cursor-pointer ${
                    cameraPreset === pid
                      ? 'bg-[#5E5A1C]/75 text-[#EEF4FF]'
                      : 'text-[#CFE0FF] hover:bg-[#1F56E6]/40'
                  }`}
                >
                  {CAMERA_PRESETS[pid].label}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setToolMode(toolMode === 'measure' ? 'select' : 'measure')}
          title="Measure 3D Distance"
          className={`${tileBase} ${
            toolMode === 'measure'
              ? 'bg-[#2868E8] border-[#72DFFF] text-white'
              : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            MEASURE
          </span>
        </button>

        <button
          type="button"
          onClick={toggleExplode}
          title="Explode Arm Assembly"
          className={`${tileBase} ${
            explodeFactor > 0.1
              ? 'bg-[#2868E8] border-[#72DFFF] text-white'
              : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            EXPLODE
          </span>
        </button>

        <button
          type="button"
          onClick={resetCamera}
          title="Reset Camera to Default Side View"
          className={`${tileBase} bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            RESET
          </span>
        </button>

        <button
          type="button"
          onClick={toggleCameraLock}
          title="Lock / Unlock Camera Orbit"
          className={`${tileBase} ${
            cameraLocked
              ? 'bg-[#3573ED] border-[#72DFFF] text-white'
              : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
          }`}
        >
          {cameraLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            {cameraLocked ? 'LOCKED' : 'LOCK'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleGrid}
          title="Toggle Viewport Grid"
          className={`${tileBase} ${
            showGrid
              ? 'bg-[#0E2B6E] border-[#2A63D4] text-[#CFE0FF]'
              : 'bg-[#06122E] border-[#15316B] text-[#6F8BC4]'
          } hover:border-[#39C5F5]`}
        >
          <Grid className="w-3.5 h-3.5" />
          <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
            GRID
          </span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => toggleInputConsole()}
            title="Open Motion Command Console"
            className={`${tileBase} ${
              inputConsoleOpen
                ? 'bg-[#3573ED] border-[#72DFFF] text-white'
                : 'bg-[#091940]/90 border-[#1B4296] text-[#9AC0FF] hover:border-[#39C5F5]'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
              INPUT
            </span>
          </button>

          {inputConsoleOpen && (
            <div className="absolute left-[60px] -top-12 w-[280px] bg-[#06122E] border border-[#39C5F5] p-2.5 shadow-2xl z-40">
              <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[#39C5F5] mb-1.5">
                <span>COMMAND CONSOLE</span>
                <button
                  type="button"
                  onClick={() => toggleInputConsole(false)}
                  className="text-[#6F8BC4] hover:text-white cursor-pointer"
                >
                  CLOSE
                </button>
              </div>
              <form onSubmit={handleConsoleSubmit} className="flex gap-1.5">
                <input
                  type="text"
                  value={cmdInput}
                  onChange={(e) => setCmdInput(e.target.value)}
                  placeholder="open | fist | elbowFlex -0.8"
                  className="flex-1 bg-[#020712] border border-[#15316B] px-2 py-1 text-[11px] font-mono-tabular text-[#CFE0FF] focus:outline-none focus:border-[#39C5F5]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 bg-[#1F56E6] text-white text-[10px] font-mono-tabular uppercase cursor-pointer"
                >
                  EXEC
                </button>
              </form>
              <div className="flex flex-wrap gap-1 mt-2">
                {(['open', 'fist', 'point', 'thumbsUp', 'relax'] as PosePresetId[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => applyPose(p)}
                    className="px-1.5 py-0.5 bg-[#0A1B45] border border-[#15316B] hover:border-[#39C5F5] text-[10px] font-mono-tabular text-[#CFE0FF] cursor-pointer"
                  >
                    {POSE_PRESETS[p].label}
                  </button>
                ))}
              </div>
              {cmdFeedback && (
                <div className="mt-1.5 text-[10px] font-mono-tabular text-[#C9BC4A]">
                  {cmdFeedback}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom E-STOP button */}
      <button
        type="button"
        onClick={() => toggleEStop()}
        title="Emergency Stop All Actuators"
        className={`${tileBase} ${
          arm.eStopActive
            ? 'bg-[#D62828] border-[#FF9B9B] text-white ws-blink-warning'
            : 'bg-[#941A1A] border-[#D64545] text-[#FFE5E5] hover:bg-[#B01E1E]'
        }`}
      >
        <ShieldAlert className="w-3.5 h-3.5" />
        <span className="font-display text-[8px] font-semibold tracking-wider uppercase">
          {arm.eStopActive ? 'E-STOP ON' : 'E-STOP'}
        </span>
      </button>
    </aside>
  );
}
