import { ChevronDown, ChevronRight } from 'lucide-react';
import React, { useState } from 'react';
import { LOAD_CASE_PRESETS } from '../data/loadCases';
import {
  FlightLoadParams,
  LiftDistributionModel,
  RibDesignParams,
  SkinStringerParams,
  SparDesignParams,
  UnitSystem,
  WingAnalysisResult,
} from '../types/engineering';
import { getUnitConverters } from '../utils/units';

interface RightSidebarProps {
  loads: FlightLoadParams;
  onChangeLoads: (next: FlightLoadParams) => void;
  onSelectLoadCase: (id: string) => void;
  spar: SparDesignParams;
  onChangeSpar: (next: SparDesignParams) => void;
  rib: RibDesignParams;
  onChangeRib: (next: RibDesignParams) => void;
  skinStringer: SkinStringerParams;
  onChangeSkinStringer: (next: SkinStringerParams) => void;
  analysis: WingAnalysisResult;
  unitSystem: UnitSystem;
}

const LIFT_MODEL_NOTES: Record<LiftDistributionModel, string> = {
  elliptical:
    'Minimum induced drag Prandtl elliptical spanload q(η) ∝ √(1−η²); center of pressure at 4/(3π) ≈ 42.4% semi-span.',
  uniform:
    'Constant rectangular loading q(η) = const; conservative upper bound pushing lift outboard (y_cp = 50% semi-span).',
  trapezoidal:
    'Linearly tapered spanload dropping 55% from root to tip; approximates moderately swept wings.',
  'chord-proportional':
    'Local lift proportional to geometric chord c(η) (constant section Cl approximation).',
  'user-defined':
    'Parametric root/tip skew curve allowing direct study of inboard vs. outboard load shifting.',
};

