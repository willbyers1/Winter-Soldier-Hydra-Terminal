import { Pause, Play, RotateCcw } from 'lucide-react';
import {
  JOINT_CONFIGS,
  JOINT_IDS,
  POSE_PRESETS,
  type JointId,
  type PosePresetId,
} from '../../three/armConfig';
import { useWinterStore } from '../../store/useWinterStore';

const ALL_POSES: PosePresetId[] = [
  'open',
  'close',
  'fist',
  'point',
  'thumbsUp',
  'relax',
  'reset',
];

const JOINT_GROUPS = ['Arm', 'Wrist', 'Thumb', 'Index', 'Middle', 'Ring', 'Little'] as const;

export function MotionControlPanel() {
  const arm = useWinterStore((s) => s.arm);
  const applyPose = useWinterStore((s) => s.applyPose);
  const setJointTarget = useWinterStore((s) => s.setJointTarget);
  const setSpeedMultiplier = useWinterStore((s) => s.setSpeedMultiplier);
  const setMotionPaused = useWinterStore((s) => s.setMotionPaused);

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      {arm.eStopActive && (
        <div className="border border-[#E45B5B] bg-[#5E1111]/80 px-2.5 py-2 text-[#FFE5E5] text-[10px]">
          E-STOP ACTIVE: Actuator bus locked. Release E-STOP in Left Rail or Failures module to command motion.
        </div>
      )}

      {/* Hand & Arm Presets */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-[#6F8BC4]">POSE PRESETS (SIMULATED)</span>
          <span className="text-[10px] text-[#39C5F5]">ACTIVE: {arm.activePose.toUpperCase()}</span>
        </div>
        <div className="grid grid-cols-3 gap-1">
          {ALL_POSES.map((pid) => {
            const active = arm.activePose === pid;
            return (
              <button
                key={pid}
                type="button"
                disabled={arm.eStopActive}
                onClick={() => applyPose(pid)}
                className={`px-2 py-1.5 border text-[10px] uppercase cursor-pointer disabled:opacity-40 ${
                  active
                    ? 'bg-[#5E5A1C] border-[#C9BC4A] text-[#EEF4FF]'
                    : 'bg-[#06122E] border-[#15316B] text-[#CFE0FF] hover:border-[#39C5F5]'
                }`}
              >
                {POSE_PRESETS[pid].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Speed & Pause Controls */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-[#6F8BC4]">ACTUATOR SPEED</span>
          <span className="text-[#72DFFF]">{arm.speedMultiplier.toFixed(2)}x</span>
        </div>
        <input
          type="range"
          min={0.25}
          max={2.5}
          step={0.05}
          value={arm.speedMultiplier}
          onChange={(e) => setSpeedMultiplier(Number(e.target.value))}
          className="w-full accent-[#39C5F5] cursor-pointer"
        />
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setMotionPaused(!arm.motionPaused)}
            className={`flex-1 py-1 border text-[10px] flex items-center justify-center gap-1 cursor-pointer ${
              arm.motionPaused
                ? 'bg-[#5E5A1C] border-[#C9BC4A] text-[#F2EA9A]'
                : 'bg-[#0A1B45] border-[#15316B] text-[#CFE0FF]'
            }`}
          >
            {arm.motionPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
            {arm.motionPaused ? 'RESUME STREAM' : 'PAUSE STREAM'}
          </button>
          <button
            type="button"
            disabled={arm.eStopActive}
            onClick={() => applyPose('reset')}
            className="px-2.5 py-1 border border-[#15316B] bg-[#06122E] text-[#CFE0FF] hover:border-[#39C5F5] flex items-center gap-1 text-[10px] cursor-pointer disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" /> HOME
          </button>
        </div>
      </div>

      {/* Per-Joint Sliders within Anatomical Limits */}
      <div className="space-y-2">
        {JOINT_GROUPS.map((group) => {
          const jointsInGroup = JOINT_IDS.filter((id) => JOINT_CONFIGS[id].group === group);
          return (
            <div key={group} className="border border-[#15316B] bg-[#040C1E] p-2 space-y-1.5">
              <div className="text-[10px] text-[#39C5F5] font-semibold uppercase tracking-wider">
                {group} Joints
              </div>
              {jointsInGroup.map((jid: JointId) => {
                const cfg = JOINT_CONFIGS[jid];
                const jState = arm.joints[jid];
                const deg = ((jState.target * 180) / Math.PI).toFixed(0);
                return (
                  <div key={jid} className="space-y-0.5">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-[#CFE0FF]">{cfg.label}</span>
                      <span className="text-[#6F8BC4]">
                        {deg}° ({jState.motorLoad.toFixed(0)}%)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={cfg.min}
                      max={cfg.max}
                      step={0.01}
                      disabled={arm.eStopActive}
                      value={jState.target}
                      onChange={(e) => setJointTarget(jid, Number(e.target.value))}
                      className="w-full accent-[#C9BC4A] cursor-pointer disabled:opacity-40"
                    />
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
