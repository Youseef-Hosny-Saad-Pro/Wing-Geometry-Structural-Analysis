export type UnitSystem = 'SI' | 'IMPERIAL';

export type DataProvenance = 'published' | 'estimated' | 'assumed';

export type SparProfileType = 'i-beam' | 'c-channel' | 'hat-section' | 'box-beam' | 'built-up';

export type LiftDistributionModel =
  | 'elliptical'
  | 'uniform'
  | 'trapezoidal'
  | 'chord-proportional'
  | 'user-defined';

export type WingtipType = 'blended-winglet' | 'raked-wingtip' | 'sharklet' | 'wingtip-fence' | 'split-scimitar';

export type VisualizationMode =
  | 'external'
  | 'internal'
  | 'transparent-fuselage'
  | 'complete'
  | 'wireframe'
  | 'component-inspection';

export type SurfaceOverlayMode = 'material' | 'bending-stress' | 'shear-stress' | 'safety-factor' | 'lift-load';

export type MaterialId =
  | 'al-2024-t3'
  | 'al-2024-t351'
  | 'al-7075-t6'
  | 'al-7050-t7451'
  | 'ti-6al-4v'
  | 'cfrp-ud'
  | 'gfrp-quasi';

export interface MaterialSpec {
  id: MaterialId;
  name: string;
  category: 'Aluminum Alloy' | 'Titanium Alloy' | 'Composite Laminate';
  constitutiveModel: 'isotropic' | 'orthotropic';
  densityKgM3: number;
  youngsModulusGPa: number; // Longitudinal E1 for composites
  transverseModulusGPa?: number; // E2 for orthotropic composites
  shearModulusGPa: number; // G12 for composites
  poissonRatio: number; // nu12
  yieldStrengthMPa: number | null; // null for brittle/composite
  ultimateTensileStrengthMPa: number; // Longitudinal tensile Xt
  ultimateCompressiveStrengthMPa: number; // Longitudinal compressive Xc
  shearStrengthMPa: number; // S12
  transverseTensileStrengthMPa?: number; // Yt for composites
  allowableStressNotes: string;
  colorHex: string;
}

export interface ProvenancedValue<T> {
  value: T;
  provenance: DataProvenance;
  note?: string;
}

export interface EngineMountSpec {
  countPerWing: number;
  spanwiseFraction: number[]; // fraction of semi-span
  massPerEngineKg: number;
  provenance: DataProvenance;
}

export interface AircraftWingSpec {
  id: string;
  manufacturer: string;
  designation: string;
  family: string;
  entryIntoService: number;
  wingspanM: ProvenancedValue<number>;
  fuselageHalfWidthM: ProvenancedValue<number>;
  wingAreaM2: ProvenancedValue<number>;
  aspectRatio: ProvenancedValue<number>;
  meanAerodynamicChordM: ProvenancedValue<number>;
  rootChordM: ProvenancedValue<number>;
  tipChordM: ProvenancedValue<number>;
  quarterChordSweepDeg: ProvenancedValue<number>;
  dihedralDeg: ProvenancedValue<number>;
  taperRatio: ProvenancedValue<number>;
  thicknessToChordRoot: ProvenancedValue<number>;
  thicknessToChordTip: ProvenancedValue<number>;
  twistTipDeg: ProvenancedValue<number>;
  mainSparCount: ProvenancedValue<number>;
  wingtipType: WingtipType;
  structuralConfig: string;
  materialSummary: string;
  operatingEmptyWeightKg: ProvenancedValue<number>;
  maxTakeoffWeightKg: ProvenancedValue<number>;
  maxFuelCapacityKg: ProvenancedValue<number>;
  cruiseSpeedMs: ProvenancedValue<number>;
  engines: EngineMountSpec;
  defaultMaterials: {
    spars: MaterialId;
    ribs: MaterialId;
    upperSkin: MaterialId;
    lowerSkin: MaterialId;
    stringers: MaterialId;
  };
  defaultStructure: {
    frontSparChordFrac: number;
    rearSparChordFrac: number;
    intermediateSparEnabled: boolean;
    intermediateSparChordFrac: number;
    sparWebHeightScale: number;
    sparWebThicknessMm: number;
    upperCapWidthMm: number;
    upperCapThicknessMm: number;
    lowerCapWidthMm: number;
    lowerCapThicknessMm: number;
    sparProfile: SparProfileType;
    ribCount: number;
    ribThicknessMm: number;
    upperSkinThicknessMm: number;
    lowerSkinThicknessMm: number;
    stringerCount: number;
  };
}

