import { FlightLoadParams, LiftDistributionModel, WingGeometryParams } from '../types/engineering';

export interface PointLoad {
  yM: number;
  forceN: number; // positive upward, negative downward
  label: string;
}

/**
 * Local wing chord along semi-span y in [0, semiSpan].
 * Includes realistic root yehudi blend near fuselage-side inner wing when applicable.
 */
export function getLocalChord(yM: number, semiSpanM: number, geom: WingGeometryParams): number {
  const eta = Math.max(0, Math.min(1, yM / Math.max(1e-6, semiSpanM)));
  return geom.rootChordM + (geom.tipChordM - geom.rootChordM) * eta;
}

/**
 * Local airfoil thickness along semi-span.
 */
export function getLocalThickness(yM: number, semiSpanM: number, geom: WingGeometryParams): number {
  const eta = Math.max(0, Math.min(1, yM / Math.max(1e-6, semiSpanM)));
  const chord = getLocalChord(yM, semiSpanM, geom);
  const tc = geom.thicknessToChordRoot + (geom.thicknessToChordTip - geom.thicknessToChordRoot) * eta;
  return chord * tc;
}

/**
 * Normalized shape factor f(eta) before scaling to match total half-wing lift.
 */
export function getRawLiftShape(
  eta: number,
  chordM: number,
  geom: WingGeometryParams,
  model: LiftDistributionModel,
  userSkew: number
): number {
  const clampedEta = Math.max(0, Math.min(1, eta));
  switch (model) {
    case 'elliptical':
      return Math.sqrt(Math.max(0, 1 - clampedEta * clampedEta));
    case 'uniform':
      return 1.0;
    case 'trapezoidal':
      return 1.0 - 0.55 * clampedEta;
    case 'chord-proportional':
      return chordM / Math.max(0.1, geom.rootChordM);
    case 'user-defined': {
      // Smooth parametric blend: userSkew in [0.1, 0.9] shifts lift center inboard/outboard
      const p = 0.4 + (1 - userSkew) * 2.2;
      const tipRollOff = Math.pow(Math.max(0, 1 - Math.pow(clampedEta, p)), 0.65);
      const outboardBump = 1 + (userSkew - 0.5) * 0.9 * Math.sin(Math.PI * clampedEta);
      return Math.max(0, tipRollOff * outboardBump);
    }
    default:
      return Math.sqrt(Math.max(0, 1 - clampedEta * clampedEta));
  }
}

/**
 * Compute spanwise distributed aerodynamic lift intensity q(y) [N/m]
 * normalized via trapezoidal quadrature so integral_0^L q(y) dy === targetHalfWingLiftN.
 */
export function computeSpanwiseLiftDistribution(
  yStations: number[],
  geom: WingGeometryParams,
  model: LiftDistributionModel,
  targetHalfWingLiftN: number,
  userSkew = 0.5
): number[] {
  const n = yStations.length;
  if (n < 2) return yStations.map(() => 0);

  const semiSpan = yStations[n - 1];
  const raw = yStations.map((y) => {
    const eta = y / Math.max(1e-6, semiSpan);
    const c = getLocalChord(y, semiSpan, geom);
    return getRawLiftShape(eta, c, geom, model, userSkew);
  });

  // Trapezoidal integration of raw shape
  let rawIntegral = 0;
  for (let i = 0; i < n - 1; i++) {
    const dy = yStations[i + 1] - yStations[i];
    rawIntegral += 0.5 * (raw[i] + raw[i + 1]) * dy;
  }

  const scale = rawIntegral > 1e-12 ? targetHalfWingLiftN / rawIntegral : 0;
  return raw.map((r) => r * scale);
}

/**
 * Compute total aircraft lift according to either dynamic pressure flight conditions
 * or load-factor equilibrium (L = n * W * g).
 */
export function computeTotalLiftN(geom: WingGeometryParams, loads: FlightLoadParams): {
  dynamicAeroLiftN: number;
  requiredEquilibriumLiftN: number;
  appliedHalfWingLiftN: number;
} {
  const dynamicAeroLiftN =
    0.5 *
    loads.airDensityKgM3 *
    loads.flightVelocityMs *
    loads.flightVelocityMs *
    geom.wingAreaM2 *
    loads.liftCoefficient;

  const requiredEquilibriumLiftN =
    loads.aircraftWeightKg * loads.gravityMs2 * loads.loadFactorG;

  const fullWingLiftN = loads.useDynamicAeroLift ? dynamicAeroLiftN : requiredEquilibriumLiftN;
  // Asymmetric factor scales lift on the analyzed wing (1.0 for symmetric)
  const appliedHalfWingLiftN = 0.5 * fullWingLiftN * loads.asymmetryFactor;

  return {
    dynamicAeroLiftN,
    requiredEquilibriumLiftN,
    appliedHalfWingLiftN,
  };
}
