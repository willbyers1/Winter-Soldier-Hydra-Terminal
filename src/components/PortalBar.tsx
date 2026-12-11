import { Layers, RotateCcw } from 'lucide-react';
import { POSE_PRESETS, type PosePresetId } from '../three/armConfig';
import type { ModuleId } from '../simulation/types';
import { useWinterStore } from '../store/useWinterStore';

const MODULE_TITLES: Record<ModuleId, string> = {
  overview: 'SYSTEM OVERVIEW PORTAL > ASSET WS-001',
  mechanical: 'MECHANICAL ANALYSIS PORTAL > ASSET WS-001',
  motion: 'MOTION CONTROL PORTAL > ASSET WS-001',
  diagnostics: 'SUBSYSTEM DIAGNOSTICS PORTAL > ASSET WS-001',
  telemetry: 'LIVE TELEMETRY PORTAL > ASSET WS-001',
  failures: 'FAILURE SIMULATION PORTAL > ASSET WS-001',
  logs: 'SYSTEM LOG ARCHIVE PORTAL > ASSET WS-001',
  configuration: 'TERMINAL CONFIGURATION PORTAL > ASSET WS-001',
};

const QUICK_POSES: PosePresetId[] = ['relax', 'open', 'fist', 'point', 'thumbsUp'];

export function PortalBar() {
  const activeModule = useWinterStore((s) => s.activeModule);
  const arm = useWinterStore((s) => s.arm);
  const applyPose = useWinterStore((s) => s.applyPose);

  return (
    <div className="h-[30px] shrink-0 bg-[#051029] border-b border-[#1D48A8]/70 px-3 flex items-center justify-between gap-4 select-none">
      <div className="flex items-center gap-2 min-w-0">
        <Layers className="w-3.5 h-3.5 text-[#72DFFF] shrink-0" />
        <h1 className="font-display text-[12px] font-semibold tracking-[0.14em] uppercase text-[#DCE9FF] truncate">
          {MODULE_TITLES[activeModule]}
        </h1>
      </div>

      <div className="hidden md:flex items-center gap-1 text-[10px] font-mono-tabular shrink-0">
        <span className="text-[#6F8BC4] mr-1">POSE:</span>
        {QUICK_POSES.map((p) => {
          const active = arm.activePose === p;
          return (
            <button
              key={p}
              type="button"
              onClick={() => applyPose(p)}
              disabled={arm.eStopActive}
              className={`px-2 py-0.5 border text-[10px] uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap ${
                active
                  ? 'bg-[#5E5A1C] border-[#C9BC4A] text-[#EEF4FF]'
                  : 'bg-[#06122E] border-[#15316B] text-[#CFE0FF] hover:border-[#39C5F5]'
              }`}
            >
              {POSE_PRESETS[p].label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => applyPose('reset')}
          disabled={arm.eStopActive}
          title="Reset Arm Pose"
          className="px-1.5 py-0.5 border border-[#15316B] bg-[#06122E] hover:border-[#39C5F5] text-[#6F8BC4] hover:text-[#CFE0FF] cursor-pointer disabled:opacity-40"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
