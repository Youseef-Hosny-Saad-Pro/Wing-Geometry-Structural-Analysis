import Chart from 'chart.js/auto';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AIRCRAFT_DATABASE } from '../data/aircraftDatabase';
import { analyzeWingStructure } from '../engineering/beamSolver';
import {
  buildDefaultFlightLoads,
  buildDefaultGeometry,
  buildDefaultRibParams,
  buildDefaultSkinStringerParams,
  buildDefaultSparParams,
} from '../engineering/defaultState';
import { UnitSystem } from '../types/engineering';
import { getUnitConverters } from '../utils/units';

interface CompareFleetViewProps {
  activeLoadCaseId: string;
  unitSystem: UnitSystem;
  onLoadAircraftIntoWorkbench: (id: string) => void;
}

const COMPARE_COLORS = ['#38bdf8', '#f59e0b', '#34d399', '#a78bfa', '#fb7185'];

export const CompareFleetView: React.FC<CompareFleetViewProps> = ({
  activeLoadCaseId,
  unitSystem,
  onLoadAircraftIntoWorkbench,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'b737-800',
    'a320neo',
    'b787-9',
    'a350-900',
  ]);
  const u = getUnitConverters(unitSystem);

  const toggleAircraft = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 2 ? prev.filter((x) => x !== id) : prev;
      }
      if (prev.length >= 5) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const comparisons = useMemo(() => {
    return selectedIds
      .map((id) => AIRCRAFT_DATABASE.find((a) => a.id === id))
      .filter((a): a is NonNullable<typeof a> => Boolean(a))
      .map((ac, idx) => {
        const geom = buildDefaultGeometry(ac);
        const spar = buildDefaultSparParams(ac);
        const rib = buildDefaultRibParams(ac);
        const skin = buildDefaultSkinStringerParams(ac);
        const loads = buildDefaultFlightLoads(ac, activeLoadCaseId);
        const res = analyzeWingStructure(ac, geom, spar, rib, skin, loads, 71);
        const wingLoadingKgM2 = ac.maxTakeoffWeightKg.value / ac.wingAreaM2.value;
        return {
          aircraft: ac,
          geometry: geom,
          analysis: res,
          wingLoadingKgM2,
          color: COMPARE_COLORS[idx % COMPARE_COLORS.length],
        };
      });
  }, [selectedIds, activeLoadCaseId]);

  const barCanvasRef = useRef<HTMLCanvasElement>(null);
  const momentCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const barCanvas = barCanvasRef.current;
    const momCanvas = momentCanvasRef.current;
    if (!barCanvas || !momCanvas) return;

    const barChart = new Chart(barCanvas, {
      type: 'bar',
      data: {
        labels: comparisons.map((c) =>
          c.aircraft.designation
            .replace('Boeing ', 'B')
            .replace('Airbus ', '')
            .replace('Embraer ', '')
            .replace(' Dreamliner', '')
            .replace(' XWB', '')
        ),
        datasets: [
          {
            label: `Root Bending Moment (${u.momentLabel})`,
            data: comparisons.map((c) => u.convertMoment(c.analysis.rootBendingMomentNm)),
            backgroundColor: '#38bdf8',
            yAxisID: 'y',
          },
          {
            label: `Tip Deflection (${u.deflectionLabel})`,
            data: comparisons.map((c) => u.convertDeflection(c.analysis.tipDeflectionM)),
            backgroundColor: '#f59e0b',
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } },
        scales: {
          x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: '#1e293b' } },
          y: {
            position: 'left',
            title: { display: true, text: `Moment (${u.momentLabel})`, color: '#38bdf8' },
            ticks: { color: '#94a3b8' },
            grid: { color: '#1e293b' },
          },
          y1: {
            position: 'right',
            title: { display: true, text: `Tip Deflection (${u.deflectionLabel})`, color: '#f59e0b' },
            ticks: { color: '#f59e0b' },
            grid: { drawOnChartArea: false },
          },
        },
      },
    });

    const momChart = new Chart(momCanvas, {
      type: 'line',
      data: {
        labels: comparisons[0]?.analysis.stations.map((s) => `${Math.round(s.eta * 100)}%`) ?? [],
        datasets: comparisons.map((c) => ({
          label: c.aircraft.designation,
          data: c.analysis.stations.map((s) => u.convertStress(s.vonMisesStressMPa)),
          borderColor: c.color,
          borderWidth: 2,
          pointRadius: 0,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: { legend: { labels: { color: '#cbd5e1', font: { size: 11 } } } },
        scales: {
          x: {
            title: { display: true, text: 'Normalized Semi-Span η (%)', color: '#94a3b8' },
            ticks: { color: '#94a3b8', maxTicksLimit: 11 },
            grid: { color: '#1e293b' },
          },
          y: {
            title: { display: true, text: `von Mises Stress (${u.stressLabel})`, color: '#94a3b8' },
            ticks: { color: '#94a3b8' },
            grid: { color: '#1e293b' },
          },
        },
      },
    });

    return () => {
      barChart.destroy();
      momChart.destroy();
    };
  }, [comparisons, u]);

  const maxSemiSpan = Math.max(...comparisons.map((c) => c.geometry.wingspanM / 2), 20);
  const maxRootChord = Math.max(...comparisons.map((c) => c.geometry.rootChordM), 8);

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[#0B0F17]">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-100">
              Comparative Commercial Aircraft Wing Study
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Select 2 to 5 aircraft to compare published geometry specs alongside calculated structural estimates under active load case ({activeLoadCaseId}).
            </p>
          </div>
        </div>

        {/* Multi-select fleet strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {AIRCRAFT_DATABASE.map((ac) => {
            const active = selectedIds.includes(ac.id);
            const match = comparisons.find((c) => c.aircraft.id === ac.id);
            return (
              <button
                key={ac.id}
                type="button"
                onClick={() => toggleAircraft(ac.id)}
                className={`p-2.5 rounded border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#151C28] border-sky-500 text-slate-100'
                    : 'bg-[#0F1521] border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold truncate">{ac.designation}</span>
                  {match && (
                    <span
                      className="w-2.5 h-2.5 rounded-sm shrink-0"
                      style={{ backgroundColor: match.color }}
                    />
                  )}
                </div>
                <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                  {u.convertLength(ac.wingspanM.value).toFixed(1)} {u.lengthLabel} · AR {ac.aspectRatio.value.toFixed(1)}
                </div>
              </button>
            );
          })}
        </div>

        {/* Planform Overlay + Comparative Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-[#0F1521] border border-slate-800 rounded p-4">
            <h2 className="text-xs font-semibold text-slate-200 mb-2">
              True-Scale Semi-Span Planform Overlay
            </h2>
            <svg
              viewBox="0 0 360 270"
              className="w-full h-[240px] bg-[#090D14] border border-slate-800 rounded"
              role="img"
              aria-label="Overlay of compared aircraft wing planforms"
            >
              {comparisons.map((c) => {
                const semi = c.geometry.wingspanM / 2;
                const scaleX = 310 / maxSemiSpan;
                const scaleZ = 180 / (maxRootChord + maxSemiSpan * 0.7);
                const s = Math.min(scaleX, scaleZ);
                const x0 = 24;
                const y0 = 28;
                const rootC = c.geometry.rootChordM * s;
                const tipC = c.geometry.tipChordM * s;
                const spanPx = semi * s;
                const sweepOffset =
                  Math.tan((c.geometry.sweepDeg * Math.PI) / 180) * semi * s;
                const tipLE = y0 + 0.25 * rootC + sweepOffset - 0.25 * tipC;
                const pts = `${x0},${y0} ${x0 + spanPx},${tipLE} ${x0 + spanPx},${tipLE + tipC} ${x0},${y0 + rootC}`;
                return (
                  <polygon
                    key={c.aircraft.id}
                    points={pts}
                    fill="none"
                    stroke={c.color}
                    strokeWidth="2"
                  />
                );
              })}
            </svg>
            <div className="mt-2 flex flex-wrap gap-3 text-[11px]">
              {comparisons.map((c) => (
                <div key={c.aircraft.id} className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-sm"
                    style={{ backgroundColor: c.color }}
                  />
                  <span className="text-slate-300">{c.aircraft.designation}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#0F1521] border border-slate-800 rounded p-4 flex flex-col">
            <h2 className="text-xs font-semibold text-slate-200 mb-2">
              Root Moment & Tip Deflection
            </h2>
            <div className="flex-1 min-h-[240px]">
              <canvas ref={barCanvasRef} />
            </div>
          </div>

          <div className="lg:col-span-4 bg-[#0F1521] border border-slate-800 rounded p-4 flex flex-col">
            <h2 className="text-xs font-semibold text-slate-200 mb-2">
              Spanwise von Mises Stress Comparison
            </h2>
            <div className="flex-1 min-h-[240px]">
              <canvas ref={momentCanvasRef} />
            </div>
          </div>
        </div>

        {/* Comparison Table with Published vs Calculated Provenance */}
        <div className="bg-[#0F1521] border border-slate-800 rounded overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 bg-[#0B0F17] text-slate-400">
                <th className="py-2.5 px-3 font-medium">Parameter</th>
                <th className="py-2.5 px-3 font-medium">Source</th>
                {comparisons.map((c) => (
                  <th key={c.aircraft.id} className="py-2.5 px-3 font-semibold text-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span>{c.aircraft.designation}</span>
                      <button
                        type="button"
                        onClick={() => onLoadAircraftIntoWorkbench(c.aircraft.id)}
                        className="text-[10px] font-normal text-sky-400 hover:underline cursor-pointer"
                      >
                        Open 3D
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 font-mono-tabular">
              <CompRow
                label={`Wingspan (${u.lengthLabel})`}
                source="Published"
                values={comparisons.map((c) => u.convertLength(c.aircraft.wingspanM.value).toFixed(2))}
              />
              <CompRow
                label={`Wing Area (${u.areaLabel})`}
                source="Published"
                values={comparisons.map((c) => u.convertArea(c.aircraft.wingAreaM2.value).toFixed(1))}
              />
              <CompRow
                label="Aspect Ratio"
                source="Published"
                values={comparisons.map((c) => c.aircraft.aspectRatio.value.toFixed(2))}
              />
              <CompRow
                label="Taper Ratio (λ)"
                source="Est. Geom"
                values={comparisons.map((c) => c.aircraft.taperRatio.value.toFixed(2))}
              />
              <CompRow
                label="25% Sweep (°)"
                source="Published"
                values={comparisons.map((c) => c.aircraft.quarterChordSweepDeg.value.toFixed(1))}
              />
              <CompRow
                label="Wing Loading (MTOW/S)"
                source="Published"
                values={comparisons.map((c) => `${c.wingLoadingKgM2.toFixed(0)} kg/m²`)}
              />
              <CompRow
                label={`Full-Wing Structural Mass (${u.massLabel})`}
                source="Calc. Model"
                values={comparisons.map((c) =>
                  u.convertMass(c.analysis.massBreakdown.totalFullWingKg).toFixed(0)
                )}
              />
              <CompRow
                label={`Root Shear Force (${u.forceLabel})`}
                source="Calc. Model"
                values={comparisons.map((c) =>
                  u.convertForce(c.analysis.rootReactionShearN).toFixed(1)
                )}
              />
              <CompRow
                label={`Root Bending Moment (${u.momentLabel})`}
                source="Calc. Model"
                values={comparisons.map((c) =>
                  u.convertMoment(c.analysis.rootBendingMomentNm).toFixed(0)
                )}
              />
              <CompRow
                label={`Tip Deflection (${u.deflectionLabel})`}
                source="Calc. Model"
                values={comparisons.map((c) =>
                  u.convertDeflection(c.analysis.tipDeflectionM).toFixed(3)
                )}
              />
              <CompRow
                label={`Max von Mises Stress (${u.stressLabel})`}
                source="Calc. Model"
                values={comparisons.map((c) =>
                  u.convertStress(c.analysis.maxVonMisesMPa).toFixed(1)
                )}
              />
              <CompRow
                label="Min Yield Safety Factor"
                source="Calc. Model"
                values={comparisons.map((c) => `${c.analysis.minSafetyFactorYield.toFixed(2)}x`)}
              />
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const CompRow: React.FC<{
  label: string;
  source: 'Published' | 'Est. Geom' | 'Calc. Model';
  values: string[];
}> = ({ label, source, values }) => {
  const srcColor =
    source === 'Published'
      ? 'text-emerald-400'
      : source === 'Est. Geom'
      ? 'text-sky-400'
      : 'text-amber-400';

  return (
    <tr className="hover:bg-[#151C28]/60">
      <td className="py-2 px-3 font-sans text-slate-300">{label}</td>
      <td className={`py-2 px-3 text-[11px] font-sans ${srcColor}`}>{source}</td>
      {values.map((v, i) => (
        <td key={i} className="py-2 px-3 text-slate-100">
          {v}
        </td>
      ))}
    </tr>
  );
};
