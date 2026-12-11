import { useRef, useState } from 'react';
import { Upload } from 'lucide-react';
import {
  CAMERA_PRESETS,
  COMPONENT_IDS,
  COMPONENT_METADATA,
  STL_PART_SPECS,
  type CameraPresetId,
  type ComponentId,
  type StlPartTechnicalSpec,
} from '../../three/armConfig';
import { useWinterStore, type CustomMeshUpload } from '../../store/useWinterStore';

function getStlSpecForComponent(componentId: ComponentId): StlPartTechnicalSpec | null {
  switch (componentId) {
    case 'WS001-SHOULDER-CAP':
    case 'WS001-SHOULDER-STAR':
    case 'WS001-UPPER-ARM':
      return STL_PART_SPECS['upper-arm'];
    case 'WS001-ELBOW-JOINT':
    case 'WS001-FOREARM':
    case 'WS001-WRIST-CUFF':
      return STL_PART_SPECS['lower-arm'];
    case 'WS001-HAND-PALM':
      return STL_PART_SPECS['glove-top'];
    case 'WS001-HAND-THUMB':
    case 'WS001-HAND-INDEX':
    case 'WS001-HAND-MIDDLE':
    case 'WS001-HAND-RING':
    case 'WS001-HAND-LITTLE':
      return STL_PART_SPECS['fingers'];
  }
}

