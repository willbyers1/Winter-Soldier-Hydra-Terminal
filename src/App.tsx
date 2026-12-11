import { useEffect } from 'react';
import { BootSequence } from './components/BootSequence';
import { BottomBar } from './components/BottomBar';
import { BottomMonitor } from './components/BottomMonitor';
import { LeftToolRail } from './components/LeftToolRail';
import { ModulePanelHost } from './components/modules/ModulePanelHost';
import { PortalBar } from './components/PortalBar';
import { RightModeTabs } from './components/RightModeTabs';
import { SubjectAnalysisDock } from './components/SubjectAnalysisDock';
import { SystemBar } from './components/SystemBar';
import { useWinterStore } from './store/useWinterStore';
import { WinterArmViewport } from './three/WinterArmScene';

export default function App() {
  const telemetryRateHz = useWinterStore((s) => s.config.telemetryRateHz);
  const telemetryStreamActive = useWinterStore((s) => s.telemetryStreamActive);
  const uiDensity = useWinterStore((s) => s.config.uiDensity);
  const stepSimulation = useWinterStore((s) => s.stepSimulation);
  const publishSnapshot = useWinterStore((s) => s.publishSnapshot);

  // Fixed 50 Hz physics / kinematics simulation tick
  useEffect(() => {
    const id = window.setInterval(() => {
      stepSimulation(0.02);
    }, 20);
    return () => window.clearInterval(id);
  }, [stepSimulation]);

  // Throttled Zustand UI snapshot publication at configured telemetry rate
  useEffect(() => {
    if (!telemetryStreamActive) return;
    const intervalMs = Math.round(1000 / telemetryRateHz);
    const id = window.setInterval(() => {
      publishSnapshot();
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [telemetryRateHz, telemetryStreamActive, publishSnapshot]);

  return (
    <div
      className={`w-screen h-screen overflow-hidden bg-[#020712] text-[#CFE0FF] flex flex-col ${
        uiDensity === 'compact' ? 'text-[11px]' : 'text-[12px]'
      }`}
    >
      <BootSequence />
      <SystemBar />
      <PortalBar />

      {/* Main Workspace Row */}
      <main className="flex-1 min-h-0 flex items-stretch overflow-hidden relative">
        <LeftToolRail />
        <ModulePanelHost />
        <WinterArmViewport />
        <RightModeTabs />
        <SubjectAnalysisDock />
      </main>

      <BottomMonitor />
      <BottomBar />
    </div>
  );
}
