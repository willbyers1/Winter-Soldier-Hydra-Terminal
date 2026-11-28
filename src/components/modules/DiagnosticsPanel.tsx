import { useState } from 'react';
import { Activity, CheckCircle2 } from 'lucide-react';
import { useWinterStore } from '../../store/useWinterStore';

const SCOPES = [
  'FULL INTEGRITY',
  'ACTUATOR SERVO BUS',
  'POWER & CELL RESERVE',
  'NEURAL UPLINK & SENSORS',
];

export function DiagnosticsPanel() {
  const arm = useWinterStore((s) => s.arm);
  const runDiagnostics = useWinterStore((s) => s.runDiagnostics);
  const [selectedScope, setSelectedScope] = useState(SCOPES[0]);

  const latest = arm.diagnosticsHistory[0];

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-2">
        <div className="text-[10px] text-[#6F8BC4]">DIAGNOSTIC PROCEDURE SCOPE</div>
        <select
          value={selectedScope}
          onChange={(e) => setSelectedScope(e.target.value)}
          className="w-full bg-[#06122E] border border-[#15316B] px-2 py-1.5 text-[11px] text-[#CFE0FF]"
        >
          {SCOPES.map((sc) => (
            <option key={sc} value={sc}>
              {sc}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => runDiagnostics(selectedScope)}
          className="w-full py-2 bg-[#1F56E6] hover:bg-[#2868E8] text-white font-display text-[13px] tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer"
        >
          <Activity className="w-4 h-4" /> EXECUTE DIAGNOSTIC TEST
        </button>
      </div>

      {/* Latest Report */}
      {latest ? (
        <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between border-b border-[#15316B] pb-1">
            <span className="text-[#72DFFF]">{latest.id} // {latest.scope}</span>
            <span
              className={
                latest.overallStatus === 'CRITICAL'
                  ? 'text-[#E45B5B] font-bold'
                  : latest.overallStatus === 'WARNING'
                    ? 'text-[#E7B84C] font-bold'
                    : 'text-[#37C98A] font-bold'
              }
            >
              {latest.overallStatus}
            </span>
          </div>

          {latest.checks.map((c) => (
            <div key={c.subsystem} className="bg-[#06122E] border border-[#15316B] p-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[#CFE0FF]">
                  <span
                    className={
                      c.status === 'CRIT'
                        ? 'text-[#E45B5B]'
                        : c.status === 'WARN'
                          ? 'text-[#E7B84C]'
                          : 'text-[#37C98A]'
                    }
                  >
                    [{c.status}]
                  </span>{' '}
                  {c.subsystem}
                </span>
              </div>
              <div className="text-[10px] text-[#6F8BC4] mt-0.5">{c.detail}</div>
            </div>
          ))}

          <div className="pt-1 text-[11px] font-semibold">
            OVERALL RESULT:{' '}
            <span
              className={
                latest.overallStatus === 'CRITICAL'
                  ? 'text-[#E45B5B]'
                  : latest.overallStatus === 'WARNING'
                    ? 'text-[#E7B84C]'
                    : 'text-[#37C98A]'
              }
            >
              {latest.overallStatus}
            </span>
          </div>
        </div>
      ) : (
        <div className="border border-[#15316B] bg-[#040C1E] p-4 text-center text-[#6F8BC4]">
          <CheckCircle2 className="w-5 h-5 mx-auto mb-1 text-[#39C5F5]" />
          Run a diagnostic test to inspect subsystem integrity against live telemetry.
        </div>
      )}

      {/* History */}
      {arm.diagnosticsHistory.length > 1 && (
        <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-1">
          <div className="text-[10px] text-[#6F8BC4]">RECENT RUN HISTORY</div>
          {arm.diagnosticsHistory.slice(1, 6).map((item) => (
            <div key={item.id} className="flex items-center justify-between text-[10px] py-0.5 border-b border-[#15316B]/50">
              <span>{item.id} · {item.scope}</span>
              <span
                className={
                  item.overallStatus === 'CRITICAL'
                    ? 'text-[#E45B5B]'
                    : item.overallStatus === 'WARNING'
                      ? 'text-[#E7B84C]'
                      : 'text-[#37C98A]'
                }
              >
                {item.overallStatus}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
