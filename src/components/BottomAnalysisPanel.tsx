import Chart from 'chart.js/auto';
import { ChevronDown, ChevronUp } from 'lucide-react';
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { MATERIALS_LIST } from '../data/materialsDatabase';
import { analyzeWingStructure } from '../engineering/beamSolver';
import {
  AircraftWingSpec,
  FlightLoadParams,
  RibDesignParams,
  SkinStringerParams,
  SparDesignParams,
  UnitSystem,
  WingAnalysisResult,
  WingGeometryParams,
} from '../types/engineering';
import { getUnitConverters } from '../utils/units';

export type ChartTabId =
  | 'sfd'
  | 'bmd'
  | 'deflection'
  | 'bending-stress'
  | 'shear-stress'
  | 'lift'
  | 'weight'
  | 'materials'
  | 'safety';

export interface BottomChartsHandle {
  getChartDataUrls: () => {
    sfd?: string;
    bmd?: string;
    deflection?: string;
  };
}

interface BottomAnalysisPanelProps {
  aircraft: AircraftWingSpec;
  geometry: WingGeometryParams;
  spar: SparDesignParams;
  rib: RibDesignParams;
  skinStringer: SkinStringerParams;
  loads: FlightLoadParams;
  analysis: WingAnalysisResult;
  selectedStationEta: number;
  onSelectStationEta: (eta: number) => void;
  unitSystem: UnitSystem;
}

const CHART_TABS: { id: ChartTabId; label: string }[] = [
  { id: 'sfd', label: 'SFD' },
  { id: 'bmd', label: 'BMD' },
  { id: 'deflection', label: 'Deflection' },
  { id: 'bending-stress', label: 'Bending σ' },
  { id: 'shear-stress', label: 'Shear τ' },
  { id: 'lift', label: 'Aero Lift' },
  { id: 'weight', label: 'Mass' },
  { id: 'materials', label: 'Materials' },
  { id: 'safety', label: 'Safety Factor' },
];

export const BottomAnalysisPanel = React.forwardRef<
  BottomChartsHandle,
  BottomAnalysisPanelProps
