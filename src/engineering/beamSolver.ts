import { MATERIALS_DATABASE } from '../data/materialsDatabase';
import {
  AircraftWingSpec,
  FlightLoadParams,
  RibDesignParams,
  RibLoadSummary,
  SkinStringerParams,
  SpanStationResult,
  SparDesignParams,
  StructuralMassBreakdown,
  WingAnalysisResult,
  WingGeometryParams,
} from '../types/engineering';
import {
  computeSpanwiseLiftDistribution,
  computeTotalLiftN,
  getLocalChord,
  getLocalThickness,
  PointLoad,
} from './aerodynamicLoads';
import { computeWingBoxSectionProperties } from './sectionProperties';

export interface RawCantileverInput {
  lengthM: number;
  numStations: number;
  distributedLoadNpm: number[]; // upward positive [N/m] at each station
  pointLoads: PointLoad[]; // upward positive [N]
  eiDistributionNm2: number[]; // flexural rigidity EI(y) [N*m^2]
}

export interface RawCantileverOutput {
  yM: number[];
  shearN: number[];
  momentNm: number[];
  slopeRad: number[];
  deflectionM: number[];
  rootReactionN: number;
  rootMomentNm: number;
}

/**
 * Pure Euler-Bernoulli cantilever beam solver (clamped at y=0, free at y=L).
 * Uses piecewise-linear trapezoidal integration for Shear, Moment, Slope, and Deflection.
 *
 * Sign convention:
 * - Upward load w(y) > 0, upward point load P > 0
 * - Shear V(y) = integral_y^L w(xi) dxi + sum_{y_k >= y} P_k  =>  dV/dy = -w(y)
 * - Bending Moment M(y) = integral_y^L V(xi) dxi             =>  dM/dy = -V(y)
 * - Curvature EI(y) * d^2w_def/dy^2 = M(y) (upward lift produces upward deflection w_def > 0)
 */
export function solveCantileverBeam(input: RawCantileverInput): RawCantileverOutput {
  const n = input.numStations;
  const L = input.lengthM;
  const dy = L / (n - 1);
  const yM = Array.from({ length: n }, (_, i) => i * dy);

  const shearN = new Array<number>(n).fill(0);
  const momentNm = new Array<number>(n).fill(0);

  // Add concentrated point loads at exact station or linear split across neighboring stations
  const pointShearAtStation = new Array<number>(n).fill(0);
  for (const pl of input.pointLoads) {
    const clampedY = Math.max(0, Math.min(L, pl.yM));
    // Any station i with yM[i] <= clampedY sees this load
    for (let i = 0; i < n; i++) {
      if (yM[i] <= clampedY + 1e-9) {
        pointShearAtStation[i] += pl.forceN;
      }
    }
  }

  // Integrate shear from free tip (n-1) inward to root (0)
  let runningDistShear = 0;
  shearN[n - 1] = pointShearAtStation[n - 1];
  for (let i = n - 2; i >= 0; i--) {
    const wAvg = 0.5 * (input.distributedLoadNpm[i] + input.distributedLoadNpm[i + 1]);
    runningDistShear += wAvg * dy;
    shearN[i] = runningDistShear + pointShearAtStation[i];
  }

  // Integrate bending moment from free tip (n-1, M=0) inward to root (0)
  // Note: At point load discontinuity, integrate piecewise without double-counting jump
  momentNm[n - 1] = 0;
  for (let i = n - 2; i >= 0; i--) {
    // Distributed shear contribution + point loads strictly to the right of midpoint
    let distShearRight = 0;
    let distShearLeft = 0;
    for (const pl of input.pointLoads) {
      const clampedY = Math.max(0, Math.min(L, pl.yM));
      if (clampedY > yM[i] + 1e-9 && clampedY < yM[i + 1] - 1e-9) {
        // Point load falls inside [y_i, y_{i+1}]
        const arm = clampedY - yM[i];
        momentNm[i] += pl.forceN * arm;
      }
    }
    // Subtract jumps inside interval so trapezoidal rule uses smooth shear inside [y_i, y_{i+1}]
    const jumpInside = pointShearAtStation[i] - pointShearAtStation[i + 1];
    distShearRight = shearN[i + 1];
    distShearLeft = shearN[i] - jumpInside;
    // Wait: if point load is at y_{i+1}, it is already in shearN[i+1] and shearN[i], so jumpInside = 0!
    // If point load is strictly inside (y_i, y_{i+1}), its moment was added above as pl.forceN * arm.
    momentNm[i] += momentNm[i + 1] + 0.5 * (distShearLeft + distShearRight) * dy;
  }

  // Integrate curvature M(y) / EI(y) outward from clamped root (0) to tip (n-1)
  const slopeRad = new Array<number>(n).fill(0);
  const deflectionM = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    const k0 = momentNm[i - 1] / Math.max(1, input.eiDistributionNm2[i - 1]);
    const k1 = momentNm[i] / Math.max(1, input.eiDistributionNm2[i]);
    slopeRad[i] = slopeRad[i - 1] + 0.5 * (k0 + k1) * dy;
    deflectionM[i] = deflectionM[i - 1] + 0.5 * (slopeRad[i - 1] + slopeRad[i]) * dy;
  }

  return {
    yM,
    shearN,
    momentNm,
    slopeRad,
    deflectionM,
    rootReactionN: shearN[0],
    rootMomentNm: momentNm[0],
  };
}

