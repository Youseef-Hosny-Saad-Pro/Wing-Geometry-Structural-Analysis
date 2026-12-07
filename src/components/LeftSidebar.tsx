import { Eye, EyeOff, Layers, Plane, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import { AIRCRAFT_DATABASE } from '../data/aircraftDatabase';
import { MATERIALS_DATABASE, MATERIALS_LIST } from '../data/materialsDatabase';
import {
  AircraftWingSpec,
  ComponentTreeNode,
  DataProvenance,
  MaterialId,
  RibDesignParams,
  SkinStringerParams,
  SparDesignParams,
  UnitSystem,
  VisualizationMode,
  WingAnalysisResult,
  WingGeometryParams,
} from '../types/engineering';
import { getUnitConverters } from '../utils/units';

interface LeftSidebarProps {
  aircraft: AircraftWingSpec;
  onSelectAircraft: (id: string) => void;
  geometry: WingGeometryParams;
  onChangeGeometry: (next: WingGeometryParams) => void;
  spar: SparDesignParams;
  onChangeSpar: (next: SparDesignParams) => void;
  rib: RibDesignParams;
  onChangeRib: (next: RibDesignParams) => void;
  skinStringer: SkinStringerParams;
  onChangeSkinStringer: (next: SkinStringerParams) => void;
  vizMode: VisualizationMode;
  onChangeVizMode: (mode: VisualizationMode) => void;
  componentTree: ComponentTreeNode[];
  onToggleComponentVisible: (id: string) => void;
  onChangeComponentOpacity: (id: string, opacity: number) => void;
  selectedComponentId: string | null;
  onSelectComponent: (id: string | null) => void;
  highlightedRibIndex: number | null;
  onSelectRibIndex: (ribIndex: number | null) => void;
  analysis: WingAnalysisResult;
  unitSystem: UnitSystem;
}

const ProvenanceTag: React.FC<{ p: DataProvenance }> = ({ p }) => {
  const label = p === 'published' ? 'Published' : p === 'estimated' ? 'Est. Geom' : 'Assumed';
  const cls =
    p === 'published'
      ? 'text-emerald-400'
      : p === 'estimated'
      ? 'text-sky-400'
      : 'text-amber-400';
  return <span className={`text-[10px] font-mono-tabular ${cls}`}>{label}</span>;
};

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  aircraft,
  onSelectAircraft,
  geometry,
  onChangeGeometry,
  spar,
  onChangeSpar,
  rib,
  onChangeRib,
  skinStringer,
  onChangeSkinStringer,
  vizMode,
  onChangeVizMode,
  componentTree,
  onToggleComponentVisible,
  onChangeComponentOpacity,
  selectedComponentId,
  onSelectComponent,
  highlightedRibIndex,
  onSelectRibIndex,
  analysis,
  unitSystem,
}) => {
  const [subTab, setSubTab] = useState<'aircraft' | 'tree' | 'materials'>('aircraft');
  const u = getUnitConverters(unitSystem);

  const vizModes: { id: VisualizationMode; label: string }[] = [
    { id: 'complete', label: 'Complete Wing' },
    { id: 'external', label: 'External Aero' },
    { id: 'internal', label: 'Internal Structure' },
    { id: 'transparent-fuselage', label: 'Transparent Root' },
    { id: 'wireframe', label: 'Wireframe' },
    { id: 'component-inspection', label: 'Isolate Selected' },
  ];

  return (
    <aside
      aria-label="Aircraft, CAD Tree, and Materials Sidebar"
      className="w-[300px] xl:w-[320px] shrink-0 bg-[#0F1521] border-r border-slate-800 flex flex-col h-full overflow-hidden"
    >
      {/* Segmented Control Tabs */}
      <div className="p-2 border-b border-slate-800 grid grid-cols-3 gap-1 bg-[#0B0F17]">
        <button
          type="button"
          onClick={() => setSubTab('aircraft')}
          className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'aircraft'
              ? 'bg-sky-600 text-white'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
          }`}
        >
          <Plane className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Aircraft</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('tree')}
          className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'tree'
              ? 'bg-sky-600 text-white'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
          }`}
        >
          <Layers className="w-3.5 h-3.5" aria-hidden="true" />
          <span>CAD Tree</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('materials')}
          className={`flex items-center justify-center gap-1 py-1.5 px-2 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'materials'
              ? 'bg-sky-600 text-white'
              : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Materials</span>
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {subTab === 'aircraft' && (
          <>
            <div>
              <h2 className="text-xs font-semibold text-slate-200 mb-2">
                Commercial Reference Fleet (10)
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                {AIRCRAFT_DATABASE.map((ac) => {
                  const selected = ac.id === aircraft.id;
                  return (
                    <button
                      key={ac.id}
                      type="button"
                      onClick={() => onSelectAircraft(ac.id)}
                      className={`w-full text-left px-2 py-1.5 rounded border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-sky-950/60 border-sky-500/70 text-slate-100'
                          : 'bg-[#151C28] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-medium text-[11px] truncate">
                        {ac.designation.replace(' Dreamliner', '').replace(' XWB', '')}
                      </div>
                      <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5 truncate">
                        {u.convertLength(ac.wingspanM.value).toFixed(1)} {u.lengthLabel} · AR {ac.aspectRatio.value.toFixed(1)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Active Aircraft Provenance Summary */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-200">Reference Data Provenance</h3>
                <span className="text-[10px] text-slate-400">
                  EIS {aircraft.entryIntoService}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {aircraft.structuralConfig}
              </p>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 bg-[#151C28] border border-slate-800 rounded p-2.5">
                <div className="flex items-center justify-between col-span-2">
                  <span className="text-slate-400">Wingspan</span>
                  <span className="font-mono-tabular text-slate-100">
                    {u.convertLength(aircraft.wingspanM.value).toFixed(2)} {u.lengthLabel}{' '}
                    <ProvenanceTag p={aircraft.wingspanM.provenance} />
                  </span>
                </div>
                <div className="flex items-center justify-between col-span-2">
                  <span className="text-slate-400">Wing Area</span>
                  <span className="font-mono-tabular text-slate-100">
                    {u.convertArea(aircraft.wingAreaM2.value).toFixed(1)} {u.areaLabel}{' '}
                    <ProvenanceTag p={aircraft.wingAreaM2.provenance} />
                  </span>
                </div>
                <div className="flex items-center justify-between col-span-2">
                  <span className="text-slate-400">MTOW / OEW</span>
                  <span className="font-mono-tabular text-slate-100">
                    {(u.convertMass(aircraft.maxTakeoffWeightKg.value) / 1000).toFixed(1)}t /{' '}
                    {(u.convertMass(aircraft.operatingEmptyWeightKg.value) / 1000).toFixed(1)}t{' '}
                    <ProvenanceTag p={aircraft.maxTakeoffWeightKg.provenance} />
                  </span>
                </div>
                <div className="flex items-center justify-between col-span-2">
                  <span className="text-slate-400">Root / Tip Chord</span>
                  <span className="font-mono-tabular text-slate-100">
                    {u.convertLength(aircraft.rootChordM.value).toFixed(2)} /{' '}
                    {u.convertLength(aircraft.tipChordM.value).toFixed(2)} {u.lengthLabel}{' '}
                    <ProvenanceTag p={aircraft.rootChordM.provenance} />
                  </span>
                </div>
                <div className="flex items-center justify-between col-span-2">
                  <span className="text-slate-400">Tip Washout Twist</span>
                  <span className="font-mono-tabular text-slate-100">
                    {aircraft.twistTipDeg.value.toFixed(1)}°{' '}
                    <ProvenanceTag p={aircraft.twistTipDeg.provenance} />
                  </span>
                </div>
              </div>
            </div>

            {/* Editable Wing Geometry */}
            <div className="border-t border-slate-800 pt-3 space-y-2.5">
              <h3 className="font-semibold text-slate-200">Editable Wing Geometry</h3>

              <GeometrySlider
                label="Wingspan (m)"
                value={geometry.wingspanM}
                min={20}
                max={90}
                step={0.1}
                onChange={(v) => onChangeGeometry({ ...geometry, wingspanM: v })}
              />
              <GeometrySlider
                label="Wing Area (m²)"
                value={geometry.wingAreaM2}
                min={60}
                max={950}
                step={1}
                onChange={(v) => onChangeGeometry({ ...geometry, wingAreaM2: v })}
              />
              <GeometrySlider
                label="Root Chord (m)"
                value={geometry.rootChordM}
                min={2.5}
                max={20}
                step={0.05}
                onChange={(v) => onChangeGeometry({ ...geometry, rootChordM: v })}
              />
              <GeometrySlider
                label="Tip Chord (m)"
                value={geometry.tipChordM}
                min={0.6}
                max={6}
                step={0.05}
                onChange={(v) => onChangeGeometry({ ...geometry, tipChordM: v })}
              />
              <GeometrySlider
                label="25% Sweep (°)"
                value={geometry.sweepDeg}
                min={0}
                max={45}
                step={0.5}
                onChange={(v) => onChangeGeometry({ ...geometry, sweepDeg: v })}
              />
              <GeometrySlider
                label="Dihedral (°)"
                value={geometry.dihedralDeg}
                min={-3}
                max={12}
                step={0.2}
                onChange={(v) => onChangeGeometry({ ...geometry, dihedralDeg: v })}
              />
              <GeometrySlider
                label="Root t/c (%)"
                value={Number((geometry.thicknessToChordRoot * 100).toFixed(1))}
                min={8}
                max={20}
                step={0.2}
                onChange={(v) =>
                  onChangeGeometry({ ...geometry, thicknessToChordRoot: v / 100 })
                }
              />
              <GeometrySlider
                label="Tip t/c (%)"
                value={Number((geometry.thicknessToChordTip * 100).toFixed(1))}
                min={6}
                max={16}
                step={0.2}
                onChange={(v) =>
                  onChangeGeometry({ ...geometry, thicknessToChordTip: v / 100 })
                }
              />
            </div>
          </>
        )}

        {subTab === 'tree' && (
          <>
            <div>
              <h2 className="text-xs font-semibold text-slate-200 mb-2">
                Visualization Mode
              </h2>
              <div className="grid grid-cols-2 gap-1.5">
                {vizModes.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeVizMode(m.id)}
                    className={`px-2 py-1.5 rounded border text-[11px] font-medium text-left transition-colors cursor-pointer ${
                      vizMode === m.id
                        ? 'bg-sky-950/60 border-sky-500 text-sky-200'
                        : 'bg-[#151C28] border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-800 pt-3">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-semibold text-slate-200">Structural Component Tree</h3>
                {selectedComponentId && (
                  <button
                    type="button"
                    onClick={() => onSelectComponent(null)}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    Clear Selection
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                {componentTree.map((node) => {
                  const isSel = selectedComponentId === node.id;
                  return (
                    <div
                      key={node.id}
                      className={`p-2 rounded border ${
                        isSel
                          ? 'bg-sky-950/40 border-sky-500/70'
                          : 'bg-[#151C28] border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectComponent(isSel ? null : node.id)}
                          className="text-left font-medium text-slate-200 hover:text-sky-300 truncate cursor-pointer flex-1"
                        >
                          {node.label}
                        </button>
                        <button
                          type="button"
                          aria-label={`${node.visible ? 'Hide' : 'Show'} ${node.label}`}
                          onClick={() => onToggleComponentVisible(node.id)}
                          className={`p-1 rounded cursor-pointer ${
                            node.visible
                              ? 'text-sky-400 hover:bg-slate-800'
                              : 'text-slate-600 hover:bg-slate-800'
                          }`}
                        >
                          {node.visible ? (
                            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-[10px] text-slate-500 w-12">Opacity</span>
                        <input
                          type="range"
                          aria-label={`${node.label} opacity`}
                          min={0.1}
                          max={1}
                          step={0.05}
                          value={node.opacity}
                          onChange={(e) =>
                            onChangeComponentOpacity(node.id, parseFloat(e.target.value))
                          }
                          className="flex-1 h-1"
                        />
                        <span className="font-mono-tabular text-[10px] text-slate-400 w-8 text-right">
                          {Math.round(node.opacity * 100)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Rib Selector & Support Reaction Inspector */}
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-slate-200">Rib Load Inspector</h3>
                {highlightedRibIndex !== null && (
                  <button
                    type="button"
                    onClick={() => onSelectRibIndex(null)}
                    className="text-[11px] text-sky-400 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
              <label className="block">
                <span className="text-[11px] text-slate-400 block mb-1">
                  Highlight Rib (1 to {rib.ribCount})
                </span>
                <select
                  aria-label="Highlight wing rib"
                  value={highlightedRibIndex ?? ''}
                  onChange={(e) =>
                    onSelectRibIndex(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full bg-[#151C28] border border-slate-700 rounded px-2 py-1 text-slate-100"
                >
                  <option value="">None selected</option>
                  {analysis.ribLoads.map((r) => (
                    <option key={r.ribIndex} value={r.ribIndex}>
                      Rib #{r.ribIndex} (y = {r.yM.toFixed(2)} m · {(r.eta * 100).toFixed(0)}%)
                    </option>
                  ))}
                </select>
              </label>

              {highlightedRibIndex !== null &&
                analysis.ribLoads[highlightedRibIndex - 1] && (() => {
                  const rl = analysis.ribLoads[highlightedRibIndex - 1];
                  return (
                    <div className="bg-[#151C28] border border-slate-800 rounded p-2 space-y-1 font-mono-tabular text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Local Chord:</span>
                        <span>{u.convertLength(rl.chordM).toFixed(2)} {u.lengthLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Shear Transfer:</span>
                        <span>{u.convertForce(rl.localShearTransferN).toFixed(2)} {u.forceLabel}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Brazier Crushing:</span>
                        <span>{u.convertForce(rl.crushingLoadN).toFixed(2)} {u.forceLabel}</span>
                      </div>
                      <div className="flex justify-between text-sky-300">
                        <span>Support Reaction:</span>
                        <span>{u.convertForce(rl.supportReactionN).toFixed(2)} {u.forceLabel}</span>
                      </div>
                    </div>
                  );
                })()}
            </div>
          </>
        )}

        {subTab === 'materials' && (
          <>
            <div className="space-y-2.5">
              <h2 className="text-xs font-semibold text-slate-200">
                Component Material Assignment
              </h2>

              <MaterialSelect
                label="Main Spars"
                value={spar.materialId}
                onChange={(materialId) => onChangeSpar({ ...spar, materialId })}
              />
              <MaterialSelect
                label="Wing Ribs"
                value={rib.materialId}
                onChange={(materialId) => onChangeRib({ ...rib, materialId })}
              />
              <MaterialSelect
                label="Upper Wing Skin"
                value={skinStringer.upperSkinMaterialId}
                onChange={(upperSkinMaterialId) =>
                  onChangeSkinStringer({ ...skinStringer, upperSkinMaterialId })
                }
              />
              <MaterialSelect
                label="Lower Wing Skin"
                value={skinStringer.lowerSkinMaterialId}
                onChange={(lowerSkinMaterialId) =>
                  onChangeSkinStringer({ ...skinStringer, lowerSkinMaterialId })
                }
              />
              <MaterialSelect
                label="Spanwise Stringers"
                value={skinStringer.stringerMaterialId}
                onChange={(stringerMaterialId) =>
                  onChangeSkinStringer({ ...skinStringer, stringerMaterialId })
                }
              />
            </div>

            <div className="border-t border-slate-800 pt-3 space-y-2">
              <h3 className="font-semibold text-slate-200">
                Engineering Materials Library
              </h3>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Metals use isotropic von Mises yield criteria. CFRP/GFRP laminates use orthotropic stiffness (E₁, E₂, G₁₂) and Tsai-Hill failure indices.
              </p>
              <div className="space-y-2">
                {MATERIALS_LIST.map((m) => (
                  <div
                    key={m.id}
                    className="bg-[#151C28] border border-slate-800 rounded p-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-100">{m.name}</span>
                      <span
                        className={`text-[10px] font-mono-tabular ${
                          m.constitutiveModel === 'orthotropic'
                            ? 'text-amber-400'
                            : 'text-sky-400'
                        }`}
                      >
                        {m.constitutiveModel === 'orthotropic' ? 'Orthotropic' : 'Isotropic'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular text-slate-300">
                      <span>ρ: {m.densityKgM3} kg/m³</span>
                      <span>E₁: {m.youngsModulusGPa} GPa</span>
                      <span>G₁₂: {m.shearModulusGPa} GPa</span>
                      <span>ν: {m.poissonRatio}</span>
                      <span>
                        σ_y: {m.yieldStrengthMPa !== null ? `${m.yieldStrengthMPa} MPa` : 'Brittle/Ply'}
                      </span>
                      <span>σ_ult: {m.ultimateTensileStrengthMPa} MPa</span>
                    </div>
                    <p className="text-[10px] text-slate-400 leading-snug pt-0.5">
                      {m.allowableStressNotes}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

const GeometrySlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-400">{label}</span>
      <input
        type="number"
        value={Number(value.toFixed(2))}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(Math.max(min, Math.min(max, parsed)));
          }
        }}
        className="w-16 bg-[#151C28] border border-slate-700 rounded px-1.5 py-0.5 text-right font-mono-tabular text-slate-100 text-[11px]"
      />
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1"
    />
  </label>
);

const MaterialSelect: React.FC<{
  label: string;
  value: MaterialId;
  onChange: (id: MaterialId) => void;
}> = ({ label, value, onChange }) => {
  const mat = MATERIALS_DATABASE[value];
  return (
    <label className="block space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300 font-medium">{label}</span>
        <span className="text-[10px] font-mono-tabular text-slate-400">
          {mat.constitutiveModel}
        </span>
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as MaterialId)}
        className="w-full bg-[#151C28] border border-slate-700 rounded px-2 py-1.5 text-slate-100 text-xs focus:outline-none focus:border-sky-500"
      >
        {MATERIALS_LIST.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} ({m.youngsModulusGPa} GPa)
          </option>
        ))}
      </select>
    </label>
  );
};
