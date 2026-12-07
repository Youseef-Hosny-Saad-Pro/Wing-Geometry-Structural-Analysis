import { AlertTriangle, FileJson, FileSpreadsheet, FileText, Image as ImageIcon, X } from 'lucide-react';
import React from 'react';
import {
  exportConfigurationJSON,
  exportDataUrlPNG,
  exportEngineeringPDFReport,
  exportResultsCSV,
  ExportPayload,
} from '../utils/exportUtils';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  payload: ExportPayload;
  onCaptureViewportPng: () => string | null;
  onGetChartPngs: () => { sfd?: string; bmd?: string; deflection?: string };
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  payload,
  onCaptureViewportPng,
  onGetChartPngs,
}) => {
  if (!open) return null;

  const handleExportPdf = () => {
    const viewportSnapshotDataUrl = onCaptureViewportPng();
    const charts = onGetChartPngs();
    exportEngineeringPDFReport(payload, {
      viewportSnapshotDataUrl,
      sfdChartDataUrl: charts.sfd,
      bmdChartDataUrl: charts.bmd,
      deflectionChartDataUrl: charts.deflection,
    });
  };

  const handleExport3DPng = () => {
    const url = onCaptureViewportPng();
    if (url) {
      exportDataUrlPNG(url, `${payload.aircraft.id}_3d_wing.png`);
    }
  };

  const handleExportChartPngs = () => {
    const charts = onGetChartPngs();
    if (charts.sfd) exportDataUrlPNG(charts.sfd, `${payload.aircraft.id}_SFD.png`);
    if (charts.bmd) exportDataUrlPNG(charts.bmd, `${payload.aircraft.id}_BMD.png`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-modal-title"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#0F1521] border border-slate-700 rounded-lg shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <h2 id="export-modal-title" className="font-display text-sm font-bold text-slate-100">
            Export Engineering Report & Data
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="bg-amber-950/40 border border-amber-700/50 rounded p-3 flex items-start gap-2.5 text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              <strong>Engineering Notice:</strong> AeroWing Studio is an educational and preliminary conceptual analysis tool using simplified Euler-Bernoulli beam & wing-box models. It is not a certified aircraft structural substantiation system.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportPdf}
              className="flex items-center gap-2.5 p-3 rounded border border-sky-600/60 bg-sky-950/40 hover:bg-sky-900/50 text-left cursor-pointer"
            >
              <FileText className="w-4 h-4 text-sky-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold text-slate-100">PDF Engineering Report</div>
                <div className="text-[11px] text-slate-400">Summary, SFD/BMD & 3D capture</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => exportResultsCSV(payload)}
              className="flex items-center gap-2.5 p-3 rounded border border-slate-700 bg-[#151C28] hover:border-slate-500 text-left cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold text-slate-100">Spanwise Results (CSV)</div>
                <div className="text-[11px] text-slate-400">101 stations V, M, σ, τ, δ, SF</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => exportConfigurationJSON(payload)}
              className="flex items-center gap-2.5 p-3 rounded border border-slate-700 bg-[#151C28] hover:border-slate-500 text-left cursor-pointer"
            >
              <FileJson className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold text-slate-100">Configuration (JSON)</div>
                <div className="text-[11px] text-slate-400">Geometry, spars, loads & summary</div>
              </div>
            </button>

            <button
              type="button"
              onClick={handleExport3DPng}
              className="flex items-center gap-2.5 p-3 rounded border border-slate-700 bg-[#151C28] hover:border-slate-500 text-left cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-indigo-400 shrink-0" aria-hidden="true" />
              <div>
                <div className="font-semibold text-slate-100">3D Wing Snapshot (PNG)</div>
                <div className="text-[11px] text-slate-400">Current Three.js viewport frame</div>
              </div>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportChartPngs}
            className="w-full py-2 px-3 rounded border border-slate-700 bg-[#151C28] hover:border-slate-500 text-slate-200 font-medium cursor-pointer"
          >
            Download SFD & BMD Charts as PNG
          </button>

          <div className="pt-2 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between">
            <span>Owner &amp; Developer</span>
            <span className="text-slate-200 font-medium">Eng. Yosef Hosny Saad</span>
          </div>
        </div>
      </div>
    </div>
  );
};
