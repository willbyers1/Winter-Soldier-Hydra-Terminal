import { useWinterStore } from '../../store/useWinterStore';

export function OverviewPanel() {
  const arm = useWinterStore((s) => s.arm);
  const session = useWinterStore((s) => s.session);
  const setActiveModule = useWinterStore((s) => s.setActiveModule);
  const setRenderMode = useWinterStore((s) => s.setRenderMode);

  const activeFaults = Object.values(arm.faults).filter((f) => f.active).length;

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-1.5">
        <div className="text-[10px] text-[#39C5F5] font-semibold">ASSET WS-001 // DOSSIER</div>
        <div className="text-[#EEF4FF] font-sans text-xs font-medium">
          Winter Soldier Left Cybernetic Prosthetic Arm
        </div>
        <p className="text-[#6F8BC4] font-sans text-[11px] leading-snug">
          Titanium-composite segmented armor shell over 20-DOF hydraulic-servo endoskeleton.
          Operator {session.operatorId} ({session.classification}).
        </p>
        <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px]">
          <div className="bg-[#06122E] border border-[#15316B] p-1.5">
            <div className="text-[#6F8BC4]">SYSTEM STATUS</div>
            <div
              className={`font-semibold ${
                arm.overallStatus === 'CRITICAL'
                  ? 'text-[#E45B5B]'
                  : arm.overallStatus === 'WARNING'
                    ? 'text-[#E7B84C]'
                    : 'text-[#37C98A]'
              }`}
            >
              {arm.overallStatus}
            </div>
          </div>
          <div className="bg-[#06122E] border border-[#15316B] p-1.5">
            <div className="text-[#6F8BC4]">ACTIVE FAULTS</div>
            <div className="text-[#CFE0FF] font-semibold">{activeFaults}</div>
          </div>
        </div>
      </div>

      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-1.5">
        <div className="text-[10px] text-[#6F8BC4]">QUICK VISUALIZATION MODES</div>
        <div className="grid grid-cols-2 gap-1">
          {(['xray', 'exterior', 'realistic', 'internal', 'wireframe'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setRenderMode(m)}
              className="px-2 py-1 border border-[#15316B] bg-[#06122E] hover:border-[#39C5F5] text-left uppercase text-[10px] cursor-pointer"
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-1.5">
        <div className="text-[10px] text-[#6F8BC4]">TERMINAL MODULES</div>
        <div className="grid grid-cols-2 gap-1">
          {(
            [
              ['mechanical', 'Mechanical'],
              ['motion', 'Motion Control'],
              ['diagnostics', 'Diagnostics'],
              ['telemetry', 'Telemetry'],
              ['failures', 'Failures'],
              ['logs', 'System Logs'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveModule(id)}
              className="px-2 py-1 border border-[#15316B] bg-[#0A1B45] hover:border-[#C9BC4A] text-left text-[10px] text-[#CFE0FF] cursor-pointer"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="border border-[#15316B] bg-[#030A1A] p-2 text-[9px] text-[#4B6599] font-sans leading-snug">
        Unofficial fictional engineering simulation terminal. Not affiliated with Marvel or Disney.
        All biometric values are deterministic simulation outputs.
      </div>
    </div>
  );
}

export function SystemLogsModulePanel() {
  const arm = useWinterStore((s) => s.arm);
  const logSearch = useWinterStore((s) => s.logSearch);
  const setLogSearch = useWinterStore((s) => s.setLogSearch);
  const logSeverityFilter = useWinterStore((s) => s.logSeverityFilter);
  const setLogSeverityFilter = useWinterStore((s) => s.setLogSeverityFilter);
  const toggleBottomMonitor = useWinterStore((s) => s.toggleBottomMonitor);
  const setBottomTab = useWinterStore((s) => s.setBottomTab);

  const countInfo = arm.events.filter((e) => e.severity === 'INFO').length;
  const countWarn = arm.events.filter((e) => e.severity === 'WARN').length;
  const countCrit = arm.events.filter((e) => e.severity === 'CRIT').length;

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      <div className="grid grid-cols-3 gap-1.5">
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">INFO</div>
          <div className="text-sm font-semibold text-[#39C5F5]">{countInfo}</div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">WARN</div>
          <div className="text-sm font-semibold text-[#E7B84C]">{countWarn}</div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">CRIT</div>
          <div className="text-sm font-semibold text-[#E45B5B]">{countCrit}</div>
        </div>
      </div>

      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-2">
        <div className="text-[10px] text-[#6F8BC4]">ARCHIVE FILTER</div>
        <input
          type="text"
          value={logSearch}
          onChange={(e) => setLogSearch(e.target.value)}
          placeholder="Search unit, path, or message..."
          className="w-full bg-[#020712] border border-[#15316B] px-2 py-1 text-[11px] text-[#CFE0FF]"
        />
        <div className="grid grid-cols-4 gap-1">
          {(['ALL', 'INFO', 'WARN', 'CRIT'] as const).map((sev) => (
            <button
              key={sev}
              type="button"
              onClick={() => setLogSeverityFilter(sev)}
              className={`py-1 border text-[10px] cursor-pointer ${
                logSeverityFilter === sev
                  ? 'bg-[#5E5A1C] border-[#C9BC4A] text-white'
                  : 'bg-[#06122E] border-[#15316B] text-[#CFE0FF]'
              }`}
            >
              {sev}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            toggleBottomMonitor(true);
            setBottomTab('events');
          }}
          className="w-full py-1.5 bg-[#1F56E6] text-white text-[10px] uppercase cursor-pointer"
        >
          FOCUS FULL LOG TABLE BELOW
        </button>
      </div>
    </div>
  );
}
