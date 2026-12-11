import { useEffect, useRef, useState } from 'react';
import { simEngine, useWinterStore } from '../store/useWinterStore';

const BUFFER_LEN = 240; // ~8 seconds at 30fps

export function SubjectAnalysisDock() {
  const subjectDockOpen = useWinterStore((s) => s.subjectDockOpen);
  const armStatus = useWinterStore((s) => s.arm.overallStatus);
  const selectedComponent = useWinterStore((s) => s.selectedComponent);
  const telemetryStreamActive = useWinterStore((s) => s.telemetryStreamActive);
  const selectComponent = useWinterStore((s) => s.selectComponent);
  const setActiveModule = useWinterStore((s) => s.setActiveModule);

  const [activeMarker, setActiveMarker] = useState<'arm' | 'shoulder' | 'heart' | 'chest'>('arm');
  const [imgError, setImgError] = useState(false);

  const ecgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const emgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const busCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pwrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const hrValueRef = useRef<HTMLSpanElement | null>(null);
  const emgValueRef = useRef<HTMLSpanElement | null>(null);
  const busValueRef = useRef<HTMLSpanElement | null>(null);
  const pwrValueRef = useRef<HTMLSpanElement | null>(null);
  const battValueRef = useRef<HTMLSpanElement | null>(null);

  const buffersRef = useRef({
    ecg: new Float32Array(BUFFER_LEN),
    emgD: new Float32Array(BUFFER_LEN),
    emgP: new Float32Array(BUFFER_LEN),
    emgT: new Float32Array(BUFFER_LEN),
    volt: new Float32Array(BUFFER_LEN),
    curr: new Float32Array(BUFFER_LEN),
    pwr: new Float32Array(BUFFER_LEN),
  });

  useEffect(() => {
    if (!subjectDockOpen) return;
    let rafId = 0;
    let lastDraw = 0;

    const pushSample = (arr: Float32Array, val: number) => {
      arr.copyWithin(0, 1);
      arr[arr.length - 1] = val;
    };

    const drawGrid = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#030A1A';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(31, 86, 230, 0.2)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 24) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 14) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
        ctx.stroke();
      }
    };

    const drawTrace = (
      ctx: CanvasRenderingContext2D,
      arr: Float32Array,
      w: number,
      h: number,
      minVal: number,
      maxVal: number,
      color: string,
    ) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let i = 0; i < arr.length; i++) {
        const x = (i / (arr.length - 1)) * w;
        const norm = (arr[i] - minVal) / (maxVal - minVal || 1);
        const y = h - 4 - Math.max(0, Math.min(1, norm)) * (h - 8);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    };

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      if (now - lastDraw < 33) return; // ~30 fps
      lastDraw = now;

      const state = simEngine.getState();
      const t = state.telemetry;
      const bufs = buffersRef.current;

      if (telemetryStreamActive) {
        pushSample(bufs.ecg, t.ecgSample);
        pushSample(bufs.emgD, t.emgDeltoidMv);
        pushSample(bufs.emgP, t.emgPectoralMv);
        pushSample(bufs.emgT, t.emgTrapeziusMv);
        pushSample(bufs.volt, t.busVoltage);
        pushSample(bufs.curr, t.busCurrent);
        pushSample(bufs.pwr, t.powerWatts);
      }

      if (hrValueRef.current) hrValueRef.current.textContent = `${Math.round(t.heartRateBpm)} BPM`;
      if (emgValueRef.current)
        emgValueRef.current.textContent = `${t.emgDeltoidMv.toFixed(2)} mV`;
      if (busValueRef.current)
        busValueRef.current.textContent = `${t.busVoltage.toFixed(1)}V / ${t.busCurrent.toFixed(1)}A`;
      if (pwrValueRef.current) pwrValueRef.current.textContent = `${t.powerWatts.toFixed(0)} W`;
      if (battValueRef.current) battValueRef.current.textContent = `${t.batteryPct.toFixed(1)}%`;

      const ecgCtx = ecgCanvasRef.current?.getContext('2d');
      if (ecgCtx && ecgCanvasRef.current) {
        const { width, height } = ecgCanvasRef.current;
        drawGrid(ecgCtx, width, height);
        drawTrace(
          ecgCtx,
          bufs.ecg,
          width,
          height,
          -0.35,
          1.2,
          state.overallStatus === 'CRITICAL' ? '#E45B5B' : '#37C98A',
        );
      }

      const emgCtx = emgCanvasRef.current?.getContext('2d');
      if (emgCtx && emgCanvasRef.current) {
        const { width, height } = emgCanvasRef.current;
        drawGrid(emgCtx, width, height);
        drawTrace(emgCtx, bufs.emgT, width, height, 0, 2.6, '#6F8BC4');
        drawTrace(emgCtx, bufs.emgP, width, height, 0, 2.6, '#C9BC4A');
        drawTrace(emgCtx, bufs.emgD, width, height, 0, 2.6, '#39C5F5');
      }

      const busCtx = busCanvasRef.current?.getContext('2d');
      if (busCtx && busCanvasRef.current) {
        const { width, height } = busCanvasRef.current;
        drawGrid(busCtx, width, height);
        drawTrace(busCtx, bufs.volt, width, height, 15, 31, '#39C5F5');
        drawTrace(busCtx, bufs.curr, width, height, 0, 25, '#E7B84C');
      }

      const pwrCtx = pwrCanvasRef.current?.getContext('2d');
      if (pwrCtx && pwrCanvasRef.current) {
        const { width, height } = pwrCanvasRef.current;
        drawGrid(pwrCtx, width, height);
        drawTrace(pwrCtx, bufs.pwr, width, height, 0, 750, '#72DFFF');
      }
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [subjectDockOpen, telemetryStreamActive]);

  const armState = useWinterStore((s) => s.arm);

  if (!subjectDockOpen) return null;

  const armColor =
    armStatus === 'CRITICAL' ? '#E45B5B' : armStatus === 'WARNING' ? '#E7B84C' : '#39C5F5';

  const markerInfo = {
    arm: 'WS-001 LEFT PROSTHETIC // TIT-ALLOY',
    shoulder: 'SOCKET INTERFACE // DELTOID MOUNT',
    heart: `CARDIAC SYNC // ${Math.round(armState.telemetry.heartRateBpm)} BPM`,
    chest: `EMG BRIDGE // ${armState.telemetry.emgPectoralMv.toFixed(2)} mV`,
  }[activeMarker];

  const jointLoadBars = [
    { label: 'SHD', val: armState.components['WS001-SHOULDER-CAP'].load },
    { label: 'ELB', val: armState.components['WS001-ELBOW-JOINT'].load },
    { label: 'WRS', val: armState.components['WS001-WRIST-CUFF'].load },
    { label: 'HND', val: armState.components['WS001-HAND-PALM'].load },
  ];

  return (
    <aside className="hidden lg:flex w-[308px] xl:w-[324px] shrink-0 h-full bg-[#06122E] border-l border-[#1A3F8F] flex-col overflow-hidden select-none z-20">
      {/* Dock Header */}
      <div className="h-[28px] shrink-0 bg-[#0A1B45] border-b border-[#1D48A8] px-3 flex items-center justify-between">
        <span className="font-display text-[13px] font-semibold tracking-[0.14em] uppercase text-[#DCE9FF]">
          SUBJECT ANALYSIS // WS-001
        </span>
        <span
          className={`text-[10px] font-mono-tabular px-1.5 py-0.5 border ${
            armStatus === 'CRITICAL'
              ? 'border-[#E45B5B] text-[#E45B5B] bg-[#5E1111]/60'
              : armStatus === 'WARNING'
                ? 'border-[#E7B84C] text-[#E7B84C] bg-[#5E5A1C]/40'
                : 'border-[#39C5F5]/50 text-[#39C5F5] bg-[#06122E]'
          }`}
        >
          {armStatus}
        </span>
      </div>

      {/* Subject Profile Card (Treated Operative Dossier) */}
      <div className="shrink-0 border-b border-[#15316B] bg-[#040C1E] px-2.5 py-2 flex items-center gap-2.5">
        <div className="relative w-[62px] h-[68px] shrink-0 border border-[#2A63D4] bg-[#06122E] overflow-hidden">
          {!imgError ? (
            <img
              src="/assets/aistudio/ba4bad17451852664d57762f7267d2a55d-05-bucky-4-winter-soldier.2x.w710_5b632185.webp"
              alt='James Buchanan "Bucky" Barnes — Winter Soldier'
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-top contrast-110 saturate-90"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[9px] font-mono-tabular text-[#6F8BC4]">
              WS-001
            </div>
          )}
          {/* Subtle forensic scanline & blue HUD corner frame */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#06122E]/65 via-transparent to-[#1F56E6]/15 pointer-events-none" />
          <div className="absolute inset-0 ws-scanlines pointer-events-none" />
          <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-[#39C5F5] pointer-events-none" />
          <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-[#39C5F5] pointer-events-none" />
        </div>

        <div className="min-w-0 flex-1 space-y-0.5 leading-tight">
          <div className="text-[9px] font-mono-tabular tracking-widest text-[#6F8BC4] uppercase">
            SUBJECT // ACTIVE PROCESSING
          </div>
          <div
            className="font-display text-[13px] font-bold tracking-wide text-[#EEF4FF] truncate"
            title='James Buchanan "Bucky" Barnes'
          >
            {'James Buchanan "Bucky" Barnes'}
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular">
            <span className="text-[#6F8BC4]">CODENAME:</span>
            <span className="text-[#C9BC4A] font-semibold uppercase tracking-wider">
              Winter Soldier
            </span>
          </div>
          <div className="text-[9px] font-mono-tabular text-[#39C5F5]">
            ASSET WS-001 · CLEARANCE LEVEL 7
          </div>
        </div>
      </div>

      {/* 2D SVG Male Body Front View Wireframe */}
      <div className="relative h-[168px] shrink-0 border-b border-[#15316B] bg-[#040D22] flex items-center justify-between px-3 py-1.5">
        <svg
          viewBox="0 0 210 190"
          className="w-[185px] h-full shrink-0"
          aria-label="Subject WS-001 Front Wireframe"
        >
          {/* Subtle coordinate crosshair */}
          <line x1="105" y1="6" x2="105" y2="184" stroke="#15316B" strokeDasharray="3 3" />
          <line x1="12" y1="64" x2="198" y2="64" stroke="#15316B" strokeDasharray="3 3" />

          {/* Head & Neck */}
          <path
            d="M93,14 C93,7 117,7 117,14 L118,30 C118,38 112,43 105,43 C98,43 92,38 92,30 Z"
            fill="rgba(31,86,230,0.12)"
            stroke="#2B62D6"
            strokeWidth="1.2"
          />
          <path d="M97,43 L97,52 L113,52 L113,43" fill="none" stroke="#2B62D6" strokeWidth="1.2" />

          {/* Biological Torso & Pelvis */}
          <path
            d="M72,56 L97,52 L113,52 L138,56 L142,74 L132,126 L136,154 L114,158 L105,150 L96,158 L74,154 L78,126 L68,74 Z"
            fill="rgba(31,86,230,0.12)"
            stroke="#2B62D6"
            strokeWidth="1.2"
          />
          {/* Pectoral & Rib Wireframe Lines */}
          <path d="M74,76 Q90,84 105,78 Q120,84 136,76" fill="none" stroke="#1D48A8" strokeWidth="1" />
          <path d="M82,96 L128,96 M84,110 L126,110" fill="none" stroke="#1D48A8" strokeWidth="0.9" />

          {/* Biological Right Arm (viewer's left) */}
          <path
            d="M72,56 L58,64 L49,108 L44,148 L50,152 L58,144 L61,110 L68,78"
            fill="rgba(31,86,230,0.08)"
            stroke="#2B62D6"
            strokeWidth="1.1"
          />

          {/* Legs upper hint */}
          <path d="M76,154 L74,184 M102,154 L101,184 M108,154 L109,184 M134,154 L136,184" fill="none" stroke="#1D48A8" strokeWidth="1.1" />

          {/* HIGHLIGHTED CYBERNETIC LEFT ARM (viewer's right, clickable) */}
          <g
            onClick={() => {
              setActiveMarker('arm');
              selectComponent(
                selectedComponent === 'WS001-SHOULDER-CAP' ? null : 'WS001-SHOULDER-CAP',
              );
            }}
            className="cursor-pointer"
          >
            <path
              d="M138,56 L154,62 L162,98 L168,144 L162,158 L153,154 L152,140 L147,104 L141,76 Z"
              fill={
                armStatus === 'CRITICAL'
                  ? 'rgba(228,91,91,0.3)'
                  : 'rgba(57,197,245,0.28)'
              }
              stroke={armColor}
              strokeWidth="1.7"
            />
            {/* Red star micro glyph on left shoulder */}
            <polygon
              points="149,64 150.5,68 154.5,68 151.2,70.4 152.4,74.2 149,71.8 145.6,74.2 146.8,70.4 143.5,68 147.5,68"
              fill="#D93838"
            />
          </g>

          {/* Interactive Body Markers */}
          <g
            onClick={() => {
              setActiveMarker('shoulder');
              selectComponent('WS001-SHOULDER-CAP');
            }}
            className="cursor-pointer"
          >
            <circle cx="141" cy="61" r="5" fill="none" stroke="#C9BC4A" strokeWidth="1.3" />
            <circle cx="141" cy="61" r="2" fill="#C9BC4A" />
          </g>

          <g
            onClick={() => {
              setActiveMarker('heart');
              setActiveModule('telemetry');
            }}
            className="cursor-pointer"
          >
            <circle cx="115" cy="76" r="5" fill="none" stroke="#37C98A" strokeWidth="1.3" />
            <circle cx="115" cy="76" r="2" fill="#37C98A" />
          </g>

          <g
            onClick={() => {
              setActiveMarker('chest');
              setActiveModule('motion');
            }}
            className="cursor-pointer"
          >
            <circle cx="127" cy="68" r="4.5" fill="none" stroke="#39C5F5" strokeWidth="1.2" />
            <circle cx="127" cy="68" r="1.8" fill="#39C5F5" />
          </g>
        </svg>

        {/* Right Callout Readout Box */}
        <div className="flex-1 flex flex-col justify-between h-full py-1 pl-2 text-[10px] font-mono-tabular">
          <div>
            <div className="text-[#6F8BC4] tracking-wider">BIOMETRIC / INTERFACE</div>
            <div className="text-[#72DFFF] font-semibold mt-0.5 leading-snug">
              {markerInfo}
            </div>
          </div>

          <div className="space-y-1 border-t border-[#15316B] pt-1.5">
            <div className="flex justify-between">
              <span className="text-[#6F8BC4]">GRIP FORCE</span>
              <span className="text-[#CFE0FF]">{armState.telemetry.gripForceN.toFixed(0)} N</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6F8BC4]">PEAK TEMP</span>
              <span
                className={
                  armState.telemetry.peakTempC > 65 ? 'text-[#E45B5B]' : 'text-[#CFE0FF]'
                }
              >
                {armState.telemetry.peakTempC.toFixed(1)} °C
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6F8BC4]">LINK QUAL</span>
              <span className="text-[#37C98A]">
                {armState.telemetry.connectionIntegrityPct.toFixed(1)}%
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => selectComponent('WS001-SHOULDER-CAP')}
            className="w-full py-1 border border-[#2A63D4] bg-[#0A1B45] hover:border-[#39C5F5] text-[10px] text-[#CFE0FF] uppercase tracking-wider cursor-pointer"
          >
            SELECT WS-001 ARM
          </button>
        </div>
      </div>

      {/* Clean Unified Live Telemetry Traces */}
      <div className="flex-1 overflow-y-auto ws-scrollbar p-2.5 space-y-2.5">
        {/* 1. Cardiac ECG & Residual-Muscle EMG */}
        <div className="border border-[#15316B] bg-[#040C1E] p-2 space-y-2">
          <div>
            <div className="flex items-center justify-between text-[10px] font-mono-tabular mb-1">
              <span className="text-[#6F8BC4]">CARDIAC ECG</span>
              <span ref={hrValueRef} className="text-[#37C98A] font-semibold">
                68 BPM
              </span>
            </div>
            <canvas ref={ecgCanvasRef} width={300} height={46} className="w-full h-[46px] block" />
          </div>

          <div className="pt-1.5 border-t border-[#15316B]/60">
            <div className="flex items-center justify-between text-[10px] font-mono-tabular mb-1">
              <span className="text-[#6F8BC4]">EMG INTERFACE</span>
              <span ref={emgValueRef} className="text-[#39C5F5] font-semibold">
                0.14 mV
              </span>
            </div>
            <canvas ref={emgCanvasRef} width={300} height={44} className="w-full h-[44px] block" />
          </div>
        </div>

        {/* 2. Bus Voltage / Power & Per-Joint Load Bars */}
        <div className="border border-[#15316B] bg-[#040C1E] p-2 space-y-2">
          <div>
            <div className="flex items-center justify-between text-[10px] font-mono-tabular mb-1">
              <span className="text-[#6F8BC4]">BUS / POWER</span>
              <div className="flex items-center gap-2">
                <span ref={busValueRef} className="text-[#E7B84C] font-semibold">
                  28.1V / 1.9A
                </span>
                <span ref={pwrValueRef} className="text-[#72DFFF] font-semibold">
                  52 W
                </span>
                <span ref={battValueRef} className="text-[#C9BC4A] font-semibold">
                  94.2%
                </span>
              </div>
            </div>
            <canvas ref={busCanvasRef} width={300} height={42} className="w-full h-[42px] block" />
            <canvas ref={pwrCanvasRef} width={300} height={34} className="w-full h-[34px] block mt-1" />
          </div>

          <div className="grid grid-cols-4 gap-1.5 pt-1.5 border-t border-[#15316B]">
            {jointLoadBars.map((bar) => (
              <div key={bar.label} className="text-[9px] font-mono-tabular">
                <div className="flex justify-between text-[#6F8BC4]">
                  <span>{bar.label}</span>
                  <span className="text-[#CFE0FF]">{Math.round(bar.val)}%</span>
                </div>
                <div className="h-1.5 bg-[#0A1B45] mt-0.5">
                  <div
                    className={`h-full ${
                      bar.val > 75
                        ? 'bg-[#E45B5B]'
                        : bar.val > 45
                          ? 'bg-[#E7B84C]'
                          : 'bg-[#39C5F5]'
                    }`}
                    style={{ width: `${Math.min(100, Math.round(bar.val))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
