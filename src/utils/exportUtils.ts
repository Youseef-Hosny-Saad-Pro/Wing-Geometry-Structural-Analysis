import { jsPDF } from 'jspdf';
import { MATERIALS_DATABASE } from '../data/materialsDatabase';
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
import { getUnitConverters } from './units';

export interface ExportPayload {
  aircraft: AircraftWingSpec;
  geometry: WingGeometryParams;
  spar: SparDesignParams;
  rib: RibDesignParams;
  skinStringer: SkinStringerParams;
  loads: FlightLoadParams;
  analysis: WingAnalysisResult;
  unitSystem: UnitSystem;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportConfigurationJSON(payload: ExportPayload) {
  const out = {
    exportedAt: new Date().toISOString(),
    owner: 'Eng. Yosef Hosny Saad',
    developer: 'Eng. Yosef Hosny Saad',
    disclaimer:
      'Educational and preliminary structural design estimate only. Not a certified aircraft structural substantiation tool.',
    aircraftId: payload.aircraft.id,
    aircraftDesignation: payload.aircraft.designation,
    geometry: payload.geometry,
    sparDesign: payload.spar,
    ribDesign: payload.rib,
    skinAndStringers: payload.skinStringer,
    flightLoads: payload.loads,
    summaryResults: {
      rootReactionShearN: payload.analysis.rootReactionShearN,
      rootBendingMomentNm: payload.analysis.rootBendingMomentNm,
      maxTensileStressMPa: payload.analysis.maxTensileStressMPa,
      maxCompressiveStressMPa: payload.analysis.maxCompressiveStressMPa,
      maxShearStressMPa: payload.analysis.maxShearStressMPa,
      minSafetyFactorYield: payload.analysis.minSafetyFactorYield,
      minSafetyFactorUltimate: payload.analysis.minSafetyFactorUltimate,
      tipDeflectionM: payload.analysis.tipDeflectionM,
      massBreakdown: payload.analysis.massBreakdown,
    },
  };
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `${payload.aircraft.id}_wing_config.json`);
}