export const RightSidebar: React.FC<RightSidebarProps> = ({
  loads,
  onChangeLoads,
  onSelectLoadCase,
  spar,
  onChangeSpar,
  rib,
  onChangeRib,
  skinStringer,
  onChangeSkinStringer,
  analysis,
  unitSystem,
}) => {
  const u = getUnitConverters(unitSystem);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    results: true,
    loading: true,
    masses: false,
    spars: false,
    ribsSkin: false,
  });

  const toggleGroup = (key: string) =>
    setOpenGroups((prev) => ({ ...prev, [key]: !prev[key] }));

  const sfBadge =
    analysis.minSafetyFactorYield >= 1.5
      ? { text: '● Safe (SF ≥ 1.5)', cls: 'text-emerald-400' }
      : analysis.minSafetyFactorYield >= 1.0
      ? { text: '▲ Marginal (1.0 ≤ SF < 1.5)', cls: 'text-amber-400' }
      : { text: '✖ Yield Exceeded (SF < 1.0)', cls: 'text-rose-400' };

  return (
    <aside
      aria-label="Engineering Parameters and Structural Results"
      className="w-[320px] xl:w-[340px] shrink-0 bg-[#0F1521] border-l border-slate-800 flex flex-col h-full overflow-y-auto text-xs"
    >
      {/* Accordion 1: Structural Results Summary */}
      <AccordionSection
        title="Structural Analysis Results"
        isOpen={openGroups.results}
        onToggle={() => toggleGroup('results')}
      >
        <div className="space-y-2">
          <div className={`font-semibold text-[11px] ${sfBadge.cls}`}>{sfBadge.text}</div>

          <div className="grid grid-cols-2 gap-1.5 font-mono-tabular">
            <KpiBox
              label="Root Shear (V₀)"
              value={`${u.convertForce(analysis.rootReactionShearN).toFixed(1)} ${u.forceLabel}`}
            />
            <KpiBox
              label="Root Moment (M₀)"
              value={`${u.convertMoment(analysis.rootBendingMomentNm).toFixed(0)} ${u.momentLabel}`}
            />
            <KpiBox
              label="Max Tensile σ"
              value={`${u.convertStress(analysis.maxTensileStressMPa).toFixed(1)} ${u.stressLabel}`}
            />
            <KpiBox
              label="Max Compressive σ"
              value={`${u.convertStress(analysis.maxCompressiveStressMPa).toFixed(1)} ${u.stressLabel}`}
            />
            <KpiBox
              label="Max Shear τ"
              value={`${u.convertStress(analysis.maxShearStressMPa).toFixed(1)} ${u.stressLabel}`}
            />
            <KpiBox
              label="Max von Mises"
              value={`${u.convertStress(analysis.maxVonMisesMPa).toFixed(1)} ${u.stressLabel}`}
            />
            <KpiBox
              label="Yield / Ult SF"
              value={`${analysis.minSafetyFactorYield.toFixed(2)} / ${analysis.minSafetyFactorUltimate.toFixed(2)}`}
            />
            <KpiBox
              label="Tip Deflection"
              value={`${u.convertDeflection(analysis.tipDeflectionM).toFixed(3)} ${u.deflectionLabel}`}
            />
            <KpiBox
              label="Half-Wing Mass"
              value={`${u.convertMass(analysis.massBreakdown.totalHalfWingKg).toFixed(0)} ${u.massLabel}`}
            />
            <KpiBox
              label="Critical Station"
              value={`η = ${(analysis.criticalLocationEta * 100).toFixed(0)}%`}
            />
          </div>
        </div>
      </AccordionSection>

      {/* Accordion 2: Flight Conditions & Aerodynamic Loading */}
      <AccordionSection
        title="Flight Conditions & Aero Loads"
        isOpen={openGroups.loading}
        onToggle={() => toggleGroup('loading')}
      >
        <div className="space-y-2.5">
          <label className="block">
            <span className="text-[11px] text-slate-400 block mb-1">Load Case Preset</span>
            <select
              value={loads.loadCaseId}
              onChange={(e) => onSelectLoadCase(e.target.value)}
              className="w-full bg-[#151C28] border border-slate-700 rounded px-2 py-1 text-slate-100"
            >
              {LOAD_CASE_PRESETS.map((lc) => (
                <option key={lc.id} value={lc.id}>
                  {lc.name}
                </option>
              ))}
            </select>
          </label>

          <ParamSlider
            label="Load Factor n (g)"
            value={loads.loadFactorG}
            min={-1.5}
            max={4.0}
            step={0.05}
            onChange={(v) =>
              onChangeLoads({ ...loads, loadCaseId: 'custom', loadFactorG: v })
            }
          />

          <ParamSlider
            label="Aircraft Weight (kg)"
            value={loads.aircraftWeightKg}
            min={Math.round(loads.mtowKg * 0.45)}
            max={Math.round(loads.mtowKg * 1.05)}
            step={250}
            onChange={(v) => onChangeLoads({ ...loads, aircraftWeightKg: v })}
          />

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-300">Compute Lift from ρ·V²·S·C_L</span>
            <input
              type="checkbox"
              aria-label="Compute lift from dynamic pressure"
              checked={loads.useDynamicAeroLift}
              onChange={(e) =>
                onChangeLoads({ ...loads, useDynamicAeroLift: e.target.checked })
              }
              className="cursor-pointer"
            />
          </div>

          {loads.useDynamicAeroLift && (
            <div className="space-y-2 pl-2 border-l border-slate-700">
              <ParamSlider
                label="Flight Velocity V (m/s)"
                value={loads.flightVelocityMs}
                min={65}
                max={310}
                step={2}
                onChange={(v) => onChangeLoads({ ...loads, flightVelocityMs: v })}
              />
              <ParamSlider
                label="Air Density ρ (kg/m³)"
                value={loads.airDensityKgM3}
                min={0.2}
                max={1.225}
                step={0.025}
                onChange={(v) => onChangeLoads({ ...loads, airDensityKgM3: v })}
              />
              <ParamSlider
                label="Lift Coefficient C_L"
                value={loads.liftCoefficient}
                min={-0.6}
                max={2.0}
                step={0.02}
                onChange={(v) => onChangeLoads({ ...loads, liftCoefficient: v })}
              />
            </div>
          )}

          <label className="block">
            <span className="text-[11px] text-slate-400 block mb-1">
              Spanwise Lift Distribution
            </span>
            <select
              value={loads.liftDistribution}
              onChange={(e) =>
                onChangeLoads({
                  ...loads,
                  liftDistribution: e.target.value as LiftDistributionModel,
                })
              }
              className="w-full bg-[#151C28] border border-slate-700 rounded px-2 py-1 text-slate-100"
            >
              <option value="elliptical">Elliptical Distribution</option>
              <option value="uniform">Uniform Distribution</option>
              <option value="trapezoidal">Trapezoidal Distribution</option>
              <option value="chord-proportional">Chord-Proportional Lift</option>
              <option value="user-defined">User-Defined Skew Curve</option>
            </select>
          </label>

          {loads.liftDistribution === 'user-defined' && (
            <ParamSlider
              label="Outboard Skew Factor"
              value={loads.userLiftShapeControl}
              min={0.1}
              max={0.9}
              step={0.05}
              onChange={(v) => onChangeLoads({ ...loads, userLiftShapeControl: v })}
            />
          )}

          <p className="text-[10px] text-slate-400 leading-snug bg-[#151C28] border border-slate-800 rounded p-2">
            {LIFT_MODEL_NOTES[loads.liftDistribution]}
          </p>
        </div>
      </AccordionSection>

      {/* Accordion 3: Fuel, Engines & Concentrated Loads */}
      <AccordionSection
        title="Fuel, Engines & Point Loads"
        isOpen={openGroups.masses}
        onToggle={() => toggleGroup('masses')}
      >
        <div className="space-y-2.5">
          <ParamSlider
            label="Fuel Tank Fill (%)"
            value={Math.round(loads.fuelLoadFraction * 100)}
            min={0}
            max={100}
            step={5}
            onChange={(v) => onChangeLoads({ ...loads, fuelLoadFraction: v / 100 })}
          />
          <ParamSlider
            label="Engine Mass (kg)"
            value={loads.engineMassKg}
            min={0}
            max={11000}
            step={100}
            onChange={(v) => onChangeLoads({ ...loads, engineMassKg: v })}
          />
          <ParamSlider
            label="Engine Span Pos (η)"
            value={loads.engineSpanFrac}
            min={0.15}
            max={0.75}
            step={0.01}
            onChange={(v) => onChangeLoads({ ...loads, engineSpanFrac: v })}
          />
          <ParamSlider
            label="Wingtip Point Load (kN)"
            value={loads.tipPointLoadKN}
            min={-50}
            max={50}
            step={1}
            onChange={(v) => onChangeLoads({ ...loads, tipPointLoadKN: v })}
          />
          <ParamSlider
            label="Asymmetry Roll Factor"
            value={loads.asymmetryFactor}
            min={0.6}
            max={1.5}
            step={0.05}
            onChange={(v) => onChangeLoads({ ...loads, asymmetryFactor: v })}
          />
        </div>
      </AccordionSection>

      {/* Accordion 4: Spar Design */}
      <AccordionSection
        title="Wing Spar Engineering"
        isOpen={openGroups.spars}
        onToggle={() => toggleGroup('spars')}
      >
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400">Main Spar Count</span>
            <div className="flex gap-1">
              {([2, 3] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => onChangeSpar({ ...spar, sparCount: cnt })}
                  className={`px-2.5 py-0.5 rounded border text-[11px] cursor-pointer ${
                    spar.sparCount === cnt
                      ? 'bg-sky-600 border-sky-500 text-white'
                      : 'bg-[#151C28] border-slate-700 text-slate-300'
                  }`}
                >
                  {cnt} Spars
                </button>
              ))}
            </div>
          </div>

          <ParamSlider
            label="Front Spar (x/c)"
            value={spar.frontSparChordFrac}
            min={0.1}
            max={0.35}
            step={0.01}
            onChange={(v) => onChangeSpar({ ...spar, frontSparChordFrac: v })}
          />
          <ParamSlider
            label="Rear Spar (x/c)"
            value={spar.rearSparChordFrac}
            min={0.5}
            max={0.78}
            step={0.01}
            onChange={(v) => onChangeSpar({ ...spar, rearSparChordFrac: v })}
          />
          <ParamSlider
            label="Web Thickness (mm)"
            value={spar.webThicknessMm}
            min={3}
            max={40}
            step={0.5}
            onChange={(v) => onChangeSpar({ ...spar, webThicknessMm: v })}
          />
          <ParamSlider
            label="Upper Cap Thick (mm)"
            value={spar.upperCapThicknessMm}
            min={5}
            max={60}
            step={1}
            onChange={(v) => onChangeSpar({ ...spar, upperCapThicknessMm: v })}
          />
          <ParamSlider
            label="Lower Cap Thick (mm)"
            value={spar.lowerCapThicknessMm}
            min={5}
            max={60}
            step={1}
            onChange={(v) => onChangeSpar({ ...spar, lowerCapThicknessMm: v })}
          />
        </div>
      </AccordionSection>

      {/* Accordion 5: Ribs, Skins & Stringers */}
      <AccordionSection
        title="Ribs, Skins & Stringers"
        isOpen={openGroups.ribsSkin}
        onToggle={() => toggleGroup('ribsSkin')}
      >
        <div className="space-y-2.5">
          <ParamSlider
            label="Wing Rib Count"
            value={rib.ribCount}
            min={8}
            max={48}
            step={1}
            onChange={(v) => onChangeRib({ ...rib, ribCount: v })}
          />
          <ParamSlider
            label="Rib Thickness (mm)"
            value={rib.ribThicknessMm}
            min={2}
            max={18}
            step={0.5}
            onChange={(v) => onChangeRib({ ...rib, ribThicknessMm: v })}
          />
          <ParamSlider
            label="Upper Skin Thick (mm)"
            value={skinStringer.upperSkinThicknessMm}
            min={2.5}
            max={30}
            step={0.5}
            onChange={(v) =>
              onChangeSkinStringer({ ...skinStringer, upperSkinThicknessMm: v })
            }
          />
          <ParamSlider
            label="Lower Skin Thick (mm)"
            value={skinStringer.lowerSkinThicknessMm}
            min={2.5}
            max={30}
            step={0.5}
            onChange={(v) =>
              onChangeSkinStringer({ ...skinStringer, lowerSkinThicknessMm: v })
            }
          />
          <ParamSlider
            label="Stringer Count"
            value={skinStringer.stringerCount}
            min={4}
            max={36}
            step={2}
            onChange={(v) =>
              onChangeSkinStringer({ ...skinStringer, stringerCount: v })
            }
          />
          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] text-slate-300">Closed-Box Shear Flow</span>
            <input
              type="checkbox"
              aria-label="Enable closed wing box Bredt-Batho shear flow"
              checked={skinStringer.useClosedWingBoxShearFlow}
              onChange={(e) =>
                onChangeSkinStringer({
                  ...skinStringer,
                  useClosedWingBoxShearFlow: e.target.checked,
                })
              }
              className="cursor-pointer"
            />
          </div>
        </div>
      </AccordionSection>
    </aside>
  );
};

