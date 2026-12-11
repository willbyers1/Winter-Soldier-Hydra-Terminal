import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useWinterStore } from '../../store/useWinterStore';

export function TelemetryPanel() {
  const arm = useWinterStore((s) => s.arm);
  const t = arm.telemetry;

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      {/* Numeric Matrix */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">BATTERY RESERVE</div>
          <div className="text-base font-semibold text-[#C9BC4A]">{t.batteryPct.toFixed(1)}%</div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">POWER DRAW</div>
          <div className="text-base font-semibold text-[#72DFFF]">{t.powerWatts.toFixed(1)} W</div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">AVG MOTOR LOAD</div>
          <div className="text-base font-semibold text-[#39C5F5]">{t.avgLoadPct.toFixed(1)}%</div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">PEAK TEMP</div>
          <div
            className={`text-base font-semibold ${
              t.peakTempC > 65 ? 'text-[#E45B5B]' : 'text-[#37C98A]'
            }`}
          >
            {t.peakTempC.toFixed(1)} °C
          </div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">GRIP FORCE</div>
          <div className="text-base font-semibold text-[#CFE0FF]">{t.gripForceN.toFixed(0)} N</div>
        </div>
        <div className="border border-[#15316B] bg-[#040C1E] p-2">
          <div className="text-[9px] text-[#6F8BC4]">UPLINK INTEGRITY</div>
          <div className="text-base font-semibold text-[#37C98A]">
            {t.connectionIntegrityPct.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Slow Trend Chart: Power & Load (Recharts) */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2">
        <div className="text-[10px] text-[#6F8BC4] mb-1">POWER DRAW TREND (W)</div>
        <div className="h-[115px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={arm.history}>
              <XAxis dataKey="timeLabel" tick={{ fill: '#6F8BC4', fontSize: 9 }} />
              <YAxis tick={{ fill: '#6F8BC4', fontSize: 9 }} width={30} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#06122E',
                  borderColor: '#39C5F5',
                  fontSize: '10px',
                }}
              />
              <Line
                type="monotone"
                dataKey="powerWatts"
                stroke="#39C5F5"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Slow Trend Chart: Temperature & Heart Rate */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2">
        <div className="text-[10px] text-[#6F8BC4] mb-1">THERMAL (°C) &amp; CARDIAC (BPM)</div>
        <div className="h-[115px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={arm.history}>
              <XAxis dataKey="timeLabel" tick={{ fill: '#6F8BC4', fontSize: 9 }} />
              <YAxis tick={{ fill: '#6F8BC4', fontSize: 9 }} width={30} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#06122E',
                  borderColor: '#C9BC4A',
                  fontSize: '10px',
                }}
              />
              <Line
                type="monotone"
                dataKey="peakTempC"
                stroke="#E7B84C"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="heartRateBpm"
                stroke="#37C98A"
                strokeWidth={1.5}
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
