import React, { useMemo, useRef, useState } from 'react';
import { BottomAnalysisPanel, BottomChartsHandle } from './components/BottomAnalysisPanel';
import { CompareFleetView } from './components/CompareFleetView';
import { ExportModal } from './components/ExportModal';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { SparSectionCanvas } from './components/SparSectionCanvas';
import { TopNavBar, WorkspaceTab } from './components/TopNavBar';
import { VerificationView } from './components/VerificationView';
import { WingViewport3D, WingViewportHandle } from './components/WingViewport3D';
import { DEFAULT_AIRCRAFT_ID, getAircraftById } from './data/aircraftDatabase';
import { LOAD_CASE_PRESETS } from './data/loadCases';
import { analyzeWingStructure } from './engineering/beamSolver';
import {
  buildDefaultComponentTree,
  buildDefaultFlightLoads,
  buildDefaultGeometry,
  buildDefaultRibParams,
  buildDefaultSkinStringerParams,
  buildDefaultSparParams,
} from './engineering/defaultState';
import {
  ComponentTreeNode,
  FlightLoadParams,
  RibDesignParams,
  SkinStringerParams,
  SparDesignParams,
  SurfaceOverlayMode,
  UnitSystem,
  VisualizationMode,
  WingGeometryParams,
} from './types/engineering';
import { exportConfigurationJSON } from './utils/exportUtils';

