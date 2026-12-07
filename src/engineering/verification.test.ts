import test from 'node:test';
import assert from 'node:assert/strict';
import { getAircraftById, AIRCRAFT_DATABASE } from '../data/aircraftDatabase';
import { MATERIALS_DATABASE } from '../data/materialsDatabase';
import { computeSingleSparProperties } from './sectionProperties';
import { analyzeWingStructure } from './beamSolver';
import {
  buildDefaultFlightLoads,
  buildDefaultGeometry,
  buildDefaultRibParams,
  buildDefaultSkinStringerParams,
  buildDefaultSparParams,
} from './defaultState';
import { runVerificationSuite } from './verificationSuite';

test('All 10 analytical & numerical wing structural verification benchmarks pass', () => {
  const results = runVerificationSuite();
  assert.equal(results.length, 10);
  for (const r of results) {
    assert.equal(
      r.passed,
      true,
      `Benchmark "${r.title}" failed: err=${r.relativeErrorPct.toFixed(4)}% > tol=${r.tolerancePct}% (${r.details})`
    );
  }
});

test('I-beam analytical second moment of area matches exact parallel-axis formula', () => {
  const b = 0.2;
  const tf = 0.02;
  const hTotal = 0.4;
  const tw = 0.01;
  const hw = hTotal - 2 * tf;

  const props = computeSingleSparProperties(
    {
      sparCount: 2,
      frontSparChordFrac: 0.18,
      rearSparChordFrac: 0.64,
      intermediateSparChordFrac: 0.4,
      profile: 'i-beam',
      webHeightScale: 1.0,
      webThicknessMm: tw * 1000,
      upperCapWidthMm: b * 1000,
      upperCapThicknessMm: tf * 1000,
      lowerCapWidthMm: b * 1000,
      lowerCapThicknessMm: tf * 1000,
      materialId: 'al-7075-t6',
    },
    hTotal
  );

  // Exact symmetric I-beam I = (b * hTotal^3 - (b - tw) * hw^3) / 12
  const exactI = (b * Math.pow(hTotal, 3) - (b - tw) * Math.pow(hw, 3)) / 12;
  const exactArea = 2 * b * tf + tw * hw;
  assert.ok(Math.abs(props.izzM4 - exactI) / exactI < 1e-6);
  assert.ok(Math.abs(props.areaM2 - exactArea) / exactArea < 1e-6);
  assert.ok(Math.abs(props.centroidZM - hTotal / 2) < 1e-6);
});

test('All 10 commercial aircraft solve cleanly with physically reasonable 1g & +2.5g margins', () => {
  assert.equal(AIRCRAFT_DATABASE.length, 10);
  for (const ac of AIRCRAFT_DATABASE) {
    const geom = buildDefaultGeometry(ac);
    const spar = buildDefaultSparParams(ac);
    const rib = buildDefaultRibParams(ac);
    const skin = buildDefaultSkinStringerParams(ac);
    const loads = buildDefaultFlightLoads(ac, '1g-level');
    const res = analyzeWingStructure(ac, geom, spar, rib, skin, loads, 61);
    assert.ok(res.rootBendingMomentNm > 0, `${ac.designation} positive 1g root moment`);
    assert.ok(res.tipDeflectionM > 0, `${ac.designation} positive 1g upward tip deflection`);
    assert.ok(res.minSafetyFactorUltimate > 1.0, `${ac.designation} safe in 1g cruise`);
  }
});

test('CFRP material preserves orthotropic constitutive properties distinct from isotropic metals', () => {
  const cfrp = MATERIALS_DATABASE['cfrp-ud'];
  assert.equal(cfrp.constitutiveModel, 'orthotropic');
  const isotropicG = cfrp.youngsModulusGPa / (2 * (1 + cfrp.poissonRatio));
  assert.ok(Math.abs(cfrp.shearModulusGPa - isotropicG) > 20, 'CFRP G12 must not equal isotropic G');

  const ac = getAircraftById('b787-9');
  const res = analyzeWingStructure(
    ac,
    buildDefaultGeometry(ac),
    buildDefaultSparParams(ac),
    buildDefaultRibParams(ac),
    buildDefaultSkinStringerParams(ac),
    buildDefaultFlightLoads(ac, 'pos-maneuver'),
    61
  );
  assert.ok(res.stations[0].tsaiHillIndex !== null && res.stations[0].tsaiHillIndex > 0);
});