export function exportResultsCSV(payload: ExportPayload) {
  const headers = [
    'station_index',
    'span_y_m',
    'eta',
    'chord_m',
    'thickness_m',
    'lift_N_per_m',
    'struct_weight_N_per_m',
    'fuel_weight_N_per_m',
    'net_load_N_per_m',
    'shear_force_N',
    'bending_moment_Nm',
    'torsion_Nm',
    'bending_stress_top_MPa',
    'bending_stress_bot_MPa',
    'shear_stress_MPa',
    'von_mises_MPa',
    'safety_factor_yield',
    'safety_factor_ultimate',
    'deflection_m',
    'slope_rad',
    'Ixx_m4',
  ];

  const rows = payload.analysis.stations.map((s) =>
    [
      s.index,
      s.yM.toFixed(4),
      s.eta.toFixed(4),
      s.chordM.toFixed(4),
      s.thicknessM.toFixed(4),
      s.liftIntensityNpm.toFixed(2),
      s.structuralWeightNpm.toFixed(2),
      s.fuelWeightNpm.toFixed(2),
      s.netDistributedLoadNpm.toFixed(2),
      s.shearForceN.toFixed(2),
      s.bendingMomentNm.toFixed(2),
      s.torsionMomentNm.toFixed(2),
      s.bendingStressTopMPa.toFixed(3),
      s.bendingStressBotMPa.toFixed(3),
      s.shearStressMPa.toFixed(3),
      s.vonMisesStressMPa.toFixed(3),
      s.safetyFactorYield.toFixed(3),
      s.safetyFactorUltimate.toFixed(3),
      s.deflectionM.toFixed(6),
      s.slopeRad.toFixed(6),
      s.sectionIxxM4.toExponential(4),
    ].join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${payload.aircraft.id}_spanwise_analysis.csv`);
}

export function exportDataUrlPNG(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function exportEngineeringPDFReport(
  payload: ExportPayload,
  options: {
    viewportSnapshotDataUrl?: string | null;
    sfdChartDataUrl?: string | null;
    bmdChartDataUrl?: string | null;
    deflectionChartDataUrl?: string | null;
  }
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const u = getUnitConverters(payload.unitSystem);
  const { aircraft, geometry, spar, skinStringer, loads, analysis } = payload;

  // Header
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(248, 250, 252);
  doc.setFontSize(16);
  doc.text('AeroWing Studio — Structural Analysis Report', 14, 13);
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Reference Aircraft: ${aircraft.designation} (${aircraft.manufacturer}) | Generated ${new Date().toLocaleDateString()}`,
    14,
    19.5
  );
  doc.setFontSize(8);
  doc.text('Owner & Developer: Eng. Yosef Hosny Saad', 14, 24.5);

  // Disclaimer Banner
  doc.setFillColor(254, 243, 199);
  doc.rect(14, 33, 182, 14, 'F');
  doc.setTextColor(146, 64, 14);
  doc.setFontSize(8.5);
  doc.text(
    'ENGINEERING NOTICE: This application is an educational and preliminary conceptual design tool utilizing',
    17,
    39
  );
  doc.text(
    'simplified Euler-Bernoulli beam & wing-box approximations. It is NOT a certified aircraft structural substantiation system.',
    17,
    43.5
  );

  let yPos = 55;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('1. Wing Geometry & Reference Provenance', 14, yPos);
  yPos += 5;
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);

  const geomLines = [
    `Wingspan: ${u.convertLength(geometry.wingspanM).toFixed(2)} ${u.lengthLabel} (${aircraft.wingspanM.provenance})   |   Wing Area: ${u.convertArea(geometry.wingAreaM2).toFixed(1)} ${u.areaLabel} (${aircraft.wingAreaM2.provenance})`,
    `Root Chord: ${u.convertLength(geometry.rootChordM).toFixed(2)} ${u.lengthLabel} (${aircraft.rootChordM.provenance})   |   Tip Chord: ${u.convertLength(geometry.tipChordM).toFixed(2)} ${u.lengthLabel} (${aircraft.tipChordM.provenance})`,
    `Sweep (25%): ${geometry.sweepDeg.toFixed(1)} deg (${aircraft.quarterChordSweepDeg.provenance})   |   Dihedral: ${geometry.dihedralDeg.toFixed(1)} deg (${aircraft.dihedralDeg.provenance})   |   Aspect Ratio: ${analysis.aspectRatio.toFixed(2)}`,
    `MTOW: ${u.convertMass(aircraft.maxTakeoffWeightKg.value).toFixed(0)} ${u.massLabel} (${aircraft.maxTakeoffWeightKg.provenance})   |   Design Weight: ${u.convertMass(loads.aircraftWeightKg).toFixed(0)} ${u.massLabel}`,
  ];
  for (const line of geomLines) {
    doc.text(line, 14, yPos);
    yPos += 4.8;
  }

  yPos += 3;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('2. Structural Configuration & Materials', 14, yPos);
  yPos += 5;
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const sparMat = MATERIALS_DATABASE[spar.materialId];
  const upMat = MATERIALS_DATABASE[skinStringer.upperSkinMaterialId];
  const loMat = MATERIALS_DATABASE[skinStringer.lowerSkinMaterialId];
  const matLines = [
    `Spars: ${spar.sparCount} spars (${spar.profile}), ${sparMat.name} [${sparMat.constitutiveModel}]`,
    `Upper Skin: ${skinStringer.upperSkinThicknessMm.toFixed(1)} mm ${upMat.name}   |   Lower Skin: ${skinStringer.lowerSkinThicknessMm.toFixed(1)} mm ${loMat.name}`,
    `Estimated Structural Wing Mass (Half / Full): ${u.convertMass(analysis.massBreakdown.totalHalfWingKg).toFixed(0)} / ${u.convertMass(analysis.massBreakdown.totalFullWingKg).toFixed(0)} ${u.massLabel}`,
  ];
  for (const line of matLines) {
    doc.text(line, 14, yPos);
    yPos += 4.8;
  }

  yPos += 3;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('3. Active Load Case & Structural Analysis Summary', 14, yPos);
  yPos += 5;
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const loadLines = [
    `Load Factor: ${loads.loadFactorG.toFixed(2)} g (Ultimate Factor ${loads.ultimateFactor.toFixed(2)}x)   |   Lift Model: ${loads.liftDistribution}`,
    `Root Shear Force: ${u.convertForce(analysis.rootReactionShearN).toFixed(2)} ${u.forceLabel}   |   Root Bending Moment: ${u.convertMoment(analysis.rootBendingMomentNm).toFixed(1)} ${u.momentLabel}`,
    `Max Tensile Stress: ${u.convertStress(analysis.maxTensileStressMPa).toFixed(2)} ${u.stressLabel}   |   Max Compressive Stress: ${u.convertStress(analysis.maxCompressiveStressMPa).toFixed(2)} ${u.stressLabel}`,
    `Max Shear Stress: ${u.convertStress(analysis.maxShearStressMPa).toFixed(2)} ${u.stressLabel}   |   Max von Mises: ${u.convertStress(analysis.maxVonMisesMPa).toFixed(2)} ${u.stressLabel}`,
    `Min Yield Safety Factor: ${analysis.minSafetyFactorYield.toFixed(2)}   |   Min Ultimate Safety Factor: ${analysis.minSafetyFactorUltimate.toFixed(2)} (at eta = ${(analysis.criticalLocationEta * 100).toFixed(0)}%)`,
    `Wing-Tip Deflection: ${u.convertDeflection(analysis.tipDeflectionM).toFixed(3)} ${u.deflectionLabel} (${analysis.tipDeflectionPercentSpan.toFixed(2)}% semi-span)`,
  ];
  for (const line of loadLines) {
    doc.text(line, 14, yPos);
    yPos += 4.8;
  }

  yPos += 4;
  if (options.viewportSnapshotDataUrl) {
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('4. 3D Wing Structural Visualization', 14, yPos);
    yPos += 3;
    try {
      doc.addImage(options.viewportSnapshotDataUrl, 'PNG', 14, yPos, 182, 85);
      yPos += 90;
    } catch {
      yPos += 4;
    }
  }

  // Page 2 for SFD, BMD & Deflection charts
  if (options.sfdChartDataUrl || options.bmdChartDataUrl || options.deflectionChartDataUrl) {
    doc.addPage();
    let cy = 16;
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text('5. Spanwise Engineering Diagrams (SFD, BMD, Deflection)', 14, cy);
    cy += 8;

    if (options.sfdChartDataUrl) {
      doc.setFontSize(9.5);
      doc.text('Shear Force Diagram (SFD)', 14, cy);
      cy += 2;
      doc.addImage(options.sfdChartDataUrl, 'PNG', 14, cy, 182, 68);
      cy += 74;
    }
    if (options.bmdChartDataUrl) {
      doc.setFontSize(9.5);
      doc.text('Bending Moment Diagram (BMD)', 14, cy);
      cy += 2;
      doc.addImage(options.bmdChartDataUrl, 'PNG', 14, cy, 182, 68);
      cy += 74;
    }
    if (options.deflectionChartDataUrl) {
      doc.setFontSize(9.5);
      doc.text('Wing Vertical Deflection Curve', 14, cy);
      cy += 2;
      doc.addImage(options.deflectionChartDataUrl, 'PNG', 14, cy, 182, 68);
    }
  }

  doc.save(`${aircraft.id}_structural_report.pdf`);
}
