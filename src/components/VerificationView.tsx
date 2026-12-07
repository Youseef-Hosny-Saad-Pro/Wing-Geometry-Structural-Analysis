import { CheckCircle2, XCircle } from 'lucide-react';
import React, { useMemo } from 'react';
import { runVerificationSuite } from '../engineering/verificationSuite';

export const VerificationView: React.FC = () => {
  const results = useMemo(() => runVerificationSuite(), []);
  const passedCount = results.filter((r) => r.passed).length;

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-[#0B0F17]">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h1 className="font-display text-xl font-bold text-slate-100">
              Engineering Verification & Analytical Benchmarks
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Live numerical verification against closed-form Euler-Bernoulli cantilever solutions, calculus derivative identities, boundary conditions, and mesh convergence. Developed &amp; Owned by Eng. Yosef Hosny Saad.
            </p>
          </div>
          <div className="bg-[#151C28] border border-slate-700 rounded px-3.5 py-2 font-mono-tabular text-xs">
            <span className={passedCount === results.length ? 'text-emerald-400' : 'text-rose-400'}>
              {passedCount} / {results.length} Benchmarks Passed
            </span>
          </div>
        </div>

        <div className="space-y-3">
          {results.map((r) => (
            <div
              key={r.id}
              className="bg-[#0F1521] border border-slate-800 rounded p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {r.passed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                  )}
                  <h2 className="text-sm font-semibold text-slate-100">{r.title}</h2>
                </div>
                <p className="text-xs text-slate-400">{r.description}</p>
                <div className="text-[11px] font-mono-tabular text-sky-300">
                  {r.analyticalFormula}
                </div>
                <div className="text-[11px] text-slate-400">{r.details}</div>
              </div>

              <div className="shrink-0 bg-[#151C28] border border-slate-800 rounded p-3 font-mono-tabular text-xs min-w-[220px] space-y-1">
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Expected:</span>
                  <span className="text-slate-100">
                    {Math.abs(r.expectedValue) > 1000
                      ? r.expectedValue.toExponential(4)
                      : r.expectedValue.toFixed(5)}{' '}
                    {r.unit}
                  </span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="text-slate-400">Computed:</span>
                  <span className="text-slate-100">
                    {Math.abs(r.computedValue) > 1000
                      ? r.computedValue.toExponential(4)
                      : r.computedValue.toFixed(5)}{' '}
                    {r.unit}
                  </span>
                </div>
                <div className="flex justify-between gap-4 border-t border-slate-800 pt-1">
                  <span className="text-slate-400">Rel. Error:</span>
                  <span className={r.passed ? 'text-emerald-400' : 'text-rose-400'}>
                    {r.relativeErrorPct.toFixed(5)}% (&lt; {r.tolerancePct}%)
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
