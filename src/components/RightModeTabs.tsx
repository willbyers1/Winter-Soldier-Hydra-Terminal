import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { RenderMode } from '../simulation/types';
import { useWinterStore } from '../store/useWinterStore';

const MODE_TABS: Array<{ id: RenderMode; label: string; sub: string }> = [
  { id: 'exterior', label: 'EXTERIOR', sub: 'SILVER' },
  { id: 'realistic', label: 'REALISTIC', sub: 'STUDIO' },
  { id: 'xray', label: 'X-RAY', sub: 'FRESNEL' },
  { id: 'internal', label: 'INTERNAL', sub: 'ROBOTICS' },
  { id: 'wireframe', label: 'WIREFRAME', sub: 'CAD' },
];

export function RightModeTabs() {
  const renderMode = useWinterStore((s) => s.renderMode);
  const subjectDockOpen = useWinterStore((s) => s.subjectDockOpen);
  const tacticalGloveVisible = useWinterStore((s) => s.tacticalGloveVisible);
  const setRenderMode = useWinterStore((s) => s.setRenderMode);
  const toggleSubjectDock = useWinterStore((s) => s.toggleSubjectDock);
  const toggleTacticalGlove = useWinterStore((s) => s.toggleTacticalGlove);

  return (
    <div className="relative z-20 flex flex-col items-end py-2 pr-1.5 gap-1.5 select-none shrink-0">
      <button
        type="button"
        onClick={toggleSubjectDock}
        title={subjectDockOpen ? 'Collapse Subject Analysis' : 'Expand Subject Analysis'}
        className="w-7 h-6 bg-[#06122E] border border-[#2A63D4] hover:border-[#72DFFF] flex items-center justify-center text-[#72DFFF] cursor-pointer mb-1"
      >
        {subjectDockOpen ? <ChevronRight className="w-3.5 h-3.5" /> : <ChevronLeft className="w-3.5 h-3.5" />}
      </button>

      <div className="flex flex-col gap-1.5 items-end">
        {MODE_TABS.map((tab) => {
          const active = renderMode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRenderMode(tab.id)}
              className={`w-[96px] px-2.5 py-1.5 border text-left transition-all cursor-pointer ${
                active
                  ? 'bg-[#5E5A1C]/90 border-[#C9BC4A] text-[#EEF4FF] -translate-x-0.5 shadow-[0_0_10px_rgba(201,188,74,0.24)]'
                  : 'bg-[#08173B]/85 border-[#1C46A0] text-[#CFE0FF] hover:border-[#39C5F5]'
              }`}
            >
              <span className="block font-display text-[11px] font-semibold tracking-wider uppercase leading-none">
                {tab.label}
              </span>
              <span
                className={`block font-mono-tabular text-[8px] mt-1 leading-none ${
                  active ? 'text-[#E9DF85]' : 'text-[#6F8BC4]'
                }`}
              >
                {tab.sub}
              </span>
            </button>
          );
        })}

        <div className="w-[96px] pt-1.5 mt-0.5 border-t border-[#1C46A0]/60">
          <button
            type="button"
            onClick={() => toggleTacticalGlove()}
            aria-pressed={tacticalGloveVisible}
            title="Toggle Tactical Fingerless Glove"
            className={`w-full px-2.5 py-1.5 border text-left transition-all cursor-pointer ${
              tacticalGloveVisible
                ? 'bg-[#0C204C]/90 border-[#39C5F5] text-[#EEF4FF]'
                : 'bg-[#06122E]/85 border-[#1C46A0] text-[#9BB4E3] hover:border-[#39C5F5]'
            }`}
          >
            <span className="block font-display text-[10px] font-semibold tracking-wider uppercase leading-none">
              TACTICAL GLOVE
            </span>
            <span
              className={`block font-mono-tabular text-[8px] mt-1 leading-none ${
                tacticalGloveVisible ? 'text-[#39C5F5]' : 'text-[#6F8BC4]'
              }`}
            >
              {tacticalGloveVisible ? 'EQUIPPED' : 'BARE METAL'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