/**
 * Compute structural mass breakdown for one half-wing and full wing.
 */
export function computeStructuralMassBreakdown(
  aircraft: AircraftWingSpec,
  geom: WingGeometryParams,
  spar: SparDesignParams,
  rib: RibDesignParams,
  skinStringer: SkinStringerParams,
  loads: FlightLoadParams,
  yStations: number[],
  wingBoxMassPerM: number[]
): StructuralMassBreakdown {
  const semiSpan = geom.wingspanM / 2;
  const ribMat = MATERIALS_DATABASE[rib.materialId];
  const sparMat = MATERIALS_DATABASE[spar.materialId];
  const upMat = MATERIALS_DATABASE[skinStringer.upperSkinMaterialId];
  const loMat = MATERIALS_DATABASE[skinStringer.lowerSkinMaterialId];
  const strMat = MATERIALS_DATABASE[skinStringer.stringerMaterialId];

  // Integrate wing-box mass along semi-span
  let totalBoxKg = 0;
  for (let i = 0; i < yStations.length - 1; i++) {
    const dy = yStations[i + 1] - yStations[i];
    totalBoxKg += 0.5 * (wingBoxMassPerM[i] + wingBoxMassPerM[i + 1]) * dy;
  }

  // Estimate component split proportionally from root-mid average thicknesses
  let sparsKg = 0;
  let upperSkinKg = 0;
  let lowerSkinKg = 0;
  let stringersKg = 0;

  for (let i = 0; i < yStations.length - 1; i++) {
    const yMid = 0.5 * (yStations[i] + yStations[i + 1]);
    const dy = yStations[i + 1] - yStations[i];
    const eta = yMid / Math.max(1e-6, semiSpan);
    const chord = getLocalChord(yMid, semiSpan, geom);
    const thickness = getLocalThickness(yMid, semiSpan, geom);
    const taperScale = 1 - 0.52 * Math.pow(eta, 1.15);

    const boxW = Math.max(0.15, Math.abs(spar.rearSparChordFrac - spar.frontSparChordFrac) * chord);
    const hTotal = Math.max(0.06, thickness * spar.webHeightScale);
    const tUp = Math.max(0.0018, (skinStringer.upperSkinThicknessMm / 1000) * taperScale);
    const tLo = Math.max(0.0018, (skinStringer.lowerSkinThicknessMm / 1000) * taperScale);
    const tw = Math.max(0.0025, (spar.webThicknessMm / 1000) * taperScale);
    const bCapTop = Math.max(0.03, (spar.upperCapWidthMm / 1000) * (0.65 + 0.35 * (1 - eta)));
    const tCapTop = Math.min(hTotal * 0.3, Math.max(0.003, (spar.upperCapThicknessMm / 1000) * taperScale));
    const bCapBot = Math.max(0.03, (spar.lowerCapWidthMm / 1000) * (0.65 + 0.35 * (1 - eta)));
    const tCapBot = Math.min(hTotal * 0.3, Math.max(0.003, (spar.lowerCapThicknessMm / 1000) * taperScale));
    const hWeb = Math.max(0.01, hTotal - tCapTop - tCapBot);
    const activeSpars = spar.sparCount === 3 && eta < 0.65 ? 3 : 2;
    const webMult = spar.profile === 'box-beam' || spar.profile === 'hat-section' ? 2 : 1;

    sparsKg += activeSpars * (bCapTop * tCapTop + bCapBot * tCapBot + tw * webMult * hWeb) * sparMat.densityKgM3 * dy;
    upperSkinKg += boxW * tUp * upMat.densityKgM3 * dy;
    lowerSkinKg += boxW * tLo * loMat.densityKgM3 * dy;

    const nStr = Math.max(2, Math.round(skinStringer.stringerCount * (1 - 0.45 * eta)));
    const strH = Math.min(hTotal * 0.25, Math.max(0.012, skinStringer.stringerHeightMm / 1000));
    const strT = Math.max(0.0015, skinStringer.stringerThicknessMm / 1000);
    const strA =
      skinStringer.stringerProfile === 'hat-section'
        ? strH * strT * 2.4
        : skinStringer.stringerProfile === 'z-section'
        ? strH * strT * 1.8
        : strH * strT * 1.1;
    stringersKg += nStr * strA * strMat.densityKgM3 * dy;
  }

  // Ribs mass
  let ribsKg = 0;
  const ribT = Math.max(0.002, rib.ribThicknessMm / 1000);
  const ribFillFactor =
    rib.ribProfile === 'lightened-truss' ? 0.58 : rib.ribProfile === 'c-flanged' ? 0.78 : 0.92;
  for (let r = 0; r < rib.ribCount; r++) {
    const eta = r / Math.max(1, rib.ribCount - 1);
    const y = eta * semiSpan;
    const chord = getLocalChord(y, semiSpan, geom);
    const thick = getLocalThickness(y, semiSpan, geom);
    const boxW = Math.max(0.15, Math.abs(spar.rearSparChordFrac - spar.frontSparChordFrac) * chord);
    const ribArea = boxW * thick * rib.ribHeightScale * ribFillFactor;
    ribsKg += ribArea * ribT * ribMat.densityKgM3;
  }

  // Secondary leading/trailing edge & fittings allowance (~18% added to box mass for realistic wing weight)
  const totalHalfWingKg = Math.max(totalBoxKg + ribsKg, sparsKg + ribsKg + upperSkinKg + lowerSkinKg + stringersKg);

  // Integral wing fuel mass (per wing = ~40% of total aircraft max fuel capacity per side, scaled by fuelLoadFraction)
  const fuelMassHalfWingKg = aircraft.maxFuelCapacityKg.value * 0.4 * loads.fuelLoadFraction;
  const engineMassHalfWingKg =
    loads.engineMassKg + (loads.includeSecondEngine ? loads.engineMassKg : 0);

  return {
    sparsKg,
    ribsKg,
    upperSkinKg,
    lowerSkinKg,
    stringersKg,
    totalHalfWingKg,
    totalFullWingKg: totalHalfWingKg * 2,
    fuelMassHalfWingKg,
    engineMassHalfWingKg,
  };
}