export default function App() {
  const initialAc = getAircraftById(DEFAULT_AIRCRAFT_ID);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('workbench');
  const [unitSystem, setUnitSystem] = useState<UnitSystem>('SI');
  const [selectedAircraftId, setSelectedAircraftId] = useState<string>(DEFAULT_AIRCRAFT_ID);
  const [geometry, setGeometry] = useState<WingGeometryParams>(() =>
    buildDefaultGeometry(initialAc)
  );
  const [spar, setSpar] = useState<SparDesignParams>(() => buildDefaultSparParams(initialAc));
  const [rib, setRib] = useState<RibDesignParams>(() => buildDefaultRibParams(initialAc));
  const [skinStringer, setSkinStringer] = useState<SkinStringerParams>(() =>
    buildDefaultSkinStringerParams(initialAc)
  );
  const [loads, setLoads] = useState<FlightLoadParams>(() =>
    buildDefaultFlightLoads(initialAc, '1g-level')
  );

  // 3D Visualization controls
  const [vizMode, setVizMode] = useState<VisualizationMode>('complete');
  const [overlayMode, setOverlayMode] = useState<SurfaceOverlayMode>('material');
  const [explodedAmount, setExplodedAmount] = useState(0);
  const [deformationScale, setDeformationScale] = useState(2.0);
  const [showUndeformedGhost, setShowUndeformedGhost] = useState(true);
  const [showLiftVectors, setShowLiftVectors] = useState(false);
  const [showAnnotations, setShowAnnotations] = useState(true);
  const [selectedStationEta, setSelectedStationEta] = useState(0.0);
  const [selectedComponentId, setSelectedComponentId] = useState<string | null>(null);
  const [highlightedRibIndex, setHighlightedRibIndex] = useState<number | null>(null);
  const [componentTree, setComponentTree] = useState<ComponentTreeNode[]>(() =>
    buildDefaultComponentTree()
  );
  const [cameraMode, setCameraMode] = useState<'perspective' | 'orthographic'>('perspective');
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const viewportRef = useRef<WingViewportHandle>(null);
  const chartsRef = useRef<BottomChartsHandle>(null);

  const aircraft = useMemo(() => getAircraftById(selectedAircraftId), [selectedAircraftId]);

  const analysis = useMemo(
    () => analyzeWingStructure(aircraft, geometry, spar, rib, skinStringer, loads, 101),
    [aircraft, geometry, spar, rib, skinStringer, loads]
  );

  const showTempBanner = (msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => setStatusBanner(null), 3000);
  };

  const handleSelectAircraft = (id: string) => {
    const ac = getAircraftById(id);
    setSelectedAircraftId(ac.id);
    setGeometry(buildDefaultGeometry(ac));
    setSpar(buildDefaultSparParams(ac));
    setRib(buildDefaultRibParams(ac));
    setSkinStringer(buildDefaultSkinStringerParams(ac));
    setLoads(buildDefaultFlightLoads(ac, loads.loadCaseId));
    setHighlightedRibIndex(null);
    setSelectedComponentId(null);
    showTempBanner(`Loaded ${ac.designation}`);
  };

  const handleSelectLoadCase = (loadCaseId: string) => {
    const preset = LOAD_CASE_PRESETS.find((p) => p.id === loadCaseId);
    if (!preset) return;
    setLoads((prev) => ({
      ...prev,
      loadCaseId: preset.id,
      loadFactorG: preset.loadFactorG,
      ultimateFactor: preset.ultimateFactor,
      asymmetryFactor: preset.asymmetryRollFactor,
      useDynamicAeroLift: false,
    }));
  };

  const handleResetDefaults = () => {
    setGeometry(buildDefaultGeometry(aircraft));
    setSpar(buildDefaultSparParams(aircraft));
    setRib(buildDefaultRibParams(aircraft));
    setSkinStringer(buildDefaultSkinStringerParams(aircraft));
    setLoads(buildDefaultFlightLoads(aircraft, '1g-level'));
    setComponentTree(buildDefaultComponentTree());
    setExplodedAmount(0);
    setDeformationScale(2.0);
    setHighlightedRibIndex(null);
    setSelectedComponentId(null);
    showTempBanner('Reset to reference defaults');
  };

  const handleSaveConfig = () => {
    exportConfigurationJSON({
      aircraft,
      geometry,
      spar,
      rib,
      skinStringer,
      loads,
      analysis,
      unitSystem,
    });
    showTempBanner('Configuration exported');
  };

  const handleLoadConfigFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.aircraftId) setSelectedAircraftId(parsed.aircraftId);
        if (parsed.geometry) setGeometry(parsed.geometry);
        if (parsed.sparDesign) setSpar(parsed.sparDesign);
        if (parsed.ribDesign) setRib(parsed.ribDesign);
        if (parsed.skinAndStringers) setSkinStringer(parsed.skinAndStringers);
        if (parsed.flightLoads) setLoads(parsed.flightLoads);
        showTempBanner(`Loaded ${file.name}`);
      } catch {
        showTempBanner('Invalid configuration JSON');
      }
    };
    reader.readAsText(file);
  };

  const handleToggleComponentVisible = (id: string) => {
    setComponentTree((prev) =>
      prev.map((n) => (n.id === id ? { ...n, visible: !n.visible } : n))
    );
  };

  const handleChangeComponentOpacity = (id: string, opacity: number) => {
    setComponentTree((prev) =>
      prev.map((n) => (n.id === id ? { ...n, opacity } : n))
    );
  };

  const selectedStationIdx = Math.min(
    analysis.stations.length - 1,
    Math.max(0, Math.round(selectedStationEta * (analysis.stations.length - 1)))
  );
  const activeStation = analysis.stations[selectedStationIdx];

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0B0F17] text-slate-100 overflow-hidden">
      <TopNavBar
        activeTab={activeTab}
        onChangeTab={setActiveTab}
        selectedAircraftId={selectedAircraftId}
        onSelectAircraft={handleSelectAircraft}
        activeLoadCaseId={loads.loadCaseId}
        onSelectLoadCase={handleSelectLoadCase}
        loadFactorG={loads.loadFactorG}
        minSafetyFactor={analysis.minSafetyFactorYield}
        unitSystem={unitSystem}
        onToggleUnitSystem={setUnitSystem}
        onResetDefaults={handleResetDefaults}
        onSaveConfigLocal={handleSaveConfig}
        onLoadConfigFile={handleLoadConfigFile}
        onOpenExport={() => setExportModalOpen(true)}
        statusBanner={statusBanner}
      />

      {activeTab === 'workbench' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <LeftSidebar
            aircraft={aircraft}
            onSelectAircraft={handleSelectAircraft}
            geometry={geometry}
            onChangeGeometry={setGeometry}
            spar={spar}
            onChangeSpar={setSpar}
            rib={rib}
            onChangeRib={setRib}
            skinStringer={skinStringer}
            onChangeSkinStringer={setSkinStringer}
            vizMode={vizMode}
            onChangeVizMode={setVizMode}
            componentTree={componentTree}
            onToggleComponentVisible={handleToggleComponentVisible}
            onChangeComponentOpacity={handleChangeComponentOpacity}
            selectedComponentId={selectedComponentId}
            onSelectComponent={setSelectedComponentId}
            highlightedRibIndex={highlightedRibIndex}
            onSelectRibIndex={setHighlightedRibIndex}
            analysis={analysis}
            unitSystem={unitSystem}
          />

          <main className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">
            <WingViewport3D
              ref={viewportRef}
              sceneState={{
                aircraft,
                geometry,
                spar,
                rib,
                skinStringer,
                loads,
                analysis,
                vizMode,
                overlayMode,
                explodedAmount,
                deformationScale,
                showUndeformedGhost,
                showLiftVectors,
                showAnnotations,
                selectedStationEta,
                selectedComponentId,
                highlightedRibIndex,
                componentTree,
                cameraMode,
              }}
              onChangeOverlayMode={setOverlayMode}
              onChangeExploded={setExplodedAmount}
              onChangeDeformationScale={setDeformationScale}
              onToggleGhost={() => setShowUndeformedGhost((v) => !v)}
              onToggleLiftVectors={() => setShowLiftVectors((v) => !v)}
              onToggleAnnotations={() => setShowAnnotations((v) => !v)}
              onToggleCameraMode={() =>
                setCameraMode((m) => (m === 'perspective' ? 'orthographic' : 'perspective'))
              }
              onSelectSpanEta={setSelectedStationEta}
              onSelectComponent={(cId, rIdx) => {
                setSelectedComponentId(cId);
                if (rIdx !== null) setHighlightedRibIndex(rIdx);
              }}
              unitSystem={unitSystem}
            />

            <BottomAnalysisPanel
              ref={chartsRef}
              aircraft={aircraft}
              geometry={geometry}
              spar={spar}
              rib={rib}
              skinStringer={skinStringer}
              loads={loads}
              analysis={analysis}
              selectedStationEta={selectedStationEta}
              onSelectStationEta={setSelectedStationEta}
              unitSystem={unitSystem}
            />
          </main>

          <RightSidebar
            loads={loads}
            onChangeLoads={setLoads}
            onSelectLoadCase={handleSelectLoadCase}
            spar={spar}
            onChangeSpar={setSpar}
            rib={rib}
            onChangeRib={setRib}
            skinStringer={skinStringer}
            onChangeSkinStringer={setSkinStringer}
            analysis={analysis}
            unitSystem={unitSystem}
          />
        </div>
      )}

      {activeTab === 'spar-section' && activeStation && (
        <SparSectionCanvas
          spar={spar}
          onChangeSpar={setSpar}
          geometry={geometry}
          station={activeStation}
          unitSystem={unitSystem}
        />
      )}

      {activeTab === 'compare' && (
        <CompareFleetView
          activeLoadCaseId={loads.loadCaseId}
          unitSystem={unitSystem}
          onLoadAircraftIntoWorkbench={(id) => {
            handleSelectAircraft(id);
            setActiveTab('workbench');
          }}
        />
      )}

      {activeTab === 'verification' && <VerificationView />}

      <ExportModal
        open={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
        payload={{
          aircraft,
          geometry,
          spar,
          rib,
          skinStringer,
          loads,
          analysis,
          unitSystem,
        }}
        onCaptureViewportPng={() => viewportRef.current?.captureSnapshot() ?? null}
        onGetChartPngs={() => chartsRef.current?.getChartDataUrls() ?? {}}
      />
    </div>
  );
}