export interface WingGeometryParams {
  wingspanM: number;
  fuselageHalfWidthM: number;
  wingAreaM2: number;
  rootChordM: number;
  tipChordM: number;
  sweepDeg: number;
  dihedralDeg: number;
  thicknessToChordRoot: number;
  thicknessToChordTip: number;
  twistTipDeg: number;
}

export interface SparDesignParams {
  sparCount: 2 | 3;
  frontSparChordFrac: number;
  rearSparChordFrac: number;
  intermediateSparChordFrac: number;
  profile: SparProfileType;
  webHeightScale: number; // fraction of local airfoil depth inside wing box (0.6 - 0.95)
  webThicknessMm: number;
  upperCapWidthMm: number;
  upperCapThicknessMm: number;
  lowerCapWidthMm: number;
  lowerCapThicknessMm: number;
  materialId: MaterialId;
}

export interface RibDesignParams {
  ribCount: number;
  ribThicknessMm: number;
  ribHeightScale: number;
  ribProfile: 'solid-web' | 'lightened-truss' | 'c-flanged';
  materialId: MaterialId;
}

export interface SkinStringerParams {
  upperSkinThicknessMm: number;
  lowerSkinThicknessMm: number;
  stringerCount: number; // total across upper + lower
  stringerHeightMm: number;
  stringerThicknessMm: number;
  stringerProfile: 'z-section' | 'hat-section' | 'blade';
  upperSkinMaterialId: MaterialId;
  lowerSkinMaterialId: MaterialId;
  stringerMaterialId: MaterialId;
  useClosedWingBoxShearFlow: boolean;
}

export interface LoadCasePreset {
  id: string;
  name: string;
  category: 'Normal' | 'Maneuver' | 'Gust' | 'Asymmetric' | 'Custom';
  loadFactorG: number;
  ultimateFactor: number;
  asymmetryRollFactor: number; // 1.0 = symmetric, >1 = roll/asymmetric overload on analyzed wing
  description: string;
  farPart25Ref: string;
}

export interface FlightLoadParams {
  loadCaseId: string;
  aircraftWeightKg: number;
  mtowKg: number;
  loadFactorG: number;
  ultimateFactor: number;
  asymmetryFactor: number;
  airDensityKgM3: number;
  flightVelocityMs: number;
  angleOfAttackDeg: number;
  liftCoefficient: number;
  useDynamicAeroLift: boolean; // true: compute L = 0.5 * rho * V^2 * S * CL; false: L = n * W * g
  gravityMs2: number;
  fuelLoadFraction: number; // 0 to 1 of max wing fuel capacity
  fuelTankStartFrac: number;
  fuelTankEndFrac: number;
  engineMassKg: number;
  engineSpanFrac: number;
  includeSecondEngine: boolean;
  secondEngineSpanFrac: number;
  tipPointLoadKN: number;
  liftDistribution: LiftDistributionModel;
  userLiftShapeControl: number; // skew parameter for user-defined distribution (0.5 = balanced, >0.5 outboard)
  structuralWeightFactor: number; // multiplier on computed structural weight
}

