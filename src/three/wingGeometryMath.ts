import * as THREE from 'three';
import {
  SpanStationResult,
  SurfaceOverlayMode,
  WingGeometryParams,
} from '../types/engineering';

/**
 * Supercritical commercial transport airfoil surface Z/Y coordinates at normalized chord x/c in [0, 1].
 * Returns { yUpper, yLower } as fractions of local chord.
 */
export function evaluateSupercriticalAirfoil(
  xc: number,
  thicknessToChord: number
): { yUpper: number; yLower: number; camber: number } {
  const x = Math.max(0, Math.min(1, xc));
  // Classic NACA thickness distribution modified for slightly fuller aft supercritical profile
  const yt =
    5 *
    thicknessToChord *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1015 * x * x * x * x);

  // Subtle supercritical camber: flat top, reflexed aft under-camber
  const camber =
    0.018 * (4 * x * (1 - x)) - 0.012 * Math.sin(Math.PI * Math.pow(x, 1.8));

  return {
    yUpper: camber + yt,
    yLower: camber - yt,
    camber,
  };
}

/**
 * Compute world-space wing center coordinates (x=span, y=vertical, z=chordwise)
 * at spanwise station yM in [0, semiSpan], normalized chord xc in [0, 1],
 * and optional vertical deflection & surface twist.
 */
export function getWingStationFrame(
  yM: number,
  semiSpanM: number,
  geom: WingGeometryParams,
  deflectionM = 0
): {
  eta: number;
  chordM: number;
  thicknessM: number;
  xSpan: number;
  yVertical: number;
  zLeadingEdge: number;
  twistRad: number;
} {
  const eta = Math.max(0, Math.min(1, yM / Math.max(1e-6, semiSpanM)));
  const chordM = geom.rootChordM + (geom.tipChordM - geom.rootChordM) * eta;
  const tc =
    geom.thicknessToChordRoot + (geom.thicknessToChordTip - geom.thicknessToChordRoot) * eta;
  const thicknessM = chordM * tc;

  const sweepRad = THREE.MathUtils.degToRad(geom.sweepDeg);
  const dihedralRad = THREE.MathUtils.degToRad(geom.dihedralDeg);

  // Quarter-chord line sweeps aft (+Z) from root quarter-chord
  const rootQuarterZ = 0.25 * geom.rootChordM;
  const localQuarterZ = rootQuarterZ + Math.tan(sweepRad) * yM;
  const zLeadingEdge = localQuarterZ - 0.25 * chordM;

  // Exposed wing starts dihedral slope outside fuselage carry-through
  const effectiveSpanForDihedral = Math.max(0, yM - geom.fuselageHalfWidthM * 0.65);
  const yVertical = Math.tan(dihedralRad) * effectiveSpanForDihedral + deflectionM;

  const twistRad = THREE.MathUtils.degToRad(geom.twistTipDeg * eta);

  return {
    eta,
    chordM,
    thicknessM,
    xSpan: yM,
    yVertical,
    zLeadingEdge,
    twistRad,
  };
}

/**
 * Map a normalized engineering scalar [0, 1] onto a calibrated ANSYS/NX engineering heatmap ramp:
 * Deep Cobalt -> Cyan -> Emerald -> Amber -> Crimson
 */
export function sampleEngineeringHeatmap(t: number, targetColor: THREE.Color): THREE.Color {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.25) {
    const k = c / 0.25;
    targetColor.setRGB(0.08 + k * 0.02, 0.28 + k * 0.45, 0.72 + k * 0.22);
  } else if (c < 0.5) {
    const k = (c - 0.25) / 0.25;
    targetColor.setRGB(0.10 + k * 0.08, 0.73 + k * 0.14, 0.94 - k * 0.48);
  } else if (c < 0.75) {
    const k = (c - 0.5) / 0.25;
    targetColor.setRGB(0.18 + k * 0.78, 0.87 - k * 0.17, 0.46 - k * 0.36);
  } else {
    const k = (c - 0.75) / 0.25;
    targetColor.setRGB(0.96 - k * 0.04, 0.70 - k * 0.52, 0.10 + k * 0.08);
  }
  return targetColor;
}

/**
 * Interpolate analysis station metric at any eta in [0, 1] for 3D stress / lift vertex coloring.
 */
export function sampleStationOverlayNormalized(
  eta: number,
  stations: SpanStationResult[],
  mode: SurfaceOverlayMode,
  maxVonMises: number,
  maxShear: number,
  maxLift: number
): number {
  if (stations.length === 0) return 0;
  const fIdx = Math.max(0, Math.min(stations.length - 1, eta * (stations.length - 1)));
  const i0 = Math.floor(fIdx);
  const i1 = Math.min(stations.length - 1, i0 + 1);
  const frac = fIdx - i0;
  const s0 = stations[i0];
  const s1 = stations[i1];

  const lerp = (a: number, b: number) => a + (b - a) * frac;

  switch (mode) {
    case 'bending-stress': {
      const val = lerp(
        Math.max(Math.abs(s0.bendingStressTopMPa), Math.abs(s0.bendingStressBotMPa)),
        Math.max(Math.abs(s1.bendingStressTopMPa), Math.abs(s1.bendingStressBotMPa))
      );
      return val / Math.max(1, maxVonMises);
    }
    case 'shear-stress': {
      const val = lerp(s0.shearStressMPa, s1.shearStressMPa);
      return val / Math.max(0.5, maxShear);
    }
    case 'safety-factor': {
      // Lower SF => hotter (closer to 1.0)
      const sf = lerp(s0.safetyFactorYield, s1.safetyFactorYield);
      const clamped = Math.max(1.0, Math.min(5.0, sf));
      return 1.0 - (clamped - 1.0) / 4.0;
    }
    case 'lift-load': {
      const val = lerp(Math.abs(s0.liftIntensityNpm), Math.abs(s1.liftIntensityNpm));
      return val / Math.max(1, maxLift);
    }
    default:
      return 0;
  }
}