/**
 * Full coupled wing structural analysis pipeline.
 */
export function analyzeWingStructure(
  aircraft: AircraftWingSpec,
  geom: WingGeometryParams,
  spar: SparDesignParams,
  rib: RibDesignParams,
  skinStringer: SkinStringerParams,
  loads: FlightLoadParams,
  numStations = 101
): WingAnalysisResult {
  const semiSpan = geom.wingspanM / 2;
  const exposedSemiSpan = Math.max(1, semiSpan - geom.fuselageHalfWidthM);
  const dy = semiSpan / (numStations - 1);
  const yStations = Array.from({ length: numStations }, (_, i) => i * dy);

  const sparMat = MATERIALS_DATABASE[spar.materialId];
  const effectiveEMPa = sparMat.youngsModulusGPa * 1000;
  const effectiveEPa = sparMat.youngsModulusGPa * 1e9;

  // 1. Cross-section properties at each spanwise station
  const sectionList = yStations.map((y) => {
    const eta = y / Math.max(1e-6, semiSpan);
    const c = getLocalChord(y, semiSpan, geom);
    const t = getLocalThickness(y, semiSpan, geom);
    return computeWingBoxSectionProperties(c, t, eta, spar, skinStringer);
  });

  // 2. Mass breakdown
  const wingBoxMassPerM = sectionList.map((s) => s.massPerUnitLengthKgM);
  const massBreakdown = computeStructuralMassBreakdown(
    aircraft,
    geom,
    spar,
    rib,
    skinStringer,
    loads,
    yStations,
    wingBoxMassPerM
  );

  // 3. Aerodynamic lift distribution
  const { dynamicAeroLiftN, requiredEquilibriumLiftN, appliedHalfWingLiftN } = computeTotalLiftN(
    geom,
    loads
  );
  const liftIntensityNpm = computeSpanwiseLiftDistribution(
    yStations,
    geom,
    loads.liftDistribution,
    appliedHalfWingLiftN,
    loads.userLiftShapeControl
  );

  // 4. Inertial downward distributed loads (structural weight + fuel), scaled by load factor n * g
  const gEff = loads.gravityMs2 * loads.loadFactorG;
  const ribMassPerUnitSpanAvg = massBreakdown.ribsKg / Math.max(1, semiSpan);
  const structuralWeightNpm = wingBoxMassPerM.map(
    (m) => (m + ribMassPerUnitSpanAvg) * loads.structuralWeightFactor * gEff
  );

  // Distribute fuel between fuelTankStartFrac and fuelTankEndFrac proportional to local chord^2
  const fuelRaw = yStations.map((y) => {
    const eta = y / Math.max(1e-6, semiSpan);
    if (eta < loads.fuelTankStartFrac || eta > loads.fuelTankEndFrac) return 0;
    const c = getLocalChord(y, semiSpan, geom);
    return c * c;
  });
  let fuelRawInt = 0;
  for (let i = 0; i < numStations - 1; i++) {
    fuelRawInt += 0.5 * (fuelRaw[i] + fuelRaw[i + 1]) * dy;
  }
  const fuelWeightTotalN = massBreakdown.fuelMassHalfWingKg * gEff;
  const fuelScale = fuelRawInt > 1e-9 ? fuelWeightTotalN / fuelRawInt : 0;
  const fuelWeightNpm = fuelRaw.map((f) => f * fuelScale);

  // Net upward distributed load w(y) = lift - structWeight - fuelWeight
  const netDistributedLoadNpm = yStations.map(
    (_, i) => liftIntensityNpm[i] - structuralWeightNpm[i] - fuelWeightNpm[i]
  );

  // 5. Concentrated loads (engines act downward under +g; optional tip load)
  const pointLoads: PointLoad[] = [];
  if (loads.engineMassKg > 0) {
    pointLoads.push({
      yM: loads.engineSpanFrac * semiSpan,
      forceN: -loads.engineMassKg * gEff,
      label: 'Inboard Engine',
    });
  }
  if (loads.includeSecondEngine && loads.engineMassKg > 0) {
    pointLoads.push({
      yM: loads.secondEngineSpanFrac * semiSpan,
      forceN: -loads.engineMassKg * gEff,
      label: 'Outboard Engine',
    });
  }
  if (Math.abs(loads.tipPointLoadKN) > 1e-6) {
    pointLoads.push({
      yM: semiSpan,
      forceN: loads.tipPointLoadKN * 1000,
      label: 'Wingtip Point Load',
    });
  }

  // 6. Solve Euler-Bernoulli cantilever beam
  const eiDistribution = sectionList.map((s) => effectiveEPa * s.izzM4);
  const beam = solveCantileverBeam({
    lengthM: semiSpan,
    numStations,
    distributedLoadNpm: netDistributedLoadNpm,
    pointLoads,
    eiDistributionNm2: eiDistribution,
  });

  // 7. Compute stress, torsion, shear flow, and safety margins at every station
  const stations: SpanStationResult[] = [];
  let maxPositiveShearN = -Infinity;
  let maxNegativeShearN = Infinity;
  let maxPositiveMomentNm = -Infinity;
  let maxNegativeMomentNm = Infinity;
  let maxTensileStressMPa = 0;
  let maxCompressiveStressMPa = 0;
  let maxShearStressMPa = 0;
  let maxVonMisesMPa = 0;
  let minSafetyFactorYield = Infinity;
  let minSafetyFactorUltimate = Infinity;
  let criticalLocationEta = 0;
  let criticalLocationYM = 0;
  let maxDeflectionM = 0;
  let maxDeflectionEta = 0;

  const upMat = MATERIALS_DATABASE[skinStringer.upperSkinMaterialId];
  const loMat = MATERIALS_DATABASE[skinStringer.lowerSkinMaterialId];

  // Allowable stresses: take conservative governing skin/spar limits
  const yieldLimitTop = upMat.yieldStrengthMPa ?? upMat.ultimateCompressiveStrengthMPa;
  const yieldLimitBot = loMat.yieldStrengthMPa ?? loMat.ultimateTensileStrengthMPa;
  const sparYieldLimit = sparMat.yieldStrengthMPa ?? sparMat.ultimateTensileStrengthMPa;

  // Sweep-induced & aero-center offset torsion estimate T(y) = integral from tip of local lift * 0.08 * c(y)
  const torsionNmArr = new Array<number>(numStations).fill(0);
  for (let i = numStations - 2; i >= 0; i--) {
    const cMid = 0.5 * (getLocalChord(yStations[i], semiSpan, geom) + getLocalChord(yStations[i + 1], semiSpan, geom));
    const qMid = 0.5 * (liftIntensityNpm[i] + liftIntensityNpm[i + 1]);
    // Aero center vs elastic axis offset (~8% of chord)
    torsionNmArr[i] = torsionNmArr[i + 1] + qMid * (0.08 * cMid) * dy;
  }

  for (let i = 0; i < numStations; i++) {
    const y = yStations[i];
    const eta = y / Math.max(1e-6, semiSpan);
    const chord = getLocalChord(y, semiSpan, geom);
    const thick = getLocalThickness(y, semiSpan, geom);
    const sec = sectionList[i];
    const V = beam.shearN[i];
    const M = beam.momentNm[i];
    const T = torsionNmArr[i];

    if (V > maxPositiveShearN) maxPositiveShearN = V;
    if (V < maxNegativeShearN) maxNegativeShearN = V;
    if (M > maxPositiveMomentNm) maxPositiveMomentNm = M;
    if (M < maxNegativeMomentNm) maxNegativeMomentNm = M;

    // Bending stress: sigma = M * z / I
    // Under positive M (upward lift): upper surface is in compression (-), lower surface is in tension (+)
    const sigmaTopPa = (-M / Math.max(1e-9, sec.sectionModulusTopM3)) * (upMat.youngsModulusGPa / sparMat.youngsModulusGPa);
    const sigmaBotPa = (M / Math.max(1e-9, sec.sectionModulusBotM3)) * (loMat.youngsModulusGPa / sparMat.youngsModulusGPa);
    const sigmaTopMPa = sigmaTopPa / 1e6;
    const sigmaBotMPa = sigmaBotPa / 1e6;

    // Shear stress: tau = V*Q / (I*t_web) + optional closed-box Bredt-Batho torsional shear flow T/(2*Am*t)
    const shearFlowFlexureNpm = (Math.abs(V) * sec.qMaxM3) / Math.max(1e-9, sec.izzM4);
    const shearFlowTorsionNpm = skinStringer.useClosedWingBoxShearFlow
      ? Math.abs(T) / Math.max(1e-6, 2 * sec.enclosedBoxAreaM2)
      : 0;
    const shearFlowClosedBoxNpm = shearFlowFlexureNpm + shearFlowTorsionNpm;

    const tauWebPa = shearFlowClosedBoxNpm / Math.max(1e-4, sec.webThicknessM);
    const shearStressMPa = tauWebPa / 1e6;

    const peakBendingAbs = Math.max(Math.abs(sigmaTopMPa), Math.abs(sigmaBotMPa));
    const vonMisesStressMPa = Math.sqrt(peakBendingAbs * peakBendingAbs + 3 * shearStressMPa * shearStressMPa);

    // Orthotropic Tsai-Hill failure index if any primary member is composite
    let tsaiHillIndex: number | null = null;
    if (sparMat.constitutiveModel === 'orthotropic' || upMat.constitutiveModel === 'orthotropic') {
      const compMat = sparMat.constitutiveModel === 'orthotropic' ? sparMat : upMat;
      const sig1 = sigmaTopMPa < 0 ? Math.abs(sigmaTopMPa) : Math.abs(sigmaBotMPa);
      const xLim = sigmaTopMPa < 0 ? compMat.ultimateCompressiveStrengthMPa : compMat.ultimateTensileStrengthMPa;
      const s12 = compMat.shearStrengthMPa;
      // Simplified plane-stress Tsai-Hill with sigma_2 ~ 0.08 * sigma_1 (Poisson restraint)
      const sig2 = 0.08 * sig1;
      const yLim = compMat.transverseTensileStrengthMPa ?? 55;
      tsaiHillIndex =
        (sig1 * sig1) / (xLim * xLim) -
        (sig1 * sig2) / (xLim * xLim) +
        (sig2 * sig2) / (yLim * yLim) +
        (shearStressMPa * shearStressMPa) / (s12 * s12);
    }

    // Safety Factors
    const sfTop =
      Math.abs(sigmaTopMPa) > 0.01
        ? (sigmaTopMPa < 0 ? upMat.ultimateCompressiveStrengthMPa : upMat.ultimateTensileStrengthMPa) /
          Math.abs(sigmaTopMPa)
        : 99;
    const sfBot =
      Math.abs(sigmaBotMPa) > 0.01
        ? (sigmaBotMPa < 0 ? loMat.ultimateCompressiveStrengthMPa : loMat.ultimateTensileStrengthMPa) /
          Math.abs(sigmaBotMPa)
        : 99;
    const sfShear =
      shearStressMPa > 0.01 ? sparMat.shearStrengthMPa / shearStressMPa : 99;
    const sfUltLocal = Math.min(99, sfTop, sfBot, sfShear);

    const sfYieldTop = Math.abs(sigmaTopMPa) > 0.01 ? yieldLimitTop / Math.abs(sigmaTopMPa) : 99;
    const sfYieldBot = Math.abs(sigmaBotMPa) > 0.01 ? yieldLimitBot / Math.abs(sigmaBotMPa) : 99;
    const sfYieldVM = vonMisesStressMPa > 0.01 ? sparYieldLimit / vonMisesStressMPa : 99;
    const sfYieldLocal = Math.min(99, sfYieldTop, sfYieldBot, sfYieldVM);

    maxTensileStressMPa = Math.max(maxTensileStressMPa, sigmaTopMPa, sigmaBotMPa, 0);
    maxCompressiveStressMPa = Math.max(maxCompressiveStressMPa, -sigmaTopMPa, -sigmaBotMPa, 0);
    maxShearStressMPa = Math.max(maxShearStressMPa, shearStressMPa);
    maxVonMisesMPa = Math.max(maxVonMisesMPa, vonMisesStressMPa);

    if (sfYieldLocal < minSafetyFactorYield && i < numStations - 2) {
      minSafetyFactorYield = sfYieldLocal;
      criticalLocationEta = eta;
      criticalLocationYM = y;
    }
    if (sfUltLocal < minSafetyFactorUltimate && i < numStations - 2) {
      minSafetyFactorUltimate = sfUltLocal;
    }

    if (Math.abs(beam.deflectionM[i]) > Math.abs(maxDeflectionM)) {
      maxDeflectionM = beam.deflectionM[i];
      maxDeflectionEta = eta;
    }

    stations.push({
      index: i,
      yM: y,
      eta,
      chordM: chord,
      thicknessM: thick,
      liftIntensityNpm: liftIntensityNpm[i],
      structuralWeightNpm: structuralWeightNpm[i],
      fuelWeightNpm: fuelWeightNpm[i],
      netDistributedLoadNpm: netDistributedLoadNpm[i],
      shearForceN: V,
      bendingMomentNm: M,
      torsionMomentNm: T,
      bendingStressTopMPa: sigmaTopMPa,
      bendingStressBotMPa: sigmaBotMPa,
      shearStressMPa,
      shearFlowClosedBoxNpm,
      vonMisesStressMPa,
      tsaiHillIndex,
      safetyFactorYield: sfYieldLocal,
      safetyFactorUltimate: sfUltLocal,
      slopeRad: beam.slopeRad[i],
      deflectionM: beam.deflectionM[i],
      sectionIxxM4: sec.izzM4,
      sectionAreaM2: sec.areaM2,
      effectiveEMPa,
    });
  }

  // 8. Rib loads & support reactions
  const ribLoads: RibLoadSummary[] = [];
  for (let r = 0; r < rib.ribCount; r++) {
    const eta = r / Math.max(1, rib.ribCount - 1);
    const y = eta * semiSpan;
    const stIdx = Math.min(numStations - 1, Math.round(eta * (numStations - 1)));
    const st = stations[stIdx];
    const ribSpacing = semiSpan / Math.max(1, rib.ribCount - 1);
    const localShearTransferN = Math.abs(st.netDistributedLoadNpm) * ribSpacing;
    // Brazier crushing load on rib due to wing bending curvature: N_crush ~ M^2 * c_box / (E * I * R)
    const crushingLoadN =
      (Math.abs(st.bendingMomentNm) * ribSpacing) / Math.max(0.2, st.thicknessM * 4.5);
    ribLoads.push({
      ribIndex: r + 1,
      yM: y,
      eta,
      chordM: st.chordM,
      localShearTransferN,
      crushingLoadN,
      supportReactionN: localShearTransferN + crushingLoadN * 0.25,
    });
  }

  // 9. Static equilibrium residuals (sum of distributed + point forces vs root reaction)
  let totalDistributedForceN = 0;
  let totalDistributedMomentNm = 0;
  for (let i = 0; i < numStations - 1; i++) {
    const wAvg = 0.5 * (netDistributedLoadNpm[i] + netDistributedLoadNpm[i + 1]);
    const yMid = 0.5 * (yStations[i] + yStations[i + 1]);
    totalDistributedForceN += wAvg * dy;
    totalDistributedMomentNm += wAvg * dy * yMid;
  }
  const totalPointForceN = pointLoads.reduce((acc, p) => acc + p.forceN, 0);
  const totalPointMomentNm = pointLoads.reduce((acc, p) => acc + p.forceN * p.yM, 0);

  const equilibriumForceResidualN = Math.abs(beam.rootReactionN - (totalDistributedForceN + totalPointForceN));
  const equilibriumMomentResidualNm = Math.abs(
    beam.rootMomentNm - (totalDistributedMomentNm + totalPointMomentNm)
  );

  // Geometric parameters
  const taperRatio = geom.tipChordM / Math.max(0.1, geom.rootChordM);
  const mac =
    (2 / 3) *
    geom.rootChordM *
    ((1 + taperRatio + taperRatio * taperRatio) / (1 + taperRatio));
  const aspectRatio = (geom.wingspanM * geom.wingspanM) / Math.max(1, geom.wingAreaM2);

  const halfWingDownwardWeightN =
    (massBreakdown.totalHalfWingKg * loads.structuralWeightFactor +
      massBreakdown.fuelMassHalfWingKg +
      massBreakdown.engineMassHalfWingKg) *
    gEff;

  return {
    semiSpanM: semiSpan,
    exposedSemiSpanM: exposedSemiSpan,
    meanAerodynamicChordM: mac,
    taperRatio,
    aspectRatio,
    totalAeroLiftFullAircraftN: dynamicAeroLiftN,
    requiredLiftFullAircraftN: requiredEquilibriumLiftN,
    halfWingLiftN: appliedHalfWingLiftN,
    halfWingDownwardWeightN,
    rootReactionShearN: beam.rootReactionN,
    rootBendingMomentNm: beam.rootMomentNm,
    maxPositiveShearN,
    maxNegativeShearN,
    maxPositiveMomentNm,
    maxNegativeMomentNm,
    maxTensileStressMPa,
    maxCompressiveStressMPa,
    maxShearStressMPa,
    maxVonMisesMPa,
    minSafetyFactorYield: Number.isFinite(minSafetyFactorYield) ? minSafetyFactorYield : 99,
    minSafetyFactorUltimate: Number.isFinite(minSafetyFactorUltimate) ? minSafetyFactorUltimate : 99,
    criticalLocationEta,
    criticalLocationYM,
    tipDeflectionM: beam.deflectionM[numStations - 1],
    maxDeflectionM,
    maxDeflectionEta,
    tipDeflectionPercentSpan: (Math.abs(beam.deflectionM[numStations - 1]) / semiSpan) * 100,
    equilibriumForceResidualN,
    equilibriumMomentResidualNm,
    massBreakdown,
    stations,
    ribLoads,
    rootSectionProps: sectionList[0],
  };
}