export interface SectionPropertiesResult {
  areaM2: number;
  centroidZM: number; // from bottom of section
  izzM4: number; // second moment of area about horizontal neutral axis
  sectionModulusTopM3: number;
  sectionModulusBotM3: number;
  qMaxM3: number; // first moment of area at neutral axis
  torsionalConstantJM4: number;
  polarMomentIpM4: number;
  webThicknessM: number;
  heightM: number;
  massPerUnitLengthKgM: number;
  enclosedBoxAreaM2: number;
}

export interface SpanStationResult {
  index: number;
  yM: number; // distance from centerline / root (0 to semiSpan)
  eta: number; // y / semiSpan (0 to 1)
  chordM: number;
  thicknessM: number;
  liftIntensityNpm: number; // distributed aerodynamic lift q_lift(y) [N/m]
  structuralWeightNpm: number; // distributed structural self-weight [N/m]
  fuelWeightNpm: number; // distributed fuel weight [N/m]
  netDistributedLoadNpm: number; // w(y) upward positive [N/m]
  shearForceN: number; // V(y) [N]
  bendingMomentNm: number; // M(y) [N·m]
  torsionMomentNm: number; // T(y) [N·m]
  bendingStressTopMPa: number;
  bendingStressBotMPa: number;
  shearStressMPa: number;
  shearFlowClosedBoxNpm: number; // q = VQ/I + T/(2*Am)
  vonMisesStressMPa: number;
  tsaiHillIndex: number | null; // for orthotropic composites (< 1.0 safe)
  safetyFactorYield: number;
  safetyFactorUltimate: number;
  slopeRad: number;
  deflectionM: number;
  sectionIxxM4: number;
  sectionAreaM2: number;
  effectiveEMPa: number;
}

export interface StructuralMassBreakdown {
  sparsKg: number;
  ribsKg: number;
  upperSkinKg: number;
  lowerSkinKg: number;
  stringersKg: number;
  totalHalfWingKg: number;
  totalFullWingKg: number;
  fuelMassHalfWingKg: number;
  engineMassHalfWingKg: number;
}

export interface RibLoadSummary {
  ribIndex: number;
  yM: number;
  eta: number;
  chordM: number;
  localShearTransferN: number;
  crushingLoadN: number;
  supportReactionN: number;
}

export interface WingAnalysisResult {
  semiSpanM: number;
  exposedSemiSpanM: number;
  meanAerodynamicChordM: number;
  taperRatio: number;
  aspectRatio: number;
  totalAeroLiftFullAircraftN: number;
  requiredLiftFullAircraftN: number;
  halfWingLiftN: number;
  halfWingDownwardWeightN: number;
  rootReactionShearN: number;
  rootBendingMomentNm: number;
  maxPositiveShearN: number;
  maxNegativeShearN: number;
  maxPositiveMomentNm: number;
  maxNegativeMomentNm: number;
  maxTensileStressMPa: number;
  maxCompressiveStressMPa: number;
  maxShearStressMPa: number;
  maxVonMisesMPa: number;
  minSafetyFactorYield: number;
  minSafetyFactorUltimate: number;
  criticalLocationEta: number;
  criticalLocationYM: number;
  tipDeflectionM: number;
  maxDeflectionM: number;
  maxDeflectionEta: number;
  tipDeflectionPercentSpan: number;
  equilibriumForceResidualN: number;
  equilibriumMomentResidualNm: number;
  massBreakdown: StructuralMassBreakdown;
  stations: SpanStationResult[];
  ribLoads: RibLoadSummary[];
  rootSectionProps: SectionPropertiesResult;
}

export interface ComponentTreeNode {
  id: string;
  label: string;
  category: 'aerodynamic' | 'primary-structure' | 'secondary-structure' | 'systems';
  visible: boolean;
  opacity: number;
}

export interface VerificationBenchmarkResult {
  id: string;
  title: string;
  description: string;
  analyticalFormula: string;
  expectedValue: number;
  computedValue: number;
  unit: string;
  relativeErrorPct: number;
  tolerancePct: number;
  passed: boolean;
  details: string;
}
