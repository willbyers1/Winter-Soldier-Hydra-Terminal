import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useWinterStore } from '../../store/useWinterStore';
import { ConfigurationPanel } from './ConfigurationPanel';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { FailuresPanel } from './FailuresPanel';
import { MechanicalPanel } from './MechanicalPanel';
import { MotionControlPanel } from './MotionControlPanel';
import { OverviewPanel, SystemLogsModulePanel } from './OverviewAndLogsPanel';
import { TelemetryPanel } from './TelemetryPanel';

const PANEL_LABELS = {
  overview: 'OVERVIEW',
  mechanical: 'MECHANICAL INSPECTOR',
  motion: 'MOTION CONTROL',
  diagnostics: 'DIAGNOSTICS',
  telemetry: 'TELEMETRY',
  failures: 'FAILURE SIMULATION',
  logs: 'SYSTEM LOGS',
  configuration: 'CONFIGURATION',
} as const;

export function ModulePanelHost() {
  const activeModule = useWinterStore((s) => s.activeModule);
  // Keep drawer collapsed on default Mechanical launch so center viewport stays unobstructed like hydra-portal.png
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (activeModule !== 'mechanical') {
      setDrawerOpen(true);
    }
  }, [activeModule]);

  if (!drawerOpen) {
    return (
      <div className="relative z-20 flex items-start py-2 pl-1">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="px-1.5 py-2 bg-[#06122E]/90 border border-[#1D48A8] hover:border-[#72DFFF] text-[#72DFFF] flex flex-col items-center gap-1.5 cursor-pointer"
          title={`Open ${PANEL_LABELS[activeModule]}`}
        >
          <ChevronRight className="w-3 h-3" />
          <SlidersHorizontal className="w-3 h-3" />
          <span
            className="font-display text-[9px] tracking-[0.16em] uppercase"
            style={{ writingMode: 'vertical-rl' }}
          >
            INSPECTOR
          </span>
        </button>
      </div>
    );
  }

  return (
    <aside className="relative z-20 w-[285px] xl:w-[305px] shrink-0 h-full bg-[#06122E]/96 border-r border-[#1D48A8] flex flex-col overflow-hidden">
      <div className="h-[30px] shrink-0 bg-[#0A1B45] border-b border-[#1D48A8] px-2.5 flex items-center justify-between">
        <span className="font-display text-[12px] font-semibold tracking-[0.14em] uppercase text-[#72DFFF]">
          {PANEL_LABELS[activeModule]}
        </span>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="text-[#6F8BC4] hover:text-white p-0.5 cursor-pointer"
          title="Collapse Module Drawer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto ws-scrollbar p-2.5">
        {activeModule === 'overview' && <OverviewPanel />}
        {activeModule === 'mechanical' && <MechanicalPanel />}
        {activeModule === 'motion' && <MotionControlPanel />}
        {activeModule === 'diagnostics' && <DiagnosticsPanel />}
        {activeModule === 'telemetry' && <TelemetryPanel />}
        {activeModule === 'failures' && <FailuresPanel />}
        {activeModule === 'logs' && <SystemLogsModulePanel />}
        {activeModule === 'configuration' && <ConfigurationPanel />}
      </div>
    </aside>
  );
}
