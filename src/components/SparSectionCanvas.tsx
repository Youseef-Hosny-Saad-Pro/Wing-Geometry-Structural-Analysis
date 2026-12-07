import React from 'react';
import { MATERIALS_DATABASE } from '../data/materialsDatabase';
import { computeSingleSparProperties } from '../engineering/sectionProperties';
import {
  SparDesignParams,
  SparProfileType,
  SpanStationResult,
  UnitSystem,
  WingGeometryParams,
} from '../types/engineering';
import { getUnitConverters } from '../utils/units';

interface SparSectionCanvasProps {
  spar: SparDesignParams;
  onChangeSpar: (next: SparDesignParams) => void;
  geometry: WingGeometryParams;
  station: SpanStationResult;
  unitSystem: UnitSystem;
}

export const SparSectionCanvas: React.FC<SparSectionCanvasProps> = ({
  spar,
  onChangeSpar,
  station,
  unitSystem,
}) => {
  const u = getUnitConverters(unitSystem);
  const mat = MATERIALS_DATABASE[spar.materialId];
  const props = computeSingleSparProperties(spar, station.thicknessM);

  // Bending & shear stress on this single spar scaled by local moment share
  const singleSparMomentShareNm = station.bendingMomentNm / Math.max(2, spar.sparCount) * 0.55;
  const cTop = Math.max(0.01, props.heightM - props.centroidZM);
  const cBot = Math.max(0.01, props.centroidZM);
  const sigmaTopMPa = (-singleSparMomentShareNm * cTop) / Math.max(1e-9, props.izzM4) / 1e6;
  const sigmaBotMPa = (singleSparMomentShareNm * cBot) / Math.max(1e-9, props.izzM4) / 1e6;
  const shearSingleMPa =
    ((Math.abs(station.shearForceN) / Math.max(2, spar.sparCount)) * props.qMaxM3) /
    Math.max(1e-9, props.izzM4 * props.webThicknessM) /
    1e6;

  const allowableMPa = mat.yieldStrengthMPa ?? mat.ultimateTensileStrengthMPa;
  const maxStress = Math.max(Math.abs(sigmaTopMPa), Math.abs(sigmaBotMPa), 0.01);
  const sfSpar = Math.min(99, allowableMPa / maxStress);

  // SVG Cross-section drawing math
  const svgW = 380;
  const svgH = 300;
  const hTotal = props.heightM;
  const bMax = Math.max(spar.upperCapWidthMm, spar.lowerCapWidthMm) / 1000;
  const scale = Math.min(200 / Math.max(0.1, hTotal), 150 / Math.max(0.05, bMax));

  const cx = 145;
  const yBot = 250;
  const pxH = hTotal * scale;
  const pxBTop = (spar.upperCapWidthMm / 1000) * scale;
  const pxBBot = (spar.lowerCapWidthMm / 1000) * scale;
  const pxTTop = Math.max(4, (spar.upperCapThicknessMm / 1000) * scale);
  const pxTBot = Math.max(4, (spar.lowerCapThicknessMm / 1000) * scale);
  const pxTw = Math.max(3, (spar.webThicknessMm / 1000) * scale);
  const pxCentroidY = yBot - props.centroidZM * scale;

  const profiles: { id: SparProfileType; label: string }[] = [
    { id: 'i-beam', label: 'I-Beam' },
    { id: 'c-channel', label: 'C-Channel' },
    { id: 'hat-section', label: 'Hat Section' },
    { id: 'box-beam', label: 'Box Beam' },
    { id: 'built-up', label: 'Built-Up Spar' },
  ];

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[#0B0F17]">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-100">
              Spar Cross-Section Engineering Viewport
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Station η = {(station.eta * 100).toFixed(0)}% (y = {u.convertLength(station.yM).toFixed(2)} {u.lengthLabel}) · Local Airfoil Depth = {(station.thicknessM * 1000).toFixed(0)} mm · {mat.name}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {profiles.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onChangeSpar({ ...spar, profile: p.id })}
                className={`px-3 py-1.5 rounded border text-xs font-medium cursor-pointer transition-colors ${
                  spar.profile === p.id
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : 'bg-[#151C28] border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: 2D CAD Cross-Section + Bending Stress Diagram */}
          <div className="lg:col-span-6 bg-[#0F1521] border border-slate-800 rounded p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-xs font-semibold text-slate-200">
                Cross-Section & Bending Stress Profile (σ = M·y / I)
              </h2>
              <span className="text-[11px] font-mono-tabular text-sky-400">
                {spar.profile.toUpperCase()}
              </span>
            </div>

            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="w-full h-[310px] bg-[#090D14] border border-slate-800/80 rounded"
              role="img"
              aria-label="Spar cross-section diagram and linear bending stress distribution"
            >
              {/* Grid lines */}
              <defs>
                <pattern id="cadGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#162032" strokeWidth="0.6" />
                </pattern>
              </defs>
              <rect width={svgW} height={svgH} fill="url(#cadGrid)" />

              {/* Cross-section geometry */}
              {spar.profile === 'i-beam' || spar.profile === 'built-up' ? (
                <g fill="#64748b" stroke="#94a3b8" strokeWidth="1.2">
                  <rect x={cx - pxBTop / 2} y={yBot - pxH} width={pxBTop} height={pxTTop} />
                  <rect
                    x={cx - pxTw / 2}
                    y={yBot - pxH + pxTTop}
                    width={pxTw}
                    height={Math.max(4, pxH - pxTTop - pxTBot)}
                  />
                  <rect x={cx - pxBBot / 2} y={yBot - pxTBot} width={pxBBot} height={pxTBot} />
                </g>
              ) : spar.profile === 'c-channel' ? (
                <g fill="#64748b" stroke="#94a3b8" strokeWidth="1.2">
                  <rect x={cx - pxBTop / 2} y={yBot - pxH} width={pxBTop} height={pxTTop} />
                  <rect
                    x={cx - Math.max(pxBTop, pxBBot) / 2}
                    y={yBot - pxH + pxTTop}
                    width={pxTw}
                    height={Math.max(4, pxH - pxTTop - pxTBot)}
                  />
                  <rect x={cx - pxBBot / 2} y={yBot - pxTBot} width={pxBBot} height={pxTBot} />
                </g>
              ) : spar.profile === 'box-beam' ? (
                <g fill="#64748b" stroke="#94a3b8" strokeWidth="1.2">
                  <rect x={cx - pxBTop / 2} y={yBot - pxH} width={pxBTop} height={pxTTop} />
                  <rect
                    x={cx - pxBTop / 2}
                    y={yBot - pxH + pxTTop}
                    width={pxTw}
                    height={Math.max(4, pxH - pxTTop - pxTBot)}
                  />
                  <rect
                    x={cx + pxBTop / 2 - pxTw}
                    y={yBot - pxH + pxTTop}
                    width={pxTw}
                    height={Math.max(4, pxH - pxTTop - pxTBot)}
                  />
                  <rect x={cx - pxBBot / 2} y={yBot - pxTBot} width={pxBBot} height={pxTBot} />
                </g>
              ) : (
                /* hat-section */
                <g fill="#64748b" stroke="#94a3b8" strokeWidth="1.2">
                  <rect x={cx - pxBTop * 0.36} y={yBot - pxH} width={pxBTop * 0.72} height={pxTTop} />
                  <polygon
                    points={`${cx - pxBTop * 0.36},${yBot - pxH + pxTTop} ${cx - pxBTop * 0.36 + pxTw},${yBot - pxH + pxTTop} ${cx - pxBBot * 0.35 + pxTw},${yBot - pxTBot} ${cx - pxBBot * 0.35},${yBot - pxTBot}`}
                  />
                  <polygon
                    points={`${cx + pxBTop * 0.36 - pxTw},${yBot - pxH + pxTTop} ${cx + pxBTop * 0.36},${yBot - pxH + pxTTop} ${cx + pxBBot * 0.35},${yBot - pxTBot} ${cx + pxBBot * 0.35 - pxTw},${yBot - pxTBot}`}
                  />
                  <rect x={cx - pxBBot * 0.55} y={yBot - pxTBot} width={pxBBot * 0.28} height={pxTBot} />
                  <rect x={cx + pxBBot * 0.27} y={yBot - pxTBot} width={pxBBot * 0.28} height={pxTBot} />
                </g>
              )}

              {/* Neutral Axis */}
              <line
                x1={35}
                y1={pxCentroidY}
                x2={355}
                y2={pxCentroidY}
                stroke="#38bdf8"
                strokeDasharray="5,4"
                strokeWidth="1.2"
              />
              <text x="38" y={pxCentroidY - 5} fill="#38bdf8" fontSize="10" fontFamily="IBM Plex Mono">
                N.A. z̄ = {(props.centroidZM * 1000).toFixed(1)} mm
              </text>

              {/* Height Dimension Line */}
              <line x1={32} y1={yBot - pxH} x2={32} y2={yBot} stroke="#f59e0b" strokeWidth="1" />
              <text x="8" y={yBot - pxH / 2} fill="#f59e0b" fontSize="10" fontFamily="IBM Plex Mono">
                {(props.heightM * 1000).toFixed(0)}mm
              </text>

              {/* Linear Bending Stress Triangle on right */}
              <g transform="translate(295, 0)">
                <line x1={0} y1={yBot - pxH} x2={0} y2={yBot} stroke="#475569" strokeWidth="1" />
                <polygon
                  points={`0,${pxCentroidY} 0,${yBot - pxH} -38,${yBot - pxH}`}
                  fill="rgba(244,63,94,0.28)"
                  stroke="#fb7185"
                  strokeWidth="1.2"
                />
                <polygon
                  points={`0,${pxCentroidY} 0,${yBot} 38,${yBot}`}
                  fill="rgba(16,185,129,0.28)"
                  stroke="#34d399"
                  strokeWidth="1.2"
                />
                <text x="-55" y={yBot - pxH - 6} fill="#fb7185" fontSize="9.5" fontFamily="IBM Plex Mono">
                  {u.convertStress(sigmaTopMPa).toFixed(1)} {u.stressLabel}
                </text>
                <text x="6" y={yBot + 14} fill="#34d399" fontSize="9.5" fontFamily="IBM Plex Mono">
                  +{u.convertStress(sigmaBotMPa).toFixed(1)} {u.stressLabel}
                </text>
              </g>
            </svg>
          </div>

          {/* Right: Calculated Section Properties & Controls */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-[#0F1521] border border-slate-800 rounded p-4">
              <h2 className="text-xs font-semibold text-slate-200 mb-3">
                Calculated Spar Section & Stress Properties
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs font-mono-tabular">
                <MetricRow label="Cross-Section Area (A)" value={`${(props.areaM2 * 1e4).toFixed(2)} cm²`} />
                <MetricRow label="Neutral Axis Height (z̄)" value={`${(props.centroidZM * 1000).toFixed(1)} mm`} />
                <MetricRow label="Second Moment (I_xx)" value={`${(props.izzM4 * 1e8).toFixed(1)} cm⁴`} />
                <MetricRow label="Polar Moment (I_p)" value={`${(props.polarMomentIpM4 * 1e8).toFixed(1)} cm⁴`} />
                <MetricRow label="Section Modulus (S_top)" value={`${(props.sectionModulusTopM3 * 1e6).toFixed(1)} cm³`} />
                <MetricRow label="Section Modulus (S_bot)" value={`${(props.sectionModulusBotM3 * 1e6).toFixed(1)} cm³`} />
                <MetricRow label="Torsional Constant (J)" value={`${(props.torsionalConstantJM4 * 1e8).toFixed(1)} cm⁴`} />
                <MetricRow label="Mass / Unit Length" value={`${props.massPerUnitLengthKgM.toFixed(2)} kg/m`} />
                <MetricRow
                  label="Peak Bending Stress"
                  value={`${u.convertStress(maxStress).toFixed(2)} ${u.stressLabel}`}
                  highlight
                />
                <MetricRow
                  label="Web Shear Stress (VQ/It)"
                  value={`${u.convertStress(shearSingleMPa).toFixed(2)} ${u.stressLabel}`}
                />
                <MetricRow
                  label="Allowable Stress"
                  value={`${u.convertStress(allowableMPa).toFixed(1)} ${u.stressLabel}`}
                />
                <MetricRow
                  label="Spar Safety Factor"
                  value={`${sfSpar.toFixed(2)}x`}
                  highlight
                />
              </div>
            </div>

            <div className="bg-[#0F1521] border border-slate-800 rounded p-4 space-y-3">
              <h3 className="text-xs font-semibold text-slate-200">Spar Geometry Dimensions</h3>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <NumField
                  label="Web Thickness (mm)"
                  value={spar.webThicknessMm}
                  min={3}
                  max={45}
                  step={0.5}
                  onChange={(v) => onChangeSpar({ ...spar, webThicknessMm: v })}
                />
                <NumField
                  label="Web Depth Scale"
                  value={spar.webHeightScale}
                  min={0.5}
                  max={0.95}
                  step={0.02}
                  onChange={(v) => onChangeSpar({ ...spar, webHeightScale: v })}
                />
                <NumField
                  label="Upper Cap Width (mm)"
                  value={spar.upperCapWidthMm}
                  min={40}
                  max={360}
                  step={5}
                  onChange={(v) => onChangeSpar({ ...spar, upperCapWidthMm: v })}
                />
                <NumField
                  label="Upper Cap Thick (mm)"
                  value={spar.upperCapThicknessMm}
                  min={5}
                  max={65}
                  step={1}
                  onChange={(v) => onChangeSpar({ ...spar, upperCapThicknessMm: v })}
                />
                <NumField
                  label="Lower Cap Width (mm)"
                  value={spar.lowerCapWidthMm}
                  min={40}
                  max={360}
                  step={5}
                  onChange={(v) => onChangeSpar({ ...spar, lowerCapWidthMm: v })}
                />
                <NumField
                  label="Lower Cap Thick (mm)"
                  value={spar.lowerCapThicknessMm}
                  min={5}
                  max={65}
                  step={1}
                  onChange={(v) => onChangeSpar({ ...spar, lowerCapThicknessMm: v })}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const MetricRow: React.FC<{ label: string; value: string; highlight?: boolean }> = ({
  label,
  value,
  highlight,
}) => (
  <div className="bg-[#151C28] border border-slate-800 rounded px-2.5 py-2 flex flex-col">
    <span className="text-[10px] text-slate-400 font-sans">{label}</span>
    <span className={`text-sm font-semibold mt-0.5 ${highlight ? 'text-sky-300' : 'text-slate-100'}`}>
      {value}
    </span>
  </div>
);

const NumField: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <label className="block">
    <span className="text-[11px] text-slate-400 block mb-1">{label}</span>
    <input
      type="number"
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => {
        const n = parseFloat(e.target.value);
        if (!Number.isNaN(n)) onChange(Math.max(min, Math.min(max, n)));
      }}
      className="w-full bg-[#151C28] border border-slate-700 rounded px-2 py-1 text-slate-100 font-mono-tabular"
    />
  </label>
);
