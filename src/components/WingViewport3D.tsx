import { ChevronDown, ChevronUp, Maximize2, Minimize2 } from 'lucide-react';
import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { CameraPreset, WingSceneManager, WingSceneState } from '../three/WingSceneManager';
import { SurfaceOverlayMode, UnitSystem } from '../types/engineering';
import { getUnitConverters } from '../utils/units';

export interface WingViewportHandle {
  captureSnapshot: () => string | null;
}

interface WingViewport3DProps {
  sceneState: WingSceneState;
  onChangeOverlayMode: (mode: SurfaceOverlayMode) => void;
  onChangeExploded: (val: number) => void;
  onChangeDeformationScale: (val: number) => void;
  onToggleGhost: () => void;
  onToggleLiftVectors: () => void;
  onToggleAnnotations: () => void;
  onToggleCameraMode: () => void;
  onSelectSpanEta: (eta: number) => void;
  onSelectComponent: (componentId: string | null, ribIndex: number | null) => void;
  unitSystem: UnitSystem;
}

export const WingViewport3D = React.forwardRef<WingViewportHandle, WingViewport3DProps>(
  (
    {
      sceneState,
      onChangeOverlayMode,
      onChangeExploded,
      onChangeDeformationScale,
      onToggleGhost,
      onToggleLiftVectors,
      onToggleAnnotations,
      onToggleCameraMode,
      onSelectSpanEta,
      onSelectComponent,
      unitSystem,
    },
    ref
  ) => {
    const mountRef = useRef<HTMLDivElement>(null);
    const viewportRootRef = useRef<HTMLDivElement>(null);
    const managerRef = useRef<WingSceneManager | null>(null);
    const callbacksRef = useRef({ onSelectComponent, onSelectSpanEta });
    callbacksRef.current = { onSelectComponent, onSelectSpanEta };

    const [dockCollapsed, setDockCollapsed] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const prevAircraftIdRef = useRef<string>(sceneState.aircraft.id);
    const didInitialStateEffect = useRef(false);
    const didInitialMarkerEffect = useRef(false);

    useImperativeHandle(ref, () => ({
      captureSnapshot: () => managerRef.current?.captureSnapshotDataUrl() ?? null,
    }));

    // Mount WebGL scene once
    useEffect(() => {
      const el = mountRef.current;
      if (!el) return;

      const mgr = new WingSceneManager(el, {
        onSelectComponent: (cId, rIdx) => callbacksRef.current.onSelectComponent(cId, rIdx),
        onSelectSpanEta: (eta) => callbacksRef.current.onSelectSpanEta(eta),
      });
      managerRef.current = mgr;
      mgr.updateState(sceneState, true);

      return () => {
        mgr.dispose();
        managerRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Update 3D geometry when structural/load/viz state changes
    useEffect(() => {
      if (!didInitialStateEffect.current) {
        didInitialStateEffect.current = true;
        return;
      }
      const mgr = managerRef.current;
      if (!mgr) return;
      const resetCam = prevAircraftIdRef.current !== sceneState.aircraft.id;
      prevAircraftIdRef.current = sceneState.aircraft.id;
      mgr.updateState(sceneState, resetCam);
    }, [
      sceneState.aircraft,
      sceneState.geometry,
      sceneState.spar,
      sceneState.rib,
      sceneState.skinStringer,
      sceneState.loads,
      sceneState.analysis,
      sceneState.vizMode,
      sceneState.overlayMode,
      sceneState.explodedAmount,
      sceneState.deformationScale,
      sceneState.showUndeformedGhost,
      sceneState.showLiftVectors,
      sceneState.showAnnotations,
      sceneState.selectedComponentId,
      sceneState.highlightedRibIndex,
      sceneState.componentTree,
      sceneState.cameraMode,
    ]);

    // Fast update when only span station cursor changes
    useEffect(() => {
      if (!didInitialMarkerEffect.current) {
        didInitialMarkerEffect.current = true;
        return;
      }
      managerRef.current?.updateStationMarkerOnly(sceneState);
    }, [sceneState.selectedStationEta]);

    useEffect(() => {
      const onFsChange = () => {
        setIsFullscreen(Boolean(document.fullscreenElement));
      };
      document.addEventListener('fullscreenchange', onFsChange);
      return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    const toggleFullscreen = () => {
      const root = viewportRootRef.current;
      if (!root) return;
      if (!document.fullscreenElement) {
        root.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    };

    const handleCameraPreset = (preset: CameraPreset) => {
      managerRef.current?.setCameraPreset(preset);
    };

    const u = getUnitConverters(unitSystem);
    const activeStationIdx = Math.min(
      sceneState.analysis.stations.length - 1,
      Math.max(
        0,
        Math.round(sceneState.selectedStationEta * (sceneState.analysis.stations.length - 1))
      )
    );
    const activeSt = sceneState.analysis.stations[activeStationIdx];

    const overlayModes: { id: SurfaceOverlayMode; label: string }[] = [
      { id: 'material', label: 'CAD Material' },
      { id: 'bending-stress', label: 'Bending σ' },
      { id: 'shear-stress', label: 'Shear τ' },
      { id: 'safety-factor', label: 'Safety Factor' },
      { id: 'lift-load', label: 'Aero Lift' },
    ];

    return (
      <div
        ref={viewportRootRef}
        className="relative flex-1 min-h-[340px] bg-[#0C121E] overflow-hidden select-none"
      >
        {/* Dedicated empty WebGL mount div outside React overlays */}
        <div
          ref={mountRef}
          data-testid="three-wing-canvas-mount"
          className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing"
        />

        {/* Top-Left Quiet Engineering Readout (no backdrop-blur over WebGL) */}
        <div className="absolute top-3 left-3 z-10 pointer-events-none bg-[#0F1521]/92 border border-slate-800 rounded px-3 py-2 text-[11px]">
          <div className="font-display font-semibold text-slate-100">
            {sceneState.aircraft.designation} · Wing Box 3D
          </div>
          <div className="font-mono-tabular text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
            <span>
              b/2 = {u.convertLength(sceneState.analysis.semiSpanM).toFixed(2)} {u.lengthLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>AR = {sceneState.analysis.aspectRatio.toFixed(2)}</span>
            <span aria-hidden="true">·</span>
            <span>
              δ_tip = {u.convertDeflection(sceneState.analysis.tipDeflectionM).toFixed(3)}{' '}
              {u.deflectionLabel}
            </span>
          </div>
          {activeSt && (
            <div className="font-mono-tabular text-sky-300 mt-1">
              Station η={(activeSt.eta * 100).toFixed(0)}% (y={u.convertLength(activeSt.yM).toFixed(2)} {u.lengthLabel}): V={u.convertForce(activeSt.shearForceN).toFixed(1)} {u.forceLabel} · M={u.convertMoment(activeSt.bendingMomentNm).toFixed(1)} {u.momentLabel}
            </div>
          )}
        </div>

        {/* Top-Right Camera Presets & Projection */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1 bg-[#0F1521]/92 border border-slate-800 rounded p-1">
          {(['iso', 'top', 'front', 'root', 'tip'] as CameraPreset[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handleCameraPreset(p)}
              className="px-2 py-1 rounded text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white capitalize cursor-pointer whitespace-nowrap"
            >
              {p}
            </button>
          ))}
          <span className="w-px h-4 bg-slate-700 mx-0.5" aria-hidden="true" />
          <button
            type="button"
            onClick={onToggleCameraMode}
            className="px-2 py-1 rounded text-[11px] font-mono-tabular text-sky-300 hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            {sceneState.cameraMode === 'perspective' ? 'Persp' : 'Ortho'}
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen 3D viewport'}
            className="p-1 rounded text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Color Legend when Heatmap Active */}
        {sceneState.overlayMode !== 'material' && (
          <div className="absolute top-20 right-3 z-10 pointer-events-none bg-[#0F1521]/92 border border-slate-800 rounded px-2.5 py-2 text-[10px] font-mono-tabular">
            <div className="text-slate-300 mb-1">
              {sceneState.overlayMode === 'bending-stress' && `Bending Stress (${u.stressLabel})`}
              {sceneState.overlayMode === 'shear-stress' && `Shear Stress (${u.stressLabel})`}
              {sceneState.overlayMode === 'safety-factor' && 'Yield Safety Factor (5.0 -> 1.0)'}
              {sceneState.overlayMode === 'lift-load' && 'Spanwise Lift Intensity'}
            </div>
            <div
              className="w-36 h-2 rounded"
              style={{
                background:
                  'linear-gradient(90deg, #1447b8 0%, #1abae8 25%, #2ede75 50%, #f5b319 75%, #eb2e2e 100%)',
              }}
            />
            <div className="flex justify-between text-slate-400 mt-0.5">
              <span>Low</span>
              <span>Mid</span>
              <span>Critical</span>
            </div>
          </div>
        )}

        {/* Bottom Center Unified Collapsible Dock */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10 w-[min(860px,95%)] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-0.5 rounded-t border border-b-0 border-slate-700 bg-[#0F1521]/95 text-[10px] font-medium text-slate-300 hover:text-white cursor-pointer"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3 h-3" aria-hidden="true" />
                <span>Show 3D Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3 h-3" aria-hidden="true" />
                <span>Hide 3D Controls</span>
              </>
            )}
          </button>

          {!dockCollapsed && (
            <div className="w-full bg-[#0F1521]/95 border border-slate-700 rounded-lg px-3.5 py-2.5 space-y-2 shadow-xl">
              {/* Row 1: Overlay Mode + Toggle Pills */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-[#0B0F17] border border-slate-800 rounded p-0.5">
                  {overlayModes.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onChangeOverlayMode(m.id)}
                      className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        sceneState.overlayMode === m.id
                          ? 'bg-sky-600 text-white'
                          : 'text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleLiftVectors}
                    className={`px-2 py-1 rounded border text-[11px] cursor-pointer whitespace-nowrap ${
                      sceneState.showLiftVectors
                        ? 'bg-sky-950/60 border-sky-500 text-sky-200'
                        : 'bg-[#151C28] border-slate-700 text-slate-400'
                    }`}
                  >
                    Lift Vectors
                  </button>
                  <button
                    type="button"
                    onClick={onToggleGhost}
                    className={`px-2 py-1 rounded border text-[11px] cursor-pointer whitespace-nowrap ${
                      sceneState.showUndeformedGhost
                        ? 'bg-sky-950/60 border-sky-500 text-sky-200'
                        : 'bg-[#151C28] border-slate-700 text-slate-400'
                    }`}
                  >
                    Undeformed Ghost
                  </button>
                  <button
                    type="button"
                    onClick={onToggleAnnotations}
                    className={`px-2 py-1 rounded border text-[11px] cursor-pointer whitespace-nowrap ${
                      sceneState.showAnnotations
                        ? 'bg-sky-950/60 border-sky-500 text-sky-200'
                        : 'bg-[#151C28] border-slate-700 text-slate-400'
                    }`}
                  >
                    Dimensions
                  </button>
                </div>
              </div>

              {/* Row 2: Sliders for Explode, Deflection Scale, and Span Station */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-[11px]">
                <label className="flex items-center gap-2">
                  <span className="text-slate-400 whitespace-nowrap w-20">Explode View</span>
                  <input
                    type="range"
                    aria-label="Explode wing assembly"
                    min={0}
                    max={1}
                    step={0.02}
                    value={sceneState.explodedAmount}
                    onChange={(e) => onChangeExploded(parseFloat(e.target.value))}
                    className="flex-1 h-1"
                  />
                  <span className="font-mono-tabular text-slate-200 w-9 text-right">
                    {Math.round(sceneState.explodedAmount * 100)}%
                  </span>
                </label>

                <label className="flex items-center gap-2">
                  <span className="text-slate-400 whitespace-nowrap w-24">Deflect Scale</span>
                  <input
                    type="range"
                    aria-label="Deformation visual exaggeration scale"
                    min={0}
                    max={8}
                    step={0.25}
                    value={sceneState.deformationScale}
                    onChange={(e) => onChangeDeformationScale(parseFloat(e.target.value))}
                    className="flex-1 h-1"
                  />
                  <span className="font-mono-tabular text-slate-200 w-9 text-right">
                    {sceneState.deformationScale.toFixed(1)}x
                  </span>
                </label>

                <label className="flex items-center gap-2">
                  <span className="text-slate-400 whitespace-nowrap w-24">Span Station</span>
                  <input
                    type="range"
                    aria-label="Select spanwise station"
                    min={0}
                    max={1}
                    step={0.01}
                    value={sceneState.selectedStationEta}
                    onChange={(e) => onSelectSpanEta(parseFloat(e.target.value))}
                    className="flex-1 h-1"
                  />
                  <span className="font-mono-tabular text-sky-300 w-9 text-right">
                    {Math.round(sceneState.selectedStationEta * 100)}%
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