export function MechanicalPanel() {
  const arm = useWinterStore((s) => s.arm);
  const selectedComponent = useWinterStore((s) => s.selectedComponent);
  const isolated = useWinterStore((s) => s.isolated);
  const explodeFactor = useWinterStore((s) => s.explodeFactor);
  const cameraPreset = useWinterStore((s) => s.cameraPreset);
  const uploadedMeshes = useWinterStore((s) => s.uploadedMeshes);
  const stlMeasuredParts = useWinterStore((s) => s.stlMeasuredParts);
  const tacticalGloveVisible = useWinterStore((s) => s.tacticalGloveVisible);

  const selectComponent = useWinterStore((s) => s.selectComponent);
  const toggleIsolate = useWinterStore((s) => s.toggleIsolate);
  const toggleTacticalGlove = useWinterStore((s) => s.toggleTacticalGlove);
  const setExplodeFactor = useWinterStore((s) => s.setExplodeFactor);
  const setCameraPreset = useWinterStore((s) => s.setCameraPreset);
  const registerUploadedMesh = useWinterStore((s) => s.registerUploadedMesh);
  const clearUploadedMeshes = useWinterStore((s) => s.clearUploadedMeshes);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadSlot, setUploadSlot] = useState<CustomMeshUpload['slot']>('full-glb');

  const activeMeta = selectedComponent ? COMPONENT_METADATA[selectedComponent] : null;
  const activeState = selectedComponent ? arm.components[selectedComponent] : null;
  const activeStlSpec = selectedComponent ? getStlSpecForComponent(selectedComponent) : null;
  const activeMeasured = activeStlSpec ? stlMeasuredParts[activeStlSpec.partKey] : null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const buffer = await file.arrayBuffer();
    registerUploadedMesh({
      fileName: file.name,
      slot: uploadSlot,
      buffer,
    });
    e.target.value = '';
  };

  return (
    <div className="space-y-3 text-[11px] font-mono-tabular">
      {/* Explode & Isolation Controls */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[#6F8BC4]">EXPLODE SEPARATION</span>
          <span className="text-[#39C5F5]">{Math.round(explodeFactor * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={explodeFactor}
          onChange={(e) => setExplodeFactor(Number(e.target.value))}
          className="w-full accent-[#39C5F5] cursor-pointer"
        />
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={toggleIsolate}
            className={`flex-1 py-1 border text-[10px] uppercase cursor-pointer ${
              isolated
                ? 'bg-[#1F56E6] border-[#72DFFF] text-white'
                : 'bg-[#0A1B45] border-[#15316B] text-[#CFE0FF]'
            }`}
          >
            {isolated ? 'SHOW ALL PARTS' : 'ISOLATE SELECTED'}
          </button>
          <button
            type="button"
            onClick={() => setExplodeFactor(0)}
            className="px-2.5 py-1 border border-[#15316B] bg-[#06122E] text-[#6F8BC4] hover:text-white text-[10px] cursor-pointer"
          >
            COLLAPSE
          </button>
        </div>
        <div className="flex items-center justify-between pt-1.5 border-t border-[#15316B]/70">
          <span className="text-[10px] text-[#6F8BC4]">TACTICAL GLOVE</span>
          <button
            type="button"
            onClick={() => toggleTacticalGlove()}
            aria-pressed={tacticalGloveVisible}
            className={`px-2.5 py-0.5 border text-[10px] uppercase cursor-pointer ${
              tacticalGloveVisible
                ? 'bg-[#1F56E6]/35 border-[#39C5F5] text-[#EEF4FF]'
                : 'bg-[#06122E] border-[#15316B] text-[#6F8BC4] hover:text-[#CFE0FF]'
            }`}
          >
            {tacticalGloveVisible ? 'ON // EQUIPPED' : 'OFF // METAL'}
          </button>
        </div>
      </div>

      {/* Camera Views */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5">
        <div className="text-[10px] text-[#6F8BC4] mb-1.5">CAMERA PRESETS</div>
        <div className="grid grid-cols-2 gap-1">
          {(Object.keys(CAMERA_PRESETS) as CameraPresetId[]).map((pid) => (
            <button
              key={pid}
              type="button"
              onClick={() => setCameraPreset(pid)}
              className={`px-2 py-1 border text-left text-[10px] cursor-pointer ${
                cameraPreset === pid
                  ? 'bg-[#5E5A1C]/80 border-[#C9BC4A] text-[#EEF4FF]'
                  : 'bg-[#06122E] border-[#15316B] text-[#CFE0FF] hover:border-[#39C5F5]'
              }`}
            >
              {CAMERA_PRESETS[pid].label}
            </button>
          ))}
        </div>
      </div>

      {/* Component Inspector */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-1.5">
        <div className="text-[10px] text-[#6F8BC4]">COMPONENT INSPECTOR</div>
        {activeMeta && activeState ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[#C9BC4A] font-semibold">{activeMeta.id}</span>
              <span
                className={
                  activeState.status === 'CRITICAL'
                    ? 'text-[#E45B5B]'
                    : activeState.status === 'WARNING'
                      ? 'text-[#E7B84C]'
                      : 'text-[#37C98A]'
                }
              >
                {activeState.status}
              </span>
            </div>
            <div className="text-[#EEF4FF] font-sans text-xs font-medium">{activeMeta.name}</div>
            <div className="text-[#6F8BC4] font-sans text-[11px] leading-snug">
              {activeMeta.description}
            </div>
            <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[#15316B] text-[10px]">
              <div>
                <div className="text-[#6F8BC4]">GROUP</div>
                <div className="text-[#CFE0FF]">{activeMeta.assembly}</div>
              </div>
              <div>
                <div className="text-[#6F8BC4]">TEMP</div>
                <div className="text-[#CFE0FF]">{activeState.temperature.toFixed(1)}°C</div>
              </div>
              <div>
                <div className="text-[#6F8BC4]">LOAD</div>
                <div className="text-[#CFE0FF]">{activeState.load.toFixed(0)}%</div>
              </div>
            </div>
            <div className="text-[10px] text-[#6F8BC4]">
              PROVENANCE: <span className="text-[#39C5F5]">{activeMeta.stlSourceHypothesis}</span>
            </div>
            {activeStlSpec && (
              <div className="grid grid-cols-2 gap-1 p-1.5 border border-[#15316B]/80 bg-[#06122E] text-[9.5px]">
                <div>
                  <span className="text-[#6F8BC4]">STL REF: </span>
                  <span className="text-[#39C5F5]">{activeStlSpec.fileName}</span>
                </div>
                <div>
                  <span className="text-[#6F8BC4]">TRIS: </span>
                  <span className="text-[#CFE0FF]">
                    {(activeMeasured?.triangleCount ?? activeStlSpec.triangleCount).toLocaleString()}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-[#6F8BC4]">ALIGNED BOX3 (mm): </span>
                  <span className="text-[#CFE0FF]">
                    {activeMeasured
                      ? `${activeMeasured.sizeMm[0]} × ${activeMeasured.sizeMm[1]} × ${activeMeasured.sizeMm[2]}`
                      : `${activeStlSpec.dimensionsMm[0]} × ${activeStlSpec.dimensionsMm[1]} × ${activeStlSpec.dimensionsMm[2]}`}
                  </span>
                </div>
                <div>
                  <span className="text-[#6F8BC4]">VOL: </span>
                  <span className="text-[#CFE0FF]">{activeStlSpec.volumeMm3.toLocaleString()} mm³</span>
                </div>
                <div>
                  <span className="text-[#6F8BC4]">RIG SPAN: </span>
                  <span className="text-[#C9BC4A]">
                    {(activeStlSpec.normalizedRigLengthM * 1000).toFixed(1)} mm
                  </span>
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-1 pt-1">
              {activeMeta.relatedParts.map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => selectComponent(rel)}
                  className="px-1.5 py-0.5 border border-[#15316B] bg-[#06122E] hover:border-[#39C5F5] text-[9px] text-[#72DFFF] cursor-pointer"
                >
                  {COMPONENT_METADATA[rel].code}: {COMPONENT_METADATA[rel].shortName}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="text-[#6F8BC4]">Click any mesh in the 3D arm or hierarchy below.</div>
        )}
      </div>

      {/* Hierarchy Tree */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5">
        <div className="text-[10px] text-[#6F8BC4] mb-1.5">ASSEMBLY HIERARCHY (12 NODES)</div>
        <div className="space-y-0.5 max-h-[160px] overflow-y-auto ws-scrollbar">
          {COMPONENT_IDS.map((cid) => {
            const meta = COMPONENT_METADATA[cid];
            const st = arm.components[cid];
            const isSel = selectedComponent === cid;
            return (
              <button
                key={cid}
                type="button"
                onClick={() => selectComponent(cid)}
                className={`w-full flex items-center justify-between px-2 py-1 text-left cursor-pointer ${
                  isSel
                    ? 'bg-[#5E5A1C]/70 text-[#EEF4FF] border border-[#C9BC4A]'
                    : 'hover:bg-[#0A1B45] text-[#CFE0FF]'
                }`}
              >
                <span className="truncate">
                  <span className="text-[#C9BC4A] mr-1.5">[{meta.code}]</span>
                  {meta.id}
                </span>
                <span
                  className={`text-[9px] ml-2 ${
                    st.status === 'CRITICAL'
                      ? 'text-[#E45B5B]'
                      : st.status === 'WARNING'
                        ? 'text-[#E7B84C]'
                        : 'text-[#37C98A]'
                  }`}
                >
                  {st.status === 'OPERATIONAL' ? 'OK' : st.status}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* GLB Drop & Override Slot */}
      <div className="border border-[#15316B] bg-[#040C1E] p-2.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-[#6F8BC4]">LOCAL GLB MESH INJECTOR</span>
          {Object.keys(uploadedMeshes).length > 0 && (
            <button
              type="button"
              onClick={clearUploadedMeshes}
              className="text-[9px] text-[#E45B5B] hover:underline cursor-pointer"
            >
              RESTORE BASELINE
            </button>
          )}
        </div>
        <div className="flex gap-1.5">
          <select
            value={uploadSlot}
            onChange={(e) => setUploadSlot(e.target.value as CustomMeshUpload['slot'])}
            className="flex-1 bg-[#06122E] border border-[#15316B] px-1.5 py-1 text-[10px] text-[#CFE0FF]"
          >
            <option value="full-glb">winter-soldier-arm.glb</option>
          </select>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-2.5 py-1 bg-[#1F56E6] hover:bg-[#2868E8] text-white text-[10px] flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3 h-3" /> LOAD GLB
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".glb,.gltf"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>
    </div>
  );
}