>(
  (
    {
      aircraft,
      geometry,
      spar,
      rib,
      skinStringer,
      loads,
      analysis,
      selectedStationEta,
      onSelectStationEta,
      unitSystem,
    },
    ref
  ) => {
    const [activeChart, setActiveChart] = useState<ChartTabId>('sfd');
    const [collapsed, setCollapsed] = useState(false);

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const chartInstanceRef = useRef<Chart<any, any, any> | null>(null);
    const u = getUnitConverters(unitSystem);

    // Helper to render offscreen Chart.js PNGs for PDF report on demand
    const renderTempChartPng = (tab: 'sfd' | 'bmd' | 'deflection'): string | undefined => {
      const offscreen = document.createElement('canvas');
      offscreen.width = 760;
      offscreen.height = 280;
      const ctx = offscreen.getContext('2d');
      if (!ctx) return undefined;
      ctx.fillStyle = '#0f1521';
      ctx.fillRect(0, 0, offscreen.width, offscreen.height);

      const labels = analysis.stations.map((s) => u.convertLength(s.yM).toFixed(2));
      const data =
        tab === 'sfd'
          ? analysis.stations.map((s) => u.convertForce(s.shearForceN))
          : tab === 'bmd'
          ? analysis.stations.map((s) => u.convertMoment(s.bendingMomentNm))
          : analysis.stations.map((s) => u.convertDeflection(s.deflectionM));
      const label =
        tab === 'sfd'
          ? `Shear Force (${u.forceLabel})`
          : tab === 'bmd'
          ? `Bending Moment (${u.momentLabel})`
          : `Vertical Deflection (${u.deflectionLabel})`;

      const tmp = new Chart(ctx, {
        type: 'line',
        data: {
          labels,
          datasets: [
            {
              label,
              data,
              borderColor: '#38bdf8',
              backgroundColor: 'rgba(56,189,248,0.18)',
              fill: true,
              borderWidth: 2,
              pointRadius: 0,
            },
          ],
        },
        options: {
          animation: false,
          responsive: false,
          plugins: { legend: { labels: { color: '#e2e8f0' } } },
          scales: {
            x: { ticks: { color: '#94a3b8', maxTicksLimit: 8 } },
            y: { ticks: { color: '#94a3b8' } },
          },
        },
      });
      const url = offscreen.toDataURL('image/png');
      tmp.destroy();
      return url;
    };

    useImperativeHandle(ref, () => ({
      getChartDataUrls: () => ({
        sfd: renderTempChartPng('sfd'),
        bmd: renderTempChartPng('bmd'),
        deflection: renderTempChartPng('deflection'),
      }),
    }));

    useEffect(() => {
      if (collapsed) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      if (chartInstanceRef.current) {
        chartInstanceRef.current.destroy();
        chartInstanceRef.current = null;
      }

      const sts = analysis.stations;
      const spanLabels = sts.map((s) => u.convertLength(s.yM).toFixed(2));
      const selectedIdx = Math.min(
        sts.length - 1,
        Math.max(0, Math.round(selectedStationEta * (sts.length - 1)))
      );

      let config: ConstructorParameters<typeof Chart<any, any, any>>[1];

      if (activeChart === 'weight') {
        const mb = analysis.massBreakdown;
        config = {
          type: 'bar',
          data: {
            labels: ['Spars', 'Upper Skin', 'Lower Skin', 'Stringers', 'Ribs'],
            datasets: [
              {
                label: `Half-Wing Structural Mass (${u.massLabel})`,
                data: [
                  u.convertMass(mb.sparsKg),
                  u.convertMass(mb.upperSkinKg),
                  u.convertMass(mb.lowerSkinKg),
                  u.convertMass(mb.stringersKg),
                  u.convertMass(mb.ribsKg),
                ],
                backgroundColor: ['#f59e0b', '#38bdf8', '#0284c7', '#818cf8', '#10b981'],
                borderRadius: 3,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: {
              legend: { display: false },
              tooltip: { enabled: true },
            },
            scales: {
              x: { ticks: { color: '#94a3b8', font: { size: 11 } }, grid: { color: '#1e293b' } },
              y: {
                title: { display: true, text: `Mass (${u.massLabel})`, color: '#94a3b8', font: { size: 10 } },
                ticks: { color: '#94a3b8', font: { size: 10 } },
                grid: { color: '#1e293b' },
              },
            },
          },
        };
      } else if (activeChart === 'materials') {
        const matComparisons = MATERIALS_LIST.map((m) => {
          const res = analyzeWingStructure(
            aircraft,
            geometry,
            { ...spar, materialId: m.id },
            { ...rib, materialId: m.id },
            {
              ...skinStringer,
              upperSkinMaterialId: m.id,
              lowerSkinMaterialId: m.id,
              stringerMaterialId: m.id,
            },
            loads,
            51
          );
          return {
            name: m.name.replace('Aluminum ', 'Al ').replace(' Laminate', ''),
            mass: u.convertMass(res.massBreakdown.totalHalfWingKg),
            tipDefl: u.convertDeflection(res.tipDeflectionM) * 10, // scaled for readability or dual axis
            sf: Math.min(10, res.minSafetyFactorYield),
          };
        });

        config = {
          type: 'bar',
          data: {
            labels: matComparisons.map((m) => m.name),
            datasets: [
              {
                label: `Half-Wing Mass (${u.massLabel})`,
                data: matComparisons.map((m) => m.mass),
                backgroundColor: '#38bdf8',
                yAxisID: 'y',
              },
              {
                label: 'Yield Safety Factor',
                data: matComparisons.map((m) => m.sf),
                backgroundColor: '#10b981',
                yAxisID: 'y1',
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            plugins: {
              legend: { labels: { color: '#cbd5e1', font: { size: 10 } } },
            },
            scales: {
              x: { ticks: { color: '#94a3b8', font: { size: 10 } }, grid: { color: '#1e293b' } },
              y: {
                position: 'left',
                title: { display: true, text: `Mass (${u.massLabel})`, color: '#38bdf8', font: { size: 10 } },
                ticks: { color: '#94a3b8', font: { size: 10 } },
                grid: { color: '#1e293b' },
              },
              y1: {
                position: 'right',
                title: { display: true, text: 'Safety Factor', color: '#10b981', font: { size: 10 } },
                ticks: { color: '#10b981', font: { size: 10 } },
                grid: { drawOnChartArea: false },
              },
            },
          },
        };
      } else {
        // Spanwise line charts with synchronized station click & highlight marker
        const makePointRadii = (arrLen: number) =>
          Array.from({ length: arrLen }, (_, i) => (i === selectedIdx ? 5 : 0));

        let datasets: any[] = [];
        let yAxisLabel = '';

        if (activeChart === 'sfd') {
          yAxisLabel = `Shear Force V (${u.forceLabel})`;
          datasets = [
            {
              label: `Shear Force (${u.forceLabel})`,
              data: sts.map((s) => u.convertForce(s.shearForceN)),
              borderColor: '#38bdf8',
              backgroundColor: 'rgba(56,189,248,0.16)',
              fill: true,
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
              pointBackgroundColor: '#fbbf24',
            },
          ];
        } else if (activeChart === 'bmd') {
          yAxisLabel = `Bending Moment M (${u.momentLabel})`;
          datasets = [
            {
              label: `Bending Moment (${u.momentLabel})`,
              data: sts.map((s) => u.convertMoment(s.bendingMomentNm)),
              borderColor: '#f59e0b',
              backgroundColor: 'rgba(245,158,11,0.16)',
              fill: true,
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
              pointBackgroundColor: '#38bdf8',
            },
          ];
        } else if (activeChart === 'deflection') {
          yAxisLabel = `Vertical Deflection δ (${u.deflectionLabel})`;
          datasets = [
            {
              label: `Vertical Deflection (${u.deflectionLabel})`,
              data: sts.map((s) => u.convertDeflection(s.deflectionM)),
              borderColor: '#34d399',
              backgroundColor: 'rgba(52,211,153,0.15)',
              fill: true,
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
              pointBackgroundColor: '#fbbf24',
            },
          ];
        } else if (activeChart === 'bending-stress') {
          yAxisLabel = `Bending Stress σ (${u.stressLabel})`;
          datasets = [
            {
              label: `Upper Skin σ_top (${u.stressLabel})`,
              data: sts.map((s) => u.convertStress(s.bendingStressTopMPa)),
              borderColor: '#fb7185',
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
            },
            {
              label: `Lower Skin σ_bot (${u.stressLabel})`,
              data: sts.map((s) => u.convertStress(s.bendingStressBotMPa)),
              borderColor: '#38bdf8',
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
            },
          ];
        } else if (activeChart === 'shear-stress') {
          yAxisLabel = `Web Shear Stress τ (${u.stressLabel})`;
          datasets = [
            {
              label: `Shear Stress τ (${u.stressLabel})`,
              data: sts.map((s) => u.convertStress(s.shearStressMPa)),
              borderColor: '#a78bfa',
              backgroundColor: 'rgba(167,139,250,0.16)',
              fill: true,
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
            },
          ];
        } else if (activeChart === 'lift') {
          yAxisLabel = 'Distributed Load (kN/m)';
          datasets = [
            {
              label: 'Aero Lift Intensity (kN/m)',
              data: sts.map((s) => s.liftIntensityNpm / 1000),
              borderColor: '#38bdf8',
              backgroundColor: 'rgba(56,189,248,0.15)',
              fill: true,
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
            },
            {
              label: 'Net Upward Load w_net (kN/m)',
              data: sts.map((s) => s.netDistributedLoadNpm / 1000),
              borderColor: '#f59e0b',
              borderDash: [4, 3],
              borderWidth: 1.6,
              pointRadius: 0,
            },
          ];
        } else {
          yAxisLabel = 'Safety Factor (capped at 10)';
          datasets = [
            {
              label: 'Yield Safety Factor',
              data: sts.map((s) => Math.min(10, s.safetyFactorYield)),
              borderColor: '#34d399',
              borderWidth: 2,
              pointRadius: makePointRadii(sts.length),
            },
            {
              label: 'FAR 1.5 Ultimate Line',
              data: sts.map(() => 1.5),
              borderColor: '#fb7185',
              borderDash: [5, 4],
              borderWidth: 1.5,
              pointRadius: 0,
            },
          ];
        }

        config = {
          type: 'line',
          data: { labels: spanLabels, datasets },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: 'index', intersect: false },
            onClick: (_evt: unknown, elements: Array<{ index: number }>) => {
              if (elements.length > 0) {
                const idx = elements[0].index;
                const eta = idx / Math.max(1, sts.length - 1);
                onSelectStationEta(eta);
              }
            },
            plugins: {
              legend: {
                labels: { color: '#cbd5e1', font: { size: 10 }, boxWidth: 12 },
              },
              tooltip: {
                backgroundColor: '#0f1521',
                borderColor: '#334155',
                borderWidth: 1,
                titleColor: '#f1f5f9',
                bodyColor: '#cbd5e1',
              },
            },
            scales: {
              x: {
                title: {
                  display: true,
                  text: `Distance from Wing Root (${u.lengthLabel}) — Click chart to highlight 3D wing station`,
                  color: '#94a3b8',
                  font: { size: 10 },
                },
                ticks: { color: '#94a3b8', maxTicksLimit: 11, font: { size: 10 } },
                grid: { color: '#1e293b' },
              },
              y: {
                title: { display: true, text: yAxisLabel, color: '#94a3b8', font: { size: 10 } },
                ticks: { color: '#94a3b8', font: { size: 10 } },
                grid: { color: '#1e293b' },
              },
            },
          },
        };
      }

      chartInstanceRef.current = new Chart(canvas, config);

      return () => {
        chartInstanceRef.current?.destroy();
        chartInstanceRef.current = null;
      };
    }, [
      activeChart,
      collapsed,
      analysis,
      selectedStationEta,
      unitSystem,
      aircraft,
      geometry,
      spar,
      rib,
      skinStringer,
      loads,
    ]);

    const activeIdx = Math.min(
      analysis.stations.length - 1,
      Math.max(0, Math.round(selectedStationEta * (analysis.stations.length - 1)))
    );
    const st = analysis.stations[activeIdx];

    return (
      <section
        aria-label="Engineering Analysis Charts"
        className={`shrink-0 bg-[#0F1521] border-t border-slate-800 flex flex-col transition-all ${
          collapsed ? 'h-9' : 'h-[235px]'
        }`}
      >
        {/* Chart Tabs Bar */}
        <div className="h-9 px-2.5 border-b border-slate-800 flex items-center justify-between gap-2 bg-[#0B0F17]">
          <div className="flex items-center gap-0.5 overflow-x-auto min-w-0">
            {CHART_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveChart(t.id);
                  if (collapsed) setCollapsed(false);
                }}
                className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeChart === t.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/60'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {st && !collapsed && (
              <span className="hidden xl:inline font-mono-tabular text-[10px] text-slate-400 whitespace-nowrap">
                η={Math.round(st.eta * 100)}% · V={u.convertForce(st.shearForceN).toFixed(0)} {u.forceLabel} · M={u.convertMoment(st.bendingMomentNm).toFixed(0)} {u.momentLabel}
              </span>
            )}
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand analysis charts' : 'Collapse analysis charts'}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              {collapsed ? (
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {!collapsed && (
          <div className="flex-1 p-2.5 min-h-0">
            <canvas ref={canvasRef} className="w-full h-full" />
          </div>
        )}
      </section>
    );
  }
);
