import { AlertTriangle, RotateCcw, ShieldAlert } from 'lucide-react';
import { FAILURE_DEFINITIONS, FAULT_IDS } from '../../simulation/faultDefinitions';
import { useWinterStore } from '../../store/useWinterStore';

export function FailuresPanel() {
  const arm = useWinterStore((s) => s.arm);
  const setFault = useWinterStore((s) => s.setFault);
  const clearAllFaults = useWinterStore((s) => s.clearAllFaults);
  const toggleEStop = useWinterStore((s) => s.toggleEStop);

  const activeCount = FAULT_IDS.filter((id) => arm.faults[id].active).length;

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      {/* E-STOP Master Interlock */}
      <div
        className={`border p-2.5 space-y-2 ${
          arm.eStopActive
            ? 'border-[#E45B5B] bg-[#5E1111]/85'
            : 'border-[#15316B] bg-[#040C1E]'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-semibold text-[#FFE5E5]">EMERGENCY STOP INTERLOCK</span>
          <span className={arm.eStopActive ? 'text-[#E45B5B]' : 'text-[#37C98A]'}>
            {arm.eStopActive ? 'ENGAGED' : 'DISARMED'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => toggleEStop()}
          className={`w-full py-1.5 font-display text-[13px] tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer ${
            arm.eStopActive
              ? 'bg-[#37C98A] text-[#020712] font-semibold'
              : 'bg-[#B01E1E] hover:bg-[#D62828] text-white'
          }`}
        >
          <ShieldAlert className="w-4 h-4" />
          {arm.eStopActive ? 'RELEASE E-STOP' : 'ENGAGE E-STOP'}
        </button>
      </div>

      {/* Fault Summary Bar */}
      <div className="flex items-center justify-between border border-[#15316B] bg-[#040C1E] px-2.5 py-1.5">
        <span className="text-[#6F8BC4]">
          ACTIVE FAULTS: <span className="text-[#CFE0FF] font-semibold">{activeCount}</span> / 8
        </span>
        <button
          type="button"
          onClick={clearAllFaults}
          disabled={activeCount === 0}
          className="flex items-center gap-1 text-[10px] text-[#39C5F5] hover:text-white disabled:opacity-40 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" /> CLEAR ALL
        </button>
      </div>

      {/* 8 Fault Injection Switches */}
      <div className="space-y-1.5">
        {FAULT_IDS.map((fid) => {
          const def = FAILURE_DEFINITIONS[fid];
          const active = arm.faults[fid].active;
          const isCrit = def.severity === 'CRITICAL';

          return (
            <div
              key={fid}
              className={`border p-2 transition-colors ${
                active
                  ? isCrit
                    ? 'border-[#E45B5B] bg-[#5E1111]/60'
                    : 'border-[#E7B84C] bg-[#5E5A1C]/45'
                  : 'border-[#15316B] bg-[#040C1E]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <AlertTriangle
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCrit ? 'text-[#E45B5B]' : 'text-[#E7B84C]'
                    }`}
                  />
                  <span className="font-sans text-xs font-semibold text-[#EEF4FF] truncate">
                    {def.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setFault(fid, !active)}
                  className={`px-2 py-0.5 border text-[10px] uppercase shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#E45B5B] border-[#FF9B9B] text-white'
                      : 'bg-[#0A1B45] border-[#2A63D4] text-[#CFE0FF] hover:border-[#39C5F5]'
                  }`}
                >
                  {active ? 'RESOLVE' : 'INJECT'}
                </button>
              </div>
              <div className="text-[10px] text-[#6F8BC4] font-sans mt-1 leading-snug">
                {def.description}
              </div>
              <div className="text-[9px] text-[#39C5F5] mt-1">
                {def.severity} · {def.affectedComponents.join(', ')}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
