import { ChevronDown, ChevronUp, Cpu, ListFilter, Radio, ShieldAlert, User } from 'lucide-react';
import type { ModuleId } from '../simulation/types';
import { useWinterStore } from '../store/useWinterStore';

const MODULE_ITEMS: Array<{ id: ModuleId; label: string; code: string; desc: string }> = [
  { id: 'overview', label: 'Overview', code: 'MOD-00', desc: 'Asset WS-001 operational summary' },
  { id: 'mechanical', label: 'Mechanical Analysis', code: 'MOD-01', desc: 'Hierarchy, STL pipeline & structural inspection' },
  { id: 'motion', label: 'Motion Control', code: 'MOD-02', desc: '20-DOF joint sliders, wrist & hand presets' },
  { id: 'diagnostics', label: 'Diagnostics', code: 'MOD-03', desc: 'Subsystem verification & integrity suite' },
  { id: 'telemetry', label: 'Telemetry', code: 'MOD-04', desc: 'Thermal, bus power & load trend graphs' },
  { id: 'failures', label: 'Failure Simulation', code: 'MOD-05', desc: 'Inject faults & test E-STOP interlocks' },
  { id: 'logs', label: 'System Logs', code: 'MOD-06', desc: 'Filterable event archive & JSON/CSV export' },
  { id: 'configuration', label: 'Configuration', code: 'MOD-07', desc: 'Defaults, telemetry rate, audio & reset' },
];

