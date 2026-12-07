import { getAircraftById } from '../data/aircraftDatabase';
import { LOAD_CASE_PRESETS } from '../data/loadCases';
import {
  AircraftWingSpec,
  ComponentTreeNode,
  FlightLoadParams,
  RibDesignParams,
  SkinStringerParams,
  SparDesignParams,
  WingGeometryParams,
} from '../types/engineering';

export function buildDefaultGeometry(ac: AircraftWingSpec): WingGeometryParams {
  return {
    wingspanM: ac.wingspanM.value,
    fuselageHalfWidthM: ac.fuselageHalfWidthM.value,
    wingAreaM2: ac.wingAreaM2.value,
    rootChordM: ac.rootChordM.value,
    tipChordM: ac.tipChordM.value,
    sweepDeg: ac.quarterChordSweepDeg.value,
    dihedralDeg: ac.dihedralDeg.value,
    thicknessToChordRoot: ac.thicknessToChordRoot.value,
    thicknessToChordTip: ac.thicknessToChordTip.value,
    twistTipDeg: ac.twistTipDeg.value,
  };
}

export function buildDefaultSparParams(ac: AircraftWingSpec): SparDesignParams {
  return {
    sparCount: ac.defaultStructure.intermediateSparEnabled ? 3 : 2,
    frontSparChordFrac: ac.defaultStructure.frontSparChordFrac,
    rearSparChordFrac: ac.defaultStructure.rearSparChordFrac,
    intermediateSparChordFrac: ac.defaultStructure.intermediateSparChordFrac,
    profile: ac.defaultStructure.sparProfile,
    webHeightScale: ac.defaultStructure.sparWebHeightScale,
    webThicknessMm: ac.defaultStructure.sparWebThicknessMm,
    upperCapWidthMm: ac.defaultStructure.upperCapWidthMm,
    upperCapThicknessMm: ac.defaultStructure.upperCapThicknessMm,
    lowerCapWidthMm: ac.defaultStructure.lowerCapWidthMm,
    lowerCapThicknessMm: ac.defaultStructure.lowerCapThicknessMm,
    materialId: ac.defaultMaterials.spars,
  };
}

export function buildDefaultRibParams(ac: AircraftWingSpec): RibDesignParams {
  return {
    ribCount: ac.defaultStructure.ribCount,
    ribThicknessMm: ac.defaultStructure.ribThicknessMm,
    ribHeightScale: 0.9,
    ribProfile: 'lightened-truss',
    materialId: ac.defaultMaterials.ribs,
  };
}

export function buildDefaultSkinStringerParams(ac: AircraftWingSpec): SkinStringerParams {
  return {
    upperSkinThicknessMm: ac.defaultStructure.upperSkinThicknessMm,
    lowerSkinThicknessMm: ac.defaultStructure.lowerSkinThicknessMm,
    stringerCount: ac.defaultStructure.stringerCount,
    stringerHeightMm: 45,
    stringerThicknessMm: 3.2,
    stringerProfile: 'z-section',
    upperSkinMaterialId: ac.defaultMaterials.upperSkin,
    lowerSkinMaterialId: ac.defaultMaterials.lowerSkin,
    stringerMaterialId: ac.defaultMaterials.stringers,
    useClosedWingBoxShearFlow: true,
  };
}

export function buildDefaultFlightLoads(ac: AircraftWingSpec, loadCaseId = '1g-level'): FlightLoadParams {
  const preset = LOAD_CASE_PRESETS.find((p) => p.id === loadCaseId) ?? LOAD_CASE_PRESETS[0];
  // Typical cruise weight ~ 85% MTOW
  const defaultWeight = Math.round(ac.maxTakeoffWeightKg.value * 0.85);
  const rhoCruise = 0.38; // ~35,000 ft standard atmosphere density kg/m^3
  const vCruise = ac.cruiseSpeedMs.value;
  // CL needed for 1g equilibrium at cruise:
  const clTrim =
    (defaultWeight * 9.80665) /
    Math.max(1, 0.5 * rhoCruise * vCruise * vCruise * ac.wingAreaM2.value);

  return {
    loadCaseId: preset.id,
    aircraftWeightKg: defaultWeight,
    mtowKg: ac.maxTakeoffWeightKg.value,
    loadFactorG: preset.loadFactorG,
    ultimateFactor: preset.ultimateFactor,
    asymmetryFactor: preset.asymmetryRollFactor,
    airDensityKgM3: rhoCruise,
    flightVelocityMs: vCruise,
    angleOfAttackDeg: 2.8,
    liftCoefficient: Number(clTrim.toFixed(3)),
    useDynamicAeroLift: false, // Default to n * W * g load-factor equilibrium so load factor changes immediately scale lift
    gravityMs2: 9.80665,
    fuelLoadFraction: 0.65,
    fuelTankStartFrac: 0.12,
    fuelTankEndFrac: 0.72,
    engineMassKg: ac.engines.massPerEngineKg,
    engineSpanFrac: ac.engines.spanwiseFraction[0] ?? 0.34,
    includeSecondEngine: ac.engines.countPerWing > 1,
    secondEngineSpanFrac: ac.engines.spanwiseFraction[1] ?? 0.66,
    tipPointLoadKN: 0,
    liftDistribution: 'elliptical',
    userLiftShapeControl: 0.5,
    structuralWeightFactor: 1.0,
  };
}

export function buildDefaultComponentTree(): ComponentTreeNode[] {
  return [
    { id: 'upper-skin', label: 'Upper Wing Skin', category: 'aerodynamic', visible: true, opacity: 1.0 },
    { id: 'lower-skin', label: 'Lower Wing Skin', category: 'aerodynamic', visible: true, opacity: 1.0 },
    { id: 'leading-edge', label: 'Leading Edge & Slats', category: 'aerodynamic', visible: true, opacity: 1.0 },
    { id: 'trailing-edge', label: 'Flaps & Ailerons', category: 'aerodynamic', visible: true, opacity: 1.0 },
    { id: 'winglet', label: 'Wingtip Device', category: 'aerodynamic', visible: true, opacity: 1.0 },
    { id: 'front-spar', label: 'Front Spar (Caps & Web)', category: 'primary-structure', visible: true, opacity: 1.0 },
    { id: 'rear-spar', label: 'Rear Spar (Caps & Web)', category: 'primary-structure', visible: true, opacity: 1.0 },
    { id: 'mid-spar', label: 'Intermediate Spar', category: 'primary-structure', visible: true, opacity: 1.0 },
    { id: 'ribs', label: 'Wing Ribs', category: 'primary-structure', visible: true, opacity: 1.0 },
    { id: 'stringers', label: 'Spanwise Stringers', category: 'secondary-structure', visible: true, opacity: 1.0 },
    { id: 'fuselage-root', label: 'Wing-to-Body Attachment', category: 'secondary-structure', visible: true, opacity: 0.4 },
    { id: 'fuel-tank', label: 'Integral Fuel Tank Bay', category: 'systems', visible: false, opacity: 0.35 },
    { id: 'engine-pylon', label: 'Engine Nacelle & Pylon', category: 'systems', visible: true, opacity: 1.0 },
  ];
}

export function getInitialBoeing737State() {
  const ac = getAircraftById('b737-800');
  return {
    aircraft: ac,
    geometry: buildDefaultGeometry(ac),
    spar: buildDefaultSparParams(ac),
    rib: buildDefaultRibParams(ac),
    skinStringer: buildDefaultSkinStringerParams(ac),
    loads: buildDefaultFlightLoads(ac, '1g-level'),
    tree: buildDefaultComponentTree(),
  };
}