const AccordionSection: React.FC<{
  title: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}> = ({ title, isOpen, onToggle, children }) => (
  <div className="border-b border-slate-800">
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
      className="w-full px-3 py-2.5 flex items-center justify-between text-left bg-[#0F1521] hover:bg-[#151C28] transition-colors cursor-pointer"
    >
      <span className="font-semibold text-slate-200">{title}</span>
      {isOpen ? (
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
      ) : (
        <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
      )}
    </button>
    {isOpen && <div className="px-3 pb-3 pt-1 bg-[#0B0F17]/40">{children}</div>}
  </div>
);

const KpiBox: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="bg-[#151C28] border border-slate-800 rounded px-2 py-1.5">
    <div className="text-[10px] text-slate-400 font-sans truncate">{label}</div>
    <div className="text-xs font-semibold text-slate-100 mt-0.5 truncate">{value}</div>
  </div>
);

const ParamSlider: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}> = ({ label, value, min, max, step, onChange }) => (
  <label className="block space-y-1">
    <div className="flex items-center justify-between text-[11px]">
      <span className="text-slate-400">{label}</span>
      <input
        type="number"
        value={Number(value.toFixed(3))}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const parsed = parseFloat(e.target.value);
          if (!Number.isNaN(parsed)) {
            onChange(Math.max(min, Math.min(max, parsed)));
          }
        }}
        className="w-20 bg-[#151C28] border border-slate-700 rounded px-1.5 py-0.5 text-right font-mono-tabular text-slate-100 text-[11px]"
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