export function SystemBar() {
  const session = useWinterStore((s) => s.session);
  const arm = useWinterStore((s) => s.arm);
  const activeModule = useWinterStore((s) => s.activeModule);
  const applicationsOpen = useWinterStore((s) => s.applicationsOpen);
  const renderMode = useWinterStore((s) => s.renderMode);
  const telemetryStreamActive = useWinterStore((s) => s.telemetryStreamActive);

  const toggleApplications = useWinterStore((s) => s.toggleApplications);
  const setActiveModule = useWinterStore((s) => s.setActiveModule);
  const toggleTelemetryStream = useWinterStore((s) => s.toggleTelemetryStream);
  const setBottomTab = useWinterStore((s) => s.setBottomTab);
  const toggleBottomMonitor = useWinterStore((s) => s.toggleBottomMonitor);

  const isCritical = arm.overallStatus === 'CRITICAL' || arm.eStopActive;
  const activeFaultCount = Object.values(arm.faults).filter((f) => f.active).length;

  return (
    <header className="relative z-40 h-[44px] shrink-0 bg-[#040C1E] border-b border-[#15316B] flex items-stretch justify-between text-[11px] font-mono-tabular select-none">
      {/* Left: Applications + System Status */}
      <div className="flex items-stretch min-w-0">
        <div className="relative flex items-stretch">
          <button
            type="button"
            onClick={() => toggleApplications()}
            aria-expanded={applicationsOpen}
            className={`px-3.5 flex items-center gap-2 font-display text-[14px] font-semibold tracking-[0.12em] uppercase border-r border-[#15316B] transition-colors cursor-pointer whitespace-nowrap ${
              applicationsOpen
                ? 'bg-[#1F56E6]/40 text-[#EEF4FF]'
                : 'bg-[#06122E] text-[#CFE0FF] hover:bg-[#0A1B45]'
            }`}
          >
            {applicationsOpen ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#39C5F5]" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-[#39C5F5]" />
            )}
            <span>APPLICATIONS</span>
          </button>

          {applicationsOpen && (
            <div className="absolute top-full left-0 w-[320px] bg-[#06122E] border border-[#2A63D4] shadow-[0_12px_32px_rgba(0,0,0,0.8)] z-50">
              <div className="px-3 py-1.5 bg-[#0A1B45] border-b border-[#15316B] text-[10px] tracking-[0.18em] text-[#6F8BC4] uppercase">
                WINTER-01 // {session.classification}
              </div>
              <div className="divide-y divide-[#15316B]/60">
                {MODULE_ITEMS.map((item) => {
                  const isActive = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveModule(item.id)}
                      className={`w-full text-left px-3 py-2 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#5E5A1C]/65 text-[#EEF4FF] border-l-2 border-[#C9BC4A]'
                          : 'hover:bg-[#0F2760]/70 text-[#CFE0FF]'
                      }`}
                    >
                      <div>
                        <div className="font-display text-[12px] font-semibold tracking-wider uppercase">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-[#6F8BC4]">{item.desc}</div>
                      </div>
                      <span className="text-[10px] text-[#39C5F5] shrink-0">{item.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* SRC Alert / Nominal Cell */}
        <button
          type="button"
          onClick={() => setActiveModule('failures')}
          title="View Fault & Integrity Status"
          className={`px-3.5 flex items-center gap-2 border-r border-[#15316B] text-left transition-colors cursor-pointer whitespace-nowrap ${
            isCritical
              ? 'bg-[#8E1616] text-[#FFE8E8] ws-blink-warning'
              : 'bg-[#081A45] text-[#CFE0FF] hover:bg-[#0D255E]'
          }`}
        >
          {isCritical && <ShieldAlert className="w-3.5 h-3.5 shrink-0" />}
          <span className="text-[10px] opacity-75">WS01:</span>
          <span className="font-semibold tracking-wider">
            {arm.eStopActive ? 'E-STOP HALT' : isCritical ? `CRIT (${activeFaultCount})` : 'NOMINAL'}
          </span>
        </button>

        {/* Compact Active Pose Chip */}
        <button
          type="button"
          onClick={() => setActiveModule('motion')}
          className="hidden sm:flex items-center gap-1.5 px-3 border-r border-[#15316B] bg-[#06122E] hover:bg-[#0A1B45] text-[10px] text-[#6F8BC4] hover:text-[#CFE0FF] cursor-pointer whitespace-nowrap"
        >
          <span>POSE:</span>
          <span className="text-[#CFE0FF] font-semibold">{arm.activePose.toUpperCase()}</span>
        </button>
      </div>

      {/* Right: Mode, Operator, Telemetry Toggle & Logs */}
      <div className="flex items-stretch">
        <div className="hidden lg:flex items-center gap-2 px-3 border-l border-[#15316B] bg-[#050E24] text-[10px] text-[#6F8BC4]">
          <Cpu className="w-3.5 h-3.5 text-[#39C5F5]" />
          <span className="text-[#CFE0FF]">{renderMode.toUpperCase()}</span>
        </div>

        <div className="hidden md:flex items-center gap-1.5 px-3 border-l border-[#15316B] bg-[#050E24] text-[10px] text-[#CFE0FF]">
          <User className="w-3.5 h-3.5 text-[#39C5F5]" />
          <span>{session.operatorId}</span>
        </div>

        <button
          type="button"
          onClick={toggleTelemetryStream}
          className="px-3 flex items-center gap-1.5 border-l border-[#15316B] bg-[#06122E] hover:bg-[#0D255E] cursor-pointer whitespace-nowrap"
          title="Toggle Live Telemetry Stream"
        >
          <Radio
            className={`w-3.5 h-3.5 ${
              telemetryStreamActive ? 'text-[#39C5F5]' : 'text-[#64748B]'
            }`}
          />
          <span className="font-display text-[11px] tracking-wider uppercase">
            TELEMETRY:{' '}
            <span className={telemetryStreamActive ? 'text-[#39C5F5]' : 'text-[#E7B84C]'}>
              {telemetryStreamActive ? 'ON' : 'PAUSED'}
            </span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            toggleBottomMonitor(true);
            setBottomTab('events');
          }}
          title="Open System Logs"
          className="px-3 flex items-center justify-center border-l border-[#15316B] bg-[#06122E] hover:bg-[#0D255E] text-[#6F8BC4] hover:text-[#39C5F5] cursor-pointer"
        >
          <ListFilter className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
}
